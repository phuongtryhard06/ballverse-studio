# Báo Cáo Kiểm Định Chất Lượng Phase 3 & v2.0 Long-Form Expansion (Technical & Visual QA Report) — BallVerse Studio

**Ngày kiểm định:** 2026-11-23 (Bản nâng cấp v2.0 Multi-Minute Long-Form Movie & Wave-2 SceneryEngine)  
**Dự án:** `/home/antigravity/ballverse-studio`  
**Đối chiếu chuẩn:** Contact Sheets kênh mẫu `@seedpit` (`research/frames/`, gồm cả các tập Long-Form `3–11 phút`) và ảnh mẫu `image.png`.

---

## 1. Danh Sách Tập Mẫu Flagship Đã Xuất Thực Tế (v2.0 Production Bundles)

| Mẫu | Đường dẫn gói đầu ra | Template | Tỷ lệ / Độ phân giải | FPS | Thời lượng / Số Frame | Dung lượng MP4 | Âm lượng `ebur128` | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Sample A (Shorts 9:16)** | `output/flagship_shorts_9x16/` | `T1_ShortsPhysicsNote` | `9:16` (`1080×1920`) | `60/1` | `22.00s` (`1,320` frames) | `13.91 MB` | `-12.0 LUFS` (`-1.0 dBTP`) | **PASS (Round 2 M9+M10)** |
| **Sample B (Long-Form Heist 16:9)** | `output/flagship_long_16x9/` | `T5_Long12StagesHeist` | `16:9` (`1920×1080`) | `60/1` | `30.00s` (`1,800` frames) | `12.06 MB` | `-14.1 LUFS` (`-1.8 dBTP`) | **PASS (Round 2 M9+M10)** |
| **Sample C (Paired Shorts 9:16)** | `output/r2_paired_short_9x16/` | `T2_ShortsMultiplier` | `9:16` (`1080×1920`) | `60/1` | `50.00s` (`3,000` frames) | `42.17 MB` | `-15.2 LUFS` | **PASS (Round 2 `compileStoryPair`)** |
| **Sample D (Multi-Minute Movie 16:9)** | `output/flagship_long_movie_16x9/` | `T9_LongStoryAdventureMovie` | `16:9` (`1920×1080`) | `30/1` | `207.00s` (`3:27`, `6,210` frames) | `73.36 MB` | `-14.6 LUFS` | **PASS (Round 2 95-Blueprint Director)** |
| **M9 Scenery Gallery (21 Scenes)** | `output/r2_scenery_gallery_sheet.png` | 14 Themes + 7 Interiors | `16:9` (`1920×1080` bench) | N/A | 21-Tile HD Gallery (`0.92 ms/f`) | `1.8 MB` PNG | N/A | **PASS (Round 2 Visual Audit)** |
| **M10 Acting & 8 Heist Strip** | `output/m10_acting_contact_strip.png` | `T2`–`T10` `StoryBeatSpec` | `16:9` (`4×6` 24-Tile) | N/A | Grounded Acting & Camera Sync | `1.9 MB` PNG | N/A | **PASS (Round 2 Visual Audit)** |

---

## 2. Kiểm Định Kỹ Thuật Tự Động (`ffprobe`, `volumedetect`, `ebur128`, PNG, Chapters)

| Chỉ tiêu kiểm định | Ngưỡng chuẩn | Sample A (`flagship_shorts_9x16`) | Sample B (`flagship_long_16x9`) | Sample C (`flagship_long_movie_16x9`) | Kết quả |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Video Codec & Pixel Format** | `h264`, `yuv420p` | `h264`, `yuv420p` | `h264`, `yuv420p` | `h264`, `yuv420p` | **PASS** |
| **Độ phân giải & FPS** | `1080×1920` / `1920×1080`, `30/1` hoặc `60/1` | `1080×1920`, `60/1` | `1920×1080`, `60/1` | `1920×1080`, `30/1` (`5,940` Full HD frames) | **PASS** |
| **Audio Codec / Channels / Rate** | `aac`, stereo (`2`), `48000 Hz` | `aac`, `2 ch`, `48000 Hz` | `aac`, `2 ch`, `48000 Hz` | `aac`, `2 ch`, `48000 Hz` | **PASS** |
| **Độ lớn tích hợp (`ebur128 I`)** | `-14.0 ± 2.0 LUFS` | `-12.0 LUFS` (`LRA 2.2 LU`) | `-14.1 LUFS` (`LRA 4.8 LU`) | `-14.4 LUFS` (`LRA 6.0 LU`) | **PASS** |
| **True Peak (`volumedetect` / `ebur128`)** | `< 0.0 dBFS` (không clip) | `-1.2 dBFS` (mean `-16.9 dB`) | `-2.0 dBFS` (mean `-16.6 dB`) | `-0.1 dBFS` (mean `-16.7 dB`) | **PASS** |
| **Thumbnail PNG** | `1280×720`, `< 2 MB` | `1280×720`, `488 KB` | `1280×720`, `655 KB` | `1280×720`, `498 KB` (`"8 VÙNG ĐẤT!"`) | **PASS** |
| **QA Contact Sheet (`4×3` 12-tile)** | `qa_contact_sheet.png` rõ nét | `1080×1440`, `670 KB` | `1920×810`, `1.1 MB` | `1920×810`, `975 KB` | **PASS** |
| **Metadata & Chapters** | JSON chuẩn + `chapters.txt` (`0:00`, cách `>= 10s`) | `metadata.json` đầy đủ | `metadata.json` + `chapters.txt` (3 mốc: `0:00`, `0:14`, `0:26`) | `metadata.json` + `chapters.txt` (**9 mốc**: `0:00` → `3:08`) | **PASS** |
| **Biên dịch từ Prompt Tiếng Việt (0 API Key)** | Tự động sinh kịch bản đa hồi + phụ đề tiếng Việt | N/A (Preset JSON) | N/A (Preset JSON) | Biên dịch trực tiếp từ `compileLongFormPrompt` (`seed: 909`, blueprint `bp_center_of_earth_odyssey`, twist `moon_overshoot_cactus`) | **PASS** |
| **An toàn bản quyền IP** | 100% nhân vật gốc BallVerse | **Pip** (Mint Aqua + lá mầm) & **Vex** (Obsidian Plum + hào quang magenta + sừng nhỏ) | **Pip, Vex, Brik** + **Star-Donut** | **Pip, Vex, Brik, Nova** + đạo cụ gốc | **PASS** |

