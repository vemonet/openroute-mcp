# 🪵 Changelog

## [1.0.0](https://github.com/vemonet/openroute-mcp/compare/v0.0.4..v1.0.0) - 2026-12-15

### ⚙️ Continuous Integration

- Update deploy url in registry server.json - ([63681dd](https://github.com/vemonet/openroute-mcp/commit/63681ddfa2ce4bc7b88ef585708a9e112a7747e0))

### ⛰️ Features

- [**breaking**] Migrate from python to TS to deploy on cloudflare workers free plan - ([02b8e94](https://github.com/vemonet/openroute-mcp/commit/02b8e94e3929e5457fb7aeb28eb63664d13b7a45))
- [**breaking**] Merge search_osm_routes into search_known_routes - ([96a5755](https://github.com/vemonet/openroute-mcp/commit/96a575530c66b5c696ebcf6d4a09351d8d2c1080))
- Logo, landing page and explicit tool annotations - ([2eaa863](https://github.com/vemonet/openroute-mcp/commit/2eaa863bd57a2626fabd247405f29ed54f0f1f2e))
- Landing page with client logos on install buttons and icon lists - ([6804b5c](https://github.com/vemonet/openroute-mcp/commit/6804b5c35c67e4e82c9c10ec078cba35f9ffe5c3))
- Weather forecast tool, landing page polish - ([2782c70](https://github.com/vemonet/openroute-mcp/commit/2782c70f1d26a75eeafa0b9124ceff0f94b28527))
- Weather forecast tool, landing page polish - ([3a5b561](https://github.com/vemonet/openroute-mcp/commit/3a5b5613c98248354358a3667469638f12e173d9))
- Weather forecast tool, landing page polish, registry domain proof - ([45953c7](https://github.com/vemonet/openroute-mcp/commit/45953c756d0ae5b4acbde84ffb8e8bcff620f874))

### 📚 Documentation

- Add install buttons for VS Code, Cursor, Goose, Claude and Codex - ([a5069fa](https://github.com/vemonet/openroute-mcp/commit/a5069fa8fcc522f586ed67a5d1d30b3479bed6f9))
- Readme - ([9f22c51](https://github.com/vemonet/openroute-mcp/commit/9f22c5162f1aa8ab323686e08e8bd270f9c518f2))
- Readme - ([bb2c6ea](https://github.com/vemonet/openroute-mcp/commit/bb2c6eab4f8f2ec1bcc26b8fe3438f1dede1ae60))
- Readme - ([23f3548](https://github.com/vemonet/openroute-mcp/commit/23f3548aef7777822103ac16748036ccc963fea8))
- Registry manifest for the remote server, install buttons - ([b7c174b](https://github.com/vemonet/openroute-mcp/commit/b7c174bd0ffef6100491f50eb101d4bc0c007f89))
- Improve landing - ([c803c33](https://github.com/vemonet/openroute-mcp/commit/c803c336c36e95a2eb24b84b6c81ad5acc88f0b0))
- Improve official MCP registry verification docs - ([80452bc](https://github.com/vemonet/openroute-mcp/commit/80452bccc4976c40d103c9f9d3410ed7cd9274f3))
- Update screenshot - ([a0736e6](https://github.com/vemonet/openroute-mcp/commit/a0736e6658a90105fd2066739ac759f4a1d35795))
- Readme - ([816e732](https://github.com/vemonet/openroute-mcp/commit/816e732f789ffe39e981f28edfa67ad5d1d971cb))

### 🚜 Refactor

- Drop passing the api key through args, now header only - ([1ce8714](https://github.com/vemonet/openroute-mcp/commit/1ce8714defde7b651f0d13e830d5402cc6e5e769))

### 🛠️ Miscellaneous Tasks

- Update mcp registry server config - ([18499d5](https://github.com/vemonet/openroute-mcp/commit/18499d51e6bada8a47e17678c6f157da5a7e7842))
- Migrate to Vite+ with pre-commit hook, no map for geocoding tools - ([7cf9906](https://github.com/vemonet/openroute-mcp/commit/7cf9906fa7d97e8c6af3aa733e1b80d6c9102d01))
- Release workflow with npm version, git-cliff and gh - ([cd1803b](https://github.com/vemonet/openroute-mcp/commit/cd1803b12a30428bc5cbef7ad0ca388c5b8da91c))
- Run vp fmt on staged files before vp check - ([88e39b5](https://github.com/vemonet/openroute-mcp/commit/88e39b5ffb24f0e2aa74be190992cd8026d02e67))

### 🧩 Other

- Map view: flat icon buttons, route type dropdown with icons, themed map controls, icons on statistics, cleaner lists - ([c56c9ba](https://github.com/vemonet/openroute-mcp/commit/c56c9badc5c0243c5c297a9548185939376345f9))

## [0.0.4](https://github.com/vemonet/openroute-mcp/compare/v0.0.3..v0.0.4) - 2026-01-31

### ⛰️ Features

- HTML route returned as MCP app - ([8c8f358](https://github.com/vemonet/openroute-mcp/commit/8c8f3580ea54c0f8b78217d7baf2bc9c8c6ba75f))

### 📚 Documentation

- Improve MCP `server.json` config - ([ab5e957](https://github.com/vemonet/openroute-mcp/commit/ab5e957017dc0ce90a4c1817179fd42a090c81a7))

## [0.0.3](https://github.com/vemonet/openroute-mcp/compare/v0.0.2..v0.0.3) - 2025-10-10

### ⛰️ Features

- Add official mcp registry `server.json` config file - ([025f3c6](https://github.com/vemonet/openroute-mcp/commit/025f3c6664a3e43a67434caa8998785632a227e5))

### 🛠️ Miscellaneous Tasks

- Improve MCP registry `server.json` - ([2e7d2ab](https://github.com/vemonet/openroute-mcp/commit/2e7d2abb4e6a7896420acfcc8d5c92e584d56a83))

## [0.0.2](https://github.com/vemonet/openroute-mcp/compare/v0.0.1..v0.0.2) - 2025-10-08

### ⛰️ Features

- Enable configuration through CLI arguments, improve `Dockerfile` - ([944e63c](https://github.com/vemonet/openroute-mcp/commit/944e63ce3c6b885f0d559ea5951575aa8e447574))
- Add `--debug` flag to enable more debugging logs, fix API key check - ([8d7b52b](https://github.com/vemonet/openroute-mcp/commit/8d7b52b3e613bab537d89493a6b7464a9088a24b))

### 🐛 Bug Fixes

- Fix docker host - ([d17ae86](https://github.com/vemonet/openroute-mcp/commit/d17ae8620582ee835da50cebb8fccc055c0bb73d))

## [0.0.1](https://github.com/vemonet/openroute-mcp/tree/v0.0.1) - 2025-10-08

### ⛰️ Features

- Initial commit - ([bd92846](https://github.com/vemonet/openroute-mcp/commit/bd92846aa6c804a2ddbc5003d1643bc169b312da))
- Add `search_pois` tool - ([56532d6](https://github.com/vemonet/openroute-mcp/commit/56532d68f226d141e9285f194a7e8a926f7713df))
- Properly generate and return as resource a PNG image of the route, and a HTML file to visualize the route with openstreetmap - ([a7848cc](https://github.com/vemonet/openroute-mcp/commit/a7848cccbb10d16495ad7a9bd45f13c7299cf4af))
- Add `get_coordinates_object` and `get_reachable_area` tools - ([267fded](https://github.com/vemonet/openroute-mcp/commit/267fded7265acffdbcaf1a0bd5e33157def761f8))

### 📚 Documentation

- Update readme - ([e65be2b](https://github.com/vemonet/openroute-mcp/commit/e65be2b07189f1d0f1d387e7075d9777fc88e142))

<!-- generated by git-cliff -->
