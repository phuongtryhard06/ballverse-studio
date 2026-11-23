# Hướng Dẫn Sử Dụng Chi Tiết — BallVerse Studio v2.0

Tài liệu này hướng dẫn từng bước quy trình vận hành **BallVerse Studio v2.0** để sản xuất đều đặn **YouTube Shorts `9:16` hằng ngày** và **Video Dài `16:9` (1–15 phút) hằng tuần** với chất lượng đồng nhất `30fps` hoặc `60fps`, tận dụng trọn bộ **Zero-API-Key Long-Form Prompt Director**, **10 Khuôn Mẫu (`T1`–`T10`)**, **14 Bối Cảnh (`SceneryEngine`)** và kho dữ liệu DNA kịch bản thu thập từ **135 video thực tế của `@seedpit`** ([`docs/COMPETITOR_STORY_DNA.md`](COMPETITOR_STORY_DNA.md)).

---

## 1. Quy Trình Làm Việc Trên Web Studio UI (`npm run dev`)

Sau khi chạy `npm run dev` và mở trình duyệt tại `http://localhost:5173`, giao diện gồm **4 vùng trực quan**:

### Cột Phải (Trên Cùng) — 🎬 Long-Form Prompt Director (Zero API Key, Video Dài 1–15 Phút)
Đây là công cụ mạnh nhất của bản v2.0, cho phép bạn dựng ngay một tập phim hoạt hình dài nhiều phút chỉ từ 1 câu mô tả tiếng Việt hoặc tiếng Anh mà **không cần tốn bất kỳ API Key nào**:
1. **3 Nút Gợi Ý Nhanh (1-Click Starter Ideas):**
   - `🌍 2–4 phút: Khoan Xuyên Lõi Trái Đất & 8 Vùng Đất Bí Ẩn` (`150–238s`)
   - `🚪 4–6 phút: Tháp 100 Cánh Cửa Bẫy Đa Sinh Quyển Của Vex` (`252–356s`)
   - `⚔️ 6–9 phút: Đại Chiến 40 Quái Vật & 6 Siêu Boss Roguelite` (`407–534s`)
2. **Ô Nhập Ý Tưởng Tự Do (`Story Prompt` — Tiếng Việt hoặc English):**
   - Nhập bất kỳ cốt truyện nào, ví dụ: *"Đột nhập 12 căn phòng bí mật trong đầu Vex bằng thang máy đồng và phát hiện phòng trái tim ảnh Polaroid"* hoặc *"Lặn sâu từ rạn san hô 40m xuống vực Mariana 10.935m tới lõi Trái Đất 6.371 km"*.
   - Bộ biên dịch tự động nhận diện từ khóa tiếng Việt (có dấu hoặc không dấu) và tiếng Anh để khớp với **10 Harvested Story Arc Blueprints** và **14 bối cảnh**.
3. **Khoảng Thời Lượng Tự Nhiên (Flexible Duration Range & Zero-Round-Minute Law):**
   - Qua phân tích **135 video `@seedpit`** (`35 Long-Form + 100 Shorts`), **0/35 video dài kết thúc ở phút chẵn `:00`** — vì thời lượng tập phim phải được quyết định tự nhiên bởi tổng độ dài các chương (`Intro + Stages + Finale Twist`).
   - Bạn có thể chọn nhanh 6 khoảng thời lượng tự nhiên:
     - **`Shorts 26–56s`** (mặc định tối ưu `39–53s` cho Shorts triệu view)
     - **`1–2 phút`** (`65–118s`)
     - **`2–4 phút`** (`150–238s`)
     - **`4–6 phút`** (`252–356s`)
     - **`6–9p (RPM)`** (`407–534s` — vùng vàng `8:02–8:54` bật quảng cáo giữa giờ Mid-roll Ads của YouTube!)
     - **`9–12 phút`** (`548–744s` — dành cho đại tiệc 100 Cửa Bẫy hoặc 12 Phòng Tâm Trí)
   - Hoặc kéo **Thanh trượt / Ô nhập giây chính xác (`15–900s`)** nếu muốn chỉ định số giây cụ thể.
4. **Chọn Tốc Độ Khung Hình (`30fps` hoặc `60fps`), Template (`Auto` hoặc `T1–T10`) & Bối Cảnh (`Auto` hoặc 14 Sceneries):**
   - Để `Auto` để hệ thống tự chọn khuôn mẫu và chuỗi bối cảnh đa dạng theo cốt truyện, hoặc khóa cứng vào 1 Template/Bối cảnh cụ thể.
   - Chọn `30fps` khi muốn xuất video dài 8–15 phút nhanh gấp đôi, hoặc `60fps` cho chuyển động vật lý siêu mượt.
