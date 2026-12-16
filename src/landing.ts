// Landing page of the Worker, shown to people opening its root URL in a browser
import { API_KEY_HEADER } from "./ors";

const REPO_URL = "https://github.com/vemonet/openroute-mcp";

// Logo of each client as an SVG path with its viewBox, drawn in white on the brand colour of the client
const LOGOS = {
  // Model Context Protocol logo, from Simple Icons
  mcp: {
    viewBox: "0 0 24 24",
    path: "M13.85 0a4.16 4.16 0 0 0-2.95 1.217L1.456 10.66a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l9.442-9.442a2.49 2.49 0 0 1 3.541 0 2.49 2.49 0 0 1 0 3.541L8.59 12.97l-.1.1a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l.1-.098 7.03-7.034a2.49 2.49 0 0 1 3.542 0l.049.05a2.49 2.49 0 0 1 0 3.54l-8.54 8.54a1.96 1.96 0 0 0 0 2.755l1.753 1.753a.835.835 0 0 0 1.18 0 .835.835 0 0 0 0-1.18l-1.753-1.753a.266.266 0 0 1 0-.394l8.54-8.54a4.185 4.185 0 0 0 0-5.9l-.05-.05a4.16 4.16 0 0 0-2.95-1.218c-.2 0-.401.02-.6.048a4.17 4.17 0 0 0-1.17-3.552A4.16 4.16 0 0 0 13.85 0m0 3.333a.84.84 0 0 0-.59.245L6.275 10.56a4.186 4.186 0 0 0 0 5.902 4.186 4.186 0 0 0 5.902 0L19.16 9.48a.835.835 0 0 0 0-1.18.835.835 0 0 0-1.18 0l-6.985 6.984a2.49 2.49 0 0 1-3.54 0 2.49 2.49 0 0 1 0-3.54l6.983-6.985a.835.835 0 0 0 0-1.18.84.84 0 0 0-.59-.245",
  },
  claude: {
    viewBox: "0 0 24 24",
    path: "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  },
  vscode: {
    viewBox: "0 0 24 24",
    path: "M23.15 2.587L18.21.21a1.494 1.494 0 0 0-1.705.29l-9.46 8.63-4.12-3.128a.999.999 0 0 0-1.276.057L.327 7.261A1 1 0 0 0 .326 8.74L3.899 12 .326 15.26a1 1 0 0 0 .001 1.479L1.65 17.94a.999.999 0 0 0 1.276.057l4.12-3.128 9.46 8.63a1.492 1.492 0 0 0 1.704.29l4.942-2.377A1.5 1.5 0 0 0 24 20.06V3.939a1.5 1.5 0 0 0-.85-1.352zm-5.146 14.861L10.826 12l7.178-5.448v10.896z",
  },
  goose: {
    viewBox: "6.15 5.08 15.74 15.74",
    path: "M20.316 20.537C21.08 20.3712 21.8904 19.9196 21.8904 19.9196L20.472 18.7513C19.7708 18.1742 19.174 17.4808 18.7074 16.7018C18.0626 15.6254 17.1718 14.7171 16.1083 14.0516L15.589 13.7491C15.411 13.6254 15.2869 13.4326 15.2693 13.2151C15.258 13.0749 15.2916 12.9495 15.37 12.8392C15.6404 12.458 17.0382 10.7995 17.2944 10.5876C17.6242 10.3149 17.9919 10.0881 18.3329 9.82845C18.3814 9.79149 18.4301 9.7547 18.478 9.71717C18.4796 9.71551 18.4821 9.71421 18.4835 9.71273C18.593 9.62634 18.6962 9.53458 18.7783 9.42574C19.0748 9.08248 19.1469 8.77897 19.1645 8.64467C19.1244 8.51542 19.0048 8.22639 18.6713 7.89298C18.8803 7.90579 19.1333 8.07109 19.3627 8.26558C19.5167 8.01947 19.6779 7.75942 19.839 7.49881C19.9465 7.3248 19.7869 7.19456 19.7825 7.1905L19.7816 7.19029L19.7814 7.18937C19.7773 7.18492 19.6471 7.02535 19.4734 7.13292C19.1021 7.36268 18.7309 7.59261 18.4009 7.80158C18.4009 7.80158 18.0097 7.79342 17.5464 8.19352C17.4374 8.27578 17.3456 8.37908 17.2594 8.48828C17.2578 8.48997 17.2563 8.49219 17.255 8.49385C17.2173 8.54158 17.1805 8.59027 17.1437 8.63892C16.8838 8.98013 16.6572 9.34754 16.3845 9.67742C16.1728 9.93376 14.514 11.3313 14.1329 11.6017C14.0225 11.6801 13.8973 11.7139 13.7569 11.7024C13.5396 11.6849 13.3466 11.5607 13.2229 11.3827L12.9205 10.8634C12.2549 9.79964 11.3466 8.90917 10.2701 8.26445C9.49112 7.79787 8.7979 7.20088 8.22055 6.49988L7.05181 5.08154C7.05181 5.08154 6.60006 5.89177 6.43436 6.65593C6.66488 6.9362 7.26617 7.6318 7.9661 8.16305C7.21359 7.8092 6.65729 7.5356 6.21853 7.30676C6.15092 7.80716 6.17729 8.5639 6.24695 9.14991C6.72194 9.35778 7.53069 9.67799 8.35394 9.84812C7.69547 10.0021 6.97304 10.0301 6.41526 10.0192C6.51352 10.3819 6.65023 10.752 6.83411 11.1242C6.91232 11.2964 6.99794 11.4645 7.09044 11.6291C7.38561 11.7102 8.54453 11.8791 9.16121 11.7405C8.54768 11.9595 7.51769 12.3274 7.51769 12.3274C8.30879 13.3117 9.18313 14.1125 9.18313 14.1125C10.5131 13.3973 10.8163 13.2996 11.8138 12.6473C10.1985 13.9616 9.77923 14.4983 9.32578 15.0497L9.00981 15.4931C8.84563 15.7234 8.70313 15.9681 8.58408 16.2246C8.18564 17.0818 7.62171 18.9084 7.62171 18.9084C7.52101 19.2268 7.75432 19.4601 8.06344 19.3501C8.06344 19.3501 9.88974 18.7862 10.7473 18.3878C11.0037 18.2685 11.2487 18.1261 11.4788 17.962L11.9222 17.6461C12.071 17.5237 12.2189 17.4037 12.3812 17.2621C12.3812 17.2621 13.4974 18.5845 14.6448 19.4543C14.6448 19.4543 15.0128 18.4243 15.2318 17.8108C15.093 18.4277 15.2619 19.5866 15.3432 19.8815C15.5074 19.9741 15.6759 20.0597 15.8481 20.1379C16.2205 20.3219 16.5904 20.4585 16.9531 20.5567C16.9424 19.9987 16.9702 19.2766 17.1242 18.6181C17.2944 19.4413 17.6144 20.2502 17.8225 20.725C18.4085 20.7947 19.1653 20.821 19.6657 20.7534C19.4368 20.3147 19.1632 19.758 18.8094 19.0059C19.3406 19.7058 20.0363 20.3071 20.3166 20.5376L20.316 20.537Z",
  },
};

interface InstallLink {
  label: string;
  href: string;
  /** Brand colour of the client, used as button background */
  color: string;
  logo: keyof typeof LOGOS;
}

/** Links opening the "add MCP server" dialog of each client, prefilled with the endpoint of this deployment. */
function installLinks(mcpUrl: string): InstallLink[] {
  const url = encodeURIComponent(mcpUrl);
  const vscode = encodeURIComponent(JSON.stringify({ type: "http", url: mcpUrl }));
  const description = encodeURIComponent("Plan hiking and cycling routes with OpenRouteService");
  return [
    {
      label: "Install in Goose",
      color: "#000000",
      logo: "goose",
      href: `https://goose-docs.ai/extension/?url=${url}&type=streamable_http&id=openroute&name=OpenRoute&description=${description}`,
    },
    {
      label: "Add to Claude",
      color: "#d97757",
      logo: "claude",
      href: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=OpenRoute&connectorUrl=${url}`,
    },
    {
      label: "Install in VS Code",
      color: "#007acc",
      logo: "vscode",
      href: `https://insiders.vscode.dev/redirect/mcp/install?name=openroute&config=${vscode}`,
    },
    // Not an install link: the entry of this server in the MCP registry
    { label: "MCP Registry", color: "#000000", logo: "mcp", href: "https://vemonet.github.io/mcp-registry?server=dev.workers.vemonet.openroute/openroute-mcp" },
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
h2 { font-size: 19px; font-weight: 600; color: color-mix(in srgb, var(--fg) 45%, var(--muted)); margin: 44px 0 12px; }
p { margin: 0 0 12px; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
code { font: 14px ui-monospace, SFMono-Regular, Menlo, monospace; }
.endpoint { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 16px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; }
.endpoint code { flex: 1; padding: 8px 0; overflow-x: auto; white-space: nowrap; user-select: all; }
.endpoint button { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 7px; background: none; color: var(--muted); cursor: pointer; }
.endpoint button:hover { background: color-mix(in srgb, var(--fg) 8%, transparent); color: var(--fg); }
.endpoint button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.endpoint svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.endpoint .done, .endpoint .copied .copy { display: none; }
.endpoint .copied .done { display: block; color: var(--accent); }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
.buttons a { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 8px; border: 1px solid rgb(255 255 255 / 0.18); color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; }
.buttons a:hover { filter: brightness(1.12); text-decoration: none; }
.buttons svg { width: 16px; height: 16px; fill: currentColor; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: auto 1fr; gap: 14px; align-items: start; }
li svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.features { background: var(--card); border: 1px solid var(--line); border-radius: 10px; }
.features > li { display: block; }
.features summary { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: start; padding: 14px 16px; cursor: pointer; list-style: none; border-radius: 10px; }
.features summary::-webkit-details-marker { display: none; }
.features summary:hover { background: color-mix(in srgb, var(--fg) 4%, transparent); }
.features summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.features summary .chevron { width: 18px; height: 18px; padding: 0; margin-top: 9px; background: none; color: var(--muted); transition: transform 0.15s; }
.features [open] > summary .chevron { transform: rotate(180deg); }
.prompts { padding: 0 16px 14px 66px; }
.prompts li { display: flex; align-items: center; gap: 12px; padding: 8px 12px; margin-top: 6px; border-radius: 8px; background: color-mix(in srgb, var(--fg) 5%, transparent); font-size: 15px; }
.prompts div { flex: 1; }
.prompts code { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }
.prompts .badge { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); cursor: help; }
.prompts .badge svg { width: 14px; height: 14px; padding: 0; border-radius: 0; background: none; }
@media (max-width: 520px) { .prompts { padding-left: 16px; } }
.features li + li { border-top: 1px solid var(--line); }
.features svg { width: 36px; height: 36px; padding: 8px; border-radius: 9px; color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); }
.features strong { display: block; }
.features span { color: var(--muted); font-size: 15px; }
.notes li { padding: 7px 0; font-size: 15px; color: var(--muted); }
.notes svg { width: 18px; height: 18px; margin-top: 3px; }
footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
`;

// Line icons of the two lists, as the content of a 24x24 SVG
const ICONS = {
  map: '<path d="m9 4-6 3v13l6-3 6 3 6-3V4l-6 3z"/><path d="M9 4v13M15 7v13"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  weather:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  warning: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  globe:
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
};
// Icons of the copy button: two overlapping sheets, and a check mark shown once the URL is copied
const COPY_ICON = '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/>';
const CHECK_ICON = '<path d="M20 6 9 17l-5-5"/>';
// Copies the endpoint URL and shows the check mark for two seconds
// When the clipboard is not available (blocked by the browser, or page not served over HTTPS), the URL is selected instead
const COPY_SCRIPT = `
const button = document.getElementById("copy");
const url = document.getElementById("endpoint");
button.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(url.textContent);
  } catch {
    getSelection().selectAllChildren(url);
    if (!document.execCommand("copy")) return;
  }
  button.classList.add("copied");
  setTimeout(() => button.classList.remove("copied"), 2000);
});
`;
const CHEVRON_ICON = '<path d="m6 9 6 6 6-6"/>';

/** One row of "What it can do": click it to show an example prompt for each tool behind it. */
// Tools opening the interactive map, marked with a badge in the examples
const INTERACTIVE_TOOLS = new Set(["create_route_from_to", "get_reachable_area", "show_map"]);
const MAP_BADGE = `<span class="badge" title="Shown on an interactive map" role="img" aria-label="Shown on an interactive map"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.map}</svg></span>`;

function feature(name: keyof typeof ICONS, title: string, text: string, prompts: [prompt: string, tool: string][]): string {
  const examples = prompts
    .map(([prompt, tool]) => `<li><div>${prompt}<code>${tool}</code></div>${INTERACTIVE_TOOLS.has(tool) ? MAP_BADGE : ""}</li>`)
    .join("\n");
  return `<li><details>
