# Cœur de l'Univers — Automatisation Industrielle

## Running Locally

Because the codebase uses native ES Modules (`<script type="module">`), open the game through a local HTTP server rather than `file://`:

```bash
npm start
```

Then open `http://localhost:3000` in your browser. (You can also use `python -m http.server 3000` or VS Code Live Server.)

## Project Structure

```text
├── index.html                    # Main HTML shell
├── package.json                  # Project metadata & `npm start` script
├── server.js                     # Zero-dependency local static HTTP server
├── styles/
│   ├── base.css                  # Theme tokens, reset, canvas, shared .panel/.btn
│   ├── hud.css                   # Top bar, pinned tech tracker, dock, minimap, toasts
│   ├── inspector.css             # Right contextual inspector, inventories, recipes, filters
│   └── modals.css                # Tech tree, upgrades rails, periodic table, save modal
└── src/
    ├── main.js                   # Bootstrap & 60 UPS / FPS fixed-timestep loop
    ├── data/
    │   ├── constants.js          # Tile size, world radius, UPS, directions
    │   ├── items.js              # Ores and crafted items catalog
    │   ├── buildings.js          # Building definitions and unlock reset
    │   ├── recipes.js            # Furnace & assembler recipes
    │   ├── techTree.js           # 36-node diamond tech tree & unlock helpers
    │   ├── upgrades.js           # 5 horizontal passive upgrade rails
    │   └── periodicTable.js      # 22-element curated periodic table
    ├── core/
    │   ├── math.js               # PRNG (mulberry32), grid key & heat index helpers
    │   ├── state.js              # Shared mutable game State & resetState
    │   ├── worldGen.js           # Procedural ore patches & planetary hub generation
    │   └── saveSystem.js         # LocalStorage & JSON serialize/deserialize
    ├── sim/
    │   ├── inventory.js          # Inventory helpers, storage queries, insert/extract
    │   ├── entities.js           # Entity CRUD, placement checks, construction ghosts
    │   ├── powerGrid.js          # Pylon network graph, generation & power satisfaction
    │   ├── thermal.js            # Thermal efficiency, heat emission, cooling, diffusion
    │   ├── drones.js             # Construction & deconstruction drone state machine
    │   └── simulation.js         # 60 UPS simulation step & unified Sim facade
    ├── render/
    │   ├── atlas.js              # Procedural 32×32 pixel-art textures & icons
    │   ├── camera.js             # Viewport canvas & world/screen transforms
    │   ├── renderer.js           # World, overlays, entities, ghosts, drones & preview
    │   └── minimap.js            # Interactive minimap renderer
    ├── input/
    │   └── inputHandler.js       # Keyboard shortcuts, mouse pan/zoom, build & minimap input
    └── ui/
        ├── hud.js                # Telemetry HUD, dock, tool selection, toasts
        ├── inspector.js          # Contextual building inspector & actions
        ├── progressionModal.js   # Tech tree, upgrade rails & periodic table views
        ├── saveModal.js          # Save/export/import/new-map modal
        └── index.js              # Unified UI facade & initialization
```
