'use strict';
const pages = {
  hosting:['Hosting','Manage installed services and monitor resource use.'],
  collection:['My stuff','Services saved to this machine.'],
  library:['Library','Explore open-source services to run locally.'],
  dns:['DNS','Manage local names, resolver settings and activity.'],
  settings:['Settings','Choose the tools available on this machine.']
};
const icons = {
  hosting:'M3 4h18v6H3zM3 14h18v6H3zM7 7h1m-1 10h1',
  collection:'M3 6h7l2 2h9v12H3zM3 10h18',
  library:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
  dns:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  external:'M10 4H4v16h16v-6M14 3h7v7m0-7L10 14',
  refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
  'uptime-kuma':'M2 12h5l3-8 4 16 3-8h5',
  memos:'M4 3h16v13l-5 5H4zM15 21v-5h5M8 8h8M8 12h5',
  gitea:'M6 3v14m0-4q12 0 12-7M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 4a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  'home-assistant':'M3 11l9-8 9 8v10H3zM10 21v-7h4v7',
  synapse:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
  nextcloud:'M7 18a5 5 0 1 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8z',
  grafana:'M4 19V9m5 10V4m6 15v-7m5 7V7',
  prometheus:'M3 18l6-7 4 3 8-10M15 4h6v6',
  gotify:'M3 18h18l-2-4v-4a7 7 0 0 0-14 0v4zM10 21h4',
  actual:'M3 5h17v15H3zM21 10h-7v5h7zM7 5l9-3 1 3',
  jellyfin:'M7 4l13 8-13 8z',
  linkding:'M6 3h12v18l-6-4-6 4z',
  freshrss:'M4 4a16 16 0 0 1 16 16M4 11a9 9 0 0 1 9 9M4 18h2v2H4z',
  'it-tools':'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  caddy:'M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4'
};
function icon(id){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',icons[id]||icons.hosting);svg.append(path);return svg;
}
const navigation=[...document.querySelectorAll('[data-page]')];
for(const button of navigation){
  button.prepend(icon(button.dataset.page));
  button.onclick=()=>go(button.dataset.page);
}
$('account').append($('user-name'),$('logout'));
$('app-refresh').prepend(icon('refresh'));
let page='hosting', catalog=[], inventory=null, revision=0, selected=null;
const working=new Set();
const loadedMarks=new Set();
const hostRequest=(action,params={})=>api('hosting',{action,...params});
const installed=id=>inventory?.services[id];
const owned=id=>inventory?.collection.includes(id);
function button(label,fn,style='primary'){
  const el=node('button',label,'pill '+style);
  el.type='button';
  el.onclick=()=>Promise.resolve().then(fn).catch(e=>toast(e.message,true));
  return el;
}
function tile(app){
  const box=node('span',undefined,'tile '+app.id);
  box.append(icon(app.id));
  if(app.id){
    const img=node('img');img.alt='';img.referrerPolicy='no-referrer';
    if(loadedMarks.has(app.id))box.classList.add('loaded');
    img.onload=()=>{loadedMarks.add(app.id);box.classList.add('loaded');};
    img.onerror=()=>{loadedMarks.delete(app.id);box.classList.remove('loaded');img.remove();};
    img.src='/api/logo/'+app.id;
    box.append(img);
  }
  return box;
}
function link(text,url){
  const a=node('a',text);a.append(icon('external'));a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function go(name){
  if(!Object.hasOwn(pages,name)||name==='dns'&&$('dns-toggle').checked===false)name='hosting';
  page=name;
  if(location.hash!=='#'+name)history.replaceState(null,'','#'+name);
  closeDetails();
  for(const item of navigation){
    if(item.dataset.page===name)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  [$('page-title').textContent,$('page-info').textContent]=pages[name];
  $('dns-tools').hidden=name!=='dns';$('preferences').hidden=name!=='settings';
  $('filters').hidden=!['library','collection'].includes(name);
  $('app-list').hidden=['settings','dns'].includes(name);
  $('app-search').value='';$('app-category').value='';
  window.scrollTo({top:0,behavior:reducedMotion.matches?'instant':'smooth'});
  renderApps(true);
  animateIn($('app-heading'));
  if(!$('filters').hidden)animateIn($('filters'));
  if(name==='settings'||name==='dns')animateIn($(name==='dns'?'dns-tools':'preferences'));
  if(name==='dns'){renderNetwork();refreshApps(false);}
  if(name==='dns')loadState().catch(e=>toast(e.message,true));
  if(name==='hosting')refreshApps(true);
}
async function startWorkspace(){
  editingNetwork=false;inventory=null;catalog=[];$('app-list').replaceChildren(node('p','Loading services…'));
  try{
    catalog=await api('library');
    $('app-category').length=1;
    for(const value of [...new Set(catalog.map(a=>a.category))].sort())$('app-category').add(new Option(value,value));
    await refreshApps(false);
    go(location.hash.slice(1)||'hosting');
  }catch(e){toast(e.message,true);}
}
async function refreshApps(stats=page==='hosting'){
  const current=++revision;
  try{
    const data=await hostRequest('state',{stats});
    if(!csrf||current!==revision)return;
    const old=inventory;inventory=data;
    if(!data.error)recordSamples(data.services);
    $('dns-toggle').checked=data.dns??Boolean(state?.data.setupComplete||state?.data.entries.length||state?.priority);
    document.querySelector('[data-page=dns]').hidden=!$('dns-toggle').checked;
    $('engine-error').hidden=!data.error;$('engine-error').textContent=data.error?'Docker unavailable · '+data.error:'';
    if(page==='dns')renderNetwork();
    if(old&&page==='hosting'&&JSON.stringify(old.policies)===JSON.stringify(data.policies)&&JSON.stringify(Object.keys(old.services))===JSON.stringify(Object.keys(data.services))&&
      Object.keys(data.services).every(id=>old.services[id].state===data.services[id].state&&old.services[id].container===data.services[id].container)&&!data.error&&!old.error){
      for(const panel of document.querySelectorAll('[data-metrics]'))metrics(panel,installed(panel.dataset.metrics));
    }else renderApps();
  }catch(e){toast(e.message,true);}
}
function renderApps(enter=false){
  if(!inventory||!csrf)return;
  if(page==='settings'){renderSettings();return;}
  if(page==='dns')return;
  const list=$('app-list');
  const existing=new Map();
  if(!enter&&!reducedMotion.matches){
    for(const item of list.children)existing.set(item.dataset.app,item.getBoundingClientRect());
  }
  list.replaceChildren();list.className=page;
  const query=$('app-search').value.trim().toLowerCase();
  for(const app of catalog){
    const service=installed(app.id);
    if(page==='hosting'&&!service||page==='collection'&&!owned(app.id))continue;
    if(![app.name,app.description,app.repo].join(' ').toLowerCase().includes(query) ||
      $('app-category').value&&$('app-category').value!==app.category)continue;
    const card=node('article',undefined,'panel app-card');
    card.dataset.app=app.id;
    const head=node('button',undefined,'app-head'),title=node('span');
    title.append(node('strong',app.name),node('small',page==='hosting'?app.image:app.category));
    head.append(tile(app),title);head.onclick=()=>showDetails(app);card.append(head);
    const actions=node('div',undefined,'app-actions');
    if(page==='hosting'){
      const running=service.state==='running';
      head.append(node('span',service.state,'status '+(running?'online':'')));
      const settings=inventory.policies?.[app.id];
      const options=button('App settings',()=>showDetails(app),'subtle');
      const row=node('div',undefined,'app-options');
      if(settings?.dnsRecord&&running)row.append(link(app.id+'.hostman','http://'+app.id+'.hostman/'));
      if(settings?.autoUpdate)row.append(node('small','Auto updates on'));
      row.append(options);card.append(row);
      const panel=node('div',undefined,'metrics');panel.dataset.metrics=app.id;
      metrics(panel,service);card.append(panel);
      if(running)actions.append(link('Open','http://'+(location.hostname==='localhost'?'127.0.0.1':'localhost')+':'+app.port));
      actions.append(button(running?'Stop':'Start',()=>change(app,running?'stop':'start'),'subtle'));
      if(running)actions.append(button('Restart',()=>change(app,'restart'),'subtle'));
      const remove=button('Delete',()=>confirmDeletion(app,service),'danger-light');
      remove.prepend(icon('trash'));
      remove.setAttribute('aria-label','Delete '+app.name);
      actions.append(remove);
    }else{
      card.append(node('p',app.description));
      actions.append(node('small',app.license));
      if(service)actions.append(button('Manage',()=>go('hosting'),'subtle'));
      else if(owned(app.id))actions.append(button('Install',()=>showDetails(app)));
      else actions.append(button('Get',()=>change(app,'get')));
      card.onclick=event=>{if(!event.target.closest('button,a'))showDetails(app);};
    }
    if(working.has(app.id))actions.replaceChildren(node('span','Working…','busy'));
    card.append(actions);list.append(card);
    if(!reducedMotion.matches&&(enter||!existing.has(app.id))){
      card.animate([{opacity:0,transform:'translateY(13px) scale(.985)'},{opacity:1,transform:'none'}],
        {duration:390,delay:Math.min(list.children.length-1,8)*32,easing:'cubic-bezier(.18,.82,.26,1)',fill:'backwards'});
    }
  }
  // Animate surviving cards from their old grid positions after filtering or deletion.
  if(existing.size){
    for(const card of list.children){
      const before=existing.get(card.dataset.app);
      if(!before)continue;
      const after=card.getBoundingClientRect();
      const dx=before.left-after.left,dy=before.top-after.top;
      if(Math.abs(dx)+Math.abs(dy)>4){
        card.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],
          {duration:320,easing:'cubic-bezier(.2,.8,.25,1)'});
      }
    }
  }
  if(!list.children.length){
    const empty=node('div',undefined,'panel app-empty');
    const filtering=query||$('app-category').value;
    empty.append(icon(page),node('h2',filtering?'No matching services':page==='hosting'?
      inventory.error?'Cannot read installed services':'No installed services':'Your collection is empty'));
    if(!filtering)empty.append(node('p',inventory.error&&page==='hosting'?'Start Docker Engine and refresh. Library and My stuff are still available.':'Choose an app in Library, select Get, then install it on this machine.'),button('Browse library',()=>go('library')));
    list.append(empty);
  }
}
let closing;
async function closeDetails(){
  const dialog=$('detail');
  if(!dialog.open)return;
  if(!closing){
    dialog.classList.add('closing');
    closing=animateOut(dialog).then(()=>{
      dialog.close();
      dialog.classList.remove('closing');
      closing=null;
    });
  }
  return closing;
}
$('detail').querySelector('.close').onclick=closeDetails;
$('detail').oncancel=e=>{e.preventDefault();closeDetails();};
$('detail').onclick=e=>{
  if(e.target!==$('detail'))return;
  const bounds=e.target.getBoundingClientRect();
  if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)closeDetails();
};

