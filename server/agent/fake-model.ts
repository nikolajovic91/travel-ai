import type Anthropic from "@anthropic-ai/sdk";

export interface ModelResponse {
  stop_reason: Anthropic.StopReason | null;
  content: Anthropic.ContentBlockParam[];
}

export function fakeModel(
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[] = [],
): ModelResponse {
  const last = messages[messages.length - 1];

  if (tools.some((tool) => tool.name === "save_itinerary")) {
    return {
      stop_reason: "tool_use",
      content: [
        {
          type: "tool_use",
          id: "call_itinerary",
          name: "save_itinerary",
          input: {
            city: "Rome",
            days: [
              {
                day: 1,
                title: "Ancient Rome",
                activities: [
                  { time: "morning", name: "Colosseum", estimatedCostEur: 18 },
                  { time: "evening", name: "Trastevere walk", estimatedCostEur: 0 },
                ],
              },
            ],
          },
        },
      ],
    };
  }

  if (last.role === "user" && typeof last.content === "string") {
    return {
      stop_reason: "tool_use",
      content: [
        { type: "text", text: "Checking the weather in both cities." },
        {
          type: "tool_use",
          id: "call_1",
          name: "get_weather",
          input: { city: "Rome" },
        },
        {
          type: "tool_use",
          id: "call_2",
          name: "get_weather",
          input: { city: "Madrid" },
        },
      ],
    };
  }

  const results = Array.isArray(last.content) ? last.content : [];
  const texts = results.flatMap((block) =>
    block.type === "tool_result" && typeof block.content === "string"
      ? [block.content]
      : [],
  );

  return {
    stop_reason: "end_turn",
    content: [
      { type: "text", text: `Here is what I found: ${texts.join(", ")}.` },
    ],
  };
}
