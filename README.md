# Bellglass Arcade

Bellglass Arcade is a 3D coastal carnival physics puzzle game built with **React 19**, **TypeScript**, **Three.js**, **Tailwind CSS**, **Vite**, **Firebase (Firestore & Auth)**, and **MediaPipe Tasks Vision**. Looking down sunlit golden sand over a lacquered cobalt-and-gold carnival cannon, players fire glossy star-swirl cannonballs into stacks of star-stamped wood blocks, ribbed tin cans, fluted cones, and sweeping timber beams balanced on striped boardwalk platforms—clearing every marked target into the sand before the balls run out.

---

## Core Gameplay & Controls

- **Portrait-First Coastal Framing:** Vertical 9:16 central aiming view tailored for mobile and portrait displays, expanding seamlessly across the sunlit shore, palms, glowing bunting, caustic turquoise lagoon, and distant lighthouse on wide desktop screens.
- **Clean Unobstructed Aim & Fire (Mouse / Touch):** Point, tap, or click directly on any block, can, or corner support. The cannon barrel tilts smoothly toward your aim point, kicks back with elastic spring recoil, and launches straight into the stack with no cluttering direction arrows or screen glare. Sliding down to the bottom cannon rim cancels a drag shot cleanly.
- **Keyboard Shortcuts:**
  - `Arrow Keys` / `W A S D`: Nudge cannon aim
  - `Space` / `Enter`: Fire cannon (or continue from Title & Outcome screens)
  - `V`: Toggle **Mind Sync / MediaPipe Vision** controller dock
  - `R`: Restart current stack
  - `G`: Open Level Gallery
  - `B`: Open Pier Workshop & Style Packs Store
  - `P` / `Esc`: Toggle Settings & Pause menu
  - `M`: Mute / unmute procedural sound effects
- **Deterministic 3D Physics & Cascades:**
  - Substepped 3D rigid-body simulation (`BellglassSimulation`) tuned for identical shot behavior across 60 Hz, 120 Hz, 144 Hz, and 240 Hz displays with zero fast-ball tunneling.
  - Material-specific dynamics: tin cans skid and ring on their rolled rims, wooden blocks land with a thud, loose balls roll across platforms into neighboring columns, and off-center hits on timber crossbeams spin and sweep adjacent stacks.
  - On the final ball, the round lets moving balls and leaning towers settle before scoring.

---

## Mind Sync & MediaPipe Vision Controller

Bellglass Arcade includes a **100% local, zero-lag computer-vision controller** powered by `@mediapipe/tasks-vision` (Face Landmarker, Hand Landmarker, and Pose Landmarker), running hardware-synced via `requestVideoFrameCallback` (`rVFC`) with adaptive thermal pose throttling:

- **Mind Sync (Default Hands-Free Cognitive Mode):**
  - Plays without exaggerated gestures or noticeable facial movements—reading subtle **iris gaze**, **3D 4×4 facial transformation matrix Euler head pose**, **52-channel ARKit facial micro-expressions**, and **upper-body posture stillness**.
  - **2D Constant-Velocity Kalman Gaze Tracker (`kalmanGazeTracker.ts`):** Zero-GC `Float32Array` state estimation with saccade-adaptive process noise, latency-compensating forward pursuit prediction, silent webcam mount auto-calibration, and a one-tap **Center** recenter button.
  - **Speed & Sensitivity Profiles:** Switch instantly between **Calm**, **Pro**, and **Turbo** profiles inside the controller dock to tune lock speed and pursuit responsiveness.
  - **Structural Cascade Solver (`tacticalCollapseSolver.ts`):** Builds a live directed support dependency graph across all remaining targets and uses transitive collapse reach to identify single-support keystones, sweeping crossbeams, and outer corner tippers.
  - **Subtle 3D Diegetic Keystone Lock & Neural Waveform:** Softly outlines your Mind-Locked keystone piece in warm 3D gold while streaming a translucent live Focus + Mind-Lock waveform sparkline along the bottom of the camera preview.
  - **Blink Suppression & Personal Baseline:** Eye Aspect Ratio (EAR) blink filtering, I-DT gaze fixation stability, online personal Z-score micro-expression calibration, and 6-state Bayesian cognitive posteriors prevent false triggers.
