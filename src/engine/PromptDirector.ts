import { cloneCast, DEFAULT_CAST } from './presets/characters';
import { createSeededRandom, hashSeed } from './prng';
import { SCENERY_THEME_CATALOG, SCENERY_THEMES } from './SceneryEngine';
import type {
  AccessoryType,
  BgmMood,
  CharacterConfig,
  DramaEnvironment,
  EpisodeConfig,
  ExpressionState,
  MusicalScale,
  NoteInstrument,
  PropId,
  PromptDirectorRequest,
  SceneTransitionKind,
  SceneryTheme,
  SeededRandom,
  T10BossSpec,
  T10Params,
  T1Params,
  T2EscalationTier,
  T2Params,
  T3DramaScene,
  T3Params,
  T4GauntletLevel,
  T4HazardType,
  T4Params,
  T5HeistStage,
  T5Params,
  T5SolutionType,
  T6GagType,
  T6Params,
  T6SizeChapter,
  T7DoorRoom,
  T7Params,
  T8ContestantSpec,
  T8Params,
  T8RoundSpec,
  T9Params,
  T9StoryAct,
  T9StoryBeat,
  TemplateId,
  ThumbnailLayout,
  VideoFormat,
  WeaponId,
  WeatherType,
} from './types';
import { formatTimestamp, sanitizeSlug } from './validation';

export interface DurationRange {
  minSec: number;
  maxSec: number;
}

export interface DurationRangePreset {
  id: string;
  labelVi: string;
  labelEn: string;
  minSec: number;
  maxSec: number;
}

export const DURATION_RANGE_PRESETS: readonly DurationRangePreset[] = [
  { id: 'shorts', labelVi: 'Shorts 26–56s', labelEn: 'Shorts 26–56s', minSec: 26, maxSec: 56 },
  { id: '1_2m', labelVi: '1–2 phút', labelEn: '1–2 min', minSec: 65, maxSec: 118 },
  { id: '2_4m', labelVi: '2–4 phút', labelEn: '2–4 min', minSec: 150, maxSec: 238 },
  { id: '4_6m', labelVi: '4–6 phút', labelEn: '4–6 min', minSec: 252, maxSec: 356 },
  { id: '6_9m', labelVi: '6–9p (RPM)', labelEn: '6–9m (RPM)', minSec: 407, maxSec: 534 },
  { id: '9_12m', labelVi: '9–12 phút', labelEn: '9–12 min', minSec: 548, maxSec: 744 },
] as const;

export type PacingCurveKind = 'standard' | 'exponential_ramp' | 'emotional_breather';

export type TwistEngineId =
  | 'cosmic_tiny_anticlimax'
  | 'villain_bonus_level'
  | 'brik_disguise_sign_flip'
  | 'polaroid_heart_whiplash'
  | 'moon_overshoot_cactus';

export interface SignatureTwistEngine {
  id: TwistEngineId;
  labelVi: string;
  labelEn: string;
  finaleCaptionVi: (hero: string, villain: string) => string;
  finaleCaptionEn: (hero: string, villain: string) => string;
  narrationVi: (hero: string, villain: string) => string;
  narrationEn: (hero: string, villain: string) => string;
  endingCardVi: (hero: string, villain: string) => string;
  endingCardEn: (hero: string, villain: string) => string;
  revealProp: PropId;
}

export const SIGNATURE_TWIST_ENGINES: Readonly<Record<TwistEngineId, SignatureTwistEngine>> = {
  cosmic_tiny_anticlimax: {
    id: 'cosmic_tiny_anticlimax',
    labelVi: 'Nghịch lý Vũ Trụ → Siêu Nhỏ (99 HP / Mảnh Bánh)',
    labelEn: 'Cosmic to Tiny Anti-Climax (99 HP Mosquito / Last Crumb)',
    finaleCaptionVi: (h, v) => `CHỊU NỔI BIG BANG — NHƯNG 1 CON MUỖI ĐỐT ${h.toUpperCase()} CÒN 99 HP (${v.toUpperCase()} K.O.)!`,
    finaleCaptionEn: (h, v) => `TANKS BIG BANG — 1 TINY MOSQUITO DROPS ${h.toUpperCase()} TO 99 HP (${v.toUpperCase()} K.O.)!`,
    narrationVi: (h, v) =>
      `Sau khi vượt qua hố đen và vụ nổ Big Bang ở 100/100 HP, một cú châm tí hon bất ngờ khiến ${h} tụt đúng 1 HP còn ${v} vẫn ngã gục hài hước!`,
    narrationEn: (h, v) =>
      `After tanking black holes and the Big Bang unscathed, one absurdly tiny poke drops ${h} to 99 HP while ${v} still suffers comedic K.O.!`,
    endingCardVi: (h) => `${h.toUpperCase()} VẪN KHỎE RE ^^ — BÌNH LUẬN THỬ THÁCH TIẾP THEO!`,
    endingCardEn: (h) => `${h.toUpperCase()} IS STILL FINE ^^ — COMMENT NEXT TEST!`,
    revealProp: 'star_donut',
  },
  villain_bonus_level: {
    id: 'villain_bonus_level',
    labelVi: 'Trùm Cuối Hóa Màn Bonus 1 km/h',
    labelEn: 'Villain Becomes the 1 km/h Bonus Level',
    finaleCaptionVi: (_h, v) => `MÀN BONUS CUỐI: ${v.toUpperCase()} SAY XANH MẶT TRÊN NGỰA NHÚN 1 KM/H!`,
    finaleCaptionEn: (_h, v) => `BONUS FINALE: ${v.toUpperCase()} DIZZY GREEN ON 1 KM/H SPRING HORSE!`,
    narrationVi: (h, v) =>
      `Sau loạt thử thách xuyên Dải Ngân Hà, màn Bonus cuối cùng lại là chính ${v} say chóng mặt trên con ngựa nhún 1 km/h trong khi ${h} cười tươi!`,
    narrationEn: (h, v) =>
      `After conquering Milky Way tracks, the Bonus Finale stars ${v} turning dizzy green on a 1 km/h coin-op spring horse while ${h} grins!`,
    endingCardVi: (_h, v) => `MÀN BONUS: ${v.toUpperCase()} 1 KM/H — BÌNH LUẬN TRÒ CHƠI TIẾP THEO!`,
    endingCardEn: (_h, v) => `BONUS RIDE: ${v.toUpperCase()} 1 KM/H — COMMENT NEXT RIDE!`,
    revealProp: 'birthday_cake',
  },
  brik_disguise_sign_flip: {
    id: 'brik_disguise_sign_flip',
    labelVi: 'Robot Brik Lỗi Quét — Lật Biển Cấm Ngược',
    labelEn: 'Robot Brik Scanner Glitch — Rule Reversal Sign Flip',
    finaleCaptionVi: (h, v) => `BRIK BÁO LỖI 2 ${v.toUpperCase()} — ĐÁ ${v.toUpperCase()} RA NGOÀI, ĐỔI BIỂN "CẤM ${v.toUpperCase()}"!`,
    finaleCaptionEn: (h, v) => `BRIK SCANS TWO ${v.toUpperCase()}ES — KICKS REAL ${v.toUpperCase()} OUT & FLIPS SIGN!`,
    narrationVi: (h, v) =>
      `${h} cải trang thành chính ${v}, khiến màn hình LCD của Robot Brik quá tải, đá thẳng ${v} thật ra cửa và lật biển báo thành "CẤM ${v.toUpperCase()}"!`,
    narrationEn: (h, v) =>
      `${h} disguises as ${v} — Robot Brik's chest LCD glitches, boots the real ${v} outside, and flips the sign to "NO ${v.toUpperCase()}ES ALLOWED"!`,
    endingCardVi: (_h, v) => `BIỂN BÁO ĐÃ ĐỔI: CẤM ${v.toUpperCase()}! ĐĂNG KÝ XEM TẬP SAU!`,
    endingCardEn: (_h, v) => `SIGN FLIPPED: NO ${v.toUpperCase()}ES ALLOWED! SUBSCRIBE!`,
    revealProp: 'security_camera',
  },
  polaroid_heart_whiplash: {
    id: 'polaroid_heart_whiplash',
    labelVi: 'Phòng Trái Tim Ảnh Polaroid & Ghế Điều Khiển',
    labelEn: 'Polaroid Heart Room Whiplash & Control Throne',
    finaleCaptionVi: (h, v) => `PHÒNG TRÁI TIM ĐẦY ẢNH POLAROID CHỤP CHUNG — ${h.toUpperCase()} CHIẾM GHẾ ĐIỀU KHIỂN ${v.toUpperCase()}!`,
    finaleCaptionEn: (h, v) => `POLAROID HEART ROOM REVEAL — ${h.toUpperCase()} HIJACKS ${v.toUpperCase()}'S CONTROL THRONE!`,
    narrationVi: (h, v) =>
      `Đột nhập vào căn phòng sâu nhất, ${v} khựng lại trước tường ảnh Polaroid kỷ niệm chụp chung với ${h} — rồi ${h} chiếm ghế điều khiển bắt ${v} nhảy múa!`,
    narrationEn: (h, v) =>
      `Inside the deepest chamber, a glowing Heart Room full of cheerful Polaroid photos gives ${v} emotional whiplash before ${h} hijacks the control throne!`,
    endingCardVi: (_h, v) => `BÍ MẬT TRONG ĐẦU ${v.toUpperCase()} ĐÃ LỘ — BÌNH LUẬN TẬP TIẾP THEO!`,
    endingCardEn: (_h, v) => `${v.toUpperCase()}'S SECRET REVEALED — COMMENT NEXT EPISODE!`,
    revealProp: 'heart',
  },
  moon_overshoot_cactus: {
    id: 'moon_overshoot_cactus',
    labelVi: 'Vọt Lố Mặt Trăng — Cây Đậu Thần & Chậu Xương Rồng',
    labelEn: 'Moon Overshoot — Emerald Beanstalk & Potted Cactus Karma',
    finaleCaptionVi: (h, v) => `${h.toUpperCase()} VỌT LÊN MẶT TRĂNG TRƯỢT CÂY ĐẬU THẦN VỀ NHÀ — ${v.toUpperCase()} HÓA XƯƠNG RỒNG!`,
    finaleCaptionEn: (h, v) => `${h.toUpperCase()} OVERSHOOTS TO MOON, SLIDES BEANSTALK HOME — ${v.toUpperCase()} BECOMES CACTUS!`,
    narrationVi: (h, v) =>
      `Cú phản lực từ tâm Trái Đất bắn ${h} vọt lố tận Mặt Trăng! ${h} mọc cây đậu thần trượt êm ru về nhà và tưới ${v} thành chậu xương rồng cọc cằn!`,
    narrationEn: (h, v) =>
      `Launching from the core overshoots straight to the Moon — ${h} slides home down an emerald sprout-beanstalk and leaves ${v} potted as a grumpy cactus!`,
    endingCardVi: (h) => `${h.toUpperCase()} VỀ NHÀ AN TOÀN — ĐĂNG KÝ ĐỂ XEM HÀNH TRÌNH MỚI!`,
    endingCardEn: (h) => `${h.toUpperCase()} MADE IT HOME — SUBSCRIBE FOR THE NEXT ODYSSEY!`,
    revealProp: 'earth_globe',
  },
};

export interface BlueprintBeatSeed {
  titleVi: string;
  titleEn: string;
  captionVi: string;
  captionEn: string;
  scenery: SceneryTheme;
  prop: PropId;
  statLabel?: string;
}

export interface HarvestedStoryBlueprint {
  id: string;
  templateId: TemplateId;
  defaultFormat: VideoFormat;
  naturalDurationSec: number;
  pacingCurve: PacingCurveKind;
  twistId: TwistEngineId;
  matchPatterns: RegExp[];
  hookVi: string;
  hookEn: string;
  titleVi: string;
  titleEn: string;
  scenerySequence: readonly SceneryTheme[];
  beatSeeds: readonly BlueprintBeatSeed[];
}

