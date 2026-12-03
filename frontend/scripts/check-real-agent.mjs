// Opt-in paid/real model check. The model receives ONLY synthetic ledger data.
// Run with built frontend; see docs/agent-acceptance.md.
import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, rm, cp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium, expect} from '@playwright/test';

if (!process.argv.includes('--run-real-agent')) throw Error('Pass --run-real-agent to use your logged-in Codex CLI and a disposable synthetic ledger.');
const root = fileURLToPath(new URL('../../', import.meta.url));
const temp = await mkdtemp(path.join(tmpdir(), 'homefolio-agent-check-'));
const data = path.join(temp, 'ledger'), work = path.join(temp, 'agent-workspace');
await mkdir(work);
await cp(path.join(root,'skills/homefolio'), path.join(work,'.agents/skills/homefolio'),{recursive:true});
const automated = process.argv.includes('--approve-fixture');
const exe = process.env.HBS_TEST_LAUNCHER;
const python = process.env.HBS_TEST_PYTHON || 'python3';
const launcher = spawn(exe || python,[...(exe ? [] : [path.join(root,'backend/local_web.py')]),'--data-dir',data,'--no-browser'], {
  cwd:temp, env:{...process.env,HBS_AGENT_PROFILE_DIR:path.join(temp,'配对 profiles'),HBS_ENABLE_SCHEDULER:'false',HBS_ENABLE_BOOTSTRAP_SNAPSHOT:'false'},
  stdio:'ignore',
});
let browser;
const report = {host:execFileSync('codex',['--version'],{encoding:'utf8'}).trim(), calls:[], approval:automated?'allowlisted synthetic fixture, separate browser actor':'human in the application'};

