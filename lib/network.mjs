import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isIPv4 } from 'node:net';
import { createDnsServer } from './dns.mjs';

function privateIP(ip){
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip);
}

export function clientFilter(lan, arp=()=>readFile('/proc/net/arp','utf8')){
  const {rules,interface:device}=lan;
  return async ip=>{
    if(!privateIP(ip)||!Object.hasOwn(rules,ip))return false;
    const mac=rules[ip];
    if(mac==='')return true;
    if(typeof mac!=='string'||!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac))return false;
    try{
      return (await arp()).split('\n').some(line=>{
        const [address,,flags,hardware,,iface]=line.trim().split(/\s+/);
        return address===ip && iface===device && (Number(flags)&2)!==0 && hardware?.toLowerCase()===mac;
      });
    }catch{return false;}
  };
}

export function withRoutes(table,routes,address){
  const result=new Map(table);
  for(const name of Object.keys(routes))result.set(name,[address]);
  return result;
}

function headersFor(req,upgrade){
  const headers={...req.headers};
  for(const header of Object.keys(headers)){
    if(header.startsWith('x-forwarded-')||['forwarded','x-real-ip','proxy-authorization','proxy-connection',
       'keep-alive','connection','transfer-encoding','upgrade','te','trailer'].includes(header))delete headers[header];
  }
  if(upgrade){headers.connection='Upgrade';headers.upgrade='websocket';}
  return headers;
}

// Only enabled catalog destinations on loopback. No client-supplied destinations.
export async function appProxy({address,port=80,routes,allow}){
  const sockets=new Set();
  async function forward(req,res,head){
    const socket=req.socket;
    const fail=code=>{
      if(!res){socket.destroy();return;}
      if(res.headersSent){res.destroy();return;}
      res.writeHead(code,{'Content-Type':'text/plain','Connection':'close'});
      res.end(code===502?'Service unavailable.':'Hostman route unavailable.');
    };
    if(!await allow(socket.remoteAddress)||socket.destroyed)return fail(403);
    const name=(req.headers.host||'').toLowerCase().replace(/:80$/,'').replace(/\.$/,'');
    if(!Object.hasOwn(routes,name)||!req.url.startsWith('/')||req.url.startsWith('//'))return fail(404);
    if(!res && req.headers.upgrade?.toLowerCase()!=='websocket')return fail(400);
    const upstream=http.request({hostname:'127.0.0.1',port:routes[name],method:req.method,
      path:req.url,headers:headersFor(req,!res),agent:false});
    upstream.on('error',()=>fail(502));
    upstream.setTimeout(120000,()=>upstream.destroy());
    upstream.on('response',reply=>{
      if(!res){reply.destroy();return fail(502);}
      res.writeHead(reply.statusCode,reply.headers);
      reply.on('error',()=>res.destroy());
      reply.pipe(res);
    });
    if(!res){
      upstream.on('upgrade',(reply,peer,rest)=>{
        if(socket.destroyed){peer.destroy();return;}
        const lines=['HTTP/1.1 101 Switching Protocols'];
        for(let i=0;i<reply.rawHeaders.length;i+=2)lines.push(reply.rawHeaders[i]+': '+reply.rawHeaders[i+1]);
        socket.write(lines.join('\r\n')+'\r\n\r\n');
        if(rest.length)socket.write(rest);
        if(head.length)peer.write(head);
        peer.on('error',()=>socket.destroy());
        peer.on('close',()=>socket.destroy());
        socket.on('close',()=>peer.destroy());
        peer.pipe(socket).pipe(peer);
      });
      upstream.end();
    }else{
      res.on('close',()=>upstream.destroy());
      req.pipe(upstream);
    }
  }
  const server=http.createServer((req,res)=>forward(req,res).catch(()=>res.destroy()));
  server.maxConnections=128;
  server.on('connection',socket=>{
    sockets.add(socket);
    socket.on('error',()=>socket.destroy());
    socket.on('close',()=>sockets.delete(socket));
  });
  server.on('upgrade',(req,socket,head)=>forward(req,null,head).catch(()=>socket.destroy()));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,address,resolve);});
  return {port:server.address().port,close:()=>{
    for(const socket of sockets)socket.destroy();
    return new Promise(resolve=>server.close(resolve));
  }};
}

// Keep loopback DNS available even when the LAN address vanishes or port 80 is busy.
export async function networkServer({dataDir,table,config,port,logger,onQuery,httpPort=80}){
  const local=await createDnsServer({table,config,port,logger,onQuery});
  let signature,lanDns,lan,proxies=[],routes={},closed=false;
  async function reset(){
    signature=undefined;
    await Promise.all([...proxies,lanDns].filter(Boolean).map(server=>server.close()));
    lanDns=null;proxies=[];routes={};lan=null;
  }
  async function update(table,config){
    let raw,settings;
    try{
      raw=await readFile(join(dataDir,'network.json'),'utf8').catch(e=>{
        if(e.code==='ENOENT')return '{"lan":null,"routes":{}}';
        throw e;
      });
      settings=JSON.parse(raw);
      for(const [name,target] of Object.entries(settings.routes)){
        if(!/^[a-z0-9-]+\.hostman$/.test(name)||!Number.isInteger(target)||target<1024||target>65535)
          throw new Error('Invalid app route.');
      }
      const next=settings.lan;
      if(next && (!privateIP(next.address)||!next.rules||!Object.keys(next.rules).length||
          !networkInterfaces()[next.interface]?.some(info=>info.address===next.address&&!info.internal)))
        throw new Error('LAN DNS unavailable. Check the selected interface and client list.');
    }catch(e){await reset();local.update(table,config);throw e;}
    if(closed)return;
    if(signature!==raw){
      await reset();
      lan=settings.lan;
      routes=settings.routes;
      signature=raw;
    }
    local.update(withRoutes(table,routes,'127.0.0.1'),config);
    let bindError;
    if(lan){
      const records=withRoutes(table,routes,lan.address);
      if(lanDns)lanDns.update(records,config);
      else try{
        lanDns=await createDnsServer({addresses:[lan.address],allow:clientFilter(lan),port,logger,onQuery,
          config,table:records});
      }catch(error){bindError=error;}
    }
    if(Object.keys(routes).length){
      const targets=[{address:'127.0.0.1',allow:ip=>ip==='127.0.0.1'}];
      if(lanDns)targets.push({address:lan.address,allow:clientFilter(lan)});
      for(const target of targets.slice(proxies.length)){
        if(closed)return;
        proxies.push(await appProxy({...target,port:httpPort,routes}));
      }
    }
    if(bindError)throw bindError;
  }
  return {update,async close(){closed=true;await reset();await local.close();}};
}