export const HARVESTED_STORY_BLUEPRINTS: readonly HarvestedStoryBlueprint[] = [
  {
    id: 'bp_mind_palace_12_rooms',
    templateId: 'T5_Long12StagesHeist',
    defaultFormat: '16:9',
    naturalDurationSec: 583,
    pacingCurve: 'emotional_breather',
    twistId: 'polaroid_heart_whiplash',
    matchPatterns: [
      /\b(trong dau|inside.*head|mind palace|12 phong|12 rooms|thang may|elevator|ky uc|memories|polaroid|ghe dieu khien)\b/,
    ],
    hookVi: '12 PHÒNG BÍ MẬT TRONG ĐẦU VEX!',
    hookEn: "12 ROOMS INSIDE VEX'S BRAIN!",
    titleVi: 'Bên Trong Đầu Vex Có Gì? Đột Nhập 12 Căn Phòng Bí Mật',
    titleEn: "What's INSIDE Vex's HEAD? Breaking Into 12 Secret Rooms",
    scenerySequence: ['concrete_vault', 'laser_lab', 'furnace_boiler', 'gravity_chamber', 'treasure_vault', 'neon_cyber_city'],
    beatSeeds: [
      { titleVi: 'Mũ Thần Giao Cách Cảm & Cổng Vào', titleEn: 'Brain-Helmet Entry & Brass Elevator', captionVi: 'Pip lẻn vào thang máy đồng bí mật!', captionEn: 'Pip sneaks into the brass brain-elevator!', scenery: 'concrete_vault', prop: 'vault_door' },
      { titleVi: 'Phòng 1: Mạng Lưới Dây Thần Kinh', titleEn: 'Room 1: Wire Nerve Maze', captionVi: 'Bật nhảy qua tia điện xanh lá!', captionEn: 'Bouncing past neon oscilloscope waves!', scenery: 'laser_lab', prop: 'laser_beam' },
      { titleVi: 'Phòng 2: Vòng Xoáy Thôi Miên', titleEn: 'Room 2: Hypno Pendulum Chamber', captionVi: 'Pip né quả lắc đồng siêu mượt!', captionEn: 'Pip dodges the swinging bronze pendulum!', scenery: 'gravity_chamber', prop: 'alarm_light' },
      { titleVi: 'Phòng 3: Xưởng Ý Tưởng Xấu', titleEn: 'Room 3: Bad Ideas Anvil Factory', captionVi: 'Brik đỡ đòn đe sắt rơi rầm rầm!', captionEn: 'Brik tanks the falling iron anvils!', scenery: 'concrete_vault', prop: 'hammer' },
      { titleVi: 'Phòng 4: Lò Hơi Cơn Giận', titleEn: 'Room 4: Anger Steam Boiler', captionVi: 'Áp suất nổ tung khi Vex tức giận!', captionEn: 'Pressure pipes blow as Vex fumes!', scenery: 'furnace_boiler', prop: 'mini_sun' },
      { titleVi: 'Phòng 5: Cỗ Máy Bánh Răng Đồng', titleEn: 'Room 5: Steampunk Bronze Gears', captionVi: 'Nhảy điệu nghệ trên bánh răng xoay!', captionEn: 'Rhythm-hopping giant bronze gears!', scenery: 'laser_lab', prop: 'trap' },
      { titleVi: 'Phòng 6: Thư Viện Ký Ức Polaroid', titleEn: 'Room 6: Polaroid Memory Library', captionVi: 'Lộ bức ảnh kỷ niệm Vex chụp cùng Pip!', captionEn: 'Secret Polaroids of Vex & Pip revealed!', scenery: 'night_yard', prop: 'heart' },
      { titleVi: 'Phòng 7: Nhà Hát Giấc Mơ Nhung Đỏ', titleEn: 'Room 7: Velvet Dream Theater', captionVi: 'Sân khấu lâu đài bìa cứng cực hài!', captionEn: 'Cardboard castle stage dream gag!', scenery: 'sunny_village', prop: 'birthday_cake' },
      { titleVi: 'Phòng 8: Ánh Đèn Sợ Hãi', titleEn: 'Room 8: Spotlight Fear Vault', captionVi: 'Pip trốn thùng gỗ lừa đèn quét!', captionEn: 'Pip hides in a crate from spotlights!', scenery: 'gravity_chamber', prop: 'wooden_crate' },
      { titleVi: 'Phòng 9: Kho Két Sắt Bí Mật', titleEn: 'Room 9: Golden Secret Safe-Boxes', captionVi: '16 tủ vàng giấu toàn Star-Donut!', captionEn: '16 golden safes packed with Star-Donuts!', scenery: 'treasure_vault', prop: 'star_donut' },
      { titleVi: 'Phòng 10: Bảng Phấn Kế Hoạch Tối Mật', titleEn: 'Room 10: Master Trap Blueprint', captionVi: 'Pip vẽ thêm râu lên sơ đồ của Vex!', captionEn: 'Pip doodles on Vex’s master chalkboard!', scenery: 'laser_lab', prop: 'security_camera' },
      { titleVi: 'Phòng 12: Chiếm Ghế Điều Khiển Vex!', titleEn: 'Room 12: Hijacking the Control Throne!', captionVi: 'Pip bấm nút bắt Vex nhảy disco 70 giây!', captionEn: 'Pip takes the throne and makes Vex dance!', scenery: 'neon_cyber_city', prop: 'heart' },
    ],
  },
  {
    id: 'bp_center_of_earth_odyssey',
    templateId: 'T9_LongStoryAdventureMovie',
    defaultFormat: '16:9',
    naturalDurationSec: 503,
    pacingCurve: 'standard',
    twistId: 'moon_overshoot_cactus',
    matchPatterns: [
      /\b(tam trai dat|loi trai dat|center of the earth|earth core|6371|6,371|chon.*dat|buried|cay dau than|beanstalk|hang kim cuong|diamond cave|dia tang|bong ngo dung nham)\b/,
    ],
    hookVi: 'CHÔN SÂU 6.371 KM XUỐNG TÂM TRÁI ĐẤT!',
    hookEn: '6,371 KM TO EARTH CORE!',
    titleVi: 'Chôn Sâu Ở Tâm Trái Đất — Hành Trình 6.371 km Lên Mặt Trăng',
    titleEn: 'Buried at the CENTER of the EARTH — 6,371 km Odyssey',
    scenerySequence: ['sunny_village', 'ancient_temple', 'treasure_vault', 'volcano_lava', 'ocean_harbor', 'furnace_boiler', 'deep_space_glass'],
    beatSeeds: [
      { titleVi: 'Xưởng Gạch & Máy Khoan Khổng Lồ', titleEn: 'Backyard Blueprint & Mega Drill', captionVi: 'Vex vạch sơ đồ chôn Pip xuống lòng đất!', captionEn: 'Vex draws a blueprint to bury Pip deep!', scenery: 'sunny_village', prop: 'wooden_crate' },
      { titleVi: 'Địa Tầng Sâu & Hóa Thạch Khủng Long', titleEn: 'Dark Cavern & Giant Fossil Skeleton', captionVi: 'Pip trượt qua xương T-Rex khổng lồ!', captionEn: 'Pip slides through a giant T-Rex fossil!', scenery: 'ancient_temple', prop: 'parachute' },
      { titleVi: 'Hang Kim Cương Xanh Phát Sáng', titleEn: 'Sparkling Diamond Crystal Cave', captionVi: 'Hang pha lê rực rỡ phản chiếu ánh sáng!', captionEn: 'Dazzling crystal gems light the abyss!', scenery: 'treasure_vault', prop: 'star_donut' },
      { titleVi: 'Trần Dung Nham & Bỏng Ngô Nóng Bỏng', titleEn: 'Magma Ceiling & Lava Popcorn Gag', captionVi: 'Nhiệt độ 3.000°C làm nổ bắp rang bơ!', captionEn: '3,000°C magma pops a hilarious popcorn feast!', scenery: 'volcano_lava', prop: 'mini_sun' },
      { titleVi: 'Đại Dương Ngầm Bí Ẩn Dưới Lòng Đất', titleEn: 'Hidden Subterranean Inner Ocean', captionVi: 'Pip lướt sóng giữa biển ngầm phát sáng!', captionEn: 'Pip surfs the glowing subterranean sea!', scenery: 'ocean_harbor', prop: 'earth_globe' },
      { titleVi: 'Lõi Tinh Thể 6.371 km & Đua Tên Lửa', titleEn: '6,371 km Golden Core & Rocket Race', captionVi: 'Mạch phun lõi vàng phóng Pip vút lên!', captionEn: 'Golden core geyser blasts Pip skyward!', scenery: 'furnace_boiler', prop: 'missile' },
      { titleVi: 'Vọt Lố Mặt Trăng & Cây Đậu Thần Về Nhà', titleEn: 'Moon Overshoot & Emerald Beanstalk Home', captionVi: 'Trượt dây đậu thần về nhà — Vex hóa xương rồng!', captionEn: 'Beanstalk slide home — Vex potted as cactus!', scenery: 'deep_space_glass', prop: 'earth_globe' },
    ],
  },
  {
    id: 'bp_100_traps_10_biomes',
    templateId: 'T7_Long100DoorsEscape',
    defaultFormat: '16:9',
    naturalDurationSec: 738,
    pacingCurve: 'standard',
    twistId: 'brik_disguise_sign_flip',
    matchPatterns: [
      /\b(100 bay|100 traps|100 cua|100 doors|10 vung dat|10 biomes|mecha dino|copy x2|thap bao mat|12 tang)\b/,
    ],
    hookVi: '100 CỬA BẪY · 10 VÙNG ĐẤT SINH TỬ!',
    hookEn: '100 TRAPS · 10 BIOMES · 10 LIVES!',
    titleVi: 'Vượt 100 Cửa Bẫy Qua 10 Vùng Đất — Tháp Siêu Bảo Mật Của Vex',
    titleEn: "100 Levels of Vex's Traps Across 10 Biomes!",
    scenerySequence: ['concrete_vault', 'sunny_village', 'antarctica_ice', 'volcano_lava', 'laser_lab', 'desert_pyramids', 'ocean_harbor', 'neon_cyber_city', 'deep_space_glass', 'treasure_vault'],
    beatSeeds: [
      { titleVi: 'Mở Màn: 100 Cửa Bẫy & 10 Mạng Sống', titleEn: 'Cold Open: 100 Traps, 10 Lives', captionVi: 'Vex kích hoạt tòa tháp 100 cửa 10 màu!', captionEn: 'Vex activates the 10-biome 100-trap tower!', scenery: 'concrete_vault', prop: 'alarm_light' },
      { titleVi: 'Vùng 1: Rừng Cưa Xích Tốc Độ (Lv 1–10)', titleEn: 'World 1: Forest Sawblades (Lv 1–10)', captionVi: 'Pip bật nhảy siêu nhịp qua lưỡi cưa!', captionEn: 'Pip rhythm-hops over spinning forest saws!', scenery: 'sunny_village', prop: 'trap' },
      { titleVi: 'Vùng 2: Đỉnh Băng Tuyết Lở (Lv 11–20)', titleEn: 'World 2: Glacier Avalanche Peaks (Lv 11–20)', captionVi: 'Trượt tuyết vượt quả cầu băng khổng lồ!', captionEn: 'Gliding past giant glacial wrecking balls!', scenery: 'antarctica_ice', prop: 'parachute' },
      { titleVi: 'Vùng 3: Hang Dung Nham Rực Cháy (Lv 21–30)', titleEn: 'World 3: Molten Lava Caves (Lv 21–30)', captionVi: 'Canh nhịp cột lửa phun cực chuẩn!', captionEn: 'Perfectly timing blazing magma jets!', scenery: 'volcano_lava', prop: 'mini_sun' },
      { titleVi: 'Vùng 4: Nhà Máy Máy Ép Thép (Lv 31–40)', titleEn: 'World 4: Steel Crusher Factory (Lv 31–40)', captionVi: 'Brik chống đỡ máy ép thủy lực!', captionEn: 'Brik wedges the 1000-ton hydraulic crusher!', scenery: 'furnace_boiler', prop: 'hammer' },
      { titleVi: 'Vùng 5: Phòng Thí Nghiệm COPY x2 (Lv 41–50)', titleEn: "World 5: Vex's COPY x2 Lab (Lv 41–50)", captionVi: 'Máy photocopy nhân bản Brik rối loạn!', captionEn: 'Photocopier multiplies Brik into total chaos!', scenery: 'laser_lab', prop: 'laser_beam' },
      { titleVi: 'Vùng 6: Lăng Mộ Sa Mạc Mecha-Dino (Lv 51–60)', titleEn: 'World 6: Desert Mecha-Dino Tomb (Lv 51–60)', captionVi: 'NEW RECORD! Né hàm khủng long thép!', captionEn: 'NEW RECORD! Dodging Vex’s Mecha T-Rex!', scenery: 'desert_pyramids', prop: 'bomb' },
      { titleVi: 'Vùng 7: Rãnh Đại Dương Tàu Ngầm (Lv 61–70)', titleEn: 'World 7: Abyssal Sub Trench (Lv 61–70)', captionVi: 'Bơi né càng gắp tàu ngầm mắt Vex!', captionEn: 'Slipping past Vex’s claw submarine!', scenery: 'ocean_harbor', prop: 'wooden_crate' },
      { titleVi: 'Vùng 8: Thành Phố Cần Cẩu Nam Châm (Lv 71–80)', titleEn: 'World 8: Magnet Crane Cyber City (Lv 71–80)', captionVi: 'Lộn ngược trần nhà đảo trọng lực!', captionEn: 'Ceiling-running under giant U-magnets!', scenery: 'neon_cyber_city', prop: 'security_camera' },
      { titleVi: 'Vùng 9: Trạm Không Gian Không Trọng Lực (Lv 81–90)', titleEn: 'World 9: Zero-G Space Station (Lv 81–90)', captionVi: 'Nhảy qua mưa thiên thạch & tia quét!', captionEn: 'Zero-G dashes through orbital lasers!', scenery: 'deep_space_glass', prop: 'missile' },
      { titleVi: 'Cửa 100: Tia Laser Bật Ngược & Kho Báu!', titleEn: 'Level 100: Final Laser Ricochet & Vault!', captionVi: 'Tia laser bật ngược trúng Vex — Pip thắng!', captionEn: 'Level 100 laser ricochets right back at Vex!', scenery: 'treasure_vault', prop: 'vault_door' },
    ],
  },
  {
    id: 'bp_eats_every_star_treat',
    templateId: 'T6_LongSizeComparison',
    defaultFormat: '16:9',
    naturalDurationSec: 491,
    pacingCurve: 'standard',
    twistId: 'cosmic_tiny_anticlimax',
    matchPatterns: [
      /\b(an moi|an ca|eat every|eat everything|mon ngon|food|picnic|ho giun|wormhole|kich thuoc|size comparison|vo cuc|infinity)\b/,
    ],
    hookVi: 'MỖI MIẾNG ĂN TO GẤP ĐÔI TỚI VÔ CỰC!',
    hookEn: 'EVERY BITE = 2X BIGGER TO INFINITY!',
    titleVi: 'Pip Ăn Mọi Món Ngon Vũ Trụ — Từ Chiếc Bánh Đến Vô Cực!',
    titleEn: 'Pip Eats EVERY Cosmic Treat — Picnic to Absolute Infinity!',
    scenerySequence: ['sunny_village', 'ocean_harbor', 'neon_cyber_city', 'deep_space_glass'],
    beatSeeds: [
      { titleVi: 'Khăn Picnic Kẻ Ô: Star-Donut 10g', titleEn: 'Checkered Picnic: 10g Star-Donut', captionVi: 'Vex định nhồi cho Pip nổ tung!', captionEn: 'Vex plots to feed Pip till he pops!', scenery: 'sunny_village', prop: 'star_donut' },
      { titleVi: 'Bữa Tiệc Ớt Siêu Cay (Gag Khạc Lửa)', titleEn: 'Mega Chili Pepper (Orange Spice Gag)', captionVi: 'Pip phun cầu vồng lửa đốt trụi râu Vex!', captionEn: 'Spicy blast roasts Vex in VEX CAM!', scenery: 'volcano_lava', prop: 'birthday_cake' },
      { titleVi: 'Xe Tải Kem & Tàu Hỏa Sô-Cô-La', titleEn: 'Sundae Truck & Chocolate Express Train', captionVi: 'Camera zoom-out khắp nông trại & đường ray!', captionEn: 'Camera zooms out across farm and train tracks!', scenery: 'neon_cyber_city', prop: 'wooden_crate' },
      { titleVi: 'Cổng Không Gian & Đại Tiệc Thiên Hà', titleEn: 'Wormhole Buffet & Galaxy Feast', captionVi: 'Pip nuốt gọn cả hành tinh & dải ngân hà!', captionEn: 'Pip gulps whole planets and galaxies!', scenery: 'deep_space_glass', prop: 'earth_globe' },
      { titleVi: 'Cú Twist: 1 Vụn Bánh Cuối Cùng!', titleEn: 'Finale Twist: 1 Tiny Final Crumb!', captionVi: '1 vụn bánh nhỏ làm Pip nấc cụt sóng cầu vồng!', captionEn: 'One tiny crumb triggers a rainbow hiccup shockwave!', scenery: 'treasure_vault', prop: 'star_donut' },
    ],
  },
  {
    id: 'bp_how_deep_ocean_to_core',
    templateId: 'T4_Long10LivesGauntlet',
    defaultFormat: '16:9',
    naturalDurationSec: 487,
    pacingCurve: 'standard',
    twistId: 'moon_overshoot_cactus',
    matchPatterns: [
      /\b(lan sau|dai duong|how deep|ocean.*core|abyss|tau ngam|submarine|mariana|challenger deep|san ho|xac tau|10935|10,935)\b/,
    ],
    hookVi: 'LẶN SÂU TỪ 40 M TỚI 6.371 KM!',
    hookEn: '40 M TO 6,371 KM ABYSS!',
    titleVi: 'Lặn Sâu Tới Đâu? Từ Rạn San Hô 40m Đến Lõi Trái Đất 6.371 km',
    titleEn: 'How DEEP Can Pip Go? 40 m Reef to 6,371 km Core (10 Lives)',
    scenerySequence: ['ocean_harbor', 'night_yard', 'ancient_temple', 'treasure_vault', 'volcano_lava', 'furnace_boiler'],
    beatSeeds: [
      { titleVi: '0 m: Tàu Ngầm Mắt Kính Vex Tóm Pip', titleEn: '0 m: Vex’s Eye-Porthole Sub Captures Pip', captionVi: 'Vex khóa càng gắp kéo Pip xuống biển!', captionEn: 'Vex’s claw sub drags Pip beneath the waves!', scenery: 'ocean_harbor', prop: 'security_camera', statLabel: '1 ATM · 24°C' },
      { titleVi: '40 m: Rạn San Hô & Cá Mập Tuần Tra', titleEn: '40 m: Coral Reef & Patrol Sharks', captionVi: 'Ánh sáng xanh ngọc và san hô rực rỡ!', captionEn: 'Bright cyan reef with dodging sharks!', scenery: 'ocean_harbor', prop: 'trap', statLabel: '5 ATM · 18°C' },
      { titleVi: '200 m: Vùng Chạng Vạng Sứa Phát Quang', titleEn: '200 m: Twilight Bioluminescent Jellyfish', captionVi: 'Đèn phát sáng tím lung linh dưới biển sâu!', captionEn: 'Purple twilight zone with glowing jellyfish!', scenery: 'gravity_chamber', prop: 'laser_beam', statLabel: '21 ATM · 8°C' },
      { titleVi: '3.800 m: Xác Tàu Đắm Đêm Đen Kịt', titleEn: '3,800 m: Pitch-Black Sunken Liner', captionVi: 'Pip tự phát sáng rọi đường qua xác tàu!', captionEn: 'Pip’s mint glow illuminates the sunken liner!', scenery: 'night_yard', prop: 'wooden_crate', statLabel: '381 ATM · 2°C' },
      { titleVi: '10.935 m: Vực Mariana — Biến Hình Mũi Khoan!', titleEn: '10,935 m: Challenger Deep Drill Morph!', captionVi: 'Tàu ngầm hóa mũi khoan xuyên đáy đại dương!', captionEn: 'Submarine morphs a giant drill at the trench!', scenery: 'ancient_temple', prop: 'hammer', statLabel: '1,100 ATM · 1°C' },
      { titleVi: '150 km: Tầng Kim Cương Áp Suất Khổng Lồ', titleEn: '150 km: Crushing Diamond Stratum', captionVi: 'Áp suất nghiền nát nhưng Pip vẫn nhảy bon bon!', captionEn: 'Diamond crystals glitter under insane pressure!', scenery: 'treasure_vault', prop: 'padlock', statLabel: '50,000 ATM · 1,200°C' },
      { titleVi: '2.900 km: Manti Sắt Lỏng & Dung Nham', titleEn: '2,900 km: Liquid Iron Outer Mantle', captionVi: 'Tàu Vex quá nhiệt bốc khói nghi ngút!', captionEn: 'Vex’s hull overheats in molten iron currents!', scenery: 'volcano_lava', prop: 'mini_sun', statLabel: '1.4M ATM · 4,100°C' },
      { titleVi: '6.371 km: Lõi Vàng & Vòi Phun Phóng Lên Bờ!', titleEn: '6,371 km: Golden Core Geyser Rocket!', captionVi: 'Vòi phun núi lửa hất Vex bay thẳng ra đảo!', captionEn: 'Volcanic geyser rockets Pip back to sunny harbor!', scenery: 'furnace_boiler', prop: 'missile', statLabel: '3.6M ATM · 5,500°C' },
    ],
  },
  {
    id: 'bp_cosmic_theme_park_20_rides',
    templateId: 'T4_Long10LivesGauntlet',
    defaultFormat: '16:9',
    naturalDurationSec: 534,
    pacingCurve: 'standard',
    twistId: 'villain_bonus_level',
    matchPatterns: [
      /\b(cong vien|theme park|tau luon|roller coaster|rollercoaster|du quay|20 tro|20 rides|sao tho|saturn|ngua nhun)\b/,
    ],
    hookVi: '20 TÀU LƯỢN TỪ ĐU QUAY ĐẾN VŨ TRỤ!',
    hookEn: '20 RIDES TO END OF UNIVERSE!',
    titleVi: 'Chơi Mọi Tàu Lượn Công Viên — Từ Đu Quay Đến Tận Cùng Vũ Trụ!',
    titleEn: 'Riding EVERY Theme Park Ride — Carousel to Whole Universe!',
    scenerySequence: ['deep_space_glass', 'sunny_village', 'ocean_harbor', 'antarctica_ice', 'neon_cyber_city', 'sunny_village'],
    beatSeeds: [
      { titleVi: 'Flash-Forward: Tàu Lượn Tận Cùng Vũ Trụ', titleEn: 'Flash-Forward: End-of-Universe Coaster', captionVi: '20 trò siêu tốc với 10 mạng sinh tử!', captionEn: '20 escalating rides with 10 lives!', scenery: 'deep_space_glass', prop: 'earth_globe', statLabel: 'LIGHTSPEED' },
      { titleVi: 'Trò 1–4: Đu Quay, Tách Trà & Xe Đụng', titleEn: 'Rides 1–4: Carousel, Teacups & Bumper Cars', captionVi: 'Khởi động nhẹ nhàng tại công viên nắng đẹp!', captionEn: 'Warming up in the sunny cartoon park!', scenery: 'sunny_village', prop: 'star_donut', statLabel: '18 km/h' },
      { titleVi: 'Trò 5–9: Thuyền Hải Tặc & Tháp Rơi Tự Do', titleEn: 'Rides 5–9: Pirate Ship & Drop Tower', captionVi: 'Rơi thẳng đứng khiến Vex rớt tim ra ngoài!', captionEn: 'Freefall drop leaves Vex terrified!', scenery: 'ocean_harbor', prop: 'parachute', statLabel: '125 km/h' },
      { titleVi: 'Trò 10–13: Tàu Lượn 14 Vòng & Đỉnh Everest', titleEn: 'Rides 10–13: 14-Loop Coaster & Everest Track', captionVi: 'Lao vun vút xuyên đỉnh núi tuyết Nam Cực!', captionEn: 'Blasting through icy Everest mega-loops!', scenery: 'antarctica_ice', prop: 'missile', statLabel: '640 km/h' },
      { titleVi: 'Trò 14–17: Trạm Không Gian & Vòng Mặt Trời', titleEn: 'Rides 14–17: Space Station & Solar Loops', captionVi: 'Kính lúp phóng mặt bắt trọn biểu cảm Vex!', captionEn: 'Dual face-magnifiers track Pip & Vex in orbit!', scenery: 'volcano_lava', prop: 'mini_sun', statLabel: '42,000 km/h' },
      { titleVi: 'Trò 18–20: Vành Đai Sao Thổ & Dải Ngân Hà', titleEn: 'Rides 18–20: Saturn Rings & Milky Way Track', captionVi: 'Tàu lượn bao trọn cả thiên hà phát sáng!', captionEn: 'Coaster loops around Saturn rings & Milky Way!', scenery: 'deep_space_glass', prop: 'earth_globe', statLabel: '100c WARP' },
      { titleVi: 'Màn Bonus 21: Vex Trên Ngựa Nhún 1 km/h!', titleEn: 'Bonus Ride 21: Vex on 1 km/h Spring Horse!', captionVi: 'Vex say xanh mặt trên con ngựa nhún bé xíu!', captionEn: 'Vex turns dizzy green on a coin-op spring horse!', scenery: 'sunny_village', prop: 'birthday_cake', statLabel: '1 km/h' },
    ],
  },
  {
    id: 'bp_armor_vs_63_weapons',
    templateId: 'T10_LongVsBossRush',
    defaultFormat: '16:9',
    naturalDurationSec: 486,
    pacingCurve: 'standard',
    twistId: 'cosmic_tiny_anticlimax',
    matchPatterns: [
      /\b(63 vu khi|63 weapons|thu giap|armor|long vu|feather|big bang|may ep|xe tang|ufo|giap thep)\b/,
    ],
    hookVi: 'GIÁP THÉP CHỊU 63 VŨ KHÍ ĐẾN BIG BANG!',
    hookEn: 'ARMOR VS 63 WEAPONS TO BIG BANG!',
    titleVi: 'Giáp Siêu Cứng Chịu 63 Vũ Khí? Từ Lông Vũ Đến Big Bang!',
    titleEn: "Can Pip's Mega-Armor Survive 63 Weapons? Feather to BIG BANG!",
    scenerySequence: ['concrete_vault', 'sunny_village', 'desert_pyramids', 'deep_space_glass', 'gravity_chamber'],
    beatSeeds: [
      { titleVi: 'Hồi 1: Xưởng Gạch (Lông Vũ → Máy Ép Thủy Lực)', titleEn: 'Act 1: The Garage (Feather to Hydraulic Press)', captionVi: 'Mảnh vỡ tích đầy sàn nhưng giáp không xước!', captionEn: 'Shards pile up — armor stays spotless!', scenery: 'concrete_vault', prop: 'hammer' },
      { titleVi: 'Hồi 2: Công Trường (Cần Cẩu Nam Châm & Xe Lu)', titleEn: 'Act 2: Construction Site (Magnet Crane & Roller)', captionVi: 'Xe lu & cần cẩu chữ U đều bật ngược!', captionEn: 'Steamroller & U-magnet bounce straight off!', scenery: 'sunny_village', prop: 'wooden_crate' },
      { titleVi: 'Hồi 3: Căn Cứ Hoàng Hôn (Xe Tăng & Tên Lửa)', titleEn: 'Act 3: Sunset Range (Tank, Jet & Mega Blast)', captionVi: 'Cột khói nấm khổng lồ giữa sa mạc!', captionEn: 'Giant desert shockwave barely scratches it!', scenery: 'desert_pyramids', prop: 'missile' },
      { titleVi: 'Hồi 4: Quỹ Đạo Trái Đất (UFO Vex Thả Mặt Trăng)', titleEn: 'Act 4: Earth Orbit (Vex UFO Drops the Moon)', captionVi: 'Vex lái đĩa bay thả nguyên Mặt Trăng!', captionEn: 'Vex’s UFO drops the entire Moon from orbit!', scenery: 'deep_space_glass', prop: 'earth_globe' },
      { titleVi: 'Hồi 5: Vụ Nổ BIG BANG — Nhưng Pip Vẫn Khỏe Re!', titleEn: 'Act 5: THE BIG BANG — "PIP IS FINE ^^"!', captionVi: 'Giáp cuối cùng cũng vỡ... nhưng Pip cười tươi!', captionEn: 'Armor finally shatters — Pip floats smiling!', scenery: 'gravity_chamber', prop: 'mini_sun' },
    ],
  },
  {
    id: 'bp_roguelite_40_boss_rush',
    templateId: 'T10_LongVsBossRush',
    defaultFormat: '16:9',
    naturalDurationSec: 497,
    pacingCurve: 'exponential_ramp',
    twistId: 'cosmic_tiny_anticlimax',
    matchPatterns: [
      /\b(40 boss|40 quai|40 mob|roguelite|cang thua cang manh|stronger every|nang cap giap|giap than nova|dai chien.*boss|boss rush)\b/,
    ],
    hookVi: 'CÀNG THUA CÀNG MẠNH — QUÉT SẠCH BOSS!',
    hookEn: 'STRONGER EVERY DEFEAT — BOSS RUSH!',
    titleVi: 'Đại Chiến Siêu Boss Roguelite — Càng Thua Càng Nâng Cấp Giáp Mạnh Hơn!',
    titleEn: 'Roguelite Boss Rush — Getting STRONGER Every Defeat!',
    scenerySequence: ['night_yard', 'concrete_vault', 'desert_pyramids', 'antarctica_ice', 'neon_cyber_city', 'volcano_lava', 'deep_space_glass'],
    beatSeeds: [
      { titleVi: 'Run 1: Tay Không & Giáp Đồng Khởi Đầu', titleEn: 'Run 1: No Gear -> Bronze Starter Armor', captionVi: 'Thua nhanh ở Boss đầu — mở khóa Giáp Đồng!', captionEn: 'Fast fail unlocks Bronze Starter Gear!', scenery: 'night_yard', prop: 'hammer' },
      { titleVi: 'Run 2: Giáp Vàng & Kiếm Chấn Động', titleEn: 'Run 2: Gold Armor & Shock Hammer', captionVi: 'BEST RECORD mới! Vượt qua Golem Bê Tông!', captionEn: 'NEW BEST! Smashing the Concrete Golem!', scenery: 'concrete_vault', prop: 'hammer' },
      { titleVi: 'Run 3: Giáp Thép & Khiên Sa Mạc', titleEn: 'Run 3: Steel Gear & Pharaoh Shield', captionVi: 'Đánh bại Vua Bão Cát ở Kim Tự Tháp!', captionEn: 'Defeating Pharaoh Dune at the Pyramids!', scenery: 'desert_pyramids', prop: 'wooden_crate' },
      { titleVi: 'Run 4: Giáp Titan & Tên Lửa Băng', titleEn: 'Run 4: Titanium Gear & Cryo Missiles', captionVi: 'Sức mạnh tăng x1.5 — hạ Quái Vật Băng Giá!', captionEn: 'Power x1.5 — shattering Frost Leviathan!', scenery: 'antarctica_ice', prop: 'missile' },
      { titleVi: 'Run 5: Giáp Plasma Thành Phố Neon', titleEn: 'Run 5: Plasma Gear & Hyper Laser', captionVi: 'Đấu súng laser nảy lửa với Mecha Sentinel!', captionEn: 'Laser showdown against Mecha Sentinel!', scenery: 'neon_cyber_city', prop: 'laser_beam' },
      { titleVi: 'Run 6: Giáp Obsidian Lõi Dung Nham', titleEn: 'Run 6: Obsidian Armor & Magma Bomb', captionVi: 'Suýt thắng toàn bộ — ngã sát nút ở Boss cuối!', captionEn: 'So close — buried at the final gate!', scenery: 'volcano_lava', prop: 'bomb' },
      { titleVi: 'Run Cuối: GIÁP THẦN NOVA — "VEX LÀ KẺ TIẾP THEO!"', titleEn: 'Final Run: NOVA GOD ARMOR — "VEX IS NEXT!"', captionVi: 'Quét sạch toàn bộ 40 Quái Thú — gọi tên Vex!', captionEn: 'Sweeping all bosses — teaser: VEX IS NEXT!', scenery: 'deep_space_glass', prop: 'mini_sun' },
    ],
  },
  {
    id: 'bp_invincible_4min_duel',
    templateId: 'T4_Long10LivesGauntlet',
    defaultFormat: '16:9',
    naturalDurationSec: 258,
    pacingCurve: 'standard',
    twistId: 'cosmic_tiny_anticlimax',
    matchPatterns: [
      /\b(bat tu|invincible|100 hp|99 hp|muoi|mosquito|9 thu thach|1 ty von|billion volts)\b/,
    ],
    hookVi: 'PIP CÓ BẤT TỬ KHÔNG? (100 VS 100 HP)',
    hookEn: 'IS PIP INVINCIBLE? (100 VS 100 HP)',
    titleVi: 'Pip Có Thực Sự Bất Tử? 9 Thử Thách Hủy Diệt & Cú Twist 99 HP',
    titleEn: 'Is Pip INVINCIBLE? 9 Impossible Tests & 99 HP Twist',
    scenerySequence: ['concrete_vault', 'ocean_harbor', 'volcano_lava', 'deep_space_glass', 'sunny_village'],
    beatSeeds: [
      { titleVi: 'Thử 1–2: Kim Khâu & Búa Tạ 100 Tấn', titleEn: 'Tests 1–2: Pin & 100-Ton Drop Hammer', captionVi: 'PIP 100/100 HP — Búa tự gãy đôi!', captionEn: 'PIP 100/100 HP — Hammer snaps in half!', scenery: 'concrete_vault', prop: 'hammer', statLabel: '100 HP' },
      { titleVi: 'Thử 3–4: Máy Ép Thủy Lực & Mỏ Neo 11 km', titleEn: 'Tests 3–4: Hydraulic Press & 11 km Anchor', captionVi: 'Đóng dấu X đỏ thất bại liên tiếp!', captionEn: 'Red X checklist piles up on Vex!', scenery: 'ocean_harbor', prop: 'trap', statLabel: '100 HP' },
      { titleVi: 'Thử 5–6: 1 Tỷ Vôn & Miệng Núi Lửa', titleEn: 'Tests 5–6: Billion Volts & Molten Volcano', captionVi: 'Pip phát sáng rực rỡ nhưng không hề hấn!', captionEn: 'Pip glows neon bright without a scratch!', scenery: 'volcano_lava', prop: 'laser_beam', statLabel: '100 HP' },
      { titleVi: 'Thử 7–9: Thiên Thạch, Mặt Trời & Hố Đen', titleEn: 'Tests 7–9: Meteor, Mini-Sun & Black Hole', captionVi: 'Hố đen cũng nhả Pip ra còn nguyên 100 HP!', captionEn: 'Even the Black Hole spits Pip out at 100 HP!', scenery: 'deep_space_glass', prop: 'mini_sun', statLabel: '100 HP' },
      { titleVi: 'Thử Cuối: 1 Con Muỗi Tí Hon (99 HP) & Vex K.O.!', titleEn: 'Final Test: 1 Tiny Mosquito (99 HP) & Vex K.O.!', captionVi: '1 vết muỗi đốt tụt còn 99 HP — Vex vẫn K.O.!', captionEn: '1 tiny mosquito bite -> 99 HP while Vex gets K.O.!', scenery: 'sunny_village', prop: 'star_donut', statLabel: '99 HP!' },
    ],
  },
  {
    id: 'bp_evolution_tournament_12_tiers',
    templateId: 'T8_LongEvolutionTournament',
    defaultFormat: '16:9',
    naturalDurationSec: 335,
    pacingCurve: 'standard',
    twistId: 'villain_bonus_level',
    matchPatterns: [
      /\b(tien hoa|evolution|12 tier|dau truong|tournament|battle royale|vong loai|sinh ton|merge|cau kinh)\b/,
    ],
    hookVi: 'ĐẤU TRƯỜNG TIẾN HÓA 12 CẤP: AI VÔ ĐỊCH?!',
    hookEn: '12-TIER EVOLUTION ARENA: LAST BALL WINS!',
    titleVi: 'Đấu Trường Tiến Hóa 12 Cấp Độ & Sinh Tồn Battle Royale',
    titleEn: '12-Tier Ball Evolution & Survival Battle Tournament',
    scenerySequence: ['neon_cyber_city', 'ocean_harbor', 'desert_pyramids', 'antarctica_ice', 'volcano_lava', 'deep_space_glass'],
    beatSeeds: [
      { titleVi: 'Vòng 1: Vòng Bo Neon & Tiến Hóa Tier 1–3', titleEn: 'Round 1: Neon Ring & Tier 1–3 Merge', captionVi: 'Các đấu thủ hợp thể tăng cấp siêu nhanh!', captionEn: 'Contestants merge rapidly inside the neon ring!', scenery: 'neon_cyber_city', prop: 'star_donut' },
      { titleVi: 'Vòng 2: Cầu Kính Sinh Tử Trên Đại Dương', titleEn: 'Round 2: Ocean Glass Bridge Elimination', captionVi: 'Kính giả vỡ tan — một nửa đấu thủ rơi!', captionEn: 'Fake glass shatters — half the field drops!', scenery: 'ocean_harbor', prop: 'wooden_crate' },
      { titleVi: 'Vòng 3: Mưa Thiên Thạch Sa Mạc', titleEn: 'Round 3: Desert Meteor Storm', captionVi: 'Pip tiến hóa Tier 7 né sạch mưa lửa!', captionEn: 'Pip evolves to Tier 7 dodging meteors!', scenery: 'desert_pyramids', prop: 'bomb' },
      { titleVi: 'Vòng 4: Sàn Dung Nham & Đảo Băng', titleEn: 'Round 4: Molten Floor Is Lava', captionVi: 'Chỉ còn Top 4 trụ lại trên bệ đá!', captionEn: 'Only the Top 4 survive the rising lava!', scenery: 'volcano_lava', prop: 'mini_sun' },
      { titleVi: 'Vòng 5: Quét Laser Siêu Tốc', titleEn: 'Round 5: Hyper Laser Sweep', captionVi: 'Pip và Vex chính thức bước vào Chung Kết!', captionEn: 'Pip and Vex lock in the Grand Finale!', scenery: 'laser_lab', prop: 'laser_beam' },
      { titleVi: 'Chung Kết 1v1: Đỉnh Cao Tier 12 & Cúp Vô Địch!', titleEn: 'Grand 1v1 Duel: Tier 12 Champion Trophy!', captionVi: 'Pip đăng quang — Vex nhận giải ngựa nhún 1 km/h!', captionEn: 'Pip takes the crown — Vex gets 1 km/h spring horse!', scenery: 'deep_space_glass', prop: 'birthday_cake' },
    ],
  },
  {
    id: 'bp_shorts_viral_triad',
    templateId: 'T3_ShortsDrama3Part',
    defaultFormat: '9:16',
    naturalDurationSec: 46,
    pacingCurve: 'standard',
    twistId: 'brik_disguise_sign_flip',
    matchPatterns: [
      /\b(ra rieng|moved out|duoi ra khoi nha|kicked out|gac cong|bouncer|tiec|party|cai trang|disguise|part 1|part 2|phan 1|phan 2|chui vao bung|inside pip)\b/,
    ],
    hookVi: 'CẤM PIP VÀO TIỆC CỦA VEX!',
    hookEn: "NO PIPS ALLOWED AT VEX'S PARTY!",
    titleVi: 'Brik Gác Cổng Tiệc Của Vex — Cải Trang Thành Vex Lật Biển Báo!',
    titleEn: "NO PIPS ALLOWED at Vex's Party — Robot Brik Sign Reversal!",
    scenerySequence: ['night_yard', 'sunny_village', 'concrete_vault'],
    beatSeeds: [
      { titleVi: 'Cảnh 1: Biển "Cấm Pip" & Robot Brik Gác Cổng', titleEn: 'Beat 1: "NO PIPS ALLOWED" & Brik Bouncer', captionVi: 'Vex đặt biển cấm & giao Brik canh cửa!', captionEn: 'Vex posts the sign with Robot Brik on guard!', scenery: 'night_yard', prop: 'security_camera' },
      { titleVi: 'Cảnh 2: 3 Màn Cải Trang Bị Màn Hình LCD Quét Ra', titleEn: 'Beat 2: 3 Disguises Caught by Chest LCD', captionVi: 'Mũ, kính râm, thùng gỗ đều bị Brik báo đỏ!', captionEn: 'Hat, crate & mustache all trigger red X!', scenery: 'concrete_vault', prop: 'wooden_crate' },
      { titleVi: 'Cảnh 3: Pip Cải Trang Thành Chính Vex!', titleEn: 'Beat 3: Pip Disguises as Vex Himself!', captionVi: 'Brik quét ra 2 Vex — hệ thống quá tải!', captionEn: 'Brik scans TWO Vexes — logic circuits fry!', scenery: 'sunny_village', prop: 'alarm_light' },
      { titleVi: 'Cảnh 4: Đá Vex Thật Ra Ngoài & Lật Biển Báo!', titleEn: 'Beat 4: Real Vex Kicked Out — Sign Flips!', captionVi: 'Biển đổi thành "CẤM VEX" — PART 2?', captionEn: 'Sign flips to "NO VEXES ALLOWED" — PART 2?', scenery: 'night_yard', prop: 'birthday_cake' },
    ],
  },
];

