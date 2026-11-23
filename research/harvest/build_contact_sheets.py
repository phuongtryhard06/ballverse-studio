#!/usr/bin/env python3
"""Download real HTTP 200 i.ytimg.com HD keyframes & L2 storyboard frames and stitch labeled ffmpeg Contact Sheets."""

import json
import math
import os
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

HARVEST_DIR = Path("/home/antigravity/ballverse-studio/research/harvest")
FRAMES_DIR = Path("/home/antigravity/ballverse-studio/research/frames")
TMP_DIR = HARVEST_DIR / "tmp_assets"
FONT_PATH = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"

LONG_TARGETS = [
    "oh6C6-n-WXw",
    "6qyl839tXmU",
    "JC5ltudj2eg",
    "Dbqp33f-v4Q",
    "1Y8sKuRRFTM",
    "B4yH488RR6Y",
    "bgJa-GaYzVM",
    "G0vwFgb2q48",
    "TOPzb5x9BdM",
    "4KH3S4yGiZQ",
]

SHORT_TARGETS = [
    "KShOvVb6jBE",
    "EMELZHYcehM",
    "Z-NOIh3rEaE",
    "cokgP1ymWXI",
    "b8jjgYatz0A",
]


def esc_drawtext(text: str) -> str:
    # Keep ASCII safe & strip/escape ffmpeg drawtext special chars
    clean = "".join(ch if 32 <= ord(ch) < 127 else " " for ch in text)
    clean = clean.replace("'", "").replace('"', "")
    clean = " ".join(clean.split())
    for a, b in [("\\", "\\\\"), (":", "\\:"), (",", "\\,"), ("%", "pct")]:
        clean = clean.replace(a, b)
    return clean


def download(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 500:
        return True
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            if r.status != 200:
                return False
            data = r.read()
            if len(data) < 500:
                return False
            dest.write_bytes(data)
            return True
    except Exception:
        return False


def get_image_size(path: Path):
    proc = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-of",
            "csv=p=0:s=x",
            str(path),
        ],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0 or "x" not in proc.stdout:
        return (0, 0)
    w, h = proc.stdout.strip().split("x")
    return (int(w), int(h))


def fmt_ts(sec: float) -> str:
    s = max(0, int(round(sec)))
    return f"{s // 60}:{s % 60:02d}"


