# 🧑‍💻 Development

Requirements: Node.js 22.23 or later. The project uses the Cloudflare [`cf` CLI](https://www.npmjs.com/package/cf) with Vite.

## 📥️ Setup

```sh
npm i
cp .dev.vars.example .dev.vars
```

Login to [account.heigit.org/manage/key](https://account.heigit.org/manage/key) with GitHub, get an API key, and put it in `.dev.vars`.

> [!IMPORTANT]
>
> Quotas for the free OpenRouteService API:
>
> | API endpoint | Quota per minute | Quota per day |
> | ------------ | ---------------- | ------------- |
> | Directions   | 40               | 2000          |
> | Geocodes     | 100              | 1000          |

## ⚡️ Run the server

```sh
npm run dev
```

The MCP endpoint is served on http://localhost:5173/mcp, try it with the MCP inspector:

```sh
npx @modelcontextprotocol/inspector
```

To try the map view in a real MCP Apps host, use the [`basic-host`](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host) example with `SERVERS='["http://localhost:5173/mcp"]'`.

## 🗺️ Work on the map view

The view lives in `view/`, and is built by Vite into a single `view/dist/map.html` file that the Worker serves as an MCP Apps resource. `cf dev`, `cf build` and `cf deploy` build it automatically (see the plugin in `vite.config.ts`).

To iterate on it in a browser with hot reload and sample data, without an MCP host:

```sh
npm run dev:view
```

Then open http://localhost:5173/map.html (also `?demo=reachable_area`, `?demo=pois`, `?demo=features` and `?demo=along`).

## ✅ Checks

```sh
npm run check
```

Runs formatting and lint checks, type checking, tests and a dry-run deploy. Tests use canned OpenRouteService responses, they do not consume API quota.

Formatting, linting and tests use [Vite+](https://viteplus.dev) (`vp`), configured in `vite.config.ts`. Fix formatting and lint issues with:

```sh
npm run fmt
```

A pre-commit hook (`.vite-hooks/pre-commit`) runs `vp check --fix` on staged files. It is installed by `npm install`, disable it in your clone with `npx vp hooks disable`.

## 📂 Structure

| Path                                          | Content                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| `cloudflare.config.ts`                        | Worker name, compatibility settings, secrets and variables                     |
| `src/index.ts`                                | Worker entry point, stateless MCP handler from the Cloudflare `agents` library |
| `src/landing.ts`, `src/icon.svg`              | Landing page served at the root URL, and the logo                              |
| `src/server.ts`                               | MCP server: tools, prompts and the map resource                                |
| `src/ors.ts`                                  | OpenRouteService API client                                                    |
| `src/analytics.ts`, `stats.sql`               | Anonymous usage statistics with Analytics Engine                               |
| `src/overpass.ts`                             | OpenStreetMap queries through the Overpass API                                 |
| `src/swiss.ts`                                | Official trails from the Swiss geo API                                         |
| `src/weather.ts`                              | Weather forecast from Open-Meteo                                               |
| `src/types.ts`, `src/format.ts`, `src/gpx.ts` | Code shared by the Worker and the view                                         |
| `view/`                                       | Interactive map view (MCP App)                                                 |
| `test/`                                       | Tests                                                                          |

## 🏷️ Release

Update the version in `package.json`, `src/server.ts` and `server.json`, then:

```sh
npm run deploy
```

To update the entry in the [official MCP registry](https://registry.modelcontextprotocol.io), described in `server.json`, install [`mcp-publisher`](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/quickstart.mdx) and run:

```sh
mcp-publisher login github
mcp-publisher publish
```

The registry refuses a version that is already published.

The name `io.github.vemonet/openroute-mcp` is verified through the GitHub login. To publish under a name tied to the domain of the server instead (`dev.workers.vemonet.openroute/openroute-mcp`), the registry checks a public key served by the worker:

```sh
# Key pair, kept out of the repository (needs OpenSSL 3 or later, not the LibreSSL of macOS)
mkdir -p ~/.config/mcp-registry
openssl genpkey -algorithm Ed25519 -out ~/.config/mcp-registry/openroute.pem
# Deploy with the proof served at /.well-known/mcp-registry-auth
MCP_REGISTRY_AUTH="v=MCPv1; k=ed25519; p=$(openssl pkey -in ~/.config/mcp-registry/openroute.pem -pubout -outform DER | tail -c 32 | base64)" npm run deploy
# Log in with the private key, then publish
MCP_PRIVATE_KEY="$(openssl pkey -in ~/.config/mcp-registry/openroute.pem -noout -text | sed -n '/priv:/,/pub:/p' | sed '1d;$d' | tr -d ' :\n')" mcp-publisher login http --domain openroute.vemonet.workers.dev
mcp-publisher publish
```

`MCP_REGISTRY_AUTH` has to be set on every deploy, otherwise the proof is removed and the next login fails.
