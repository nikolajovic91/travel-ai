import type Anthropic from "@anthropic-ai/sdk";
import type { MessageView, ToolView } from "../../shared/api.ts";
import type { StoredPendingAction } from "./booking-store.ts";

function cityFrom(input: unknown): string | undefined {
  if (typeof input === "object" && input !== null && "city" in input) {
    return typeof input.city === "string" ? input.city : undefined;
  }
  return undefined;
}

/**
 * Turns the stored model history into chat bubbles: one bubble per user
 * question, and one assistant bubble that collects every step of the answer
 * (its text and the tools it called) until the next question.
 */
export function toMessageViews(
  messages: Anthropic.MessageParam[],
  pending?: StoredPendingAction,
): MessageView[] {
  const views: MessageView[] = [];
  const toolsById = new Map<string, ToolView>();
  let answer: MessageView | undefined;

  messages.forEach((message, index) => {
    if (message.role === "user") {
      if (typeof message.content === "string") {
        answer = undefined;
        views.push({ id: String(index), role: "user", text: message.content });
        return;
      }
      for (const block of message.content) {
        if (block.type === "tool_result" && block.is_error) {
          const tool = toolsById.get(block.tool_use_id);
          if (tool) tool.status = "error";
        }
      }
      return;
    }
    if (message.role !== "assistant") return;

    if (!answer) {
      answer = { id: String(index), role: "assistant", text: "", tools: [] };
      views.push(answer);
    }
    const blocks =
      typeof message.content === "string"
        ? [{ type: "text" as const, text: message.content }]
        : message.content;
    for (const block of blocks) {
      if (block.type === "text") {
        answer.text += (answer.text ? "\n\n" : "") + block.text;
      } else if (block.type === "tool_use") {
        if (block.id === pending?.toolUseId) {
          // Shown as a card with buttons, not as a finished tool.
          answer.confirmation = { toolUseId: block.id, preview: pending.preview, status: "pending" };
          continue;
        }
        const tool: ToolView = {
          name: block.name,
          detail: cityFrom(block.input),
          status: "done",
        };
        answer.tools?.push(tool);
        toolsById.set(block.id, tool);
      }
    }
  });

  return views.map((view) =>
    view.tools?.length ? view : { ...view, tools: undefined },
  );
}
