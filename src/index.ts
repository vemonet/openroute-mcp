import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { recordUsage } from "./analytics";
import mapHtml from "../view/dist/map.html?raw";
import { API_KEY_HEADER, orsConfigFromEnv, withUserKey } from "./ors";
import { overpassConfigFromEnv } from "./overpass";
import { SERVER_NAME, SERVER_VERSION, createServer } from "./server";

const list = (value?: string) => {
  const items = (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
};

// Configuration comes from the bindings declared in cloudflare.config.ts
// Stateless: every request gets a fresh server, no Durable Object or session needed
const handler = createMcpHandler(
  ({ requestInfo }) =>
    createServer({
      // Clients can send their own OpenRouteService key in a header, otherwise the shared key is used
      ors: withUserKey(orsConfigFromEnv(env), requestInfo?.headers.get(API_KEY_HEADER)),
      overpass: overpassConfigFromEnv(env),
      mapHtml,
    }),
  {
    route: "/mcp",
    allowedHostnames: list(env.MCP_ALLOWED_HOSTNAMES),
    allowedOriginHostnames: list(env.MCP_ALLOWED_ORIGINS),
  },
);

export default {
  fetch(request, _env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/mcp") {
      // Count usage in the background. The salt of visitor IDs is the API key secret: nothing else to configure.
      ctx.waitUntil(recordUsage(request.clone(), env.USAGE, `openroute-mcp:${env.OPENROUTESERVICE_API_KEY}`, API_KEY_HEADER));
      return handler(request, env, ctx);
    }
    if (url.pathname === "/") {
      return Response.json({
        name: SERVER_NAME,
        version: SERVER_VERSION,
        description: "MCP server to plan routes with OpenRouteService. Connect your MCP client to the /mcp endpoint.",
        mcp: `${url.origin}/mcp`,
        source: "https://github.com/vemonet/openroute-mcp",
      });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler;