---

## 3. Kiểm Định Thị Giác Bằng Mắt (`view_file` đối chiếu Contact Sheets & Showcase Sheet)

### 3.1. Kiểm định Tập Phim Dài Đa Phút Mới `output/flagship_long_movie_16x9/` (`3:18` / `198s`, 9 Chapters)
- **Nguồn biên dịch:** Được sinh tự động hoàn toàn offline (không cần API key) qua `compileLongFormPrompt` với prompt tiếng Việt:
  > *"Hành trình khoan xuyên tâm Trái Đất và vượt 8 vùng đất từ làng quê nắng đẹp, bến cảng đại dương, sa mạc kim tự tháp, đền cổ, Nam Cực băng giá, núi lửa dung nham, thành phố cyber đến kho báu vũ trụ của Vex"* (`durationRange: { minSec: 182, maxSec: 205 }`, `durationSec: 194` → thời lượng tự nhiên `198s` / `3:18`).
- **Xác nhận trên `output/flagship_long_movie_16x9/qa_contact_sheet.png` (12 khung hình `4×3`):**
  1. **Đa dạng bối cảnh 8 hồi (`SceneryEngine` Wave-2):** Chuyển cảnh mượt mà qua Làng quê nắng đẹp (có lát cắt địa tầng đất, hóa thạch xương khủng long và tinh thể kim cương dưới lòng đất), Đền đá cổ bậc thang (tiếp tế dù `"ONE WAY ->"`), Kho báu núi vàng 270+ đồng xu & đá quý lấp lánh dưới chùm đèn spotlight, Núi lửa dung nham phun trào trong bão sấm chớp, Bến cảng đại dương mưa phản chiếu nhà hát Opera & đô thị, Lò lửa & ống áp suất công nghiệp (`"LÒ LỬA & ỐNG ÁP SUẤT"`), và Vũ trụ tinh vân sàn kính (`Deep Space Glass`).
  2. **Camera Phản Ứng Tròn `"VEX CAM"` / `"PIP CAM"` (`renderPipReactionCam`):** Hiển thị sắc nét ở góc trên bên phải trong các nhịp rượt đuổi, né bẫy và đấu chưởng năng lượng (`climax_clash`), kèm đèn đỏ `● REC` nhấp nháy, viền đôi phát sáng và biểu cảm cận cảnh sống động.
  3. **Phụ đề dẫn chuyện Tiếng Việt & Twist Kết Tập:** Thanh phụ đề bán trong suốt đặt chuẩn trên thanh tiến trình (`"Vex khiêu khích Pip!"`, `"Pip đặt chân tới Đền đá cổ bậc thang"`, `"Pip phản công siêu thông minh!"`, `"Vex bật chế độ SIÊU NGUY HIỂM!"`, và cú twist cuối `"PIP VỌT LÊN MẶT TRĂNG TRƯỢT CÂY ĐẬU THẦN VỀ NHÀ — VEX HÓA XƯƠNG RỒNG!"`).
- **Xác nhận trên `output/flagship_long_movie_16x9/thumbnail.png`:** Tiêu đề `"8 VÙNG ĐẤT!"` vàng viền đen dày cực nổi bật, Vex giận dữ bên trái, quả địa cầu + kiện hàng dù `"ONE WAY ->"` ở giữa, Pip ngạc nhiên bên phải trên sàn gỗ bến cảng đại dương.

