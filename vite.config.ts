import { readFileSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import { type Plugin, build, defineConfig, lazyPlugins } from "vite-plus";

/** Build the map view before the Worker, which imports view/dist/map.html as a string. */
function mapView(): Plugin {
  let built: Promise<unknown> | undefined;
  return {
    name: "openroute:map-view",
    async buildStart() {
      built ??= build({ configFile: "view/vite.config.ts", logLevel: "warn" });
      await built;
    },
  };
}

// --- Release tasks, run by the hooks of `npm version` (see package.json and CONTRIBUTING)

const readJson = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
// Read when a task starts: in the `version` and `postversion` hooks, package.json already has the new version
const version: string = readJson("package.json").version;
const tag = `v${version}`;
// server.json, the manifest of the MCP registry, repeats the version: replace the top-level field in place to keep the formatting of the file
const syncVersion = `node -e 'const fs = require("fs"); fs.writeFileSync("server.json", fs.readFileSync("server.json", "utf8").replace(/^  "version": "[^"]*"/m, "  \\"version\\": \\"${version}\\""))'`;
// The MCP registry entry is tied to the domain of the remote URL declared in server.json
const registryDomain = new URL(readJson("server.json").remotes[0].url).host;
// Ed25519 private key proving the ownership of this domain, as the 64 hex characters expected by mcp-publisher
const registryKeyFile = process.env.MCP_REGISTRY_KEY ?? "$HOME/.config/mcp-registry/openroute.pem";
const registryKeyHex = `openssl pkey -in "${registryKeyFile}" -noout -text | sed -n '/priv:/,/pub:/p' | sed '1d;$d' | tr -d ' :\\n'`;

// Builds the Worker described in cloudflare.config.ts. Used by `cf dev`, `cf build` and `cf deploy`.
export default defineConfig({
  run: {
    tasks: {
      // `version` hook: prepare the files of the release commit made by npm
      "release:prepare": {
        cache: false,
        command: [
          syncVersion, // copy the new version to server.json
          `git-cliff --tag ${tag} --output CHANGELOG.md`, // regenerate the changelog from the commits
          "git add server.json CHANGELOG.md", // include both in the release commit
        ],
      },
      // `postversion` hook, first half: publish the release on GitHub
      "release:github": {
        cache: false,
        command: [
          "git push --follow-tags", // the release commit and its tag
          `git-cliff --latest --strip all | gh release create ${tag} --title ${tag} --notes-file -`, // release with the changelog of this version as body
        ],
      },
      // `postversion` hook, second half: put the release online
      "release:deploy": {
        cache: false,
        command: [
          "npm run deploy", // the worker on Cloudflare
          `mcp-publisher login http --domain ${registryDomain} --private-key "$(${registryKeyHex})"`, // prove the ownership of the domain
          "mcp-publisher publish", // server.json to the MCP registry
        ],
      },
    },
  },
  staged: {
    "*": ["vp fmt", "vp check --fix"],
  },
  fmt: { printWidth: 160 },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  plugins: lazyPlugins(() => [mapView(), cloudflare()]),
});
