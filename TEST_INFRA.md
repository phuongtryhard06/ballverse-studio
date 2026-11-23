# Test Infrastructure — BallVerse Studio (Opaque-Box 4-Tier E2E Suite)

**Project Root:** `/home/antigravity/ballverse-studio`  
**Specification Source:** `/home/antigravity/ballverse-studio/PROJECT.md`  
**Original User Request:** `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md`  
**Suite Location:** `/home/antigravity/ballverse-studio/e2e/`  
**Completion Signal:** `/home/antigravity/ballverse-studio/TEST_READY.md` *(published strictly after full E2E Track Verification Wave & Forensic Auditor `CLEAN`)*

---

## 1. Test Philosophy

1. **100% Opaque-Box & Requirement-Driven**: Every test validates user-facing requirements from `PROJECT.md § Feature Inventory` and `§ Interface Contracts` exclusively through public boundaries:
   - **CLI execution**: `npm run render -- ...` via `child_process` (checking exit codes `0`/`1`/`2`, stdout/stderr, and emitted files).
   - **Local HTTP / SSE API**: `fetch` against `/api/*` endpoints (`GET /api/health`, `/api/presets`, `/api/assets/audio`, `POST /api/validate`, `/api/thumbnail`, `/api/render`, `/api/render/:jobId`, `/api/render/:jobId/events`, `/api/render/:jobId/cancel`, `/api/ai/prompt`, `/api/ai/generate`, `GET /api/output/:episodeName/:fileName`).
   - **Web Studio UI**: Headless Playwright Chromium (`PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright`, `playwright-core` resolved at runtime) interacting solely via the stable semantic `data-testid` contract in `PROJECT.md § Interface Contracts #5`, verifying live `<canvas>` pixel rendering and zero uncaught console/page errors.
   - **Media & Artifact Forensics**: Independent inspection of rendered `output/<episode>/` artifacts via `ffprobe` (H.264 `yuv420p`, `60/1` fps, exact `1080×1920` or `1920×1080`, stereo `aac` 48kHz), MP4 binary `+faststart` (`moov` before `mdat`), `ffmpeg -af volumedetect` (non-silence), `ffmpeg -af ebur128` (`-14 ± 2 LUFS` integrated loudness & true peak), raw decoded frame pixel checks, pure PNG IHDR inspection (`1280×720`, `< 2 MB`), `metadata.json` schema checks, and YouTube `chapters.txt` compliance checks.
   - **Deliverable & Documentation Audits**: Verification of Phase 0 (`docs/COMPETITOR_TECH_AUDIT.md`), Phase 3 (`docs/PHASE3_QA_REPORT.md` + flagship `output/` bundles), and Vietnamese user documentation (`README.md`, `docs/USER_GUIDE.md`).
2. **Zero Internal Coupling**: Tests under `e2e/` NEVER import or reference any internal module from `src/engine/`, `src/server/`, `src/ui/`, or `src/cli/`.
3. **Standalone Zero-Root-Edit Runner**: Powered by Node 22 built-in `node:test` + `node:assert/strict` (ESM `.mjs`) via `e2e/run-e2e.mjs` — requires ZERO edits to root `package.json`.
4. **Isolation, Speed & Cleanliness**:
   - All temporary render outputs go into per-test `fs.mkdtemp` directories (`--out <tmp>` or unique slug) and are cleaned up in `finally`.
   - Any drop-in audio test writing temporary WAVs into `assets/sfx/` or `assets/bgm/` snapshots existing files beforehand and restores the directory identically in `finally`.
   - Tier 1–3 render fixtures use compact `2–3s` (`120–180` frames @ 60fps) configs for brisk execution on 2 vCPUs while exercising the real full RGBA→FFmpeg + offline WAV pipeline; full 20–30s flagship verification runs in Tier 4 (`Workflow 5`).
5. **Pre-Implementation Self-Check**: `node e2e/run-e2e.mjs --self-check` validates syntax, opaque-box import isolation, anti-stub checks, fixture schema compliance, helper self-tests, and per-tier test discovery cleanly before `src/` exists.

---

## 2. Feature Inventory & E2E Coverage Mapping

Every user-facing feature in `PROJECT.md § Feature Inventory` maps explicitly to opaque-box tests across Tiers 1–4:

