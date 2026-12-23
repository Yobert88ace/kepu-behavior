"""Check a finished MP4 and optionally extract the true frames at edit boundaries.

Only Python's standard library, ffprobe and ffmpeg are required.
"""
from __future__ import annotations

import argparse
from fractions import Fraction
import json
from pathlib import Path
import re
import subprocess
import sys


def call(args: list[str]) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)
    except FileNotFoundError as exc:
        raise RuntimeError(f"Required program is unavailable: {args[0]}") from exc


def number(value: object, label: str) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as exc:
        raise RuntimeError(f"Missing or invalid {label}: {value!r}") from exc
    if not -1e100 < result < 1e100:
        raise RuntimeError(f"Invalid {label}: {value!r}")
    return result


def probe(source: Path) -> dict:
    result = call(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(source)])
    if result.returncode:
        raise RuntimeError(f"ffprobe failed: {result.stderr.strip()[:500]}")
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("ffprobe returned invalid JSON") from exc


def video_frame_times(source: Path) -> list[float]:
    result = call(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames", "-show_entries", "frame=best_effort_timestamp_time", "-of", "csv=p=0", str(source)])
    if result.returncode:
        raise RuntimeError(f"Frame inspection failed: {result.stderr.strip()[:500]}")
    times = []
    for row in result.stdout.splitlines():
        value = row.strip().split(",", 1)[0]
        try:
            times.append(float(value))
        except ValueError:
            continue
    if not times:
        raise RuntimeError("No decoded video frame timestamps found")
    return times


def fully_decode(source: Path) -> list[dict[str, float]]:
    command = ["ffmpeg", "-nostdin", "-hide_banner", "-v", "info", "-xerror", "-err_detect", "explode", "-i", str(source), "-map", "0:v:0", "-map", "0:a?", "-vf", "blackdetect=d=0:pix_th=0.07:pic_th=0.98", "-f", "null", "-"]
    result = call(command)
    if result.returncode:
        tail = "\n".join(result.stderr.splitlines()[-14:])
        raise RuntimeError(f"Full FFmpeg decode failed (exit {result.returncode}): {tail[:900]}")
    intervals = []
    pattern = re.compile(r"black_start:(-?[\d.]+)\s+black_end:(-?[\d.]+)\s+black_duration:([\d.]+)")
    for row in result.stderr.splitlines():
        match = pattern.search(row)
        if match:
            intervals.append({"start": float(match[1]), "end": float(match[2]), "seconds": float(match[3])})
    return intervals


def extract_cuts(source: Path, directory: Path, cuts: list[float], fps: Fraction, frame_count: int) -> list[str]:
    if directory.exists() and (not directory.is_dir() or any(directory.iterdir())):
        raise RuntimeError(f"QA directory must be new or empty: {directory}")
    directory.mkdir(parents=True, exist_ok=True)
    results = []
    for cut in cuts:
        index = round(cut * float(fps))
        if index < 1 or index >= frame_count:
            raise RuntimeError(f"Cut {cut} s is outside the video frame range")
        for suffix, n in (("before", index - 1), ("after", index)):
            target = directory / f"cut_{cut:.3f}s_{suffix}_f{n:05d}.png"
            result = call(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(source), "-vf", f"select=eq(n\\,{n})", "-frames:v", "1", "-update", "1", str(target)])
            if result.returncode or not target.is_file() or target.stat().st_size == 0:
                raise RuntimeError(f"Could not extract cut frame {n}: {result.stderr.strip()[:400]}")
            results.append(str(target))
    return results


def arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate an exported behavior animation MP4")
    parser.add_argument("video", type=Path)
    parser.add_argument("--duration", type=float, required=True, help="expected duration in seconds")
    parser.add_argument("--fps", type=Fraction, required=True)
    parser.add_argument("--size", required=True, help="width x height, e.g. 1920x1080")
    parser.add_argument("--audio", choices=("required", "absent", "any"), default="any")
    parser.add_argument("--json", type=Path, help="write the report to a JSON file")
    parser.add_argument("--cuts", help="comma-separated cut times in seconds")
    parser.add_argument("--qa-dir", type=Path, help="new or empty directory for cut-adjacent frames")
    return parser.parse_args()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    args = arguments()
    report: dict = {"status": "FAIL", "video": str(args.video.expanduser().resolve()), "expected": {"duration": args.duration, "fps": str(args.fps), "size": args.size, "audio": args.audio}, "actual": {}, "errors": [], "black_intervals": [], "cut_frames": []}
    errors: list[str] = report["errors"]
    try:
        source = args.video.expanduser().resolve()
        if not source.is_file():
            raise RuntimeError(f"Video not found: {source}")
        if args.duration <= 0 or args.fps <= 0:
            raise RuntimeError("Expected duration and fps must be positive")
        match = re.fullmatch(r"(\d+)x(\d+)", args.size)
        if not match:
            raise RuntimeError("Size must use WIDTHxHEIGHT, such as 1920x1080")
        size = tuple(map(int, match.groups()))
        if min(size) <= 0:
            raise RuntimeError("Expected width and height must be positive")
        if bool(args.cuts) != bool(args.qa_dir):
            raise RuntimeError("--cuts and --qa-dir must be provided together")
        cuts = [float(v) for v in args.cuts.split(",")] if args.cuts else []
        if any(not 0 < t < args.duration for t in cuts):
            raise RuntimeError("Each cut must fall strictly inside the expected duration")
        if args.qa_dir:
            directory = args.qa_dir.expanduser().resolve()
            if directory.exists() and (not directory.is_dir() or any(directory.iterdir())):
                raise RuntimeError(f"QA directory must be new or empty: {directory}")
        metadata = probe(source)
        streams = metadata.get("streams", [])
        videos = [s for s in streams if s.get("codec_type") == "video"]
        audios = [s for s in streams if s.get("codec_type") == "audio"]
        if len(videos) != 1:
            errors.append(f"Expected one video stream, found {len(videos)}")
        if not videos:
            raise RuntimeError("No video stream to decode")
        v = videos[0]
        report["actual"].update({"codec": v.get("codec_name"), "pixel_format": v.get("pix_fmt"), "size": f"{v.get('width')}x{v.get('height')}", "color_range": v.get("color_range"), "color_space": v.get("color_space"), "color_primaries": v.get("color_primaries"), "color_transfer": v.get("color_transfer"), "audio_codecs": [a.get("codec_name") for a in audios]})
        if (v.get("width"), v.get("height")) != size:
            errors.append(f"Frame size is {report['actual']['size']}, expected {args.size}")
        if v.get("codec_name") != "h264" or v.get("pix_fmt") != "yuv420p":
            errors.append(f"Video encoding must be H.264/yuv420p, found {v.get('codec_name')}/{v.get('pix_fmt')}")
        if any(v.get(key) != "bt709" for key in ("color_space", "color_primaries", "color_transfer")) or v.get("color_range") != "tv":
            errors.append("Expected limited-range BT.709 color metadata")
        if args.audio == "required" and len(audios) != 1:
            errors.append(f"Expected one audio stream, found {len(audios)}")
        if args.audio == "absent" and audios:
            errors.append(f"Expected no audio, found {len(audios)} stream(s)")
        if args.audio == "required" and audios and audios[0].get("codec_name") != "aac":
            errors.append(f"Expected AAC audio, found {audios[0].get('codec_name')}")
        actual_fps = Fraction(v.get("avg_frame_rate", "0/1"))
        report["actual"]["fps"] = str(actual_fps)
        if actual_fps != args.fps:
            errors.append(f"Frame rate is {actual_fps}, expected {args.fps}")
        times = video_frame_times(source)
        frame_count = len(times)
        expected_count = round(args.duration * float(args.fps))
        report["actual"].update({"frame_count": frame_count, "first_frame_seconds": times[0], "last_frame_seconds": times[-1]})
        if frame_count != expected_count:
            errors.append(f"Decoded {frame_count} frames, expected {expected_count}")
        tolerance = max(.020, 1 / float(args.fps) + .003)
        if abs(times[0]) > tolerance:
            errors.append(f"First frame begins at {times[0]:.4f} s")
        last_expected = (expected_count - 1) / float(args.fps)
        if abs(times[-1] - last_expected) > tolerance:
            errors.append(f"Last frame is at {times[-1]:.4f} s, expected {last_expected:.4f} s")
        for label, value in (("video", v.get("duration")), ("container", metadata.get("format", {}).get("duration"))):
            seconds = number(value, f"{label} duration")
            report["actual"][f"{label}_duration"] = seconds
            if abs(seconds - args.duration) > tolerance:
                errors.append(f"{label.title()} duration {seconds:.4f} s differs from {args.duration:.4f} s")
        black = fully_decode(source)
        report["black_intervals"] = black
        if black:
            errors.append(f"Detected {len(black)} black interval(s), first at {black[0]['start']:.3f}–{black[0]['end']:.3f} s")
        report["actual"]["full_decode"] = "OK"
        if args.qa_dir:
            report["cut_frames"] = extract_cuts(source, directory, cuts, actual_fps, frame_count)
    except (RuntimeError, ValueError, OSError, ZeroDivisionError) as exc:
        errors.append(str(exc))
    report["status"] = "PASS" if not errors else "FAIL"
    if args.json:
        destination = args.json.expanduser().resolve()
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{report['status']}  {report['video']}")
    actual = report["actual"]
    if actual:
        print(f"  {actual.get('size', '?')}  {actual.get('fps', '?')} fps  {actual.get('frame_count', '?')} frames  {actual.get('video_duration', '?')} s  video={actual.get('codec', '?')}  audio={','.join(actual.get('audio_codecs', [])) or 'none'}")
        print(f"  first={actual.get('first_frame_seconds', '?')} s  last={actual.get('last_frame_seconds', '?')} s  decode={actual.get('full_decode', 'FAILED')}  black_intervals={len(report['black_intervals'])}")
    for error in errors:
        print("  ERROR  " + error)
    if report["cut_frames"]:
        print(f"  Exported {len(report['cut_frames'])} cut-adjacent frames")
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
