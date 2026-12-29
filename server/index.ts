import Anthropic from "@anthropic-ai/sdk";
import express from "express";
import { z } from "zod";

import type { ChatView, StreamEvent } from "../shared/api.ts";

import { EmptyAnswerError, runAgent, type AgentEvent } from "./agent/agent.ts";
import { compactHistory, NO_SUMMARY, summarizeWithModel, withSummary } from "./agent/history.ts";
import { callModel, providerName } from "./agent/provider.ts";
import { connectTravelTools, runMcpTool } from "./agent/mcp-tools.ts";
import { teamAgent } from "./agent/team.ts";
import { travelAgent } from "./agent/travel-agent.ts";
import {
  appendMessages,
  appendModelCall,
  chatUsage,
  listChats,
  loadMessages,
  loadSummary,
  saveChat,
  saveSummary,
} from "./db/chat-store.ts";
import { loadPendingAction, resolvePendingAction, savePendingAction } from "./db/booking-store.ts";
import { toMessageViews } from "./db/chat-view.ts";
import { buildItinerary } from "./itinerary/build-itinerary.ts";
import { ItineraryRequest } from "./itinerary/schema.ts";
import { tryWeatherNow } from "./workflows/weather-now.ts";

const PORT = Number(process.env.PORT ?? 3001);

interface ChatRequestMessage {
  role: "user" | "assistant";
  text: string;
}

const travelTools = await connectTravelTools();

const app = express();
app.use(express.json({ limit: "1mb" }));

function toApiMessages(
  messages: ChatRequestMessage[],
): Anthropic.MessageParam[] {
  // The API requires the conversation to start with a user turn, so drop the
  // assistant greeting(s) the UI shows before the user's first message.
  const firstUser = messages.findIndex((m) => m.role === "user");
  if (firstUser === -1) return [];
  return messages
    .slice(firstUser)
    .filter((m) => m.text.trim())
    .map((m) => ({ role: m.role, content: m.text }));
}

app.get("/api/chats", (_req, res) => {
  res.json(
    listChats().map((chat): ChatView => ({
      id: chat.id,
      title: chat.title,
      messages: toMessageViews(loadMessages(chat.id), loadPendingAction(chat.id)),
      usage: chatUsage(chat.id),
    })),
  );
});

app.post("/api/chat", async (req, res) => {
  const body = req.body as {
    chatId?: string;
    title?: string;
    messages?: ChatRequestMessage[];
  };
  const chatId = typeof body.chatId === "string" ? body.chatId : undefined;
  const textHistory = toApiMessages(
    Array.isArray(body.messages) ? body.messages : [],
  );
  const question = textHistory.at(-1);
  if (!question || question.role !== "user") {
    res.status(400).json({ error: "No user message." });
    return;
  }

  // A new message while a booking request waits for confirmation counts as
  // "not confirmed". The UI blocks this, but the API can be called directly.
  const waiting = chatId ? loadPendingAction(chatId) : undefined;
  if (chatId && waiting) resolvePendingAction(chatId, waiting.toolUseId, "not_confirmed");

  // The database keeps the full history, tool calls included. A chat that is
  // not in the database yet starts from the text history the browser sent.
  const saved = chatId ? loadMessages(chatId) : [];
  const all = saved.length > 0 ? [...saved, question] : textHistory;
  // The chat row is saved before the agent runs, so each model call can be
  // saved as soon as it is made: tokens are paid for even if the request
  // fails later. Messages are saved only after a full turn, so the history
  // never ends in a tool call without its result, unless that call waits for
  // the user's confirmation (pending_actions).
  if (chatId) saveChat(chatId, body.title ?? "Conversation");

  await streamTurn(res, chatId, all, saved.length, question);
});

// The user's answer to a tool call that waits for confirmation.
const Confirmation = z.object({ toolUseId: z.string().min(1), approved: z.boolean() });

app.post("/api/chats/:chatId/confirm", async (req, res) => {
  const { chatId } = req.params;
  const body = Confirmation.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: z.prettifyError(body.error) });
    return;
  }
  const { toolUseId, approved } = body.data;
  const resolved = resolvePendingAction(chatId, toolUseId, approved ? "confirmed" : "declined");
  if (!resolved) {
    // Already decided: a double click, another tab, or a new message came first.
    res.status(409).json({ error: "This request was already handled." });
    return;
  }
  if (resolved.bookingId) console.log(`Booking request #${resolved.bookingId} created in chat ${chatId}`);

  // The history now ends with the tool result; the agent tells the user what happened.
  const all = loadMessages(chatId);
  const ok = await streamTurn(res, chatId, all, all.length);
  // If the agent failed, close the turn anyway, so the next question does not
  // follow the tool result directly. The decision itself is already saved.
  if (!ok) {
    const reply = resolved.bookingId
      ? `Booking request #${resolved.bookingId} was created.`
      : "Nothing was booked.";
    appendMessages(chatId, [{ role: "assistant", content: reply }]);
  }
});