- **Hands, Face & Hybrid Gesture Modes:** Optional gesture-driven modes supporting hand tracking, pinch/flick triggers, and expressive facial shortcuts—plus built-in camera-free simulation triggers (`Mind Strike`, `Focus`, etc.) for instant testing.

---

## 24-Level Campaign & Scoring

Bellglass Arcade features **24 handcrafted levels** across **4 coastal chapters** (6 stages each), unlocking sequentially on clear:

| Chapter | Levels | Mechanics & Puzzle Focus |
| --- | --- | --- |
| **1. Sunlit Pier** | 1–6 | Orange star-stamped block walls and low red/teal tin can pyramids highlighting corner vs. center hits (opens with a 20-ball wall). |
| **2. Boardwalk Stands** | 7–12 | Silver-and-red cans perched on wooden feet, cone caps, narrow towers, and stepped pyramids. |
| **3. Bunting Arches** | 13–18 | Open-gap arches with long timber crosspieces that rotate on side impacts to sweep neighboring columns. |
| **4. Twin Pedestals** | 19–24 | Split platforms, offset towers, mixed-material bridges, and a finale tower built to topple across the gap. |

### 3-Star Rating & Pier Tickets

- **1 Star:** Clear every marked target off its striped platform.
- **2 Stars:** Clear the stage at or below par (`shotsUsed <= par`).
- **3 Stars:** Beat par (`shotsUsed < par`).
- **Pier Tickets:** Players start with **120 bonus tickets** and earn **+20 tickets per stage clear** plus **+35 tickets per star** earned to unlock finishes in the Pier Workshop Store.

---

## Pier Workshop & Style Packs

Customize your cannon barrel, cannonball shell, and flight trail in real time with **5 coordinated Style Packs** and **17 individual 3D finishes** across **Classic**, **Deluxe**, and **Legendary** tiers:

- **Style Packs (3-Piece Loadouts with Pro-Rated Bundle Discounts):**
  - **Royal Pier Classic** *(Starter)* — Royal Cobalt cannon + Star Swirl ball + Sunlit Cream wake
  - **Coral Fiesta Pack** *(Deluxe)* — Crimson Coral cannon + Coral Ruby ball + Coral Comet wake
  - **Lagoon Mirage Pack** *(Deluxe)* — Lagoon Emerald cannon + Moonlit Pearl ball + Turquoise Wake
  - **Sunfire Sovereign Pack** *(Legendary)* — Sunfire Sovereign cannon + Solar Nova ball + Stardust Sovereign wake
  - **Celestial Prism Pack** *(Legendary)* — Celestial Prism cannon + Prism Crown ball + Aurora Prism wake
- **Individual Categories:** **6 Cannons**, **6 Cannonballs**, and **5 Trails** with custom PBR clearcoat sheen, brushed brass/gold trim, painted ball textures, muzzle flash hues, and gradient comet wakes.

---

## Pixar-Style Coastal Graphics, High Refresh Rate & Audio

### Feature-Film Coastal Scene & Visual Tiers (`Settings`)
- **Sunlit Coastal World:** Seamless golden sand with a fan-fluted scallop shell, caustic turquoise lagoon water, painterly shaded clouds, soaring seagulls, glowing bunting fairy bulbs, scalloped beach umbrellas, coastal cabanas, and distant pastel headlands topped with a striped lighthouse.
- **Tactile Materiality & VFX:** Clearcoat enamel sheen, brushed brass reflections, elastic spring cannon recoil, 3D tumbling star confetti bursts, shockwave impact rings, and pooled comet wakes—keeping the HUD crisp and glare-free.
- **Graphics Quality Tiers:**
  - **Light:** Low DPR (`<= 1.15`), shadows disabled, reduced particle density for maximum battery life.
  - **Standard:** Balanced DPR (`<= 1.65`), `1024px` `PCFSoftShadowMap`, crisp PBR specular reflections.
  - **High:** High DPR (`<= 2.0`), `2048px` soft shadows, `EffectComposer` + `UnrealBloomPass`, denser impact bursts.
  - **Legendary (`ultra`):** Max DPR (`<= 2.5`), `2048px` soft shadows, boosted clearcoat/iridescence/environment reflections, tuned golden bloom, and `1.75x` particle density.
  - *(Automatically detects software WebGL renderers to disable heavy post-processing and maintain smooth frame pacing.)*
