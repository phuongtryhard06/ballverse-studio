# Project: BallVerse Studio

**Project Root:** `/home/antigravity/ballverse-studio`  
**Original Request (Read-Only):** `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md`  
**Reference Documents:**
- Master Project Prompt: `/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8e15c8a6-d0e5-4afb-ad7d-739409cdf92d/prompt_cho_antigravity_build_tool.md`
- Supplemental Hit-Video Analysis: `/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8e15c8a6-d0e5-4afb-ad7d-739409cdf92d/bo_prompt_youtube_seedpit_style.md`
- Reference Channel Screenshot: `/home/antigravity/image.png`
- Survey Reports:
  - `/home/antigravity/.agents/teamwork/survey_env_1/handoff.md`
  - `/home/antigravity/.agents/teamwork/survey_engine_spec_1/handoff.md`
  - `/home/antigravity/.agents/teamwork/survey_ui_qa_spec_1/handoff.md`

---

## Architecture

BallVerse Studio is a **Code-Driven 2D Procedural Animation, Physics & Audio Video Production Studio** (Web Studio UI + Local Render API + CLI Batch Factory) replicating `@seedpit` (SEEDPIT Official) production technology with **original, copyright-safe customizable characters** for both **YouTube Shorts (`9:16`, 1080×1920)** and **Long-Form (`16:9`, 1920×1080)** at deterministic **60fps**.

### Core Architectural Invariants
1. **100% Shared HTML5 Canvas 2D Engine**: Browser Preview (React/Vite `<canvas>`) and Headless Exporter (`@napi-rs/canvas@1.2.0`, Google Skia `chrome/m157`) execute the **exact same** `SimulationEngine` against `Canvas2DLike`. Zero Node-only canvas APIs inside `src/engine/`.
2. **Deterministic Fixed-Timestep Simulation (`dt = 1/60s`)**: `Math.random()`, `Date.now()`, and `performance.now()` are strictly banned inside `src/engine/`. All randomness uses `SeededRandom` (Mulberry32). `timeSec = frameIndex / 60`. `render(ctx, w, h)` is pure / side-effect free.
3. **Deterministic Font Parity**: Two vendored OFL `.ttf` fonts under `public/fonts/` (a chunky cartoon display font e.g. `LilitaOne-Regular.ttf`/`Fredoka-Bold.ttf` + a bold geometric HUD font e.g. `Rubik-Bold.ttf`/`Montserrat-ExtraBold.ttf`) loaded via identical CSS `@font-face` (Web UI) and `GlobalFonts.registerFromPath()` (Node headless).
4. **Zero-Encode Raw RGBA → FFmpeg Pipeline**: Headless exporter allocates one `@napi-rs/canvas` per job, fills an opaque background every frame, reads synchronous raw RGBA bytes via `canvas.data()`, and pipes directly into Ubuntu `ffmpeg` (`-f rawvideo -pix_fmt rgba ... -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart -c:a aac -b:a 192k -ar 48000`) with stdin `'drain'` backpressure (optimal for 2 vCPUs CPU-only).
5. **Frame-Accurate Procedural Audio + Drop-In Asset Mixer**: Simulation logs `AudioEvent` records tagged with integer `frameIndex`. Offline synthesizer renders 48kHz stereo PCM/WAV (musical scales, 12+ cartoon SFX, 4 non-verbal voices, 4-mood BGM, optional `assets/sfx/` & `assets/bgm/` overrides) normalized to `-14 LUFS` (`-1.0 dBTP`). Live Web Audio preview uses identical synth definitions.
6. **Original Copyright-Safe Studio Bible Defaults**: Default cast is 100% original (**Pip** mint-aqua + leaf sprout chasing Star-Donuts; **Vex** obsidian-plum + neon magenta rim glow & tiny horns; **Brik** indestructible retro slate brick w/ antenna; **Nova** iridescent hybrid boss w/ crown/halo) plus 2 one-click swatch themes and full JSON Character Customizer.

### Data Flow
```
[Web Studio UI (Vite/React)] ──(Preview: 60fps HTML5 Canvas + Web Audio)──► [Shared SimulationEngine]
         │                                                                          ▲
   (POST /api/render + SSE)                                                         │
         ▼                                                                          │
[Local Node HTTP/SSE API] ──┐                                                       │
                            ├──► [Exporter.ts] ──► [@napi-rs/canvas RGBA pipe] ──► [FFmpeg H.264+AAC]
[CLI Batch Renderer] ───────┘         │                                                   │
                                      ├──► [AudioEngine Offline WAV (-14 LUFS)] ──────────┤
                                      ├──► [ThumbnailGen (1280×720 PNG)]                  ▼
                                      └──► [metadata.json + chapters.txt] ──► output/<episode_name>/
```

---

## Feature Inventory

