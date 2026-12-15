import { existsSync, readFileSync } from "node:fs";
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

// Proof of ownership of the domain for the MCP registry, kept in a local file that is not committed (see CONTRIBUTING)
const REGISTRY_AUTH_FILE = `${import.meta.dirname}/.mcpregistry_auth`;
const registryAuth = existsSync(REGISTRY_AUTH_FILE) ? readFileSync(REGISTRY_AUTH_FILE, "utf8").trim() : "";

// Deployed with `cf deploy` to https://openroute.<account subdomain>.workers.dev
export default defineConfig({
  worker: {
    name: "openroute",
    compatibilityDate: "2026-12-08",
    // agents/mcp/server uses AsyncLocalStorage
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    // Invocation logs record request headers, which can carry a user's API key: keep them off
    observability: { enabled: true, logs: { invocationLogs: false } },
    env: {
      // OpenRouteService API key, get one at https://heigit.org/smart-mobility/#openrouteservice
      // Local development: put it in .dev.vars
      // Production: `npm run deploy` uploads it from .dev.vars, or later
      //   cf workers secrets update OPENROUTESERVICE_API_KEY --worker openroute --text <key>
      OPENROUTESERVICE_API_KEY: bindings.secret(),
      // Anonymous usage statistics (tool calls per monthly visitor ID, no IP stored), see src/analytics.ts
      // Query them with `npm run stats`. Remove this line to disable them.
      USAGE: bindings.analyticsEngineDataset({ name: "openroute_mcp" }),
      // Services used, change them here or with environment variables when running cf dev or cf deploy
      OPENROUTESERVICE_API_URL: bindings.text(process.env.OPENROUTESERVICE_API_URL || "https://api.heigit.org/openrouteservice"),
      OVERPASS_API_URL: bindings.text(process.env.OVERPASS_API_URL || "https://overpass-api.de/api/interpreter"),
      // Content of .mcpregistry_auth ("v=MCPv1; k=ed25519; p=<public key>"), served at /.well-known/mcp-registry-auth
      // Only needed to publish the server under a domain-based name
      MCP_REGISTRY_AUTH: bindings.text(process.env.MCP_REGISTRY_AUTH || registryAuth),
      // Only needed with a custom domain or browser-based MCP clients, see README
      MCP_ALLOWED_HOSTNAMES: bindings.text(process.env.MCP_ALLOWED_HOSTNAMES || ""),
      MCP_ALLOWED_ORIGINS: bindings.text(process.env.MCP_ALLOWED_ORIGINS || ""),
    },
  },
});