- **Refresh Rate & Time-of-Day Presets:** **Auto Max** (uncapped native `rAF` up to 240 Hz), **120 FPS**, or **60 FPS**, paired with **Morning**, **Noon**, **Golden**, and **Sunset** dynamic lighting presets.
- **Procedural Web Audio (`soundEngine.ts`):** Stereo-panned Web Audio synthesis for cannon thumps, metallic tin-can partials, wooden thuds, cone clatters, soft sand landings, ascending combo chimes, store unlocks, and victory fanfare.

---

## Level Gallery, Creator Studio & Firebase Cloud Sync

- **Level Gallery (`CabinetGallery.tsx`):** Displays chapter progress bars, stars, best shot counts, and live miniature stack previews (`StagePreviewCard.tsx`) matching each level's actual opening layout.
- **Creator Studio (`CreatorDashboard.tsx`):** Built-in level editor to adjust target pieces, materials, par, ball allowance, and campaign order—saving locally or publishing custom challenges to the shared Firestore level database.
- **Guest Play, Firebase Cloud Sync & Local Backup (`AccountSyncModal.tsx` & `cloudSync.ts`):**
  - Start immediately as a guest with automatic `localStorage` persistence.
  - Sign in with Google via Firebase Authentication to sync unlocked levels, highest stars, lowest shot counts, Pier Tickets, and equipped cosmetics across devices—backed by validated Firestore security rules (`firestore.rules`).
  - Also supports manual JSON snapshot export/import with non-destructive record merging.

---

## Development & Testing

```sh
npm install
npm run dev        # Starts Vite dev server on port 3000
npm run lint       # Type-checks the entire codebase with tsc --noEmit
npm run build      # Builds production bundle into dist/
npm run preview    # Previews production build on port 3000

# Run all unit test suites (Mind Sync, Kalman tracker, collapse solver, physics, HUD, stage builder, Firestore rules)
npx tsx --test \
  src/vision/advancedMindSync.test.ts \
  src/vision/temporalSignalProcessor.test.ts \
  src/vision/cognitiveIntentEngine.test.ts \
  src/vision/visionDecisionEngine.test.ts \
  src/components/hudEffects.test.ts \
  src/game/physics.test.ts \
  src/data/stageBuilder.test.ts \
  firestore.rules.test.ts
```

---

## Project Structure