export function matchHarvestedBlueprint(prompt: string): HarvestedStoryBlueprint | null {
  const folded = foldVietnamese(prompt);
  let best: HarvestedStoryBlueprint | null = null;
  let bestHits = 0;
  for (const bp of HARVESTED_STORY_BLUEPRINTS) {
    let hits = 0;
    for (const re of bp.matchPatterns) {
      if (re.test(folded)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = bp;
    }
  }
  return best;
}

export interface DirectorCompileRequest extends Omit<PromptDirectorRequest, 'durationSec' | 'format'> {
  durationSec?: number;
  durationRange?: DurationRange;
  format?: VideoFormat;
}

export interface PromptDirectorChapterPreview {
  index: number;
  timeSec: number;
  timestamp: string;
  title: string;
  scenery?: SceneryTheme;
}

export interface PromptDirectorSummary {
  templateId: TemplateId;
  durationSec: number;
  formattedDuration: string;
  fps: 30 | 60;
  language: 'vi' | 'en';
  estimatedChapters: number;
  sceneries: SceneryTheme[];
  chapters: PromptDirectorChapterPreview[];
  blueprintId?: string;
  twistId?: TwistEngineId;
}

export interface PromptDirectorResult {
  config: EpisodeConfig;
  summary: PromptDirectorSummary;
}

export type StoryPhase =
  | 'cold_open_hook'
  | 'rising_obstacle'
  | 'midpoint_gag_cctv'
  | 'penultimate_twist'
  | 'climax_reveal';

export interface StoryPhaseBlueprint {
  phase: StoryPhase;
  actPrefixVi: readonly string[];
  actPrefixEn: readonly string[];
  openingAction: T9StoryBeat['action'];
  conflictAction: T9StoryBeat['action'];
  counterAction: T9StoryBeat['action'];
  payoffAction: T9StoryBeat['action'];
  bgmMood: BgmMood;
  cameraPeakZoom: number;
  shakeIntensity: number;
}

export const STORY_ARC_BLUEPRINTS: Readonly<Record<StoryPhase, StoryPhaseBlueprint>> = {
  cold_open_hook: {
    phase: 'cold_open_hook',
    actPrefixVi: ['Mở Màn Chấn Động', 'Cú Lừa Khởi Đầu', 'Bắt Đầu Hành Trình'],
    actPrefixEn: ['Cold Open Chaos', 'The Bait & Hook', 'Adventure Begins'],
    openingAction: 'travel',
    conflictAction: 'sneak',
    counterAction: 'trap_dodge',
    payoffAction: 'chase',
    bgmMood: 'playful',
    cameraPeakZoom: 1.12,
    shakeIntensity: 6,
  },
  rising_obstacle: {
    phase: 'rising_obstacle',
    actPrefixVi: ['Bẫy Liên Hoàn Tại', 'Cuộc Rượt Đuổi Ở', 'Đột Kích Xuyên', 'Màn Cải Trang Tại'],
    actPrefixEn: ['Trap Gauntlet at', 'High-Speed Chase in', 'Sneak Raid Through', 'Disguise Hijinks at'],
    openingAction: 'sneak',
    conflictAction: 'trap_dodge',
    counterAction: 'disguise',
    payoffAction: 'travel',
    bgmMood: 'scheming',
    cameraPeakZoom: 1.15,
    shakeIntensity: 8,
  },
  midpoint_gag_cctv: {
    phase: 'midpoint_gag_cctv',
    actPrefixVi: ['Pha Thoát Hiểm Hài Hước Ở', 'Gậy Ông Đập Lưng Ông Tại', 'Camera Bắt Trọn Cú Lừa Ở'],
    actPrefixEn: ['Hilarious Near-Miss at', 'CCTV Panic Backfire in', 'Accidental Genius Gag at'],
    openingAction: 'disguise',
    conflictAction: 'argument',
    counterAction: 'teamwork',
    payoffAction: 'celebrate',
    bgmMood: 'playful',
    cameraPeakZoom: 1.2,
    shakeIntensity: 10,
  },
  penultimate_twist: {
    phase: 'penultimate_twist',
    actPrefixVi: ['Cú Lật Kèo Nguy Hiểm Tại', 'Siêu Bẫy Khẩn Cấp Ở', 'Bức Tường Cuối Cùng Tại'],
    actPrefixEn: ['Darkest Hour Trap at', 'Emergency Overdrive in', 'The Impossible Wall at'],
    openingAction: 'chase',
    conflictAction: 'climax_clash',
    counterAction: 'teamwork',
    payoffAction: 'trap_dodge',
    bgmMood: 'intense',
    cameraPeakZoom: 1.24,
    shakeIntensity: 13,
  },
  climax_reveal: {
    phase: 'climax_reveal',
    actPrefixVi: ['Đại Chiến Cuối & Kho Báu Bí Mật', 'Cao Trào Phản Đòn & Bí Mật Vỡ Lở'],
    actPrefixEn: ['Grand Climax & Secret Reveal', 'Ultimate Karma Showdown'],
    openingAction: 'sneak',
    conflictAction: 'climax_clash',
    counterAction: 'climax_clash',
    payoffAction: 'celebrate',
    bgmMood: 'karma',
    cameraPeakZoom: 1.26,
    shakeIntensity: 16,
  },
};

const SCENERY_META_MAP: ReadonlyMap<SceneryTheme, { labelVi: string; labelEn: string }> = new Map(
  SCENERY_THEME_CATALOG.map((item) => [item.id, { labelVi: item.labelVi, labelEn: item.labelEn }]),
);

const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const VI_WORD_RE =
  /\b(phut|cua|thap|tang|hanh trinh|phieu luu|cau chuyen|vong quanh|the gioi|dai chien|ket sat|dau truong|trum|nang cap|vu khi|bao mat|mang|sinh ton|kich thuoc|vu tru|sa mac|nui lua|nam cuc|kho bau|lang que|ben cang|me cung|quai vat|dot nhap|vung dat)\b/i;

export function foldVietnamese(raw: string): string {
  return raw
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function sanitizeOriginalIpText(raw: string): string {
  return raw
    .replace(/\bseedpit\b/gi, 'BallVerse')
    .replace(/\bseed\b/gi, 'Pip')
    .replace(/\bkevin\b/gi, 'Vex')
    .replace(/\bnokia\b/gi, 'Brik');
}

export function detectLanguageFromPrompt(prompt: string): 'vi' | 'en' {
  if (VI_DIACRITIC_RE.test(prompt)) return 'vi';
  if (VI_WORD_RE.test(foldVietnamese(prompt))) return 'vi';
  return 'en';
}

interface TemplateRule {
  templateId: TemplateId;
  strongFolded: RegExp[];
  softRaw: RegExp[];
  softFolded: RegExp[];
}

const TEMPLATE_DETECTION_RULES: readonly TemplateRule[] = [
  {
    templateId: 'T7_Long100DoorsEscape',
    strongFolded: [
      /\b\d+\s*(cua|doors?|tang|floors?|rooms?)\b/,
      /\b(cua bay|phong bay|thap bao mat|tang thap|vuot tang|vuot cua|trap tower|100 doors|escape tower|me cung)\b/,
    ],
    softRaw: [/\b(cửa|tầng|thoát hiểm|phòng bẫy)\b/u, /(?<!kim tự )\btháp\b/u],
    softFolded: [/\b(doors?|escape|maze|thoat hiem|trap room)\b/],
  },
  {
    templateId: 'T8_LongEvolutionTournament',
    strongFolded: [
      /\b(dau truong|battle royale|vong loai|loai tru|giai dau|tournament|elimination|glass bridge|cau kinh|squid)\b/,
    ],
    softRaw: [/\b(sinh tồn|tranh tài|vô địch)\b/u],
    softFolded: [/\b(sinh ton|arena|tranh tai|vo dich|champion|survival game)\b/],
  },
  {
    templateId: 'T10_LongVsBossRush',
    strongFolded: [
      /\b(boss rush|danh boss|dai chien.*boss|sieu boss|nang cap vu khi|boss fight|vs\s*\d*\s*boss)\b/,
    ],
    softRaw: [/\b(trùm|nâng cấp|chiến đấu|quái vật|vũ khí)\b/u],
    softFolded: [/\b(boss|nang cap|upgrade|chien dau|quai vat|vu khi|monster|titan)\b/],
  },
  {
    templateId: 'T5_Long12StagesHeist',
    strongFolded: [
      /\b(ket sat|dot nhap|heist|12 cap do|12 stages|12 levels|security vault|pha khoa|trom donut)\b/,
    ],
    softRaw: [/\b(bảo mật|trộm|két)\b/u],
    softFolded: [/\b(vault|bao mat|security|steal|camera)\b/],
  },
  {
    templateId: 'T4_Long10LivesGauntlet',
    strongFolded: [/\b(10 mang|10 lives|gauntlet|thu thach.*mang|hanh tinh.*trong luc|planet gravity)\b/],
    softRaw: [/\b(mạng|hành tinh|trọng lực)\b/u],
    softFolded: [/\b(lives|hanh tinh|trong luc|gravity|planet)\b/],
  },
  {
    templateId: 'T6_LongSizeComparison',
    strongFolded: [
      /\b(kich thuoc|size comparison|an ca the gioi|eat everything|vo cuc|infinity|nuot chung|tu nho den lon)\b/,
    ],
    softRaw: [/\b(kích thước|vô cực|đa vũ trụ)\b/u],
    softFolded: [/\b(size|khong lo hoa|micro|multiverse|da vu tru)\b/],
  },
  {
    templateId: 'T1_ShortsPhysicsNote',
    strongFolded: [/\b(physics note|grow on miss|long xoay|cage shatter|music bounce)\b/],
    softRaw: [/\b(nốt nhạc)\b/u],
    softFolded: [/\b(cage|not nhac|pentatonic)\b/],
  },
  {
    templateId: 'T2_ShortsMultiplier',
    strongFolded: [/\b(nhan doi|multiply|every hit|1,000,000|cat doi)\b/],
    softRaw: [],
    softFolded: [/\b(x2|x3|slice)\b/],
  },
  {
    templateId: 'T3_ShortsDrama3Part',
    strongFolded: [/\b(drama|part 1|part 2|part 3|phan 1|phan 2|phan 3|duoi ra khoi nha|kicked out)\b/],
    softRaw: [/\b(bi kịch)\b/u],
    softFolded: [/\b(bi kich|rainy street|moved out)\b/],
  },
];

export function detectTemplateFromPrompt(prompt: string): TemplateId {
  const lowerRaw = prompt.toLowerCase();
  const folded = foldVietnamese(prompt);
  let bestTemplate: TemplateId = 'T9_LongStoryAdventureMovie';
  let bestScore = 0;

  for (const rule of TEMPLATE_DETECTION_RULES) {
    let score = 0;
    for (const re of rule.strongFolded) {
      if (re.test(folded)) score += 5;
    }
    for (const re of rule.softRaw) {
      if (re.test(lowerRaw)) score += 2;
    }
    for (const re of rule.softFolded) {
      if (re.test(folded)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTemplate = rule.templateId;
    }
  }

  // Narrative/adventure keywords reinforce T9 when competing with weak soft matches
  const storyBoost =
    /\b(hanh trinh|phieu luu|cau chuyen|phim|vong quanh the gioi|vung dat|adventure|story|movie|journey|world tour|odyssey)\b/.test(
      folded,
    )
      ? 4
      : 0;
  if (storyBoost >= bestScore) {
    return 'T9_LongStoryAdventureMovie';
  }

  return bestTemplate;
}

const SCENERY_KEYWORDS: ReadonlyArray<{ theme: SceneryTheme; rawPatterns: RegExp[]; foldedPatterns: RegExp[] }> = [
  {
    theme: 'sunny_village',
    rawPatterns: [/\b(làng quê|làng|ngôi nhà|cánh đồng|công viên)\b/u],
    foldedPatterns: [/\b(lang que|ngoi nha|dong co|cong vien|village|meadow|sunny|park|farm)\b/],
  },
  {
    theme: 'night_yard',
    rawPatterns: [/\b(đêm|trăng|sân vườn)\b/u],
    foldedPatterns: [/\b(ban dem|dem trang|san vuon|night|moon|yard|midnight)\b/],
  },
  {
    theme: 'desert_pyramids',
    rawPatterns: [/\b(sa mạc|kim tự tháp|ai cập)\b/u],
    foldedPatterns: [/\b(sa mac|kim tu thap|ai cap|desert|pyramid|egypt|dune|sand)\b/],
  },
  {
    theme: 'ocean_harbor',
    rawPatterns: [/\b(biển|đại dương|bến cảng|cảng|hòn đảo|đảo)\b/u],
    foldedPatterns: [/\b(bien|dai duong|ben cang|hon dao|ocean|sea|harbor|port|island|beach)\b/],
  },
  {
    theme: 'antarctica_ice',
    rawPatterns: [/\b(băng|tuyết|nam cực|bắc cực|đóng băng)\b/u],
    foldedPatterns: [/\b(bang gia|bang tuyet|nam cuc|bac cuc|dong bang|ice|snow|antarctica|glacier|frozen|arctic)\b/],
  },
  {
    theme: 'volcano_lava',
    rawPatterns: [/\b(núi lửa|dung nham|nham thạch)\b/u],
    foldedPatterns: [/\b(nui lua|dung nham|nham thach|hoa diem|volcano|lava|magma|molten|inferno)\b/],
  },
  {
    theme: 'neon_cyber_city',
    rawPatterns: [/\b(thành phố|tương lai|đô thị)\b/u],
    foldedPatterns: [/\b(thanh pho|cyber|tuong lai|neon|do thi|city|cyberpunk|future|metropolis|tokyo)\b/],
  },
  {
    theme: 'deep_space_glass',
    rawPatterns: [/\b(vũ trụ|không gian|thiên hà|ngân hà|ngôi sao|hành tinh)\b/u],
    foldedPatterns: [/\b(vu tru|khong gian|thien ha|ngan ha|ngoi sao|space|galaxy|cosmos|nebula|planet|starfield)\b/],
  },
  {
    theme: 'ancient_temple',
    rawPatterns: [/\b(đền|cổ đại|khu rừng|rừng|tàn tích)\b/u],
    foldedPatterns: [/\b(den co|den da|co dai|khu rung|tan tich|temple|ancient|jungle|ruins|forest)\b/],
  },
  {
    theme: 'laser_lab',
    rawPatterns: [/\b(phòng thí nghiệm|khoa học)\b/u],
    foldedPatterns: [/\b(phong thi nghiem|laser|khoa hoc|robot|lab|laboratory|tech|science)\b/],
  },
  {
    theme: 'gravity_chamber',
    rawPatterns: [/\b(trọng lực|không trọng lực)\b/u],
    foldedPatterns: [/\b(trong luc|khong trong luc|gravity|zero-g|anti-gravity|chamber)\b/],
  },
  {
    theme: 'furnace_boiler',
    rawPatterns: [/\b(lò lửa|lò hơi|nhà máy|áp suất)\b/u],
    foldedPatterns: [/\b(lo lua|lo hoi|nha may|ap suat|furnace|boiler|factory|fire pit|steam)\b/],
  },
  {
    theme: 'treasure_vault',
    rawPatterns: [/\b(kho báu|vàng|kim cương|châu báu)\b/u],
    foldedPatterns: [/\b(kho bau|kim cuong|chau bau|treasure|gold|diamond|gem|riches)\b/],
  },
  {
    theme: 'concrete_vault',
    rawPatterns: [/\b(hầm|két sắt|bê tông|nhà ngục|tầng tháp|tháp bảo mật)\b/u],
    foldedPatterns: [/\b(ket sat|be tong|nha nguc|vault|bunker|concrete|prison|security|tower|tang thap|thap bao mat|thap bay)\b/],
  },
];

const CURATED_ARCS: Readonly<Record<TemplateId, readonly SceneryTheme[]>> = {
  T1_ShortsPhysicsNote: ['neon_cyber_city', 'deep_space_glass', 'laser_lab'],
  T2_ShortsMultiplier: ['laser_lab', 'furnace_boiler', 'volcano_lava', 'deep_space_glass'],
  T3_ShortsDrama3Part: ['sunny_village', 'night_yard', 'ocean_harbor', 'treasure_vault'],
  T4_Long10LivesGauntlet: [
    'deep_space_glass',
    'desert_pyramids',
    'volcano_lava',
    'antarctica_ice',
    'gravity_chamber',
    'laser_lab',
    'furnace_boiler',
    'neon_cyber_city',
  ],
  T5_Long12StagesHeist: [
    'concrete_vault',
    'laser_lab',
    'gravity_chamber',
    'furnace_boiler',
    'neon_cyber_city',
    'ancient_temple',
    'antarctica_ice',
    'treasure_vault',
  ],
  T6_LongSizeComparison: [
    'sunny_village',
    'ocean_harbor',
    'neon_cyber_city',
    'volcano_lava',
    'deep_space_glass',
  ],
  T7_Long100DoorsEscape: [
    'concrete_vault',
    'laser_lab',
    'gravity_chamber',
    'furnace_boiler',
    'neon_cyber_city',
    'antarctica_ice',
    'ancient_temple',
    'volcano_lava',
    'deep_space_glass',
    'treasure_vault',
  ],
  T8_LongEvolutionTournament: [
    'neon_cyber_city',
    'ocean_harbor',
    'desert_pyramids',
    'antarctica_ice',
    'volcano_lava',
    'gravity_chamber',
    'laser_lab',
    'deep_space_glass',
  ],
  T9_LongStoryAdventureMovie: [
    'sunny_village',
    'ocean_harbor',
    'desert_pyramids',
    'ancient_temple',
    'antarctica_ice',
    'volcano_lava',
    'neon_cyber_city',
    'deep_space_glass',
    'laser_lab',
    'treasure_vault',
    'night_yard',
    'gravity_chamber',
    'furnace_boiler',
    'concrete_vault',
  ],
  T10_LongVsBossRush: [
    'night_yard',
    'ancient_temple',
    'desert_pyramids',
    'antarctica_ice',
    'furnace_boiler',
    'volcano_lava',
    'neon_cyber_city',
    'gravity_chamber',
    'laser_lab',
    'deep_space_glass',
    'treasure_vault',
  ],
};

export function extractSceneriesFromPrompt(
  prompt: string,
  targetCount: number,
  rng: SeededRandom,
  preferred?: SceneryTheme | 'auto',
  templateId: TemplateId = 'T9_LongStoryAdventureMovie',
): SceneryTheme[] {
  const lowerRaw = prompt.toLowerCase();
  const folded = foldVietnamese(prompt);
  const found: Array<{ theme: SceneryTheme; pos: number }> = [];

  for (const entry of SCENERY_KEYWORDS) {
    let earliest = Infinity;
    for (const re of entry.rawPatterns) {
      const m = re.exec(lowerRaw);
      if (m && m.index < earliest) {
        earliest = m.index;
      }
    }
    for (const re of entry.foldedPatterns) {
      const m = re.exec(folded);
      if (m && m.index < earliest) {
        earliest = m.index;
      }
    }
    if (earliest < Infinity) {
      found.push({ theme: entry.theme, pos: earliest });
    }
  }

  found.sort((a, b) => a.pos - b.pos);
  const ordered: SceneryTheme[] = [];

  if (preferred && preferred !== 'auto' && SCENERY_THEMES.includes(preferred)) {
    ordered.push(preferred);
  }
  for (const item of found) {
    if (!ordered.includes(item.theme)) {
      ordered.push(item.theme);
    }
  }

  const fallbackArc = CURATED_ARCS[templateId] ?? SCENERY_THEMES;
  const fillCandidates: SceneryTheme[] = [];
  for (const t of fallbackArc) {
    if (!ordered.includes(t)) fillCandidates.push(t);
  }
  for (const t of SCENERY_THEMES) {
    if (!ordered.includes(t) && !fillCandidates.includes(t)) fillCandidates.push(t);
  }

  if (fillCandidates.length > 2 && rng.chance(0.5)) {
    const swapIdx = rng.int(0, Math.min(3, fillCandidates.length - 1));
    const tmp = fillCandidates[0]!;
    fillCandidates[0] = fillCandidates[swapIdx]!;
    fillCandidates[swapIdx] = tmp;
  }

  const pool = [...ordered, ...fillCandidates];
  const result: SceneryTheme[] = [];
  for (let i = 0; i < Math.max(1, targetCount); i += 1) {
    let chosen: SceneryTheme;
    if (i < pool.length) {
      chosen = pool[i]!;
    } else {
      chosen = pool[i % pool.length]!;
    }
    const prev = result[result.length - 1];
    if (prev && chosen === prev) {
      chosen = pool[(pool.indexOf(chosen) + 1) % pool.length]!;
    }
    result.push(chosen);
  }
  return result;
}

function pickNonRepeatingScenery(
  desired: SceneryTheme,
  prev: SceneryTheme | undefined,
  fallbackPool: readonly SceneryTheme[],
): SceneryTheme {
  if (!prev || desired !== prev) return desired;
  for (const cand of fallbackPool) {
    if (cand !== prev) return cand;
  }
  return desired === 'deep_space_glass' ? 'treasure_vault' : 'deep_space_glass';
}

function extractExplicitSegmentCount(prompt: string): { count: number | null; labelTotal: number | null } {
  const folded = foldVietnamese(prompt);
  const re =
    /\b(\d{1,3})\s*(?:vung dat|tang thap|tang|cua|phong|boss|trum|vong|man|cap do|giai doan|chuong|hoi|acts?|chapters?|rooms?|doors?|floors?|stages?|levels?|rounds?|bosses|worlds?|biomes?|lands?)\b/i;
  const match = re.exec(folded);
  if (!match) return { count: null, labelTotal: null };
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n < 3) return { count: null, labelTotal: null };
  if (n <= 24) return { count: n, labelTotal: n };
  return { count: null, labelTotal: Math.min(999, n) };
}

function computeChapterCount(durationSec: number, minCount = 4, maxCount = 20): number {
  let target: number;
  if (durationSec <= 45) {
    target = 4;
  } else if (durationSec <= 90) {
    target = 5;
  } else if (durationSec <= 150) {
    target = 7;
  } else if (durationSec <= 220) {
    target = 9;
  } else if (durationSec <= 360) {
    target = Math.round(durationSec / 24);
  } else if (durationSec <= 540) {
    target = Math.round(durationSec / 28);
  } else {
    target = Math.round(durationSec / 34);
  }
  return Math.max(minCount, Math.min(maxCount, target));
}

function enforceZeroRoundMinute(sec: number, minSec: number, maxSec: number, rng: SeededRandom): number {
  let out = Math.max(minSec, Math.min(maxSec, Math.round(sec)));
  if (maxSec <= minSec) return out;
  // Zero-Round-Minute Law: real viral videos never land on :00 (and rarely :30)
  const needsNudge = out % 60 === 0 || (maxSec - minSec >= 24 && out % 30 === 0);
  if (needsNudge) {
    const offsets = [7, -9, 13, -11, 4, -6, 17, -14, 3, -3, 1, -1];
    const startIdx = rng.int(0, 5);
    for (let k = 0; k < offsets.length; k += 1) {
      const delta = offsets[(startIdx + k) % offsets.length]!;
      const cand = out + delta;
      if (cand >= minSec && cand <= maxSec && cand % 60 !== 0) {
        out = cand;
        break;
      }
    }
  }
  return out;
}

function resolveOrganicDuration(
  req: DirectorCompileRequest,
  explicitCount: number | null,
  blueprint: HarvestedStoryBlueprint | null,
  rng: SeededRandom,
): { durationSec: number; segmentCount: number } {
  if (req.durationRange) {
    const minSec = Math.max(15, Math.min(900, Math.round(req.durationRange.minSec)));
    const maxSec = Math.max(minSec, Math.min(900, Math.round(req.durationRange.maxSec)));

    // 1. If a harvested blueprint's natural duration lies inside [minSec, maxSec], gravitate organically around it
    let targetCenter = (minSec + maxSec) * 0.5;
    if (blueprint && blueprint.naturalDurationSec >= minSec && blueprint.naturalDurationSec <= maxSec) {
      targetCenter = blueprint.naturalDurationSec + rng.int(-14, 14);
    } else if (minSec >= 360 && maxSec >= 510 && maxSec <= 545) {
      // Mid-roll RPM sweet spot (8:02–8:54, median 8:09 = 489s)
      targetCenter = rng.int(482, Math.min(maxSec, 534));
    } else if (minSec >= 20 && maxSec <= 60) {
      // Viral Shorts sweet spot (median ~43s, 34s–54s)
      targetCenter = rng.int(Math.max(minSec, 34), Math.min(maxSec, 54));
    }

    const segmentCount = explicitCount ?? computeChapterCount(targetCenter, 4, 22);
    // Synthesize natural chapter lengths (Intro ~15-20s, Middle ~24-36s, Finale +35%)
    const avgTarget = targetCenter / Math.max(1, segmentCount);
    let rawSum = 0;
    for (let i = 0; i < segmentCount; i += 1) {
      const phaseFactor = i === 0 ? 0.65 : i === segmentCount - 1 ? 1.35 : rng.range(0.88, 1.14);
      rawSum += Math.max(4, Math.round(avgTarget * phaseFactor + rng.range(-2.2, 2.2)));
    }
    const naturalSec = enforceZeroRoundMinute(rawSum, minSec, maxSec, rng);
    return { durationSec: naturalSec, segmentCount };
  }

  const exactSec = Math.max(
    15,
    Math.min(900, Math.round(typeof req.durationSec === 'number' && Number.isFinite(req.durationSec) ? req.durationSec : 180)),
  );
  const segmentCount = explicitCount ?? computeChapterCount(exactSec, 4, 22);
  return { durationSec: exactSec, segmentCount };
}

function distributeOrganicDurations(
  totalSec: number,
  count: number,
  rng: SeededRandom,
  finaleBoost = 1.35,
  pacingCurve: PacingCurveKind = 'standard',
): number[] {
  if (count <= 1) return [totalSec];
  const weights: number[] = [];

  if (pacingCurve === 'exponential_ramp') {
    // Roguelite Boss Rush pacing: Run 1 fast fail -> Final Run epic sweep (17s -> 84s ratio)
    for (let i = 0; i < count; i += 1) {
      const t = i / Math.max(1, count - 1);
      const ramp = 0.48 + Math.pow(t, 1.35) * 1.2;
      weights.push(Math.max(0.38, ramp * rng.range(0.92, 1.08)));
    }
  } else if (pacingCurve === 'emotional_breather') {
    // Narrative Heist / Mind Palace pacing: action rooms crisp, Memory & Secret rooms + Finale expanded
    const memIdx = Math.floor(count * 0.58);
    const secIdx = Math.max(memIdx + 1, Math.floor(count * 0.8));
    for (let i = 0; i < count; i += 1) {
      let base = 0.92;
      if (i === 0) base = 0.76;
      else if (i === count - 1) base = Math.max(1.42, finaleBoost);
      else if (i === memIdx || i === secIdx) base = 1.38;
      weights.push(Math.max(0.5, base * rng.range(0.9, 1.1)));
    }
  } else {
    // Harvested 416-chapter standard ratio: Intro ~15-20s (0.62x), Middle ~24-36s (1.0x), Finale +35% (1.35x)
    const midpointIdx = Math.floor(count * 0.5);
    for (let i = 0; i < count; i += 1) {
      let base: number;
      if (i === 0) base = 0.64; // Snappy 15-20s cold open hook
      else if (i === count - 1) base = Math.max(1.35, finaleBoost); // +35% longer finale for twist payoff
      else if (i === midpointIdx) base = 1.1; // Midpoint gag + CCTV reaction beat
      else if (i === count - 2) base = 1.12; // Penultimate darkest-hour twist
      else base = 1.0;
      weights.push(Math.max(0.48, base * rng.range(0.88, 1.13)));
    }
  }

  const weightSum = weights.reduce((a, b) => a + b, 0);
  const durations = weights.map((w) => Math.max(3, Math.round((totalSec * w) / weightSum)));
  const sum = durations.reduce((a, b) => a + b, 0);
  const diff = totalSec - sum;
  durations[durations.length - 1] = Math.max(3, durations[durations.length - 1]! + diff);
  return durations;
}

function selectBlueprintBeat(
  blueprint: HarvestedStoryBlueprint | null,
  index: number,
  total: number,
): BlueprintBeatSeed | null {
  if (!blueprint || blueprint.beatSeeds.length === 0) return null;
  const seeds = blueprint.beatSeeds;
  if (index === 0) return seeds[0]!;
  if (index === total - 1) return seeds[seeds.length - 1]!;
  const maxMid = seeds.length - 2;
  if (maxMid < 1) return null;
  const mapIdx = (i: number): number =>
    Math.min(maxMid, Math.max(1, Math.round((i / Math.max(1, total - 1)) * (seeds.length - 1))));
  const seedIdx = mapIdx(index);
  if (index > 1 && mapIdx(index - 1) === seedIdx) {
    return null;
  }
  return seeds[seedIdx] ?? null;
}

function classifyStoryPhase(index: number, total: number): StoryPhase {
  if (index === 0) return 'cold_open_hook';
  if (index === total - 1) return 'climax_reveal';
  if (total >= 4 && index === total - 2) return 'penultimate_twist';
  if (total >= 5 && index === Math.floor(total * 0.5)) return 'midpoint_gag_cctv';
  return 'rising_obstacle';
}

function weatherForScenery(scenery: SceneryTheme, isFinale: boolean): WeatherType {
  if (isFinale) return 'confetti';
  switch (scenery) {
    case 'antarctica_ice':
      return 'snow';
    case 'night_yard':
    case 'deep_space_glass':
      return 'night_stars';
    case 'volcano_lava':
    case 'furnace_boiler':
      return 'storm';
    case 'ocean_harbor':
      return 'rain';
    default:
      return 'clear';
  }
}

function getSceneryLabel(scenery: SceneryTheme, lang: 'vi' | 'en'): string {
  const meta = SCENERY_META_MAP.get(scenery);
  if (!meta) return scenery.replace(/_/g, ' ');
  return lang === 'vi' ? meta.labelVi : meta.labelEn;
}

function extractShortPromptTopic(prompt: string, lang: 'vi' | 'en'): string {
  const cleaned = sanitizeOriginalIpText(prompt)
    .replace(/\s+/g, ' ')
    .replace(/^\d+\s*(?:phút|phut|min|mins|minutes?|giây|giay|sec|secs|s)\s*[:\-–—]?\s*/i, '')
    .trim();
  if (!cleaned) {
    return lang === 'vi' ? 'Cuộc Phiêu Lưu Huyền Thoại' : 'Epic BallVerse Adventure';
  }
  return cleaned.length > 64 ? `${cleaned.slice(0, 61).trim()}...` : cleaned;
}

function buildHookText(
  templateId: TemplateId,
  heroName: string,
  villainName: string,
  count: number,
  lang: 'vi' | 'en',
): string {
  const h = heroName.toUpperCase();
  const v = villainName.toUpperCase();
  let raw: string;
  if (lang === 'vi') {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        raw = `${h} VƯỢT ${count} CỬA BẪY CỦA ${v}!`;
        break;
      case 'T8_LongEvolutionTournament':
        raw = `ĐẤU TRƯỜNG SINH TỒN: AI VÔ ĐỊCH?!`;
        break;
      case 'T10_LongVsBossRush':
        raw = `${h} ĐẠI CHIẾN ${count} SIÊU BOSS!`;
        break;
      case 'T5_Long12StagesHeist':
        raw = `ĐỘT NHẬP KÉT SẮT ${count} LỚP CỦA ${v}!`;
        break;
      case 'T4_Long10LivesGauntlet':
        raw = `10 MẠNG SỐNG SÓT QUA ${count} MÀN!`;
        break;
      case 'T6_LongSizeComparison':
        raw = `${h} NUỐT CHỬNG CẢ VŨ TRỤ!`;
        break;
      case 'T1_ShortsPhysicsNote':
        raw = `${v} LỚN DẦN SAU MỖI CÚ NÉ!`;
        break;
      case 'T2_ShortsMultiplier':
        raw = `MỖI ĐÒN ĐÁNH NHÂN ĐÔI ${h}!`;
        break;
      case 'T3_ShortsDrama3Part':
        raw = `${v} ĐUỔI ${h} RA KHỎI NHÀ!`;
        break;
      default:
        raw = `${h} PHIÊU LƯU QUA ${count} VÙNG ĐẤT!`;
        break;
    }
  } else {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        raw = `${h} ESCAPES ${count} DEADLY DOORS!`;
        break;
      case 'T8_LongEvolutionTournament':
        raw = `SURVIVAL ARENA: LAST BALL WINS!`;
        break;
      case 'T10_LongVsBossRush':
        raw = `${h} VS ${count} MEGA BOSSES!`;
        break;
      case 'T5_Long12StagesHeist':
        raw = `BREAKING ${v}'S ${count}-STAGE VAULT!`;
        break;
      case 'T4_Long10LivesGauntlet':
        raw = `10 LIVES TO SURVIVE ${count} WORLDS!`;
        break;
      case 'T6_LongSizeComparison':
        raw = `${h} EATS EVERYTHING TO INFINITY!`;
        break;
      case 'T1_ShortsPhysicsNote':
        raw = `${v} GROWS EVERY SINGLE MISS!`;
        break;
      case 'T2_ShortsMultiplier':
        raw = `EVERY HIT MULTIPLIES ${h} x2!`;
        break;
      case 'T3_ShortsDrama3Part':
        raw = `${v} LOCKED ${h} OUTSIDE!`;
        break;
      default:
        raw = `${h}'S ${count}-WORLD EPIC MOVIE!`;
        break;
    }
  }
  return raw.length <= 40 ? raw : raw.slice(0, 39).trim();
}