5. **Bấm `⚡ Tạo Kịch Bản Video Dài Ngay` hoặc `🔗 Tạo Cặp Video Dài (16:9) + Shorts (9:16)`:**
   - Hệ thống gọi `POST /api/director/compile` hoặc `POST /api/director/compile-pair` (có fallback offline tức thì trên trình duyệt), nạp ngay kịch bản vào màn hình Preview và hiển thị **Chapter Timeline Outline**.
   - Khi tạo cặp Long + Shorts, hệ thống sinh đồng thời bản `16:9` và bản `9:16` cùng chung `sharedStoryId`, tự gắn `youtubeMeta.relatedVideoTitle` chéo nhau, và cho phép bấm nút chuyển nhanh **`16:9 ↔ 9:16`** trên thanh Topbar hoặc trong thẻ Pair Banner để xem ngay cả 2 bản.
   - **Click vào bất kỳ chương nào** trong danh sách `Chapter Timeline Outline` để tua khung hình Canvas tới đúng phân cảnh đó ngay lập tức!
6. **📚 Blueprint Library Browser (95 Kịch Bản Cào Sạch Bản Quyền IP):**
   - Duyệt toàn bộ **35 blueprint Video dài + 60 blueprint Shorts (827 beats)** theo bộ lọc `Tất cả (95)`, `Long-Form 16:9 (35)`, `Shorts 9:16 (60)`, 11 nhóm `StoryArchetype`, hoặc ô tìm kiếm từ khóa. Click vào bất kỳ blueprint nào để nạp và biên dịch ngay lên Canvas.
7. **🎞️ Storyboard Beat Inspector / Editor (Đồng Bộ 2 Chiều Canvas ↔ JSON):**
   - Liệt kê từng Act / Stage / Door / Round / Boss / Scene của tập phim hiện tại; click vào từng beat để tua Canvas đến đúng thời điểm `startSec` và chỉnh sửa trực tiếp **Beat Title**, **Subtitle / Narration**, **Scenery Theme (14 bối cảnh)**, **Cutaway Variant (7 nội thất cắt lớp)**, **Primary Prop / Weapon**, và **Duration (sec)** đồng bộ 2 chiều tức thì với `Episode JSON` và Canvas.
8. **Trình Xem Trước Offline Đóng Gói Engine Thật (`npm run build:preview`):**
   - Chạy `npm run build:preview` để đóng gói trực tiếp `src/engine/` và phông chữ OFL vào file tự chứa `public/standalone-preview.html` (chạy hoàn toàn bằng `SimulationEngine` thật, 0 vòng lặp `Math.sin` giả).

### Cột Trái — Thiết Lập Kênh, 10 Templates & Nhân Vật Độc Quyền
1. **Aspect Format:** Chọn `9:16` (`1080×1920` cho YouTube Shorts) hoặc `16:9` (`1920×1080` cho Video dài).
2. **Viral Template (`T1`–`T10`):**
   - `T1_ShortsPhysicsNote` — Lồng xoay phát nhạc theo va chạm, tăng kích thước `+11.5%` hoặc nhân bản `x2/x3`.
   - `T2_ShortsMultiplier` — Cấp số nhân qua 7 tầng vũ khí leo thang.
   - `T3_ShortsDrama3Part` — Phim ngắn 3 phần không lời thoại, đối lập mưa lạnh ngoài phố vs cửa sổ ấm áp, Robot Brik quét LCD ngực.
   - `T4_Long10LivesGauntlet` — Thử thách sinh tồn `10 LIVES`, thước đo độ sâu/áp suất dọc mép phải, kính lúp đôi phóng mặt (`Dual Circular Face-Magnifiers`), hoặc đối kháng `100 vs 100 HP`.
   - `T5_Long12StagesHeist` — Đột nhập 12 tầng bảo mật / 12 căn phòng trong đầu Vex, thang máy đồng chuyển tầng, Split-Screen CCTV và phòng Trái Tim ảnh Polaroid.
   - `T6_LongSizeComparison` — Ăn mọi thứ từ bàn picnic kẻ ô zoom-out tới Vô Cực, kèm góc quay `VEX CAM` tròn góc phải.
   - `T7_Long100DoorsEscape` — Vượt tháp 100 cửa bẫy qua 10 vùng đất với thanh tiến độ **100 hạt 10 màu**, badge `NEW RECORD`, máy `COPY x2` và Mecha T-Rex.
   - `T8_LongEvolutionTournament` — Đấu trường tiến hóa 12 cấp độ (3 cột Merge Arcade) & giải đấu Battle Royale loại trực tiếp.
   - `T9_LongStoryAdventureMovie` — Phim phiêu lưu đa hồi xuyên qua 14 bối cảnh với 5 hiệu ứng chuyển cảnh điện ảnh.
   - `T10_LongVsBossRush` — Đại chiến 40 Boss Roguelite (`Càng Thua Càng Mạnh`, nâng cấp Giáp Đồng → Giáp Thần Nova) hoặc thử giáp trước 63 vũ khí tới Big Bang.
