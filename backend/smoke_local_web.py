"""Run the launcher against an isolated temporary ledger (source or frozen)."""
from __future__ import annotations

import argparse
from http.cookiejar import CookieJar
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError
from urllib.parse import urljoin
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener


def smoke(command: list[str]) -> None:
    with TemporaryDirectory(prefix="homefolio-web-check-") as temp:
        directory = Path(temp)
        data_dir = directory / "账本 data"
        env = {**os.environ, "HBS_ENABLE_SCHEDULER": "false", "HBS_ENABLE_BOOTSTRAP_SNAPSHOT": "false",
               "HBS_AGENT_PROFILE_DIR": str(directory / "agent profiles")}
        options = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if sys.platform == "win32" else {}
        args = [*command, "--data-dir", str(data_dir), "--no-browser"]
        state_path = data_dir / ".launcher.lock"
        log_path = directory / "launcher.log"

        def start():
            log = log_path.open("ab")
            try:
                process = subprocess.Popen(args, env=env, stdout=log, stderr=log, **options)
            finally:
                log.close()
            cookies = CookieJar()
            opener = build_opener(ProxyHandler({}), HTTPCookieProcessor(cookies))
            deadline = time.monotonic() + 60
            while time.monotonic() < deadline and process.poll() is None:
                try:
                    with state_path.open("rb") as stream:
                        stream.seek(1)
                        state = json.load(stream)
                    origin = f"http://127.0.0.1:{state['port']}"
                    with opener.open(f"{origin}/health", timeout=1) as response:
                        assert json.load(response)["app_env"] == "local-web"
                    return process, opener, origin, state["ticket"], cookies
                except (OSError, ValueError, KeyError):
                    time.sleep(0.1)
            stop(process)
            raise AssertionError(f"Launcher did not become ready:\n{log_path.read_text(encoding='utf-8', errors='replace')}")

        def stop(process):
            if process.poll() is None:
                process.send_signal(signal.CTRL_BREAK_EVENT if sys.platform == "win32" else signal.SIGINT)
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
                    raise AssertionError("Launcher did not stop gracefully")

        def status(opener, url, *, method="GET", body=None, origin=None):
            headers = {"Content-Type": "application/json"}
            if origin:
                headers["Origin"] = origin
            request = Request(url, data=json.dumps(body).encode() if body is not None else None, headers=headers, method=method)
            try:
                return opener.open(request, timeout=10)
            except HTTPError as response:
                return response

        process, opener, origin, ticket, cookies = start()
        try:
            for path in ("/", "/analytics", "/cashflow", "/import/"):
                with status(opener, origin + path) as response:
                    assert response.status == 200, path
                    html = response.read()
                    assert b'<div id="root">' in html, path
                    scripts = re.findall(rb'<script[^>]+src="([^"]+)"', html)
                    assert scripts
                for script in scripts:
                    with status(opener, urljoin(origin + path, script.decode())) as response:
                        assert response.status == 200 and len(response.read()) > 100
            with status(opener, origin + "/api/v1/members") as response:
                assert response.status == 401
            with status(opener, origin + "/_local/open?ticket=invalid") as response:
                assert response.status == 401
            with opener.open(f"{origin}/_local/open?ticket={ticket}", timeout=10) as response:
                assert response.status == 200
            for other_origin in (None, "http://127.0.0.1:9", "https://example.com"):
                with status(opener, origin + "/api/v1/members", method="POST", body={"name": "blocked"}, origin=other_origin) as response:
                    assert response.status == 403
            with status(opener, origin + "/api/v1/members", method="POST", body={"name": "Launcher check"}, origin=origin) as response:
                assert response.status == 200
            with status(opener, origin + "/api/v1/agent/connections", method="POST",
                        body={"name": "Package check", "scope": "read"}, origin=origin) as response:
                assert response.status == 200
                grant = json.load(response)["data"]
            connector = [grant["connector_command"], *grant["connector_args_prefix"], "--profile", grant["profile_path"]]
            if len(command) == 1:  # unpacked distribution, not a source checkout
                assert Path(connector[0]).parent == Path(command[0]).parent
                assert not grant["connector_args_prefix"]
                assert (Path(command[0]).parent / "skills/homefolio/SKILL.md").is_file()
            def call_agent(action, stdin=None):
                runner_env = env
                if len(command) == 1:
                    runner_env = {**env, "PATH":str(Path(env["SystemRoot"]) / "System32") if sys.platform == "win32" else ""}
                return subprocess.run([*connector, action], env=runner_env, cwd=directory, input=stdin, capture_output=True, timeout=45)
            assert call_agent("status").returncode == 0
            second = subprocess.run(args, env=env, capture_output=True, timeout=55)
            assert second.returncode == 0, "Duplicate launch failed"
            assert origin.encode() in second.stdout, "Duplicate launch used a different server"
            assert process.poll() is None
            old_session = next(iter(cookies)).value
            old_ticket = ticket
        finally:
            stop(process)
        assert (data_dir / "app.db").exists()
        with state_path.open("rb") as stream:
            stream.seek(1)
            assert stream.read() == b"", "Launcher left an active session after stopping"

        process, opener, origin, ticket, cookies = start()
        try:
            request = Request(origin + "/api/v1/members", headers={"Cookie": f"hbs_web_{origin.rsplit(':', 1)[1]}={old_session}"})
            try:
                opener.open(request, timeout=10).close()
                raise AssertionError("New launch accepted the previous session")
            except HTTPError as response:
                assert response.code == 401
            with status(opener, f"{origin}/_local/open?ticket={old_ticket}") as response:
                assert response.status == 401, "New launch accepted the previous bootstrap ticket"
            with opener.open(f"{origin}/_local/open?ticket={ticket}", timeout=10):
                pass
            with status(opener, origin + "/api/v1/members") as response:
                assert any(member["name"] == "Launcher check" for member in json.load(response)["data"])
            catalog = call_agent("catalog")
            assert catalog.returncode == 0 and b"Launcher check" in catalog.stdout
            # Exercise the shipped executable's binary stdio, not just the Python
            # module or its CLI. The same check runs on a native Windows runner.
            frames = [
                {"id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25",
                    "capabilities": {}, "clientInfo": {"name": "package-check", "version": "1"}}},
                {"method": "notifications/initialized"},
                {"id": 2, "method": "tools/list"},
                {"id": 3, "method": "tools/call", "params": {"name": "status", "arguments": {}}},
            ]
            stream = b"".join(json.dumps({"jsonrpc": "2.0", **frame}).encode() + b"\n" for frame in frames)
            mcp = call_agent("mcp", stream)
            assert mcp.returncode == 0
            replies = [json.loads(line) for line in mcp.stdout.splitlines()]
            assert [r["id"] for r in replies] == [1, 2, 3], "stdout must contain only MCP responses"
            assert replies[0]["result"]["protocolVersion"] == "2025-11-25"
            offered = {tool["name"] for tool in replies[1]["result"]["tools"]}
            assert "summary" in offered and "create_draft" not in offered
            identity = json.loads(replies[2]["result"]["content"][0]["text"])
            assert identity["ledger_id"] == grant["ledger_id"] and identity["scope"] == "read"
            with status(opener, origin + "/api/v1/agent/connections/" + grant["id"], method="DELETE", origin=origin) as response:
                assert response.status == 200
            assert call_agent("status").returncode != 0, "Revoked connector retained access"
            for path in ("/cashflows/items", "/cashflows/analytics", "/categories?type=asset", "/categories?type=liability", "/holdings"):
                with status(opener, origin + "/api/v1" + path) as response:
                    assert response.status == 200, path
        finally:
            stop(process)
    print("PASS: pages/assets, browser authorization, single instance, ledger persistence, CLI restart/revoke, packaged stdio MCP tools/list + tools/call")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    smoke([str(args.executable.resolve())] if args.executable else [sys.executable, str(Path(__file__).with_name("local_web.py"))])