def build_long_sheet(meta: dict) -> dict:
    vid = meta["id"]
    work = TMP_DIR / vid
    work.mkdir(parents=True, exist_ok=True)
    dur = int(meta.get("duration") or 0)
    views = int(meta.get("view_count") or 0)
    chapters = meta.get("chapters") or []

    # 1. Download 4 HD keyframes (maxresdefault, maxres1, maxres2, maxres3 with hq fallback)
    hd_files = []
    hd_specs = [
        ("maxresdefault", ["maxresdefault.jpg", "sddefault.jpg", "hqdefault.jpg"]),
        ("HD_25%", ["maxres1.jpg", "hq1.jpg"]),
        ("HD_50%", ["maxres2.jpg", "hq2.jpg"]),
        ("HD_75%", ["maxres3.jpg", "hq3.jpg"]),
    ]
    for label, candidates in hd_specs:
        got = None
        for cname in candidates:
            p = work / cname
            if download(f"https://i.ytimg.com/vi/{vid}/{cname}", p):
                got = (label, p)
                break
        if got:
            hd_files.append(got)

    # 2. Download highest-res storyboard (sb0)
    sbs = meta.get("storyboards") or []
    best_sb = None
    for sb in sbs:
        if sb.get("fragments"):
            if best_sb is None or (sb.get("width") or 0) > (best_sb.get("width") or 0):
                best_sb = sb

    sb_tiles = []
    if best_sb:
        cw = int(best_sb["width"])
        ch = int(best_sb["height"])
        rows = int(best_sb["rows"])
        cols = int(best_sb["columns"])
        frags = best_sb["fragments"]

        # Download sprite sheets
        sprites = []
        for idx, frag in enumerate(frags):
            sp = work / f"sb_{idx}.jpg"
            if download(frag["url"], sp):
                sw, sh = get_image_size(sp)
                actual_cols = max(1, sw // cw)
                actual_rows = max(1, sh // ch)
                sprites.append((sp, actual_rows, actual_cols, float(frag.get("duration") or 0)))

        # Compute total frame count and extract 18 evenly spaced frames across timeline
        total_slots = sum(r * c for _, r, c, _ in sprites)
        # Approximate total valid frames based on duration vs last sprite fill
        # YouTube L2 storyboard usually has ~100 frames for long videos
        valid_frames = []
        cum_t = 0.0
        for sp, ar, ac, fdur in sprites:
            n_in_sp = ar * ac
            dt = (fdur / n_in_sp) if fdur > 0 else (dur / max(1, total_slots))
            for idx in range(n_in_sp):
                r_i = idx // ac
                c_i = idx % ac
                t_i = cum_t + idx * dt
                if t_i <= dur + 2:
                    valid_frames.append((sp, c_i * cw, r_i * ch, cw, ch, t_i))
            cum_t += fdur if fdur > 0 else n_in_sp * dt

        n_pick = 18  # 6x3 grid
        if valid_frames:
            picks = []
            for k in range(n_pick):
                pos = int(round(k * (len(valid_frames) - 1) / max(1, n_pick - 1)))
                picks.append(valid_frames[pos])

            for idx, (sp, x, y, w, h, t_i) in enumerate(picks):
                out_tile = work / f"tile_{idx:02d}.png"
                # Find chapter title if available
                ch_tag = ""
                for ch_item in chapters:
                    if ch_item["start_time"] <= t_i < ch_item["end_time"]:
                        ch_tag = " " + ch_item["title"][:22]
                        break
                lbl = esc_drawtext(f"{fmt_ts(t_i)}{ch_tag}")
                cmd = [
                    "ffmpeg", "-y", "-v", "error", "-i", str(sp),
                    "-vf",
                    f"crop={w}:{h}:{x}:{y},scale=320:180:flags=lanczos,"
                    f"drawbox=x=0:y=154:w=320:h=26:color=black@0.72:t=fill,"
                    f"drawtext=fontfile={FONT_PATH}:text='{lbl}':fontcolor=white:fontsize=13:x=6:y=160",
                    str(out_tile),
                ]
                subprocess.run(cmd, check=True)
                sb_tiles.append(out_tile)

    # 3. Render 4 HD tiles (480x270 each => 1920px wide)
    hd_rendered = []
    for idx, (label, path) in enumerate(hd_files[:4]):
        out_hd = work / f"hd_{idx}.png"
        lbl = esc_drawtext(label)
        cmd = [
            "ffmpeg", "-y", "-v", "error", "-i", str(path),
            "-vf",
            f"scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2:color=black,"
            f"drawbox=x=0:y=0:w=160:h=26:color=black@0.72:t=fill,"
            f"drawtext=fontfile={FONT_PATH}:text='{lbl}':fontcolor=yellow:fontsize=15:x=8:y=5",
            str(out_hd),
        ]
        subprocess.run(cmd, check=True)
        hd_rendered.append(out_hd)

    # Assemble top HD strip (1920x270)
    top_strip = work / "top_strip.png"
    inputs = []
    for p in hd_rendered:
        inputs.extend(["-i", str(p)])
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", f"hstack=inputs={len(hd_rendered)}", str(top_strip)],
        check=True,
    )

    # Assemble 6x3 storyboard grid (1920x540)
    sb_grid = work / "sb_grid.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-framerate", "1",
            "-i", str(work / "tile_%02d.png"),
            "-vf", "tile=6x3:padding=0:margin=0",
            "-frames:v", "1",
            str(sb_grid),
        ],
        check=True,
    )

    # Create header bar (1920x56)
    header = work / "header.png"
    title_str = esc_drawtext(f"LONG [{vid}] {meta.get('title','')[:78]} | {fmt_ts(dur)} ({dur}s) | {views:,} views | {len(chapters)} ch")
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "lavfi", "-i", "color=c=#11151C:s=1920x56:d=1",
            "-vf", f"drawtext=fontfile={FONT_PATH}:text='{title_str}':fontcolor=white:fontsize=22:x=18:y=16",
            "-frames:v", "1",
            str(header),
        ],
        check=True,
    )

    # Stack header + HD strip + storyboard grid => 1920x866 final Contact Sheet!
    out_sheet = FRAMES_DIR / f"harvest_{vid}_sheet.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(header), "-i", str(top_strip), "-i", str(sb_grid),
            "-filter_complex", "vstack=inputs=3",
            str(out_sheet),
        ],
        check=True,
    )
    return {"id": vid, "kind": "long", "sheet": str(out_sheet), "hd_frames": len(hd_rendered), "sb_frames": len(sb_tiles)}


