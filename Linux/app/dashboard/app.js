'use strict';
const $=id=>document.getElementById(id);
let csrf='',state=null,settingsLoaded=false,loading=false;
async function api(path,fields){
  const response=await fetch('/api/'+path,{method:fields?'POST':'GET',headers:fields?{'Content-Type':'application/json','X-Hostman-CSRF':csrf}:{},body:fields?JSON.stringify(fields):undefined});
  const data=await response.json();if(!response.ok){if(response.status===401&&path!=='login')showLogin();throw new Error(data.error||'Request failed');}return data;
}
function showLogin(){$('login-view').hidden=false;$('dashboard-view').hidden=true;$('logout').hidden=true;$('user-name').textContent='';csrf='';state=null;settingsLoaded=false;resetRecord();resetProxy();$('tail-link').hidden=true;$('tail-link').removeAttribute('href');$('tail-peers').replaceChildren();}
function showDashboard(user){if(!$('tab-tail').hidden)readTail();$('login-view').hidden=true;$('dashboard-view').hidden=false;$('logout').hidden=false;$('user-name').textContent=user;}
function toast(message,error=false){const box=$('toast');box.textContent=message;box.className=error?'error-toast':'';box.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>box.hidden=true,6000);}
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
function actionButton(text,callback,cls=''){const button=node('button',text,'action '+cls);button.type='button';button.addEventListener('click',()=>run(callback));return button;}
async function run(callback){
  try{await callback();}catch(error){toast(error.message,true);return;}
  try{await loadState();}catch(error){toast('Action completed. Status refresh failed: '+error.message,true);}
}
async function mutate(op,fields){await api('action',{op,fields});toast('Changes saved. DNS and proxy routes reload within one second.');}
function renderRecords(){
  const body=$('records-body');body.replaceChildren();const query=$('record-search').value.toLowerCase();
  const entries=state.data.entries.filter(e=>[e.host,e.ip,e.group,e.comment||''].join(' ').toLowerCase().includes(query));
  $('records-empty').hidden=entries.length>0;
  for(const entry of entries){
    const tr=node('tr'),name=node('td');name.append(node('span',entry.host,'host'),node('small',entry.group));
    const enabled=entry.enabled&&state.data.groups[entry.group];const status=node('td');status.append(node('span',enabled?'Active':'Disabled','badge '+(enabled?'':'off')));
    const actions=node('td');actions.append(actionButton('Edit',()=>{
      const form=$('record-form');for(const key of ['host','ip','group','comment'])form.elements[key].value=entry[key]||'';form.elements.key.value=entry.id;$('record-title').textContent='Edit DNS record';form.scrollIntoView({behavior:'smooth',block:'center'});
    }),actionButton(entry.enabled?'Disable':'Enable',()=>mutate(entry.enabled?'disable':'enable',{key:entry.id})),actionButton('Delete',async()=>{if(confirm('Remove '+entry.host+'? An automatic backup will be saved.'))await mutate('remove',{key:entry.id});},'delete'));
    tr.append(name,node('td',entry.ip),status,actions);body.append(tr);
  }
}
function resetRecord(){$('record-form').reset();$('record-form').elements.key.value='';$('record-title').textContent='Add a DNS record';}
function renderGroups(){
  const previous=$('record-group').value;const select=$('record-group');select.replaceChildren();const list=$('groups-list');list.replaceChildren();
  for(const [name,enabled] of Object.entries(state.data.groups)){
    const option=node('option',name);option.value=name;select.append(option);
    const box=node('div',undefined,'group-item');box.append(node('strong',name),node('span',enabled?'On':'Off','badge '+(enabled?'':'off')),actionButton(enabled?'Disable':'Enable',()=>mutate('group',{action:enabled?'disable':'enable',name})));
    if(name!=='default')box.append(actionButton('Delete',async()=>{if(confirm('Delete group '+name+' and its managed entries?'))await mutate('group',{action:'delete',name});},'delete'));
    list.append(box);
  }
  if(state.data.groups[previous]!==undefined)select.value=previous;
}
function renderBlocking(){
  const list=$('blocks-list');list.replaceChildren();const blocks=state.data.dns.blocks||[];$('blocks-empty').hidden=blocks.length>0;
  for(const rule of blocks){const row=node('div',undefined,'block-row');row.append(node('span',rule),actionButton('Remove',()=>mutate('dns-unblock',{domain:rule}),'delete'));list.append(row);}
}
function renderQueries(){
  const body=$('queries-body');body.replaceChildren();const queries=(state.stats?.queries||[]).slice().reverse();$('queries-empty').hidden=queries.length>0;
  for(const q of queries){const row=node('tr'),source=node('td');source.append(node('span',q.source,'badge '+q.source));row.append(node('td',new Date(q.time).toLocaleTimeString()),node('td',q.name),node('td',q.type),source,node('td',q.ms+' ms'));body.append(row);}
}
async function loadState(forceSettings=false){
  if(loading||!csrf)return;loading=true;
  try{
    const previous=state;const next=await api('state');if(!csrf)return;state=next;const counts=state.stats?.counts||{},recent=state.stats&&Date.now()-Date.parse(state.stats.updated)<10000;
    $('resolver-status').textContent=recent?'Running':'Stopped';$('resolver-status').style.color=recent?'#299b83':'#79858c';
    $('resolver-detail').textContent=state.drift?'DNS changed · reapply Enable priority':state.appCheck?(state.appCheck.ok?'System DNS and app check passed':'App lookup failed · run hostman doctor'):state.priority?'Priority enabled · waiting for DNS':'System DNS priority disabled';
    $('record-count').textContent=state.data.entries.filter(e=>e.enabled&&state.data.groups[e.group]).length;
    $('query-count').textContent=counts.total||0;$('local-count').textContent='Local answers: '+(counts.local||0);$('blocked-count').textContent=counts.blocked||0;$('rule-count').textContent=(state.data.dns.blocks||[]).length+' blocking rules';
    $('dashboard-port').textContent=state.data.dashboard?.port||8090;
    if(!previous||JSON.stringify(previous.data)!==JSON.stringify(state.data)||forceSettings){
      renderGroups();renderRecords();renderBlocking();renderProxy();
    }
    if(!previous||JSON.stringify(previous.stats?.queries)!==JSON.stringify(state.stats?.queries))renderQueries();
    if(!settingsLoaded||forceSettings){const form=$('resolver-form');form.elements.upstreams.value=state.data.dns.upstreams.join('\n');form.elements.ttl.value=state.data.dns.ttl;form.elements.timeoutMs.value=state.data.dns.timeoutMs;form.elements.logging.checked=state.data.dns.logging!==false;const p=$('proxy-config-form').elements;p.bind.value=state.data.proxy.bind;p.port.value=state.data.proxy.port;p.timeoutMs.value=state.data.proxy.timeoutMs;settingsLoaded=true;}
  }finally{loading=false;}
}
$('login-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;$('login-error').textContent='';
  try{const data=await api('login',{username:form.elements.username.value.trim(),password:form.elements.password.value});csrf=data.csrf;form.elements.password.value='';showDashboard(data.user);await loadState();}
  catch(error){$('login-error').textContent=error.message;form.elements.password.value='';}finally{button.disabled=false;}
});
$('logout').addEventListener('click',()=>run(async()=>{await api('logout',{});showLogin();}));
$('refresh').addEventListener('click',()=>run(async()=>{await loadState(true);if(!$('tab-tail').hidden)await readTail();}));
$('record-search').addEventListener('input',()=>{if(state)renderRecords();});$('cancel-edit').addEventListener('click',resetRecord);
$('record-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{const form=event.currentTarget,fields={host:form.elements.host.value.trim(),ip:form.elements.ip.value.trim(),group:form.elements.group.value,comment:form.elements.comment.value};const key=form.elements.key.value;if(key)fields.key=key;await mutate(key?'set':'add',fields);resetRecord();});});
$('group-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;run(async()=>{await mutate('group',{action:'create',name:form.elements.name.value.trim()});form.reset();});});
$('block-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;run(async()=>{await mutate('dns-block',{domain:form.elements.domain.value.trim()});form.reset();});});
$('resolver-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{const f=event.currentTarget.elements;await mutate('dns-config',{upstreams:f.upstreams.value.split(/[\s,]+/).filter(Boolean),ttl:Number(f.ttl.value),timeoutMs:Number(f.timeoutMs.value),logging:f.logging.checked});});});
for(const button of document.querySelectorAll('[data-service]'))button.addEventListener('click',()=>run(async()=>{button.disabled=true;try{await api('service',{action:button.dataset.service});toast('DNS service action completed.');}finally{button.disabled=false;}}));
for(const button of document.querySelectorAll('[data-tab]'))button.addEventListener('click',()=>{
  const old=document.querySelector('.tabs .active');
  if(old===button)return;
  const from=old.getBoundingClientRect(),to=button.getBoundingClientRect();
  old.classList.remove('active');button.classList.add('active');
  for(const section of document.querySelectorAll('.tab-content'))section.hidden=section.id!=='tab-'+button.dataset.tab;
  if(motion()){
    const easing='cubic-bezier(.2,.78,.25,1)';
    if(from.top===to.top){
      button.animate([{clipPath:'inset(0 '+(from.left<to.left?'70% 0 0':'0 0 70%')+' round 23px)'},{clipPath:'inset(0 0 0 0 round 23px)'}],{duration:240,easing});
    }
    for(const [i,item] of document.querySelectorAll('#tab-'+button.dataset.tab+' .panel').entries()){
      item.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:290,delay:i*35,fill:'backwards',easing});
    }
  }
  button.scrollIntoView({inline:'nearest',block:'nearest',behavior:motion()?'smooth':'instant'});
  if(button.dataset.tab==='tail')readTail();
});
api('session').then(async identity=>{csrf=identity.csrf;showDashboard(identity.user);await loadState();}).catch(showLogin);
setInterval(()=>{if(csrf)loadState().catch(error=>toast(error.message,true));},5000);

function resetProxy(){const f=$('proxy-form');f.reset();f.elements.editing.value='';f.elements.host.readOnly=false;$('proxy-title').textContent='Add a proxy route';}
function renderProxy(){
  const config=state.data.proxy;const body=$('proxy-body');body.replaceChildren();$('proxy-empty').hidden=config.routes.length>0;
  $('proxy-status').textContent=(config.enabled?'Enabled':'Disabled')+' • '+config.bind+':'+config.port+' (use Restart to apply listener changes)';
  for(const route of config.routes){
    const row=node('tr'),actions=node('td');
    actions.append(actionButton('Edit',()=>{const f=$('proxy-form');f.elements.editing.value='yes';f.elements.host.value=route.host;f.elements.host.readOnly=true;f.elements.target.value=route.target;f.elements.ip.value=state.data.entries.find(e=>e.host===route.host)?.ip||'127.0.0.1';$('proxy-title').textContent='Edit proxy route';}),
      actionButton(route.enabled?'Disable':'Enable',()=>mutate(route.enabled?'proxy-disable':'proxy-enable',{host:route.host})),
      actionButton('Delete',async()=>{if(confirm('Remove route '+route.host+'? Its hosts record will be kept.'))await mutate('proxy-remove',{host:route.host});},'delete'));
    row.append(node('td',route.host),node('td',route.target),node('td',route.enabled?'Active':'Disabled'),actions);body.append(row);
  }
}
$('proxy-cancel').addEventListener('click',resetProxy);
$('proxy-form').addEventListener('submit',event=>{event.preventDefault();const f=event.currentTarget.elements;run(async()=>{await mutate(f.editing.value?'proxy-set':'proxy-add',{host:f.host.value.trim(),target:f.target.value.trim(),ip:f.ip.value.trim()});resetProxy();});});
$('proxy-config-form').addEventListener('submit',event=>{event.preventDefault();const f=event.currentTarget.elements;run(async()=>{await mutate('proxy-config',{bind:f.bind.value.trim(),port:Number(f.port.value),timeoutMs:Number(f.timeoutMs.value)});if(state.data.proxy.enabled)await api('service',{action:'proxy-restart'});toast('Proxy listener settings saved.');});});

function motion(){return !matchMedia('(prefers-reduced-motion: reduce)').matches;}
let tailBusy=false;
function tailLink(url,label='Sign in to Tailscale ↗'){
  const a=$('tail-link');a.hidden=!url;
  if(url){a.href=url;a.textContent=label;}else a.removeAttribute('href');
}
async function readTail(login=''){
  if(tailBusy||!csrf)return;
  tailBusy=true;
  $('tail-refresh').disabled=true;
  try{
    const data=await api('tailscale');
    if(!csrf)return;
    const linked=data.mode==='Running',power=$('tail-power'),peers=data.peers||[];
    $('tail-state').textContent=data.mode||'Not installed';
    $('tail-state').className='badge'+(linked?'':' off');
    $('tail-name').textContent=data.self?.name||'This device';
    $('tail-ip').textContent=data.self?.ips.join('  ·  ')||'';
    $('tail-settings').hidden=!linked;
    power.hidden=!data.installed;
    power.textContent=linked?'Disconnect':'Connect';
    power.onclick=()=>tailAction(linked?'disconnect':'connect');
    $('tail-note').textContent=!data.installed?'Install Tailscale for Linux, then refresh. Hostman works independently.':
      linked?'Hostman keeps ordinary DNS requests on your existing upstreams. Enable MagicDNS routing for private tailnet names.':'Connect this computer, complete sign-in if requested, then refresh.';
    if(data.installed)tailLink(login||data.login);else tailLink('https://tailscale.com/download/linux','Install Tailscale ↗');
    $('tail-suffix').textContent=data.suffix||'No MagicDNS suffix available';
    for(const el of document.querySelectorAll('[data-setting]')){
      const key=el.dataset.setting;
      el.checked=key==='magic'?!!state?.data.dns.magicSuffix:!!data.prefs?.[key];
      el.disabled=key==='magic'?(!data.suffix&&!el.checked):!data.prefs;
    }
    const list=$('tail-peers'),select=$('tail-exit');
    list.replaceChildren();select.replaceChildren(new Option('None',''));
    $('tail-count').textContent=peers.filter(p=>p.online).length+' online';
    $('tail-empty').hidden=peers.length>0;
    $('tail-empty').textContent=linked?'No peers visible to this device.':'Connect this computer to see its peers.';
    for(const peer of peers){
      const tr=node('tr'),name=node('td'),status=node('td'),actions=node('td'),ip=peer.ips[0];
      name.append(node('span',peer.name,'host'),node('small',peer.os+(peer.exit?' · Exit node':'')));
      status.append(node('span',peer.online?'Online':'Offline','badge'+(peer.online?'':' off')));
      if(peer.exit&&ip)select.add(new Option(peer.name,ip,false,peer.selected));
      if(ip)actions.append(actionButton('Map name',()=>{
        document.querySelector('[data-tab="records"]').click();resetRecord();
        const f=$('record-form');f.elements.ip.value=ip;f.elements.comment.value='Tailscale · '+peer.name;
        f.elements.host.focus();
      }));
      tr.append(name,node('td',ip||'—'),status,actions);list.append(tr);
    }
  }catch(err){
    $('tail-state').textContent='Unavailable';$('tail-note').textContent=err.message;
    $('tail-power').hidden=$('tail-settings').hidden=true;
  }finally{tailBusy=false;$('tail-refresh').disabled=false;}
}
async function tailAction(action,value){
  if(tailBusy)return;
  if((action==='disconnect'||action==='exit'||action==='shields'||action==='routes'||action==='dns')&&
    !confirm('Apply this network change? Active remote sessions or DNS may be interrupted.'))return readTail();
  tailBusy=true;$('tab-tail').inert=true;$('tail-state').textContent='Applying…';
  let login='';
  try{
    const result=await api('tailscale',{action,value});login=result.login||'';
    await loadState();toast(login?'Finish sign-in with the Tailscale link.':'Tailscale settings updated.');
  }catch(e){toast(e.message,true);}
  finally{tailBusy=false;$('tab-tail').inert=false;await readTail(login);}
}
$('tail-refresh').onclick=()=>readTail();
$('tail-exit').onchange=e=>tailAction('exit',e.target.value);
for(const input of document.querySelectorAll('[data-setting]'))input.onchange=()=>tailAction(input.dataset.setting,input.checked);
