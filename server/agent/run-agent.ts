import { runAgent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { onModelUsage } from "./provider.ts";
import { travelAgent } from "./travel-agent.ts";

onModelUsage((usage) => {
  console.log(
    `\n[${usage.model}] ${usage.inputTokens} in, ${usage.outputTokens} out, $${usage.costUsd.toFixed(5)}`,
  );
});

const client = await connectTravelTools();
try {
  const question = process.argv[2] ?? "Where is it warmer, Rome or Oslo?";
  await runAgent(
    await travelAgent(client),
    [{ role: "user", content: question }],
    (event) => {
      if (event.type === "text") {
        process.stdout.write(event.text);
      } else if (event.type === "tool_start") {
        console.log(
          `\nTool started: ${event.name}(${JSON.stringify(event.input)})`,
        );
      } else {
        console.log(
          `Tool finished: ${event.name}${event.isError ? " (error)" : ""}`,
        );
      }
    },
  );
} finally {
  await client.close();
}
