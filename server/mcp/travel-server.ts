import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerBudgetTool } from "./tools/budget.ts";
import { registerClimateTool } from "./tools/climate.ts";
import { registerForecastTool } from "./tools/forecast.ts";
import { registerTripWeatherTool } from "./tools/trip-weather.ts";
import { registerWeatherTool } from "./tools/weather.ts";

const server = new McpServer({ name: "travel-tools", version: "0.1.0" });

registerWeatherTool(server);
registerForecastTool(server);
registerClimateTool(server);
registerTripWeatherTool(server);
registerBudgetTool(server);

await server.connect(new StdioServerTransport());
