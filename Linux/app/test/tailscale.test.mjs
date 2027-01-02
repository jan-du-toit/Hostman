import test from 'node:test';
import assert from 'node:assert/strict';
import {tailscale} from '../lib/tailscale.mjs';
import {upstreamsFor} from '../lib/dns.mjs';
import {createDashboard} from '../lib/dashboard.mjs';
const calls=[];
const device={BackendState:'Running',Self:{HostName:'note',TailscaleIPs:['100.73.10.1']},Peer:{p:{HostName:'gw',TailscaleIPs:['100.81.0.3'],ExitNodeOption:true,Online:true}},CurrentTailnet:{MagicDNSSuffix:'design.ts.net'},AuthURL:'javascript:alert(1)'};
const fake=async args=>{calls.push(args);return JSON.stringify(args[0]==='status'?device:{CorpDNS:true,Secret:'private'});};
test('Tailscale status and allowlisted controls',async()=>{
 const data=await tailscale('status',null,fake);
 assert.equal(data.suffix,'design.ts.net');assert.equal(data.login,'');
 assert.equal(data.prefs.dns,true);assert(!JSON.stringify(data).includes('private'));
 for(const [action,value,args] of [['disconnect',null,['down']],['connect',null,['up','--timeout=10s']],['dns',false,['set','--accept-dns=false']],['shields',true,['set','--shields-up=true']],['routes',true,['set','--accept-routes=true']],['exit','100.81.0.3',['set','--exit-node=100.81.0.3']]]){
   await tailscale(action,value,fake);assert.deepEqual(calls.at(-1),args);
 }
 for(const [action,value] of [['shell','echo'],['dns','true'],['exit','100.0.0.1'],['exit','--reset']])await assert.rejects(tailscale(action,value,fake));
});
test('MagicDNS private queries stay on the scoped resolver',()=>{
 const cfg={upstreams:['1.1.1.1'],magicSuffix:'design.ts.net'};
 assert.deepEqual(upstreamsFor('dev.design.ts.net',cfg),['100.100.100.100']);
 assert.deepEqual(upstreamsFor('notdesign.ts.net',cfg),cfg.upstreams);
 assert.deepEqual(upstreamsFor('example.org',cfg),cfg.upstreams);
});
test('Tailscale endpoints require a local administrator session and CSRF',async()=>{
 const changed=[];
 const srv=await createDashboard({port:0,auth:async()=>({user:'admin'}),tail:(a,v)=>tailscale(a,v,fake),mutate:(...a)=>changed.push(a)});
 const origin='http://127.0.0.1:'+srv.address().port;
 const send=(path,body,headers={})=>fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{Origin:origin,...headers},body:body?JSON.stringify(body):undefined});
 try{
  assert.equal((await send('tailscale')).status,401);
  const r=await send('login',{username:'admin',password:'test'});
  const headers={Cookie:r.headers.get('set-cookie').split(';')[0]};
  assert.equal((await send('tailscale',{action:'connect'},headers)).status,403);
  headers['X-Hostman-CSRF']=(await r.json()).csrf;
  assert.equal((await send('tailscale',{action:'magic',value:true},headers)).status,200);
  assert.deepEqual(changed,[['dns-config',{magicSuffix:'design.ts.net'}]]);
 }finally{srv.closeAllConnections();srv.close();}
});
