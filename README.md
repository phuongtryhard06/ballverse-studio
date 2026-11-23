# BallVerse Studio v2.0 — Công Cụ Sản Xuất Video YouTube Hoạt Hình 2D 30/60fps Tự Động

**BallVerse Studio v2.0** là bộ phần mềm dựng và xuất video hoạt hình 2D không lời thoại (gồm **Web Studio UI giao diện tối kiểu NLE**, **Zero-API-Key Long-Form Prompt Director**, **Local HTTP/SSE API** và **CLI Batch Factory**) được xây dựng dựa trên kiến trúc **Code-Driven 2D Procedural Animation & Physics Engine** và bộ dữ liệu nghiên cứu **135 video thực tế (`35 Long-Form + 100 Shorts`, 431 chapters)** từ kênh triệu view `@seedpit` (SEEDPIT Official) — sử dụng **bộ nhân vật gốc độc quyền tùy biến được** (**Pip, Vex, Brik, Nova**) để an toàn bản quyền 100% và bật kiếm tiền YouTube bền vững.

---

## Tính Năng Nổi Bật (Wave-2 & Round-2 Complete: M1–M12)

- **Shared HTML5 Canvas 2D Engine (WYSIWYG 100%):** Giao diện Preview 30/60fps trên trình duyệt, `public/standalone-preview.html` và Headless Renderer (`@napi-rs/canvas` Skia → FFmpeg) chạy **chung đúng 1 bộ code**, đảm bảo xem trước thế nào xuất ra MP4 y hệt thế đó.
- **🕷️ Dedicated Channel Crawler & 95 Story Blueprints (`npm run crawl:seedpit`):**
  - Đã cào sống **35/35 Video dài + 263 Shorts (`100+` Shorts cào sâu)** và chuẩn hóa sạch bản quyền IP thành **35 blueprint Video dài + 60 blueprint Shorts = 95 kịch bản (`827` beats cốt truyện, `24` gags/bẫy, `17` cặp liên kết Long–Shorts)** trong `src/engine/data/seedpitBlueprints.ts` và `research/harvest/seedpit_story_blueprints.json`.
- **🎨 Studio-Grade 2D Scenery Craft (`src/engine/scenery/*`):**
  - 14 bối cảnh vector đa tầng + **7 nội thất cắt lớp (`brick_workshop`, `cozy_living_room`, `rainy_suburb`, `party_room`, `prison_cell`, `picnic_meadow`, `underground_cavern`)** với sàn phối cảnh 2.5D, phản chiếu sàn `drawFloorReflection`, lớp tiền cảnh `drawSceneryForeground`, và hiệu năng trung bình `~0.92 ms/frame` ở `1920×1080` (`<= 6.0 ms/frame`).
- **🎬 Long-Form Prompt Director & Synchronized Long+Shorts Pair Compiler (`compileStoryPair`):**
  - Chỉ cần gõ 1 câu ý tưởng tự do bằng tiếng Việt hoặc tiếng Anh, hệ thống biên dịch tức thì ra kịch bản đơn (`POST /api/director/compile`) hoặc **1 cặp đồng bộ Video dài `16:9` + Shorts `9:16` (`POST /api/director/compile-pair`)** tự động gắn chéo `youtubeMeta.relatedVideoTitle`.
  - Hỗ trợ **Blueprint Library Browser** (95 kịch bản lọc theo All / Long-Form / Shorts / 11 Archetypes), nút chuyển nhanh `16:9 ↔ 9:16`, và **2-Way Storyboard Beat Inspector/Editor** sửa trực tiếp từng cảnh/bối cảnh/đạo cụ đồng bộ 2 chiều với Canvas & JSON.
  - Diễn xuất đa cảnh thực thụ theo **`StoryBeatSpec`** trên toàn bộ `T2`–`T10` (loại bỏ hoàn toàn lỗi nhảy lặp `Math.sin` tại chỗ; hỗ trợ đủ 8 kiểu giải đố `T5`, đồng bộ `cameraX` + `bleedPx`, ẩn vạch hazard ở cảnh thiên nhiên ngoài trời, và làm mờ thanh hook sau đoạn Cold Open Intro).
