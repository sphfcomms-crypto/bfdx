# Bellglass Arcade

Bellglass Arcade is a 3D coastal carnival physics puzzle game built with React, TypeScript, Three.js, Tailwind CSS, and Vite. Looking out across sunlit beach sand over a lacquered blue-and-gold cannon, players blast glossy star-swirl cannonballs into stacks of star-stamped wood blocks, ribbed tin cans, fluted cones, and sweeping timber beams balanced on striped boardwalk platforms—knocking every marked target into the sand before running out of balls.

---

## Core Gameplay & Controls

- **Portrait-First Framing:** Vertical 9:16 central aiming view tailored for mobile and portrait screens, expanding seamlessly across the turquoise shore, palm grove, and distant beach huts on wide desktop displays.
- **Aim & Fire (Mouse / Touch):** Hover, tap, or drag anywhere across the stack to tilt the cannon and preview the curved 15-bead trajectory arc and concentric landing reticle. Release to fire; sliding down to the bottom cannon rim cancels the shot cleanly.
- **Keyboard Shortcuts:**
  - `Arrow Keys` / `W A S D`: Nudge cannon aim
  - `Space` / `Enter`: Fire cannon (or advance/continue from Title & Outcome screens)
  - `R`: Restart current stack
  - `G`: Open Level Gallery
  - `B`: Open Pier Workshop & Style Packs Store
  - `P` / `Esc`: Toggle Settings & Pause menu
  - `M`: Mute / unmute procedural sound effects
- **Physics & Cascades:**
  - Substepped 3D rigid-body approximation (`BellglassSimulation`) tuned for deterministic results across 20 Hz to 240 Hz frame rates without fast-ball tunneling.
  - Material-specific reactions: tin cans skid and ring on their rims, wood blocks land with a thud, loose cannonballs roll across platforms into neighboring stacks, and off-center hits on long crossbeams spin and sweep adjacent towers.
  - On the final ball, the round waits for moving balls and tipping pieces to settle before evaluating the outcome.

---

## 24-Level Campaign & Scoring

Bellglass Arcade features **24 handcrafted levels** organized into **4 coastal chapters** (6 stages each), unlocking sequentially on clear:

| Chapter | Levels | Mechanics & Puzzle Focus |
| --- | --- | --- |
| **1. Sunlit Pier** | 1–6 | Orange star-stamped block walls and low red/teal tin can pyramids highlighting corner vs. center hits (opens with a 20-ball wall). |
| **2. Boardwalk Stands** | 7–12 | Silver-and-red cans perched on single wooden feet, cone caps, narrow towers, and stepped pyramids. |
| **3. Bunting Arches** | 13–18 | Open-gap arches with long timber crosspieces that rotate on side impacts to sweep neighboring columns. |
| **4. Twin Pedestals** | 19–24 | Split platforms, offset towers, mixed-material bridges, and a finale tower designed to topple across the gap. |

### 3-Star Rating & Pier Tickets

- **1 Star:** Clear every marked target off its striped platform.
- **2 Stars:** Clear the stage at or below par (`shotsUsed <= par`).
- **3 Stars:** Beat par (`shotsUsed < par`).
- **Pier Tickets:** Players start with **120 bonus tickets** and earn **+20 tickets per stage clear** plus **+35 tickets per star** earned to spend in the Pier Workshop Store.

---

## Pier Workshop & Style Packs

Customize your cannon barrel, cannonball shell, and flight trail in real time with **5 coordinated Style Packs** and **17 individual 3D finishes** (including **Classic**, **Deluxe**, and **Legendary** tiers):