| Area | `PROJECT.md` Features | Public Boundary Tested | Tier 1 (Happy) | Tier 2 (Boundary/Neg) | Tier 3 (Pairwise) | Tier 4 (Workflows) |
|---|---|---|---|---|---|---|
| **CLI Single & Batch Factory** | F51, F52, F36, F37 | `npm run render -- ...` | `--help`, `--dry-run`, `--thumbnail-only`, `--out`, single 9:16 & 16:9, `--batch`/`--dir` | Missing file, malformed JSON, invalid fields, odd dims (`yuv420p`), empty/partial batch, `--fail-fast`, traversal slug | CLI vs Web API determinism; Format × Template batch | Workflow 3 (Daily 6-Template Batch), Workflow 4 (3-Part Series) |
| **6 Viral Templates (`T1`–`T6`)** | F30–F35, F15–F23 | CLI render + Web UI preset/switch + `ffprobe`/frame pixels | All 6 templates `T1`–`T6` render valid 60fps MP4 with animated distinct frames & chapters (`T4`–`T6`) | `durationSec=1`, `stageCount=1` vs `30`, `particleDensity=0`, 60-char Hook overflow guard | `9:16` & `16:9` cross-format matrix across `T1`–`T6` | Workflow 1 (`T1`), Workflow 2 (`T5`), Workflow 3 (`T1`–`T6`), Workflow 4 (`T3`), Workflow 5 (`Sample A/B`) |
| **Character Customizer & Copyright-Safe Cast** | F07–F14, F43 | Web UI inputs + JSON sync + Canvas pixels + MP4/Thumb/Meta | Hero/Villain name, color, glow, accessory edits reflected in UI, Canvas & JSON; original IP defaults | Invalid hex / clamped extremes; non-Seed/Kevin copyright-safe default check | Customizer × Canvas / MP4 keyframes / Thumbnail / `metadata.json`; Scrub × Live Customizer edit | Workflow 1 (Brand Cast), Workflow 5 (Original IP QA) |
| **Web Studio UI Shell, Viewport, Safe Zone & Transport** | F24, F41, F42, F44–F46 | Playwright Chromium (`data-testid` contract) | Dark-mode shell zero console errors, Format switch, Sim/Audio controls, Safe Zone toggle, Play/Pause/Restart/Step±1/Scrubber, Live Web Audio toggle | Broken JSON freezes valid Canvas & disables Render; `Step -1` at `0` & `Step +1` at `totalFrames - 1` clamp; backward seek determinism | Safe Zone ON vs OFF export zero-leakage pixel equality; Mid-timeline Scrub × Live Edit | Workflow 1 (Interactive Shorts Studio), Workflow 2 (AI → Long-Form) |
| **JSON Editor, Presets, Thumbnail & AI Bridge** | F38, F39, F47, F48 | Web UI Right Panel + `/api/presets`, `/api/validate`, `/api/thumbnail`, `/api/ai/*` | Built-in presets (`T1`–`T6`), `Validate JSON`, `Generate Thumbnail Preview` (`1280×720`), AI Prompt Builder, Paste JSON Importer | Malformed/garbage AI paste preserves valid script; missing/invalid AI key (`400`/`401`) via local mock; masked `type="password"` & zero secret leak; 8-word headline bounds | Fenced markdown AI Paste × Validate × Render; Preset × Format × Thumbnail | Workflow 2 (AI Script → Long-Form 16:9) |
| **Local HTTP / SSE Render API** | F49, F50 | `fetch` + SSE against `/api/*` | All 12 endpoints (`/api/health` .. `/api/output/:ep/:file`), live SSE `progress`/`stage`/`completed`, Bottom Bar render UI | `POST /api/validate` `400` JSONPath, `/api/output/../../etc/passwd` `400`/`403`, duplicate concurrent `409`, `/cancel` process cleanup, unknown job `404` | CLI vs API determinism; Safe Zone ON × API Render | Workflow 1 & Workflow 2 (SSE Render + Artifact Download) |
| **Output Artifacts & Audio Drop-In (`-14 LUFS`)** | F25–F29, F37, F38, F40 | `ffprobe`, `volumedetect`, `ebur128`, PNG IHDR, `assets/sfx/`, `assets/bgm/` | `video.mp4` (`h264`, `yuv420p`, `60/1`, `+faststart`, `aac` 48kHz, non-silent), `thumbnail.png` (`1280×720 <2MB`), `metadata.json`, `chapters.txt`, custom WAV drop-in detection & mix | 0-byte & corrupt WAV graceful fallback to procedural synth; all volumes `0` valid silent AAC mux | Audio source (`procedural` vs `drop-in WAV` vs `bgmVolume=0`) × volume matrix | Workflow 3 (Batch + Drop-In WAV), Workflow 5 (`-14 ± 2 LUFS` Flagship Audit) |
| **Phase 0 & Phase 3 Deliverables & Vietnamese Docs** | F01–F06, F53–F56 | Filesystem & media QA audit | `docs/COMPETITOR_TECH_AUDIT.md`, `docs/PHASE3_QA_REPORT.md`, Vietnamese `README.md` / `docs/USER_GUIDE.md` presence & substantive sections | Non-placeholder / non-empty checks & real media path verification | Cross-check `output/` flagship samples against `PHASE3_QA_REPORT.md` | Workflow 5 (Complete Phase 3 Production QA Audit) |