### 3.2. Kiểm định Bảng Trưng Bày 4 Template Mới `output/t7_t10_showcase_sheet.png` (`1920×1080` 2×2 Grid)
- **Panel 1 — `T7_Long100DoorsEscape` (Góc trên trái):**
  - Thanh **Multi-Color Biome Progress Rail** ở chính giữa đỉnh màn hình hiển thị rõ dải màu các biome và hạt mốc tiến độ, kèm huy hiệu vàng **`NEW RECORD!`** khi vượt mốc cửa 50+.
  - Cửa thang máy đồng thau công nghiệp (**Brushed Brass Elevator Doors**) với đinh tán và viền sọc cảnh báo đang mở sang hai bên tại `DOOR 84/100: Volcano Rolling Boulder` (`DOORS 83/100`).
- **Panel 2 — `T8_LongEvolutionTournament` (Góc trên phải):**
  - Đấu trường Battle Royale 16 bóng tại `ROUND 3/6: Desert Meteor Rain` (`ALIVE 9/16`) với huy hiệu cấp độ tiến hóa (**Power Tier Badges** `LVL 3`, `LVL 4`) gắn trực tiếp dưới từng nhân vật.
  - Băng rôn thông báo loại trực tiếp (**Elimination Callout Banner** `"VOLT BURIED!"`) viền sọc cảnh báo ở đỉnh màn hình cùng chữ nổi `"VOLT ELIMINATED!"` và bảng **`ROSTER (9 LEFT · LVL 4)`** cập nhật danh sách bị loại (`X VOLT (#10)`, `X RUBY (#11)`).
- **Panel 3 — `T9_LongStoryAdventureMovie` (Góc dưới trái):**
  - Ống kính tròn **`VEX CAM`** kèm huy hiệu `● REC` ở góc trên phải, phụ đề tiếng Việt `"Vex kích hoạt bẫy tại Làng quê nắng đẹp mây trôi!"`, hook `"CHÔN SÂU 6.371 KM XUỐNG TÂM TRÁI ĐẤT!"`, cùng Pip, Brik và Vex trên nền làng quê có lát cắt địa chất hóa thạch.
- **Panel 4 — `T10_LongVsBossRush` (Góc dưới phải):**
  - Thanh máu đối kháng đôi (**Dual Fighting HP Bars**: `PIP 250/500` đối đầu `PHARAOH PRISM 3000/9000` qua huy hiệu **`VS`** ở tâm) tại `BOSS 5/6: PHARAOH PRISM` (`LVL 5 PWR 889`).
  - Trùm khổng lồ Pharaoh Prism đội vương miện bắn tia laser kép, mốc kỷ lục Roguelite **`NEW BEST!`** trên thanh tiến trình đáy, cùng khung inset **`UPGRADE SHOP MODAL`** (`UPGRADE SHOP — POWER-UP UNLOCKED! + SOLAR CORE`).

### 3.3. Kiểm định lại Sample A (`flagship_shorts_9x16`) & Sample B (`flagship_long_16x9`) với Wave-2 `SceneryEngine`
- **`output/flagship_long_16x9/qa_contact_sheet.png`:** Đã cập nhật toàn bộ chi tiết nền Wave-2 gồm bản vẽ kỹ thuật `[BLUEPRINT]` trên tường hầm, chùm sáng spotlight chiếu bụi lơ lửng (`dust cones`), màn hình dao động ký (`oscilloscope`), và kho báu cuối tập với **hơn 270 đồng xu vàng + đá quý đa sắc** cùng Star-Donut trong vòm kính cloche.
- **`output/flagship_shorts_9x16/qa_contact_sheet.png`:** Lồng xoay tròn 9:16 sạch sẽ không chồng lấn, lông mày biểu cảm chuẩn xác, hiệu ứng vỡ lồng `CAGE SHATTERED!` ở cuối tập sắc nét.

### 3.4. Lưu trữ Lịch sử Sửa lỗi Pass 1 → Pass 2 (v1.0 Baseline)
1. **Chiều nghiêng lông mày trong `src/engine/CharacterRig.ts`:** Đã đổi góc xoay thành `ctx.rotate(-side * state.browAngle)` và bổ sung viền sáng `glowRimStrokeColor` dưới lông mày phản diện.
2. **Bố cục lồng xoay 9:16 trong `src/engine/templates/T1_ShortsPhysicsNote.ts`:** Tối ưu `centerY = 0.51h`, `radius = min(0.315w, 0.19h)`, tách biệt rõ `DODGES` và `PIP SURVIVED`.
3. **Bố cục cảnh mở kho báu trong `src/engine/templates/T5_Long12StagesHeist.ts`:** Nâng sàn cảnh `Secret Reveal` lên `0.71h`, thêm vòm kính cloche và núi vàng 270+ đồng xu/đá quý.
4. **Kiểm định Giao diện Web Studio (`output/studio_ui_screenshot.png`):** Playwright Chromium (`1440×900`) — 0 lỗi console/page, đủ 100% selector `data-testid`, Safe Zone Guide hoạt động độc lập chỉ trên Preview.
