"""Bundle the stdio/CLI client alongside either launcher, not inside its ledger."""
from pathlib import Path
import shutil
import subprocess
import sys


def build_agent(root: Path, bundle: Path, work: Path) -> Path:
    work.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--onefile",
        "--name", "homefolio", "--distpath", str(bundle), "--workpath", str(work),
        "--specpath", str(work), str(root / "backend/homefolio.py"),
    ], check=True)
    exe = bundle / ("homefolio.exe" if sys.platform == "win32" else "homefolio")
    subprocess.run([str(exe), "--help"], check=True, capture_output=True, timeout=45)
    shutil.copytree(root / "skills/homefolio", bundle / "skills/homefolio", dirs_exist_ok=True)
    guide = (root / "docs/agent-quickstart.md").read_text(encoding="utf-8")
    (bundle / "Agent-Quickstart.md").write_text(
        guide.replace("(../skills/homefolio/SKILL.md)", "(skills/homefolio/SKILL.md)"), encoding="utf-8")
    return exe