---

## 3. Test Architecture

```text
/home/antigravity/ballverse-studio/e2e/
├── run-e2e.mjs                                    # Standalone Node 22 runner (--tier 1..4, --all, --self-check, --help)
├── lib/
│   ├── cli.mjs                                    # Isolated temp dirs, npm run render spawner, safe assets/ backup-restore
│   ├── media.mjs                                  # ffprobe, volumedetect, ebur128, MP4 faststart, PNG IHDR, RGBA diff, WAV synth, chapters/metadata validators
│   ├── server.mjs                                 # Studio dev/API lifecycle manager (reuse env or ephemeral ports + group kill), fetch/SSE helpers, offline mock AI server
│   ├── browser.mjs                                # Lazy runtime playwright-core loader (/opt/ms-playwright), frozen PROJECT.md data-testid map, Canvas snapshot inspector
│   └── fixtures.mjs                               # Fixture loader/cloner, EpisodeConfig v1.0 schema validator, fenced AI markdown builder
├── fixtures/
│   ├── t1-physics-9x16.json                       # Compact 2.5s T1 Shorts (9:16, 60fps, original IP Pip & Vex)
│   ├── t2-multiplier-9x16.json                    # Compact 2.5s T2 Multiplier Shorts (9:16)
│   ├── t3-drama-part1-9x16.json                   # Compact 2.5s T3 Drama Part 1 (9:16)
│   ├── t3-drama-part2-9x16.json                   # Compact 2.5s T3 Drama Part 2 (9:16)
│   ├── t3-drama-part3-9x16.json                   # Compact 2.5s T3 Drama Part 3 FINAL (9:16)
│   ├── t4-gauntlet-16x9.json                      # Compact 3s T4 10-Lives Gauntlet (16:9)
│   ├── t5-heist-16x9.json                         # Compact 3s T5 12-Stages Heist w/ Split-Screen (16:9)
│   ├── t6-size-16x9.json                          # Compact 3s T6 Size Comparison (16:9)
│   └── invalid/
│       ├── malformed-syntax.json                  # Broken JSON syntax
│       ├── invalid-template.json                  # Unknown templateId ("T99_Invalid")
│       ├── invalid-format.json                    # Unsupported format ("4:3")
│       ├── negative-duration.json                 # durationSec: -5
│       ├── zero-fps.json                          # fps: 0
│       └── traversal-episode-id.json              # Path traversal slug/id ("../../evil/pwn")
├── tier1/                                         # Tier 1 — Feature Coverage (Happy Paths)
│   ├── cli-and-templates.test.mjs
│   ├── studio-ui-controls.test.mjs
│   ├── studio-ui-editor-ai-export.test.mjs
│   └── api-assets-and-deliverables.test.mjs
├── tier2/                                         # Tier 2 — Boundary & Negative Cases
│   ├── cli-negative-and-bounds.test.mjs
│   ├── api-security-and-jobs.test.mjs
│   ├── ui-resilience-and-clamps.test.mjs
│   └── media-and-audio-edge-cases.test.mjs
├── tier3/                                         # Tier 3 — Pairwise Cross-Feature Combinations
│   ├── format-template-character-matrix.test.mjs
│   ├── safezone-audio-determinism.test.mjs
│   └── ui-interactive-combinations.test.mjs
└── tier4/                                         # Tier 4 — Real-World Production Workflows
    ├── workflow-1-shorts-studio.test.mjs
    ├── workflow-2-ai-longform.test.mjs
    ├── workflow-3-batch-factory.test.mjs
    ├── workflow-4-drama-3part-series.test.mjs
    └── workflow-5-phase3-flagship-qa.test.mjs
```

### Runner Commands
- Self-check (validates harness, syntax, opaque-box boundaries, fixtures & helper self-tests before or after implementation):
  `node e2e/run-e2e.mjs --self-check`
- Sequential Tier Execution (used in Final Milestone M6):
  - `node e2e/run-e2e.mjs --tier 1`
  - `node e2e/run-e2e.mjs --tier 2`
  - `node e2e/run-e2e.mjs --tier 3`
  - `node e2e/run-e2e.mjs --tier 4`
  - `node e2e/run-e2e.mjs --all`

---

## 4. Tier 4 Real-World Production Workflows

1. **Workflow 1 — Interactive Shorts 9:16 Creator Journey (`workflow-1-shorts-studio.test.mjs`)**:
   Launch Web Studio UI in Playwright → choose `9:16` + `T1_ShortsPhysicsNote` → customize original brand Hero & Villain names/colors/glow/accessories → toggle YouTube Safe Zone Guide ON & confirm visible overlay → scrub timeline & confirm live animated Canvas frames → click `Generate Thumbnail Preview` (`1280×720`) → click `Render MP4 (60fps + Audio)` in Bottom Bar → observe real SSE progress to `completed` → download/inspect output bundle (`video.mp4` via `ffprobe`/`volumedetect`/`ebur128`/`+faststart`, `thumbnail.png` `1280×720 <2MB`, `metadata.json` with custom character branding).
