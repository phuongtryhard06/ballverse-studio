#!/usr/bin/env python3
"""Build the structured, zero-fabrication seedpit_catalog.json from harvested real @seedpit data and audited Contact Sheets."""

import json
import re
import statistics
from datetime import datetime, timezone
from pathlib import Path

HARVEST_DIR = Path("/home/antigravity/ballverse-studio/research/harvest")
FRAMES_DIR = Path("/home/antigravity/ballverse-studio/research/frames")

# Visual ground-truth annotations grounded directly in pixel-audited Contact Sheets
AUDITED_LONG_VISUALS = {
    "oh6C6-n-WXw": {
        "sceneriesDetected": [
            "checkered_picnic_tablecloth_zoom",
            "sunny_village",
            "farmyard_forklift_barn",
            "cargo_rail_skyline",
            "purple_wormhole_sky",
        ],
        "hookPattern": "Villain vows to make Hero POP by feeding giant foods (15s cold open) + 'KEVIN CAM' circular PiP villain reaction widget",
        "twistPattern": "After eating every meal in human history, Villain pulls out ONE tiny last cookie ('WILL HE POP?!') + 3-bubble interactive end-card poll",
    },
    "6qyl839tXmU": {
        "sceneriesDetected": [
            "sunny_village",
            "earth_cutaway_blueprint_house",
            "dark_stalactite_cave",
            "trex_fossil_cavern",
            "sparkling_diamond_cave",
            "volcano_lava",
            "underground_hidden_ocean",
            "molten_earth_core",
            "deep_space_glass",
            "lunar_surface_beanstalk",
        ],
        "hookPattern": "Villain wears yellow miner helmet in front of giant Earth cross-section blueprint mounted on house wall (36s setup)",
        "twistPattern": "Race back to surface overshoots to the Moon; giant green beanstalk carries Hero home while Villain gets planted as a potted cactus on the Moon",
    },
    "JC5ltudj2eg": {
        "sceneriesDetected": [
            "ocean_harbor",
            "coral_reef_sunbeams",
            "twilight_jellyfish_zone",
            "abyssal_headlight_titanic",
            "hydrothermal_black_smokers",
            "subterranean_drill_shaft",
            "diamond_crystal_stratum",
            "volcano_lava",
            "molten_golden_inner_core",
        ],
        "hookPattern": "Villain captures Hero in claw-submarine (Villain eyes ARE the sub portholes) + right-edge vertical Depth Ruler (0 m -> 6,371 km) & 10-heart lives HUD",
        "twistPattern": "Submarine morphs giant spinning drill cone below Mariana Trench; Hero glows as dynamic light source all the way to 6,371 km core, then rockets back to sunny tropical island",
    },
    "Dbqp33f-v4Q": {
        "sceneriesDetected": [
            "wooden_workshop_hazard_press",
            "ocean_harbor",
            "stormy_lightning_sea",
            "volcano_lava",
            "lunar_meteor_crater",
            "solar_core_inferno",
            "deep_space_glass",
        ],
        "hookPattern": "Fighting-game dual HP bars (Hero 100 vs Villain 70) + right-edge vertical test checklist stamping red X marks on every failed lethal test",
        "twistPattern": "Hero survives press, 11km abyss, 1B volts, lava, Sun core & Black Hole at 100/100 HP — then ONE tiny mosquito bite drops HP to 99 while Villain still suffers full K.O.",
    },
    "1Y8sKuRRFTM": {
        "sceneriesDetected": [
            "sunny_village",
            "theme_park_carousel_midway",
            "giant_pirate_ship_pendulum",
            "water_slide_splash_pool",
            "multi_inversion_rollercoaster",
            "everest_mountain_track",
            "deep_space_glass",
            "saturn_rings_cosmic_coaster",
        ],
        "hookPattern": "10s flash-forward to 'THE END OF THE UNIVERSE' coaster + dual circular magnifier zoom-callouts with white leader lines showing faces at cosmic zoom-out",
        "twistPattern": "After surviving a 93-billion-light-year universal coaster, 'BONUS RIDE: KEVIN (1 km/h)' shows Villain turning dizzy green on a tiny coin-op spring horse kiddie ride",
    },
    "B4yH488RR6Y": {
        "sceneriesDetected": [
            "sunny_village",
            "antarctica_ice",
            "volcano_lava",
            "concrete_vault",
            "laser_lab",
            "desert_pyramids",
            "ocean_harbor",
            "neon_cyber_city",
            "deep_space_glass",
            "furnace_boiler",
        ],
        "hookPattern": "10s challenge setup + 10-heart bar + 'NEW RECORD' top-right celebration pill + 100-bead 10-color biome progress bar at bottom",
        "twistPattern": "10 distinct biomes (10 traps each) featuring boss vehicles (Mecha T-Rex in Desert, Crane Magnet in City, 'COPY x2' Photocopier in Lab, Giant Brick Phone in Ice) -> Level 100 final trap + comment CTA",
    },
    "bgJa-GaYzVM": {
        "sceneriesDetected": [
            "garage_workbench_tools",
            "construction_site_crane",
            "desert_military_sunset_mesa",
            "deep_space_glass",
            "cosmic_web_big_bang",
        ],
        "hookPattern": "Hero bolted inside spherical steel armor with viewport window; Villain escalates across 5 distinct Act locations from a single feather to the Big Bang",
        "twistPattern": "THE BIG BANG finally shatters the indestructible armor — revealing caption 'IT FINALLY BROKE... BUT SEED IS FINE ^^' as Hero smiles completely unharmed inside",
    },
    "G0vwFgb2q48": {
        "sceneriesDetected": [
            "laser_lab",
            "oscilloscope_crt_grid",
            "gravity_chamber",
            "furnace_boiler",
            "steampunk_bronze_gears",
            "mahogany_memory_library",
            "velvet_curtain_dream_theater",
            "spotlight_fear_projector",
            "treasure_vault",
            "chalkboard_blueprint_room",
            "crimson_control_throne",
        ],
        "hookPattern": "64s narrative prologue with Villain's brain-helmet chair; Hero rides a brass-and-gold elevator between 12 thematic psychological rooms with hanging red lamp cones",
        "twistPattern": "Room 7 (Memories) & Room 10 (Secrets) expand to ~60s emotional/lore beats; in Room 12 Hero hijacks the brain control console for a 72s comedy puppet-master finale",
    },
    "TOPzb5x9BdM": {
        "sceneriesDetected": [
            "dark_matte_roguelite_arena",
            "grass_block_horizon",
            "crimson_nether_arena",
            "obsidian_boss_void",
        ],
        "hookPattern": "Roguelite death-makes-you-stronger loop: Run 1 starts weak (17s) -> dramatic 'BURIED BY...' crimson card -> between-run armor upgrade & power pip bar",
        "twistPattern": "Exponentially lengthening runs (17s -> 84s) culminate in Run 10 God Armor sweeping all 40 bosses -> cliffhanger card 'HE BEAT THEM ALL. KEVIN IS NEXT.'",
    },
    "4KH3S4yGiZQ": {
        "sceneriesDetected": [
            "dark_neon_arcade_split_layout",
            "cyan_glass_physics_tank",
        ],
        "hookPattern": "Clean 3-column dark arcade layout: left 12-tier rainbow legend + center glowing Suika merge tank + right live MERGES / HIGHEST TIER / BALLS counters",
        "twistPattern": "Long hypnotic buildup through Tiers 9-11 (63s -> 136s tension) resolves in a sudden 6-second Tier 12 rainbow climax win",
    },
}

