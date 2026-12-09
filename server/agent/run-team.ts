import { runAgent, type AgentEvent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { teamAgent } from "./team.ts";

function print(event: AgentEvent): void {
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
}

const client = await connectTravelTools();
try {
  const question =
    process.argv[2] ??
    "Idemo nas dvoje u Lisabon na 4 noći ovog vikenda. Kakvo će biti vreme i koliko nas košta?";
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