- **Style Packs (3-Piece Loadouts with Pro-Rated Bundle Discounts):**
  - **Royal Pier Classic** *(Starter)* — Royal Cobalt cannon + Star Swirl ball + Sunlit Cream wake
  - **Coral Fiesta Pack** *(Deluxe)* — Crimson Coral cannon + Coral Ruby ball + Coral Comet wake
  - **Lagoon Mirage Pack** *(Deluxe)* — Lagoon Emerald cannon + Moonlit Pearl ball + Turquoise Wake
  - **Sunfire Sovereign Pack** *(Legendary)* — Sunfire Sovereign cannon + Solar Nova ball + Stardust Sovereign wake
  - **Celestial Prism Pack** *(Legendary)* — Celestial Prism cannon + Prism Crown ball + Aurora Prism wake
- **Individual Categories:** **6 Cannons**, **6 Cannonballs**, and **5 Trails** (with custom PBR primary/secondary sheen, gold trim, painted ball textures, muzzle flash hue, and gradient comet sparks).

---

## Graphics, High Refresh Rate & Audio

### Visual Quality & Frame Pacing (`Settings`)
- **Graphics Quality Tiers:**
  - **Light:** Low DPR (`<= 1.15`), shadows disabled, reduced particle density for maximum battery life.
  - **Standard:** Balanced DPR (`<= 1.65`), `1024px` `PCFSoftShadowMap`, crisp PBR specular reflections.
  - **High:** High DPR (`<= 2.0`), `2048px` soft shadows, `EffectComposer` + `UnrealBloomPass`, denser impact bursts.
  - **Legendary (`ultra`):** Max DPR (`<= 2.5`), `2048px` soft shadows, boosted clearcoat/iridescence/environment reflections, tuned golden bloom (`UnrealBloomPass`), and `1.75x` particle density.
  - *(Automatically detects software WebGL renderers to disable heavy post-processing and pace draw calls safely.)*
- **Refresh Rate & FPS Modes:**
  - **Auto Max:** Uncapped native `requestAnimationFrame` syncing smoothly to 60 Hz, 120 Hz, 144 Hz, and 240 Hz displays.
  - **120 FPS** / **60 FPS:** Smooth interval-paced rendering options.
- **Coastal Time-of-Day Presets:** **Morning**, **Noon**, **Golden**, and **Sunset** dynamically shift directional sun position, hemisphere/rim/sand-bounce lighting, fog, ocean shader colors, and sky dome gradients.

### Shot Feel, HUD & Procedural Audio
- **3D Shot Feedback:** Dual-layer muzzle flash ring & core flash, directional spark burst, damped shot FOV punch, camera trauma shake (toggleable), squash-and-stretch barrel/piece impacts, expanding 3D shockwave rings, platform bounce impulses, and 64-instance gradient comet ball trails.
- **HUD Spring & Burst System:** Whenever targets fall, the HUD target plaque runs damped spring animations, progress-bar shimmer sweeps, counter pops, and radial star/orb/spark particle bursts (`GameHud` + `hudEffects.ts`), alongside transient cascade banners (`2x Knockdown`, `3x Cascade`, `5x Grand Sweep`).
- **Procedural Web Audio (`soundEngine.ts`):** Stereo-panned Web Audio synthesis for cannon thumps, metallic tin-can partials, wooden thuds, cone clatters, soft sand landings, ascending combo chimes, store unlocks, and victory fanfare.

---

## Level Gallery, Creator Studio & Save Management

- **Level Gallery (`CabinetGallery.tsx`):** Displays chapter progress bars, stars, best shot counts, and live procedural miniature previews (`StagePreviewCard.tsx`) reflecting each stage's actual opening stack.
- **Creator Studio (`CreatorDashboard.tsx`):** Built-in level editor to adjust stack pieces, materials, par, ball allowance, and stage order—saving custom campaigns directly to the browser.
- **Local Saves & Account Backup (`AccountSyncModal.tsx`):** Guest progress, unlocked cosmetics, settings, and best stage records persist automatically in `localStorage`, with JSON export/import and non-destructive record merging (preserving highest stars and lowest shots per stable stage ID).

---

## Development & Testing

