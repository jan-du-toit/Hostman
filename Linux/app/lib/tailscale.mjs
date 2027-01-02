import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {isIP} from 'node:net';

const exec=promisify(execFile);
function loginLink(text){
  const link=String(text||'').match(/https:\/\/login\.tailscale\.com\/[a-zA-Z0-9/_-]+/)?.[0];
  return link || '';
}
async function command(args){
  const file=['/usr/bin/tailscale','/usr/local/bin/tailscale'].find(existsSync);
  if(!file)throw Object.assign(new Error('Install Tailscale for Linux to use this extension.'),{code:'ENOENT'});
  try{
    return (await exec(file,args,{timeout:13000,maxBuffer:4*1024*1024,encoding:'utf8'})).stdout;
  }catch(error){
    const link=loginLink(error.stderr)||loginLink(error.stdout);
    if(args[0]==='up' && link)return link;
    throw new Error('Tailscale could not complete the request. Check tailscaled and run tailscale status on this device.');
  }
}
function device(p={}){
  return {name:String(p.HostName||p.DNSName||'Device').slice(0,128),os:String(p.OS||'').slice(0,32),
    ips:(p.TailscaleIPs||[]).filter(v=>isIP(v)),online:!!p.Online,exit:!!p.ExitNodeOption,selected:!!p.ExitNode};
}
export async function tailscale(action='status',value,invoke=command){
  if(action==='status'){
    let info;
    try{info=JSON.parse(await invoke(['status','--json']));}
    catch(err){if(err.code==='ENOENT')return {installed:false};throw err;}
    const suffix=String(info.CurrentTailnet?.MagicDNSSuffix||info.MagicDNSSuffix||'').replace(/\.$/,'').toLowerCase();
    let prefs=null;
    try{
      const p=JSON.parse(await invoke(['debug','prefs']));
      prefs={dns:!!p.CorpDNS,routes:!!p.RouteAll,shields:!!p.ShieldsUp};
    }catch{}
    return {installed:true,mode:info.BackendState||'Unknown',self:device(info.Self||{}),
      peers:Object.values(info.Peer||{}).map(device).sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name)),
      suffix:/^[a-z0-9-]+\.ts\.net$/.test(suffix)?suffix:'',login:loginLink(info.AuthURL),prefs};
  }
  let args;
  if(action==='connect')args=['up','--timeout=10s'];
  else if(action==='disconnect')args=['down'];
  else if(['dns','routes','shields'].includes(action) && typeof value==='boolean'){
    args=['set','--'+({dns:'accept-dns',routes:'accept-routes',shields:'shields-up'})[action]+'='+value];
  }else if(action==='exit' && typeof value==='string'){
    if(value!=='' && (!isIP(value)||!(await tailscale('status',null,invoke)).peers.some(p=>p.exit&&p.ips.includes(value))))throw new Error('Select an advertised exit node.');
    args=['set','--exit-node='+value];
  }else throw new Error('Unsupported Tailscale action.');
  const output=await invoke(args);
  return {ok:true,login:loginLink(output)};
}