// Capture tool execution evidence, not model reasoning, credentials or raw sessions.
async function agent(config, prompt, thread) {
  const args=['exec','--ignore-user-config','--skip-git-repo-check','-s','read-only','--disable','shell_tool','--disable','apps','--disable','plugins',
    '-c',`mcp_servers.homefolio.command=${JSON.stringify(config.command)}`,
    '-c',`mcp_servers.homefolio.args=${JSON.stringify(config.args)}`,
    '-c',`projects.${JSON.stringify(work)}.trust_level="trusted"`, '--json'];
  if (thread) args.push('resume',thread);
  args.push(prompt);
  const p=spawn('codex',args,{cwd:work,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';
  p.stdout.setEncoding('utf8').on('data',s=>{stdout+=s;});
  p.stderr.setEncoding('utf8').on('data',s=>{stderr=(stderr+s).slice(-4000);});
  const timer=setTimeout(()=>p.kill(),180000);
  let code;
  try {code=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',resolve);});} finally {clearTimeout(timer);}
  if(code!==0) throw Error('Codex run failed: '+stderr.slice(-500));
  const events=stdout.split('\n').filter(s=>s.startsWith('{')).map(s=>JSON.parse(s));
  const id=events.find(e=>e.type==='thread.started')?.thread_id;
  const completed=events.filter(e=>e.type==='item.completed' && e.item?.type==='mcp_tool_call' &&
    e.item.server==='homefolio' && e.item.status==='completed' && !e.item.error && !e.item.result?.isError);
  const calls=completed.map(e=>e.item.tool);
  console.log('Codex successful MCP tools:',calls.join(', '));
  report.calls.push(calls);
  assert(id && (!thread || thread===id),'Must use the same real Agent conversation');
  return {id,calls,completed};
}

try {
  let state;
  for(let i=0;i<250;i++){
    if(launcher.exitCode!==null) throw Error('Isolated launcher exited');
    try {state=JSON.parse((await readFile(path.join(data,'.launcher.lock'))).subarray(1).toString()); if(state.ticket) break;} catch {}
    await wait(200);
  }
  assert(state?.port && state.ticket);
  const origin='http://127.0.0.1:'+state.port;
  browser=await chromium.launch({channel:process.env.HBS_TEST_BROWSER_CHANNEL || undefined,headless:automated});
  const page=await browser.newPage();
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/health')).ok)break;}catch{} await wait(200);}
  await page.goto(origin+'/_local/open?ticket='+state.ticket);
  // This authenticated test actor seeds a known single row and checks readback.
  // Neither browser ticket nor privileged UI session is passed to Codex.
  const api=async(method,endpoint,body)=>{
    const res=await page.request.fetch(origin+'/api/v1'+endpoint,{method,data:body,headers:{Origin:origin}});
    assert(res.ok(),endpoint+': '+res.status());return (await res.json()).data;
  };
  const member=await api('POST','/members',{name:'小林'}), tree=await api('GET','/categories?type=asset');
  const [c1]=tree,[c2]=c1.children,[c3]=c2.children;
  await api('POST','/holdings',{type:'asset',member_id:member.id,name:'日常储备金',category_l1_id:c1.id,category_l2_id:c2.id,
    category_l3_id:c3.id,currency:'CNY',amount_original:'800',target_ratio:'20'});
  await page.goto(origin+'/settings');
  await page.getByLabel('连接名称').fill('合成账本 Codex');
  await page.getByLabel('访问范围').selectOption('draft');
  await page.getByRole('button',{name:'创建连接'}).click();
  const cfg=page.getByLabel('宿主配置内容');
  await expect(cfg).toBeVisible();
  const config=JSON.parse(await cfg.inputValue()).mcpServers.homefolio;
  const first=await agent(config,'使用 $homefolio 官方技能和该 MCP，不要使用终端、修改文件或访问其他服务。先用 status、summary、holdings 查账，再为小林的日常储备金创建一个资产更新草稿。余额通知：这个条目所有账户的完整新余额为人民币 950 元；不改分类和目标比例。不要提交。创建后用 holdings 再核查正式金额，告诉我旧值、新值、批次编号及下一步。');
  for(const key of ['status','summary','holdings','create_draft'])assert(first.calls.includes(key),'missing '+key);
  assert(first.calls.lastIndexOf('holdings')>first.calls.indexOf('create_draft'),'agent must check pre-approval value');
  const batches=(await api('GET','/imports/batches')).filter(b=>b.source==='agent');
  assert.equal(batches.length,1); const id=batches[0].id;
  const batch=await api('GET','/imports/batches/'+id);
  assert.equal(batch.records.length,1); assert.equal(Number(batch.records[0].amount_original),950);
  const candidate=batch.preview.rows[0];
  assert.equal(candidate.name,'日常储备金');assert.equal(candidate.after.member_id,member.id);
  assert.equal(candidate.after.category_l3_id,c3.id);assert.equal(candidate.after.currency,'CNY');
  assert.equal(Number(candidate.before?.amount_original),800);assert.equal(Number(candidate.after.amount_original),950);
  assert.equal(Number(candidate.after.target_ratio),20);
  const balance=async()=>{const rows=await api('GET','/holdings'); assert.equal(rows.length,1); return rows[0];};
  assert.equal(Number((await balance()).amount_original),800);
  await page.goto(origin+'/import?batch='+id);
  if(automated){
    await page.getByRole('button',{name:'更正',exact:true}).click();
    await page.getByLabel('已核对来源口径、观察日期和重复信息。').check();
    await page.getByLabel(/^我已核对：这是该条目的完整余额/).check();
    await page.getByRole('button',{name:'保存并重新预检'}).click();
    await expect(page.getByRole('dialog',{name:'更正导入候选'})).not.toBeVisible();
    const reviewed=(await api('GET','/imports/batches/'+id)).preview.rows[0];
    assert.equal(reviewed.action,'update',reviewed.error || 'unexpected reviewed action');
    const select=page.getByRole('checkbox',{name:/^选择第.*日常储备金/});
    await expect(select).toBeEnabled();await select.check();
    await page.getByRole('button',{name:'确认更新 1 行'}).click();
    await page.getByRole('dialog',{name:'确认更新账本'}).getByRole('button',{name:'确认提交'}).click();
  } else {
    console.log('请在已打开的隔离账本核对 800 → 950 并确认这 1 行。');
  }
  await expect.poll(async()=>Number((await balance()).amount_original),{timeout:automated?15000:600000}).toBe(950);
  const second=await agent(config,`用户已在家底儿完成确认。请用 draft_status 读取刚才批次 ${id} 的实际回执，再用 holdings 和 summary 回读新余额和目标比例，报告实际写了几项。不要新建任何草稿。`,first.id);
  for(const key of ['draft_status','holdings','summary']) assert(second.calls.includes(key),'missing '+key);
  const toolsEvidence=key=>JSON.stringify(second.completed.find(e=>e.item.tool===key)?.item.result);
  assert(toolsEvidence('draft_status').includes('committed') && toolsEvidence('holdings').includes('950'),'agent must receive posted receipt and balance');
  const final=await api('GET','/imports/batches/'+id);
  assert.equal(final.result.updated,1); assert.equal((await api('GET','/imports/batches/'+id+'/changes')).length,1);
  assert.equal(Number((await balance()).target_ratio),20);
  assert.equal((await api('GET','/imports/batches')).filter(b=>b.source==='agent').length,1);
  Object.assign(report,{before:800,after:950,updated:1,auditRows:1,targetRatio:20,sameThread:true});
  console.log(JSON.stringify(report));
  if(process.env.HBS_AGENT_REPORT) await writeFile(process.env.HBS_AGENT_REPORT,JSON.stringify(report,null,2)+'\n',{mode:0o600});
} finally {
  await browser?.close();
  if(launcher.exitCode===null){
    const stopped=new Promise(resolve=>launcher.once('exit',resolve));launcher.kill('SIGTERM');
    await Promise.race([stopped,wait(4000)]);if(launcher.exitCode===null && !launcher.signalCode) launcher.kill('SIGKILL');
  }
  await rm(temp,{recursive:true,force:true});
}
