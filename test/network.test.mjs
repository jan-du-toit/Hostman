import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { appProxy, clientFilter, withRoutes } from '../lib/network.mjs';
import { createDnsServer, answerAddresses, exchange, makeQuery } from '../lib/dns.mjs';

const config={ttl:30,upstreams:[],timeoutMs:150};
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}

test('private zone is authoritative, dynamic and guarded on both transports',async t=>{
  const address='127.0.0.1',port=await freePort();
  let enabled=true;
  const table=withRoutes(new Map(),{'uptime-kuma.hostman':13001},'192.168.1.4');
  const server=await createDnsServer({addresses:[address],config,table,port,allow:async()=>enabled});
  t.after(()=>server.close());
  const lookup=(name,tcp,type=1)=>exchange(makeQuery(name,type),{address,port},350,tcp);
  for(const tcp of [false,true]){
    assert.equal(answerAddresses(await lookup('UPTIME-KUMA.hostman',tcp))[0].address,'192.168.1.4');
    assert.equal((await lookup('uptime-kuma.hostman',tcp,28))[3]&15,0);
    for(const name of ['hostman','unknown.hostman','other.test.hostman']){
      const packet=await lookup(name,tcp);
      assert.equal(packet[3]&15,3);
      assert.ok(packet[2]&4);
    }
  }
  server.update(new Map(),config);
  assert.equal((await lookup('uptime-kuma.hostman',false))[3]&15,3);
  enabled=false;
  for(const tcp of [false,true])await assert.rejects(lookup('unknown.hostman',tcp));
});

test('allowlist enforces exact IP and optional same-interface complete MAC match',async()=>{
  const lan={interface:'eth0',rules:{'10.1.1.2':'','10.1.1.3':'02:01:02:03:04:05'}};
  let row='10.1.1.3 0x1 0x2 02:01:02:03:04:05 * eth0';
  const allow=clientFilter(lan,async()=>row);
  assert.equal(await allow('10.1.1.2'),true);
  assert.equal(await allow('10.1.1.20'),false);
  assert.equal(await allow('10.1.1.3'),true);
  const valid=row;
  for(const invalid of ['',valid.replace('eth0','eth1'),valid.replace('0x2','0x0'),valid.replace(':05',':06')]){
    row=invalid;
    assert.equal(await allow('10.1.1.3'),false);
  }
  assert.equal(await clientFilter(lan,async()=>{throw Error();})('10.1.1.3'),false);
});

test('HTTP routing allows only enabled names and permitted clients',async t=>{
  const address='127.0.0.1';
  const backend=http.createServer((req,res)=>res.end(req.headers.host+' '+req.url+' '+(req.headers['x-forwarded-for']||'')));
  await new Promise(resolve=>backend.listen(0,address,resolve));
  t.after(()=>backend.close());
  let enabled=true;
  const proxy=await appProxy({address,port:0,routes:{'home-assistant.hostman':backend.address().port},
    allow:ip=>enabled&&ip===address});
  t.after(()=>proxy.close());
  const request=host=>new Promise((resolve,reject)=>{
    http.get({hostname:address,port:proxy.port,path:'/path?q=test',headers:{host,'X-Forwarded-For':'forged'}},res=>{
      let data='';
      res.on('data',chunk=>data+=chunk);
      res.on('end',()=>resolve([res.statusCode,data]));
    }).on('error',reject);
  });
  assert.deepEqual(await request('home-assistant.hostman'),[200,'home-assistant.hostman /path?q=test ']);
  for(const name of ['localhost','127.0.0.1:8090','home-assistant.hostman.invalid'])
    assert.equal((await request(name))[0],404);
  enabled=false;
  assert.equal((await request('home-assistant.hostman'))[0],403);
});
