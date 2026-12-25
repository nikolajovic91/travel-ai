import Anthropic from "@anthropic-ai/sdk";
import express from "express";
import { z } from "zod";

import { runAgent, type AgentEvent } from "./agent/agent.ts";
import { compactHistory, NO_SUMMARY, summarizeWithModel, withSummary } from "./agent/history.ts";
import { providerName } from "./agent/provider.ts";
import { connectTravelTools } from "./agent/mcp-tools.ts";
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
import { toMessageViews } from "./db/chat-view.ts";
import { buildItinerary } from "./itinerary/build-itinerary.ts";
import { ItineraryRequest } from "./itinerary/schema.ts";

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
    listChats().map((chat) => ({
      id: chat.id,
      title: chat.title,
      messages: toMessageViews(loadMessages(chat.id)),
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

  // The database keeps the full history, tool calls included. A chat that is
  // not in the database yet starts from the text history the browser sent.
  const saved = chatId ? loadMessages(chatId) : [];
  const all = saved.length > 0 ? [...saved, question] : textHistory;
  // The chat row is saved before the agent runs, so each model call can be
  // saved as soon as it is made: tokens are paid for even if the request
  // fails later. Messages are saved only after a full successful turn, so the
  // history never ends in a tool call without its result.
  if (chatId) saveChat(chatId, body.title ?? "Conversation");

  // Newline-delimited JSON events: {type:"text"|"error"|"done", ...}
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  const send = (event: Record<string, unknown>) =>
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

    const mode = process.env.AGENT_MODE;
    const agent =
      mode === "team" || mode === "handoff"
        ? await teamAgent(
            travelTools,
            onEvent,
            typeof question.content === "string" ? question.content : "",
            mode === "handoff",
          )
        : await travelAgent(travelTools);
    agent.system = withSummary(agent.system, compacted.summary);
    await runAgent(agent, messages, onEvent);
    if (chatId) {
      appendMessages(chatId, [...all.slice(saved.length), ...messages.slice(sentCount)]);
    }
    send({ type: "done" });
  } catch (error) {
    console.error("Agent error:", error);
    const message =
      error instanceof Anthropic.AuthenticationError
        ? "The server has no valid Claude credentials."
        : "Agent failed to complete the response.";
    send({ type: "error", message });
  } finally {
    res.end();
  }
});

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
