import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export interface ToolOutput {
  text: string;
  isError: boolean;
}

const serverPath = fileURLToPath(
  new URL("../mcp/travel-server.ts", import.meta.url),
);

export async function connectTravelTools(): Promise<Client> {
  const client = new Client({ name: "travel-agent", version: "0.1.0" });
  await client.connect(
    new StdioClientTransport({ command: "npx", args: ["tsx", serverPath] }),
  );
  return client;
}

export async function runMcpTool(
  client: Client,
  name: string,
  input: unknown,
): Promise<ToolOutput> {
  try {
    const result = await client.callTool({
      name,
      arguments: input as Record<string, unknown>,
    });
    const blocks = Array.isArray(result.content) ? result.content : [];
    const text = blocks
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("\n");
    return { text, isError: result.isError === true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Nepoznata greška.";
    return { text: message, isError: true };
  }
}