function confirmDeletion(app,service){
  selected=null;
  const title=node('h2','Delete '+app.name+'?');title.id='detail-title';
  const cancel=button('Cancel',closeDetails,'subtle');
  const remove=button('Delete app',()=>change(app,'delete',undefined,service.container),'danger');
  const row=node('div',undefined,'confirm-actions');row.append(cancel,remove);
  const body=$('detail-body');
  body.replaceChildren(tile(app),title,
    node('p','This stops and removes the Docker container. Changes outside persistent volumes will be lost.'),
    node('p','Your named volumes, Docker image and My stuff entry will stay on this machine. You can reinstall from My stuff.','muted'),row);
  $('detail').showModal();cancel.focus();
}
async function change(app,action,option,container,preferences={}){
  if(working.has(app.id))return;
  working.add(app.id);
  try{
    await closeDetails();
    if(!csrf)return;
    renderApps();
    const result=['get','preferences'].includes(action)?await hostRequest(action,{id:app.id,...preferences}):
      await runOperation(app,action,{id:app.id,option,...preferences,...(action==='delete'?{confirm:true,container}:{})});
    if(!csrf)return;
    if(action==='delete'){
      const card=document.querySelector('[data-app="'+app.id+'"]');
      if(card)await animateOut(card);
    }
    if(['start','stop','restart','delete'].includes(action))histories.delete(app.id);
    await refreshApps(page==='hosting');
    working.delete(app.id);
    if(!csrf)return;
    if(action==='install')go('hosting');
    else if(action!=='delete'||page!=='hosting'||installed(app.id)){
      renderApps();
      if(action==='get')showDetails(app);
    }
    toast(result.message);
  }catch(e){
    if(csrf)await refreshApps(false);
    throw e;
  }finally{if(working.delete(app.id))renderApps();}
}
async function showDetails(app){
  selected=app;
  const body=$('detail-body'),title=node('h2',app.name),description=node('p',app.description);
  title.id='detail-title';
  const release=node('p','Checking GitHub…','muted');
  body.replaceChildren(tile(app),title,description,release,
    link(app.repo,'https://github.com/'+app.repo),node('p',app.license+' · '+app.image),
    node('p','Local port '+app.port+' · '+app.volumes.length+' persistent volume'+(app.volumes.length!==1?'s':''),'muted'));
  const settings=inventory.policies?.[app.id]||{};
  function toggle(label,description,checked){
    const row=node('label',undefined,'preference app-switch'),input=node('input'),text=node('span');
    input.type='checkbox';input.role='switch';input.checked=Boolean(checked);
    input.setAttribute('aria-label',label);
    text.append(node('strong',label),node('small',description));row.append(text,input);
    body.append(row);
    return input;
  }
  function preferences(){
    const auto=toggle('Auto updates','Check daily. Updates restart the app and can migrate its data.',settings.autoUpdate);
    const dns=toggle('Add Hostman DNS record','http://'+app.id+'.hostman/ · '+(inventory.lan?'Shared with allowed LAN clients':'Local only until you enable LAN access'),settings.dnsRecord);
    if(settings.updateStatus)body.append(node('small',settings.updateStatus));
    return ()=>({dnsRecord:dns.checked,autoUpdate:auto.checked});
  }
  if(installed(app.id)){
    const options=preferences();
    body.append(button('Save settings',()=>change(app,'preferences',undefined,undefined,options())));
    if(page!=='hosting')body.append(button('Manage service',()=>go('hosting'),'subtle'));
  }
  else if(!owned(app.id))body.append(button('Get',()=>change(app,'get')));
  else{
    let option;
    if(app.id==='synapse'){
      option=node('input');option.placeholder='matrix.example.org';option.required=true;
      const label=node('label','Permanent Matrix server name');label.append(option);body.append(label);
    }
    if(app.id==='caddy'){
      option=node('select');
      for(const target of catalog.filter(a=>a.id!=='caddy'&&installed(a.id)?.state==='running'))option.add(new Option(target.name,target.id));
      const label=node('label',option.length?'Forward HTTP to':'Start a service before installing Caddy.');label.append(option);body.append(label);
    }
    if(['gotify','grafana'].includes(app.id))body.append(node('p','Change the default administrator password immediately after installation.'));
    const options=preferences();
    const install=button('Install',()=>change(app,'install',option?.value,undefined,options()));
    install.disabled=!!working.has(app.id)||option?.length===0;
    if(app.id==='synapse'){
      install.disabled=true;
      option.oninput=()=>{install.disabled=!option.value.trim()||working.has(app.id);};
    }
    body.append(install);
  }
  if(app.id==='gotify'||app.id==='jellyfin'){
    const credit=app.id==='gotify'?'Gotify logo · CC BY 4.0 · Go gopher by Renee French':'Jellyfin Project icon · CC BY-SA 4.0';
    body.append(link(credit,'https://github.com/'+(app.id==='gotify'?'gotify/logo':'jellyfin/jellyfin-ux')));
  }
  if(!$('detail').open)$('detail').showModal();
  try{
    const info=await hostRequest('details',{id:app.id});
    if(app!==selected)return;
    description.textContent=info.description||app.description;
    animateIn(description,3);animateIn(release,3);
    release.textContent=info.version?'Latest release '+info.version+' · '+info.published+' · '+(info.stars??0).toLocaleString()+' stars':'GitHub release unavailable. Showing local details.';
  }catch{release.textContent='GitHub unavailable.';}
}
function renderSettings(){
  const caddy=catalog.find(a=>a.id==='caddy'),service=installed('caddy');
  const control=$('proxy-control');control.replaceChildren();
  $('proxy-note').textContent=service?'Caddy forwards HTTP on port 18181. Switching it off stops the proxy container.':'Choose a running service to receive local HTTP traffic on port 18181.';
  if(!service){control.append(button('Set up Caddy',()=>showDetails(caddy),'subtle'));return;}
  const toggle=node('input');toggle.type='checkbox';toggle.role='switch';toggle.setAttribute('aria-label','Reverse proxy');
  toggle.checked=service.state==='running';toggle.disabled=working.has('caddy');
  toggle.onchange=()=>change(caddy,toggle.checked?'start':'stop').catch(e=>toast(e.message,true));
  control.append(toggle);
}
$('dns-toggle').onchange=async event=>{
  try{await hostRequest('dns',{enabled:event.target.checked});await refreshApps(false);}
  catch(e){event.target.checked=!event.target.checked;toast(e.message,true);}
};
document.querySelector('.wordmark').onclick=e=>{e.preventDefault();go('hosting');};
$('app-search').oninput=()=>renderApps();$('app-category').onchange=()=>renderApps();
$('app-refresh').onclick=async()=>{
  const refresh=$('app-refresh');refresh.disabled=true;
  try{await (page==='dns'?loadState(true):refreshApps());}
  catch(e){toast(e.message,true);}
  finally{refresh.disabled=false;}
};
let polling=false;
async function poll(){
  if(!csrf||!inventory||page!=='hosting'||document.hidden||polling)return;
  polling=true;
  try{await refreshApps(true);}finally{polling=false;}
}
setInterval(poll,3000);
document.addEventListener('visibilitychange',poll);

