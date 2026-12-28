import { runAgent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { travelAgent } from "./travel-agent.ts";

const client = await connectTravelTools();
try {
  const question = process.argv[2] ?? "Where is it warmer, Rome or Oslo?";
  await runAgent(
    await travelAgent(client),
    [{ role: "user", content: question }],
    (event) => {
      if (event.type === "text") {
        process.stdout.write(event.text);
      } else if (event.type === "usage") {
        const { model, inputTokens, outputTokens, costUsd } = event.usage;
        console.log(
          `\n[${model}] ${inputTokens} in, ${outputTokens} out, $${costUsd.toFixed(5)}`,
        );
      } else if (event.type === "tool_start") {
        console.log(
          `\nTool started: ${event.name}(${JSON.stringify(event.input)})`,
        );
      } else if (event.type === "tool_end") {
        console.log(
          `Tool finished: ${event.name}${event.isError ? " (error)" : ""}`,
        );
      } else if (event.type === "confirm") {
        console.log(
          `\nWaiting for the user to confirm ${event.name}: ${JSON.stringify(event.preview)}`,
        );
      }
    },
  );
} finally {
  await client.close();
}