/**
 * Runs one agent turn and streams it as newline-delimited JSON events:
 * {type:"text"|"tool_start"|"tool_end"|"usage"|"confirm"|"error"|"done", ...}
 * Saves the new messages after the turn, and the pending action if a tool
 * waits for the user's confirmation.
 */
async function streamTurn(
  res: express.Response,
  chatId: string | undefined,
  all: Anthropic.MessageParam[],
  savedCount: number,
  question?: Anthropic.MessageParam,
): Promise<boolean> {
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  // Answer 200 right away: after a confirmation it tells the browser the
  // decision is saved, before the model has written anything.
  res.flushHeaders();
  const send = (event: StreamEvent) =>
    res.write(JSON.stringify(event) + "\n");

  try {
    const onEvent = (event: AgentEvent) => {
      if (event.type === "usage") {
        const { model, inputTokens, outputTokens, costUsd } = event.usage;
        console.log(
          `[${model}] ${inputTokens} in, ${outputTokens} out, $${costUsd.toFixed(5)}`,
        );
        if (chatId) appendModelCall(chatId, event.usage);
      }
      send(event);
    };

    // "The weather in X now" is a workflow, not an agent turn: a router call,
    // get_weather called by code, and a template. Anything else, or a tool
    // error, goes on to the agent below (ADR-0004).
    const mode = process.env.AGENT_MODE;
    const teamMode = mode === "team" || mode === "handoff";
    if (question && !teamMode && typeof question.content === "string") {
      const routed = await tryWeatherNow(question.content, callModel, (name, input) =>
        runMcpTool(travelTools, name, input),
      );
      if (routed) {
        onEvent({ type: "usage", usage: routed.usage });
        console.log(`Weather-now workflow: ${routed.handled ? `answered (${routed.city})` : routed.reason}`);
      }
      if (routed?.handled) {
        onEvent({ type: "text", text: routed.answer });
        if (chatId) {
          appendMessages(chatId, [...all.slice(savedCount), { role: "assistant", content: routed.answer }]);
        }
        send({ type: "done" });
        return true;
      }
    }

    // A long history is cut: its older part becomes a summary, stored with the
    // chat, and only the rest is sent. Messages are always saved in full.
    const compacted = await compactHistory(
      all,
      chatId ? loadSummary(chatId) : NO_SUMMARY,
      (previous, older) =>
        summarizeWithModel(previous, older, (usage) => onEvent({ type: "usage", usage })),
    );
    if (chatId && compacted.summarized) saveSummary(chatId, compacted);
    if (compacted.summarized) {
      console.log(`Summarized ${compacted.summarizedCount} messages of chat ${chatId ?? "(unsaved)"}`);
    }
    const messages = compacted.messages;
    const sentCount = messages.length;

    // The team gets the question as its task. A turn after a confirmation has
    // no new question; only the single agent can ask for confirmation.
    const agent =
      question && teamMode
        ? await teamAgent(
            travelTools,
            onEvent,
            typeof question.content === "string" ? question.content : "",
            mode === "handoff",
          )
        : await travelAgent(travelTools);
    agent.system = withSummary(agent.system, compacted.summary);
    if (!chatId && agent.confirmTools) {
      // Without a saved chat there is nowhere to keep a pending action.
      const confirmNames = Object.keys(agent.confirmTools);
      agent.tools = agent.tools.filter((tool) => !confirmNames.includes(tool.name));
      delete agent.confirmTools;
    }
    const result = await runAgent(agent, messages, onEvent);
    if (chatId) {
      appendMessages(chatId, [...all.slice(savedCount), ...messages.slice(sentCount)]);
      if (result.status === "awaiting_confirmation") savePendingAction(chatId, result.pending);
    }
    send({ type: "done" });
    return true;
  } catch (error) {
    console.error("Agent error:", error);
    const message =
      error instanceof Anthropic.AuthenticationError
        ? "The server has no valid Claude credentials."
        : error instanceof EmptyAnswerError
          ? "The assistant returned an empty answer. Please try again."
          : "Agent failed to complete the response.";
    send({ type: "error", message });
    return false;
  } finally {
    res.end();
  }
}

// A day-by-day plan as JSON, for the UI to show as cards.
app.post("/api/itinerary", async (req, res) => {
  const request = ItineraryRequest.safeParse(req.body);
  if (!request.success) {
    res.status(400).json({ error: z.prettifyError(request.error) });
    return;
  }
  try {
    const { itinerary, attempts, usage } = await buildItinerary(request.data);
    const costUsd = usage.reduce((sum, call) => sum + call.costUsd, 0);
    console.log(`Itinerary for ${request.data.city}: ${attempts} attempt(s), $${costUsd.toFixed(5)}`);
    res.json(itinerary);
  } catch (error) {
    console.error("Itinerary error:", error);
    // The model is the upstream service that failed, so 502, not 500.
    res.status(502).json({ error: "Could not make a valid itinerary. Please try again." });
  }
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT} (${providerName()})`);
});
