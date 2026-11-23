# BallVerse Studio — Danh Sách Việc Đã Xong & Việc Cần Làm Tiếp (Handoff Checklist)

**GitHub Repository:** https://github.com/phuongtryhard06/ballverse-studio  
**Nhánh chính:** `main`  
**Đặc tả kiến trúc đầy đủ:** `PROJECT.md` · `TEST_INFRA.md` · `docs/COMPETITOR_STORY_DNA.md`

---

## 1. Những Gì ĐÃ HOÀN THÀNH & ĐÃ ĐẨY LÊN GITHUB

### Nền tảng cốt lõi (`M1` – `M7` / v1.0 & v2.0)
- **Shared 2D Canvas Engine (`src/engine/`):** `CharacterRig.ts` (4 nhân vật gốc an toàn bản quyền **Pip, Vex, Brik, Nova**, 10 biểu cảm, mắt liếc `atan2`, squash-and-stretch, hào quang neon phản diện), `PhysicsJuice.ts` (Matter.js + lồng xoay sub-step + hạt + Hit-Stop + Screen-Shake), `CameraAndHUD.ts` (Follow / Punch-Zoom / Logarithmic Scale / Split-Screen CCTV), `AudioEngine.ts` (48kHz stereo WAV `-14 LUFS`, 12 SFX, 4 giọng, 4-mood BGM + drop-in `assets/`).
- **10 Template Engine (`src/engine/templates/T1`..`T10`):**
  - Shorts (`9:16` & `16:9`): `T1_ShortsPhysicsNote`, `T2_ShortsMultiplier`, `T3_ShortsDrama3Part`
  - Long-Form (`16:9` & `9:16`, 1–15 phút, `30/60fps`): `T4_Long10LivesGauntlet`, `T5_Long12StagesHeist`, `T6_LongSizeComparison`, `T7_Long100DoorsEscape`, `T8_LongEvolutionTournament`, `T9_LongStoryAdventureMovie`, `T10_LongVsBossRush`
- **Long-Form Prompt Director (`src/engine/PromptDirector.ts`):** Biên dịch Prompt Tiếng Việt / Tiếng Anh không cần API key, hỗ trợ 6 khoảng thời lượng tự nhiên lẻ giây (`Shorts 26–56s`, `1–2m`, `2–4m`, `4–6m`, `6–9p RPM`, `9–12m` + `15–900s`).
- **Web Studio UI + Local HTTP/SSE API + CLI Batch Factory:** `src/ui/App.tsx`, `src/server/api.ts`, `src/cli/render.ts`, `episodes/ep01..ep10` (10 file preset), bộ kiểm thử 117 bài E2E hộp đen (`e2e/`) + Vitest (`tests/`).

### Round 2 — Wave A (`M8` & `M9` vừa hoàn tất code trước khi đẩy GitHub)
- **`M8` — Agent Chuyên Cào Kênh `@seedpit` (`src/cli/crawl.ts`, `npm run crawl:seedpit`):**
  - Đã cào sống **35/35 Video dài + 263 Shorts (`115` Shorts cào sâu)** thành kho blueprint có cấu trúc sạch bản quyền IP:
    - `research/harvest/seedpit_story_blueprints.json` (**35 blueprint Video dài + 60 blueprint Shorts = 827 beats cốt truyện**, 24 gags/bẫy, 17 cặp liên kết Long–Shorts)
    - `research/harvest/crawl_report.json`
    - `src/engine/data/seedpitBlueprints.ts` (module TypeScript chạy được cả trên trình duyệt, 0 import `fs`)
    - `tests/crawler-blueprints.test.ts` (14 bài test kiểm tra schema & bộ lọc sạch từ khóa cấm).
- **`M9` — Agent Nâng Cấp Mỹ Thuật Khung Cảnh 2D (`src/engine/scenery/*`, `SceneryEngine.ts`, `VectorProps.ts`, `ThumbnailGen.ts`):**
  - Tách kiến trúc khung cảnh thành các module chuyên sâu: `paletteAndDepth.ts`, `materials.ts`, `foliage.ts`, `architecture.ts`, `lighting.ts`, `themesIndustrial.ts`, `themesOutdoor.ts`, `themesSciFi.ts`, `themesInteriorVariants.ts` (14 bối cảnh + 7 nội thất cắt lớp: `brick_workshop`, `cozy_living_room`, `rainy_suburb`, `party_room`, `prison_cell`, `picnic_meadow`, `underground_cavern`).
  - Bổ sung lớp tiền cảnh (`drawSceneryForeground`), sàn phối cảnh 2.5D, phản chiếu sàn (`drawFloorReflection`), bóng đổ định hướng theo từng biome, và bộ test `tests/scenery-craft.test.ts`.
  - `npx tsc --noEmit`: **PASS (0 lỗi)**.

---

## 2. Trạng Thái Hoàn Tất Round 2 (`M8` → `M9` → `M10` → `M11` → `M12`: ĐÃ HOÀN THÀNH 100%)

Toàn bộ các hạng mục bàn giao Round 2 đã được hoàn thiện và kiểm thử 100%:

### Bước 1 — Chốt kiểm thử nhanh cho `M8` & `M9` (DONE)
- [x] Chạy `npm run crawl:seedpit` & `npm test` (xác nhận toàn bộ `tests/foundation.test.ts`, `tests/engine-and-pipeline.test.ts`, `tests/crawler-blueprints.test.ts`, `tests/scenery-craft.test.ts` PASS 100%, 0 rò rỉ IP phái sinh).
- [x] Render `output/r2_scenery_gallery_sheet.png` (14 bối cảnh + 7 nội thất cắt lớp, trung bình `0.92 ms/frame` ở `1920×1080` `<= 6.0 ms/frame`) và kiểm định trực quan bằng `view_file`.

