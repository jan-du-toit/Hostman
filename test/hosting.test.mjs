import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { python,root } from '../lib/bridge.mjs';
import { hosting } from '../lib/hosting.mjs';
import { createDashboard } from '../lib/dashboard.mjs';

test('SQLite, installation, container scope, statistics and offline use',()=>{
  const py=python();
  const run=spawnSync(py.exe,[...py.args,'-B',join(root,'test','hosting_test.py')],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
});

test('every catalog service has an upstream credit and unique ID and port',async()=>{
  const catalog=await hosting({action:'catalog'});
  const notices=readFileSync(join(root,'docs/THIRD-PARTY-NOTICES.md'),'utf8');
  assert.ok(catalog.length>=15);
  for(const key of ['id','port'])assert.equal(new Set(catalog.map(a=>a[key])).size,catalog.length);
  for(const app of catalog)assert.ok(notices.includes('https://github.com/'+app.repo+')'),app.name);
  for(const [,file] of notices.matchAll(/\]\((licenses\/[^)]+)\)/g))
    assert.ok(readFileSync(join(root,'docs',file)).length);
});

test('hosting routes require login, CSRF, known services and fixed operations',async t=>{
  const calls=[];
  const server=await createDashboard({port:0,auth:async()=>({user:'tester'}),apps:async (request,notify)=>{
    if(request.action==='catalog')return [{id:'memos'}];
    calls.push(request);
    notify?.({label:'Stopping service',overall:5});
    return {message:'ok'};
  }});
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const headers={Origin:url};
  const post=(body,path='hosting')=>fetch(url+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await fetch(url+'/api/logo/memos')).status,401);
  assert.equal((await fetch(url+'/api/library')).status,401);
  assert.equal((await post({action:'state'})).status,401);
  const login=await post({username:'tester',password:'fixture'},'login');
  headers.Cookie=login.headers.get('set-cookie').split(';')[0];
  const get={action:'get',id:'memos'};
  assert.equal((await post(get)).status,403);
  headers['X-Hostman-CSRF']=(await login.json()).csrf;
  for(const request of [{...get,id:'other'},{...get,action:'exec'},{...get,image:'other'}])
    assert.equal((await post(request)).status,400);
  const remove={...get,action:'delete',container:'a'.repeat(64)};
  for(const request of [remove,{...remove,confirm:'yes'},{...remove,confirm:true,container:'short'}])
    assert.equal((await post(request)).status,400);
  for(const request of [{...get,action:'install',dnsRecord:'yes'},
                        {...get,action:'preferences',dnsRecord:true},
                        {action:'lan',lan:{address:'10.0.0.1',clients:'all'}}])
    assert.equal((await post(request)).status,400);
  assert.equal(calls.length,0);
  assert.equal((await post(get)).status,200);
  assert.equal(calls[0].id,'memos');
  headers.Accept='application/x-ndjson';
  const stream=await post({...remove,confirm:true});
  assert.match(stream.headers.get('content-type'),/application\/x-ndjson/);
  assert.deepEqual((await stream.text()).trim().split('\n').map(line=>JSON.parse(line)),[
    {progress:{label:'Stopping service',overall:5}},{result:{message:'ok'}}]);
  assert.equal(calls[1].container,remove.container);
});

test('Linux editions, CLI web GUI choice and upgrade defaults',{skip:process.platform!=='linux'},()=>{
  const choose=(edition,gui,update='0')=>spawnSync('bash',['-ec',
    'source scripts/edition.sh; EDITION=$1 WEB_GUI=$2 UPDATING=$3 INSTALL=/nonexistent; choose_edition; echo "$EDITION/$WEB_GUI"',
    'test',edition,gui,update],{cwd:root,encoding:'utf8'});
  assert.equal(choose('desktop','').stdout.trim(),'desktop/yes');
  assert.equal(choose('desktop','no').status,1);
  assert.equal(choose('cli','yes').stdout.trim(),'cli/yes');
  assert.equal(choose('cli','no').stdout.trim(),'cli/no');
  assert.equal(choose('desktop','','1').stdout.trim(),'desktop/');
  assert.equal(choose('','').stdout.trim(),'cli/');
});

test('live charts compute rates, ignore counter resets and expire old samples',()=>{
  const source=readFileSync(join(root,'dashboard/activity.js'),'utf8');
  const {recordSamples,histories}=runInNewContext(source+'\n;({recordSamples,histories})',{
    window:{addEventListener(){}},matchMedia:()=>({matches:true})});
  const metrics={cpu:'2.51%',memory:'2MiB / 4GiB',network:'100B / 1kB',disk:'0B / 1MB'};
  const app={container:'one',state:'running',metrics};
  const sample=time=>recordSamples({memos:app},time);
  const points=()=>histories.get('memos').points;
  sample(0);
  assert.ok(Number.isNaN(points()[0].disk[0]));
  app.metrics={...metrics,network:'3.1kB / 10kB',disk:'6kB / 0B'};
  sample(3000);
  const point=points()[1];
  assert.equal(point.cpu[0],2.51);
  assert.equal(point.memory[0],2*1024**2);
  assert.deepEqual([...point.network],[1000,3000]);
  assert.equal(point.disk[0],2000);
  assert.ok(Number.isNaN(point.disk[1]));
  for(let time=6000;time<=90000;time+=3000)sample(time);
  assert.equal(points()[0].time,30000);
  sample(120000);
  assert.equal(points().length,1);
  app.container='two';
  sample(123000);
  assert.equal(points().length,1);
  app.state='exited';
  sample(126000);
  assert.equal(histories.size,0);
});
