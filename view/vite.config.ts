import { defineConfig } from "vite-plus";
import { viteSingleFile } from "vite-plugin-singlefile";

// Builds the MCP Apps map view into a single self-contained view/dist/map.html
// (JS, CSS and Leaflet inlined), imported as a string by the Worker.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: { input: `${import.meta.dirname}/map.html` },
  },
});