- **10 Khuôn Mẫu (Templates `T1`–`T10`) Hỗ Trợ Cả `9:16` Shorts & `16:9` Video Dài:**
  1. `T1_ShortsPhysicsNote` — Lồng xoay phát nốt nhạc theo va chạm (*Every Hit Plays a Note*), tăng kích thước `+11.5%` mỗi lần hụt hoặc nhân đôi/nhân ba, vỡ lồng Hit-Stop.
  2. `T2_ShortsMultiplier` — Quy luật cấp số nhân (`Every Hit = x2`) qua chuỗi 7 vũ khí leo thang đến `1,000,000+`.
  3. `T3_ShortsDrama3Part` — Mini-Series Drama 3 phần (`PART 1 / PART 2 / PART 3 FINAL`) với bối cảnh vector đa tầng, thời tiết mưa/tuyết/confetti, Robot Brik quét LCD ngực và bong bóng cảm xúc không lời thoại.
  4. `T4_Long10LivesGauntlet` — Video dài sinh tồn `10 LIVES` (trái tim vỡ từng quả), thước đo độ sâu/áp suất dọc mép phải, kính lúp đôi phóng mặt (`Dual Circular Face-Magnifiers`), thanh máu đối kháng `100 vs 100 HP` + checklist `X` đỏ.
  5. `T5_Long12StagesHeist` — Video dài đột nhập `12 Security Levels / Rooms` có thanh ổ khóa tiến trình, thang máy đồng chuyển tầng, **Split-Screen CCTV vs Phản diện hoảng loạn trên tia nền đỏ**, và phòng Trái Tim ảnh Polaroid.
  6. `T6_LongSizeComparison` — Ăn cả vũ trụ (`Micro → Absolute Infinity`) dùng **Logarithmic Scale Camera**, khăn picnic kẻ ô zoom-out, góc **`VEX CAM` PiP tròn**, và cú twist 1 vụn bánh cuối cùng.
  7. `T7_Long100DoorsEscape` — **Vượt Tháp 100 Cửa Bẫy Đa Sinh Quyển** với thanh tiến độ **100 hạt 10 màu (`100-Bead Biome Rail`)**, huy hiệu `NEW RECORD`, máy photocopy `COPY x2` của Brik và khủng long máy Mecha T-Rex.
  8. `T8_LongEvolutionTournament` — **Đấu Trường Tiến Hóa 12 Cấp Độ & Battle Royale** (bố cục 3 cột Merge Arcade hoặc vòng loại Cầu Kính, Mưa Thiên Thạch, Sàn Dung Nham, Chung Kết 1v1).
  9. `T9_LongStoryAdventureMovie` — **Phim Hoạt Hình Phiêu Lưu Đa Hồi (Multi-Act Adventure Movie)** đi qua 14 bối cảnh giàu chi tiết với chuyển cảnh điện ảnh (`elevator_doors`, `iris_circle`, `diagonal_shutter`, `whip_pan`, `portal_warp`), tàu ngầm mắt Vex hóa mũi khoan và cây đậu thần lên Mặt Trăng.
  10. `T10_LongVsBossRush` — **Đại Chiến Siêu Boss Roguelite (`Càng Thua Càng Mạnh`)** với thanh tiến độ 40 Boss + vạch `BEST`, thẻ `BURIED BY...`, màn hình nâng cấp Giáp Đồng → Giáp Thần Nova và thử thách 63 vũ khí tới vụ nổ Big Bang.
- **14 Bối Cảnh Vector Đa Tầng (`SceneryEngine.ts`):**
  - `night_yard` (Sân vườn đêm trăng sáng), `concrete_vault` (Hầm bê tông bảo mật), `laser_lab` (Phòng thí nghiệm Laser), `gravity_chamber` (Phòng phản trọng lực tím), `furnace_boiler` (Lò lửa & ống áp suất), `treasure_vault` (Kho báu núi vàng & đá quý), `sunny_village` (Làng quê nắng đẹp mây trôi), `desert_pyramids` (Sa mạc Kim Tự Tháp hoàng hôn), `ocean_harbor` (Bến cảng đại dương phản chiếu), `ancient_temple` (Đền đá cổ bậc thang), `antarctica_ice` (Băng cực Nam Cực tuyết rơi), `volcano_lava` (Núi lửa dung nham rực cháy), `neon_cyber_city` (Thành phố đêm Cyberpunk), `deep_space_glass` (Vũ trụ tinh vân & sàn kính) — kèm các biến thể chuyên sâu (mặt cắt địa tầng hóa thạch/kim cương, khăn picnic kẻ ô, xưởng gạch blueprint, buồng trái tim Polaroid, thang máy đồng, xe Boss chữ `V`).
- **Character Customizer Độc Quyền:** Tùy chỉnh tên, màu sắc radial gradient, viền phát sáng neon, phụ kiện (`sprout`, `mini_horns`, `antenna`, `crown`, `halo`, `cap`, `bow`), 10 biểu cảm tự động + `atan2` eye-tracking + *squash-and-stretch*.
- **Âm Thanh Chuẩn YouTube `-14 LUFS`:** Tự tổng hợp 48kHz stereo WAV đồng bộ từng frame (6 thang âm × 3 nhạc cụ, 12 cartoon SFX, 4 giọng cảm thán, BGM 4 sắc thái tự ducking) + hỗ trợ thả thêm file `.wav/.mp3` vào `assets/sfx/` và `assets/bgm/`.
- **Auto Thumbnail `1280×720` PNG + Metadata + Chapters:** Mỗi lần render xuất trọn gói `video.mp4` (`30fps` hoặc `60fps`), `thumbnail.png`, `metadata.json` và `chapters.txt` vào `output/<tên_tập>/`.