### Bước 2 — `M10`: Nối Kho 95 Blueprint Vào `PromptDirector.ts` & Diễn Hoạt Thật `StoryBeatSpec` (DONE)
- [x] Nối trực tiếp 35 blueprint Long-Form + 60 blueprint Shorts (827 beats) từ `src/engine/data/seedpitBlueprints.ts` vào `src/engine/PromptDirector.ts` và export `compileStoryPair(req)` tạo cặp đồng bộ `{ sharedStoryId, blueprintId, longForm (16:9), shorts (9:16), beatMap }` có liên kết chéo `youtubeMeta.relatedVideoTitle`.
- [x] Thay thế hoàn toàn vòng lặp nhảy `Math.sin` tại chỗ trong `T3`–`T10` bằng diễn xuất `StoryBeatSpec` (`src/engine/templates/beatChoreography.ts`), thực thi đủ 8 kiểu giải đố `T5`, đồng bộ `cameraX` + `bleedPx` với `SceneryEngine`, gọi `drawSceneryForeground`, giới hạn `drawHazardStripe` cho bối cảnh công nghiệp (`isIndustrialScenery`), làm mờ thanh hook sau Cold Open Intro, và sửa đồng bộ audio `30fps` (`ev.timeSec`).

### Bước 3 — `M11`: Nâng Cấp Web Studio UI, API & Trình Xem Trước Offline Bằng Engine Thật (DONE)
- [x] Thêm `GET /api/blueprints` và `POST /api/director/compile-pair` trong `src/server/api.ts`.
- [x] Nâng cấp `src/ui/App.tsx` & `src/ui/beatInspector.ts`: thêm **Blueprint Library Browser** (95 kịch bản), nút **Tạo Cặp Video Dài (16:9) + Shorts (9:16)**, nút chuyển nhanh **`16:9 ↔ 9:16`**, và **Storyboard Beat Inspector/Editor** đồng bộ 2 chiều với Canvas & JSON (bảo toàn 100% 38 `TEST_IDS` gốc + 20 `data-testid` Wave-2 và mặc định `9:16`).
- [x] Đóng gói trình xem trước offline chạy bằng engine thật (`src/preview/standalone.ts` + `scripts/build_standalone_preview.mjs` → `public/standalone-preview.html` qua `npm run build:preview`).

### Bước 4 — `M12`: Render Kiểm Định 4 Mẫu Flagship, Pass 100% Vitest & 117 E2E, Cập Nhật Docs & Push GitHub (DONE)
- [x] Render kiểm chứng 4 bộ thành phẩm bằng pipeline FFmpeg thật (`output/flagship_long_movie_16x9/`, `output/flagship_long_16x9/`, `output/flagship_shorts_9x16/`, `output/r2_paired_short_9x16/`) + kiểm định `ffprobe`, `ebur128` (`-14 ± 2 LUFS`), Contact Sheets (`view_file`).
- [x] Pass 100% toàn bộ cổng kiểm thử: `npm run typecheck`, `npm test` (7/7 suites, 71/71 tests), `npm run build`, `npm run build:preview`, `npm run render -- --batch episodes/ --dry-run` (12/12), và 4 tầng E2E (`117/117` tests).
- [x] Cập nhật `PROJECT.md`, `docs/PHASE3_QA_REPORT.md`, `README.md`, `docs/USER_GUIDE.md`, `TODO_NEXT_STEPS.md` và đẩy lên GitHub `phuongtryhard06/ballverse-studio`.

---

## 3. Prompt Copy-Paste Để Phiên Mới Làm Tiếp Ngay (Không Làm Lại Từ Đầu)

```text
/teamwork Đọc file TODO_NEXT_STEPS.md và PROJECT.md trong repo phuongtryhard06/ballverse-studio.
M1-M9 đã hoàn thành và đẩy trên nhánh main (gồm Agent cào kênh M8 với 95 blueprints / 827 beats và Agent mỹ thuật khung cảnh M9 dưới src/engine/scenery/*).
Hãy chạy test xác nhận M8 & M9 trước, sau đó triển khai nối tiếp đúng M10 (nối seedpitBlueprints vào PromptDirector, thêm compileStoryPair tạo cặp Long-Form + Shorts, bỏ hoàn toàn lặp nhảy Math.sin trong T3-T10), M11 (UI Blueprint Browser, chuyển đổi Long/Shorts, Storyboard Editor, build standalone-preview.html bằng engine thật), và M12 (render kiểm định 4 mẫu + soi Contact Sheet + pass 100% Vitest & E2E + push lên GitHub).
```

---

## 4. Cách Tải & Chạy Ngay Trên Máy Cá Nhân

```bash
git clone https://github.com/phuongtryhard06/ballverse-studio.git
cd ballverse-studio
npm install

# Chạy Web Studio UI + Local Render API (mở http://localhost:5173)
npm run dev

# Cào lại dữ liệu mới nhất từ kênh @seedpit
npm run crawl:seedpit

# Render 1 tập video MP4 60fps + Audio -14 LUFS + Thumbnail + Chapters
npm run render -- --config episodes/ep09_story_movie_16x9.json

# Render hàng loạt cả thư mục episodes/
npm run render -- --batch episodes/
```
