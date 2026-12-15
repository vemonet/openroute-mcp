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

// Builds the Worker described in cloudflare.config.ts. Used by `cf dev`, `cf build` and `cf deploy`.
export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: { printWidth: 160 },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  plugins: lazyPlugins(() => [mapView(), cloudflare()]),
});
