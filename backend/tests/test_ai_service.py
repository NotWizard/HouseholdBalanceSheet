import json
from unittest.mock import patch

import httpx
import pytest

from app.core.exceptions import AppError
from app.models.ai_import import AIProvider
from app.services.ai_service import call_model, recognition_schema, validate_url, validate_image, test_image as make_test_image
from app.services.ai_service import put_session_key, take_key, provider_scope
from app.core.config import Settings


@pytest.mark.parametrize("protocol", ["responses", "chat", "gemini", "anthropic"])
def test_multimodal_protocols_without_network(protocol):
    payloads = []
    def handler(request):
        body = json.loads(request.content)
        payloads.append(body)
        text = '{"value":314}'
        data = {"responses": {"output": [{"content": [{"type": "output_text", "text": text}]}]},
                "chat": {"choices": [{"message": {"content": text}}]},
                "gemini": {"candidates": [{"content": {"parts": [{"text": text}]}}]},
                "anthropic": {"content": [{"type": "text", "text": text}]}}[protocol]
        return httpx.Response(200, json=data)
    original = httpx.Client
    def client(**kwargs):
        return original(**kwargs, transport=httpx.MockTransport(handler))
    provider = AIProvider(name="mock", provider="custom", protocol=protocol,
                          base_url="https://example.com/v1", model="mock-model", allow_local_http=False)
    with patch("app.services.ai_service.httpx.Client", side_effect=client), patch("app.services.ai_service.socket.getaddrinfo", return_value=[(None,None,None,None,("93.184.216.34",443))]):
        result, _ = call_model(provider, "synthetic-key", "extract", [validate_image(make_test_image())], recognition_schema("assets"))
    assert result == {"value": 314}
    if protocol == "gemini":
        assert payloads[0]["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "image/png"
    else:
        assert payloads[0]["model"] == "mock-model"
    assert "base64" in json.dumps(payloads) or protocol == "gemini"


def test_provider_boundaries_and_image_validation():
    for url in ("http://example.com", "https://169.254.169.254", "https://user:key@example.com", "https://example.com?key=abc", "https://example.com:invalid", "https://[broken"):
        with pytest.raises(AppError):
            validate_url(url, False)
    assert validate_url("http://127.0.0.1:1234/v1", True).endswith("/v1")
    with pytest.raises(AppError):
        validate_image(b"not a real image")


def test_official_deepseek_proxy_models_text_and_image(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    client = TestClient(app)
    provider = client.post("/api/v1/ai/providers", json=dict(name="代理测试", provider="deepseek", protocol="responses",
        base_url="https://api.deepseek.com", model="deepseek-flash", allow_local_http=False, is_default=True)).json()["data"]
    prefix = "/api/v1/ai/providers/" + provider["id"]
    urls = []
    def handler(request):
        urls.append(str(request.url))
        assert request.headers["Authorization"] == "Bearer synthetic-key"
        if request.method == "GET":
            return httpx.Response(200, json={"data":[{"id":"deepseek-flash", "input_modalities":["text","image"]}]})
        payload = json.loads(request.content)
        assert payload["reasoning"] == {"effort":"none"}
        content = payload["input"][0]["content"]
        assert (len(content) == 2) == (len(urls) == 3)
        if len(content) == 2:
            assert content[1]["detail"] == "high"
        return httpx.Response(200, json={"output":[{"content":[{"type":"output_text","text":'{"value":314}'}]}]})
    original = httpx.Client
    def transport(**kwargs):
        assert kwargs["follow_redirects"] is False and kwargs.get("verify", True) is True
        return original(**kwargs, transport=httpx.MockTransport(handler))
    monkeypatch.setattr("app.services.ai_service.socket.getaddrinfo", lambda *a, **kw:[(None,None,None,None,("198.18.1.2",443))])
    monkeypatch.setattr("app.services.ai_service.httpx.Client", transport)
    for endpoint, body in [("/models", {}), ("/test", {"image":False}), ("/test", {"image":True})]:
        assert client.post(prefix+"/session-key", json={"api_key":"synthetic-key","secret_scope":provider["secret_scope"]}).is_success
        result = client.post(prefix+endpoint, json=body)
        assert result.is_success, result.text
    assert result.json()["data"]["provider"]["image_verified"]
    assert urls == ["https://api.deepseek.com/"+p for p in ["models","responses","responses"]]


@pytest.mark.parametrize("provider,url,ips", [
    ("custom","https://api.deepseek.com",["198.18.0.1"]),
    ("deepseek","https://other.example",["198.19.1.1"]),
    ("deepseek","https://api.deepseek.com:8443",["198.18.2.1"]),
    ("deepseek","https://api.deepseek.com/test",["198.18.2.1"]),
    ("deepseek","https://api.deepseek.com",["198.18.2.1","10.0.0.1"]),
    ("deepseek","https://api.deepseek.com",["127.0.0.1"]),
    ("deepseek","https://api.deepseek.com",["169.254.169.254"]),
])
def test_synthetic_dns_is_not_a_general_private_network_permission(provider,url,ips):
    with patch("app.services.ai_service.socket.getaddrinfo", return_value=[(None,None,None,None,(ip,443)) for ip in ips]):
        with pytest.raises(AppError):
            validate_url(url, True, resolve_dns=True, provider=provider)


def test_keys_are_endpoint_bound_and_env_fallback_is_canonical():
    provider=AIProvider(id="test-provider",provider="openai",protocol="responses",base_url="https://api.openai.com/v1")
    put_session_key(provider.id,"synthetic-secret",provider_scope(provider))
    provider.base_url="https://example.com/v1"
    with pytest.raises(AppError,match="重新授权"):
        take_key(provider)
    with patch("app.services.ai_service.get_settings",return_value=Settings(ai_openai_key="synthetic-env-secret")):
        with pytest.raises(AppError,match="未配置"):
            take_key(provider)
        provider.base_url="https://api.openai.com/v1"
        assert take_key(provider)=="synthetic-env-secret"


def test_response_never_saves_echoed_secret_or_untrusted_usage():
    original=httpx.Client
    def handler(request):
        return httpx.Response(200,json={"output":[{"content":[{"type":"output_text","text":'{"note":"synthetic-secret"}'}]}]})
    provider=AIProvider(provider="custom",protocol="responses",base_url="http://127.0.0.1:1234/v1",model="test",allow_local_http=True)
    with patch("app.services.ai_service.httpx.Client",side_effect=lambda **kwargs: original(**kwargs,transport=httpx.MockTransport(handler))):
        with pytest.raises(AppError,match="敏感凭据"):
            call_model(provider,"synthetic-secret","test",[],{})


def test_slow_stream_has_an_elapsed_deadline():
    from types import SimpleNamespace
    original=httpx.Client
    clock=iter([0,0,2])
    response={"output":[{"content":[{"type":"output_text","text":'{"value":314}'}]}]}
    provider=AIProvider(provider="custom",protocol="responses",base_url="http://127.0.0.1:1234/v1",model="test",allow_local_http=True)
    with patch("app.services.ai_service.time",SimpleNamespace(monotonic=lambda:next(clock,2),sleep=lambda _:None)),patch("app.services.ai_service.httpx.Client",side_effect=lambda **kwargs: original(**kwargs,transport=httpx.MockTransport(lambda request:httpx.Response(200,json=response)))):
        with pytest.raises(AppError,match="时限"):
            call_model(provider,"synthetic-secret","test",[],{},timeout_seconds=1)


@pytest.mark.parametrize('body',[[],{'output':[1]}])
def test_malformed_upstream_shape_is_a_controlled_error(body):
    original=httpx.Client
    provider=AIProvider(provider='custom',protocol='responses',base_url='http://127.0.0.1:1234/v1',model='test',allow_local_http=True)
    with patch('app.services.ai_service.httpx.Client',side_effect=lambda **kwargs: original(**kwargs,transport=httpx.MockTransport(lambda request:httpx.Response(200,json=body)))):
        with pytest.raises(AppError,match='结构化JSON'):
            call_model(provider,'synthetic-key','test',[],{})


def test_incomplete_response_is_never_accepted_as_a_partial_ledger():
    original = httpx.Client
    body = {"status":"incomplete","incomplete_details":{"reason":"max_output_tokens"},
            "output":[{"content":[{"type":"output_text","text":'{"records":[]}'}]}]}
    provider = AIProvider(provider="custom",protocol="responses",base_url="http://127.0.0.1:1234",model="test",allow_local_http=True)
    with patch("app.services.ai_service.httpx.Client",side_effect=lambda **kw: original(**kw,transport=httpx.MockTransport(lambda _:httpx.Response(200,json=body)))):
        with pytest.raises(AppError,match="输出长度不足"):
            call_model(provider,"synthetic-key","test",[],{})
    def fields(domain):
        return recognition_schema(domain)["properties"]["records"]["items"]["properties"]
    assert "frequency_unit" not in fields("assets") and "units" not in fields("cashflow")


def test_recognition_http_to_preview_and_atomic_commit(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.database import Base, get_db
    from app.services.bootstrap import ensure_seed_data
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.services.member_service import MemberService
    from app.services.cashflow_service import CashflowService
    import app.api.v1.ai as api
    engine=create_engine(f"sqlite:///{tmp_path / 'recognition.db'}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine)
    local_session=sessionmaker(bind=engine)
    def db_override():
        with local_session() as db:
            yield db
    monkeypatch.setitem(app.dependency_overrides,get_db,db_override)
    monkeypatch.setattr(api,'SessionLocal',local_session)
    with local_session() as session:
        ensure_seed_data(session)
        member=MemberService.create_member(session,"端到端测试")
        category=next(row for row in CashflowService.categories(session) if row.direction=="income")
        member_id,category_id=member.id,category.id
        session.commit()
    client=TestClient(app)
    provider=client.post('/api/v1/ai/providers',json=dict(name="测试服务",provider="custom",protocol="responses",base_url="http://127.0.0.1:1234/v1",model="test-model",allow_local_http=True,is_default=True)).json()['data']
    stale=client.post('/api/v1/ai/recognitions',data={"provider_id":provider['id'],"domain":"cashflow","member_ids":json.dumps([member_id]),"observed_at":"2026-10-07","instructions":"test","expected_scope":"stale-scope","expected_model":provider['model']})
    assert stale.status_code==409
    original=httpx.Client
    def handler(request):
        payload=json.loads(request.content)
        if payload['text']['format']['schema'].get('properties',{}).get('value'):
            output={"value":314}
        else:
            prompt = payload['input'][0]['content'][0]['text']
            context = json.loads(prompt.split('context=', 1)[1].split('\n用户说明', 1)[0])
            assert context['domain'] == 'cashflow'
            assert str(member_id) in context['members']
            assert any(item['id'] == category_id and item['direction'] == 'income' for item in context['categories'])
            assert '现金流仅记录用户明确的大项估算和频率' in prompt and '缺频率不猜' in prompt
            record={key:None for key in recognition_schema('cashflow')['properties']['records']['items']['properties']}
            record.update(name="工资估算",currency="CNY",amount_original="15000",member_id=member_id,category_id=category_id,direction="income",frequency_unit="month",interval=1,source_file_id="notes",evidence_text="每月工资15000元",observed_at="2026-10-07",measurement_kind="estimate",note="")
            output={"records":[record]}
        return httpx.Response(200,json={"output":[{"content":[{"type":"output_text","text":json.dumps(output)}]}],"usage":{"input_tokens":10,"output_tokens":20,"raw":"must-not-persist"}})
    monkeypatch.setattr(api._executor,'submit',lambda fn,*args: fn(*args))
    with patch("app.services.ai_service.httpx.Client",side_effect=lambda **kwargs: original(**kwargs,transport=httpx.MockTransport(handler))):
        for endpoint in ('test','recognitions'):
            authorized=client.post(f"/api/v1/ai/providers/{provider['id']}/session-key",json={"api_key":"synthetic-key","secret_scope":provider['secret_scope']})
            assert authorized.status_code==200
            if endpoint=='test':
                response=client.post(f"/api/v1/ai/providers/{provider['id']}/test",json={"image":True})
                assert response.status_code==200 and response.json()['data']['provider']['image_verified']
            else:
                response=client.post('/api/v1/ai/recognitions',data={"provider_id":provider['id'],"domain":"cashflow","member_ids":json.dumps([member_id]),"observed_at":"2026-10-07","instructions":"每月工资15000元","expected_scope":provider['secret_scope'],"expected_model":provider['model']},files=[('files',('synthetic.png',make_test_image(),'image/png'))])
                assert response.status_code==200,response.text
    batch_id=response.json()['data']['id']
    assert client.get('/api/v1/cashflows/items').json()['data']==[]
    preview=client.post(f'/api/v1/imports/batches/{batch_id}/preview').json()['data']
    assert preview['preview']['rows'][0]['action']=='insert',preview
    assert 'raw' not in preview['result']['usage']
    request={"revision":preview['revision'],"indexes":[0],"idempotency_key":"http-idempotent"}
    result=client.post(f'/api/v1/imports/batches/{batch_id}/commit',json=request)
    assert result.status_code==200,result.text
    assert client.post(f'/api/v1/imports/batches/{batch_id}/commit',json=request).json()==result.json()
    assert len(client.get('/api/v1/cashflows/items').json()['data'])==1
