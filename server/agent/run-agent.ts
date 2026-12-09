import { runAgent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { travelAgent } from "./travel-agent.ts";
const client = await connectTravelTools();
try {
  const question = process.argv[2] ?? "Gde je toplije, u Rimu ili Oslu?";
  await runAgent(
    await travelAgent(client),
    [{ role: "user", content: question }],
    (event) => {
      if (event.type === "text") {
        process.stdout.write(event.text);
      } else if (event.type === "tool_start") {
        console.log(
          `\nAlat počinje: ${event.name}(${JSON.stringify(event.input)})`,
        );
      } else {
        console.log(
          `Alat završen: ${event.name}${event.isError ? " (greška)" : ""}`,
        );
      }
    },
  );
} finally {
  await client.close();
}