def build_short_sheet(meta: dict) -> dict:
    vid = meta["id"]
    work = TMP_DIR / vid
    work.mkdir(parents=True, exist_ok=True)
    dur = int(meta.get("duration") or 0)
    views = int(meta.get("view_count") or 0)

    # 1. Download HD 9:16 keyframes (oar1, oar2, oar3) + maxresdefault
    hd_files = []
    hd_specs = [
        ("THUMBNAIL", ["maxresdefault.jpg", "sddefault.jpg", "hqdefault.jpg"]),
        ("HD_OAR1", ["oar1.jpg", "maxres1.jpg", "hq1.jpg"]),
        ("HD_OAR2", ["oar2.jpg", "maxres2.jpg", "hq2.jpg"]),
        ("HD_OAR3", ["oar3.jpg", "maxres3.jpg", "hq3.jpg"]),
    ]
    for label, candidates in hd_specs:
        for cname in candidates:
            p = work / cname
            if download(f"https://i.ytimg.com/vi/{vid}/{cname}", p):
                hd_files.append((label, p))
                break

    # 2. Download best vertical storyboard (sb0: 50x90)
    sbs = meta.get("storyboards") or []
    best_sb = None
    for sb in sbs:
        if sb.get("fragments"):
            # Prefer tallest (90px tall vertical)
            if best_sb is None or (sb.get("height") or 0) > (best_sb.get("height") or 0):
                best_sb = sb

    sb_tiles = []
    if best_sb:
        cw = int(best_sb["width"])
        ch = int(best_sb["height"])
        frags = best_sb["fragments"]
        sprites = []
        for idx, frag in enumerate(frags):
            sp = work / f"sb_{idx}.jpg"
            if download(frag["url"], sp):
                sw, sh = get_image_size(sp)
                ac = max(1, sw // cw)
                ar = max(1, sh // ch)
                sprites.append((sp, ar, ac, float(frag.get("duration") or 0)))

        total_slots = sum(r * c for _, r, c, _ in sprites)
        valid_frames = []
        cum_t = 0.0
        for sp, ar, ac, fdur in sprites:
            n_in_sp = ar * ac
            dt = (fdur / n_in_sp) if fdur > 0 else (dur / max(1, total_slots))
            for idx in range(n_in_sp):
                r_i = idx // ac
                c_i = idx % ac
                t_i = cum_t + idx * dt
                if t_i <= dur + 1:
                    valid_frames.append((sp, c_i * cw, r_i * ch, cw, ch, t_i))
            cum_t += fdur if fdur > 0 else n_in_sp * dt

        n_pick = 16  # 8x2 grid
        if valid_frames:
            picks = []
            for k in range(n_pick):
                pos = int(round(k * (len(valid_frames) - 1) / max(1, n_pick - 1)))
                picks.append(valid_frames[pos])
            for idx, (sp, x, y, w, h, t_i) in enumerate(picks):
                out_tile = work / f"tile_{idx:02d}.png"
                lbl = esc_drawtext(f"{int(round(t_i))}s")
                cmd = [
                    "ffmpeg", "-y", "-v", "error", "-i", str(sp),
                    "-vf",
                    f"crop={w}:{h}:{x}:{y},scale=200:360:flags=lanczos,"
                    f"drawbox=x=0:y=334:w=200:h=26:color=black@0.72:t=fill,"
                    f"drawtext=fontfile={FONT_PATH}:text='{lbl}':fontcolor=white:fontsize=16:x=8:y=339",
                    str(out_tile),
                ]
                subprocess.run(cmd, check=True)
                sb_tiles.append(out_tile)

    # 3. Render 4 HD vertical tiles (400x560 each => 1600px wide)
    hd_rendered = []
    for idx, (label, path) in enumerate(hd_files[:4]):
        out_hd = work / f"hd_{idx}.png"
        lbl = esc_drawtext(label)
        cmd = [
            "ffmpeg", "-y", "-v", "error", "-i", str(path),
            "-vf",
            f"scale=400:560:force_original_aspect_ratio=decrease,pad=400:560:(ow-iw)/2:(oh-ih)/2:color=#0B0C10,"
            f"drawbox=x=0:y=0:w=160:h=28:color=black@0.75:t=fill,"
            f"drawtext=fontfile={FONT_PATH}:text='{lbl}':fontcolor=yellow:fontsize=16:x=8:y=6",
            str(out_hd),
        ]
        subprocess.run(cmd, check=True)
        hd_rendered.append(out_hd)

    top_strip = work / "top_strip.png"
    inputs = []
    for p in hd_rendered:
        inputs.extend(["-i", str(p)])
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", f"hstack=inputs={len(hd_rendered)}", str(top_strip)],
        check=True,
    )

    # Assemble 8x2 storyboard grid (1600x720)
    sb_grid = work / "sb_grid.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-framerate", "1",
            "-i", str(work / "tile_%02d.png"),
            "-vf", "tile=8x2:padding=0:margin=0",
            "-frames:v", "1",
            str(sb_grid),
        ],
        check=True,
    )

    header = work / "header.png"
    title_str = esc_drawtext(f"SHORT [{vid}] {meta.get('title','')[:68]} | {dur}s | {views:,} views")
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "lavfi", "-i", "color=c=#11151C:s=1600x56:d=1",
            "-vf", f"drawtext=fontfile={FONT_PATH}:text='{title_str}':fontcolor=white:fontsize=22:x=18:y=16",
            "-frames:v", "1",
            str(header),
        ],
        check=True,
    )

    out_sheet = FRAMES_DIR / f"harvest_{vid}_sheet.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(header), "-i", str(top_strip), "-i", str(sb_grid),
            "-filter_complex", "vstack=inputs=3",
            str(out_sheet),
        ],
        check=True,
    )
    return {"id": vid, "kind": "short", "sheet": str(out_sheet), "hd_frames": len(hd_rendered), "sb_frames": len(sb_tiles)}


def main():
    with open(HARVEST_DIR / "full_longform_metadata.json") as f:
        longs = {v["id"]: v for v in json.load(f) if not v.get("error")}
    with open(HARVEST_DIR / "full_shorts_metadata.json") as f:
        shorts = {v["id"]: v for v in json.load(f) if not v.get("error")}

    manifest = []
    for vid in LONG_TARGETS:
        print(f"[LONG] Building Contact Sheet for {vid}...")
        sys.stdout.flush()
        res = build_long_sheet(longs[vid])
        manifest.append(res)
        print(f"  -> {res['sheet']} ({res['hd_frames']} HD + {res['sb_frames']} SB)")

    for vid in SHORT_TARGETS:
        print(f"[SHORT] Building Contact Sheet for {vid}...")
        sys.stdout.flush()
        res = build_short_sheet(shorts[vid])
        manifest.append(res)
        print(f"  -> {res['sheet']} ({res['hd_frames']} HD + {res['sb_frames']} SB)")

    with open(HARVEST_DIR / "contact_sheets_manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"DONE! Built {len(manifest)} new Contact Sheets.")


if __name__ == "__main__":
    main()
