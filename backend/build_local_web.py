"""Build a self-contained local Web ZIP on the target operating system."""
from __future__ import annotations

import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from build_desktop import build_pyinstaller_args as desktop_args, normalize_target_arch
from build_agent import build_agent

NAME = "HomeFolio-Web"


def build_args(project_root: Path) -> tuple[list[str], Path]:
    arch = normalize_target_arch(None)
    target = f"{platform.system().lower()}-{arch}"
    backend = project_root / "backend"
    output = backend / "dist-local-web" / target
    work = backend / "build-local-web" / target
    args = desktop_args(project_root, arch)
    for option, value in {"--name": NAME, "--distpath": str(output), "--workpath": str(work), "--specpath": str(work)}.items():
        args[args.index(option) + 1] = value
    args[-1:] = ["--collect-data", "tzdata", "--add-data", f"{project_root / 'frontend' / 'dist'}:frontend-dist", str(backend / "local_web.py")]
    return args, output / NAME


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    # Production must use same-origin APIs; never package a developer's Vite URL.
    build_env = {**os.environ, "VITE_API_BASE_URL": "/api/v1"}
    npm = shutil.which("npm")
    if not npm:
        raise RuntimeError("Build requires Node.js/npm (end users do not need them)")
    subprocess.run([npm, "--prefix", str(root / "frontend"), "run", "build", "--", "--base", "/"], env=build_env, check=True)
    args, bundle = build_args(root)
    bundle.parent.mkdir(parents=True, exist_ok=True)
    work = Path(args[args.index("--workpath") + 1])
    work.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [sys.executable, "-m", "PyInstaller", *args],
        env={**os.environ, "PYINSTALLER_CONFIG_DIR": str(work / "cache")}, check=True,
    )
    shutil.copy2(root / "docs" / "local-web.md", bundle / "README.md")
    build_agent(root, bundle, work / "agent-client")
    version = json.loads((root / "frontend" / "package.json").read_text(encoding="utf-8"))["version"]
    archive_base = bundle.parent / f"{NAME}-{version}-{bundle.parent.name}"
    archive = Path(shutil.make_archive(str(archive_base), "zip", bundle.parent, NAME))
    # Verify the delivered archive, including resources and Unicode data paths.
    with TemporaryDirectory(prefix="homefolio-web-package-") as temp:
        shutil.unpack_archive(archive, temp)
        executable = Path(temp) / NAME / (f"{NAME}.exe" if sys.platform == "win32" else NAME)
        if sys.platform != "win32":
            executable.chmod(0o755)
            executable.with_name("homefolio").chmod(0o755)
        subprocess.run([sys.executable, str(root / "backend" / "smoke_local_web.py"), "--executable", str(executable)], check=True)
    print(f"Verified local Web package: {archive}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