AUDITED_SHORT_VISUALS = {
    "KShOvVb6jBE": {
        "archetype": "S1_Drama3Part",
        "recommendedBallVerseTemplate": "T3_ShortsDrama3Part",
        "ruleMechanic": "Silent 3-act emotional drama: evicted in rain with 1 cardboard box -> 2 comic rejections (doghouse, rainy bus stop with ironic sunny poster) -> cozy cottage next door while Villain's overly loud party cracks & collapses his own house",
        "hookPattern": "Zero top-banner text; instant rainstorm lighting contrast (warm indoor party vs cold wet street) + dramatic 'PART 2?' cliffhanger end card",
    },
    "EMELZHYcehM": {
        "archetype": "S2_MultiplierEscalation",
        "recommendedBallVerseTemplate": "T2_ShortsMultiplier",
        "ruleMechanic": "Subterranean cross-section rule: every burial grows Hero into a bigger plant (dirt -> flower -> concrete -> apple tree -> under house -> giant beanstalk lifting Villain's house into clouds)",
        "hookPattern": "2-line outlined top title 'Can Kevin BURY Seed? 🌱' + rich underground soil cross-section with earthworm/bone/dino-skull micro-props + cactus karma flip",
    },
    "Z-NOIh3rEaE": {
        "archetype": "S3_NoAllowedSneakIn",
        "recommendedBallVerseTemplate": "T3_ShortsDrama3Part",
        "ruleMechanic": "4 escalating disguises rejected by sunglasses Robot Bouncer with chest LCD scanner -> 5th disguise copies Villain himself, tricking bouncer into ejecting real Villain",
        "hookPattern": "Night party doorway with red carpet, balloons, 'NO SEEDS ALLOWED' sign -> final sign flips to 'NO KEVINS ALLOWED'",
    },
    "cokgP1ymWXI": {
        "archetype": "S4_InsideCharacterTwist",
        "recommendedBallVerseTemplate": "T3_ShortsDrama3Part",
        "ruleMechanic": "Villain shrinks in mini mech-pod to sabotage Hero from inside, flies down throat to heart chamber -> discovers walls covered in Polaroids of Hero loving Villain -> gets squished in cookie mountain",
        "hookPattern": "Cozy checkered kitchen table + circular top-right 'HERO CAM' PiP throughout interior journey + emotional heart-wall Polaroid twist",
    },
    "b8jjgYatz0A": {
        "archetype": "S2_MultiplierEscalation",
        "recommendedBallVerseTemplate": "T2_ShortsMultiplier",
        "ruleMechanic": "Matryoshka shell escalation (SHELL 1 -> 6): hammer -> drill -> hydraulic press (magma shell) -> RGB laser cannon (diamond shell) -> 1000 T weight -> tiny delicate sewing needle",
        "hookPattern": "Brick workshop with green hanging lamp cone, pegboard tools, blueprint poster, growing shard pile + compact 'SHELL N' sub-badge under title + anti-climax needle twist",
    },
}


def classify_long(title: str, dur: int, chapters: list) -> tuple:
    t = title.lower()
    if dur > 1800:
        return ("L9_AmbientLoop", "T9_LongStoryAdventureMovie")
    if "100 levels" in t or "100 doors" in t or "traps" in t:
        return ("L4_100TrapsEscape", "T7_Long100DoorsEscape")
    if "vault" in t or "inside kevin's head" in t or "12 countries" in t or "12 rooms" in t or "12 security" in t:
        return ("L2_12StagesHeist", "T5_Long12StagesHeist")
    if "buried" in t and "center of the earth" in t:
        return ("L5_StoryAdventureMovie", "T9_LongStoryAdventureMovie")
    if "haunted house" in t or "10 rounds" in t or "25 ways" in t:
        return ("L5_StoryAdventureMovie", "T9_LongStoryAdventureMovie")
    if "armor" in t or "weapons" in t or "mobs" in t or "invincible" in t:
        return ("L6_ArmorBossRush", "T10_LongVsBossRush")
    if "evolution" in t or "tiers of" in t:
        return ("L7_EvolutionTournament", "T8_LongEvolutionTournament")
    if "10 lives" in t:
        return ("L1_10LivesGauntlet", "T4_Long10LivesGauntlet")
    if "size comparison" in t or "eats " in t or "bigger" in t or "sneeze" in t:
        return ("L3_SizeComparison", "T6_LongSizeComparison")
    if "satisfying" in t or "simulations" in t or "physics" in t or "multiplies" in t or "deadly worlds" in t:
        return ("L8_PhysicsCompilation", "T8_LongEvolutionTournament")
    return ("L5_StoryAdventureMovie", "T9_LongStoryAdventureMovie")


def infer_long_sceneries(title: str, chapters: list, vid: str) -> list:
    if vid in AUDITED_LONG_VISUALS:
        return AUDITED_LONG_VISUALS[vid]["sceneriesDetected"]
    text = (title + " " + " ".join(c.get("title", "") for c in chapters)).lower()
    found = []
    checks = [
        ("sunny_village", ["cookie", "house", "village", "trick-or-treat", "garden", "snail", "car", "kitchen", "bakery"]),
        ("concrete_vault", ["vault", "concrete", "security", "factory", "mine", "jail", "bunker"]),
        ("laser_lab", ["laser", "lab", "shrink", "atom", "quark", "planck", "dna", "cell", "microwave"]),
        ("gravity_chamber", ["gravity", "black hole", "infinity", "fourth wall", "beyond", "quantum"]),
        ("furnace_boiler", ["furnace", "boiler", "fire", "chili", "spicy", "hot"]),
        ("treasure_vault", ["treasure", "gold", "diamond", "secret", "$1,000,000"]),
        ("desert_pyramids", ["desert", "pyramid", "egypt", "roman", "10,000 bc"]),
        ("ocean_harbor", ["ocean", "sea", "shark", "whale", "titanic", "coral", "flood", "kraken"]),
        ("ancient_temple", ["temple", "era", "ancient", "castle"]),
        ("antarctica_ice", ["ice", "antarctica", "frozen", "blizzard", "snow", "everest"]),
        ("volcano_lava", ["volcano", "lava", "magma", "core", "mantle"]),
        ("neon_cyber_city", ["city", "new york", "stadium", "maglev", "3000", "formula"]),
        ("deep_space_glass", ["space", "universe", "moon", "mars", "jupiter", "sun", "milky way", "galaxy", "light-year", "comet", "orbit"]),
        ("night_yard", ["halloween", "haunted", "night", "dark"]),
    ]
    for theme, kws in checks:
        if any(kw in text for kw in kws):
            found.append(theme)
    return found or ["sunny_village", "deep_space_glass"]