<summary>${icon(name)}<div><strong>${title}</strong><span>${text}</span></div><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true">${CHEVRON_ICON}</svg></summary>
<ul class="prompts">
${examples}
</ul>
</details></li>`;
}

const icon = (name: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const DESCRIPTION = "MCP server to plan hiking, biking or driving routes with OpenRouteService and OpenStreetMap, shown on an interactive map.";
// Image of link previews (Open Graph): the screenshot of the README, served by GitHub since link previews do not accept SVG
const PREVIEW_IMAGE = "https://raw.githubusercontent.com/vemonet/openroute-mcp/main/docs/screenshot.png";

/** HTML page describing the server: endpoint, install links, what it does and what it records. */
export function landingPage(origin: string, version: string): string {
  const mcpUrl = `${origin}/mcp`;
  const buttons = installLinks(mcpUrl)
    .map(({ label, href, color, logo }) => {
      const logoSvg = `<svg viewBox="${LOGOS[logo].viewBox}" aria-hidden="true"><path d="${LOGOS[logo].path}"/></svg>`;
      return `<a href="${href.replaceAll("&", "&amp;")}" style="background:${color}">${logoSvg}${label}</a>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenRoute MCP</title>
<meta name="description" content="${DESCRIPTION}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="OpenRoute MCP">
<meta property="og:title" content="OpenRoute MCP">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:url" content="${origin}/">
<meta property="og:image" content="${PREVIEW_IMAGE}">
<meta property="og:image:alt" content="A hiking route shown on the interactive map of OpenRoute MCP">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<style>${STYLE}</style>
</head>
<body>
<main>
<header><img src="/icon.svg" alt=""><h1>OpenRoute MCP</h1></header>
<p>A <a href="https://modelcontextprotocol.io">Model Context Protocol</a> server that lets AI agents plan hiking, biking or driving routes with <a href="https://heigit.org/smart-mobility/#openrouteservice">OpenRouteService</a> and <a href="https://www.openstreetmap.org">OpenStreetMap</a>.</p>

