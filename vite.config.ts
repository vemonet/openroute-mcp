import { cloudflare } from "@cloudflare/vite-plugin";
import { type Plugin, build, defineConfig } from "vite";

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
  plugins: [mapView(), cloudflare()],
});