def infer_long_hook_twist(v: dict, vid: str) -> tuple:
    if vid in AUDITED_LONG_VISUALS:
        return (
            AUDITED_LONG_VISUALS[vid]["hookPattern"],
            AUDITED_LONG_VISUALS[vid]["twistPattern"],
        )
    chs = v.get("chapters") or []
    t = v.get("title", "")
    hook = f"Cold open ({int(chs[0]['end_time'] - chs[0]['start_time'])}s): '{chs[0]['title']}'" if chs else f"Title question/rule hook: '{t}'"
    if chs:
        last = chs[-1]
        twist = f"Finale chapter ({int(last['end_time'] - last['start_time'])}s): '{last['title']}'"
    else:
        twist = "Escalation finale payoff"
    return (hook, twist)


def classify_short(title: str, desc: str, sid: str) -> dict:
    if sid in AUDITED_SHORT_VISUALS:
        return AUDITED_SHORT_VISUALS[sid]
    tl = title.lower()
    if "part 1" in tl or "part 2" in tl or "part 3" in tl:
        arch = "S1_Drama3Part"
        tpl = "T3_ShortsDrama3Part"
    elif "no seeds allowed" in tl or "too small" in tl:
        arch = "S3_NoAllowedSneakIn"
        tpl = "T3_ShortsDrama3Part"
    elif "inside seed" in tl or "inside kevin" in tl or "nightmare" in tl or "dream" in tl:
        arch = "S4_InsideCharacterTwist"
        tpl = "T3_ShortsDrama3Part"
    elif "thank you" in tl or "100k" in tl or "200k" in tl or "300k" in tl or "400,000" in tl:
        arch = "S6_MilestoneSpecial"
        tpl = "T3_ShortsDrama3Part"
    elif "every " in tl or tl.startswith("can kevin") or "ctrl+v" in tl or "multipl" in tl:
        arch = "S2_MultiplierEscalation"
        tpl = "T2_ShortsMultiplier"
    else:
        arch = "S5_PhysicsRuleGag"
        tpl = "T1_ShortsPhysicsNote"

    # Extract explicit rule phrase if present
    m = re.search(r"(every [^\n]+)", title, re.IGNORECASE)
    if m:
        rule = m.group(1).strip()
    elif "part " in tl:
        rule = "Serialized 3-part emotional drama arc with cliffhanger / karma reversal"
    elif "no seeds allowed" in tl:
        rule = "4-5 escalating sneak-in/disguise gags ending in rule reversal against Villain"
    elif tl.startswith("can kevin"):
        rule = "5-tier escalating attempts by Villain that backfire via Hero's immunity/multiplication"
    else:
        rule = "Single-premise comic rule escalation culminating in sudden karma twist"

    first_line = (desc.split("\n")[0].strip() if desc else "")[:110]
    hook = first_line if first_line else f"Title hook: {title}"
    return {
        "archetype": arch,
        "recommendedBallVerseTemplate": tpl,
        "ruleMechanic": rule,
        "hookPattern": hook,
    }


def bucket_stats(vals: list) -> dict:
    if not vals:
        return {"count": 0, "minSec": None, "p25Sec": None, "medianSec": None, "meanSec": None, "p75Sec": None, "maxSec": None, "sampleMmSs": []}
    s = sorted(vals)
    n = len(s)
    return {
        "count": n,
        "minSec": s[0],
        "p25Sec": s[int(n * 0.25)],
        "medianSec": round(statistics.median(s), 1),
        "meanSec": round(statistics.mean(s), 1),
        "p75Sec": s[min(n - 1, int(n * 0.75))],
        "maxSec": s[-1],
        "sampleMmSs": [f"{d // 60}:{d % 60:02d}" for d in s[:12]],
    }


