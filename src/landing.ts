// Landing page of the Worker, shown to people opening its root URL in a browser
import { API_KEY_HEADER } from "./ors";

const REPO_URL = "https://github.com/vemonet/openroute-mcp";

/** Links opening the "add MCP server" dialog of each client, prefilled with the endpoint of this deployment. */
function installLinks(mcpUrl: string): { label: string; href: string }[] {
  const url = encodeURIComponent(mcpUrl);
  const vscode = encodeURIComponent(JSON.stringify({ type: "http", url: mcpUrl }));
  const description = encodeURIComponent("Plan hiking and cycling routes with OpenRouteService");
  return [
    { label: "Add to Claude", href: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=OpenRoute&connectorUrl=${url}` },
    { label: "Install in VS Code", href: `https://insiders.vscode.dev/redirect/mcp/install?name=openroute&config=${vscode}` },
    {
      label: "Install in Goose",
      href: `https://goose-docs.ai/extension/?url=${url}&type=streamable_http&id=openroute&name=OpenRoute&description=${description}`,
    },
  ];
}

const STYLE = `
:root { color-scheme: light dark; --fg: #1a1a18; --muted: #5f5f5a; --bg: #fbfaf7; --card: #fff; --line: #e4e2da; --accent: #1f8a5b; }
@media (prefers-color-scheme: dark) { :root { --fg: #ecebe6; --muted: #a3a29b; --bg: #161614; --card: #1f1f1c; --line: #33332e; --accent: #4cc38a; } }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--fg); background: var(--bg); }
main { max-width: 680px; margin: 0 auto; padding: 56px 24px 72px; }
header { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; }
header img { width: 56px; height: 56px; }
h1 { font-size: 28px; margin: 0; }
h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin: 40px 0 10px; }
p { margin: 0 0 12px; }
a { color: var(--accent); }
code { font: 14px ui-monospace, SFMono-Regular, Menlo, monospace; }
.endpoint { display: block; padding: 14px 16px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; overflow-x: auto; user-select: all; }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
.buttons a { padding: 8px 14px; border-radius: 8px; background: var(--accent); color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; }
@media (prefers-color-scheme: dark) { .buttons a { color: #10100f; } }
ul { margin: 0; padding-left: 20px; }
li { margin-bottom: 4px; }
footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
`;

/** HTML page describing the server: endpoint, install links, what it does and what it records. */
export function landingPage(origin: string, version: string): string {
  const mcpUrl = `${origin}/mcp`;
  const buttons = installLinks(mcpUrl)
    .map(({ label, href }) => `<a href="${href.replaceAll("&", "&amp;")}">${label}</a>`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenRoute MCP</title>
<meta name="description" content="MCP server to plan hiking, biking or driving routes with OpenRouteService and OpenStreetMap, shown on an interactive map.">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<style>${STYLE}</style>
</head>
<body>
<main>
<header><img src="/icon.svg" alt=""><h1>OpenRoute MCP</h1></header>
<p>A <a href="https://modelcontextprotocol.io">Model Context Protocol</a> server that lets AI assistants plan hiking, biking or driving routes with OpenRouteService and OpenStreetMap, and show them on an interactive map.</p>

<h2>Connect</h2>
<p>Add this URL as a remote MCP server (streamable HTTP) in your client:</p>
<code class="endpoint">${mcpUrl}</code>
<div class="buttons">${buttons}</div>

<h2>What it can do</h2>
<ul>
<li>Find the coordinates of a place, or the places around coordinates</li>
<li>Create a route through waypoints, with distance, duration, elevation profile and GPX download</li>
<li>Compute the area reachable within a given time or distance</li>
<li>Search points of interest, drinking water, huts, viewpoints and other OpenStreetMap features, in an area or along a route</li>
<li>Find known waymarked hiking and cycling routes to go through</li>
</ul>

<h2>Good to know</h2>
<ul>
<li>Routes are informative only: always check them against official maps and current conditions.</li>
<li>The server uses a shared OpenRouteService key with limited quotas. Send your own in the <code>${API_KEY_HEADER}</code> header to use your quota.</li>
<li>Requests are counted anonymously (tool name and a monthly rotating visitor ID). No IP address, coordinates, search text or API key is stored.</li>
<li>Your searches are sent to <a href="https://openrouteservice.org">OpenRouteService</a>, the <a href="https://wiki.openstreetmap.org/wiki/Overpass_API">Overpass API</a> and, in Switzerland, the <a href="https://api3.geo.admin.ch">Swiss geo API</a> to compute the results.</li>
</ul>

<footer>Version ${version} · <a href="${REPO_URL}">Source code and documentation</a> · Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors</footer>
</main>
</body>
</html>`;
}