3. **Character Customizer (100% Original IP — Pip, Vex, Brik, Nova):**
   - Chọn nhanh 1 trong 3 bộ nhân vật gốc (*Pip & Vex*, *Sunny & Grim*, *Mochi & Byte*) hoặc tùy chỉnh Tên, Màu thân, Hào quang Neon và Phụ kiện (`sprout`, `mini_horns`, `antenna`, `crown`, `halo`, `cap`, `bow`).
4. **Simulation & Audio:** Chỉnh thời lượng (`1–900s`), tốc độ khung hình (`60 fps` / `30 fps`), hạt giống `Seed` cố định, thang âm nhạc và âm lượng `SFX / Note / BGM`.

### Vùng Trung Tâm — Màn Hình Preview 30/60fps & Safe Zone
- **Play / Pause / Restart / Step -1 / Step +1** & **Timeline Scrubber**: Tua đến bất kỳ khung hình nào trong video dài 15 phút với tính quyết định (deterministic) 100%.
- **Safe Zone Guide:** Bật/tắt lưới vùng an toàn YouTube (chỉ hiển thị khi xem trước, không bao giờ dính vào file `.mp4`).
- **Live Audio:** Nghe thử trực tiếp nhạc va chạm và hiệu ứng âm thanh cartoon.

### Cột Phải (Phần Dưới) — Presets, JSON Editor, Thumbnail & AI Generator
1. **Episode Preset Library:** Có sẵn toàn bộ 10 mẫu `T1`–`T10` và 10 file `.json` trong thư mục `episodes/`.
2. **Episode JSON Editor & Validate JSON:** Chỉnh sửa chi tiết từng câu chữ, màn chơi, bối cảnh và kiểm tra hợp lệ tức thì.
3. **Generate Thumbnail Preview:** Xuất ảnh bìa `1280×720` PNG theo 3 bố cục CTR cao (`vault_confrontation`, `split_panic`, `world_action`).
4. **AI Episode JSON Generator:** Hỗ trợ cả chế độ **Build Zero-Key Master Prompt** (hỗ trợ đủ `T1`–`T10`) lẫn chế độ gọi API Gemini/OpenAI trực tiếp.

---

## 2. Danh Mục 14 Bối Cảnh (`SceneryEngine`) & 5 Động Cơ Cú Twist (`Signature Twist Engines`)

### 14 Bối Cảnh Vector Đa Tầng
Bạn có thể chọn trực tiếp trên giao diện hoặc gõ tên bối cảnh vào ô Prompt:
1. `night_yard` — Sân vườn đêm trăng sáng (trạm xe buýt mưa đêm, cửa sổ vàng ấm)
2. `concrete_vault` — Hầm bê tông bảo mật (xưởng gạch, bảng treo cờ-lê, bản vẽ blueprint xanh)
3. `laser_lab` — Phòng thí nghiệm Laser (lưới oscilloscope xanh lá, máy photocopy `COPY x2`)
4. `gravity_chamber` — Phòng phản trọng lực tím (quả lắc thôi miên, vòng xoáy không trọng lực)
5. `furnace_boiler` — Lò lửa & ống áp suất (bánh răng đồng steampunk, lõi nhiệt áp suất cao)
6. `treasure_vault` — Kho báu núi vàng & đá quý (tủ két sắt vàng 4×4, buồng trái tim ảnh Polaroid)
7. `sunny_village` — Làng quê nắng đẹp mây trôi (bàn picnic kẻ ô đỏ-trắng, nông trại, ngựa nhún)
8. `desert_pyramids` — Sa mạc Kim Tự Tháp hoàng hôn (căn cứ thử vũ khí, Mecha T-Rex)
9. `ocean_harbor` — Bến cảng đại dương phản chiếu (tàu ngầm mắt Vex, rạn san hô, xác tàu đắm, vực Mariana)
10. `ancient_temple` — Đền đá cổ bậc thang (mặt cắt địa tầng, hóa thạch khủng long T-Rex, hang kim cương)
11. `antarctica_ice` — Băng cực Nam Cực tuyết rơi (đỉnh Everest, cầu băng, quả cầu tuyết lở)
12. `volcano_lava` — Núi lửa dung nham rực cháy (trần magma nổ bỏng ngô, manti sắt lỏng)
13. `neon_cyber_city` — Thành phố đêm Cyberpunk (cần cẩu nam châm chữ U, đấu trường neon)
14. `deep_space_glass` — Vũ trụ tinh vân & sàn kính (vành đai Sao Thổ, đĩa bay UFO thả Mặt Trăng, cây đậu thần)