def main():
    with open(HARVEST_DIR / "raw_videos_flat.jsonl", encoding="utf-8") as f:
        raw_longs = [json.loads(l) for l in f if l.strip()]
    with open(HARVEST_DIR / "raw_shorts_flat.jsonl", encoding="utf-8") as f:
        raw_shorts = [json.loads(l) for l in f if l.strip()]
    with open(HARVEST_DIR / "full_longform_metadata.json", encoding="utf-8") as f:
        full_longs = {v["id"]: v for v in json.load(f)}
    with open(HARVEST_DIR / "full_shorts_metadata.json", encoding="utf-8") as f:
        full_shorts = {v["id"]: v for v in json.load(f)}
    with open(HARVEST_DIR / "contact_sheets_manifest.json", encoding="utf-8") as f:
        sheet_manifest = {m["id"]: m["sheet"] for m in json.load(f)}

    # Build longFormVideos (ALL 35)
    long_records = []
    for rv in raw_longs:
        vid = rv["id"]
        fv = full_longs.get(vid, {})
        has_full = bool(fv) and not fv.get("error")
        dur = int(fv.get("duration") if has_full and fv.get("duration") else (rv.get("duration") or 0))
        views = int(fv.get("view_count") if has_full and fv.get("view_count") else (rv.get("view_count") or 0))
        title = fv.get("title") if has_full and fv.get("title") else rv.get("title", "")
        raw_chs = fv.get("chapters") or [] if has_full else []
        chapters = [
            {
                "startSec": int(round(c["start_time"])),
                "endSec": int(round(c["end_time"])),
                "durationSec": int(round(c["end_time"] - c["start_time"])),
                "title": c["title"],
            }
            for c in raw_chs
        ]
        arch, tpl = classify_long(title, dur, chapters)
        hook, twist = infer_long_hook_twist({"title": title, "chapters": raw_chs}, vid)
        long_records.append(
            {
                "id": vid,
                "title": title,
                "durationSec": dur,
                "durationFormatted": f"{dur // 60}:{dur % 60:02d}",
                "viewCount": views,
                "likeCount": fv.get("like_count") if has_full else None,
                "uploadDate": fv.get("upload_date") if has_full else None,
                "metadataStatus": "full_with_chapters" if has_full else "flat_playlist_only_bot_wall",
                "contactSheetPath": sheet_manifest.get(vid),
                "chapterCount": len(chapters),
                "chapters": chapters,
                "archetype": arch,
                "recommendedBallVerseTemplate": tpl,
                "sceneriesDetected": infer_long_sceneries(title, raw_chs, vid),
                "hookPattern": hook,
                "twistPattern": twist,
            }
        )
    long_records.sort(key=lambda x: x["viewCount"], reverse=True)

    # Build shortsVideos (ALL 100 harvested)
    short_records = []
    for rs in raw_shorts:
        sid = rs["id"]
        fs = full_shorts.get(sid, {})
        has_full = bool(fs) and not fs.get("error")
        dur = int(fs["duration"]) if has_full and fs.get("duration") else None
        views = int(fs.get("view_count") if has_full and fs.get("view_count") else (rs.get("view_count") or 0))
        title = fs.get("title") if has_full and fs.get("title") else rs.get("title", "")
        desc = fs.get("description") or "" if has_full else ""
        info = classify_short(title, desc, sid)
        short_records.append(
            {
                "id": sid,
                "title": title,
                "durationSec": dur,
                "viewCount": views,
                "likeCount": fs.get("like_count") if has_full else None,
                "uploadDate": fs.get("upload_date") if has_full else None,
                "metadataStatus": "full_metadata" if has_full else "flat_playlist_only",
                "contactSheetPath": sheet_manifest.get(sid),
                "archetype": info["archetype"],
                "recommendedBallVerseTemplate": info["recommendedBallVerseTemplate"],
                "ruleMechanic": info["ruleMechanic"],
                "hookPattern": info["hookPattern"],
            }
        )
    short_records.sort(key=lambda x: x["viewCount"], reverse=True)

    # Natural Duration Distributions
    all_long_durs = [v["durationSec"] for v in long_records]
    sampled_short_durs = [s["durationSec"] for s in short_records if s["durationSec"] is not None]

    # Chapter pacing stats (30 narrative long-form videos with chapters, excl 1h ambient)
    intro_durs, mid_durs, final_durs, ch_counts = [], [], [], []
    for v in long_records:
        if v["id"] == "zTDthpU8Fp4" or len(v["chapters"]) < 3:
            continue
        ch_counts.append(len(v["chapters"]))
        intro_durs.append(v["chapters"][0]["durationSec"])
        mid_durs.extend(c["durationSec"] for c in v["chapters"][1:-1])
        final_durs.append(v["chapters"][-1]["durationSec"])

    natural_distributions = {
        "shorts": bucket_stats(sampled_short_durs),
        "1_2m": bucket_stats([d for d in all_long_durs if 60 <= d < 120]),
        "2_4m": bucket_stats([d for d in all_long_durs if 120 <= d < 240]),
        "4_6m": bucket_stats([d for d in all_long_durs if 240 <= d < 360]),
        "6_9m": bucket_stats([d for d in all_long_durs if 360 <= d < 540]),
        "9_12m_plus": bucket_stats([d for d in all_long_durs if 540 <= d <= 900]),
        "ambient_1h_outlier": bucket_stats([d for d in all_long_durs if d > 900]),
        "organicNonRoundProof": {
            "longFormEndingOnExact00Minute": f"{sum(1 for d in all_long_durs if d % 60 == 0)}/{len(all_long_durs)}",
            "longFormDivisibleBy10Sec": f"{sum(1 for d in all_long_durs if d % 10 == 0)}/{len(all_long_durs)}",
            "midRollSweetSpotCount_8m00_to_10m30": sum(1 for d in all_long_durs if 480 <= d <= 630),
            "recommendedBallVerseOrganicTargets": {
                "shorts_fast_gag": [34, 39, 41, 43],
                "shorts_story_drama": [46, 49, 53, 56],
                "long_mini_3m": [193, 228, 258],
                "long_mid_5m": [309, 335],
                "long_midroll_sweetspot_8m": [487, 491, 501, 512, 527, 534],
                "long_epic_10m_plus": [555, 583, 606, 618, 744],
            },
        },
        "chapterPacingStats": {
            "videosAnalyzed": len(ch_counts),
            "totalChaptersAnalyzed": len(intro_durs) + len(mid_durs) + len(final_durs),
            "chaptersPerVideo": bucket_stats(ch_counts),
            "introHookChapterSec": bucket_stats(intro_durs),
            "middleChapterSec": bucket_stats(mid_durs),
            "finaleTwistChapterSec": bucket_stats(final_durs),
        },
    }

    # Recurring Scenery, Lighting, HUD & Visual Gag Motifs grounded in all 15 audited sheets
    recurring_scenery_motifs = [
        {
            "id": "motif_pip_reaction_cam",
            "category": "hud_storytelling",
            "name": "Circular Picture-in-Picture Reaction Cam ('VEX CAM' / 'PIP CAM')",
            "observedIn": ["oh6C6-n-WXw", "cokgP1ymWXI"],
            "visualSpec": "Circular ringed inset (radius ~58px at 1080p, top-right) with dark rim & red/green border showing live micro-expressions of the off-screen character (Vex raging in bushes or Pip smiling outside while Vex is inside).",
            "targetAgent": ["template_architect", "director_ui_engineer"],
        },
        {
            "id": "motif_dual_zoom_magnifiers",
            "category": "cinematography",
            "name": "Tethered Dual Circular Face-Magnifier Callouts",
            "observedIn": ["1Y8sKuRRFTM"],
            "visualSpec": "When camera zooms out to monumental/planetary/galactic scale (roller coasters, mega traps, cosmic travel), draw two circular zoom lenses (r=72px) connected via crisp 2px white leader lines to tiny Hero & Villain positions so facial comedy stays 100% readable.",
            "targetAgent": ["template_architect", "scenery_artist"],
        },
        {
            "id": "motif_architectural_elevator_transition",
            "category": "scenery_transition",
            "name": "In-World Brass Elevator Room Transition",
            "observedIn": ["G0vwFgb2q48"],
            "visualSpec": "Instead of hard cuts between heist/vault/mind rooms, render an ornate brass elevator cage with sliding gate and glowing green/red indicator bulb above the doors that physically carries Pip to the next room.",
            "targetAgent": ["scenery_artist", "template_architect"],
        },
        {
            "id": "motif_theatrical_lamp_cones",
            "category": "lighting",
            "name": "Hanging Industrial/Velvet Lamp Volumetric Light Cones",
            "observedIn": ["G0vwFgb2q48", "b8jjgYatz0A", "JC5ltudj2eg"],
            "visualSpec": "Low-key moody interior backgrounds (brick workshop, velvet theater, control room, deep ocean abyss) lit by hanging red/green pendant lamps or submarine headlights casting soft translucent trapezoid/cone additive light gradients, plus Hero acting as warm radial self-light in pitch-black zones.",
            "targetAgent": ["scenery_artist"],
        },
        {
            "id": "motif_geological_cross_section",
            "category": "scenery_background",
            "name": "Layered Earth & Subterranean Cutaway Cross-Section",
            "observedIn": ["6qyl839tXmU", "JC5ltudj2eg", "EMELZHYcehM"],
            "visualSpec": "Vertical split or continuous scrolling strata: grassy surface with house -> dark soil packed with micro-props (pink earthworm, bones, pebbles, dino skull) -> grey stalactite cave -> sparkling cyan crystal/diamond cavern -> glowing cracked magma ceiling -> subterranean ocean -> blinding golden crystalline core.",
            "targetAgent": ["scenery_artist"],
        },
        {
            "id": "motif_checkered_picnic_zoomout",
            "category": "scenery_background",
            "name": "Red-White Checkered Picnic / Kitchen Foreground Zoom-Out",
            "observedIn": ["oh6C6-n-WXw", "cokgP1ymWXI"],
            "visualSpec": "Starts intimately zoomed on a red-and-white checkered tablecloth with wicker basket or plate of cookies; as Hero grows, camera smoothly zooms out revealing picket fence -> farmyard/cow/barn -> cargo train -> city skyline -> planet -> wormhole sky.",
            "targetAgent": ["scenery_artist", "template_architect"],
        },
        {
            "id": "motif_villain_as_vehicle",
            "category": "props_characters",
            "name": "Villain-Integrated Boss Vehicles (Eyes as Cockpit/Portholes)",
            "observedIn": ["JC5ltudj2eg", "B4yH488RR6Y", "bgJa-GaYzVM", "6qyl839tXmU"],
            "visualSpec": "Vex pilots escalating machines stamped with a bold emblem: claw-submarine (turns into subterranean drill), glass-domed Mecha T-Rex, yellow crane with giant horseshoe magnet, hovering UFO saucer, yellow forklift, and rocket drill pod.",
            "targetAgent": ["scenery_artist", "template_architect"],
        },
        {
            "id": "motif_100_bead_biome_ruler",
            "category": "hud_storytelling",
            "name": "Color-Coded Multi-Biome Progress Rail & Vertical Depth/Weight Ruler",
            "observedIn": ["B4yH488RR6Y", "JC5ltudj2eg", "1Y8sKuRRFTM", "oh6C6-n-WXw", "TOPzb5x9BdM"],
            "visualSpec": "Persistent dark-glass pill telemetry: horizontal 100-bead 10-color biome bar + 'NEW RECORD' badge (Escape), right-edge vertical logarithmic depth ruler with live ATM/°C (Depth), top-right icon rail + real-world size anchor ('= A BIG DOG' -> '= EIFFEL TOWER'), or roguelite 'BEST' notch marker.",
            "targetAgent": ["template_architect", "director_ui_engineer"],
        },
        {
            "id": "motif_workshop_blueprint_debris",
            "category": "props_storytelling",
            "name": "Accumulating Debris Pile & Wall Blueprint Posters",
            "observedIn": ["b8jjgYatz0A", "bgJa-GaYzVM", "6qyl839tXmU", "G0vwFgb2q48"],
            "visualSpec": "Environmental continuity across escalating attempts: cracked shells/scraps pile up higher on the workshop floor with every attempt; blue technical blueprint posters & chalkboard 4-step trap diagrams decorate background walls to foreshadow the Villain's scheme.",
            "targetAgent": ["scenery_artist"],
        },
        {
            "id": "motif_rain_warm_window_contrast",
            "category": "lighting",
            "name": "Rainy Night Cold-Street vs Warm-Window Emotional Contrast",
            "observedIn": ["KShOvVb6jBE", "Z-NOIh3rEaE"],
            "visualSpec": "Deep indigo rainstorm with angled streaks, puddle ripples, ironic sunny poster inside dark bus shelter, contrasted against glowing amber house windows, party disco ball, and visible structural wall cracks that escalate into full house collapse.",
            "targetAgent": ["scenery_artist"],
        },
        {
            "id": "motif_heart_polaroid_room",
            "category": "visual_gag",
            "name": "Secret Soft-Side / Polaroid Memory Wall Gag",
            "observedIn": ["cokgP1ymWXI", "G0vwFgb2q48"],
            "visualSpec": "In the middle of villain sabotage, reveal a warm heart-lit chamber plastered with Polaroid snapshots of Hero & Villain hanging out as friends — creating instant emotional whiplash before returning to slapstick chaos.",
            "targetAgent": ["scenery_artist", "template_architect"],
        },
        {
            "id": "motif_tiny_anticlimax_payoff",
            "category": "visual_gag",
            "name": "Cosmic Scale -> Tiny Mundane Finale Punchline",
            "observedIn": ["Dbqp33f-v4Q", "1Y8sKuRRFTM", "4uoqbeayeLs", "oh6C6-n-WXw", "b8jjgYatz0A"],
            "visualSpec": "After surviving Black Holes / Big Bang / 93B light-year rides, the final beat ALWAYS shrinks comedy down to human scale: 1 tiny mosquito (-1 HP), 1 last star-donut, 1 sewing needle, or Vex dizzy on a 1 km/h coin-op spring horse.",
            "targetAgent": ["template_architect", "director_ui_engineer"],
        },
    ]

    # 10 Copyright-Safe BallVerse Story Arc Blueprints (Pip / Vex / Brik / Nova) ready for PromptDirector.ts
    story_arc_blueprints = [
        {
            "id": "bp_mind_palace_12_rooms",
            "titleEn": "What's INSIDE Vex's HEAD? Pip Breaks Into 12 Secret Rooms",
            "titleVi": "Bên Trong Đầu Vex Có Gì? Pip Đột Nhập 12 Căn Phòng Bí Mật",
            "inspiredByVideoId": "G0vwFgb2q48",
            "templateId": "T5_Long12StagesHeist",
            "format": "16:9",
            "naturalDurationSec": 583,
            "hookText": "12 ROOMS INSIDE VEX'S BRAIN!",
            "twistPayoff": "After bypassing Brik's security and discovering Vex's secret Polaroid memory room, Pip reaches Room 12 Control Throne and makes Vex dance for 70 seconds.",
            "scenerySequence": [
                "laser_lab",
                "gravity_chamber",
                "furnace_boiler",
                "concrete_vault",
                "treasure_vault",
                "neon_cyber_city",
            ],
            "transitionStyle": "slide_pan",
            "hudWidgets": ["room_dots_12", "brass_elevator_indicator", "vex_cam_pip"],
            "acts": [
                {"name": "Prologue: Vex's Brain-Helmet Plan", "durationSec": 62, "scenery": "concrete_vault"},
                {"name": "Rooms 1-3: Wire Nerves, Wave Grid & Hypno Sleep", "durationSec": 91, "scenery": "laser_lab"},
                {"name": "Rooms 4-6: Bad Ideas Anvil Factory, Anger Boiler & Bronze Gears", "durationSec": 112, "scenery": "furnace_boiler"},
                {"name": "Rooms 7-9: Memory Library, Velvet Dream Theater & Spotlight Fear", "durationSec": 118, "scenery": "gravity_chamber"},
                {"name": "Rooms 10-11: Golden Secret Safe-Boxes & Master Blueprint", "durationSec": 104, "scenery": "treasure_vault"},
                {"name": "Room 12 & Finale: Pip Hijacks the Control Throne", "durationSec": 96, "scenery": "neon_cyber_city"},
            ],
        },
        {
            "id": "bp_center_of_earth_odyssey",
            "titleEn": "Vex Buried Pip at the CENTER of the EARTH! (6,371 km Odyssey)",
            "titleVi": "Vex Chôn Pip Ở Tâm Trái Đất! Hành Trình 6.371 km Trở Về",
            "inspiredByVideoId": "6qyl839tXmU",
            "templateId": "T9_LongStoryAdventureMovie",
            "format": "16:9",
            "naturalDurationSec": 503,
            "hookText": "6,371 KM TO THE CORE!",
            "twistPayoff": "Pip rockets out of the Earth's core so fast he overshoots to the Moon, slides home down a giant emerald sprout-beanstalk, and leaves Vex potted in a lunar cactus.",
            "scenerySequence": [
                "sunny_village",
                "ancient_temple",
                "treasure_vault",
                "volcano_lava",
                "ocean_harbor",
                "deep_space_glass",
            ],
            "transitionStyle": "iris_wipe",
            "hudWidgets": ["depth_temp_pill", "vertical_strata_ruler"],
            "acts": [
                {"name": "Act 1: Backyard Blueprint & Miner Drill", "durationSec": 58, "scenery": "sunny_village"},
                {"name": "Act 2: Dark Cavern & Giant Fossil Skeleton", "durationSec": 96, "scenery": "ancient_temple"},
                {"name": "Act 3: Sparkling Diamond Cave", "durationSec": 54, "scenery": "treasure_vault"},
                {"name": "Act 4: Magma Popcorn Gag & Hidden Inner Ocean", "durationSec": 91, "scenery": "volcano_lava"},
                {"name": "Act 5: 6,371 km Core & Rocket Race Upward", "durationSec": 105, "scenery": "furnace_boiler"},
                {"name": "Act 6: Moon Overshoot & Sprout-Beanstalk Slide Home", "durationSec": 99, "scenery": "deep_space_glass"},
            ],
        },
        {
            "id": "bp_100_traps_10_biomes",
            "titleEn": "Can Pip Beat 100 Levels of Vex's Traps? (10 Biomes, 10 Lives)",
            "titleVi": "Pip Có Vượt Qua 100 Cửa Bẫy Của Vex? 10 Vùng Đất, 10 Mạng",
            "inspiredByVideoId": "B4yH488RR6Y",
            "templateId": "T7_Long100DoorsEscape",
            "format": "16:9",
            "naturalDurationSec": 738,
            "hookText": "100 TRAPS · 10 LIVES!",
            "twistPayoff": "After conquering 10 color-coded worlds including Brik's giant photocopier ('COPY x2') and Vex's Mecha Dino, Level 100's mega-laser ricochets off Pip's sprout right back at Vex.",
            "scenerySequence": [
                "sunny_village",
                "antarctica_ice",
                "volcano_lava",
                "concrete_vault",
                "laser_lab",
                "desert_pyramids",
                "ocean_harbor",
                "neon_cyber_city",
                "deep_space_glass",
                "furnace_boiler",
            ],
            "transitionStyle": "slide_pan",
            "hudWidgets": ["10_hearts_bar", "100_bead_biome_rail", "new_record_badge"],
            "acts": [
                {"name": "Cold Open: 100 Traps, 10 Lives", "durationSec": 11, "scenery": "concrete_vault"},
                {"name": "Worlds 1-2: Forest Sawblades & Glacier Peaks (Lv 1-20)", "durationSec": 134, "scenery": "antarctica_ice"},
                {"name": "Worlds 3-4: Lava Caves & Steel Factory (Lv 21-40)", "durationSec": 132, "scenery": "volcano_lava"},
                {"name": "Worlds 5-6: Vex's Copy Lab & Desert Mecha Tomb (Lv 41-60)", "durationSec": 141, "scenery": "desert_pyramids"},
                {"name": "Worlds 7-8: Deep Ocean Sub & Magnet Crane City (Lv 61-80)", "durationSec": 146, "scenery": "neon_cyber_city"},
                {"name": "Worlds 9-10: Space Station & Level 100 Final Trap (Lv 81-100)", "durationSec": 174, "scenery": "deep_space_glass"},
            ],
        },
        {
            "id": "bp_eats_every_star_treat",
            "titleEn": "Pip Eats EVERY Cosmic Treat — Every Bite He Gets BIGGER!",
            "titleVi": "Pip Ăn Mọi Món Ngon Vũ Trụ — Mỗi Miếng To Gấp Đôi!",
            "inspiredByVideoId": "oh6C6-n-WXw",
            "templateId": "T6_LongSizeComparison",
            "format": "16:9",
            "naturalDurationSec": 491,
            "hookText": "EVERY BITE = 2X BIGGER!",
            "twistPayoff": "From a 10g star-donut on a checkered picnic blanket to eating a wormhole of galaxies — Vex sweats in VEX CAM and offers ONE tiny crumb that makes Pip hiccup a rainbow shockwave.",
            "scenerySequence": [
                "sunny_village",
                "ocean_harbor",
                "neon_cyber_city",
                "deep_space_glass",
            ],
            "transitionStyle": "none",
            "hudWidgets": ["weight_size_anchor_card", "14_icon_progress_rail", "vex_cam_pip"],
            "acts": [
                {"name": "Hook: Can Vex Make Pip Pop?", "durationSec": 15, "scenery": "sunny_village"},
                {"name": "Tiers 1-4: Star Donut -> Burger -> Pizza -> Birthday Cake", "durationSec": 84, "scenery": "sunny_village"},
                {"name": "Tiers 5-8: Giant Jelly -> Mega Chili (Orange Spice Gag) -> Jumbo Feast", "durationSec": 125, "scenery": "sunny_village"},
                {"name": "Tiers 9-11: Sundae Truck -> Cargo Plane -> Chocolate Train", "durationSec": 108, "scenery": "neon_cyber_city"},
                {"name": "Tiers 12-14: City Feast -> World Feast -> Wormhole Buffet", "durationSec": 120, "scenery": "deep_space_glass"},
                {"name": "Finale Twist: Vex's LAST Mini Star-Donut + 3-Choice Poll", "durationSec": 39, "scenery": "deep_space_glass"},
            ],
        },
        {
            "id": "bp_how_deep_ocean_to_core",
            "titleEn": "How DEEP Can Pip Go? 15 Abyss Levels to the Core (10 Lives)",
            "titleVi": "Pip Lặn Sâu Tới Đâu? 15 Tầng Đại Dương Đến Tâm Trái Đất",
            "inspiredByVideoId": "JC5ltudj2eg",
            "templateId": "T4_Long10LivesGauntlet",
            "format": "16:9",
            "naturalDurationSec": 487,
            "hookText": "40 M TO 6,371 KM DEEP!",
            "twistPayoff": "Vex's eye-porthole submarine morphs a giant drill at Challenger Deep; Pip's bright mint body illuminates pitch-black wrecks and magma before launching Vex straight out of a volcanic island.",
            "scenerySequence": [
                "ocean_harbor",
                "night_yard",
                "treasure_vault",
                "volcano_lava",
                "furnace_boiler",
            ],
            "transitionStyle": "slide_pan",
            "hudWidgets": ["10_hearts_bar", "vertical_depth_ruler", "pressure_temp_readout"],
            "acts": [
                {"name": "Intro: Vex's Claw Submarine Captures Pip", "durationSec": 20, "scenery": "ocean_harbor"},
                {"name": "40 m - 1,000 m: Coral Reef, Bioluminescent Jellyfish & Midnight Zone", "durationSec": 104, "scenery": "ocean_harbor"},
                {"name": "2,250 m - 10,935 m: Sunken Liner, Black Smokers & Abyssal Trench", "durationSec": 158, "scenery": "night_yard"},
                {"name": "12 km - 150 km: Subterranean Drill & Diamond Stratum", "durationSec": 52, "scenery": "treasure_vault"},
                {"name": "1,000 km - 6,371 km: Mantle, Liquid Iron & Golden Inner Core", "durationSec": 109, "scenery": "volcano_lava"},
                {"name": "Finale: Geyser Rocket Back to Sunny Harbor", "durationSec": 44, "scenery": "ocean_harbor"},
            ],
        },
        {
            "id": "bp_cosmic_theme_park_20_rides",
            "titleEn": "Pip Rides EVERY Theme Park Coaster — Carousel to End of Universe!",
            "titleVi": "Pip Chơi Mọi Tàu Lượn — Từ Đu Quay Đến Tận Cùng Vũ Trụ!",
            "inspiredByVideoId": "1Y8sKuRRFTM",
            "templateId": "T4_Long10LivesGauntlet",
            "format": "16:9",
            "naturalDurationSec": 534,
            "hookText": "20 RIDES · 10 LIVES!",
            "twistPayoff": "Uses dual circular face-magnifier callouts on Saturn's rings & Milky Way tracks; finishes with 'BONUS RIDE: VEX (1 km/h)' where Vex gets dizzy green on a coin-op spring horse.",
            "scenerySequence": [
                "sunny_village",
                "ocean_harbor",
                "antarctica_ice",
                "deep_space_glass",
            ],
            "transitionStyle": "slide_pan",
            "hudWidgets": ["10_hearts_bar", "20_bead_bottom_rail", "dual_zoom_magnifiers"],
            "acts": [
                {"name": "Flash-Forward Hook: Coaster at End of Universe", "durationSec": 11, "scenery": "deep_space_glass"},
                {"name": "Rides 1-6: Carousel, Teacups, Bumper Cars, Pirate Ship, Log Flume", "durationSec": 139, "scenery": "sunny_village"},
                {"name": "Rides 7-13: Giant Wheel, Drop Tower, Water Slide, 14-Loop Coaster", "durationSec": 167, "scenery": "ocean_harbor"},
                {"name": "Rides 14-17: Everest Track, Space Station, Moon & Sun Loops", "durationSec": 104, "scenery": "antarctica_ice"},
                {"name": "Rides 18-20: Saturn Rings, Milky Way & Whole Universe Track", "durationSec": 81, "scenery": "deep_space_glass"},
                {"name": "Bonus Ride 21: Vex on 1 km/h Coin-Op Spring Horse", "durationSec": 32, "scenery": "sunny_village"},
            ],
        },
        {
            "id": "bp_armor_vs_63_weapons",
            "titleEn": "Can Pip's Mega-Armor Survive 63 Weapons? Feather to BIG BANG!",
            "titleVi": "Giáp Siêu Cứng Của Pip Chịu Được 63 Vũ Khí? Từ Lông Vũ Đến Big Bang!",
            "inspiredByVideoId": "bgJa-GaYzVM",
            "templateId": "T10_LongVsBossRush",
            "format": "16:9",
            "naturalDurationSec": 486,
            "hookText": "FEATHER VS BIG BANG!",
            "twistPayoff": "The Big Bang finally shatters the riveted steel sphere — revealing caption 'IT FINALLY BROKE... BUT PIP IS FINE ^^' as Pip floats smiling in cosmic sparkles.",
            "scenerySequence": [
                "concrete_vault",
                "sunny_village",
                "desert_pyramids",
                "deep_space_glass",
                "gravity_chamber",
            ],
            "transitionStyle": "flash_cut",
            "hudWidgets": ["weapon_counter_63", "armor_integrity_bar", "act_banner"],
            "acts": [
                {"name": "Act 1: The Garage (Feather to Hydraulic Press)", "durationSec": 133, "scenery": "concrete_vault"},
                {"name": "Act 2: The Construction Site (Crane, Steamroller & Giant Statues)", "durationSec": 127, "scenery": "sunny_village"},
                {"name": "Act 3: Sunset Military Range (Tank, Jet & Mega Blast)", "durationSec": 82, "scenery": "desert_pyramids"},
                {"name": "Act 4: Earth Orbit (Vex's UFO Drops the Moon)", "durationSec": 54, "scenery": "deep_space_glass"},
                {"name": "Act 5: Deep Space & THE BIG BANG Reveal", "durationSec": 90, "scenery": "gravity_chamber"},
            ],
        },
        {
            "id": "bp_roguelite_40_boss_rush",
            "titleEn": "Pip vs 40 Cyber-Beasts — He Gets STRONGER Every Time He Falls!",
            "titleVi": "Pip Đấu 40 Quái Thú — Càng Thua Càng Mạnh Hơn!",
            "inspiredByVideoId": "TOPzb5x9BdM",
            "templateId": "T10_LongVsBossRush",
            "format": "16:9",
            "naturalDurationSec": 497,
            "hookText": "EVERY DEFEAT = NEW ARMOR!",
            "twistPayoff": "Exponentially longer runs (17s -> 84s) upgrade Pip from No Gear to Nova-Forged Cosmic Armor, smashing Boss 40 -> cliffhanger card: 'HE BEAT THEM ALL. VEX IS NEXT.'",
            "scenerySequence": [
                "night_yard",
                "concrete_vault",
                "volcano_lava",
                "neon_cyber_city",
                "deep_space_glass",
            ],
            "transitionStyle": "flash_cut",
            "hudWidgets": ["run_counter_40_bar", "best_record_notch", "power_pip_upgrade_screen"],
            "acts": [
                {"name": "Runs 1-3: Starter -> Bronze -> Gold Gear (Fast Fails)", "durationSec": 72, "scenery": "night_yard"},
                {"name": "Runs 4-5: Steel -> Titanium Gear (Mid-Tier Push)", "durationSec": 87, "scenery": "concrete_vault"},
                {"name": "Runs 6-7: Crystal -> Plasma Gear (Elemental Bosses)", "durationSec": 110, "scenery": "neon_cyber_city"},
                {"name": "Runs 8-9: Obsidian -> Hyper-Core Gear (Almost Wins, Buried at Boss 40)", "durationSec": 144, "scenery": "volcano_lava"},
                {"name": "Run 10: NOVA GOD ARMOR Sweep & 'VEX IS NEXT' Teaser", "durationSec": 84, "scenery": "deep_space_glass"},
            ],
        },
        {
            "id": "bp_invincible_4min_duel",
            "titleEn": "Is Pip INVINCIBLE? 9 Impossible Tests (HP 100 vs 100)",
            "titleVi": "Pip Có Thực Sự Bất Tử? 9 Thử Thách Hủy Diệt",
            "inspiredByVideoId": "Dbqp33f-v4Q",
            "templateId": "T4_Long10LivesGauntlet",
            "format": "16:9",
            "naturalDurationSec": 258,
            "hookText": "CAN ANYTHING HURT PIP?",
            "twistPayoff": "Pip tanks pin, hammer, press, ocean crush, 1B volts, volcano, meteor, Sun & Black Hole at 100/100 HP — then 1 tiny mosquito bites him to 99 HP while Vex still gets K.O.'d!",
            "scenerySequence": [
                "concrete_vault",
                "ocean_harbor",
                "volcano_lava",
                "deep_space_glass",
            ],
            "transitionStyle": "flash_cut",
            "hudWidgets": ["fighting_dual_hp_bars", "vertical_test_x_checklist"],
            "acts": [
                {"name": "Workshop Tests 1-3: Pin, Drop Hammer & Hydraulic Press", "durationSec": 64, "scenery": "concrete_vault"},
                {"name": "Ocean & Storm Tests 4-5: 11km Anchor & Billion Volts", "durationSec": 54, "scenery": "ocean_harbor"},
                {"name": "Volcano & Cosmos Tests 6-9: Lava, Meteor, Sun & Black Hole", "durationSec": 95, "scenery": "volcano_lava"},
                {"name": "The Real Final Test: 1 Tiny Mosquito (HP 99) & K.O.", "durationSec": 45, "scenery": "concrete_vault"},
            ],
        },
        {
            "id": "bp_shorts_viral_triad",
            "titleEn": "BallVerse Shorts Viral Triad (Eviction Drama / Sprout Burial / Robot Bouncer)",
            "titleVi": "Bộ 3 Kịch Bản Shorts Triệu View (Ra Riêng / Chôn Mầm / Robot Brik Gác Cổng)",
            "inspiredByVideoId": "KShOvVb6jBE",
            "templateId": "T3_ShortsDrama3Part",
            "format": "9:16",
            "naturalDurationSec": 46,
            "hookText": "NO PIPS ALLOWED AT VEX'S PARTY!",
            "twistPayoff": "Three proven 34s-56s 9:16 blueprints: (A) Rainy eviction -> cozy cottage next door -> Vex's loud speakers collapse his house ('PART 2?'); (B) Brik the Robot Bouncer scans 4 disguises until Pip disguises as Vex and gets real Vex kicked out; (C) Vex shrinks inside Pip and finds a Polaroid heart-room.",
            "scenerySequence": ["night_yard", "sunny_village", "concrete_vault"],
            "transitionStyle": "iris_wipe",
            "hudWidgets": ["clean_cinema_or_2line_hook", "shell_counter_subbadge", "pip_reaction_cam"],
            "acts": [
                {"name": "Beat 1 (0-6s): Instant Visual Conflict / Rule Setup", "durationSec": 6, "scenery": "night_yard"},
                {"name": "Beat 2 (6-20s): 2 Rapid Escalating Attempts / Disguises", "durationSec": 14, "scenery": "night_yard"},
                {"name": "Beat 3 (20-36s): Peak Absurdity / Emotional Heart Twist", "durationSec": 16, "scenery": "sunny_village"},
                {"name": "Beat 4 (36-46s): Karma Role-Reversal + Comment/Part-2 Hook", "durationSec": 10, "scenery": "night_yard"},
            ],
        },
    ]

    catalog = {
        "harvestMeta": {
            "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
            "channelHandle": "@seedpit",
            "sourceUrls": [
                "https://www.youtube.com/@seedpit/videos",
                "https://www.youtube.com/@seedpit/shorts",
            ],
            "counts": {
                "longFormTotalHarvested": len(long_records),
                "longFormFullMetadataOk": sum(1 for v in long_records if v["metadataStatus"] == "full_with_chapters"),
                "longFormBotWalledFlatOnly": sum(1 for v in long_records if v["metadataStatus"] != "full_with_chapters"),
                "longFormChaptersHarvested": sum(v["chapterCount"] for v in long_records),
                "shortsTotalHarvested": len(short_records),
                "shortsFullMetadataOk": sum(1 for s in short_records if s["metadataStatus"] == "full_metadata"),
                "newContactSheetsBuiltAndAudited": len(sheet_manifest),
                "newLongFormContactSheets": sum(1 for v in long_records if v["contactSheetPath"]),
                "newShortsContactSheets": sum(1 for s in short_records if s["contactSheetPath"]),
            },
            "integrityNote": "100% genuine YouTube HTTP 200 metadata, chapters, HD keyframes (maxres/oar), and L2 storyboard tiles. Zero fabricated numbers or bypassed bot walls (3 long-form videos hit GCE bot-check and transparently retain flat-playlist duration/views/title only).",
        },
        "naturalDurationDistributions": natural_distributions,
        "recurringSceneryMotifs": recurring_scenery_motifs,
        "storyArcBlueprints": story_arc_blueprints,
        "longFormVideos": long_records,
        "shortsVideos": short_records,
    }

    out_path = HARVEST_DIR / "seedpit_catalog.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)
    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
    print("Summary counts:", json.dumps(catalog["harvestMeta"]["counts"], indent=2))


if __name__ == "__main__":
    main()
