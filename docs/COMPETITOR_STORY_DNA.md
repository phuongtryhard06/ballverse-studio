# @seedpit Competitor Story DNA & Visual Craft Blueprint (BallVerse Studio)

> **Tài liệu hành động (Actionable Blueprint) cho `scenery_artist`, `template_architect`, và `director_ui_engineer`**  
> **Nguồn dữ liệu thực 100% (Zero Fabrication):** Thu thập trực tiếp từ `https://www.youtube.com/@seedpit/videos` và `https://www.youtube.com/@seedpit/shorts` ngày `2026-11-23` bằng `yt-dlp`, `i.ytimg.com` HD keyframes (`maxresdefault/1/2/3`, `oar1/2/3`), YouTube L2 Storyboard sprites (`sb0`) và `ffmpeg tile`.  
> **Dataset có cấu trúc (JSON):** [`research/harvest/seedpit_catalog.json`](file:///home/antigravity/ballverse-studio/research/harvest/seedpit_catalog.json)

---

## 1. Harvest Scope & Evidence Provenance (Thống kê thu thập thực tế)

| Hạng mục / Metric | Kết quả thực tế | Ghi chú minh bạch / Provenance |
| :--- | ---: | :--- |
| **Long-Form videos (`/videos`)** | **35 / 35** (100% kênh) | Toàn bộ video dài từ `2:36` đến `60:42` |
| **Long-Form full metadata + chapters** | **32 / 35** | **431 chapters thực** trên 31 video có chapters; **3 video** (`2DX_EH1bPW8`, `6b7zUZT8pd4`, `lZ2DLWmcJn8`) gặp GCE bot-check (`Sign in to confirm you're not a bot`) nên chỉ giữ metadata từ `--flat-playlist` (không bypass, không bịa) |
| **Shorts harvested (`/shorts`)** | **100** | Top 100 Shorts mới/nổi bật; **40 / 100** đã lấy full metadata (thời lượng giây chính xác + description từng beat) |
| **NEW Contact Sheets (`ffmpeg`)** | **15** (**10 Long + 5 Shorts**) | Lưu tại `research/frames/harvest_<videoId>_sheet.png`, **100% khác biệt** so với 7 video đã audit trước đó (`AvbrHF40t80`, `cWgL3tWSr7I`, `GnRSt5W9cUc`, `KD93twH0Y_c`, `M2tgdgm_h3c`, `tUU0EEI77mA`, `xmyfJE7062c`) |
| **Tổng số khung hình đã kiểm tra pixel (`view_file`)** | **320 frames** | 10 Long × (4 HD + 18 storyboard) + 5 Shorts × (4 HD `oar/maxres` + 16 storyboard) |

---

## 2. Natural Duration DNA & Chapter Pacing (Gửi `director_ui_engineer` & `PromptDirector.ts`)

### 2.1 Quy luật "Thời lượng Tự nhiên Không Tròn Phút" (Zero-Round-Minute Law)

Phân tích toàn bộ **35 Long-Form** và **40 Shorts có thời lượng chính xác**:

| Format Bucket | Count | Min | P25 | Median | Mean | P75 | Max | Mẫu thời lượng thực (`mm:ss`) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Shorts (`9:16`, n=40)** | 40 | `26s` | `40s` | **`43.5s`** | `47.5s` | `55s` | `83s` | `34s`, `39s`, `41s`, `42s`, `43s`, `46s`, `49s`, `53s`, `56s` |
| **`1–2m` (`60–120s`)** | **0** | — | — | — | — | — | — | **Dead zone!** `@seedpit` tuyệt đối tránh video 1–2 phút |
| **`2–4m` (`120–240s`)** | 3 | `156s` | `156s` | **`193s`** | `192.3s` | `228s` | `228s` | `2:36`, `3:13`, `3:48` (compilation / early physics) |
| **`4–6m` (`240–360s`)** | 3 | `258s` | `258s` | **`309s`** | `300.7s` | `335s` | `335s` | `4:18` (*Invincible?*), `5:09` (*12 Sims*), `5:35` (*Ball Evolution*) |
| **`6–9m` (`360–540s`)** | **22** | `407s` | `486s` | **`489.0s`** | `493.0s` | `510s` | `534s` | `8:02`, `8:05`, `8:06`, `8:07` (×4), `8:10`, `8:21`, `8:32`, `8:47`, `8:54` |
| **`9–12m+` (`540–900s`)** | 6 | `555s` | `565s` | **`594.5s`** | `611.8s` | `618s` | `744s` | `9:15` (*Vault*), `9:25`, `9:43` (*Inside Head*), `10:06`, `10:18`, `12:24` (*100 Traps*) |
| **Ambient Outlier (`>15m`)** | 1 | `3642s` | — | `3642s` | — | — | `3642s` | `60:42` (*Cozy Spooky Halloween Music*) |

**Phát hiện quan trọng cho `director_ui_engineer` & `PromptDirector.ts`:**
1. **0 / 35 video Long-Form kết thúc ở đúng phút chẵn `:00`!** Chỉ 3 / 35 chia hết cho 10 giây. Vì sao? Vì tổng thời lượng được quyết định tự nhiên bởi **tổng độ dài từng chương truyện (Intro + N stages + Finale twist)** thay vì cắt cứng ở `480s` hoặc `600s`!
2. **Mid-roll RPM Sweet Spot (`8:02–8:54`):** `20 / 35` video (57.1%) đáp nhẹ ngay sau mốc `8:00` mở mid-roll ads của YouTube (`482s–534s`, median `489s` = `8:09`).
3. **Cảnh báo preset Shorts hiện tại (`24s`):** Top 10 Shorts triệu view của `@seedpit` (từ `16M` đến `73.9M` views!) có thời lượng **`34s–56s`** (`KShOvVb6jBE`: `49s`, `KD93twH0Y_c`: `42s`, `GnRSt5W9cUc`: `53s`, `EMELZHYcehM`: `34s`, `Z-NOIh3rEaE`: `43s`, `cokgP1ymWXI`: `56s`). `24s` quá ngắn để xây dựng 4 bước leo thang + 1 cú twist nghiệp quật! **Khuyến nghị mặc định mới cho BallVerse Shorts: `39s–49s` (nhanh: `34s–41s`, drama 3-part: `46s–53s`).**
4. **Đề xuất UI Preset Chips (Natural Non-Round Durations):** Thay các nút cứng `1m / 3m / 5m / 8m / 10m` bằng nhãn tự nhiên theo nhịp truyện:
   - Shorts Gag: **`39s`** / **`43s`** | Shorts Drama: **`49s`** / **`53s`**
   - Mini Duel: **`4:18` (`258s`)** | Evolution Arcade: **`5:35` (`335s`)**
   - RPM Sweet Spot: **`8:07` (`487s`)** / **`8:21` (`501s`)** / **`8:54` (`534s`)**
   - Epic Heist / 100 Traps: **`9:43` (`583s`)** / **`12:18` (`738s`)**

### 2.2 Nhịp Chương Thực Tế (Chapter Pacing Across 416 Real Chapters / 30 Narrative Videos)

| Loại chương / Chapter Role | Count | Min | P25 | Median | Mean | P75 | Max | Quy tắc thiết kế trong `PromptDirector.ts` |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Số chương / video** | 30 | 5 | 10 | **`14`** | `13.9` | 17 | 22 | Video `8–10p`: `12–20` chương; Video `3–5p`: `5–15` chương |
| **Intro / Hook Chapter** | 30 | `4s` | `10s` | **`18.5s`** | `28.7s` | `36s` | `107s` | Gauntlet/Comparison: **`10–15s`** cold open; Story Movie/Head Heist: **`36–64s`** prologue |
| **Middle Chapters (Stages)** | 356 | `5s` | `24s` | **`29.0s`** | `33.8s` | `40s` | `136s` | Mốc chuẩn: **`22–34s`/stage**; Biomes 10-cửa (`B4yH488RR6Y`): **`62–79s`/biome** |
| **Finale / Twist Chapter** | 30 | `6s` | `30s` | **`36.0s`** | `41.3s` | `48s` | `108s` | **LUÔN DÀI HƠN chương giữa (+25% đến +60%)** để khán giả tận hưởng cú twist hài/karma! |

**2 Kiểu Phân Bổ Nhịp Chương Đặc Biệt (Special Pacing Curves):**
- **Exponential Ramp (Roguelite Boss Rush — `TOPzb5x9BdM`, 8:17):** Mỗi Run dài ra theo cấp số cộng/nhân khi nhân vật mạnh hơn: `17s → 26s → 29s → 41s → 46s → 52s → 58s → 65s → 79s → 84s`!
- **Emotional Breather Spike (Narrative Heist — `G0vwFgb2q48`, 9:43):** Các phòng hành động ngắn `22–33s`, nhưng **2 phòng cảm xúc/lore** (*Room 7: The Memories* `58s`, *Room 10: The Secrets* `60s`) và **Finale** (*Seed takes control* `72s`) kéo dài gấp đôi để tạo chiều sâu cảm xúc trước cú lật kèo!

---

## 3. Visual Craft & Scenery Blueprint (Gửi `scenery_artist` — `SceneryEngine.ts` & `VectorProps.ts`)

Mọi kỹ thuật dưới đây đều được quan sát trực tiếp từ pixel thật trên 15 Contact Sheets mới:

### 3.1 Ánh Sáng Sân Khấu & Chiều Sâu Không Gian (Lighting & Depth Tricks)
1. **Volumetric Hanging Lamp Cones (`G0vwFgb2q48`, `b8jjgYatz0A`):** Trong các cảnh nội thất tối (xưởng gạch `b8jjgYatz0A`, các căn phòng trong đầu Vex `G0vwFgb2q48`), đừng dùng nền phẳng tối đen! Vẽ **đèn thả trần chụp đỏ/xanh lá** chiếu xuống một **nón sáng bán trong suốt (`linearGradient` `rgba(255,235,180,0.22)` → `0`)** tạo độ sâu sân khấu lập tức.
2. **Hero làm nguồn sáng động trong vùng tối (`JC5ltudj2eg`):** Khi lặn từ `40 m` (cyan rực rỡ + san hô + cá mập) xuống `200 m` (tím chạng vạng + sứa phát quang) rồi `1,000 m–10,935 m` (đen kịt), **chính Pip phát ra vầng sáng tròn mềm (`radialGradient`)** kết hợp với **2 chùm đèn pha hình nón** từ tàu ngầm của Vex rọi lộ xác tàu đắm và ống khói thủy nhiệt!
3. **Rainy Cold-Street vs Warm-Window Contrast (`KShOvVb6jBE` — 73.9M views!):** Độ tương phản cảm xúc mạnh nhất trong Shorts: nền trời mưa đêm tím than (`#1F2442`) + vệt mưa xiên + gợn nước tròn trên vũng vỉa hè + **tấm poster trời nắng mỉa mai trong trạm xe buýt**, đối lập hoàn toàn với ánh sáng vàng ấm tỏa ra từ cửa sổ ngôi nhà bên trong!
4. **Structural Damage Storytelling (`KShOvVb6jBE`, `b8jjgYatz0A`):** Tường nhà của Vex xuất hiện **vết nứt đen zigzag** khi loa bật to rồi **nghiêng đổ cả căn nhà** (`HD_OAR3`); sàn xưởng gạch tích tụ **đống mảnh vỡ vỏ trứng/sắt vụn cao dần** sau mỗi lần thử nghiệm!

### 3.2 Các Bối Cảnh Đinh Mới Nên Bổ Sung/Nâng Cấp Trong `SceneryEngine.ts`
| Scenery Motif quan sát được | Video gốc (Audited Sheet) | Cách nâng cấp / bổ sung trong `SceneryEngine.ts` |
| :--- | :--- | :--- |
| **Subterranean Geological Cutaway** | `6qyl839tXmU`, `EMELZHYcehM`, `JC5ltudj2eg` | Mặt cắt địa tầng nhiều lớp: đất nâu có **giun hồng + xương chó + sỏi + sọ khủng long** → hang đá nhũ → hang kim cương xanh phát sáng → trần dung nham nứt cam → đại dương ngầm → lõi tinh thể vàng rực |
| **Checkered Picnic Table Zoom-Out** | `oh6C6-n-WXw`, `cokgP1ymWXI` | Tiền cảnh **khăn trải bàn kẻ ô đỏ-trắng + giỏ mây**; khi scale tăng, camera zoom-out mượt ra hàng rào trắng → nông trại (bò đốm, cây táo, xe nâng vàng) → đường ray tàu hỏa → đường chân trời thành phố → cổng không gian tím |
| **12 Psychological/Theatrical Rooms** | `G0vwFgb2q48` | Mở rộng `laser_lab` / `concrete_vault` / `treasure_vault` với: lưới **oscilloscope xanh lá**, vòng xoáy thôi miên + quả lắc đồng, **bánh răng steampunk quay**, thư viện gỗ gụ + máy hát cổ, **sân khấu rèm nhung đỏ có lâu đài bìa cứng**, tủ két vàng lưới 4×4, và **bảng phấn xanh vẽ 4 sơ đồ bẫy** |
| **Brick Workshop + Blueprint Wall** | `b8jjgYatz0A`, `bgJa-GaYzVM`, `6qyl839tXmU` | Tường gạch cam ấm + bảng treo cờ-lê (pegboard) + **tờ blueprint xanh dương vẽ sơ đồ thiết bị** + đe sắt + sọc cảnh báo đen-vàng |
| **In-World Brass Elevator Transition** | `G0vwFgb2q48` | Thay cắt cảnh khô cứng giữa các tầng/phòng bằng **thang máy khung đồng vàng** có cửa lùa & đèn báo xanh/đỏ phía trên! |
| **Villain-Integrated Boss Vehicles** | `JC5ltudj2eg`, `B4yH488RR6Y`, `bgJa-GaYzVM` | Vẽ thêm prop/xe gắn thương hiệu Vex (`V` emblem): **Tàu ngầm càng gắp** (2 mắt Vex chính là 2 cửa kính tròn của tàu!) biến hình thành **mũi khoan xoáy**, **Khủng long Mecha T-Rex** buồng lái kính vòm, **Cần cẩu nam châm chữ U**, **Đĩa bay UFO**, và **Máy photocopy vàng `"COPY x2"`**! |
| **Heart-Room Polaroid Memory Wall** | `cokgP1ymWXI` | Buồng trái tim đỏ phát sáng dán đầy **ảnh Polaroid khung trắng** chụp Pip & Vex chụp chung (đội mũ tiệc, khung trái tim) — tạo cú twist cảm xúc siêu viral! |

---

## 4. Template Mechanics, HUD Widgets & Plot Twists (Gửi `template_architect` — `T1`–`T10`)

### 4.1 7 Widget HUD & Cinematography "Ăn Tiền" Quan Sát Từ Pixel Thật

1. **Circular PiP Reaction Cam — `"VEX CAM"` / `"PIP CAM"` (`oh6C6-n-WXw`, `cokgP1ymWXI`):**
   - Khung tròn góc trên phải (`radius ~58px` ở `1080p`, viền xanh lá/đỏ đậm + nhãn pill đỏ bên dưới) luôn chiếu biểu cảm trực tiếp của nhân vật đang ở ngoài khung hình (Vex lấp ló bụi cây tức giận khi Pip lớn lên ở `T6`, hoặc Pip cười hồn nhiên bên ngoài khi Vex đang chui bên trong cơ thể Pip!).
2. **Tethered Dual Circular Face-Magnifier Callouts (`1Y8sKuRRFTM`):**
   - **Giải pháp triệt để cho cảnh quy mô khổng lồ (`T4`, `T6`, `T9`):** Khi camera zoom-out thấy cả tàu lượn quanh Sao Thổ hay Dải Ngân Hà, vẽ **2 kính lúp tròn (`r = 72px`)** nối bằng **đường kẻ trắng `2px`** tới vị trí tí hon của Pip & Vex để biểu cảm gương mặt vẫn rõ mồn một 100%!
3. **100-Bead Color-Coded Biome Rail + `"NEW RECORD"` Badge (`B4yH488RR6Y` → `T7_Long100DoorsEscape`):**
   - Thanh tiến độ đáy màn hình chia **100 hạt tròn tô 10 màu ứng với 10 vùng đất** (`1 → 100`), kết hợp pill `LEVEL 60 / WORLD 6: DESERT TOMB` giữa trên và badge **`NEW RECORD`** góc phải nháy sáng mỗi khi phá kỷ lục!
4. **Right-Edge Vertical Logarithmic Ruler (`JC5ltudj2eg` → `T4_Long10LivesGauntlet`):**
   - Thước đo dọc mép phải (`0 m` → `40 m` → `3,800 m` → `10,935 m` → `6,371 km`) có chấm vàng trượt theo độ sâu + chỉ số vật lý thực (`381 ATM · 2°C` → `2.6 MILLION ATM · 5,050°C`)!
5. **Fighting-Game Dual HP Bar + Vertical Red-`X` Test Checklist (`Dbqp33f-v4Q` → `T4`/`T10`):**
   - Thanh máu đối kháng hai bên (`PIP 100` vàng vs `VEX 70` đỏ) + cột icon thử thách dọc mép phải đóng dấu **`X` đỏ** sau mỗi đòn tấn công thất bại.
6. **Roguelite Progression UI (`TOPzb5x9BdM` → `T10_LongVsBossRush`):**
   - Thanh 40 ô boss phía trên có vạch đứng **`BEST`**, thẻ thua cuộc đỏ rực (**`"BURIED BY..."`**), và màn hình nâng cấp giữa các Run (`RUN 8 / OBSIDIAN ARMOR`, thanh `POWER` 10 vạch, `BEST SO FAR: 28/40`, kèm hệ số `PIP x1.7` tăng dần).
7. **3-Column Dark-Mode Merge Arcade (`4KH3S4yGiZQ` → `T8_LongEvolutionTournament`):**
   - Trái (25%): Luật 2 dòng + bảng màu 12 Tier có mũi tên `PIP` và `VEX` đua leo hạng; Giữa (50%): Bể kính viền neon cyan chứa bóng bóng bẩy; Phải (25%): Bộ đếm `MERGES`, `HIGHEST TIER`, `BALLS`.

### 4.2 Quy Tắc Typography Cho Shorts (`9:16`) — Khác Biệt Giữa 2 Dòng Hit
- **Dòng `S1` Drama 3-Part (`KShOvVb6jBE` — 73.9M views):** **KHÔNG đặt banner chữ trên đầu!** Toàn màn hình 9:16 sạch sẽ như phim hoạt hình câm, chỉ chèn chữ **`PART 2?`** cực lớn ở 2 giây cuối khi màn hình tối dần.
- **Dòng `S2` / `S3` Escalation & Rule (`EMELZHYcehM` 34.1M, `Z-NOIh3rEaE` 29.5M, `b8jjgYatz0A` 5.4M):** Tiêu đề **2 dòng ngắn có viền đen dày** ở vùng an toàn trên cùng (`top 6–14%`), tô màu vàng/cam nổi bật ĐÚNG 1 từ khóa hành động (`BURY`, `PARTY`, `CRACK`), và gắn thêm **sub-badge tối nhỏ** ngay dưới (`SHELL 3`, `SHELL 4`, `SHELL 6`) để người xem lướt qua hiểu ngay tiến độ!

### 4.3 5 Công Thức Cú Twist / Karma Hài Hước Bắt Buộc Tích Hợp Vào `T1`–`T10`
1. **Cosmic → Tiny Mundane Anti-Climax (`Dbqp33f-v4Q`, `oh6C6-n-WXw`, `b8jjgYatz0A`):** Sau khi chịu nổi Hố Đen / Big Bang / 1000 Tấn / Ăn cả Vũ Trụ, đòn quyết định lại siêu bé nhỏ: **1 con muỗi đốt tụt từ `100` xuống `99` HP**, **1 chiếc bánh cuối cùng**, hoặc **1 cây kim khâu nhỏ xíu**!
2. **Villain Becomes the Bonus Finale Level (`1Y8sKuRRFTM`, `4uoqbeayeLs`):** Sau 20 cấp độ quy mô vũ trụ, **Level 21 / Bonus Ride là chính Vex** (Vex say xỉn xanh mặt trên con ngựa nhún `1 km/h`, hoặc Pip nhấc bổng luôn Vex nhẹ hều!).
3. **Rule Reversal Sign Flip (`Z-NOIh3rEaE` — 29.5M):** Sau 4 màn cải trang thất bại trước Robot Brik gác cổng, Pip cải trang thành **chính Vex**, khiến màn hình LCD trên ngực Brik báo lỗi 2 Vex và đá Vex thật ra ngoài → biển báo đổi từ `"NO PIPS ALLOWED"` thành **`"NO VEXES ALLOWED"`**!
4. **Emotional Whiplash Heart Room (`cokgP1ymWXI` — 17.9M, `G0vwFgb2q48`):** Khi Vex định phá hoại từ bên trong, phát hiện cả căn phòng trái tim của Pip dán đầy ảnh Polaroid chụp chung vui vẻ — Vex khựng lại 1 giây rồi lại gặp họa hài hước!
5. **Overshoot & Potted Karma (`6qyl839tXmU`, `EMELZHYcehM`):** Đòn tấn công của Vex phản tác dụng quá mạnh: chôn Pip dưới đất → Pip mọc cây đậu thần khổng lồ hất nhà Vex lên mây/Mặt Trăng, rồi Pip tưới nước biến Vex thành **chậu xương rồng cọc cằn**!

---

## 5. 10 Copyright-Safe Story Arc Blueprints Cho `PromptDirector.ts` (Pip / Vex / Brik / Nova)

Tất cả 10 kịch bản dưới đây đã được số hóa đầy đủ với timestamp & scenery sequence trong [`seedpit_catalog.json`](file:///home/antigravity/ballverse-studio/research/harvest/seedpit_catalog.json) (`storyArcBlueprints[]`), dùng **100% IP gốc BallVerse (`Pip`, `Vex`, `Brik`, `Nova`)**:

| Blueprint ID | Template | Format | Natural Dur. | Lấy cảm hứng từ | Cốt truyện & Cú Twist cốt lõi (BallVerse Original IP) |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `bp_mind_palace_12_rooms` | `T5` | `16:9` | **`9:43` (`583s`)** | `G0vwFgb2q48` | Pip đi thang máy đồng đột nhập 12 phòng trong đầu Vex (Nerves → Anger Boiler → Memory Library → Velvet Dream Theater → Secret Safe) rồi chiếm ghế điều khiển Vex nhảy múa! |
| `bp_center_of_earth_odyssey` | `T9` | `16:9` | **`8:23` (`503s`)** | `6qyl839tXmU` | Vex khoan chôn Pip xuống tâm Trái Đất `6,371 km` (Hang tối → Khủng long xương → Hang kim cương → Bỏng ngô dung nham → Biển ngầm) → vọt lố lên Mặt Trăng, Pip trượt dây đậu thần về nhà, Vex thành xương rồng! |
| `bp_100_traps_10_biomes` | `T7` | `16:9` | **`12:18` (`738s`)** | `B4yH488RR6Y` | 100 bẫy qua 10 vùng đất có thanh 100 hạt 10 màu + badge `NEW RECORD` + máy `COPY x2` của Brik + Mecha Dino sa mạc → Cửa 100 laser bật ngược trúng Vex! |
| `bp_eats_every_star_treat` | `T6` | `16:9` | **`8:11` (`491s`)** | `oh6C6-n-WXw` | Từ 1 chiếc Star-Donut trên khăn picnic kẻ ô → zoom-out qua nông trại, tàu sô-cô-la, cổng vũ trụ + `VEX CAM` đổ mồ hôi → Twist 1 vụn bánh cuối cùng + End-card 3 lựa chọn! |
| `bp_how_deep_ocean_to_core` | `T4` | `16:9` | **`8:07` (`487s`)** | `JC5ltudj2eg` | Tàu ngầm mắt-kính của Vex kẹp Pip lặn `40 m → 6,371 km` (thước dọc mép phải + áp suất ATM/°C + đèn pha rọi tàu đắm + hóa mũi khoan ở đáy vực) → vòi phun phóng về cảng nắng! |
| `bp_cosmic_theme_park_20_rides` | `T4` | `16:9` | **`8:54` (`534s`)** | `1Y8sKuRRFTM` | 20 trò công viên giải trí từ Đu Quay → Tàu Lượn Vành Đai Sao Thổ & Toàn Vũ Trụ (dùng **2 kính lúp phóng mặt**) → `BONUS RIDE: VEX (1 km/h)` say xanh mặt trên ngựa nhún! |
| `bp_armor_vs_63_weapons` | `T10` | `16:9` | **`8:06` (`486s`)** | `bgJa-GaYzVM` | 5 Hồi (Garage → Công trường → Căn cứ hoàng hôn → Quỹ đạo UFO → Deep Space Big Bang) thử giáp cầu thép của Pip → Big Bang làm vỡ giáp nhưng *"PIP IS FINE ^^"*! |
| `bp_roguelite_40_boss_rush` | `T10` | `16:9` | **`8:17` (`497s`)** | `TOPzb5x9BdM` | 10 Run roguelite dài dần (`17s → 84s`), mỗi lần thua (`BURIED BY...`) nâng cấp giáp từ Bronze → Nova God Armor quét sạch 40 Cyber-Beasts → Teaser *"VEX IS NEXT."*! |
| `bp_invincible_4min_duel` | `T4` | `16:9` | **`4:18` (`258s`)** | `Dbqp33f-v4Q` | Thể loại gọn `4 phút` với 2 thanh HP đối kháng (`100 vs 100`) & 9 thử thách hủy diệt → Pip còn nguyên `100 HP` đến khi 1 con muỗi đốt còn `99 HP` còn Vex vẫn bị `K.O.`! |
| `bp_shorts_viral_triad` | `T3`/`T2` | `9:16` | **`46s`** (`34–53s`) | `KShOvVb6jBE`, `Z-NOIh3rEaE`, `EMELZHYcehM` | Bộ 3 công thức Shorts triệu view: (A) Đuổi ra mưa / nhà Vex sập (`PART 2?`), (B) Brik gác cổng tiệc / cải trang thành Vex lật biển báo, (C) Chôn xuống đất mọc cây đậu thần / trồng Vex thành xương rồng! |

---

## 6. Index of All 15 Newly Generated & Visually Audited Contact Sheets

Toàn bộ 15 Contact Sheets mới (mỗi tấm gồm 4 khung HD `maxres`/`oar` hàng trên + 16–18 khung storyboard toàn tuyến hàng dưới có gắn nhãn timestamp/chapter) đã được kiểm tra pixel trực tiếp:

### Long-Form Contact Sheets (10 NEW Diverse Videos)
1. [`harvest_oh6C6-n-WXw_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_oh6C6-n-WXw_sheet.png) — *Seed Eats EVERY Food* (`8:10`, 1.49M views, 16 ch) — Picnic zoom-out, `KEVIN CAM`, 14-icon rail, 3-bubble poll
2. [`harvest_6qyl839tXmU_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_6qyl839tXmU_sheet.png) — *Buried at CENTER of the EARTH* (`8:21`, 708K views, 15 ch) — Geological strata, T-Rex fossil, magma popcorn, Moon beanstalk
3. [`harvest_JC5ltudj2eg_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_JC5ltudj2eg_sheet.png) — *How DEEP Can Seed Go?* (`8:07`, 479K views, 17 ch) — Vertical depth ruler, headlight abyss, drill-morphing sub
4. [`harvest_Dbqp33f-v4Q_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_Dbqp33f-v4Q_sheet.png) — *Is Seed INVINCIBLE?* (`4:18`, 436K views, 15 ch) — Dual HP bar, red-X checklist, mosquito `99 HP` twist
5. [`harvest_1Y8sKuRRFTM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_1Y8sKuRRFTM_sheet.png) — *Rides EVERY Theme Park Ride* (`8:54`, 378K views, 22 ch) — Dual circular face-magnifiers, `Bonus ride: Kevin 1 km/h`
6. [`harvest_B4yH488RR6Y_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_B4yH488RR6Y_sheet.png) — *100 Levels of Kevin's Traps* (`12:24`, 363K views, 12 ch) — 100-bead 10-biome bar, `NEW RECORD`, Mecha T-Rex, `COPY x2`
7. [`harvest_bgJa-GaYzVM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_bgJa-GaYzVM_sheet.png) — *Armor Survives 63 Weapons* (`8:06`, 342K views, 14 ch) — 5 escalating Act locations, mushroom cloud, Big Bang reveal
8. [`harvest_G0vwFgb2q48_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_G0vwFgb2q48_sheet.png) — *What's INSIDE Kevin's HEAD? 12 Rooms* (`9:43`, 235K views, 14 ch) — Brass elevator transitions, hanging lamp cones, velvet dream theater
9. [`harvest_TOPzb5x9BdM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_TOPzb5x9BdM_sheet.png) — *vs 40 Mobs (Stronger Every Death)* (`8:17`, 174K views, 10 ch) — Roguelite `BEST` bar, `BURIED BY...` card, power-up screens
10. [`harvest_4KH3S4yGiZQ_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_4KH3S4yGiZQ_sheet.png) — *Satisfying Ball Evolution 12 Tiers* (`5:35`, 68K views, 7 ch) — 3-column dark arcade layout, merge counter telemetry

### Shorts Contact Sheets (5 NEW Viral Shorts)
11. [`harvest_KShOvVb6jBE_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_KShOvVb6jBE_sheet.png) — *Seed MOVED OUT PART 1* (`49s`, **73.9M views**) — Clean silent cinema, rain/window contrast, house collapse, `PART 2?`
12. [`harvest_EMELZHYcehM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_EMELZHYcehM_sheet.png) — *Can Kevin BURY Seed?* (`34s`, 34.1M views) — Underground soil cross-section micro-props, beanstalk, cactus karma
13. [`harvest_Z-NOIh3rEaE_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_Z-NOIh3rEaE_sheet.png) — *NO SEEDS ALLOWED at PARTY* (`43s`, 29.5M views) — Robot Bouncer chest LCD scanner, 5 disguises, sign reversal
14. [`harvest_cokgP1ymWXI_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_cokgP1ymWXI_sheet.png) — *Kevin went INSIDE Seed* (`56s`, 17.9M views) — Top-right `HERO CAM` PiP, Polaroid heart-room twist, cookie squish
15. [`harvest_b8jjgYatz0A_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_b8jjgYatz0A_sheet.png) — *Can Kevin CRACK Seed?* (`46s`, 5.4M views) — Brick workshop, blueprint wall, growing shard pile, `SHELL N` sub-badge, sewing needle twist

---

## 7. Tổng Hợp Luật Nhịp Độ & Twist Engine Đã Tích Hợp (`PromptDirector.ts` & `SceneryEngine.ts`)

| Thành phần Engine (`src/engine/`) | Trạng thái tích hợp thực tế | Chi tiết đối chiếu với Dataset `@seedpit` (35 Long-Form, 431 Chapters, 100 Shorts) |
| :--- | :---: | :--- |
| **`DURATION_RANGE_PRESETS` & `enforceZeroRoundMinute()`** | ✅ Đã tích hợp (`PromptDirector.ts#L63-L70`, `#L1023-L1083`) | 6 dải thời lượng tự nhiên (`shorts: 26–56s`, `1_2m: 65–118s`, `2_4m: 150–238s`, `4_6m: 252–356s`, `6_9m: 407–534s`, `9_12m: 548–744s`), tự động né mốc tròn phút `:00` / `:30` và hội tụ về Mid-roll RPM Sweet Spot (`482s–534s`) hoặc Shorts Sweet Spot (`34s–54s`). |
| **`distributeOrganicDurations()` (3 Pacing Curves)** | ✅ Đã tích hợp (`PromptDirector.ts#L1085-L1133`) | • `standard`: Intro `0.64x` (~15–20s), Middle `1.0x` (~24–36s), Midpoint CCTV `1.1x`, Penultimate `1.12x`, Finale `+35%` (`1.35x`).<br>• `exponential_ramp`: Tăng dần `17s → 84s` cho Roguelite Boss Rush.<br>• `emotional_breather`: Kéo dài phòng Ký Ức (`0.58`) & Bí Mật (`0.80`) lên `1.38x`, Finale `1.42x`. |
| **`SIGNATURE_TWIST_ENGINES` (5 Twist Engines)** | ✅ Đã tích hợp (`PromptDirector.ts#L74-L165`) | 1. `cosmic_tiny_anticlimax` (99 HP muỗi đốt / vụn bánh cuối)<br>2. `villain_bonus_level` (Vex say xanh mặt trên ngựa nhún `1 km/h`)<br>3. `brik_disguise_sign_flip` (Brik lỗi quét 2 Vex → lật biển `"CẤM VEX"`)<br>4. `polaroid_heart_whiplash` (Phòng Trái Tim ảnh Polaroid & chiếm ghế điều khiển)<br>5. `moon_overshoot_cactus` (Vọt lố Mặt Trăng → trượt cây đậu thần → Vex hóa xương rồng) |
| **`SCENERY_THEMES` (14 Bối cảnh 2D Canvas)** | ✅ Đã tích hợp (`SceneryEngine.ts#L13-L52`) | Đầy đủ 14 theme (`night_yard`, `concrete_vault`, `laser_lab`, `gravity_chamber`, `furnace_boiler`, `treasure_vault`, `sunny_village`, `desert_pyramids`, `ocean_harbor`, `ancient_temple`, `antarctica_ice`, `volcano_lava`, `neon_cyber_city`, `deep_space_glass`) kèm Volumetric Spotlight Cones, Contact Shadows & Hazard Stripes. |

---

## 8. Bảng Đối Chiếu Tích Hợp Thực Tế Vào BallVerse Studio v2.0 (Verification Matrix)

Bảng dưới đây ánh xạ trực tiếp toàn bộ **15 Contact Sheets (`research/frames/harvest_*_sheet.png`)** và **10 Story Arc Blueprints** từ dataset `@seedpit` sang chính xác `TemplateId` (`T1`–`T10`), `PromptDirector` Blueprint ID (`HARVESTED_STORY_BLUEPRINTS`), `TwistEngineId`, và chuỗi `SceneryTheme` trong BallVerse Studio v2.0:

| # | Contact Sheet (`research/frames/`) | Video Gốc (`Format` · `Dur.` · `Views`) | `PromptDirector` Blueprint ID | `TemplateId` (`T1`–`T10`) | Natural Dur. & Pacing Curve | `TwistEngineId` | Chuỗi `SceneryTheme` Đã Ánh Xạ (`SceneryEngine.ts`) |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | [`harvest_G0vwFgb2q48_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_G0vwFgb2q48_sheet.png) | `G0vwFgb2q48` (`16:9` · `9:43` · 235K) | `bp_mind_palace_12_rooms` | `T5_Long12StagesHeist` | `583s` (`9:43`) · `emotional_breather` | `polaroid_heart_whiplash` | `concrete_vault` → `laser_lab` → `furnace_boiler` → `gravity_chamber` → `night_yard` → `sunny_village` → `treasure_vault` → `neon_cyber_city` |
| **2** | [`harvest_6qyl839tXmU_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_6qyl839tXmU_sheet.png) | `6qyl839tXmU` (`16:9` · `8:21` · 708K) | `bp_center_of_earth_odyssey` | `T9_LongStoryAdventureMovie` | `503s` (`8:23`) · `standard` | `moon_overshoot_cactus` | `sunny_village` → `ancient_temple` → `treasure_vault` → `volcano_lava` → `ocean_harbor` → `furnace_boiler` → `deep_space_glass` |
| **3** | [`harvest_B4yH488RR6Y_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_B4yH488RR6Y_sheet.png) | `B4yH488RR6Y` (`16:9` · `12:24` · 363K) | `bp_100_traps_10_biomes` | `T7_Long100DoorsEscape` | `738s` (`12:18`) · `standard` | `brik_disguise_sign_flip` | `concrete_vault` → `sunny_village` → `antarctica_ice` → `volcano_lava` → `furnace_boiler` → `laser_lab` → `desert_pyramids` → `ocean_harbor` → `neon_cyber_city` → `deep_space_glass` → `treasure_vault` |
| **4** | [`harvest_oh6C6-n-WXw_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_oh6C6-n-WXw_sheet.png) | `oh6C6-n-WXw` (`16:9` · `8:10` · 1.49M) | `bp_eats_every_star_treat` | `T6_LongSizeComparison` | `491s` (`8:11`) · `standard` | `cosmic_tiny_anticlimax` | `sunny_village` → `volcano_lava` → `ocean_harbor` → `neon_cyber_city` → `deep_space_glass` → `treasure_vault` |
| **5** | [`harvest_JC5ltudj2eg_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_JC5ltudj2eg_sheet.png) | `JC5ltudj2eg` (`16:9` · `8:07` · 479K) | `bp_how_deep_ocean_to_core` | `T4_Long10LivesGauntlet` | `487s` (`8:07`) · `standard` | `moon_overshoot_cactus` | `ocean_harbor` → `gravity_chamber` → `night_yard` → `ancient_temple` → `treasure_vault` → `volcano_lava` → `furnace_boiler` |
| **6** | [`harvest_1Y8sKuRRFTM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_1Y8sKuRRFTM_sheet.png) | `1Y8sKuRRFTM` (`16:9` · `8:54` · 378K) | `bp_cosmic_theme_park_20_rides` | `T4_Long10LivesGauntlet` | `534s` (`8:54`) · `standard` | `villain_bonus_level` | `deep_space_glass` → `sunny_village` → `ocean_harbor` → `antarctica_ice` → `volcano_lava` → `neon_cyber_city` → `sunny_village` |
| **7** | [`harvest_bgJa-GaYzVM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_bgJa-GaYzVM_sheet.png) | `bgJa-GaYzVM` (`16:9` · `8:06` · 342K) | `bp_armor_vs_63_weapons` | `T10_LongVsBossRush` | `486s` (`8:06`) · `standard` | `cosmic_tiny_anticlimax` | `concrete_vault` → `sunny_village` → `desert_pyramids` → `deep_space_glass` → `gravity_chamber` |
| **8** | [`harvest_TOPzb5x9BdM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_TOPzb5x9BdM_sheet.png) | `TOPzb5x9BdM` (`16:9` · `8:17` · 174K) | `bp_roguelite_40_boss_rush` | `T10_LongVsBossRush` | `497s` (`8:17`) · `exponential_ramp` | `cosmic_tiny_anticlimax` | `night_yard` → `concrete_vault` → `desert_pyramids` → `antarctica_ice` → `neon_cyber_city` → `volcano_lava` → `deep_space_glass` |
| **9** | [`harvest_Dbqp33f-v4Q_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_Dbqp33f-v4Q_sheet.png) | `Dbqp33f-v4Q` (`16:9` · `4:18` · 436K) | `bp_invincible_4min_duel` | `T4_Long10LivesGauntlet` | `258s` (`4:18`) · `standard` | `cosmic_tiny_anticlimax` | `concrete_vault` → `ocean_harbor` → `volcano_lava` → `deep_space_glass` → `sunny_village` |
| **10** | [`harvest_4KH3S4yGiZQ_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_4KH3S4yGiZQ_sheet.png) | `4KH3S4yGiZQ` (`16:9` · `5:35` · 68K) | `bp_evolution_tournament_12_tiers` | `T8_LongEvolutionTournament` | `335s` (`5:35`) · `standard` | `villain_bonus_level` | `neon_cyber_city` → `ocean_harbor` → `desert_pyramids` → `antarctica_ice` → `volcano_lava` → `laser_lab` → `deep_space_glass` |
| **11** | [`harvest_KShOvVb6jBE_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_KShOvVb6jBE_sheet.png) | `KShOvVb6jBE` (`9:16` · `0:49` · **73.9M**) | `bp_shorts_viral_triad` (Triad A) | `T3_ShortsDrama3Part` | `46s` (`34–53s`) · `standard` | `brik_disguise_sign_flip` | `night_yard` → `sunny_village` → `concrete_vault` (Rainy street vs warm window contrast + `PART 2?`) |
| **12** | [`harvest_EMELZHYcehM_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_EMELZHYcehM_sheet.png) | `EMELZHYcehM` (`9:16` · `0:34` · 34.1M) | `bp_shorts_viral_triad` (Triad C) & `bp_center_of_earth_odyssey` | `T3_ShortsDrama3Part` / `T2_ShortsMultiplier` | `34s–46s` · `standard` | `moon_overshoot_cactus` | `sunny_village` → `ancient_temple` → `volcano_lava` → `deep_space_glass` (Beanstalk & potted cactus karma) |
| **13** | [`harvest_Z-NOIh3rEaE_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_Z-NOIh3rEaE_sheet.png) | `Z-NOIh3rEaE` (`9:16` · `0:43` · 29.5M) | `bp_shorts_viral_triad` (Triad B — Primary) | `T3_ShortsDrama3Part` | `46s` (`43s`) · `standard` | `brik_disguise_sign_flip` | `night_yard` → `concrete_vault` → `sunny_village` (Robot Brik chest LCD scanner & `"NO VEXES ALLOWED"` sign flip) |
| **14** | [`harvest_cokgP1ymWXI_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_cokgP1ymWXI_sheet.png) | `cokgP1ymWXI` (`9:16` · `0:56` · 17.9M) | `bp_shorts_viral_triad` & `bp_mind_palace_12_rooms` | `T3_ShortsDrama3Part` / `T5_Long12StagesHeist` | `46s–56s` · `emotional_breather` | `polaroid_heart_whiplash` | `sunny_village` → `furnace_boiler` → `night_yard` (`PIP CAM` PiP widget & Polaroid Heart-Room reveal) |
| **15** | [`harvest_b8jjgYatz0A_sheet.png`](file:///home/antigravity/ballverse-studio/research/frames/harvest_b8jjgYatz0A_sheet.png) | `b8jjgYatz0A` (`9:16` · `0:46` · 5.4M) | `bp_shorts_viral_triad` & `bp_armor_vs_63_weapons` | `T2_ShortsMultiplier` / `T1_ShortsPhysicsNote` | `46s` · `standard` | `cosmic_tiny_anticlimax` | `concrete_vault` → `laser_lab` → `furnace_boiler` → `deep_space_glass` (Brick workshop, shard pile & sewing-needle/mosquito twist) |

---

## 9. R2 Deep Crawl Addendum (Milestone M8 — Dedicated `@seedpit` Channel Crawler)

Trong Round 2 (`M8`), BallVerse Studio bổ sung công cụ cào kênh tái sử dụng hoàn toàn bằng TypeScript ([`src/cli/crawl.ts`](file:///home/antigravity/ballverse-studio/src/cli/crawl.ts)) chạy qua `yt-dlp --dump-json --skip-download --no-warnings --js-runtimes node` (`concurrency=2`, backoff `2s → 5s → 12s`, checkpoint mỗi 10 video, kiểm tra RSS `UCTnl4K8C1l-lKqwjSmRVRAg`, không tải `.mp4`/`.m4a` và không vượt rào xác thực).

### 9.1 Khôi phục 35/35 Long-Form & Cào Sâu 263+ Shorts (0 Lỗi)
- **RSS Live Check:** HTTP `200`, `15` video mới nhất (dẫn đầu bởi `ddztjSTVxAw`, `Xvjh1szwONc`, `-lGT7GqLj7Q`).
- **35 / 35 Long-Form (100% kênh, 34 video có chapters, 12 video có comments):** Đã khôi phục hoàn chỉnh cả **3 video Long-Form từng gặp bot-wall ở Round 1** (cả 3 đều tuân thủ Zero-Round-Minute Law ngay mốc mid-roll RPM):
  | Video ID | Tiêu đề gốc (`@seedpit`) | Thời lượng | Chapters | Mô tả | Lượt xem thực | Blueprint BallVerse |
  | :--- | :--- | :---: | :---: | :---: | ---: | :--- |
  | `2DX_EH1bPW8` | *Kevin's \$1 vs \$1,000,000 HAUNTED HOUSE 🎃* | `486s` (`8:06`) | `10` | `769` chars | `172,153` | `T9_LongStoryAdventureMovie` |
  | `6b7zUZT8pd4` | *Kevin tried 25 ways to POP Seed 🎈* | `487s` (`8:07`) | `6` | `775` chars | `640,741` | `T4_Long10LivesGauntlet` |
  | `lZ2DLWmcJn8` | *Kevin vs Seed: 10 ROUNDS 🏆 (Kevin cheats in EVERY round!)* | `487s` (`8:07`) | `12` | `708` chars | `162,471` | `T9_LongStoryAdventureMovie` |
- **Shorts (`263` flat index, `115` deep metadata, `36` có comments):** Bao phủ đầy đủ toàn bộ 11 video trọng điểm (`ddztjSTVxAw`, `KShOvVb6jBE`, `wPJs3hbUKYE`, `KD93twH0Y_c`, `EMELZHYcehM`, `HewVWLHcRWg`, `AU178rc8yRQ`, `b8jjgYatz0A`, `Z-NOIh3rEaE`, `cokgP1ymWXI`, `GnRSt5W9cUc`) cùng các chuỗi 3 phần qua bình luận ghim (`KShOvVb6jBE` → `wPJs3hbUKYE` → `KD93twH0Y_c`) và các cụm Part 1/2/3 (`Jail`, `Vex Is Gone`, `New Pip / 999`, `Trap Escalation`, `Boss Duel`).

### 9.2 Bộ Kịch Bản Chuẩn Hóa, Long↔Shorts Pairs & Cổng Kiểm Định Bản Quyền (Zero-Leak)
- **Trình phân tích beat-by-beat tất định (`parseDescriptionToBeats`):** Trích xuất trực tiếp từ `chapters[]`, danh sách bullet emoji, chuỗi mũi tên `→`, chuỗi câu leo thang và bình luận ghim để sinh **`827` beats có quỹ đạo A→B thực** (tuyệt đối không đứng yên tại chỗ) phân bổ trên:
  - **`35` Long-Form Blueprints (`16:9`):** Phủ đủ `T4`–`T10`, 100% thỏa `naturalDurationSec % 60 !== 0`, `6–22` beats/tập.
  - **`60` Shorts Blueprints (`9:16`):** Phủ đủ 4 dòng `S1_Drama3Part` (tuân thủ `hookBannerEn/Vi === ''`), `S2_EscalationChallenge`, `S3_RulePhysicsLoop`, `S4_DisguiseSocialGag` trên `T1`–`T3`, `4–7` beats/tập.
  - **`24` Gag & Trap Mechanics (`GAG_AND_TRAP_CATALOG`):** Đủ 5 nhóm (`escalation_ladder`, `disguise_gag`, `trap_mechanism`, `environmental_mutation`, `karma_twist`) với `sourceCount` đếm trực tiếp trên tập dữ liệu thực.
  - **`17` Long↔Shorts Pairs (`LONG_SHORTS_PAIRS`):** Liên kết hai chiều (`companionIds`) giữa video dài `16:9` và các Shorts `9:16` đồng chủ đề/bối cảnh.
- **Cổng an toàn bản quyền (Zero-Tolerance IP Gate):** Toàn bộ xuất bản runtime trong [`src/engine/data/seedpitBlueprints.ts`](file:///home/antigravity/ballverse-studio/src/engine/data/seedpitBlueprints.ts) được kiểm định đệ quy tự động bằng Vitest (`0` kết quả khớp với `Seed`/`Seeds`/`Kevin`/`Nokia`/`SEEDPIT`/`@seedpit`/`youtube.com`/`youtu.be`), chỉ sử dụng IP gốc BallVerse (**Pip, Vex, Brik, Nova, Star-Donut**). Mọi `referenceVideoId` chỉ lưu nội bộ trong `research/harvest/` (`raw_longform_full.json`, `raw_shorts_full.json`, `crawl_report.json`, `seedpit_story_blueprints.json`, mỗi tệp đều `< 1 MB`).

### 9.3 Cách Chạy Crawler (`npm run crawl:seedpit`)
```bash
# 1) Cào cập nhật thông minh (RSS + flat playlist + chỉ tải video mới/thiếu, checkpoint mỗi 10 video):
npm run crawl:seedpit -- --mode incremental --long-limit all --shorts-limit 110 --comments 5 --concurrency 2

# 2) Tái tạo offline 100% byte-deterministic (0 network calls, giữ nguyên SHA-256):
npm run crawl:seedpit -- --mode parse-only

# 3) Xem toàn bộ tham số CLI:
npm run crawl:seedpit -- --help
```

