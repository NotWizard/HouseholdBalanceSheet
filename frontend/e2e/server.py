"""Disposable, same-origin production SPA and real API for browser regressions."""
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import uvicorn

frontend = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(frontend.parent / "backend"))
with TemporaryDirectory(prefix="homefolio-browser-test-") as ledger:
    os.environ.update({
        "HBS_APP_ENV": "e2e", "HBS_DATABASE_URL": f"sqlite:///{Path(ledger).as_posix()}/app.db",
        "HBS_STORAGE_DIR": ledger, "HBS_FRONTEND_DIST_DIR": str(frontend / "dist-e2e" / str(int(sys.argv[1]))),
        "HBS_CORS_ORIGINS": "", "HBS_REQUIRE_AUTH": "false",
        "HBS_ENABLE_SCHEDULER": "false", "HBS_ENABLE_BOOTSTRAP_SNAPSHOT": "false",
    })
    uvicorn.run("app.main:app", host="127.0.0.1", port=int(sys.argv[1]), access_log=False)
