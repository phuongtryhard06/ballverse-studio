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

## 2. Danh Sách Việc CÒN LẠI Cần Làm Tiếp (Round 2: `M10` → `M11` → `M12`)

Khi sang phiên mới / nạp lại token, chỉ cần làm nối tiếp đúng **4 đầu việc** sau (không cần làm lại M1–M9!):

### Bước 1 — Chốt kiểm thử nhanh cho `M8` & `M9`
- [ ] Chạy `npm test` (xác nhận toàn bộ `tests/foundation.test.ts`, `tests/engine-and-pipeline.test.ts`, `tests/crawler-blueprints.test.ts`, `tests/scenery-craft.test.ts` PASS 100%).
- [ ] Render lại `output/r2_scenery_gallery_sheet.png` và soi mắt bằng `view_file` đối chiếu với Contact Sheets `@seedpit` để tinh chỉnh thêm độ nét/ánh sáng nếu cần.

### Bước 2 — `M10`: Nối Kho Blueprint Đã Cào Vào `PromptDirector.ts` & Nâng Cấp Diễn Hoạt Thật Cho Long-Form + Shorts (Chấm dứt lặp nhảy tại chỗ)
- [ ] **Nối `src/engine/data/seedpitBlueprints.ts` vào `src/engine/PromptDirector.ts`:**
  - Dùng trực tiếp 35 blueprint Long-Form + 60 blueprint Shorts (827 beats) đã cào từ `@seedpit` thay vì chỉ 10 blueprint hardcode cũ.
  - Thêm hàm **`compileStoryPair(req)`** tạo ra **1 cặp đồng bộ `{ longForm (16:9), shorts (9:16), sharedStoryId, beatMap }`** từ cùng 1 Prompt/Blueprint (tự động gắn `relatedVideoTitle` chéo nhau chuẩn YouTube).
- [ ] **Thay thế hoàn toàn vòng lặp nhảy `Math.sin` tại chỗ trong `T3`–`T10`:**
  - Nâng cấp diễn xuất theo từng `StoryBeatSpec`: nhân vật di chuyển theo quỹ đạo có chủ đích (`travel`, `sneak`, `dodge_trap`, `operate_prop`, `chase`, `panic_reaction`, `climax_twist`), tương tác trực tiếp với bẫy/đạo cụ (`VectorProps`), đồng bộ góc máy (`CameraAndHUD`) với `cameraX` của bối cảnh (`SceneryEngine`) và vẽ lớp tiền cảnh `drawSceneryForeground` phía trước nhân vật để tạo chiều sâu điện ảnh!
  - Cải thiện HUD: ẩn bớt thanh tiêu đề lặp lại sau đoạn Cold Open Intro, bỏ vạch vàng-đen ở các cảnh thiên nhiên ngoài trời, tăng kích thước nhân vật dễ nhìn hơn ở khung `16:9`.

### Bước 3 — `M11`: Nâng Cấp Web Studio UI, API & Trình Xem Trước Tương Tác Chạy Bằng Engine Thật
- [ ] **API mới trong `src/server/api.ts`:**
  - `GET /api/blueprints` (`?format=16:9|9:16&archetype=...`) — trả về danh sách 95 blueprint đã cào từ `@seedpit`.
  - `POST /api/director/compile-pair` — nhận 1 Prompt, trả về đồng thời cả kịch bản **Video dài (`16:9`)** lẫn **Shorts (`9:16`)**.
- [ ] **Web Studio UI (`src/ui/App.tsx`):**
  - Thêm mục **Blueprint Browser** (duyệt & chọn kịch bản cào từ `@seedpit` theo bộ lọc Tất cả / Long-Form / Shorts).
  - Thêm nút **Tạo Cặp Video Dài + Shorts** và thanh chuyển nhanh `16:9 ↔ 9:16` xem ngay cả 2 bản trên Canvas thật.
  - Thêm **Storyboard Beat Inspector/Editor** (xem và sửa từng beat/cảnh/bối cảnh trực tiếp, đồng bộ 2 chiều với JSON & Canvas — giữ nguyên 100% các `data-testid` cũ).
- [ ] **Trình Xem Trước Offline Chạy Bằng Engine Thật (`npm run build:preview`):**
  - Tạo `src/preview/standalone.ts` + `scripts/build_standalone_preview.mjs` để đóng gói **chính engine thật `src/engine/`** thành file `public/standalone-preview.html` tự chứa (thay thế hoàn toàn bản preview HTML cũ dùng `Math.sin` nhảy tại chỗ!).

### Bước 4 — `M12`: Render Kiểm Định Flagship Mới, Chạy 117+ E2E & Đẩy Bản Hoàn Chỉnh Lên GitHub
- [ ] Render kiểm chứng 4 bộ thành phẩm bằng pipeline thật (`npm run render`):
  1. `output/flagship_long_movie_16x9/` (Phim dài 3+ phút từ Prompt với bối cảnh M9 + diễn hoạt M10)
  2. `output/flagship_long_16x9/` (Vault Heist 16:9)
  3. `output/flagship_shorts_9x16/` (Shorts Physics 9:16)
  4. `output/r2_paired_short_9x16/` (Shorts ghép cặp từ `compileStoryPair`)
- [ ] Kiểm tra `ffprobe` + `ebur128` (`-14 ± 2 LUFS`) + xuất Contact Sheets đối chiếu mắt bằng `view_file` với `@seedpit`.
- [ ] Chạy xanh 100%: `npm run typecheck`, `npm test`, `npm run build`, `npm run build:preview`, `node e2e/run-e2e.mjs --self-check --strict-tiers`, toàn bộ `e2e/` (`Tiers 1–4`, `117+` tests).
- [ ] Cập nhật `PROJECT.md`, `docs/PHASE3_QA_REPORT.md`, `README.md`, `docs/USER_GUIDE.md` và `git push origin main`.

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