| Path | Description |
| --- | --- |
| `src/App.tsx` | Top-level application state, keyboard/screen orchestration, Vision/Mind Sync wiring, Firebase sync, and storage management. |
| `src/index.css` | Tailwind CSS entry point, sculpted coastal arcade plaque/button styles, and damped spring/particle animations. |
| `src/firebase.ts` | Firebase App, Firestore, and Google Auth initialization using `firebase-applet-config.json`. |
| `src/services/cloudSync.ts` | Cloud profile synchronization, non-destructive progress merging, and shared Creator Studio stage publishing. |
| `firestore.rules` & `firestore.rules.test.ts` | Firestore RBAC/ownership security rules and automated security rule tests. |
| `src/vision/kalmanGazeTracker.ts` | Zero-GC 2D constant-velocity Kalman gaze tracker, forward pursuit prediction, auto-calibration, and Calm/Pro/Turbo profiles. |
| `src/vision/tacticalCollapseSolver.ts` | Directed support-DAG builder and BFS transitive cascade solver for keystone, beam-sweep, and corner targets. |
| `src/vision/temporalSignalProcessor.ts` | 4×4 facial transformation Euler pose extraction, I-DT fixation stability, EAR blink suppression, and Bayesian cognitive posteriors. |
| `src/vision/cognitiveIntentEngine.ts` | Mind Sync decision engine fusing gaze, micro-expressions, head pose, posture stillness, and structural targets. |
| `src/vision/visionDecisionEngine.ts` | Hand, face, and hybrid gesture-based arcade controller decision engine. |
| `src/vision/mediapipeController.ts` | `@mediapipe/tasks-vision` runtime with `rVFC` hardware frame pacing, adaptive Pose throttling, and live waveform PiP renderer. |
| `src/game/BellglassStage.ts` | Three.js Pixar coastal renderer, `EffectComposer`/`UnrealBloomPass`, 3D golden Mind-Lock halo, pointer raycasting, and pooled VFX. |
| `src/game/physics.ts` | Substepped ballistic trajectory solver, collision/torque simulation, platform overhang tipping, and HUD snapshot state. |
| `src/game/materials.ts` | Procedural PBR canvas/normal/roughness textures, dynamic ball repainting, and quality/cosmetic material profiles. |
| `src/game/meshes.ts` | Composite 3D models for the carnival cannon, gears, rounded star blocks, ribbed tin cans, cones, and striped platforms. |
| `src/game/scenery.ts` | Sunlit beach terrain, caustic ocean/sky/cloud shaders, palm trees, glowing bunting arch, cabanas, sailboats, seagulls, and lighthouse. |
| `src/game/environment.ts` | `Morning`, `Noon`, `Golden`, and `Sunset` lighting, fog, exposure, and palette presets. |
| `src/data/types.ts` | Shared TypeScript interfaces for stages, chapters, progress, cosmetics, graphics quality, and refresh-rate settings. |
| `src/data/districts.ts` | Definitions and palettes for the 4 campaign chapters. |
| `src/data/campaign.ts` | All 24 handcrafted level layouts, platforms, piece coordinates, par values, and ball allowances. |
| `src/data/stageBuilder.ts` | Stage validation, layout normalization, and Creator Studio stage authoring helpers. |
| `src/data/store.ts` | Catalog of 17 individual finishes, 5 Style Packs, Pier Ticket rewards, and pro-rated pack unlock/equip logic. |
| `src/data/progress.ts` | `localStorage` persistence, sequential stage unlocking, star evaluation, and snapshot merge helpers. |
| `src/components/VisionControllerDock.tsx` | Compact Mind Sync & MediaPipe HUD dock with PiP waveform preview, Calm/Pro/Turbo selector, Center button, and simulator triggers. |
| `src/components/TitleOverlay.tsx` | Title plaque showing active stage, stars, Pier Tickets, equipped style pack, and quick-launch controls. |
| `src/components/GameHud.tsx` | Top-perimeter balls counter, animated target progress plaque, combo banners, and thumb utility controls. |
| `src/components/hudEffects.ts` | Deterministic knockdown delta calculation and radial HUD particle burst generator. |
| `src/components/ArcadeStoreModal.tsx` | Pier Workshop Store UI with Style Packs diorama cards, individual category tabs, and ticket balance tracking. |
| `src/components/PauseModal.tsx` | Pause & Settings dialog for Graphics Quality (`Light`–`Legendary`), Refresh Rate, Beach Time, Shake, and Audio. |
| `src/components/OutcomeModal.tsx` | Round-end 3-star breakdown, Pier Ticket payout, best shot comparison, and replay/next-stage navigation. |
| `src/components/CabinetGallery.tsx` | Chapter-grouped 24-level selector with live SVG stack previews (`StagePreviewCard.tsx`). |
| `src/components/CreatorDashboard.tsx` | Interactive stage designer and cloud/local level manager. |
| `src/components/AccountSyncModal.tsx` | Google/Firebase cloud sync, profile management, and JSON backup/merge utility. |
| `src/components/ErrorBoundary.tsx` | Top-level React error boundary for graceful recovery. |
| `src/components/Icons.tsx` | Custom SVG emblems for the Bellglass wordmark, cannonball badge, stars, and Pier Tickets. |
| `src/audio/soundEngine.ts` | Zero-asset procedural Web Audio synthesizer with stereo panning. |
