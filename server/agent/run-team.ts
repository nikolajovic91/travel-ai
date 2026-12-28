import { runAgent, type AgentEvent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { teamAgent } from "./team.ts";

function print(event: AgentEvent): void {
  if (event.type === "text") {
    process.stdout.write(event.text);
  } else if (event.type === "tool_start") {
    console.log(
      `\nTool started: ${event.name}(${JSON.stringify(event.input)})`,
    );
  } else if (event.type === "usage") {
    const { model, inputTokens, outputTokens, costUsd } = event.usage;
    console.log(
      `\n[${model}] ${inputTokens} in, ${outputTokens} out, $${costUsd.toFixed(5)}`,
    );
  } else if (event.type === "tool_end") {
    console.log(
      `Tool finished: ${event.name}${event.isError ? " (error)" : ""}`,
    );
  }
}

const client = await connectTravelTools();
try {
  const question =
    process.argv[2] ??
    "The two of us are going to Lisbon for 4 nights this weekend. What will the weather be like and how much will it cost?";
  await runAgent(
    await teamAgent(
      client,
      print,
      question,
      process.env.AGENT_MODE === "handoff",
    ),
    [{ role: "user", content: question }],
    print,
  );
} finally {
  await client.close();
}
