"""Connector transport/contract checks; isolated profile and loopback peer only."""
import hashlib
import hmac
import io
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

import homefolio as connector


KEY = "00000000-0000-4000-8000-000000000001." + "synthetic_test" * 3
LEDGER = "00000000-0000-4000-8000-000000000002"
CONNECTOR = Path(connector.__file__).resolve()


class LedgerPeer(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def reply(self, status, data):
        encoded = connector.encode({"code":0 if status == 200 else 4001,"message":"ok","data":data})
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(encoded)))
        if self.server.disconnect and self.command == "GET":
            self.send_header("Connection","close")
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        qs = parse_qs(urlsplit(self.path).query)
        self.server.seen.append(("GET", self.headers.get("Authorization"), self.client_address))
        self.server.challenges.append(qs["challenge"][0])
        proof = hmac.new(KEY.encode(),qs["challenge"][0].encode(),hashlib.sha256).hexdigest()
        self.reply(200,{"proof":proof if self.server.authentic else "wrong","ledger_id":LEDGER})

    def do_POST(self):
        self.server.seen.append(("POST", self.headers.get("Authorization"), self.client_address))
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.reply(200, {"tool":self.path.rsplit("/",1)[-1],"args":req,
                         "token":KEY if self.server.echo else "not-returned"})


class ConnectorTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="homefolio connector ")
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "连接 文件.json"
        self.server = ThreadingHTTPServer(("127.0.0.1",0), LedgerPeer)
        self.server.seen, self.server.challenges = [], []
        self.server.authentic, self.server.disconnect, self.server.echo = True, False, False
        t = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval":0.02},daemon=True)
        t.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.profile = {"version":1,"origin":f"http://127.0.0.1:{self.server.server_port}","token":KEY,
                        "connection_id":"00000000-0000-4000-8000-000000000001","ledger_id":LEDGER,"scope":"draft"}
        self.save()

    def save(self, **changes):
        self.path.write_bytes(connector.encode({**self.profile, **changes}))
        self.path.chmod(0o600)

    def cli(self, *args, data=b""):
        return subprocess.run([sys.executable,str(CONNECTOR),"--profile",str(self.path),*args],
                              input=data, capture_output=True, timeout=10)

    def test_cli_verifies_then_uses_same_socket_and_ignores_http_proxy(self):
        with patch.dict(os.environ, HTTP_PROXY="http://127.0.0.1:1", NO_PROXY=""):
            result = self.cli("holdings","--member-id","1","--offset","3")
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads(result.stdout)["args"],{"member_id":1,"offset":3})
        before, after = self.server.seen
        self.assertIsNone(before[1])
        self.assertEqual(after[1],"Bearer "+KEY)
        self.assertEqual(before[2],after[2])
        self.assertNotIn(KEY.encode(),result.stdout+result.stderr)
        self.cli("status")
        self.assertEqual(len(set(self.server.challenges)),2)

    def test_wrong_ledger_reused_port_and_auth_peer_disconnect_never_send_credentials(self):
        self.save(ledger_id="wrong-ledger")
        self.assertNotEqual(self.cli("summary").returncode,0)
        self.save()
        self.server.authentic = False
        self.assertEqual(json.loads(self.cli("summary").stderr)["error"],"identity_mismatch")
        self.server.authentic, self.server.disconnect = True, True
        self.assertNotEqual(self.cli("summary").returncode,0)
        self.assertEqual([v[1] for v in self.server.seen],[None,None,None])

    def test_reject_malformed_or_redirected_profile_and_secret_in_response(self):
        for url in ("https://example.invalid","http://localhost:12000","http://127.0.0.1:5/x",
                    "http://127.0.0.1:65536","http://u@127.0.0.1:20"):
            self.save(origin=url)
            self.assertNotEqual(self.cli("status").returncode,0)
        self.assertFalse(self.server.seen)
        self.save()
        self.server.echo = True
        result = self.cli("summary")
        self.assertEqual(json.loads(result.stderr)["error"],"invalid_response")
        self.assertNotIn(KEY.encode(),result.stdout+result.stderr)
        if os.name == "posix":
            self.path.chmod(0o644)
            self.assertEqual(json.loads(self.cli("status").stderr)["error"],"profile_permissions")

    def test_draft_stdin_and_no_approval_or_sql_command(self):
        data = {"request_id":"sample-001","domain":"assets","records":[{"evidence_text":"合成附件"}]}
        result = self.cli("create-draft","--stdin",data=connector.encode(data))
        self.assertEqual(json.loads(result.stdout)["args"],data)
        self.assertEqual(json.loads(self.cli("create-draft","--stdin",data=b"{").stderr)["error"],"invalid_input")
        self.assertNotEqual(self.cli("commit").returncode,0)
        self.assertEqual(len(self.server.seen),2)

    def stdio(self, *messages):
        payload = b"".join((m if isinstance(m,bytes) else connector.encode(m))+b"\n" for m in messages)
        result = self.cli("mcp",data=payload)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertNotIn(KEY.encode(),result.stdout+result.stderr)
        return [json.loads(line) for line in result.stdout.splitlines()]

    @staticmethod
    def req(n, method, **params):
        return {"jsonrpc":"2.0","id":n,"method":method,"params":params}

    def test_mcp_legacy_initialize_discover_and_call(self):
        init = self.req(1,"initialize",protocolVersion="2025-06-18",clientInfo={"name":"host","version":"1"},capabilities={})
        init_result, tools, ping, read, bad = self.stdio(init,{"jsonrpc":"2.0","method":"notifications/initialized"},
            self.req(2,"tools/list"),self.req("ping","ping"), self.req(3,"tools/call",name="cashflows",arguments={"grain":"week"}),
            self.req(4,"tools/call",name="commit",arguments={}))
        self.assertEqual(init_result["result"]["protocolVersion"],"2025-06-18")
        self.assertEqual({t["name"] for t in tools["result"]["tools"]},set(connector.TOOLS))
        self.assertEqual(ping["id"],"ping")
        self.assertEqual(json.loads(read["result"]["content"][0]["text"])["args"],{"grain":"week"})
        self.assertEqual(bad["error"]["code"],-32602)
        self.save(scope="read")
        listed = self.stdio(init,self.req(2,"tools/list"))[1]["result"]["tools"]
        self.assertNotIn("create_draft",[t["name"] for t in listed])

    def test_mcp_modern_stateless_version_discovery_and_errors(self):
        meta = {connector.PREFIX+"protocolVersion":connector.MODERN,connector.PREFIX+"clientCapabilities":{}}
        list_, discover, err, malformed, retry = self.stdio(self.req(1,"tools/list",_meta=meta),self.req(2,"server/discover",_meta=meta),
            self.req(3,"tools/list",_meta={**meta,connector.PREFIX+"protocolVersion":"2099-01-01"}),
            b"invalid json",self.req(5,"tools/call",name="catalog",_meta=meta))
        self.assertEqual(list_["result"]["resultType"],"complete")
        self.assertIn(connector.MODERN,discover["result"]["supportedVersions"])
        self.assertEqual(err["error"]["code"],-32022)
        self.assertEqual(malformed["error"]["code"],-32700)
        self.assertEqual(retry["result"]["content"][0]["type"],"text")

    def test_mcp_overlong_frames_do_not_desynchronize_next_request(self):
        stream = io.BytesIO(b"x"*(connector.MAX_FRAME+32)+b"\n"+connector.encode(self.req(1,"ping"))+b"\n")
        out = io.BytesIO()
        connector.serve(self.path,stream,out)
        self.assertEqual([json.loads(v)["id"] for v in out.getvalue().splitlines()],[None,1])


if __name__ == "__main__":
    unittest.main()