let editingNetwork=false;
function renderNetwork(){
  if(!inventory)return;
  const lan=inventory.lan;
  if(!editingNetwork){
    $('lan-enabled').checked=Boolean(lan);
    $('lan-fields').hidden=!lan;
    const options=$('lan-address');
    options.replaceChildren(new Option('Choose a private IPv4 address',''));
    for(const [ip,device] of Object.entries(inventory.interfaces||{}))options.add(new Option(ip+' · '+device,ip));
    options.value=lan?.address||'';
    $('lan-clients').value=Object.entries(lan?.rules||{}).map(([ip,mac])=>[ip,mac].filter(Boolean).join(' ')).join('\n');
  }
  $('lan-instructions').textContent=editingNetwork?
    'Unsaved changes. '+(lan?'Current server address is '+lan.address+'.':'Access stays local until you save an address and client list.'):lan?
    'Set the DNS server on allowed devices to '+lan.address+'. Allow UDP and TCP 53 and TCP 80 from those devices in your firewall.':
    'LAN access is off. For local names, use Hostman as the system resolver under Resolver settings.';
  const list=$('lan-apps');
  list.replaceChildren();
  for(const app of catalog.filter(a=>inventory.policies?.[a.id]?.dnsRecord)){
    const row=node('div',undefined,'app-options');
    const name=app.id+'.hostman';
    row.append(installed(app.id)?.state==='running'?link(name,'http://'+name+'/'):node('small',name+' · paused'));
    row.append(button('Edit',()=>showDetails(app),'subtle'));
    list.append(row);
  }
  if(!list.children.length)list.append(node('p','Open App settings in Hosting to add an address.','muted'));
}
$('lan-form').oninput=()=>{
  if(!editingNetwork){editingNetwork=true;renderNetwork();animateIn($('lan-instructions'),4);}
};
$('lan-enabled').onchange=event=>{
  $('lan-fields').hidden=!event.target.checked;
  if(event.target.checked)animateIn($('lan-fields'));
};
$('lan-form').onsubmit=async event=>{
  event.preventDefault();
  const submit=event.currentTarget.querySelector('button');
  submit.disabled=true;
  try{
    const lan=$('lan-enabled').checked?{address:$('lan-address').value,
      clients:$('lan-clients').value.split('\n').map(s=>s.trim()).filter(Boolean)}:null;
    const result=await hostRequest('lan',{lan});
    editingNetwork=false;
    await refreshApps(false);
    toast(result.message);
  }catch(e){toast(e.message,true);}
  finally{submit.disabled=false;}
};
