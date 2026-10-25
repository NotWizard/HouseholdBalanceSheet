"""Local-only browser launcher; shares the desktop backend and compiled frontend."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import secrets
import signal
import socket
import sys
from threading import Thread
import time
from urllib.request import ProxyHandler, build_opener
import webbrowser


def default_data_dir() -> Path:
    if sys.platform == "win32":
        return Path(os.environ["LOCALAPPDATA"]) / "HomeFolio" / "Web" / "data"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "HomeFolio Web" / "data"
    return Path(os.environ.get("XDG_DATA_HOME", str(Path.home() / ".local" / "share"))) / "homefolio-web" / "data"


def frontend_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "frontend-dist"
    return Path(__file__).resolve().parents[1] / "frontend" / "dist"


def acquire_instance_lock(stream) -> bool:
    stream.seek(0)
    try:
        if sys.platform == "win32":
            import msvcrt

            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return False
    # The first byte is locked on Windows; metadata starts after it so other
    # launches can read it without touching the mandatory byte-range lock.
    stream.seek(0)
    stream.write(b"\n")
    stream.truncate()
    stream.flush()
    return True


def read_running_instance(stream) -> tuple[str, str]:
    opener = build_opener(ProxyHandler({}))
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        try:
            stream.seek(1)
            state = json.loads(stream.read(4096))
            port, ticket = state["port"], state["ticket"]
            if type(port) is not int or not 1 <= port <= 65535 or not isinstance(ticket, str) or len(ticket) != 64 or any(c not in "0123456789abcdef" for c in ticket):
                raise ValueError("Invalid launcher state")
            origin = f"http://127.0.0.1:{port}"
            with opener.open(f"{origin}/health", timeout=1) as response:
                health = json.load(response)
            if isinstance(health, dict) and health.get("status") == "ok" and health.get("app_env") == "local-web" and health.get("app_name") == "Household Balance Sheet":
                return origin, f"{origin}/_local/open?ticket={ticket}"
        except (OSError, ValueError, KeyError, TypeError):
            pass
        time.sleep(0.2)
    raise RuntimeError("已有启动器正在运行但未就绪，请查看原启动窗口的错误信息后重试。")


def open_browser(url: str) -> None:
    try:
        if webbrowser.open(url):
            return
    except webbrowser.Error:
        pass
    print("未能打开默认浏览器。请设置默认浏览器后，再运行一次启动器。", flush=True)


def run(args: argparse.Namespace) -> int:
    assets = frontend_dir()
    if not (assets / "index.html").is_file():
        raise RuntimeError("缺少网页资源，请解压完整启动包；源码运行前请先构建 frontend。")
    data_dir = (args.data_dir or default_data_dir()).expanduser().resolve()
    if "?" in str(data_dir):
        raise ValueError("数据目录不能包含问号，请用 --data-dir 指定其他目录。")
    data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    descriptor = os.open(data_dir / ".launcher.lock", os.O_RDWR | os.O_CREAT | getattr(os, "O_BINARY", 0), 0o600)
    with os.fdopen(descriptor, "r+b") as state_file:
        if not acquire_instance_lock(state_file):
            origin, url = read_running_instance(state_file)
            print(f"家底儿已在运行 / Already running: {origin}", flush=True)
            if not args.no_browser:
                open_browser(url)
            return 0

        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
                if sys.platform == "win32":
                    listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                listener.bind(("127.0.0.1", args.port))
                port = listener.getsockname()[1]
                origin = f"http://127.0.0.1:{port}"
                ticket = secrets.token_hex(32)
                os.environ.update({
                    "HBS_APP_NAME": "Household Balance Sheet", "HBS_APP_ENV": "local-web", "HBS_APP_HOST": "127.0.0.1",
                    "HBS_APP_PORT": str(port), "HBS_STORAGE_DIR": str(data_dir),
                    "HBS_DATABASE_URL": f"sqlite:///{(data_dir / 'app.db').as_posix()}",
                    "HBS_FRONTEND_DIST_DIR": str(assets), "HBS_CORS_ORIGINS": "",
                    "HBS_REQUIRE_AUTH": "true", "HBS_API_TOKEN": secrets.token_hex(32),
                })
                # Environment must be set before importing the database/app.
                import uvicorn
                from app.main import app

                app.state.local_web_ticket = ticket
                state_file.seek(1)
                state_file.write(json.dumps({"port": port, "ticket": ticket}).encode())
                state_file.truncate()
                state_file.flush()
                server = uvicorn.Server(uvicorn.Config(
                    app, host="127.0.0.1", port=port, loop="asyncio", http="h11",
                    access_log=False, proxy_headers=False,
                ))

                def when_ready() -> None:
                    deadline = time.monotonic() + 60
                    while not server.started and not server.should_exit and time.monotonic() < deadline:
                        time.sleep(0.1)
                    if not server.started:
                        server.should_exit = True
                        return
                    print(
                        f"\n家底儿 / HomeFolio Web 已就绪 / Ready: {origin}\n"
                        f"账本目录 / Data: {data_dir}\n"
                        "请保留此窗口；按 Ctrl+C 退出。关闭网页不会停止服务。\n"
                        "Keep this window open. Press Ctrl+C to stop; closing the browser does not stop the server.\n",
                        flush=True,
                    )
                    if not args.no_browser:
                        open_browser(f"{origin}/_local/open?ticket={ticket}")

                Thread(target=when_ready, daemon=True, name="open-browser").start()
                # Uvicorn re-emits shutdown signals. Let them unwind Python so
                # the session metadata is cleared on Windows Ctrl+Break too.
                exit_signals = [signal.SIGTERM]
                if sys.platform == "win32":
                    exit_signals.append(signal.SIGBREAK)
                handlers = {sig: signal.signal(sig, signal.default_int_handler) for sig in exit_signals}
                try:
                    server.run(sockets=[listener])
                except KeyboardInterrupt:
                    pass
                finally:
                    for sig, handler in handlers.items():
                        signal.signal(sig, handler)
                return 0 if server.started else 1
        finally:
            # Keep the lock inode; deleting it allows two owners during restart.
            state_file.seek(1)
            state_file.truncate()
            state_file.flush()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="家底儿 / HomeFolio 本地 Web 启动器")
    parser.add_argument("--data-dir", type=Path, help="账本目录；默认使用当前用户的固定数据目录")
    parser.add_argument("--port", type=int, default=0, help="本机端口；默认自动选择空闲端口")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器，用于诊断")
    args = parser.parse_args(argv)
    if not 0 <= args.port <= 65535:
        parser.error("port must be between 0 and 65535")
    try:
        return run(args)
    except (OSError, RuntimeError, ValueError) as exc:
        print(f"启动失败 / Could not start: {exc}", file=sys.stderr, flush=True)
        if getattr(sys, "frozen", False) and sys.platform == "win32" and sys.stdin.isatty():
            input("按回车关闭 / Press Enter to close…")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
