"""Initialize a reusable behavior animation project from this skill's assets."""
from pathlib import Path
import argparse
import shutil

PARSER = argparse.ArgumentParser(description="Create a new behavior animation project")
PARSER.add_argument("mode", choices=("example", "cough"))
PARSER.add_argument("target", type=Path)


def copy_tree(src: Path, dest: Path) -> None:
    if not src.is_dir():
        raise SystemExit(f"Missing packaged template: {src}")
    for item in src.rglob("*"):
        if not item.is_file():
            continue
        relative = item.relative_to(src)
        output = dest / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(item, output)


def main() -> None:
    args = PARSER.parse_args()
    target = args.target.expanduser().resolve()
    if target.exists() and (not target.is_dir() or any(target.iterdir())):
        raise SystemExit(f"Target directory must be empty: {target}")
    skill_root = Path(__file__).resolve().parents[1]
    assets = skill_root / "assets" / "template"
    for segment in ("common", args.mode):
        if not (assets / segment).is_dir():
            raise SystemExit(f"Missing packaged template: {assets / segment}")
    target.mkdir(parents=True, exist_ok=True)
    copy_tree(assets / "common", target)
    copy_tree(assets / args.mode, target)
    print(f"Created {args.mode} project at {target}")
    print("Run npm install in that directory before rebuilding")
    print("Example: node workflow/example_render.cjs render" if args.mode == "example" else "Cough: node render.cjs preview 9.2 11.6")


if __name__ == "__main__":
    main()
