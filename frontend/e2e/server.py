"""Disposable, same-origin production SPA and real API for browser regressions."""
import os
from pathlib import Path
import socket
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
    if sys.argv[2:] == ["--paired"]:
        # A separate authenticated instance for pairing tests; never use the
        # machine's default profile store or the ordinary browser tests' ledger.
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
            os.environ.update(HBS_APP_HOST="127.0.0.1", HBS_APP_PORT=str(port), HBS_REQUIRE_AUTH="true",
                              HBS_API_TOKEN=os.environ["HBS_TEST_UI_TOKEN"], HBS_AGENT_PROFILE_DIR=str(Path(ledger)/"profiles"))
            print(f"TEST_ORIGIN=http://127.0.0.1:{port}", flush=True)
            uvicorn.Server(uvicorn.Config("app.main:app", host="127.0.0.1", port=port, access_log=False)).run(sockets=[listener])
    else:
        uvicorn.run("app.main:app", host="127.0.0.1", port=int(sys.argv[1]), access_log=False)
