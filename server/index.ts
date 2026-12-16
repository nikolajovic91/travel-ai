import Anthropic from "@anthropic-ai/sdk";
import express from "express";

import { runAgent, type AgentEvent } from "./agent/agent.ts";
import { connectTravelTools } from "./agent/mcp-tools.ts";
import { teamAgent } from "./agent/team.ts";
import { travelAgent } from "./agent/travel-agent.ts";
import {
  appendMessages,
  listChats,
  loadMessages,
  saveChat,
} from "./db/chat-store.ts";
import { toMessageViews } from "./db/chat-view.ts";

const PORT = Number(process.env.PORT ?? 3001);
const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const SYSTEM_PROMPT = `You are an AI assistant for planning trips.

You help users plan trips: destinations, flights, accommodation, day-by-day itineraries, budget, local transport, food, and practical advice (visas, weather, seasons, safety).

Guidelines:
- Reply in the language the user addresses you in (default: English, or Serbian in Latin script if user asks).
- If key information is missing (number of people, dates, budget, departure point, interests), ask short follow-up questions before detailed planning.
- Be specific: mention neighborhoods, landmarks, and approximate prices in euros. Clearly emphasize that prices are estimates and should be verified before booking.
- You do not have access to booking systems or real-time data; do not make up flight prices, schedules, or availability.
- For itineraries use a clear format with days and short bullet points.`;

interface ChatRequestMessage {
  role: "user" | "assistant";
  text: string;
}

const client = new Anthropic();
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
  const messages = saved.length > 0 ? [...saved, question] : textHistory;
  const saveNewMessages = () => {
    if (!chatId) return;
    saveChat(chatId, body.title ?? "Conversation");
    appendMessages(chatId, messages.slice(saved.length));
  };

  // Newline-delimited JSON events: {type:"text"|"error"|"done", ...}
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  const send = (event: Record<string, unknown>) =>
    res.write(JSON.stringify(event) + "\n");

  if (!process.env.ANTHROPIC_API_KEY) {
    try {
      const onEvent = (event: AgentEvent) => send(event);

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
      await runAgent(agent, messages, onEvent);
      saveNewMessages();
      send({ type: "done" });
    } catch (error) {
      console.error("Agent error:", error);
      send({ type: "error", message: "Agent failed to complete the response." });
    } finally {
      res.end();
    }
    return;
  }

  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    messages,
  });

  // Stop generating (and billing) if the user closes the tab or navigates away.
  res.on("close", () => {
    if (!res.writableFinished) stream.abort();
  });

  try {
    let answer = "";
    for await (const event of stream) {
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        answer += event.delta.text;
        send({ type: "text", text: event.delta.text });
      }
    }
    const final = await stream.finalMessage();
    if (answer) {
      messages.push({ role: "assistant", content: answer });
      saveNewMessages();
    }
    if (final.stop_reason === "refusal") {
      send({
        type: "error",
        message: "Assistant could not respond to this request.",
      });
    }
    send({ type: "done" });
  } catch (error) {
    if (stream.aborted) return;
    console.error("Claude API error:", error);
    let message = "An error occurred communicating with the AI service.";
    if (error instanceof Anthropic.AuthenticationError) {
      message = "Invalid or missing ANTHROPIC_API_KEY on the server.";
    } else if (error instanceof Anthropic.RateLimitError) {
      message = "Too many requests — try again in a moment.";
    } else if (error instanceof Anthropic.APIError) {
      message = `AI service returned an error (${error.status}).`;
    }
    send({ type: "error", message });
  } finally {
    res.end();
  }
});

app.listen(PORT, () => {
  const llm = process.env.ANTHROPIC_API_KEY
    ? `Claude API, model: ${MODEL}`
    : process.env.AGENT_MODEL === "fake"
      ? "fake model (AGENT_MODEL=fake)"
      : `Ollama agent, model: ${process.env.OLLAMA_MODEL ?? "qwen3:8b"}`;
  console.log(`API server listening on http://localhost:${PORT} (${llm})`);
});
