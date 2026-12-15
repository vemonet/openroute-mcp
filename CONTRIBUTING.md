# 🧑‍💻 Development

Requirements: Node.js 22.23 or later. The project uses the Cloudflare [`cf` CLI](https://www.npmjs.com/package/cf) with Vite.

## 📥️ Setup

```sh
npm i
echo "OPENROUTESERVICE_API_KEY=YOUR_API_KEY" > .dev.vars
npx cf auth login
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

A release takes one command. Commit messages follow [conventional commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `doc:`...), the changelog is generated from them.

```sh
npm version minor
```

`npm version patch|minor|major` needs a clean working tree, the [GitHub CLI](https://cli.github.com) and [`mcp-publisher`](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/quickstart.mdx). Its hooks in `package.json` run the `release:*` tasks listed in `vite.config.ts`:

1. `preversion`: runs the checks
2. Bumps the version in `package.json`, the single source used by the server
3. `version` > `release:prepare`: copies it to `server.json` and regenerates `CHANGELOG.md` with [git-cliff](https://git-cliff.org), configured in `cliff.toml`
4. Commits and tags `v<version>`
5. `postversion` > `release:github`: pushes the commit and the tag, and creates the GitHub release with the changelog of this version
6. `postversion` > `release:deploy`: deploys the worker and publishes `server.json` to the [official MCP registry](https://registry.modelcontextprotocol.io)

If a step fails after the tag is made, fix the cause and run the remaining task by hand, e.g. `vp run release:deploy`. The registry refuses a version that is already published.

### 🔑 Registry key, once

The name of the registry entry, `dev.workers.vemonet.openroute/openroute-mcp`, is tied to the domain of the server: the registry checks a public key served by the worker at `/.well-known/mcp-registry-auth`.

Put the existing key you have in `~/.config/openroute.pem`, or generate one:

```sh
# Key pair, kept out of the repository (needs OpenSSL 3 or later, not the LibreSSL of macOS)
mkdir -p ~/.config/mcp-registry
openssl genpkey -algorithm Ed25519 -out ~/.config/mcp-registry/openroute.pem
# Public key in a local file, not committed, that every deploy picks up
echo "v=MCPv1; k=ed25519; p=$(openssl pkey -in ~/.config/mcp-registry/openroute.pem -pubout -outform DER | tail -c 32 | base64)" > .mcpregistry_auth
```

The `release:deploy` task reads the private key from `~/.config/mcp-registry/openroute.pem`, or from the path in `MCP_REGISTRY_KEY`. Without the `.mcpregistry_auth` file, e.g. on another machine, the deploy removes the proof and the next login fails.