---

## Cài Đặt & Chạy Nhanh

### Yêu cầu hệ thống
- **Node.js `>= 22.12`**
- **FFmpeg & FFprobe** (đã cài sẵn trên PATH)

### 1. Cài đặt thư viện
```bash
cd /home/antigravity/ballverse-studio
npm install
```

### 2. Mở Giao Diện Web Studio UI (`localhost:5173`)
```bash
npm run dev
```
Lệnh này tự động khởi chạy đồng thời:
- **Web Studio UI:** `http://localhost:5173`
- **Local Render, Prompt Director & Asset API:** `http://127.0.0.1:3001` (proxy tự động qua `/api/*`, bao gồm `POST /api/director/compile`)

### 3. Xuất Video Bằng CLI (1 Tập hoặc Hàng Loạt 10 Tập Mẫu)

```bash
# Xem hướng dẫn đầy đủ các cờ CLI
npm run render -- --help

# Kiểm tra hợp lệ toàn bộ 10 tập mẫu T1–T10 trong thư mục episodes/ (Dry-run)
npm run render -- --batch episodes/ --dry-run

# Render 1 tập YouTube Shorts 9:16 (1080x1920 @ 60fps + Audio + Thumbnail)
npm run render -- --config episodes/flagship_shorts_9x16.json

# Render 1 tập Video dài 16:9 (1920x1080 @ 60fps hoặc --fps 30 + Audio + Thumbnail + Chapters)
npm run render -- --config episodes/ep09_story_movie_16x9.json --fps 30

# Render nhanh chỉ lấy Thumbnail + Metadata
npm run render -- --config episodes/flagship_long_16x9.json --thumbnail-only

# Render HÀNG LOẠT toàn bộ file .json trong thư mục episodes/
npm run render -- --batch episodes/ --out output/
```

### 4. Chạy Kiểm Thử, Cào Blueprint & Build Preview Offline
```bash
npm run typecheck      # Kiểm tra TypeScript strict (0 errors)
npm test               # Chạy toàn bộ 7 bộ unit & integration test (71/71 Vitest tests)
npm run build          # Build bản production Web Studio UI
npm run build:preview  # Đóng gói engine thật thành file tự chứa public/standalone-preview.html
npm run crawl:seedpit  # Cào & chuẩn hóa sạch IP kho 95 blueprints (hoặc -- --mode parse-only)
```

---

## Cấu Trúc Thư Mục & Tài Liệu Liên Quan

- [`docs/COMPETITOR_TECH_AUDIT.md`](docs/COMPETITOR_TECH_AUDIT.md) — Báo cáo Phase 0 khảo sát & đo đạc thông số kỹ thuật kênh mẫu `@seedpit`.
- [`docs/COMPETITOR_STORY_DNA.md`](docs/COMPETITOR_STORY_DNA.md) — Báo cáo phân tích sâu **135 video `@seedpit`** (`35 Long-Form + 100 Shorts`, 431 chapters, 15 Contact Sheets mới tại `research/frames/harvest_*_sheet.png`, dataset JSON tại `research/harvest/seedpit_catalog.json`).
- [`docs/PHASE3_QA_REPORT.md`](docs/PHASE3_QA_REPORT.md) — Báo cáo kiểm định kỹ thuật (`ffprobe`, `ebur128`) & kiểm định thị giác Contact Sheet cho toàn bộ các mẫu video xuất thực tế.
- [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md) — Hướng dẫn chi tiết quy trình sản xuất hằng ngày với Long-Form Prompt Director, 10 Templates, 14 Sceneries và đăng YouTube.
- `episodes/` — **10 file cấu hình JSON mẫu** chạy ngay cho đầy đủ 10 Template (`T1`–`T10`), bao gồm cả 4 tập video dài mới (`ep07_100doors_tower_16x9.json`, `ep08_tournament_royale_16x9.json`, `ep09_story_movie_16x9.json`, `ep10_boss_rush_16x9.json`).
- `assets/sfx/` & `assets/bgm/` — Nơi thả file âm thanh `.wav/.mp3` cá nhân hóa của kênh bạn.
- `output/` — Nơi chứa video `.mp4`, `thumbnail.png`, `metadata.json`, `chapters.txt` sau khi render.
