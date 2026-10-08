"""Local synthetic provider for manual UI acceptance, never a real model account.

Run: PYTHONPATH=backend .venv/bin/python backend/tests/homefolio_demo_provider.py
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from app.services.ai_service import recognition_schema


class Handler(BaseHTTPRequestHandler):
    def reply(self, body):
        content=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        self.reply({'data':[{'id':'synthetic-vision-model','input_modalities':['text','image']}]})

    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        schema=body['text']['format']['schema']
        if 'value' in schema['properties']:
            output={'value':314}
        else:
            prompt=body['input'][0]['content'][0]['text']
            context=json.loads(prompt.split('context=',1)[1].split('\n用户说明',1)[0])
            domain=context['domain']
            category=next(item for item in context['categories'] if item['direction']==('asset' if domain=='assets' else 'income') and item['level']==(3 if domain=='assets' else 1))
            record={key:None for key in recognition_schema(domain)['properties']['records']['items']['properties']}
            record.update(name='截图现金' if domain=='assets' else '截图工资估算',amount_original='18000',currency='CNY',member_id=int(next(iter(context['members']))),source_file_id=context['sources'][0]['id'] if context['sources'] else 'notes',evidence_text='仅供测试：模拟识别金额18000 CNY',measurement_kind='cash' if domain=='assets' else 'estimate',observed_at=context['observed_at'],note='')
            if domain=='assets':
                record.update(type='asset',category_l3_id=category['id'])
            else:
                record.update(direction='income',category_id=category['id'],frequency_unit='month',interval=1)
            output={'records':[record]}
        self.reply({'output':[{'content':[{'type':'output_text','text':json.dumps(output,ensure_ascii=False)}]}],'usage':{'input_tokens':30,'output_tokens':80,'total_tokens':110}})

    def log_message(self,*args):
        pass


if __name__=='__main__':
    print('Synthetic test provider on http://127.0.0.1:49766/v1; no external model requests',flush=True)
    ThreadingHTTPServer(('127.0.0.1',49766),Handler).serve_forever()
