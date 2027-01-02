import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import {createProxy,validateProxy} from '../lib/proxy.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {root,python} from '../lib/bridge.mjs';
const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',r));
const stop=server=>new Promise(r=>server.close(r));
function request(port,host,path='/',body='',headers={}){
  return new Promise((resolve,reject)=>{const r=http.request({hostname:'127.0.0.1',port,path,method:body?'POST':'GET',headers:{host,...headers}},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString()}));});r.on('error',reject);r.end(body);});
}
const config=target=>({bind:'127.0.0.1',port:0,timeoutMs:1000,routes:[{host:'nas.test',target,enabled:true}]});
test('proxy routes hosts, streams uploads, replaces forwarded headers and reloads routes',async()=>{
  const upstream=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({path:req.url,host:req.headers.host,forwarded:req.headers['x-forwarded-for'],source:req.headers['x-forwarded-host'],body}));});});
  await listen(upstream);const target='http://127.0.0.1:'+upstream.address().port;
  const proxy=await createProxy({config:config(target),logger:()=>{}});const port=proxy.server.address().port;
  try{
    const r=await request(port,'NaS.TeSt:'+port,'/files?a=1','payload',{connection:'keep-alive, X-Untrusted','X-Untrusted':'remove','x-forwarded-for':'evil'});assert.equal(r.status,200);const d=JSON.parse(r.body);assert.equal(d.path,'/files?a=1');assert.equal(d.body,'payload');assert.equal(d.source,'NaS.TeSt:'+port);assert.equal(d.forwarded,'127.0.0.1');assert.equal(d.host,'127.0.0.1:'+upstream.address().port);
    assert.equal((await request(port,'unknown.test')).status,404);
    assert.equal((await request(port,'nas.test','http://evil.test/')).status,400);
    assert.equal((await request(port,'nas.test','//evil.test/')).status,400);
    proxy.update({...config(target),routes:[{host:'nas.test',target,enabled:false}]});assert.equal((await request(port,'nas.test')).status,404);
    proxy.update({...config(target),routes:[{host:'other.test',target,enabled:true}]});assert.equal((await request(port,'other.test')).status,200);
    assert.throws(()=>proxy.update({...config(target),port:20}),/Restart/);
  }finally{await proxy.close();await stop(upstream);}
});
test('proxy handles unavailable destinations, timeout and loop rejection',async()=>{
  const silent=http.createServer(()=>{});await listen(silent);const proxy=await createProxy({config:config('http://127.0.0.1:'+silent.address().port),logger:()=>{}});const port=proxy.server.address().port;
  try{
    assert.equal((await request(port,'nas.test')).status,504);
    proxy.update(config('http://127.0.0.1:'+port));assert.equal((await request(port,'nas.test')).status,508);
    const oldPort=silent.address().port;await stop(silent);proxy.update(config('http://127.0.0.1:'+oldPort));assert.equal((await request(port,'nas.test')).status,502);
  }finally{await proxy.close();if(silent.listening)await stop(silent);}
});
test('proxy supports a WebSocket upgrade and preserves both sides of the stream',async()=>{
  const upstream=http.createServer();upstream.on('upgrade',(req,socket,head)=>{socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');if(head.length)socket.write(head);socket.pipe(socket);});await listen(upstream);
  const proxy=await createProxy({config:config('http://127.0.0.1:'+upstream.address().port),logger:()=>{}});
  try{
    await new Promise((resolve,reject)=>{const client=net.createConnection({host:'127.0.0.1',port:proxy.server.address().port});const timer=setTimeout(()=>{client.destroy();reject(new Error('WebSocket timed out'));},3000);let buffer='';client.on('error',reject);client.on('connect',()=>client.write('GET /socket HTTP/1.1\r\nHost: nas.test\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\nping-payload'));client.on('data',chunk=>{buffer+=chunk;if(buffer.includes('ping-payload')){assert.match(buffer,/101 Switching Protocols/);clearTimeout(timer);client.destroy();resolve();}});});
  }finally{await proxy.close();await stop(upstream);}
});
test('proxy target validation rejects credentials and unsafe destinations',()=>{
  for(const target of ['file:///etc/hosts','http://user:password@127.0.0.1','https://example.com/path','http://127.0.0.1?x=1'])assert.throws(()=>validateProxy(config(target)),/Invalid/);
});
test('CLI proxy lifecycle creates DNS record and exports/imports its configuration',()=>{
  const dir=mkdtempSync(join(tmpdir(),'hostman-proxy-cli-'));const hosts=join(dir,'hosts');writeFileSync(hosts,'127.0.0.1 localhost\n');const env={...process.env,HOSTMAN_DATA_DIR:join(dir,'data'),HOSTMAN_HOSTS_FILE:hosts};
  const cli=args=>spawnSync(process.execPath,[join(root,'bin/hostman.mjs'),...args],{env,encoding:'utf8'});
  const data=()=>JSON.parse(cli(['list','--json']).stdout).data;
  try{
    let r=cli(['proxy','add','nas.test','http://192.168.1.50:5000']);assert.equal(r.status,0,r.stderr);assert.equal(data().proxy.routes[0].target,'http://192.168.1.50:5000');assert.equal(data().entries[0].ip,'127.0.0.1');
    assert.equal(cli(['proxy','set','nas.test','--target','https://192.168.1.60:9000']).status,0);
    assert.equal(cli(['proxy','route-disable','nas.test']).status,0);assert.equal(data().proxy.routes[0].enabled,false);
    assert.equal(cli(['proxy','config','--port','8090']).status,1);assert.equal(data().proxy.port,80);
    assert.equal(cli(['proxy','config','--bind','0.0.0.0','--port','8080']).status,0);assert.equal(data().proxy.bind,'0.0.0.0');
    const file=join(dir,'export.json');assert.equal(cli(['export',file]).status,0);assert.equal(cli(['proxy','remove','nas.test']).status,0);assert.equal(data().entries.length,1);
    assert.equal(cli(['import',file,'--yes']).status,0);assert.equal(data().proxy.routes.length,1);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