2. **Workflow 2 — AI Script → Long-Form 16:9 Production Workflow (`workflow-2-ai-longform.test.mjs`)**:
   Open AI Episode JSON Generator in Web Studio UI → build schema-aware prompt for `T5_Long12StagesHeist` (`16:9`, 30s) → paste conversational LLM output wrapped in ```` ```json ... ``` ```` fences representing a 30s 3-stage `T5` episode with Split-Screen reaction → import & click `Validate JSON` → trigger real backend render → verify `1920×1080` `60/1` fps `h264`/`yuv420p` + stereo `aac` MP4, `1280×720` PNG thumbnail, `metadata.json`, and YouTube-compliant `chapters.txt` (`0:00` first chapter, `>=3` ascending chapters spaced `>=10s`).
3. **Workflow 3 — Headless Daily Batch Factory Across All 6 Templates + Custom Drop-In Audio (`workflow-3-batch-factory.test.mjs`)**:
   Stage valid synthetic `.wav` files into `assets/sfx/` and `assets/bgm/` (with `finally` backup/restore) → stage a temporary batch directory containing compact episodes for ALL 6 templates (`T1`–`T6`) → execute `npm run render -- --batch <dir> --out <tmpOut>` → assert exit code `0`, zero failures in summary, and full technical media QA (`video.mp4`, `thumbnail.png`, `metadata.json`, plus `chapters.txt` for `T4`–`T6`) on all 6 output bundles.
4. **Workflow 4 — Multi-Episode Shorts 3-Part Drama Series (`workflow-4-drama-3part-series.test.mjs`)**:
   Batch-render a 3-episode `T3_ShortsDrama3Part` series (`PART 1`, `PART 2`, `PART 3 (FINAL)`) headlessly → verify all 3 `1080×1920` 60fps MP4s pass `ffprobe`/`volumedetect`, exhibit distinct frame pixels across parts (not duplicated copies), and emit complete `thumbnail.png` and `metadata.json` YouTube publishing packages.
5. **Workflow 5 — Flagship Phase 3 Production QA Audit (`workflow-5-phase3-flagship-qa.test.mjs`)**:
   Inspect the repository's Phase 0, Phase 3, and Vietnamese deliverables end-to-end: locate rendered Flagship Sample A (Shorts `9:16`, 20–30s) and Sample B (Long-Form `16:9`, 30s) bundles under `output/`, verify strict technical media compliance (`ffprobe`, `volumedetect` `max_volume > -20 dB`, `ebur128` `-14.0 ± 2.0 LUFS`, true peak `<= -0.5 dBTP`, `1280×720 <2MB` thumbnails, `metadata.json`, Sample B YouTube-valid `chapters.txt`, copyright-safe original character naming), and verify substantive non-empty `docs/COMPETITOR_TECH_AUDIT.md`, `docs/PHASE3_QA_REPORT.md`, `README.md` (Vietnamese), and `docs/USER_GUIDE.md` (Vietnamese).

---

## 5. Coverage Thresholds & Quality Gates

| Tier | Minimum Target | Verification Rules |
|---|---|---|
| **Tier 1 (Feature Coverage)** | **>= 50 tests** (>= 5 happy-path tests per major feature area across all 8 areas) | Every feature F01–F56 user-facing contract exercised via CLI, HTTP/SSE, Playwright UI, or artifact forensics |
| **Tier 2 (Boundary & Negative)** | **>= 35 tests** (>= 5 negative/boundary tests per major error domain) | Non-zero exit codes, HTTP `400`/`401`/`403`/`404`/`409`, path-traversal rejection, zero secret leakage, process cleanup, clamp & fallback checks |
| **Tier 3 (Pairwise Combinations)** | **>= 20 tests** (all 7 pairwise interaction matrices) | Format × Template, Customizer × All Outputs, Safe Zone ON × Export zero-leakage pixel diff `== 0`, Audio Source × Volume, CLI vs API determinism, Scrub × Live Edit, AI Fenced Paste × Validate × Render |
| **Tier 4 (Production Workflows)** | **5 complete E2E workflows** (>= 5 real-world multi-step journeys) | Full user journeys from interactive UI/AI/CLI batch to `ffprobe`/`ebur128`/thumbnail/metadata/docs QA |
| **Total Suite** | **>= 110 opaque-box test cases** | 0 imports from `src/`; 0 vacuous/stub assertions; `node e2e/run-e2e.mjs --self-check` exit `0`; Forensic Auditor `CLEAN` |
