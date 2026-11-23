#!/usr/bin/env python3
"""Harvest full metadata, chapters, descriptions, and storyboard URLs from @seedpit."""

import concurrent.futures
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path("/home/antigravity/ballverse-studio/research/harvest")


def load_jsonl(path: Path):
    items = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                items.append(json.loads(line))
    return items


def fetch_one(video_id: str, kind: str):
    url = (
        f"https://www.youtube.com/shorts/{video_id}"
        if kind == "short"
        else f"https://www.youtube.com/watch?v={video_id}"
    )
    t0 = time.time()
    proc = subprocess.run(
        ["yt-dlp", "--dump-json", "--skip-download", "--no-warnings", url],
        capture_output=True,
        text=True,
        timeout=45,
    )
    elapsed = round(time.time() - t0, 2)
    if proc.returncode != 0 or not proc.stdout.strip():
        return {
            "id": video_id,
            "kind": kind,
            "error": proc.stderr.strip()[:400],
            "elapsedSec": elapsed,
        }
    raw = json.loads(proc.stdout)
    storyboards = []
    for fmt in raw.get("formats") or []:
        if fmt.get("ext") == "mhtml" or str(fmt.get("format_id", "")).startswith("sb"):
            storyboards.append(
                {
                    "format_id": fmt.get("format_id"),
                    "width": fmt.get("width"),
                    "height": fmt.get("height"),
                    "rows": fmt.get("rows"),
                    "columns": fmt.get("columns"),
                    "fps": fmt.get("fps"),
                    "fragments": fmt.get("fragments") or [],
                }
            )
    return {
        "id": raw.get("id") or video_id,
        "kind": kind,
        "title": raw.get("title"),
        "duration": raw.get("duration"),
        "duration_string": raw.get("duration_string"),
        "view_count": raw.get("view_count"),
        "like_count": raw.get("like_count"),
        "comment_count": raw.get("comment_count"),
        "upload_date": raw.get("upload_date"),
        "width": raw.get("width"),
        "height": raw.get("height"),
        "fps": raw.get("fps"),
        "description": raw.get("description") or "",
        "tags": raw.get("tags") or [],
        "chapters": raw.get("chapters") or [],
        "thumbnail": raw.get("thumbnail"),
        "storyboards": storyboards,
        "webpage_url": raw.get("webpage_url"),
        "elapsedSec": elapsed,
    }


def main():
    vids_flat = load_jsonl(ROOT / "raw_videos_flat.jsonl")
    shorts_flat = load_jsonl(ROOT / "raw_shorts_flat.jsonl")

    # Fetch ALL 35 long-form videos
    long_ids = [v["id"] for v in vids_flat]

    # Fetch TOP 30 shorts by views + 10 sampled across ranks 31..100 for duration distribution coverage
    shorts_sorted = sorted(
        shorts_flat, key=lambda x: x.get("view_count") or 0, reverse=True
    )
    short_ids = [s["id"] for s in shorts_sorted[:30]]
    # Add 10 evenly spaced from remaining 70 shorts
    rest = shorts_sorted[30:]
    if rest:
        step = max(1, len(rest) // 10)
        for idx in range(0, len(rest), step):
            if len(short_ids) < 40:
                short_ids.append(rest[idx]["id"])

    tasks = [(vid, "long") for vid in long_ids] + [(sid, "short") for sid in short_ids]
    print(f"Fetching full metadata for {len(long_ids)} long-form + {len(short_ids)} shorts = {len(tasks)} videos...")
    sys.stdout.flush()

    results_long = []
    results_short = []
    t_start = time.time()

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        fut_map = {ex.submit(fetch_one, vid, kind): (vid, kind) for vid, kind in tasks}
        done_cnt = 0
        for fut in concurrent.futures.as_completed(fut_map):
            vid, kind = fut_map[fut]
            done_cnt += 1
            try:
                res = fut.result()
            except Exception as e:
                res = {"id": vid, "kind": kind, "error": str(e)}
            if kind == "long":
                results_long.append(res)
            else:
                results_short.append(res)
            if done_cnt % 15 == 0 or done_cnt == len(tasks):
                print(f"  Progress: {done_cnt}/{len(tasks)} ({time.time()-t_start:.1f}s)")
                sys.stdout.flush()

    results_long.sort(key=lambda x: x.get("view_count") or 0, reverse=True)
    results_short.sort(key=lambda x: x.get("view_count") or 0, reverse=True)

    with open(ROOT / "full_longform_metadata.json", "w", encoding="utf-8") as f:
        json.dump(results_long, f, ensure_ascii=False, indent=2)
    with open(ROOT / "full_shorts_metadata.json", "w", encoding="utf-8") as f:
        json.dump(results_short, f, ensure_ascii=False, indent=2)

    ok_long = [r for r in results_long if not r.get("error")]
    ok_short = [r for r in results_short if not r.get("error")]
    print(f"DONE in {time.time()-t_start:.1f}s: {len(ok_long)}/{len(results_long)} long-form OK, {len(ok_short)}/{len(results_short)} shorts OK.")
    total_chapters = sum(len(r.get("chapters") or []) for r in ok_long)
    vids_with_chapters = sum(1 for r in ok_long if r.get("chapters"))
    print(f"Long-form chapters harvested: {total_chapters} chapters across {vids_with_chapters}/{len(ok_long)} videos.")


if __name__ == "__main__":
    main()