<h2>Connect</h2>
<p>Add this URL as a remote MCP server (streamable HTTP) in your client:</p>
<div class="endpoint">
<code id="endpoint">${mcpUrl}</code>
<button id="copy" type="button" title="Copy the URL" aria-label="Copy the URL">
<svg class="copy" viewBox="0 0 24 24" aria-hidden="true">${COPY_ICON}</svg>
<svg class="done" viewBox="0 0 24 24" aria-hidden="true">${CHECK_ICON}</svg>
</button>
</div>
<div class="buttons">${buttons}</div>

<h2>What it can do</h2>
<ul class="features">
${feature(
  "search",
  "Search the map",
  'Addresses and place names, and drinking water, huts, viewpoints or other OpenStreetMap features in an area, through the <a href="https://wiki.openstreetmap.org/wiki/Overpass_API">Overpass API</a>. In clients supporting <a href="https://modelcontextprotocol.io/extensions/apps/overview">MCP Apps</a>, the places worth showing are drawn on an interactive map.',
  [
    ["Where is the Cabane de Moiry?", "search_location_coordinates"],
    ["What is at 46.0207, 7.7491?", "get_coordinates_object"],
    ["Show the restaurants and supermarkets around Zermatt station", "search_pois"],
    ["Find the mountain huts and viewpoints around Grindelwald", "search_osm_features"],
    ["Show the mountain huts and viewpoints around Grindelwald on a map", "show_map"],
  ],
)}
${feature(
  "route",
  "Create routes",
  "Through any waypoints or along known waymarked hiking and cycling trails, with distance, duration, elevation gain and the places found along the way. The route is shown on an interactive map where you can drag the stops, change the route type and download the GPX file.",
  [
    ["Plan a nice biking route to go from Lausanne to Montreux", "create_route_from_to"],
    ["Where can I refill water along a hike from Zinal to the Cabane du Grand Mountet?", "create_route_from_to"],
    ["Which waymarked hiking trails go through Kandersteg?", "search_known_routes"],
  ],
)}
${feature("clock", "Reachable areas", "How far you can get on foot, by bike or by car within a given time or distance.", [
  ["How far can I get in 30 minutes by bike from Lausanne station?", "get_reachable_area"],
])}
${feature(
  "weather",
  "Check the weather",
  'Current conditions and forecast at the start, the end or the high points of a route, from <a href="https://open-meteo.com">Open-Meteo</a>.',
  [["What will the weather be this weekend in Zinal and at the Cabane du Grand Mountet?", "get_weather_forecast"]],
)}
</ul>

<h2>Good to know</h2>
<ul class="notes">
<li>${icon("warning")}<div>Routes are informative only: always check them against official maps and current conditions.</div></li>
<li>${icon("key")}<div>The server uses a shared OpenRouteService key with limited quotas. Send your own in the <code>${API_KEY_HEADER}</code> header to use your quota.</div></li>
<li>${icon("shield")}<div>Usage statistics include a monthly rotating visitor ID. Send <code>DNT: 1</code> to opt out. No IP address, coordinates, search text or API key is stored.</div></li>
<li>${icon("globe")}<div>Your searches are sent to <a href="https://heigit.org/smart-mobility/#openrouteservice">OpenRouteService</a>, the <a href="https://wiki.openstreetmap.org/wiki/Overpass_API">Overpass API</a>, <a href="https://open-meteo.com">Open-Meteo</a> and, in Switzerland, the <a href="https://api3.geo.admin.ch">Swiss geo API</a> to compute the results.</div></li>
</ul>

<footer>Version ${version} · <a href="${REPO_URL}">Source code and documentation</a> · Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors</footer>
</main>
<script>${COPY_SCRIPT}</script>
</body>
</html>`.replaceAll('<a href="http', '<a target="_blank" rel="noopener noreferrer" href="http');
}