Every feature discovered during Step 0 Survey is assigned to an explicit milestone (0 unassigned):

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F01 | Phase 0 Tooling Install | Install full Ubuntu `ffmpeg` + `ffprobe` (`apt`) and latest PyPI `yt-dlp[default]` + `numpy` + `scipy` + `soundfile` (pyenv `pip`, NOT stale `apt` `yt-dlp`). | M1 | survey_env_1, prompt_cho:48 |
| F02 | `@seedpit` Channel Scan | Run `yt-dlp --dump-json --flat-playlist` on `@seedpit/shorts` & `@seedpit/videos` (titles, durations, views, cadence, 6-format clustering). | M1 | survey_engine_spec_1, prompt_cho:49 |
| F03 | 5-Sample Video Acquisition + Fallback | Attempt downloading 5 mandatory `@seedpit` samples (`<=720p`) into `research/samples/` with fallback list; if GCE IP hits `LOGIN_REQUIRED`, honestly document verbatim error & capture real `@seedpit` metadata (`ytInitialData`), storyboards & `i.ytimg.com` keyframes/thumbnails without fabricating media. | M1 | survey_env_1, survey_engine_spec_1, prompt_cho:50–56 |
| F04 | Contact Sheets & Mandatory `view_file` Audit | Generate Contact Sheets (`1 fps` Shorts, `1/5 fps` Long) into `research/frames/`, run `ffmpeg` scene-cut detection (when streams available), and visually inspect ALL Contact Sheets via `view_file` (HEX palette, `outline_width/radius`, radial shading, glow, facial ratios, Safe Zone HUD, 3s Hook/Twist). | M1 | survey_engine_spec_1, prompt_cho:57–63 |
| F05 | Quantitative Audio Analysis | Extract WAV, measure `ebur128` LUFS/true peak, SFX onset density, and document musical collision note + cartoon SFX + BGM architecture (documenting GCE stream restriction transparently if audio streams are blocked). | M1 | survey_engine_spec_1, prompt_cho:64 |
| F06 | `docs/COMPETITOR_TECH_AUDIT.md` & Project Scaffold | Write complete competitor audit + calibrated `DesignTokens`; initialize `/home/antigravity/ballverse-studio` (`package.json`, TS5 + `@types/node@^22`, Vite, Vitest, `@napi-rs/canvas@1.2.0`, `matter-js`, vendored OFL fonts in `public/fonts/`, frozen `types.ts`, `designTokens.ts`, `prng.ts`, `presets/characters.ts`, `utils/draw.ts`). | M1 | survey_env_1, survey_engine_spec_1, prompt_cho:65–67 |
| F07 | `CharacterRig` — Parametric Vector Mascot | JSON-configurable 2D spherical/rounded-box body: radial gradient, proportional thick dark outline (`~0.075r`), dual light/dark contrast inner rim, specular highlight, zero limbs. | M2 | survey_engine_spec_1, prompt_cho:79–80 |
| F08 | `CharacterRig` — Villain Outer Glow & Rim Pulse | Colored neon outer rim stroke + emotion-pulsing `shadowBlur` aura around Villain/Boss bodies. | M2 | survey_engine_spec_1, prompt_cho:80, image.png |
| F09 | `CharacterRig` — 10-State Facial Expressions | Smooth spring-interpolated blending across `idle`, `happy`, `surprised`, `smug`, `evil`, `angry`, `panic`, `crying`, `eating`, `dizzy` (Bézier mouths, angled brows, sclera/iris/spiral eyes, anger veins, tears). | M2 | survey_engine_spec_1, prompt_cho:81 |
| F10 | `CharacterRig` — `atan2` Eye-Tracking | Smooth clamped gaze tracking toward opponent, food, trap, or camera with centered fallback. | M2 | survey_engine_spec_1, prompt_cho:82 |
| F11 | `CharacterRig` — Seeded Auto-Blinking | Deterministic PRNG natural blinks (`2.2–4.8s` interval), suppressed during `happy`/`dizzy`/`panic`/`crying`. | M2 | survey_engine_spec_1, prompt_cho:82 |
| F12 | `CharacterRig` — Squash-and-Stretch | Area-preserving velocity stretch + damped-spring impact normal squash + anticipation crouch, clamped `[0.55, 1.55]`. | M2 | survey_engine_spec_1, prompt_cho:82 |
| F13 | `CharacterRig` — Motion Trails & Reactive Particles | Tapering motion trail ring buffer + automatic cyan panic sweat drops, eating crumbs, tears, and impact sparks. | M2 | survey_engine_spec_1, prompt_cho:82, image.png |
| F14 | `CharacterRig` — Spring-Lag Accessories | Original IP accessories (`none`, `sprout`, `mini_horns`, `antenna`, `crown`, `halo`, `cap`, `bow`) with angular inertia lag (`±35°`). | M2 | survey_engine_spec_1, prompt_cho:80 |
| F15 | `VectorProps` — Shared 2D Prop Library | Consistent thick-outlined cel-shaded vector props: `star_donut`, `vault_door`, `wooden_crate` (`ONE WAY ->`), `parachute`, `earth_globe`, weapons (`knife`, `hammer`, `bomb`, `missile`, `laser_beam`, `mini_sun`), `birthday_cake`, `house`, `prison_bars`, `heart`, `padlock`, `alarm_light`, `security_camera`. | M2 | survey_engine_spec_1, prompt_cho:19, image.png |
| F16 | `PhysicsJuice` — Rigid-Body & Sub-Step Circle Physics | Matter.js engine wrapper + `4–8×` sub-stepped 2D circle/rotating-polygon cage physics (zero high-speed tunneling) + planet gravity presets. | M2 | survey_engine_spec_1, prompt_cho:83–84 |
| F17 | `PhysicsJuice` — Viral Physics Rules | `x2`/`x3` entity cloning/splitting (logical counter decoupled from active body cap `<=250` for 60fps), `+11.5%` miss growth, progressive arena wall cracking & shatter. | M2 | survey_engine_spec_1, prompt_cho:84,96–97 |
| F18 | `PhysicsJuice` — Deterministic Tween & Path Engine | Easing curves (`linear`, `easeInOutCubic`, `easeOutBack`, `easeOutBounce`, `easeInExpo`, `spring`), Bezier paths & arc jumps. | M2 | survey_engine_spec_1, prompt_cho:84 |
| F19 | `PhysicsJuice` — Pooled Particle Emitter | Hard-capped (`<=1500`) deterministic vector particles (`crumb`, `spark`, `smoke_cloud`, `broken_heart`, `confetti`, `sweat_drop`, `tear_drop`, `shard`, `flame`, `ice`, `shockwave_ring`). | M2 | survey_engine_spec_1, prompt_cho:85 |
| F20 | `PhysicsJuice` — Screen-Shake & Hit-Stop | Damped trauma-squared camera shake `(ox, oy, rot)` + `2–3` frame Hit-Stop physics freeze on heavy impacts. | M2 | survey_engine_spec_1, prompt_cho:85 |
| F21 | `PhysicsJuice` — Floating Comic Popup Text | Elastic pop-in outlined popups (`+1`, `x2!`, `+11.5%`, `-1 LIFE`, `BOOM!`, `CLUTCH!`), capped `<=30`. | M2 | survey_engine_spec_1, prompt_cho:85 |
| F22 | `CameraAndHUD` — Director & Logarithmic Camera | Smooth lerp Follow, snappy Punch-Zoom, and Logarithmic Scale Camera (`log10` space `10^-35 m → ∞`) with zero IEEE-754 jitter. | M2 | survey_engine_spec_1, prompt_cho:87 |
| F23 | `CameraAndHUD` — Split-Screen CCTV / Reaction | Animated split viewport (`16:9` L/R 50/50; `9:16` T/B 55/45): Left CCTV/Cutaway (`REC ●` + red zoom reticle) vs Right Villain close-up over rotating red radial rays. | M2 | survey_engine_spec_1, prompt_cho:87, image.png |
| F24 | `CameraAndHUD` — Safe-Zone Adaptive HUD (`9:16` & `16:9`) | Safe-zone-aware vector HUD: Top Hook Banner (auto-fit), `10 LIVES` shattering hearts, `LEVEL X / 12` badge, cyan-orange progress bar w/ character marker, counters, `PART X` tags, emote bubbles, End-Screen CTA, + preview-only toggleable YouTube Safe Zone Guide. | M2 | survey_engine_spec_1, survey_ui_qa_spec_1, prompt_cho:88 |
| F25 | `AudioEngine` — Frame-Accurate `AudioEvent` Ledger | Records all note/SFX/voice/BGM events tagged with exact integer `frameIndex` and `timeSec`. | M2 | survey_engine_spec_1, prompt_cho:90 |
| F26 | `AudioEngine` — Musical Collision Notes Synth | Offline 48kHz stereo PCM synth (`marimba`, `kalimba`, `soft_synth`) across 6 scales (`pentatonic_major`, `pentatonic_minor`, `major`, `minor`, `chromatic`, `lydian`) rising pitch with combo + polyphony limiter. | M2 | survey_engine_spec_1, prompt_cho:92 |
| F27 | `AudioEngine` — 12+ Cartoon SFX & 4 Voices | Pure TS PCM synth for `boing`, `pop`, `munch`, `whoosh`, `alarm`, `heart_break`, `explosion`, `victory_jingle`, `metal_clang`, `laser_zap`, `slice`, `countdown_tick` + `happy_chirp`, `panic_gasp`, `angry_growl`, `sad_whimper`. | M2 | survey_engine_spec_1, prompt_cho:93 |
| F28 | `AudioEngine` — 4-Mood Procedural BGM + Ducking | Tempo-locked procedural BGM (`playful`, `scheming`, `intense`, `karma`, `silent`) with click-free `0.25s` crossfade & SFX sidechain ducking. | M2 | survey_engine_spec_1, bo_prompt:151 |
| F29 | `AudioEngine` — Drop-In `assets/` Mixer, `-14 LUFS` & Live Web Audio | Auto-detects custom `.wav`/`.mp3` in `assets/sfx/` & `assets/bgm/` with graceful fallback on missing/corrupt files; `-14 LUFS` normalization + `-1.0 dBTP` soft limiter; shared browser Web Audio API player for live preview. | M2 | survey_engine_spec_1, survey_ui_qa_spec_1, prompt_cho:94 |
| F30 | Template `T1_ShortsPhysicsNote` | Rotating circular/polygonal cage; musical note on every collision; `grow_on_miss` (`+11.5%`), `multiply_on_hit` (`x2`/`x3`), `gravity_jump` variants; cracking cage → Hit-Stop shatter climax (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:96 |
| F31 | Template `T2_ShortsMultiplier` | Exponential rule across 6–8 escalating weapons (`knife → hammer → trap → bomb → missile → laser → sun`), exploding counter (`1,000,000+`), swarm LOD squashing Villain (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:97 |
| F32 | Template `T3_ShortsDrama3Part` | JSON storyboard timeline; 6 vector environments (`cozy_house`, `birthday_room`, `prison_cell`, `rainy_street`, `sunny_park`, `luxury_mansion`); path acting, wordless emote bubbles, weather shifts, `PART 1/2/3 (FINAL)` + CTA (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:98 |
| F33 | Template `T4_Long10LivesGauntlet` | 10-Lives survival gauntlet across configurable levels (3–30+: planets/traps/speed/temp), Cold Open Hook, strategic life-loss curve to `1/10` clutch Boss win, shattering hearts, auto `chapters.txt` (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:99 |
| F34 | Template `T5_Long12StagesHeist` | Configurable 3–12+ stages cutaway/map overview + red zoom reticle; 3-beat rhythm (Setup → Unique Hero Solution → Split-Screen Panicked Villain Reaction); Stage 12 secret reveal; auto `chapters.txt` (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:100 |
| F35 | Template `T6_LongSizeComparison` | 7-chapter logarithmic zoom (`Planck Length → Absolute Infinity`), scientific unit formatter, "Villain-Only Universe", interactive eating gags (`spicy_fire`, `Brik` hard tooth break, `villain_steal`), auto `chapters.txt` (`9:16` & `16:9`). | M3 | survey_engine_spec_1, prompt_cho:101 |
| F36 | Episode Validator & Preset Library (`episodes/`) | Strict `EpisodeConfig` validator with JSONPath errors, slug sanitization / traversal blocking, built-in presets for all 6 templates + `episodes/` JSON files (including flagship Phase 3 Sample A & B). | M3 | survey_ui_qa_spec_1, prompt_cho:114–117 |
| F37 | `Exporter.ts` — Headless Deterministic MP4 Pipeline | Fixed `dt = 1/60s` `@napi-rs/canvas` raw RGBA pipe → `ffmpeg` (`libx264`, `yuv420p`, `crf 18`, `60fps`, `+faststart`) + `-14 LUFS` WAV → `aac 192k 48kHz`; progress/stage callbacks & cancel cleanup; emits full `output/<episode_name>/` bundle. | M3 | survey_env_1, survey_engine_spec_1, prompt_cho:103 |
| F38 | `ThumbnailGen.ts` — High-CTR `1280×720` PNG Generator | 3 viral layouts (`vault_confrontation`, `split_panic`, `world_action`), max 3 focal elements, Villain glow + Hero + prop + 2–3 word chunky gold-orange black-outlined text clear of bottom-right duration corner (`<2MB`). | M3 | survey_engine_spec_1, survey_ui_qa_spec_1, prompt_cho:104 |
| F39 | `AIBridge.ts` — AI Episode JSON Generator | Zero-API-key Master Prompt Builder for `T1`–`T6` (embedding schema, active character anchors, pacing DNA), Markdown-fence-stripping Paste JSON Importer, and optional Gemini/OpenAI API client (clean error handling, zero secret logging). | M3 | survey_ui_qa_spec_1, prompt_cho:105 |
| F40 | Metadata & YouTube `chapters.txt` Emitter | Generates `metadata.json` (`episodeId`, `template`, `format`, `resolution`, `fps`, `durationSec`, `title`, `titleVariants`, `description`, `chapters`, `hashtags`, `pinnedComment`, `generatedAt`) and YouTube-compliant `chapters.txt` (`0:00`, >=3 ascending entries, >=10s spacing). | M3 | survey_ui_qa_spec_1, prompt_cho:99,115 |
| F41 | Web Studio UI — Dark-Mode NLE Shell (`npm run dev`) | Professional 4-region dark-mode React/Vite editor UI with zero console errors and backend health status indicator. | M4 | survey_ui_qa_spec_1, prompt_cho:110–115 |
| F42 | Web Studio UI — Left Panel Format & 6-Template Controls | Switch `9:16` ↔ `16:9` and `T1`–`T6` templates with immediate Canvas resize and bidirectional JSON synchronization. | M4 | survey_ui_qa_spec_1, prompt_cho:112 |
| F43 | Web Studio UI — Left Panel Character Customizer | Full interactive editor for Hero & Villain (names, radial colors, outline color/ratio, eye style, glow color/intensity, accessories, favorite prop, 10-state expression preview, 1-click presets). | M4 | survey_ui_qa_spec_1, prompt_cho:112 |
| F44 | Web Studio UI — Left Panel Sim & Audio Parameters | Interactive controls for stage count, speed, duration, seed, particle density, SFX/Note/BGM volume sliders, musical scale, and BGM track selector (procedural + `assets/bgm/`). | M4 | survey_ui_qa_spec_1, prompt_cho:112 |
| F45 | Web Studio UI — Center 60fps Canvas & Safe Zone Overlay | Real-time 60fps HTML5 Canvas preview powered by shared engine + toggleable preview-only YouTube Safe Zone Guide (`9:16` strict/organic & `16:9` action/title/scrubber masks; never leaked into exports). | M4 | survey_ui_qa_spec_1, prompt_cho:113 |
| F46 | Web Studio UI — Transport, Scrubber & Live Web Audio | Timeline scrubber with chapter markers, `Play`/`Pause`/`Restart`/`Step -1`/`Step +1` (+ keyboard shortcuts), deterministic frame seeking, and Live Web Audio preview toggle. | M4 | survey_ui_qa_spec_1, prompt_cho:113 |
| F47 | Web Studio UI — Right Panel Presets, JSON Editor & Thumbnail | Preset selector (`T1`–`T6` + `episodes/`), monospace Episode JSON editor, `Validate JSON` itemized errors, `Generate Thumbnail Preview` (`1280×720` live preview + download). | M4 | survey_ui_qa_spec_1, prompt_cho:114 |
| F48 | Web Studio UI — Right Panel AI Episode JSON Generator | Interactive Prompt Builder (`Copy Prompt`), Paste JSON Importer, and optional Gemini/OpenAI API form (masked `type="password"` key, never persisted/logged). | M4 | survey_ui_qa_spec_1, prompt_cho:105 |
| F49 | Web Studio UI — Bottom Export Bar & SSE Progress | `Render MP4 (60fps + Audio)` button triggering real backend export with live SSE `frame X / totalFrames`, pipeline stage, %, ETA, Cancel button, and output artifact links. | M4 | survey_ui_qa_spec_1, prompt_cho:115 |
| F50 | Local Node Render & Asset HTTP/SSE API | All 12 local API endpoints (`/api/health`, `/api/presets`, `/api/assets/audio`, `/api/validate`, `/api/thumbnail`, `/api/render*`, `/api/ai/*`, `/api/output/*`) integrated cleanly with `npm run dev`, strict path-traversal & concurrency guards. | M4 | survey_ui_qa_spec_1 |
| F51 | CLI Single-Episode Headless Renderer | `npm run render -- --config episodes/ep01.json` + `--out`, `--fps`, `--width`, `--height` (reject odd dims), `--duration`, `--thumbnail-only`, `--dry-run`, `--help`, clean exit codes `0`/`1`/`2`. | M4 | survey_ui_qa_spec_1, prompt_cho:116–117 |
| F52 | CLI Batch Folder Renderer | `npm run render -- --batch episodes/` (alias `--dir`) rendering all `.json` configs headlessly in sorted order with `--fail-fast` and clear summary (`X succeeded, Y failed`). | M4 | survey_ui_qa_spec_1, prompt_cho:116–117 |
| F53 | Phase 3 Flagship Sample Renders (Shorts 9:16 + Long 16:9) | Render Sample A (`9:16`, 20–30s, 60fps, musical collision notes + SFX + expressions + Safe Zone HUD) & Sample B (`16:9`, 30s, 60fps, `10 LIVES`/`12 LEVELS` + Split-Screen + Thumbnail + `metadata.json` + `chapters.txt`) via real pipeline into `output/`. | M5 | survey_ui_qa_spec_1, prompt_cho:123–126 |
| F54 | Phase 3 Automated Technical Media QA | Verify both rendered samples via `ffprobe` (`h264`, `yuv420p`, `60/1` fps, exact dimensions, `aac` stereo 48kHz), `volumedetect` (non-silent), `ebur128` (`-14 ± 2 LUFS`), `thumbnail.png` (`1280×720 <2MB`), `metadata.json` & `chapters.txt`. | M5 | survey_ui_qa_spec_1, prompt_cho:127 |
| F55 | Phase 3 Visual QA Contact Sheet Loop (`view_file`) | Extract Contact Sheets (`ffmpeg tile`) from both rendered `.mp4`s; inspect Contact Sheets + Thumbnails via `view_file` against Phase 0 competitor Contact Sheets & `image.png` across 7 visual criteria; iterate fix→re-render until studio quality; document in `docs/PHASE3_QA_REPORT.md`. | M5 | survey_ui_qa_spec_1, prompt_cho:128–130 |
| F56 | Vietnamese User Guide & Studio Documentation | Comprehensive Vietnamese user manual (`README.md` & `docs/USER_GUIDE.md`) covering setup, Web Studio UI, CLI single/batch render, custom `assets/sfx/` & `assets/bgm/`, AI JSON Generator, and YouTube upload workflow. | M5 | survey_ui_qa_spec_1, prompt_cho:130, ORIGINAL_REQUEST:17 |
| F57 | Opaque-Box 4-Tier E2E Test Suite & 100% Pass Gate | Independent E2E Testing Track builds `TEST_INFRA.md`, 4-tier opaque-box E2E suite in `e2e/`, publishes `TEST_READY.md`; Final Milestone passes Tiers 1 → 2 → 3 → 4 sequentially at 100%. | E2E Track, M6 | survey_ui_qa_spec_1, Project Pattern |
| F58 | Tier-5 Adversarial Hardening & Whole-Project Audit | Final Milestone Phase 2: white-box Challenger-initiated adversarial loop finding untested paths/bugs + integrating tests & fixes until 0 gaps; Final whole-project Forensic Audit (`CLEAN`). | M6 | Project Pattern |
| F59 | Wave-2 `@seedpit` 135-Video Story DNA Harvest | Harvest & analyze all 35 Long-Form videos + 100 Shorts (`431` real chapters, 15 new Contact Sheets in `research/frames/harvest_*_sheet.png`, `research/harvest/seedpit_catalog.json`, `docs/COMPETITOR_STORY_DNA.md`), uncovering the Zero-Round-Minute Law, 10 Story Arc Blueprints, and 5 Signature Twist Engines. | M7 | Wave-2 Expansion |
| F60 | `SceneryEngine.ts` — 14 Multi-Layer Vector Sceneries & Cinematic Transitions | Shared 14-theme scenery engine (`night_yard`, `concrete_vault`, `laser_lab`, `gravity_chamber`, `furnace_boiler`, `treasure_vault`, `sunny_village`, `desert_pyramids`, `ocean_harbor`, `ancient_temple`, `antarctica_ice`, `volcano_lava`, `neon_cyber_city`, `deep_space_glass`) + harvested motifs (subterranean fossils/diamonds, checkered picnic zoom-out, Polaroid heart room, brass elevator, Vex boss vehicles) + 5 transitions (`elevator_doors`, `iris_circle`, `diagonal_shutter`, `whip_pan`, `portal_warp`). | M7 | Wave-2 Expansion |
| F61 | Templates `T7`–`T10` & Wave-2 HUD Upgrades (`T1`–`T10`) | 4 new long-form templates (`T7_Long100DoorsEscape` w/ 100-bead 10-biome rail + `NEW RECORD` + `COPY x2` + Mecha T-Rex; `T8_LongEvolutionTournament` w/ 3-column 12-tier merge arcade & Battle Royale; `T9_LongStoryAdventureMovie` multi-act cinema; `T10_LongVsBossRush` w/ 40-boss `BEST` bar, `BURIED BY...`, armor upgrades & 63-weapon gauntlet) + upgrades to `T3`–`T6` (Robot Brik LCD scanner, vertical depth ruler, dual face-magnifiers, `100 vs 100 HP` bar, `VEX CAM` PiP). | M7 | Wave-2 Expansion |
| F62 | `PromptDirector.ts` — Zero-API-Key Long-Form Storyboard Compiler | Instant Vietnamese & English Prompt-to-Episode compiler (`15s–900s`, `30fps` or `60fps`) supporting flexible `DurationRange` presets (`Shorts 26–56s`, `1–2m`, `2–4m`, `4–6m`, `6–9p RPM`, `9–12m`), Zero-Round-Minute natural duration computation, 10 harvested `@seedpit` Story Arc Blueprints, 3 pacing curves (`standard`, `exponential_ramp`, `emotional_breather`), and 5 Signature Twist Engines. | M7 | Wave-2 Expansion |
| F63 | Web Studio UI & Local API Wave-2 Long-Form Director Integration | Prominent `Long-Form Prompt Director (Video Dài 1–15 Phút)` panel in `src/ui/App.tsx` (3 starter idea chips, bilingual prompt box, 6 duration range pills + `15–900s` slider, `30fps`/`60fps` selector, `Auto` + `T1`–`T10` template & 14 scenery selectors, interactive chapter timeline jumper) + `POST /api/director/compile` in `src/server/api.ts`, keeping all 38 original + 16 new `data-testid`s 100% intact. | M7 | Wave-2 Expansion |
| F64 | Full 10-Template Preset Library (`episodes/`) & v2.0 Documentation | Validated JSON presets in `episodes/` for all 10 templates (`T1`–`T10`, including multi-minute `ep07`–`ep10`), rendered & visually audited Wave-2 sample outputs in `docs/PHASE3_QA_REPORT.md`, and updated `README.md`, `docs/USER_GUIDE.md`, and `PROJECT.md`. | M7 | Wave-2 Expansion |
| F65 | Dedicated `@seedpit` Deep Channel Crawler CLI (`src/cli/crawl.ts`) | Reusable TypeScript crawler (`npm run crawl:seedpit`, `--mode full\|incremental\|parse-only`, `yt-dlp --js-runtimes node`, `concurrency=2` + backoff + checkpointing + RSS feed `UCTnl4K8C1l-lKqwjSmRVRAg`). | M8 | R2 Survey (`r2_survey_channel_crawler_1`) |
| F66 | Complete `@seedpit` Long-Form + Shorts Channel Harvest | Recover all `35/35` Long-Form videos (including previously failed `2DX_EH1bPW8`, `6b7zUZT8pd4`, `lZ2DLWmcJn8`) + full `263+` Shorts flat index + deep metadata/emoji-beat descriptions/pinned Part 1–3 comments on `100+` diverse Shorts into `research/harvest/raw_*_full.json` & `crawl_report.json`. | M8 | R2 Survey (`r2_survey_channel_crawler_1`) |
| F67 | Copyright-Safe Beat-by-Beat Blueprint Dataset & Engine TS Module | Deterministic description/chapter-to-beat parser generating `research/harvest/seedpit_story_blueprints.json` & browser-safe `src/engine/data/seedpitBlueprints.ts` (`LONG_FORM_STORY_BLUEPRINTS`, `SHORTS_STORY_BLUEPRINTS`, `GAG_AND_TRAP_CATALOG`, `LONG_SHORTS_PAIRS`) + automated Vitest IP denylist gate (`0` `Seed`/`Kevin`/`Nokia`/`SEEDPIT` leaks; Pip/Vex/Brik/Nova only). | M8 | R2 Survey (`r2_survey_channel_crawler_1`) |
| F68 | Modular Studio-Grade Scenery Engine (`src/engine/scenery/*`) | Backward-compatible `SceneryEngine.ts` refactor (`SCENERY_THEMES.length === 14`, pure `Canvas2DLike`): 3-tier outline depth hierarchy, 2.5D walkable perspective floors + wall-floor AO, 2-pass union-silhouette foliage (fixes D1), batched cel-shaded brick/concrete/shingle/basalt materials, volumetric lighting & `drawFloorReflection`, new `drawSceneryForeground()` pass, removal of giant wall stencil text (D9), and `neon_cyber_city` batching (`<= 6 ms/frame` at `1920×1080`). | M9 | R2 Survey (`r2_survey_scenery_engine_1`) |
| F69 | 7 Cutaway Interior Scenery Variants, Centerpiece `VectorProps` & Visual Gallery QA | Optional `opts.variant` interiors (`brick_workshop`, `cozy_living_room`, `rainy_suburb`, `party_room`, `prison_cell`, `picnic_meadow`, `underground_cavern`), upgraded `VectorProps.ts` (`vault_door`, `wooden_crate`, `earth_globe`, `birthday_cake`, `house`) & `ThumbnailGen.ts`, plus HD `output/r2_scenery_gallery_sheet.png` audited via `view_file`. | M9 | R2 Survey (`r2_survey_scenery_engine_1`) |
| F70 | Crawled-Blueprint `PromptDirector` & Paired Long-Form (`16:9`) + Shorts (`9:16`) Compiler | Wire `src/engine/data/seedpitBlueprints.ts` directly into `PromptDirector.ts`; upgrade `buildShortTemplateParams` to use real crawled Shorts blueprints/sceneries/twists; add `compileStoryPair(req)` returning synchronized `16:9` Long-Form + `9:16` Shorts pair with cross-linked `youtubeMeta.relatedVideoTitle`, preserving 100% of `T1.53`/`T1.54` invariants. | M10 | R2 Survey (`r2_survey_story_ui_git_1`) |
| F71 | True Multi-Beat Narrative Choreography & Scenery Integration (`T1`–`T10`) | Eliminate ALL in-place `Math.sin` bouncing loops (`T9`, `T3`, `T4`, `T5`, `T6`, `T8`, `T10`); execute all 8 `T5` `solutionType`s; fix `T9` shadowed subtitle bug & floating Vex; move `drawSceneryBackground` inside `camera.applyTransform`; guard factory `drawHazardStripe` to industrial themes only; wire `drawSceneryForeground` + `T2`/`T3`/`T6` sceneries; sleeker `CameraAndHUD` leaving `>= 80%` unobstructed stage. | M10 | R2 Survey (`r2_survey_scenery_engine_1`, `r2_survey_story_ui_git_1`) |
| F72 | Additive Local API Blueprints & Paired-Story Endpoints | Add `GET /api/blueprints` and `POST /api/director/compile-pair` in `src/server/api.ts`, keeping all 13 existing routes & `403` traversal guards 100% backwards-compatible. | M11 | R2 Survey (`r2_survey_story_ui_git_1`) |
| F73 | Web Studio UI Blueprint Browser, Long↔Shorts Pair Switcher & Storyboard Editor | Additive UI panels in `src/ui/App.tsx`: Crawled `@seedpit` Blueprint Browser (All/Long/Shorts), Generate Paired Long+Shorts + instant 16:9↔9:16 switcher, Beat-by-Beat Storyboard Inspector/Editor synced to real Canvas & JSON, keeping ALL 38 frozen core + 20 Wave-2 `data-testid`s & `9:16` initial default intact. | M11 | R2 Survey (`r2_survey_story_ui_git_1`) |
| F74 | Real Engine-Bundled Standalone Interactive Story Preview | Build `src/preview/standalone.ts` via `scripts/build_standalone_preview.mjs` (`npm run build:preview`) bundling the REAL `src/engine/` into `public/standalone-preview.html` (and replacing legacy toy `Math.sin` previews so ZERO fake bouncing players remain). | M11 | R2 Survey (`r2_survey_story_ui_git_1`) |
| F75 | Upgraded Flagship Long-Form + Paired/Standalone Shorts Renders & Visual QA | Re-render `flagship_long_movie_16x9`, `flagship_long_16x9`, `flagship_shorts_9x16`, and `r2_paired_short_9x16` + Contact Sheets via real pipeline; run `ffprobe`/`ebur128` + side-by-side `view_file` visual audit against `research/frames/`; update Vietnamese `docs/PHASE3_QA_REPORT.md`, `README.md`, `docs/USER_GUIDE.md`. | M12 | R2 Requirements |
| F76 | Full Automated Regression & Verification Gate (Vitest + 117/117 E2E) | Verify 100% pass across `npm run typecheck`, `npm test` (including new crawler/scenery/choreography/API tests), `npm run build`, `npm run build:preview`, `crawl:seedpit --mode parse-only`, CLI batch `--dry-run`, `e2e/run-e2e.mjs --self-check --strict-tiers`, and full `117/117` E2E suite. | M12 | R2 Requirements |
| F77 | Clean `.gitignore`, Git Init & Full Source Code Push to GitHub + Whole-Project Audit | Create clean `.gitignore` (keeping `output/` locally for E2E while excluding `node_modules/`, `output/`, `dist/`, `research/frames/`, `research/samples/`, `*.log`, `.agents/`), `git init -b main`, commit clean source (~4 MB, 0 files > 2 MB), push to `phuongtryhard06/ballverse-studio` via `gh` CLI, and pass whole-project Forensic Audit (`CLEAN`). | M12 | R2 Survey (`r2_survey_story_ui_git_1`) |

---

## Milestones

| # | Name | Dedicated Agent Role (Vietnamese) | Scope | Dependencies | Status | Sub-Orch Conv ID |
|---|------|-----------------------------------|-------|-------------|--------|------------------|
| M1 | Phase 0: Environment, Competitor Audit & Scaffold | Round-1 Phase 0 Team | F01–F06: Tooling, initial `@seedpit` scan, scaffold, fonts, frozen types | none | COMPLETED | `20afc30aa0ac5057128e358f12196698` |
| M2 | Phase 1A: Core 2D Engine, Physics/Juice, Camera/HUD & Audio | Round-1 Core Engine Team | F07–F29: `CharacterRig`, `VectorProps`, `PhysicsJuice`, `CameraAndHUD`, `AudioEngine` | M1 | COMPLETED | main-agent takeover |
| M3 | Phase 1B: 6 Viral Templates, Exporter, ThumbnailGen & AI Bridge | Round-1 Pipeline Team | F30–F40: `T1`–`T6`, `validation`, `episodes/`, `Exporter`, `ThumbnailGen`, `AIBridge` | M2 | COMPLETED | main-agent takeover |
| M4 | Phase 2: Web Studio UI, Local API & CLI Batch Factory | Round-1 UI/CLI Team | F41–F52: Dark-Mode NLE UI, Local HTTP/SSE API, CLI single/batch renderer | M3 | COMPLETED | main-agent takeover |
| M5 | Phase 3: Flagship Sample Renders, Technical & Visual QA Loop & Docs | Round-1 QA Team | F53–F56: Initial flagship renders, Contact Sheet QA, Vietnamese docs | M4 | COMPLETED | main-agent takeover |
| E2E | Independent E2E Testing Track (Opaque-Box Tiers 1–4) | Round-1 E2E Track | F57 (Suite Creation): `TEST_INFRA.md`, 117 opaque-box E2E tests in `e2e/`, `TEST_READY.md` | none | COMPLETED | `cf643261a2947173327b37e495fd09f7` |
| M6 | Final Milestone: E2E 100% Pass (Tiers 1–4) → Hardening & Audit | Round-1 Final Gate | F57–F58: Tiers 1→4 100% pass, traversal hardening, clean audit | M5, E2E | COMPLETED | main-agent takeover |
| M7 | Wave-2 v2.0 Expansion: 135-Video DNA, 14 Sceneries, `T7`–`T10` & Director | Round-1 Wave-2 Team | F59–F64: Initial `SceneryEngine.ts`, `T7`–`T10`, `PromptDirector.ts`, `ep07`–`ep10` | M6 | COMPLETED | Wave-2 Team |
| M8 | R2 Dedicated `@seedpit` Deep Channel Crawler & Blueprints | **Agent 1: Chuyên gia Cào Kênh `@seedpit` & Trích xuất Kịch bản** | F65–F67: `src/cli/crawl.ts`, 35/35 Long + full Shorts harvest, `seedpit_story_blueprints.json`, `src/engine/data/seedpitBlueprints.ts`, IP denylist Vitest gate | none (Wave A parallel w/ M9) | COMPLETED | `92f40e1063c7f43b3f0097bda5f91d1b` |
| M9 | R2 Studio-Grade Scenery & Environment Art Overhaul | **Agent 2: Chuyên gia Mỹ thuật Khung cảnh & Đạo cụ 2D** | F68–F69: Modular `src/engine/scenery/*`, 14 upgraded themes + 7 interior variants, `drawSceneryForeground`, `<= 6ms/frame` 1080p gate, upgraded `VectorProps` & `ThumbnailGen`, HD Visual Gallery QA | none (Wave A parallel w/ M8) | COMPLETED | `22ce49885dcddc530f15aa112d1dd95e` |
| M10 | R2 Story-Driven Script Compiler & Choreography Engine (Long + Shorts) | **Agent 3: Chuyên gia Biên kịch & Đạo diễn Chuyển động (Video Dài + Shorts)** | F70–F71: Wire `seedpitBlueprints.ts` into `PromptDirector`, `compileStoryPair()` (16:9 + 9:16), eliminate all `Math.sin` bouncing across `T3`–`T10`, camera-scenery sync, hazard-tape fix, sleeker HUD | M8, M9 (Wave B) | COMPLETED | `c594a8a1` |
| M11 | R2 Web Studio UI, API & Real Engine Standalone Story Preview | **Agent 4: Chuyên gia Giao diện Web Studio & Trình Xem Trước Tương tác** | F72–F74: `GET /api/blueprints`, `POST /api/director/compile-pair`, Blueprint Browser, Long↔Shorts switcher, Storyboard Beat Editor, real engine-bundled standalone preview HTML (zero fake loops) | M10 (Wave C) | COMPLETED | `ae62b848` |
| M12 | R2 Flagship Renders, Visual Contact Sheet QA, 117 E2E & GitHub Push | **Agent 5: Chuyên gia Render QA, Kiểm định E2E & Đẩy Mã nguồn GitHub** | F75–F77: Upgraded Long-Form + Paired/Standalone Shorts MP4s, `ffprobe`/`ebur128` + `view_file` QA, Vitest + 117/117 E2E, Vietnamese docs, `.gitignore` + `git init` + GitHub push (`phuongtryhard06/ballverse-studio`), Whole-Project Forensic Audit | M11 (Wave D) | COMPLETED | main-agent completion |

---

## Interface Contracts

### 1. Core Simulation & Types Contract (`src/engine/types.ts`)
- **Video Formats**: `VideoFormat = '9:16' | '16:9'` (`1080×1920` and `1920×1080`), `fps: 30 | 60` (`FIXED_FPS = 60`, `FIXED_DT = 1 / 60`), `durationSec: 1..900`.
- **Template IDs (10)**:
  - `T1_ShortsPhysicsNote`
  - `T2_ShortsMultiplier`
  - `T3_ShortsDrama3Part`
  - `T4_Long10LivesGauntlet`
  - `T5_Long12StagesHeist`
  - `T6_LongSizeComparison`
  - `T7_Long100DoorsEscape`
  - `T8_LongEvolutionTournament`
  - `T9_LongStoryAdventureMovie`
  - `T10_LongVsBossRush`
- **Scenery Themes (14 — `src/engine/SceneryEngine.ts`)**:
  `night_yard | concrete_vault | laser_lab | gravity_chamber | furnace_boiler | treasure_vault | sunny_village | desert_pyramids | ocean_harbor | ancient_temple | antarctica_ice | volcano_lava | neon_cyber_city | deep_space_glass`.
- **Scene Transitions (6)**: `cut | elevator_doors | iris_circle | diagonal_shutter | whip_pan | portal_warp`.
- **Expressions (10)**: `idle | happy | surprised | smug | evil | angry | panic | crying | eating | dizzy`.
- **Accessories (8)**: `none | sprout | mini_horns | antenna | crown | halo | cap | bow`.
- **Musical Scales (6)**: `pentatonic_major | pentatonic_minor | major | minor | chromatic | lydian`.
- **SFX (12) & Voices (4) & BGM Moods (5)**:
  - `SfxId`: `boing | pop | munch | whoosh | alarm | heart_break | explosion | victory_jingle | metal_clang | laser_zap | slice | countdown_tick`
  - `VoiceId`: `happy_chirp | panic_gasp | angry_growl | sad_whimper`
  - `BgmMood`: `playful | scheming | intense | karma | silent`
- **`SeededRandom`**: `readonly seed: number; next(): number; range(min, max): number; int(min, maxInclusive): number; chance(p): boolean; pick<T>(items): T`.
- **`Canvas2DLike`**: Strict common subset of HTML5 `CanvasRenderingContext2D` and `@napi-rs/canvas` `SKRSContext2D` (avoid `ctx.roundRect` directly — use `drawRoundedRect` helper in `src/engine/utils/draw.ts`).
- **`SimulationEngine`**:
  ```ts
  export interface SimulationEngine {
    readonly templateId: TemplateId;
    init(seed: number, config: EpisodeConfig, designTokens?: DesignTokens): void;
    step(dt: number): void;
    render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void;
    drainAudioEvents(): AudioEvent[];
    getCurrentFrame(): number;
    getTotalFrames(): number;
    getMetadata(): EpisodeMetadata;
  }
  ```
- **`EpisodeConfig` (Canonical Schema v1.0)**:
  `{ schemaVersion: '1.0', id, title, slug, templateId, format, fps: 30 | 60, durationSec, seed, hookText, ctaText?, partBadge?, characters: { hero, villain, meme?, hybrid? }, audio: { masterVolume, noteVolume, sfxVolume, bgmVolume, scale, instrument, bgmEnabled, bgmTrack?, externalAssetsDir? }, thumbnail: { layout, headline, heroExpression, villainExpression, accentProp? }, youtubeMeta?: { titleSuggestions?, description?, hashtags?, pinnedComment?, relatedVideoTitle? }, params: Record<string, unknown> }`.

### 2. Local Backend HTTP / SSE API Contract (`src/server/api.ts`)
Served on default API port (e.g., `http://localhost:3001`) and proxied cleanly under `/api/*` by Vite `npm run dev` (`http://localhost:5173`):
- `GET /api/health` → `200` `{ ok: true, ffmpegAvailable, ffprobeAvailable, version }`
- `GET /api/presets` → `200` `{ presets: Array<{ id, name, templateId, format, source: 'builtin' | 'file', config }> }`
- `GET /api/assets/audio` → `200` `{ sfx: string[], bgm: string[] }`
- `POST /api/validate` → `200` `{ valid: true, summary: { templateId, format, width, height, fps, totalFrames, durationSec } }` | `400` `{ valid: false, errors: Array<{ path, message }> }`
- `POST /api/director/compile` → Req `{ prompt, durationSec?, durationRange?: { minSec, maxSec }, format?, fps?: 30 | 60, templateId?: TemplateId | 'auto', scenery?: SceneryTheme | 'auto', seed?, characters? }` → `200` `{ valid: true, config, summary: { templateId, durationSec, formattedDuration, fps, language, estimatedChapters, sceneries, chapters, blueprintId?, twistId? } }` | `400`
- `POST /api/thumbnail` → `200` `image/png` (`1280×720`) or `?encoding=json` `{ dataUrl, width: 1280, height: 720, bytes }` | `400`
- `POST /api/render` → Req `{ config, outputName? }` → `202` `{ jobId, episodeName, outputDir, totalFrames }` | `400` invalid | `409` active conflict
- `GET /api/render/:jobId` → `200` `{ jobId, status, stage, currentFrame, totalFrames, percent, etaSec, outputs?, error? }`
- `GET /api/render/:jobId/events` → `200` `text/event-stream` (`progress`, `stage`, `completed`, `failed`, `cancelled`)
- `POST /api/render/:jobId/cancel` → `200` `{ jobId, status: 'cancelled' }` | `404`
- `POST /api/ai/prompt` → Req `{ templateId, topic, format, durationSec, characters? }` → `200` `{ prompt, templateId }`
- `POST /api/ai/generate` → Req `{ provider: 'gemini' | 'openai', apiKey, model?, baseUrl?, templateId, topic, format, durationSec, characters? }` → `200` `{ config, valid: true }` | `400`/`401`/`429`/`502` (NEVER log or persist `apiKey`!)
- `GET /api/output/:episodeName/:fileName` → Streams `video.mp4`, `thumbnail.png`, `metadata.json`, or `chapters.txt`; rejects path traversal (`..`, `/`, `\`) with `400`/`403`.

### 3. CLI Batch Factory Contract (`npm run render`)
- Single episode: `npm run render -- --config <path.json> [--out <dir>] [--fps 30|60] [--width W] [--height H] [--duration S] [--thumbnail-only] [--dry-run]`
- Batch folder: `npm run render -- --batch <dir>` (alias `--dir <dir>`) `[--out <dir>] [--thumbnail-only] [--dry-run] [--fail-fast]`
- Help: `npm run render -- --help` → exit `0`
- Exit codes: `0` success, `1` runtime/FFmpeg failure, `2` CLI arg / missing file / JSON schema / odd-dimension (`yuv420p`) validation error.

### 4. Output Directory Contract (`output/<episode_name>/`)
```text
output/<episode_name>/
├── video.mp4       # H.264 (yuv420p, crf 18, +faststart, 30/1 or 60/1 fps, 1080x1920 or 1920x1080) + AAC stereo 48kHz (-14 LUFS)
├── thumbnail.png   # 1280x720 PNG (<2MB), bottom-right duration pill corner kept clear
├── metadata.json   # { episodeId, templateId, format, resolution, fps, durationSec, title, titleVariants, description, chapters, hashtags, pinnedComment, generatedAt }
└── chapters.txt    # Present for Long-Form (T4..T10) and multi-chapter configs; YouTube format ("0:00 ...", >=3 entries, >=10s spacing)
```

### 5. Web UI Stable Selectors (`data-testid` Contract for E2E Independence)
To enable reliable opaque-box Playwright testing without brittle CSS selectors, Web Studio UI exposes 38 frozen core `data-testid` attributes + 16 Wave-2 Long-Form Prompt Director `data-testid` attributes:
- **Core Frozen Selectors (38)**:
  - `format-select`, `template-select`, `hero-name-input`, `hero-color-input`, `hero-accessory-select`, `villain-name-input`, `villain-color-input`, `villain-glow-input`, `villain-accessory-select`
  - `preview-canvas`, `safe-zone-toggle`, `safe-zone-overlay`, `play-pause-btn`, `restart-btn`, `step-back-btn`, `step-forward-btn`, `timeline-scrubber`, `frame-readout`, `live-audio-toggle`
  - `preset-select`, `json-editor`, `validate-json-btn`, `validation-status`, `generate-thumbnail-btn`, `thumbnail-preview-img`
  - `ai-topic-input`, `ai-build-prompt-btn`, `ai-prompt-output`, `ai-paste-input`, `ai-import-btn`, `ai-provider-select`, `ai-apikey-input`, `ai-generate-btn`
  - `render-mp4-btn`, `cancel-render-btn`, `render-progress-bar`, `render-status-text`, `render-output-links`
- **Wave-2 Long-Form Prompt Director & FPS Selectors (20)**:
  - `duration-input`, `fps-select`
  - `director-idea-chip-0`, `director-idea-chip-1`, `director-idea-chip-2`
  - `director-prompt-input`, `director-range-pill-shorts`, `director-range-pill-1_2m`, `director-range-pill-2_4m`, `director-range-pill-4_6m`, `director-range-pill-6_9m`, `director-range-pill-9_12m`, `director-duration-slider`, `director-duration-input`, `director-fps-select`, `director-template-select`, `director-scenery-select`, `director-format-select`, `director-compile-btn`, `director-status-banner`, `director-chapter-list`, `director-chapter-item`
- **Round-2 Additive Contracts (STRICTLY ADDITIVE — zero breaking changes to 38 core + 20 Wave-2 selectors or 13 existing API routes):**
  - **Crawler Blueprint Module (`src/engine/data/seedpitBlueprints.ts`, owned by `M8`)**: Browser-safe pure TS (zero Node `fs` imports), importing only existing union types (`SceneryTheme`, `TemplateId`, `ExpressionState`, `PropId`, `SfxId`, `BgmMood`, `WeatherType`, `SceneTransitionKind`, `Vec2`) from `../types.js`. Exports `CRAWL_PROVENANCE`, `LONG_FORM_STORY_BLUEPRINTS` (`>=35`), `SHORTS_STORY_BLUEPRINTS` (`>=40`), `GAG_AND_TRAP_CATALOG`, `LONG_SHORTS_PAIRS`, `findMatchingBlueprints()`, `pickCompanionShortBlueprint()`. Zero `Seed`/`Seeds`/`Kevin`/`Nokia`/`SEEDPIT` leaks allowed in user-facing text.
  - **Studio Scenery Contract (`src/engine/SceneryEngine.ts` + `src/engine/scenery/*`, owned by `M9`)**: Preserves `SCENERY_THEMES.length === 14` and frozen `Canvas2DLike`; adds optional `SceneryVariant` (`'brick_workshop' | 'cozy_living_room' | 'rainy_suburb' | 'party_room' | 'prison_cell' | 'picnic_meadow' | 'underground_cavern'`) & `bleedPx?: number` on `SceneryRenderOptions`; exports `drawSceneryForeground(ctx, w, h, theme, opts)`, `drawFloorReflection(...)`, and `isIndustrialScenery(theme)`. Every theme & variant MUST average `<= 6.0 ms/frame` at `1920×1080` on `@napi-rs/canvas@1.2.0`.
  - **Paired Story Compiler (`src/engine/PromptDirector.ts`, owned by `M10`)**: Exports `compileStoryPair(req)` returning `{ sharedStoryId, blueprintId, longForm: PromptDirectorResult, shorts: PromptDirectorResult, beatMap }` with cross-linked `youtubeMeta.relatedVideoTitle`; `T1`–`T10` consume real beat choreography (`StoryBeatSpec`) with zero in-place `Math.sin` loops.
  - **Additive Local API (`src/server/api.ts`, owned by `M11`)**: `GET /api/blueprints` (`?format=16:9|9:16&archetype=...`) and `POST /api/director/compile-pair`.

---

## Code Layout & Exclusive Write Ownership

```text
/home/antigravity/ballverse-studio/
├── PROJECT.md                    # Shared single source of truth (Top-level Orchestrator)
├── TEST_INFRA.md                 # E2E Test Index (E2E Track ONLY)
├── TEST_READY.md                 # E2E Completion Signal (E2E Track ONLY)
├── .gitignore                    # Clean GitHub exclusion rules (M12)
├── package.json                  # Scripts: dev, build, build:preview, test, render, crawl:seedpit, typecheck (M8/M11)
├── tsconfig.json                 # Strict TS config
├── vite.config.ts                # Vite + React + /api proxy + 403 traversal guard
├── vitest.config.ts              # Unit/integration test config
├── README.md                     # Vietnamese Quickstart, Crawler & GitHub Guide (M12)
├── docs/
│   ├── COMPETITOR_TECH_AUDIT.md  # Phase 0 Audit + Design Tokens
│   ├── COMPETITOR_STORY_DNA.md   # Deep @seedpit Crawl & Story DNA Report (M8)
│   ├── PHASE3_QA_REPORT.md       # Technical + Visual QA Report for Flagship & R2 Renders (M12)
│   └── USER_GUIDE.md             # Detailed Vietnamese Studio Manual (M12)
├── research/
│   ├── catalog/                  # Flat channel JSONL & metrics (tracked)
│   ├── harvest/                  # Crawler outputs: raw_*_full.json, crawl_report.json, seedpit_story_blueprints.json (M8, tracked)
│   ├── samples/                  # Local scraped keyframes (gitignored)
│   └── frames/                   # Local Contact Sheet PNGs (gitignored)
├── public/
│   ├── fonts/                    # Vendored OFL .ttf fonts + OFL license (tracked)
│   └── standalone-preview.html   # Real engine-bundled offline interactive story preview (M11)
├── scripts/
│   └── build_standalone_preview.mjs # Bundles real src/engine/ into self-contained HTML preview (M11)
├── assets/                       # Optional drop-in user .wav/.mp3 SFX & BGM
├── episodes/                     # Ready-to-run JSON configs covering T1-T10 + paired Long/Shorts (M10)
├── output/                       # Local rendered MP4, PNG, metadata, chapters, QA contact sheets (M9/M12, gitignored)
├── src/
│   ├── engine/                   # 100% shared Browser + Headless engine (ZERO Node-only imports in core!)
│   │   ├── types.ts              # Types & contracts (M9 additive; Canvas2DLike FROZEN)
│   │   ├── data/
│   │   │   └── seedpitBlueprints.ts # Browser-safe copyright-safe crawled blueprints (M8)
│   │   ├── scenery/              # Modular studio-grade 2D scenery craft modules (M9)
│   │   ├── SceneryEngine.ts      # Backward-compatible facade + drawSceneryForeground + drawFloorReflection (M9)
│   │   ├── VectorProps.ts        # Upgraded cel-shaded 2D vector props (M9)
│   │   ├── ThumbnailGen.ts       # High-CTR 1280x720 PNG generator using upgraded scenery (M9)
│   │   ├── CameraAndHUD.ts       # Camera, Split-Screen, sleeker Safe-Zone HUD (M10)
│   │   ├── PromptDirector.ts     # Blueprint-wired Long-Form + Paired Shorts Story Compiler (M10)
│   │   ├── AIBridge.ts / validation.ts # Schema validation & AI bridge (M10)
│   │   └── templates/            # T1..T10 real multi-beat choreography & scenery integration (M10)
│   ├── cli/
│   │   ├── crawl.ts              # Dedicated @seedpit Channel Crawler CLI (M8)
│   │   └── render.ts             # CLI single & batch factory
│   ├── preview/
│   │   └── standalone.ts         # Real engine standalone preview entrypoint (M11)
│   ├── server/
│   │   └── api.ts                # Local Node HTTP/SSE API (+ /api/blueprints, /api/director/compile-pair) (M11)
│   └── ui/                       # React/Vite Dark-Mode NLE Web Studio UI (Blueprint Browser + Storyboard Editor) (M11)
├── tests/                        # Vitest suites (crawler-blueprints, scenery-craft, story-choreography, api-blueprints-pair)
└── e2e/                          # Standalone Opaque-Box 4-Tier E2E Suite (READ-ONLY for Implementation Track!)
```

### Exclusive Write Ownership Rules (Round 2)
- **M8 (Wave A — Crawler Agent)**: Owns `src/cli/crawl.ts`, `src/engine/data/seedpitBlueprints.ts`, `research/harvest/**`, `tests/crawler-blueprints.test.ts`, `docs/COMPETITOR_STORY_DNA.md`, `package.json` (`crawl:seedpit`).
- **M9 (Wave A — Scenery Art Agent)**: Owns `src/engine/types.ts`, `src/engine/SceneryEngine.ts`, `src/engine/scenery/**`, `src/engine/VectorProps.ts`, `src/engine/ThumbnailGen.ts`, `tests/scenery-craft.test.ts`, `output/r2_scenery_gallery_sheet.png`. *(100% disjoint from M8!)*
- **M10 (Wave B — Story & Choreography Agent)**: Owns `src/engine/PromptDirector.ts`, `src/engine/AIBridge.ts`, `src/engine/validation.ts`, `src/engine/CameraAndHUD.ts`, `src/engine/templates/**`, `episodes/**`, `tests/story-choreography.test.ts`.
- **M11 (Wave C — Web Studio UI & Preview Agent)**: Owns `src/server/api.ts`, `src/ui/**`, `src/preview/**`, `scripts/build_standalone_preview.mjs`, `public/standalone-preview.html`, legacy brain preview sync, `package.json` (`build:preview`), `tests/api-blueprints-pair.test.ts`.
- **M12 (Wave D — QA Render, E2E Verification & GitHub Delivery Agent)**: Owns `output/**` flagship renders & QA sheets, `docs/PHASE3_QA_REPORT.md`, `README.md`, `docs/USER_GUIDE.md`, `.gitignore`, `.git/` + GitHub push.
- **E2E Testing Track (LOCKED)**: Implementation Track MUST NOT modify `e2e/`, `TEST_INFRA.md`, or `TEST_READY.md`.
- **Agent Metadata**: STRICTLY inside `/home/antigravity/.agents/teamwork/<agent_folder>/`. NEVER place source code, tests, or data in `.agents/teamwork/`.
