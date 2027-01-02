import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { domainToASCII } from 'node:url';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';

const hop = new Set(['connection','proxy-connection','keep-alive','te','trailer','transfer-encoding','upgrade','proxy-authorization','proxy-authenticate']);
function headers(input, upgrade=false) {
  const excluded = new Set([...hop, ...String(input.connection||'').toLowerCase().split(',').map(s=>s.trim())]);
  const output = {};
  for (const [name,value] of Object.entries(input)) if (!excluded.has(name.toLowerCase()) && !name.toLowerCase().startsWith('x-forwarded-') && name.toLowerCase() !== 'forwarded') output[name]=value;
  if (upgrade) { output.connection='Upgrade'; output.upgrade=input.upgrade; }
  return output;
}
export function validateProxy(config) {
  if (!config || !net.isIP(config.bind) || !Number.isInteger(config.port) || config.port<0 || config.port>65535 || !Number.isInteger(config.timeoutMs) || config.timeoutMs<1000 || config.timeoutMs>120000 || !Array.isArray(config.routes) || config.routes.length>1000) throw new Error('Invalid proxy configuration.');
  const routes=new Map();
  for(const r of config.routes) {
    const host=domainToASCII(String(r.host||'')).toLowerCase();
    if(!host || host.length>253 || host.split('.').some(p=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p)) || routes.has(host) || typeof r.enabled!=='boolean') throw new Error('Invalid or duplicate proxy hostname.');
    const url=new URL(r.target);
    if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new Error('Invalid proxy destination.');
    if(r.enabled)routes.set(host,url);else routes.set(host,null);
  }
  return routes;
}
export async function createProxy({config, logger=console.log}={}) {
  let routes=validateProxy(config),settings={...config};
  const clients=new Set(),requests=new Set(),agents={http:new http.Agent({keepAlive:true,maxSockets:64,maxTotalSockets:128,maxFreeSockets:16}),https:new https.Agent({keepAlive:true,maxSockets:64,maxTotalSockets:128,maxFreeSockets:16})};
  function destination(req) {
    const host=String(req.headers.host||'').toLowerCase();
    if(!/^[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(host))return null;
    return routes.get(host.replace(/:\d+$/,''));
  }
  function options(req,target,upgrade=false) {
    if(!req.url?.startsWith('/') || req.url.startsWith('//'))throw new Error('Expected a relative request path.');
    const h=headers(req.headers,upgrade);
    h.host=target.host;h['x-forwarded-host']=req.headers.host;h['x-forwarded-for']=req.socket.remoteAddress;h['x-forwarded-proto']='http';
    return {protocol:target.protocol,hostname:target.hostname.replace(/^\[|\]$/g,''),port:target.port|| (target.protocol==='https:'?443:80),method:req.method,path:req.url,headers:h,agent:agents[target.protocol==='https:'?'https':'http']};
  }
  function loops(target) {
    const address=target.hostname.replace(/^\[|\]$/g,'');
    return Number(target.port||(target.protocol==='https:'?443:80))===server.address()?.port && (address===settings.bind || (['0.0.0.0','::'].includes(settings.bind) && ['localhost','127.0.0.1','::1'].includes(address)));
  }
  function guardLoop(outbound) {
    outbound.on('socket',socket=>{
      const check=()=>{if(socket.remotePort===server.address()?.port && socket.remoteAddress===socket.localAddress && (socket.remoteAddress===settings.bind||['0.0.0.0','::'].includes(settings.bind)))outbound.destroy(Object.assign(new Error('Proxy destination loops back to this listener.'),{code:'HOSTMAN_LOOP'}));};
      if(socket.connecting)socket.once('connect',check);else check();
    });
  }
  const server=http.createServer((req,res)=> {
    const fail=(code,text)=>{if(!res.headersSent){res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(text+'\n');}else res.destroy();};
    const target=destination(req);
    if(!target){fail(404,'No Hostman proxy route for this hostname.');return;}
    if(loops(target)){fail(508,'Proxy destination loops back to this listener.');return;}
    if(requests.size>=128){fail(503,'Proxy is busy. Try again shortly.');return;}
    let opts;try{opts=options(req,target);}catch{fail(400,'Invalid request path.');return;}
    const outbound=(target.protocol==='https:'?https:http).request(opts,upstream=> {
      res.writeHead(upstream.statusCode,headers(upstream.headers));
      upstream.on('error',()=>res.destroy());upstream.pipe(res);
    });
    requests.add(outbound);outbound.on('close',()=>requests.delete(outbound));
    guardLoop(outbound);
    const timer=setTimeout(()=>outbound.destroy(Object.assign(new Error('Upstream timeout'),{code:'HOSTMAN_TIMEOUT'})),settings.timeoutMs);timer.unref();
    outbound.on('response',()=>clearTimeout(timer));outbound.on('close',()=>clearTimeout(timer));
    outbound.setTimeout(settings.timeoutMs,()=>outbound.destroy(Object.assign(new Error('Upstream timeout'),{code:'HOSTMAN_TIMEOUT'})));
    outbound.on('error',error=>{fail(error.code==='HOSTMAN_TIMEOUT'?504:error.code==='HOSTMAN_LOOP'?508:502,error.code==='HOSTMAN_TIMEOUT'?'The destination took too long to respond.':error.code==='HOSTMAN_LOOP'?'Proxy destination loops back to this listener.':'The destination is unavailable.');logger(`Proxy ${req.headers.host}: ${error.message}`);});
    req.on('aborted',()=>outbound.destroy());req.on('error',()=>outbound.destroy());res.on('close',()=>{if(!res.writableEnded)outbound.destroy();});
    req.pipe(outbound);
  });
  server.on('connection',socket=>{clients.add(socket);socket.on('close',()=>clients.delete(socket));socket.on('error',()=>{});});
  let upgrades=0;
  server.on('upgrade',(req,socket,head)=> {
    const target=destination(req);
    if(!target||loops(target)||upgrades>=64||String(req.headers.upgrade).toLowerCase()!=='websocket'){socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');return;}
    let opts;try{opts=options(req,target,true);}catch{socket.destroy();return;}
    const outbound=(target.protocol==='https:'?https:http).request({...opts,agent:false});
    requests.add(outbound);outbound.on('close',()=>requests.delete(outbound));
    guardLoop(outbound);
    const timer=setTimeout(()=>outbound.destroy(),settings.timeoutMs);timer.unref();
    socket.on('close',()=>{clearTimeout(timer);outbound.destroy();});
    outbound.on('error',()=>{clearTimeout(timer);socket.destroy();});outbound.on('response',()=>{clearTimeout(timer);outbound.destroy();socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');});
    outbound.on('upgrade',(response,upstream,upstreamHead)=> {
      clearTimeout(timer);upgrades++;
      const h=headers(response.headers,true);
      socket.write('HTTP/1.1 101 Switching Protocols\r\n'+Object.entries(h).map(([k,v])=>`${k}: ${Array.isArray(v)?v.join(', '):v}\r\n`).join('')+'\r\n');
      if(upstreamHead.length)socket.write(upstreamHead);if(head.length)upstream.write(head);
      upstream.on('error',()=>socket.destroy());socket.on('error',()=>upstream.destroy());
      socket.on('close',()=>upstream.destroy());upstream.on('close',()=>{upgrades--;socket.destroy();});
      upstream.pipe(socket);socket.pipe(upstream);
    });outbound.end();
  });
  server.on('connect',(_req,socket)=>socket.end('HTTP/1.1 405 Method Not Allowed\r\nConnection: close\r\n\r\n'));
  server.requestTimeout=120000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxConnections=256;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.bind,()=>{server.removeListener('error',reject);resolve();});});
  return {server,update(next){if(next.bind!==settings.bind||next.port!==settings.port)throw new Error('Listener changed. Restart the proxy service.');const newRoutes=validateProxy(next);settings={...next};routes=newRoutes;},async close(){for(const r of requests)r.destroy();for(const s of clients)s.destroy();agents.http.destroy();agents.https.destroy();await new Promise(r=>server.close(r));}};
}
export async function serveProxy({dataDir=process.env.HOSTMAN_DATA_DIR||'/var/lib/hostman',port,bind}={}) {
  const load=async()=>{if(await access(join(dataDir,'transaction.json')).then(()=>true,()=>false))throw new Error('Hosts transaction in progress.');return JSON.parse(await readFile(join(dataDir,'state.json'),'utf8')).proxy;};
  const overrides=c=>({...c,...(port===undefined?{}:{port}),...(bind===undefined?{}:{bind})});
  const proxy=await createProxy({config:overrides(await load())});let busy=false,lastError='';
  console.log(`Hostman reverse proxy listening on ${proxy.server.address().address}:${proxy.server.address().port}`);
  const timer=setInterval(async()=>{if(busy)return;busy=true;try{proxy.update(overrides(await load()));lastError='';}catch(e){if(e.message!==lastError){lastError=e.message;console.error('Proxy reload: '+e.message);}}finally{busy=false;}},1000);
  const stop=async()=>{clearInterval(timer);await proxy.close();process.exit(0);};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