function buildThumbnailConfig(
  templateId: TemplateId,
  count: number,
  lang: 'vi' | 'en',
): EpisodeConfig['thumbnail'] {
  const layoutMap: Record<TemplateId, ThumbnailLayout> = {
    T1_ShortsPhysicsNote: 'world_action',
    T2_ShortsMultiplier: 'split_panic',
    T3_ShortsDrama3Part: 'split_panic',
    T4_Long10LivesGauntlet: 'world_action',
    T5_Long12StagesHeist: 'vault_confrontation',
    T6_LongSizeComparison: 'world_action',
    T7_Long100DoorsEscape: 'vault_confrontation',
    T8_LongEvolutionTournament: 'split_panic',
    T9_LongStoryAdventureMovie: 'world_action',
    T10_LongVsBossRush: 'world_action',
  };

  const propMap: Record<TemplateId, PropId> = {
    T1_ShortsPhysicsNote: 'star_donut',
    T2_ShortsMultiplier: 'mini_sun',
    T3_ShortsDrama3Part: 'house',
    T4_Long10LivesGauntlet: 'earth_globe',
    T5_Long12StagesHeist: 'vault_door',
    T6_LongSizeComparison: 'earth_globe',
    T7_Long100DoorsEscape: 'vault_door',
    T8_LongEvolutionTournament: 'bomb',
    T9_LongStoryAdventureMovie: 'earth_globe',
    T10_LongVsBossRush: 'laser_beam',
  };

  let headline: string;
  if (lang === 'vi') {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        headline = `${count} CỬA BẪY!`;
        break;
      case 'T8_LongEvolutionTournament':
        headline = 'ĐẤU TRƯỜNG SINH TỒN!';
        break;
      case 'T10_LongVsBossRush':
        headline = `${count} SIÊU BOSS!`;
        break;
      case 'T5_Long12StagesHeist':
        headline = 'KÉT SẮT BÍ MẬT!';
        break;
      case 'T4_Long10LivesGauntlet':
        headline = '10 MẠNG SINH TỬ!';
        break;
      case 'T6_LongSizeComparison':
        headline = 'NUỐT VŨ TRỤ!';
        break;
      default:
        headline = `${count} VÙNG ĐẤT!`;
        break;
    }
  } else {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        headline = `${count} DEADLY DOORS!`;
        break;
      case 'T8_LongEvolutionTournament':
        headline = 'FINAL SURVIVOR!';
        break;
      case 'T10_LongVsBossRush':
        headline = `${count} MEGA BOSSES!`;
        break;
      case 'T5_Long12StagesHeist':
        headline = `${count} VAULT LEVELS!`;
        break;
      case 'T4_Long10LivesGauntlet':
        headline = '10 LIVES LEFT!';
        break;
      case 'T6_LongSizeComparison':
        headline = 'TO INFINITY!';
        break;
      default:
        headline = `${count} EPIC WORLDS!`;
        break;
    }
  }

  return {
    layout: layoutMap[templateId],
    headline,
    heroExpression: templateId === 'T10_LongVsBossRush' ? 'smug' : 'surprised',
    villainExpression: templateId === 'T8_LongEvolutionTournament' ? 'evil' : 'angry',
    accentProp: propMap[templateId],
  };
}