### 5 Công Thức Cú Twist / Nghiệp Quật Cuối Tập
- `cosmic_tiny_anticlimax` — Chịu nổi Hố Đen / Big Bang ở `100 HP`, nhưng 1 con muỗi đốt tụt còn `99 HP` (hoặc 1 vụn bánh cuối cùng gây nổ sóng cầu vồng).
- `villain_bonus_level` — Sau 20 thử thách cấp vũ trụ, màn Bonus cuối cùng là chính Vex say xanh mặt trên con ngựa nhún `1 km/h`.
- `brik_disguise_sign_flip` — Pip cải trang thành Vex khiến màn hình LCD của Robot Brik báo lỗi 2 Vex, đá Vex thật ra ngoài và lật biển báo thành `"CẤM VEX"`.
- `polaroid_heart_whiplash` — Phát hiện căn phòng trái tim dán đầy ảnh Polaroid kỷ niệm giữa Pip & Vex trước khi Pip chiếm ghế điều khiển.
- `moon_overshoot_cactus` — Bắn vọt từ lõi Trái Đất lên tận Mặt Trăng, mọc cây đậu thần trượt về nhà và tưới Vex thành chậu xương rồng.

---

## 3. Dây Chuyền Sản Xuất Hàng Loạt Bằng CLI & API

### Kiểm tra & Render 10 Tập Mẫu (`episodes/`)
```bash
# Kiểm tra hợp lệ toàn bộ 10 file JSON trong episodes/ (T1–T10)
npm run render -- --batch episodes/ --dry-run

# Xuất 1 tập video dài ở tốc độ 30fps (nhanh gấp đôi) hoặc 60fps
npm run render -- --config episodes/ep07_100doors_tower_16x9.json --fps 30
npm run render -- --config episodes/ep10_boss_rush_16x9.json --fps 60

# Xuất hàng loạt toàn bộ thư mục episodes/ ra output/
npm run render -- --batch episodes/ --out output/
```

### Gọi API Biên Dịch Kịch Bản Tự Động (`POST /api/director/compile`)
Bạn có thể tích hợp BallVerse Studio vào script tự động hóa bên ngoài qua HTTP API:
```bash
curl -X POST http://127.0.0.1:3001/api/director/compile \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Vượt 100 cửa bẫy qua 10 vùng đất cùng máy COPY x2 và Mecha Dino",
    "durationRange": { "minSec": 407, "maxSec": 534 },
    "format": "16:9",
    "fps": 60,
    "templateId": "auto",
    "scenery": "auto"
  }'
```
API trả về `{ valid: true, config, summary }` sẵn sàng gửi thẳng vào `POST /api/render`.

---

## 4. Chiến Lược Đăng Kênh Thực Chiến Theo DNA `@seedpit`

1. **Shorts Hằng Ngày (`39s–53s`, `9:16`):** Dùng `T3_ShortsDrama3Part` (không đặt chữ che đầu màn hình, để kết `PART 2?` kéo bình luận), `T1_ShortsPhysicsNote`, và `T2_ShortsMultiplier`.
2. **Video Dài Chủ Lực (`8:02–8:54` hoặc `9:15–12:24`, `16:9`):** Dùng khoảng **`6–9p (RPM)`** hoặc **`9–12 phút`** trên **Long-Form Prompt Director** với các mẫu `T4`, `T5`, `T6`, `T7`, `T8`, `T9`, `T10` để tối ưu hóa thời gian xem (Average View Duration) và bật quảng cáo giữa video (Mid-roll Ads).
3. **Tận Dụng Trọn Bộ Gói Xuất (`output/<slug>/`):** Mỗi tập luôn có đủ `video.mp4`, `thumbnail.png` (`1280×720`), `metadata.json` (gợi ý tiêu đề A/B, mô tả, hashtags, bình luận ghim) và `chapters.txt` chia sẵn 10–20 chương theo đúng nhịp giữ chân khán giả.
