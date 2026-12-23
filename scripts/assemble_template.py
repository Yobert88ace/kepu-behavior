"""Collect this finished V3 project's approved files into the skill template."""
from pathlib import Path
import argparse
import shutil

PARSER = argparse.ArgumentParser()
PARSER.add_argument("--project-root", type=Path, required=True)
PARSER.add_argument("--skill-root", type=Path, required=True)
PARSER.add_argument("--refresh", action="store_true", help="replace only listed template files")

COMMON = ("actor.js", "package.json", "model/actor.glb", "model/actor.blend", "model/build_actor.py", "model/model_contract.json", "licenses/ThreeJS-LICENSE.txt", "workflow/scripts/check_export.py")
COUGH = ("stage.js", "entry.js", "render.cjs", "index.html", "storyboard.cjs", "bundle.js", "README.md", "audio/make_audio.py", "audio/Cough_1.ogg", "audio/mix.wav", "audio/ambience.wav", "audio/foley.wav", "audio/feedback.wav", "audio/wave.json", "workflow/gallery_entry.js", "workflow/gallery.html", "workflow/compare.cjs")
EXAMPLE = ("workflow/example_config.json", "workflow/action_presets.js", "workflow/example_stage.js", "workflow/example_entry.js", "workflow/example_render.cjs", "workflow/example.html", "workflow/example.bundle.js")


def main() -> None:
    args = PARSER.parse_args()
    root = args.project_root.resolve()
    skill = args.skill_root.resolve()
    if not (skill / "SKILL.md").is_file():
        raise SystemExit(f"Not a skill directory: {skill}")
    performance = tuple(str(file.relative_to(root)).replace('\\','/') for file in (root / 'performance').rglob('*.js')) if (root / 'performance').is_dir() else ()
    groups = {"common": COMMON + performance, "cough": COUGH, "example": EXAMPLE}
    missing = [str(root / n) for files in groups.values() for n in files if not (root / n).is_file()]
    if missing:
        raise SystemExit("Required project assets are missing:\n" + "\n".join(missing))
    target = skill / "assets" / "template"
    if target.exists() and any(target.iterdir()) and not args.refresh:
        raise SystemExit(f"Refusing to replace existing template: {target}")
    for group, files in groups.items():
        for name in files:
            source = root / name
            dest = target / group / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest)
    print(f"Assembled {sum(map(len,groups.values()))} files in {target}")


if __name__ == "__main__":
    main()