// === Template-Specific Multi-Minute Storyboard Builders ===

function buildT9StoryParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T9Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(
    durationSec,
    count,
    rng,
    1.35,
    blueprint?.pacingCurve ?? 'standard',
  );
  const transitions: SceneTransitionKind[] = ['iris_wipe', 'slide_pan', 'flash_cut', 'curtain_drop'];
  const propsPool: PropId[] = [
    'star_donut',
    'parachute',
    'wooden_crate',
    'earth_globe',
    'laser_beam',
    'padlock',
    'bomb',
    'vault_door',
    'mini_sun',
    'birthday_cake',
    'security_camera',
    'hammer',
  ];

  const risingGagsVi = [
    `${heroName} ngụy trang thùng gỗ lướt thẳng qua mũi ${villainName}!`,
    `Brik vô tình bấm nhầm nút khiến bẫy của ${villainName} quay ngược lại!`,
    `${heroName} dùng dù bay lượn cực mượt qua bẫy laser dày đặc!`,
    `${villainName} soi camera CCTV và hoảng hốt khi thấy ${heroName} đang ăn donut!`,
  ];
  const risingGagsEn = [
    `${heroName} sneaks right past ${villainName} inside a wooden crate!`,
    `Brik accidentally hits the switch — ${villainName}'s trap backfires!`,
    `${heroName} parachute-drifts cleanly over the high-voltage laser grid!`,
    `${villainName} checks CCTV in shock as ${heroName} calmly munches a donut!`,
  ];

  const acts: T9StoryAct[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const prevScenery = acts[acts.length - 1]?.scenery;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const preferredScenery = seedBeat?.scenery ?? sceneries[i % sceneries.length]!;
    const scenery = pickNonRepeatingScenery(preferredScenery, prevScenery, sceneries);
    const loc = getSceneryLabel(scenery, lang);
    const dur = durations[i]!;
    const phase = classifyStoryPhase(i, count);
    const bp = STORY_ARC_BLUEPRINTS[phase];
    const isFirst = phase === 'cold_open_hook';
    const isLast = phase === 'climax_reveal';
    const isMidGag = phase === 'midpoint_gag_cctv';
    const isTwist = phase === 'penultimate_twist';

    const prefixPool = lang === 'vi' ? bp.actPrefixVi : bp.actPrefixEn;
    const prefix = prefixPool[i % prefixPool.length]!;
    const actTitle = seedBeat
      ? lang === 'vi'
        ? `Hồi ${i + 1}: ${seedBeat.titleVi}`
        : `Act ${i + 1}: ${seedBeat.titleEn}`
      : lang === 'vi'
        ? isLast
          ? `Hồi ${i + 1}: ${prefix} — ${loc}`
          : `Hồi ${i + 1}: ${prefix} ${loc}`
        : isLast
          ? `Act ${i + 1}: ${prefix} — ${loc}`
          : `Act ${i + 1}: ${prefix} ${loc}`;

    const narrationSubtitle = isLast
      ? lang === 'vi'
        ? twist.narrationVi(heroName, villainName)
        : twist.narrationEn(heroName, villainName)
      : seedBeat
        ? lang === 'vi'
          ? `${seedBeat.captionVi} (${loc})`
          : `${seedBeat.captionEn} (${loc})`
        : lang === 'vi'
          ? isFirst
            ? `Mở màn bất ngờ: ${villainName} giấu kho báu và thách thức ${heroName} trong "${topic}"!`
            : isMidGag
              ? `Pha tấu hài đỉnh cao tại ${loc}: ${risingGagsVi[i % risingGagsVi.length]!}`
              : isTwist
                ? `Nguy cấp tại ${loc}! ${villainName} tung siêu bẫy cuối cùng tưởng như đã chặn đứng ${heroName}!`
                : `Chặng ${i + 1} tại ${loc}: ${risingGagsVi[i % risingGagsVi.length]!}`
          : isFirst
            ? `Cold open: ${villainName} hides the prize and traps ${heroName} in "${topic}"!`
            : isMidGag
              ? `Midpoint comedy twist at ${loc}: ${risingGagsEn[i % risingGagsEn.length]!}`
              : isTwist
                ? `Darkest hour at ${loc}! ${villainName} unleashes the overdrive mega-trap!`
                : `Stage ${i + 1} at ${loc}: ${risingGagsEn[i % risingGagsEn.length]!}`;

    const actProp = isLast
      ? twist.revealProp
      : seedBeat
        ? seedBeat.prop
        : isMidGag
          ? 'security_camera'
          : isTwist
            ? 'bomb'
            : propsPool[(i * 3 + rng.int(0, 2)) % propsPool.length]!;

    const beats: T9StoryBeat[] = [
      {
        offsetRatio: 0.0,
        caption:
          lang === 'vi'
            ? isFirst
              ? `${villainName} khiêu khích ${heroName}!`
              : `${heroName} đặt chân tới ${loc}`
            : isFirst
              ? `${villainName} taunts ${heroName}!`
              : `${heroName} arrives at ${loc}`,
        action: bp.openingAction,
        heroPos: { x: 0.2 + (i % 2) * 0.04, y: 0.66 },
        villainPos: { x: 0.8, y: 0.54 },
        memePos: { x: 0.13, y: 0.68 },
        heroExpression: isTwist ? 'panic' : isFirst ? 'happy' : 'surprised',
        villainExpression: isMidGag ? 'smug' : 'evil',
        heroEmote: isTwist ? 'sweat' : isFirst ? 'star_donut' : 'question',
        villainEmote: 'idea',
        prop: actProp,
        sfx: 'whoosh',
        voice: 'happy_chirp',
        cameraZoom: 1.0,
      },
      {
        offsetRatio: 0.27,
        caption:
          lang === 'vi'
            ? isMidGag
              ? `Bẫy của ${villainName} sắp sập xuống!`
              : isTwist
                ? `${villainName} bật chế độ SIÊU NGUY HIỂM!`
                : `${villainName} kích hoạt bẫy tại ${loc}!`
            : isMidGag
              ? `${villainName}'s trap almost catches ${heroName}!`
              : isTwist
                ? `${villainName} triggers OVERDRIVE MEGA-TRAP!`
                : `${villainName} springs a surprise trap!`,
        action: bp.conflictAction,
        heroPos: { x: 0.43, y: 0.61 },
        villainPos: { x: 0.69, y: 0.55 },
        memePos: { x: 0.26, y: 0.66 },
        heroExpression: isMidGag ? 'surprised' : 'panic',
        villainExpression: 'evil',
        heroEmote: 'exclamation',
        villainEmote: isMidGag ? 'money' : 'anger',
        prop: isLast ? 'mini_sun' : actProp,
        sfx: isTwist || isLast ? 'laser_zap' : 'alarm',
        voice: 'panic_gasp',
        cameraZoom: Number((bp.cameraPeakZoom - 0.05).toFixed(2)),
        screenShake: Math.max(4, bp.shakeIntensity - 3),
      },
      {
        offsetRatio: 0.58,
        caption:
          lang === 'vi'
            ? isMidGag
              ? `CÚ LỪA! ${villainName} sốc nặng trên màn hình CCTV!`
              : isLast
                ? `${heroName} & Brik tung đòn quyết định!`
                : `${heroName} phản công siêu thông minh!`
            : isMidGag
              ? `PLOT TWIST! ${villainName} panics on CCTV!`
              : isLast
                ? `${heroName} & Brik unleash the final counter!`
                : `${heroName} pulls off a genius counter-move!`,
        action: bp.counterAction,
        heroPos: { x: 0.58, y: 0.57 },
        villainPos: { x: 0.79, y: 0.63 },
        memePos: { x: 0.42, y: 0.65 },
        heroExpression: isMidGag ? 'eating' : 'smug',
        villainExpression: 'panic',
        heroEmote: 'idea',
        villainEmote: 'sweat',
        prop: isLast ? 'star_donut' : isMidGag ? 'security_camera' : 'hammer',
        sfx: isLast ? 'explosion' : isMidGag ? 'boing' : 'metal_clang',
        voice: 'angry_growl',
        cameraZoom: bp.cameraPeakZoom,
        screenShake: bp.shakeIntensity,
      },
      {
        offsetRatio: 0.82,
        caption: isLast
          ? lang === 'vi'
            ? twist.finaleCaptionVi(heroName, villainName)
            : twist.finaleCaptionEn(heroName, villainName)
          : lang === 'vi'
            ? isTwist
              ? `${heroName} thoát hiểm sát nút — tiến vào trận cuối!`
              : `Vượt ${loc} thành công — ${villainName} cay cú!`
            : isTwist
              ? `CLUTCH ESCAPE — ON TO THE FINAL SHOWDOWN!`
              : `${loc} cleared — ${villainName} rages!`,
        action: bp.payoffAction,
        heroPos: { x: 0.52, y: 0.62 },
        villainPos: { x: 0.86, y: 0.68 },
        memePos: { x: 0.34, y: 0.64 },
        heroExpression: isLast ? 'eating' : 'happy',
        villainExpression: isLast ? 'dizzy' : isMidGag ? 'panic' : 'angry',
        heroEmote: isLast ? 'heart' : 'star_donut',
        villainEmote: isLast ? 'skull' : 'anger',
        prop: isLast ? twist.revealProp : actProp,
        sfx: isLast ? 'victory_jingle' : 'pop',
        voice: 'happy_chirp',
        cameraZoom: isLast ? 1.12 : 1.0,
      },
    ];

    acts.push({
      actNumber: i + 1,
      title: actTitle,
      locationLabel: loc,
      scenery,
      weather: weatherForScenery(scenery, isLast),
      transitionIn: isFirst ? 'none' : transitions[(i - 1) % transitions.length]!,
      durationSec: dur,
      bgmMood: bp.bgmMood,
      narrationSubtitle,
      beats,
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title: actTitle,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      movieTitle: topic,
      logline:
        lang === 'vi'
          ? `Phim hoạt hình ${count} hồi (mở màn kịch tính, tấu hài CCTV, cú lật kèo & twist ${twist.labelVi}) của ${heroName} vs ${villainName}.`
          : `An epic ${count}-act animated movie (${twist.labelEn}) starring ${heroName} vs ${villainName}.`,
      promptSummary: topic,
      showCinematicBars: true,
      acts,
      endingCardText:
        lang === 'vi'
          ? twist.endingCardVi(heroName, villainName)
          : twist.endingCardEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT7DoorsParams(
  topic: string,
  durationSec: number,
  count: number,
  totalDoorsLabel: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T7Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(durationSec, count, rng, 1.35, blueprint?.pacingCurve ?? 'standard');
  const traps: T7DoorRoom['trapType'][] = [
    'lasers',
    'crusher',
    'wrecking_balls',
    'fire_jets',
    'gravity_flip',
    'moving_saws',
    'motion_sensor',
    'giant_boulder',
  ];

  const trapNamesVi: Record<T7DoorRoom['trapType'], string> = {
    lasers: 'Hành Lang Tia Laser',
    crusher: 'Máy Ép Thủy Lực',
    wrecking_balls: 'Quả Cầu Thép Lắc',
    fire_jets: 'Đường Hầm Lửa Phun',
    gravity_flip: 'Phòng Đảo Trọng Lực',
    moving_saws: 'Cưa Xích Di Động',
    motion_sensor: 'Cảm Biến Quét Thân Nhiệt',
    giant_boulder: 'Đá Lăn Khổng Lồ',
    vault_lock: 'Két Sắt Tầng Thượng',
  };

  const trapNamesEn: Record<T7DoorRoom['trapType'], string> = {
    lasers: 'Laser Grid Hall',
    crusher: 'Hydraulic Crusher Pit',
    wrecking_balls: 'Pendulum Wrecking Chamber',
    fire_jets: 'Blazing Fire Jets',
    gravity_flip: 'Zero-G Gravity Flip',
    moving_saws: 'Spinning Saw Corridor',
    motion_sensor: 'Motion Scanner Room',
    giant_boulder: 'Giant Boulder Run',
    vault_lock: 'Master Vault Lock',
  };

  const hintsVi: Record<T7DoorRoom['trapType'], string> = {
    lasers: `${heroName} bật nhảy nhịp nhàng qua tia laser!`,
    crusher: `${heroName} lách siêu tốc ngay trước khi máy sập!`,
    wrecking_balls: `Brik đỡ đòn giúp ${heroName} băng qua!`,
    fire_jets: `${heroName} canh đúng nhịp tắt lửa để vọt qua!`,
    gravity_flip: `${heroName} lộn trần nhà né sạch chướng ngại!`,
    moving_saws: `${heroName} nhảy dù bay qua lưỡi cưa!`,
    motion_sensor: `${heroName} trốn trong thùng gỗ đánh lừa camera!`,
    giant_boulder: `${heroName} bứt tốc bỏ xa tảng đá khổng lồ!`,
    vault_lock: `${heroName} giải mã khóa cuối — ${villainName} sụp đổ!`,
  };

  const hintsEn: Record<T7DoorRoom['trapType'], string> = {
    lasers: `${heroName} rhythm-hops under every laser beam!`,
    crusher: `${heroName} dashes clean before the smash!`,
    wrecking_balls: `Brik tanks the wrecking ball for ${heroName}!`,
    fire_jets: `${heroName} times the flame pause perfectly!`,
    gravity_flip: `${heroName} walks the ceiling upside-down!`,
    moving_saws: `${heroName} glides over the saws with a parachute!`,
    motion_sensor: `${heroName} hides inside a crate to fool scanners!`,
    giant_boulder: `${heroName} turbo-rolls ahead of the boulder!`,
    vault_lock: `${heroName} cracks the final vault — ${villainName} panics!`,
  };

  const rooms: T7DoorRoom[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const prevScenery = rooms[rooms.length - 1]?.scenery;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const desiredScenery = isLast ? 'treasure_vault' : seedBeat?.scenery ?? sceneries[i % sceneries.length]!;
    const scenery = pickNonRepeatingScenery(desiredScenery, prevScenery, sceneries);
    const trapType: T7DoorRoom['trapType'] = isLast ? 'vault_lock' : traps[i % traps.length]!;
    const doorNum =
      totalDoorsLabel > count
        ? isLast
          ? totalDoorsLabel
          : Math.max(1, Math.round(1 + (i / Math.max(1, count - 1)) * (totalDoorsLabel - 1)))
        : i + 1;
    const dur = durations[i]!;
    const title = seedBeat
      ? lang === 'vi'
        ? `Cửa ${doorNum}: ${seedBeat.titleVi}`
        : `Door #${doorNum}: ${seedBeat.titleEn}`
      : lang === 'vi'
        ? `Cửa ${doorNum}: ${trapNamesVi[trapType]}`
        : `Door #${doorNum}: ${trapNamesEn[trapType]}`;

    rooms.push({
      roomNumber: doorNum,
      title,
      scenery,
      trapType,
      solutionHint: isLast
        ? lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName)
        : seedBeat
          ? lang === 'vi'
            ? seedBeat.captionVi
            : seedBeat.captionEn
          : lang === 'vi'
            ? hintsVi[trapType]
            : hintsEn[trapType],
      heroExpression: isLast ? 'eating' : i % 3 === 1 ? 'surprised' : 'happy',
      villainReaction: isLast ? 'panic' : i === 0 ? 'smug' : i > count * 0.6 ? 'panic' : 'angry',
      hasSplitScreen: i % 2 === 1 || isLast,
      durationSec: dur,
      bgmMood: isLast ? 'karma' : i > count * 0.65 ? 'intense' : 'scheming',
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      facilityTitle: topic,
      totalDoorsLabel,
      towerCutawayEnabled: true,
      rooms,
      finalVaultRewardProp: twist.revealProp,
      finalRevealCaption:
        lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT8TournamentParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  hero: CharacterConfig,
  villain: CharacterConfig,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T8Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(durationSec, count, rng, 1.35, blueprint?.pacingCurve ?? 'standard');
  const modes: T8RoundSpec['arenaMode'][] = [
    'shrinking_ring',
    'glass_bridge',
    'meteor_rain',
    'floor_is_lava',
    'laser_sweep',
  ];

  const modeNamesVi: Record<T8RoundSpec['arenaMode'], string> = {
    shrinking_ring: 'Vòng Bo Thu Hẹp',
    glass_bridge: 'Cầu Kính Sinh Tử',
    meteor_rain: 'Mưa Thiên Thạch',
    floor_is_lava: 'Sàn Dung Nham Nóng Chảy',
    laser_sweep: 'Quét Tia Laser Tốc Độ',
    final_duel: 'Chung Kết 1v1 Đỉnh Cao',
  };

  const modeNamesEn: Record<T8RoundSpec['arenaMode'], string> = {
    shrinking_ring: 'Shrinking Ring Showdown',
    glass_bridge: 'Glass Bridge Elimination',
    meteor_rain: 'Meteor Shower Chaos',
    floor_is_lava: 'Floor Is Molten Lava',
    laser_sweep: 'Hyper Laser Sweep',
    final_duel: 'Grand 1v1 Championship Duel',
  };

  const contestantCount = Math.min(32, Math.max(8, count * 2 + 4));
  const rivalNames = [
    'Zuzu', 'Kiro', 'Poko', 'Bloop', 'Mizu', 'Taro', 'Fizu', 'Lumo',
    'Neko', 'Sora', 'Kiki', 'Roku', 'Piko', 'Momo', 'Jiro', 'Yuzu',
    'Vivi', 'Dodo', 'Bubu', 'Tiki', 'Chibi', 'Koko', 'Riri', 'Zara',
    'Milo', 'Toto', 'Puff', 'Foxy', 'Lulu', 'Bibi',
  ];
  const rivalColors: Array<[string, string, string]> = [
    ['#E0F2FE', '#38BDF8', '#0369A1'],
    ['#FEF3C7', '#F59E0B', '#B45309'],
    ['#DCFCE7', '#22C55E', '#15803D'],
    ['#FCE7F3', '#EC4899', '#9D174D'],
    ['#EDE9FE', '#8B5CF6', '#5B21B6'],
    ['#FFEDD5', '#F97316', '#C2410C'],
  ];
  const accList: AccessoryType[] = ['none', 'cap', 'bow', 'antenna', 'halo', 'sprout'];

  const contestants: T8ContestantSpec[] = [
    {
      id: hero.id,
      name: hero.name,
      bodyInner: hero.palette.bodyInner,
      bodyMid: hero.palette.bodyMid,
      bodyOuter: hero.palette.bodyOuter,
      accessory: hero.accessory.type,
      powerStat: 88,
      speedStat: 94,
      isHero: true,
    },
    {
      id: villain.id,
      name: villain.name,
      bodyInner: villain.palette.bodyInner,
      bodyMid: villain.palette.bodyMid,
      bodyOuter: villain.palette.bodyOuter,
      accessory: villain.accessory.type,
      powerStat: 92,
      speedStat: 86,
      isVillain: true,
    },
  ];

  for (let i = 2; i < contestantCount; i += 1) {
    const col = rivalColors[(i - 2) % rivalColors.length]!;
    contestants.push({
      id: `rival_${i}`,
      name: rivalNames[(i - 2) % rivalNames.length]!,
      bodyInner: col[0],
      bodyMid: col[1],
      bodyOuter: col[2],
      accessory: accList[rng.int(0, accList.length - 1)]!,
      powerStat: rng.int(55, 89),
      speedStat: rng.int(55, 89),
    });
  }

  // Distribute eliminations so contestantCount -> 2 before final_duel -> 1 winner
  let remaining = contestantCount;
  const rounds: T8RoundSpec[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const prevScenery = rounds[rounds.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const arenaMode: T8RoundSpec['arenaMode'] = isLast ? 'final_duel' : modes[i % modes.length]!;
    const roundsLeft = count - i;
    const elim = isLast
      ? Math.max(1, remaining - 1)
      : Math.max(1, Math.floor((remaining - 2) / Math.max(1, roundsLeft - 1)));
    remaining = Math.max(1, remaining - elim);
    const dur = durations[i]!;
    const title = seedBeat
      ? lang === 'vi'
        ? seedBeat.titleVi
        : seedBeat.titleEn
      : lang === 'vi'
        ? `Vòng ${i + 1}: ${modeNamesVi[arenaMode]}`
        : `Round ${i + 1}: ${modeNamesEn[arenaMode]}`;

    rounds.push({
      roundNumber: i + 1,
      title,
      arenaMode,
      scenery,
      eliminationsCount: elim,
      durationSec: dur,
      bgmMood: isLast ? 'karma' : i > count * 0.5 ? 'intense' : 'playful',
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      tournamentTitle: topic,
      contestantCount,
      contestants,
      rounds,
      winnerId: hero.id,
      trophyCaption:
        lang === 'vi'
          ? twist.finaleCaptionVi(hero.name, villain.name)
          : twist.finaleCaptionEn(hero.name, villain.name),
    },
    chapters,
  };
}

function buildT10BossRushParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T10Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(
    durationSec,
    count,
    rng,
    1.38,
    blueprint?.pacingCurve ?? 'exponential_ramp',
  );
  const patterns: T10BossSpec['attackPattern'][] = [
    'radial_orbs',
    'sweeping_laser',
    'meteor_slam',
    'minion_swarm',
    'dual_beams',
    'nova_storm',
  ];

  const bossArchetypes: Array<{
    nameVi: string;
    nameEn: string;
    titleVi: string;
    titleEn: string;
    colors: [string, string, string, string];
    acc: AccessoryType;
    upgradeVi: string;
    upgradeEn: string;
    icon: PropId;
  }> = [
    {
      nameVi: 'Golem Bê Tông',
      nameEn: 'Iron Crusher',
      titleVi: 'Kẻ Gác Cổng Thép',
      titleEn: 'Gatekeeper Titan',
      colors: ['#94A3B8', '#475569', '#1E293B', '#38BDF8'],
      acc: 'cap',
      upgradeVi: 'Búa Chấn Động Lv.2',
      upgradeEn: 'Shock Hammer Lv.2',
      icon: 'hammer',
    },
    {
      nameVi: 'Vua Bão Cát',
      nameEn: 'Pharaoh Dune',
      titleVi: 'Chúa Tể Kim Tự Tháp',
      titleEn: 'Pyramid Warlord',
      colors: ['#FDE68A', '#D97706', '#78350F', '#F59E0B'],
      acc: 'crown',
      upgradeVi: 'Khiên Phản Đòn Lv.3',
      upgradeEn: 'Reflect Shield Lv.3',
      icon: 'wooden_crate',
    },
    {
      nameVi: 'Quái Vật Băng Giá',
      nameEn: 'Frost Leviathan',
      titleVi: 'Bạo Chúa Nam Cực',
      titleEn: 'Glacier Colossus',
      colors: ['#E0F2FE', '#0284C7', '#0C4A6E', '#00E5FF'],
      acc: 'mini_horns',
      upgradeVi: 'Tên Lửa Băng Lv.4',
      upgradeEn: 'Cryo Missile Lv.4',
      icon: 'missile',
    },
    {
      nameVi: 'Lõi Dung Nham',
      nameEn: 'Magma Core',
      titleVi: 'Thần Núi Lửa',
      titleEn: 'Inferno Overlord',
      colors: ['#FED7AA', '#EA580C', '#7C2D12', '#FF4500'],
      acc: 'mini_horns',
      upgradeVi: 'Bom Nhiệt Hạch Lv.5',
      upgradeEn: 'Plasma Bomb Lv.5',
      icon: 'bomb',
    },
    {
      nameVi: 'Robot Laser X9',
      nameEn: 'Mecha Sentinel',
      titleVi: 'Cỗ Máy Thành Phố Neon',
      titleEn: 'Cyber City Enforcer',
      colors: ['#C4B5FD', '#6D28D9', '#2E1065', '#E879F9'],
      acc: 'antenna',
      upgradeVi: 'Pháo Laser Siêu Thanh Lv.6',
      upgradeEn: 'Hyper Laser Cannon Lv.6',
      icon: 'laser_beam',
    },
    {
      nameVi: `Omega ${villainName} Nova`,
      nameEn: `Omega ${villainName} Nova`,
      titleVi: 'Trùm Cuối Vũ Trụ',
      titleEn: 'Final Cosmic Overlord',
      colors: ['#581C87', '#1E0B36', '#090312', '#FF006E'],
      acc: 'crown',
      upgradeVi: 'Mặt Trời Tối Thượng MAX',
      upgradeEn: 'Mini-Sun Ultimate MAX',
      icon: 'mini_sun',
    },
  ];

  const bosses: T10BossSpec[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const arch = isLast
      ? bossArchetypes[bossArchetypes.length - 1]!
      : bossArchetypes[i % (bossArchetypes.length - 1)]!;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const prevScenery = bosses[bosses.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(
      isLast ? 'deep_space_glass' : seedBeat?.scenery ?? sceneries[i % sceneries.length]!,
      prevScenery,
      sceneries,
    );
    const dur = durations[i]!;
    const suffix = !isLast && i >= bossArchetypes.length - 1 ? ` MK-${Math.floor(i / 5) + 1}` : '';
    const bossName = `${lang === 'vi' ? arch.nameVi : arch.nameEn}${suffix}`;
    const bossTitle = seedBeat
      ? lang === 'vi'
        ? seedBeat.titleVi
        : seedBeat.titleEn
      : lang === 'vi'
        ? arch.titleVi
        : arch.titleEn;
    const maxHp = isLast ? Math.max(5000, count * 1200) : Math.round(350 * Math.pow(1.45, i));

    bosses.push({
      bossNumber: i + 1,
      name: bossName,
      title: bossTitle,
      scenery,
      maxHp,
      attackPattern: isLast ? 'nova_storm' : patterns[i % (patterns.length - 1)]!,
      bodyInner: arch.colors[0],
      bodyMid: arch.colors[1],
      bodyOuter: arch.colors[2],
      glowColor: arch.colors[3],
      accessory: arch.acc,
      rewardUpgradeName: lang === 'vi' ? arch.upgradeVi : arch.upgradeEn,
      rewardUpgradeIcon: seedBeat?.prop ?? arch.icon,
      durationSec: dur,
      bgmMood: isLast ? 'karma' : i > count * 0.5 ? 'intense' : 'scheming',
    });

    const chTitle = seedBeat
      ? lang === 'vi'
        ? `${seedBeat.titleVi} (${maxHp} HP)`
        : `${seedBeat.titleEn} (${maxHp} HP)`
      : `Boss ${i + 1}: ${bossName} (${maxHp} HP)`;
    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title: chTitle,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      campaignTitle: topic,
      startingHeroPower: 100,
      showUpgradeShop: true,
      bosses,
      victoryBannerText:
        lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT4GauntletParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
): { params: T4Params; chapters: PromptDirectorChapterPreview[] } {
  const coldOpenSec = durationSec >= 30 ? 3 : 2;
  const durations = distributeOrganicDurations(
    Math.max(10, durationSec - coldOpenSec),
    count,
    rng,
    1.35,
    blueprint?.pacingCurve ?? 'standard',
  );
  const hazards: T4HazardType[] = [
    'gravity_crush',
    'lasers',
    'fire',
    'spikes',
    'ice',
    'wind',
    'black_hole',
    'boss_trap',
  ];
  const palettes: Array<[string, string, string]> = [
    ['#0F172A', '#1E3A8A', '#38BDF8'],
    ['#431407', '#9A3412', '#FB923C'],
    ['#1E1B4B', '#4C1D95', '#A855F7'],
    ['#064E3B', '#047857', '#34D399'],
    ['#450A0A', '#991B1B', '#F87171'],
    ['#172554', '#1E40AF', '#60A5FA'],
  ];

  const levels: T4GauntletLevel[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;
  let livesLost = 0;
  const maxLosses = Math.min(9, Math.max(3, count - 2));

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const prevScenery = chapters[chapters.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const loc = getSceneryLabel(scenery, lang);
    const pal = palettes[i % palettes.length]!;
    const hazard = isLast ? 'boss_trap' : hazards[i % (hazards.length - 1)]!;
    const losesLife = !isLast && i > 0 && livesLost < maxLosses && (i % 2 === 1 || livesLost < Math.floor(i * 0.7));
    if (losesLife) livesLost += 1;
    const grav = Number((1.6 + i * 2.4).toFixed(1));
    const dur = durations[i]!;
    const name = seedBeat
      ? lang === 'vi'
        ? seedBeat.titleVi
        : seedBeat.titleEn
      : lang === 'vi'
        ? `Màn ${i + 1}: ${loc}`
        : `Stage ${i + 1}: ${loc}`;

    levels.push({
      levelNumber: i + 1,
      name,
      statLabel: seedBeat?.statLabel ?? `${grav} m/s²`,
      gravityMul: Number((0.4 + i * 0.28).toFixed(2)),
      hazardType: hazard,
      hazardIntensity: Number(Math.min(1, 0.35 + (i / Math.max(1, count - 1)) * 0.65).toFixed(2)),
      backgroundColorTop: pal[0],
      backgroundColorBottom: pal[1],
      accentColor: pal[2],
      durationSec: dur,
      losesLife,
      nearMiss: !losesLife && i > 0,
      villainSabotage: i % 3 === 2 || isLast,
      bgmMood: isLast ? 'karma' : i > count * 0.6 ? 'intense' : 'playful',
      isBoss: isLast,
    });

    chapters.push({
      index: i + 1,
      timeSec: i === 0 ? 0 : cursorSec + coldOpenSec,
      timestamp: formatTimestamp(i === 0 ? 0 : cursorSec + coldOpenSec),
      title: name,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      theme: 'planets_gravity',
      startingLives: 10,
      coldOpenDurationSec: coldOpenSec,
      coldOpenHeadline: topic.toUpperCase().slice(0, 38),
      showProgressBar: true,
      levels,
      endingOutcome: 'clutch_victory',
    },
    chapters,
  };
}

function buildT5HeistParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T5Params; chapters: PromptDirectorChapterPreview[] } {
  const overviewSec = durationSec >= 30 ? 3 : 2;
  const durations = distributeOrganicDurations(
    Math.max(10, durationSec - overviewSec),
    count,
    rng,
    1.38,
    blueprint?.pacingCurve ?? 'emotional_breather',
  );
  const props: PropId[] = ['laser_beam', 'padlock', 'security_camera', 'trap', 'wooden_crate', 'alarm_light', 'vault_door'];
  const solutions: T5SolutionType[] = [
    'bounce_over',
    'brik_smash',
    'disguise',
    'squeeze_under',
    'parachute_drift',
    'donut_bait',
    'button_accident',
    'ricochet',
  ];
  const accents = ['#38BDF8', '#F59E0B', '#A855F7', '#22C55E', '#EC2926', '#00E5FF'];

  const stages: T5HeistStage[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const seedBeat = selectBlueprintBeat(blueprint, i, count);
    const prevScenery = chapters[chapters.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const loc = getSceneryLabel(scenery, lang);
    const dur = durations[i]!;
    const name = seedBeat
      ? lang === 'vi'
        ? seedBeat.titleVi
        : seedBeat.titleEn
      : lang === 'vi'
        ? isLast
          ? `Cấp ${i + 1}: Cửa Két Sắt Tối Mật`
          : `Cấp ${i + 1}: Bảo Mật ${loc}`
        : isLast
          ? `Level ${i + 1}: Master Secret Vault`
          : `Level ${i + 1}: ${loc} Defense`;

    stages.push({
      stageNumber: i + 1,
      name,
      locationLabel: loc,
      obstacleProp: isLast ? 'vault_door' : seedBeat?.prop ?? props[i % (props.length - 1)]!,
      solutionType: solutions[i % solutions.length]!,
      setupCaption:
        lang === 'vi' ? `${villainName} khóa chặt lớp #${i + 1}!` : `${villainName} locks Stage #${i + 1}!`,
      solutionCaption: seedBeat
        ? lang === 'vi'
          ? seedBeat.captionVi
          : seedBeat.captionEn
        : lang === 'vi'
          ? `${heroName} vượt ải siêu mượt!`
          : `${heroName} outsmarts the defense!`,
      villainReaction: isLast ? 'panic' : i === 0 ? 'smug' : i > count * 0.5 ? 'panic' : 'angry',
      durationSec: dur,
      accentColor: accents[i % accents.length]!,
      mapPos: {
        x: Number((0.14 + (i / Math.max(1, count - 1)) * 0.72).toFixed(2)),
        y: Number((0.68 - (i % 3) * 0.16).toFixed(2)),
      },
      bgmMood: isLast ? 'karma' : i > count * 0.6 ? 'intense' : 'scheming',
    });

    chapters.push({
      index: i + 1,
      timeSec: i === 0 ? 0 : cursorSec + overviewSec,
      timestamp: formatTimestamp(i === 0 ? 0 : cursorSec + overviewSec),
      title: name,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      theme: 'security_vault',
      overviewDurationSec: overviewSec,
      mapTitle: topic.toUpperCase().slice(0, 36),
      splitScreenEnabled: true,
      stages,
      secretReveal: {
        title: lang === 'vi' ? twist.labelVi : twist.labelEn,
        prop: twist.revealProp,
        caption:
          lang === 'vi'
            ? twist.finaleCaptionVi(heroName, villainName)
            : twist.finaleCaptionEn(heroName, villainName),
        villainExpression: 'panic',
        heroExpression: 'eating',
      },
    },
    chapters,
  };
}

function buildT6SizeParams(
  durationSec: number,
  lang: 'vi' | 'en',
  villainName: string,
): { params: T6Params; chapters: PromptDirectorChapterPreview[] } {
  const chapterDefs: Array<{
    titleVi: string;
    titleEn: string;
    top: string;
    bottom: string;
    mood: BgmMood;
    scenery: SceneryTheme;
    items: Array<{ nameVi: string; nameEn: string; log10: number; size: string; color: string; prop?: PropId; gag: T6GagType; isInf?: boolean }>;
  }> = [
    {
      titleVi: 'Thế Giới Vi Mô',
      titleEn: 'Micro World',
      top: '#0C1B33',
      bottom: '#070E1B',
      mood: 'playful',
      scenery: 'laser_lab',
      items: [
        { nameVi: 'Hạt Đường Nhỏ', nameEn: 'Sugar Crystal', log10: -4, size: '0.1 mm', color: '#E0FBFC', gag: 'none' },
        { nameVi: 'Hạt Cát Vàng', nameEn: 'Sand Grain', log10: -3, size: '1 mm', color: '#FDE68A', gag: 'none' },
        { nameVi: 'Viên Kẹo Dẻo', nameEn: 'Gummy Drop', log10: -2, size: '1.5 cm', color: '#FF8FA3', gag: 'none' },
      ],
    },
    {
      titleVi: 'Đồ Ăn & Vật Dụng',
      titleEn: 'Everyday Snacks',
      top: '#1E293B',
      bottom: '#0F172A',
      mood: 'playful',
      scenery: 'sunny_village',
      items: [
        { nameVi: 'Star-Donut Siêu Cay', nameEn: 'Spicy Star-Donut', log10: -1, size: '12 cm', color: '#FF6B35', prop: 'star_donut', gag: 'spicy_fire' },
        { nameVi: 'Bánh Sinh Nhật', nameEn: 'Birthday Cake', log10: -0.5, size: '35 cm', color: '#F472B6', prop: 'birthday_cake', gag: 'none' },
        { nameVi: 'Khối Brik Cứng', nameEn: 'Solid Brik Block', log10: 0, size: '1.2 m', color: '#64748B', gag: 'hard_tooth_break' },
      ],
    },
    {
      titleVi: 'Công Trình & Đô Thị',
      titleEn: 'Mega Landmarks',
      top: '#1E1B4B',
      bottom: '#09071A',
      mood: 'scheming',
      scenery: 'neon_cyber_city',
      items: [
        { nameVi: 'Ngôi Nhà Ấm Cúng', nameEn: 'Cozy House', log10: 1.1, size: '12 m', color: '#38BDF8', prop: 'house', gag: 'none' },
        { nameVi: 'Tháp Két Sắt Vex', nameEn: `${villainName}'s Vault Tower`, log10: 2.5, size: '320 m', color: '#A855F7', prop: 'vault_door', gag: 'none' },
        { nameVi: 'Núi Lửa Khổng Lồ', nameEn: 'Giant Volcano', log10: 3.9, size: '8 km', color: '#F97316', gag: 'spicy_fire' },
      ],
    },
    {
      titleVi: 'Quy Mô Hành Tinh',
      titleEn: 'Planetary Scale',
      top: '#172554',
      bottom: '#090E23',
      mood: 'intense',
      scenery: 'deep_space_glass',
      items: [
        { nameVi: 'Mặt Trăng', nameEn: 'The Moon', log10: 6.5, size: '3,474 km', color: '#CBD5E1', gag: 'none' },
        { nameVi: 'Hành Tinh Trái Đất', nameEn: 'Planet Earth', log10: 7.1, size: '12,742 km', color: '#38BDF8', prop: 'earth_globe', gag: 'villain_steal' },
        { nameVi: 'Mặt Trời Rực Cháy', nameEn: 'The Sun', log10: 9.1, size: '1.39M km', color: '#FFD166', prop: 'mini_sun', gag: 'spicy_fire' },
      ],
    },
    {
      titleVi: 'Thiên Hà & Vũ Trụ',
      titleEn: 'Galaxies & Cosmos',
      top: '#2E1065',
      bottom: '#0B0418',
      mood: 'intense',
      scenery: 'deep_space_glass',
      items: [
        { nameVi: 'Hố Đen Siêu Lớn', nameEn: 'Supermassive Black Hole', log10: 13.8, size: '400 AU', color: '#7C3AED', gag: 'none' },
        { nameVi: 'Ngân Hà Milky Way', nameEn: 'Milky Way Galaxy', log10: 21.0, size: '105,700 ly', color: '#818CF8', gag: 'none' },
        { nameVi: `Vũ Trụ Riêng Của ${villainName}`, nameEn: `${villainName}-Only Universe`, log10: 26.9, size: '93B ly', color: '#FF006E', gag: 'villain_universe' },
      ],
    },
    {
      titleVi: 'Vượt Qua Đa Vũ Trụ',
      titleEn: 'Beyond Multiverse',
      top: '#4C0519',
      bottom: '#140309',
      mood: 'karma',
      scenery: 'deep_space_glass',
      items: [
        { nameVi: 'Đa Vũ Trụ Lượng Tử', nameEn: 'Quantum Multiverse', log10: 31, size: '10^31 m', color: '#2DD4BF', gag: 'none' },
        { nameVi: 'Vô Cực Tuyệt Đối', nameEn: 'Absolute Infinity', log10: 35, size: '∞', color: '#FFD166', gag: 'none', isInf: true },
      ],
    },
  ];

  const selectedChapters = durationSec <= 45 ? chapterDefs.slice(0, 4) : chapterDefs;
  const totalItems = selectedChapters.reduce((acc, c) => acc + c.items.length, 0);
  const perItemSec = Math.max(2, durationSec / Math.max(1, totalItems));

  const chapters: T6SizeChapter[] = [];
  const previews: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  selectedChapters.forEach((ch, idx) => {
    const title = lang === 'vi' ? ch.titleVi : ch.titleEn;
    previews.push({
      index: idx + 1,
      timeSec: Math.round(cursorSec),
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery: ch.scenery,
    });
    chapters.push({
      chapterNumber: idx + 1,
      title,
      backgroundColorTop: ch.top,
      backgroundColorBottom: ch.bottom,
      bgmMood: ch.mood,
      items: ch.items.map((it) => {
        cursorSec += perItemSec;
        return {
          name: lang === 'vi' ? it.nameVi : it.nameEn,
          log10Meters: it.log10,
          displaySize: it.size,
          isInfinity: it.isInf,
          color: it.color,
          propId: it.prop,
          gag: it.gag,
          durationSec: Number(perItemSec.toFixed(2)),
        };
      }),
    });
  });

  return {
    params: {
      mode: 'eat_everything',
      unitSystem: 'metric_scientific',
      chapters,
    },
    chapters: previews,
  };
}

function buildShortTemplateParams(
  templateId: 'T1_ShortsPhysicsNote' | 'T2_ShortsMultiplier' | 'T3_ShortsDrama3Part',
  topic: string,
  durationSec: number,
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
): { params: Record<string, unknown>; chapters: PromptDirectorChapterPreview[] } {
  if (templateId === 'T1_ShortsPhysicsNote') {
    const p: T1Params = {
      variant: 'grow_on_miss',
      cageShape: 'circle',
      cageSides: 12,
      cageRotationSpeed: 0.85,
      cageRadiusRatio: 0.37,
      growthRatePercent: 11.5,
      multiplyFactor: 2,
      gravity: 900,
      restitution: 0.98,
      initialSpeed: 760,
      maxPhysicsBodies: 120,
      shatterAtProgress: 0.86,
      crackHitsThreshold: 18,
      counterLabel: lang === 'vi' ? 'NÉ ĐÒN' : 'DODGES',
      climaxTitle: lang === 'vi' ? 'VỠ LỒNG!' : 'CAGE SHATTERED!',
    };
    return {
      params: p as unknown as Record<string, unknown>,
      chapters: [
        { index: 1, timeSec: 0, timestamp: '0:00', title: topic },
        { index: 2, timeSec: Math.round(durationSec * 0.5), timestamp: formatTimestamp(durationSec * 0.5), title: lang === 'vi' ? 'Tăng tốc tối đa' : 'Maximum Speed' },
        { index: 3, timeSec: Math.round(durationSec * 0.85), timestamp: formatTimestamp(durationSec * 0.85), title: lang === 'vi' ? 'Vỡ lồng cao trào' : 'Cage Shatter Finale' },
      ],
    };
  }

  if (templateId === 'T2_ShortsMultiplier') {
    const weapons: WeaponId[] = ['knife', 'hammer', 'trap', 'bomb', 'missile', 'laser_beam', 'mini_sun'];
    const tierDur = Math.max(2, Number((durationSec / weapons.length).toFixed(1)));
    const tiers: T2EscalationTier[] = weapons.map((w, idx) => ({
      name: `TIER ${idx + 1}: ${w.toUpperCase()}`,
      weapon: w,
      durationSec: tierDur,
      targetCount: Math.pow(10, Math.min(6, idx + 1)),
      villainExpression: idx > 3 ? 'panic' : 'evil',
      heroExpression: 'happy',
      bgmMood: idx > 4 ? 'intense' : 'scheming',
    }));
    const p: T2Params = {
      ruleMode: 'multiply_count',
      ruleLabel: lang === 'vi' ? `MỖI ĐÒN = x2 ${heroName.toUpperCase()}` : `EVERY HIT = x2 ${heroName.toUpperCase()}`,
      multiplierPerTier: 2,
      tiers,
      maxVisualBodies: 180,
      climaxCrushDurationSec: Math.min(4, durationSec * 0.15),
      counterLabel: heroName.toUpperCase(),
    };
    return {
      params: p as unknown as Record<string, unknown>,
      chapters: tiers.map((t, idx) => {
        const ts = Math.round(idx * tierDur);
        return { index: idx + 1, timeSec: ts, timestamp: formatTimestamp(ts), title: t.name };
      }),
    };
  }

  const envs: DramaEnvironment[] = ['cozy_house', 'rainy_street', 'sunny_park', 'luxury_mansion'];
  const segDur = Math.max(4, Math.round(durationSec / 4));
  const scenes: T3DramaScene[] = envs.map((env, idx) => {
    const startSec = idx * segDur;
    const endSec = idx === envs.length - 1 ? durationSec : (idx + 1) * segDur;
    return {
      id: `scene_${idx + 1}`,
      environment: env,
      weather: env === 'rainy_street' ? 'rain' : idx === 3 ? 'confetti' : 'clear',
      startSec,
      endSec,
      beats: [
        {
          timeSec: startSec,
          durationSec: Math.max(1, endSec - startSec),
          caption:
            lang === 'vi'
              ? idx === 0
                ? `${heroName} chia sẻ Star-Donut`
                : idx === 1
                  ? `${villainName} nổi cơn ghen tức!`
                  : idx === 2
                    ? `${heroName} đứng lên làm lại!`
                    : `${heroName} thành công rực rỡ!`
              : idx === 0
                ? `${heroName} shares a Star-Donut`
                : idx === 1
                  ? `${villainName} gets jealous!`
                  : idx === 2
                    ? `${heroName} bounces back!`
                    : `${heroName} wins big!`,
          heroExpression: idx === 1 ? 'crying' : idx === 3 ? 'happy' : 'surprised',
          villainExpression: idx === 3 ? 'panic' : idx === 1 ? 'evil' : 'smug',
          heroTarget: { x: 0.34, y: 0.64 },
          villainTarget: { x: 0.72, y: 0.58 },
          bgmMood: idx === 3 ? 'karma' : idx === 1 ? 'intense' : 'playful',
          sfx: idx === 1 ? 'heart_break' : idx === 3 ? 'victory_jingle' : 'pop',
        },
      ],
    };
  });
  const p: T3Params = {
    partNumber: 1,
    seriesTitle: topic.toUpperCase().slice(0, 32),
    cliffhangerText: lang === 'vi' ? 'PHẦN 2 NGÀY MAI — ĐĂNG KÝ NGAY!' : 'PART 2 TOMORROW — SUBSCRIBE!',
    scenes,
  };
  return {
    params: p as unknown as Record<string, unknown>,
    chapters: scenes.map((s, idx) => ({
      index: idx + 1,
      timeSec: s.startSec,
      timestamp: formatTimestamp(s.startSec),
      title: s.beats[0]?.caption ?? `Scene ${idx + 1}`,
    })),
  };
}

export function extractChapterOutline(config: EpisodeConfig): PromptDirectorChapterPreview[] {
  const p = config.params as Record<string, unknown>;
  const out: PromptDirectorChapterPreview[] = [];

  const pushAccumulated = (
    items: Array<Record<string, unknown>>,
    defaultPrefix: string,
    initialOffsetSec = 0,
  ): void => {
    let cursor = 0;
    const avgDur = Math.max(1, (config.durationSec - initialOffsetSec) / Math.max(1, items.length));
    items.forEach((item, idx) => {
      const t = idx === 0 ? 0 : Math.min(config.durationSec - 1, Math.round(cursor + initialOffsetSec));
      const title =
        typeof item.title === 'string'
          ? item.title
          : typeof item.name === 'string'
            ? item.name
            : `${defaultPrefix} ${idx + 1}`;
      const scenery = typeof item.scenery === 'string' ? (item.scenery as SceneryTheme) : undefined;
      out.push({
        index: idx + 1,
        timeSec: t,
        timestamp: formatTimestamp(t),
        title,
        scenery,
      });
      const dur = typeof item.durationSec === 'number' && item.durationSec > 0 ? item.durationSec : avgDur;
      cursor += dur;
    });
  };

  if (Array.isArray(p.acts) && p.acts.length > 0) {
    pushAccumulated(p.acts as Array<Record<string, unknown>>, 'Act');
  } else if (Array.isArray(p.rooms) && p.rooms.length > 0) {
    pushAccumulated(p.rooms as Array<Record<string, unknown>>, 'Door');
  } else if (Array.isArray(p.rounds) && p.rounds.length > 0) {
    pushAccumulated(p.rounds as Array<Record<string, unknown>>, 'Round');
  } else if (Array.isArray(p.bosses) && p.bosses.length > 0) {
    pushAccumulated(p.bosses as Array<Record<string, unknown>>, 'Boss');
  } else if (Array.isArray(p.stages) && p.stages.length > 0) {
    const ov = typeof p.overviewDurationSec === 'number' ? p.overviewDurationSec : 0;
    pushAccumulated(p.stages as Array<Record<string, unknown>>, 'Stage', ov);
  } else if (Array.isArray(p.levels) && p.levels.length > 0) {
    const co = typeof p.coldOpenDurationSec === 'number' ? p.coldOpenDurationSec : 0;
    pushAccumulated(p.levels as Array<Record<string, unknown>>, 'Level', co);
  } else if (Array.isArray(p.chapters) && p.chapters.length > 0) {
    pushAccumulated(p.chapters as Array<Record<string, unknown>>, 'Chapter');
  } else if (Array.isArray(p.scenes) && p.scenes.length > 0) {
    (p.scenes as Array<Record<string, unknown>>).forEach((sc, idx) => {
      const t = typeof sc.startSec === 'number' ? Math.round(sc.startSec) : Math.round((idx / Math.max(1, (p.scenes as unknown[]).length)) * config.durationSec);
      out.push({
        index: idx + 1,
        timeSec: t,
        timestamp: formatTimestamp(t),
        title: typeof sc.caption === 'string' ? sc.caption : `Scene ${idx + 1}`,
      });
    });
  } else {
    out.push({ index: 1, timeSec: 0, timestamp: '0:00', title: config.title });
  }

  return out;
}

export function compileLongFormPromptWithSummary(req: DirectorCompileRequest): PromptDirectorResult {
  const rawPrompt = sanitizeOriginalIpText((req.prompt ?? '').trim());
  const effectivePrompt =
    rawPrompt.length > 0
      ? rawPrompt
      : 'Pip embarks on an epic multi-world adventure against Vex';

  const format: VideoFormat = req.format === '9:16' ? '9:16' : '16:9';
  const fps: 30 | 60 = req.fps === 30 ? 30 : 60;
  const lang: 'vi' | 'en' = req.language ?? detectLanguageFromPrompt(effectivePrompt);

  const matchedBlueprint = matchHarvestedBlueprint(effectivePrompt);
  const templateId: TemplateId =
    req.templateId && req.templateId !== 'auto'
      ? req.templateId
      : matchedBlueprint
        ? matchedBlueprint.templateId
        : detectTemplateFromPrompt(effectivePrompt);

  const rangeKey = req.durationRange
    ? `${req.durationRange.minSec}-${req.durationRange.maxSec}`
    : String(req.durationSec ?? 180);
  const derivedSeed =
    typeof req.seed === 'number' && Number.isFinite(req.seed)
      ? Math.round(req.seed)
      : (hashSeed(202607, `${effectivePrompt}|${rangeKey}|${format}|${fps}|${templateId}`) % 900000) + 1000;
  const rng = createSeededRandom(derivedSeed);

  const explicit = extractExplicitSegmentCount(effectivePrompt);
  const resolved = resolveOrganicDuration(req, explicit.count, matchedBlueprint, rng);
  const durationSec = resolved.durationSec;
  const segmentCount = resolved.segmentCount;
  const totalDoorsLabel = explicit.labelTotal ?? segmentCount;

  const twistIds: readonly TwistEngineId[] = [
    'cosmic_tiny_anticlimax',
    'villain_bonus_level',
    'brik_disguise_sign_flip',
    'polaroid_heart_whiplash',
    'moon_overshoot_cactus',
  ];
  const twistId: TwistEngineId = matchedBlueprint?.twistId ?? rng.pick(twistIds);
  const twist = SIGNATURE_TWIST_ENGINES[twistId];

  // Copyright-safe original cast merged with optional user overrides
  const cast = cloneCast(DEFAULT_CAST);
  if (req.characters?.hero) {
    cast.hero = {
      ...cast.hero,
      ...req.characters.hero,
      name: sanitizeOriginalIpText(req.characters.hero.name?.trim() || cast.hero.name),
      palette: { ...cast.hero.palette, ...(req.characters.hero.palette ?? {}) },
      face: { ...cast.hero.face, ...(req.characters.hero.face ?? {}) },
      accessory: { ...cast.hero.accessory, ...(req.characters.hero.accessory ?? {}) },
      voiceProfile: { ...cast.hero.voiceProfile, ...(req.characters.hero.voiceProfile ?? {}) },
      trail: { ...cast.hero.trail, ...(req.characters.hero.trail ?? {}) },
    };
  }
  if (req.characters?.villain) {
    cast.villain = {
      ...cast.villain,
      ...req.characters.villain,
      name: sanitizeOriginalIpText(req.characters.villain.name?.trim() || cast.villain.name),
      palette: { ...cast.villain.palette, ...(req.characters.villain.palette ?? {}) },
      face: { ...cast.villain.face, ...(req.characters.villain.face ?? {}) },
      accessory: { ...cast.villain.accessory, ...(req.characters.villain.accessory ?? {}) },
      voiceProfile: { ...cast.villain.voiceProfile, ...(req.characters.villain.voiceProfile ?? {}) },
      trail: { ...cast.villain.trail, ...(req.characters.villain.trail ?? {}) },
    };
  }

  const heroName = cast.hero.name;
  const villainName = cast.villain.name;
  const topic = extractShortPromptTopic(effectivePrompt, lang);

  const extractedSceneries = extractSceneriesFromPrompt(
    effectivePrompt,
    segmentCount,
    rng,
    req.sceneryPreference ?? 'auto',
    templateId,
  );
  const sceneries: SceneryTheme[] = [];
  if (matchedBlueprint && (!req.sceneryPreference || req.sceneryPreference === 'auto')) {
    for (let idx = 0; idx < segmentCount; idx += 1) {
      const prev = sceneries[idx - 1];
      const base =
        idx < matchedBlueprint.scenerySequence.length
          ? matchedBlueprint.scenerySequence[idx]!
          : extractedSceneries[idx % extractedSceneries.length]!;
      sceneries.push(pickNonRepeatingScenery(base, prev, extractedSceneries));
    }
  } else {
    sceneries.push(...extractedSceneries);
  }

  let params: Record<string, unknown>;
  let chapters: PromptDirectorChapterPreview[];

  switch (templateId) {
    case 'T9_LongStoryAdventureMovie': {
      const built = buildT9StoryParams(
        topic,
        durationSec,
        segmentCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T7_Long100DoorsEscape': {
      const built = buildT7DoorsParams(
        topic,
        durationSec,
        segmentCount,
        totalDoorsLabel,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T8_LongEvolutionTournament': {
      const roundCount = explicit.count ?? computeChapterCount(durationSec, 4, 14);
      const built = buildT8TournamentParams(
        topic,
        durationSec,
        roundCount,
        sceneries,
        cast.hero,
        cast.villain,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T10_LongVsBossRush': {
      const bossCount = explicit.count ?? computeChapterCount(durationSec, 4, 14);
      const built = buildT10BossRushParams(
        topic,
        durationSec,
        bossCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T4_Long10LivesGauntlet': {
      const built = buildT4GauntletParams(topic, durationSec, segmentCount, sceneries, lang, rng, matchedBlueprint);
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T5_Long12StagesHeist': {
      const built = buildT5HeistParams(
        topic,
        durationSec,
        segmentCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T6_LongSizeComparison': {
      const built = buildT6SizeParams(durationSec, lang, villainName);
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    default: {
      const built = buildShortTemplateParams(templateId, topic, durationSec, heroName, villainName, lang);
      params = built.params;
      chapters = built.chapters;
      break;
    }
  }

  const foldedTopic = foldVietnamese(topic);
  const slugBase = sanitizeSlug(`dir_${templateId.slice(0, 3).toLowerCase()}_${foldedTopic}`, 'director_episode');
  const title = `${topic} — ${heroName} vs ${villainName}`;

  const rawHook = matchedBlueprint
    ? lang === 'vi'
      ? matchedBlueprint.hookVi.replace(/\bPIP\b/g, heroName.toUpperCase()).replace(/\bVEX\b/g, villainName.toUpperCase())
      : matchedBlueprint.hookEn.replace(/\bPIP\b/g, heroName.toUpperCase()).replace(/\bVEX\b/g, villainName.toUpperCase())
    : buildHookText(templateId, heroName, villainName, totalDoorsLabel, lang);
  const hookText = rawHook.length <= 40 ? rawHook : rawHook.slice(0, 39).trim();
  const ctaText =
    lang === 'vi'
      ? 'BÌNH LUẬN Ý TƯỞNG TẬP TIẾP THEO & ĐĂNG KÝ KÊNH!'
      : 'COMMENT THE NEXT CHALLENGE & SUBSCRIBE!';

  const audioScaleMap: Record<TemplateId, MusicalScale> = {
    T1_ShortsPhysicsNote: 'pentatonic_major',
    T2_ShortsMultiplier: 'pentatonic_minor',
    T3_ShortsDrama3Part: 'minor',
    T4_Long10LivesGauntlet: 'pentatonic_major',
    T5_Long12StagesHeist: 'pentatonic_minor',
    T6_LongSizeComparison: 'lydian',
    T7_Long100DoorsEscape: 'pentatonic_minor',
    T8_LongEvolutionTournament: 'major',
    T9_LongStoryAdventureMovie: 'lydian',
    T10_LongVsBossRush: 'minor',
  };

  const instrumentMap: Record<TemplateId, NoteInstrument> = {
    T1_ShortsPhysicsNote: 'marimba',
    T2_ShortsMultiplier: 'soft_synth',
    T3_ShortsDrama3Part: 'kalimba',
    T4_Long10LivesGauntlet: 'marimba',
    T5_Long12StagesHeist: 'soft_synth',
    T6_LongSizeComparison: 'kalimba',
    T7_Long100DoorsEscape: 'soft_synth',
    T8_LongEvolutionTournament: 'marimba',
    T9_LongStoryAdventureMovie: 'kalimba',
    T10_LongVsBossRush: 'soft_synth',
  };

  const chapterLines = chapters.map((ch) => `${ch.timestamp} ${ch.title}`).join('\n');
  const uniqueSceneries: SceneryTheme[] = [];
  for (const s of sceneries) {
    if (!uniqueSceneries.includes(s)) uniqueSceneries.push(s);
  }

  const titleSuggestions =
    lang === 'vi'
      ? [
          title,
          `${heroName} Đối Đầu ${villainName}: ${topic}!`,
          `Liệu ${heroName} Có Vượt Qua ${chapters.length} Thử Thách Không?!`,
        ]
      : [
          title,
          `${heroName} vs ${villainName}: ${topic}!`,
          `Can ${heroName} Survive All ${chapters.length} Chapters?!`,
        ];

  const hashtags =
    lang === 'vi'
      ? [
          '#BallVerse',
          '#HoatHinh2D',
          '#Animation',
          format === '9:16' ? '#Shorts' : '#PhimHoatHinh',
          '#Cartoon',
          `#${sanitizeSlug(heroName, 'Pip')}`,
        ]
      : [
          '#BallVerse',
          '#2DAnimation',
          '#Cartoon',
          format === '9:16' ? '#Shorts' : '#FullEpisode',
          '#Physics',
          `#${sanitizeSlug(heroName, 'Pip')}`,
        ];

  const description =
    lang === 'vi'
      ? `${heroName} và đồng đội bước vào hành trình "${topic}" trước loạt bẫy cực gắt từ ${villainName}!\n\nMục lục phân cảnh:\n${chapterLines}`
      : `${heroName} takes on "${topic}" against ${villainName}'s wildest gauntlet!\n\nEpisode Chapters:\n${chapterLines}`;

  const pinnedComment =
    lang === 'vi'
      ? `Bạn thích phân cảnh nào nhất trong "${topic}"? Bình luận thử thách tiếp theo cho ${heroName} & ${villainName} nhé!`
      : `Which chapter in "${topic}" was your favorite? Comment what ${heroName} & ${villainName} should do next!`;

  const config: EpisodeConfig = {
    schemaVersion: '1.0',
    id: slugBase,
    title,
    slug: slugBase,
    templateId,
    format,
    fps,
    durationSec,
    seed: derivedSeed,
    hookText,
    ctaText,
    partBadge: templateId === 'T3_ShortsDrama3Part' ? 'PART 1' : null,
    characters: cast,
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.82,
      sfxVolume: 0.88,
      bgmVolume: 0.46,
      scale: audioScaleMap[templateId],
      instrument: instrumentMap[templateId],
      bgmEnabled: true,
      bgmMood: templateId === 'T7_Long100DoorsEscape' || templateId === 'T5_Long12StagesHeist' ? 'scheming' : 'playful',
    },
    thumbnail: buildThumbnailConfig(templateId, totalDoorsLabel, lang),
    simulation: {
      speedMultiplier: 1.0,
      particleDensity: durationSec >= 240 ? 0.85 : 1.0,
      screenShakeIntensity: 1.0,
      hitStopEnabled: true,
    },
    youtubeMeta: {
      titleSuggestions,
      description,
      hashtags,
      pinnedComment,
    },
    params,
  };

  return {
    config,
    summary: {
      templateId,
      durationSec,
      formattedDuration: formatTimestamp(durationSec),
      fps,
      language: lang,
      estimatedChapters: chapters.length,
      sceneries: uniqueSceneries,
      chapters,
      blueprintId: matchedBlueprint?.id,
      twistId,
    },
  };
}

export function compileLongFormPrompt(req: DirectorCompileRequest): EpisodeConfig {
  return compileLongFormPromptWithSummary(req).config;
}