```sh
npm install
npm run dev        # Starts Vite dev server on port 3000
npm run lint       # Type-checks the entire codebase with tsc --noEmit
npm run build      # Builds production bundle into dist/
npm run preview    # Previews production build on port 3000

# Run unit test suites (physics, campaign, scoring, store packs, HUD effects)
npx tsx --test src/components/hudEffects.test.ts src/game/physics.test.ts
```

---

## Project Structure

| Path | Description |
| --- | --- |
| `src/App.tsx` | Top-level application state, keyboard/screen orchestration, settings & store wiring, and persistent storage sync. |
| `src/index.css` | Tailwind CSS entry point, Pixar-inspired plaque/button bevel styles, and damped spring/particle keyframe animations. |
| `src/game/BellglassStage.ts` | Three.js renderer, `EffectComposer`/`UnrealBloomPass` pipeline, high-refresh loop, pointer raycasting, and pooled VFX. |
| `src/game/physics.ts` | Substepped ballistic trajectory solver, collision/torque simulation, platform overhang tipping, and HUD snapshot state. |
| `src/game/materials.ts` | Procedural 512px canvas/normal/roughness PBR textures, dynamic ball repainting, and quality/cosmetic material profiles. |
| `src/game/meshes.ts` | Composite 3D models for the carnival cannon, gears, rounded star blocks, ribbed tin cans, cones, and striped platforms. |
| `src/game/scenery.ts` | Sunlit beach terrain, custom ocean/sky/cloud shaders, palm trees, pennant arch, distant huts, sailboats, and seashells. |
| `src/game/environment.ts` | `Morning`, `Noon`, `Golden`, and `Sunset` lighting, fog, exposure, and palette presets. |
| `src/game/physics.test.ts` | Unit tests for campaign integrity, 3-star evaluation, physics stability/tunneling, store tickets, and Style Packs. |
| `src/data/types.ts` | Shared TypeScript interfaces for stages, chapters, progress, cosmetics, graphics quality, and refresh-rate settings. |
| `src/data/districts.ts` | Definitions and palettes for the 4 campaign chapters. |
| `src/data/campaign.ts` | All 24 handcrafted level layouts, platforms, piece coordinates, par values, and ball allowances. |
| `src/data/store.ts` | Catalog of 17 individual finishes, 5 Style Packs, Pier Ticket rewards, and pro-rated pack unlock/equip logic. |
| `src/data/progress.ts` | `localStorage` persistence, sequential stage unlocking, star evaluation, and snapshot merge helpers. |
| `src/components/TitleOverlay.tsx` | Title plaque showing active stage, stars, Pier Tickets, equipped style pack, and quick-launch controls. |
| `src/components/GameHud.tsx` | Top-perimeter balls counter, animated target progress plaque, combo banners, and thumb utility controls. |
| `src/components/hudEffects.ts` | Deterministic knockdown delta calculation and radial HUD glowing particle burst generator. |
| `src/components/hudEffects.test.ts` | Unit tests for HUD knockdown deltas and bounded particle burst generation. |
| `src/components/ArcadeStoreModal.tsx` | Pier Workshop Store UI with Style Packs diorama cards, individual category tabs, and ticket balance tracking. |
| `src/components/PauseModal.tsx` | Pause & Settings dialog for Graphics Quality (`Light`–`Legendary`), Refresh Rate, Beach Time, Shake, and Audio. |
| `src/components/OutcomeModal.tsx` | Round-end 3-star breakdown, Pier Ticket payout, best shot comparison, and replay/next-stage navigation. |
| `src/components/CabinetGallery.tsx` | Chapter-grouped 24-level selector with live SVG stack previews (`StagePreviewCard.tsx`). |
| `src/components/CreatorDashboard.tsx` | Interactive stage designer and level manager. |
| `src/components/AccountSyncModal.tsx` | Local profile label & JSON snapshot backup/merge utility. |
| `src/components/Icons.tsx` | Custom SVG emblems for the Bellglass wordmark, cannonball badge, stars, and Pier Tickets. |
| `src/audio/soundEngine.ts` | Zero-asset procedural Web Audio synthesizer with stereo panning. |
