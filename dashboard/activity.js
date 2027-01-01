'use strict';

// Only render the samples actually observed in this signed-in browser.
const histories = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const plotTypes = [
  {key:'cpu',label:'CPU',colors:['#009688']},
  {key:'memory',label:'Memory',colors:['#8056da']},
  {key:'network',label:'Network',directions:['In','Out'],colors:['#2476df','#00a897']},
  {key:'disk',label:'Disk I/O',directions:['Read','Write'],colors:['#e27621','#bc4c91']}
];

function animateIn(element, distance=8) {
  if(!reducedMotion.matches)element.animate([
    {opacity:0,transform:'translateY('+distance+'px)'},
    {opacity:1,transform:'translateY(0)'}
  ],{duration:300,easing:'cubic-bezier(.2,.8,.25,1)'});
}

async function animateOut(element) {
  if(reducedMotion.matches||!element.isConnected)return;
  await element.animate([{opacity:1},{opacity:0,transform:'translateY(-5px) scale(.985)'}],
    {duration:155,easing:'ease-in'}).finished.catch(()=>{});
}

function bytes(text){
  const match=/^([\d.]+)\s*([kmgtpe]?)(i?)b$/i.exec(text.trim());
  if(!match)return NaN;
  return Number(match[1])*(match[3]?1024:1000)**' kmgtpe'.indexOf(match[2].toLowerCase());
}
function displayRate(value){
  if(!Number.isFinite(value))return '—';
  const exponent=Math.min(4,Math.max(0,Math.floor(Math.log10(value||1)/3)));
  return +(value/1000**exponent).toFixed(exponent?1:0)+' '+['B','kB','MB','GB','TB'][exponent]+'/s';
}
function recordSamples(services,now=Date.now()){
  for(const [id,history] of histories){
    if(services[id]?.container!==history.cid||services[id].state!=='running')histories.delete(id);
  }
  for(const [id,service] of Object.entries(services)){
    const m=service.metrics;
    if(!m||service.state!=='running')continue;
    const history=histories.get(id)||{cid:service.container,points:[]};
    const points=history.points;
    let prev=points.at(-1);
    if(prev&&now-prev.time>15000){points.length=0;prev=null;}
    if(prev&&now-prev.time<400)continue;
    const sample={time:now,totals:{},raw:m,cpu:[parseFloat(m.cpu)],memory:[bytes(m.memory.split('/')[0])]};
    for(const key of ['network','disk']){
      const pair=m[key].split('/').map(bytes);
      sample.totals[key]=pair;
      sample[key]=pair.map((value,i)=>{
        const before=prev?.totals[key][i];
        return value>=before?(value-before)*1000/(now-prev.time):NaN;
      });
    }
    points.push(sample);
    while(points[0].time<now-60000||points.length>75)points.shift();
    histories.set(id,history);
  }
}

function chartText(point,type){
  if(!point)return '—';
  if(type.key==='memory')return point.raw.memory.split('/')[0].trim();
  if(type.key==='cpu')return point.raw.cpu;
  return point[type.key].map(displayRate).join(' / ');
}

// Slide the time window and interpolate the new segment, with no synthetic noise.
function drawPlot(canvas,points,type,progress=1,cursor=null){
  const ctx=canvas.getContext('2d'), ratio=window.devicePixelRatio||1;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.lineWidth=1;ctx.strokeStyle='#dce6ed';ctx.setLineDash([3,4]);
  for(const y of [7,h/2,h-6]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  ctx.setLineDash([]);
  if(!points.length)return;
  const last=points.at(-1),prev=points.at(-2);
  const end=prev?prev.time+(last.time-prev.time)*progress:last.time;
  const span=Math.max(8000,end-points[0].time);
  const x=t=>5+(w-10)*(1-(end-t)/span);
  const maxValue=rows=>Math.max(1,...rows.flatMap(p=>p[type.key]).filter(Number.isFinite));
  const peak=prev&&progress<1?maxValue(points.slice(0,-1)):1;
  const scale=peak+(maxValue(points)-peak)*progress;
  const y=v=>h-6-(h-14)*v/scale;
  type.colors.forEach((color,i)=>{
    const coords=[];
    for(const point of points){
      let value=point[type.key][i];
      if(!Number.isFinite(value))continue;
      if(point===last&&prev&&Number.isFinite(prev[type.key][i])){
        value=prev[type.key][i]+(value-prev[type.key][i])*progress;
      }
      coords.push([x(point===last?end:point.time),y(value)]);
    }
    if(!coords.length)return;
    const path=new Path2D();
    path.moveTo(...coords[0]);
    for(let j=1;j<coords.length;j++){
      const [a,b]=coords[j-1],[c,d]=coords[j],middle=(a+c)/2;
      path.bezierCurveTo(middle,b,middle,d,c,d);
    }
    ctx.strokeStyle=color;ctx.lineWidth=1.9;ctx.lineJoin='round';ctx.stroke(path);
    if(coords.length>1){
      const fill=ctx.createLinearGradient(0,0,0,h);
      fill.addColorStop(0,color+'40');fill.addColorStop(1,color+'03');
      path.lineTo(coords.at(-1)[0],h);path.lineTo(coords[0][0],h);path.closePath();
      ctx.fillStyle=fill;ctx.fill(path);
    }
    const mark=cursor&&Number.isFinite(cursor[type.key][i])?[x(cursor.time),y(cursor[type.key][i])]:coords.at(-1);
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(...mark,3,0,Math.PI*2);ctx.fill();
  });
  if(cursor){
    ctx.beginPath();ctx.moveTo(x(cursor.time),2);ctx.lineTo(x(cursor.time),h);
    ctx.lineWidth=1;ctx.strokeStyle='#62778388';ctx.stroke();
  }
}

function buildPlot(type,id){
  const box=node('div',undefined,'plot '+type.key);
  const caption=node('small',type.label),value=node('strong','—'),canvas=node('canvas');
  if(type.directions){
    for(const label of type.directions)caption.append(node('span',label));
  }
  const info=node('small','','plot-tip');info.hidden=true;
  canvas.setAttribute('role','img');
  box.append(caption,value,canvas,info);
  let frame,hover=null;
  const samples=()=>histories.get(id)?.points||[];
  function paint(progress=1){
    const points=samples(),point=hover||points.at(-1);
    const text=chartText(point,type);
    if(value.textContent!==text){
      value.textContent=text;
      if(!hover)animateIn(value,3);
    }
    canvas.setAttribute('aria-label',type.label+' · '+text);
    box.title=point?type.label+' · '+point.raw[type.key]:'';
    drawPlot(canvas,points,type,progress,hover);
  }
  canvas.onpointermove=event=>{
    const points=samples();if(!points.length)return;
    cancelAnimationFrame(frame);
    const end=points.at(-1).time;
    const at=end-(1-event.offsetX/canvas.clientWidth)*Math.max(8000,end-points[0].time);
    hover=points.reduce((a,b)=>Math.abs(b.time-at)<Math.abs(a.time-at)?b:a);
    info.textContent=new Date(hover.time).toLocaleTimeString();
    info.hidden=false;paint();
  };
  canvas.onpointerleave=()=>{hover=null;info.hidden=true;paint();};
  box.refresh=animate=>{
    cancelAnimationFrame(frame);
    if(!animate||hover||reducedMotion.matches){paint();return;}
    const start=performance.now();
    const tick=time=>{
      if(!box.isConnected)return;
      const t=Math.min(1,(time-start)/650);
      paint(1-(1-t)**3);
      if(t<1)frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
  };
  return box;
}

function metrics(panel,service){
  const id=panel.dataset.metrics;
  const fresh=!panel.childElementCount;
  if(fresh){
    for(const type of plotTypes)panel.append(buildPlot(type,id));
    panel.append(node('small','','chart-caption'));
  }
  const points=histories.get(id)?.points||[];
  const span=points.length>1?Math.round((points.at(-1).time-points[0].time)/1000):0;
  const status=service.state!=='running'?'Monitoring paused':span?'Live · Last '+span+' s':'Collecting samples…';
  panel.lastElementChild.textContent=status+(points.length?'  ·  RAM limit '+points.at(-1).raw.memory.split('/').at(-1).trim():'');
  for(const box of panel.querySelectorAll('.plot')){
    if(fresh)requestAnimationFrame(()=>box.refresh(false));
    else box.refresh(true);
  }
}

window.addEventListener('resize',()=>{
  for(const box of document.querySelectorAll('.metrics .plot'))box.refresh(false);
});

function activityPanel(app,action){
  const panel=node('section',undefined,'panel operation');
  const titles={install:'Installing',delete:'Deleting',start:'Starting',stop:'Stopping',restart:'Restarting'};
  const header=node('div',undefined,'operation-head'),eta=node('small','Estimating time left…');
  header.append(tile(app),node('strong',titles[action]+' '+app.name),eta);
  panel.append(header);
  function meter(title){
    const group=node('div',undefined,'meter');
    const label=node('span',title),value=node('span',''),track=node('div',undefined,'track');
    const fill=node('div');
    track.setAttribute('role','progressbar');track.append(fill);
    group.append(label,value,track);panel.append(group);
    return (amount,text=title)=>{
      label.textContent=text;track.setAttribute('aria-label',text);
      track.classList.toggle('indeterminate',amount===null);
      value.textContent=amount===null?'In progress':Math.round(amount)+'%';
      if(amount===null)track.removeAttribute('aria-valuenow');
      else track.setAttribute('aria-valuenow',amount);
      fill.style.transform='scaleX('+(amount===null?0:amount/100)+')';
    };
  }
  const stage=meter('Current operation'),total=meter('Overall');
  stage(null);total(0);
  const slot=node('div',undefined,'operation-slot');
  slot.append(panel);
  $('operations').prepend(slot);
  function slide(opening){
    if(reducedMotion.matches||!slot.isConnected)return;
    const frames=[{height:'0px',opacity:0,transform:'translateY(-6px)',overflow:'hidden'},
      {height:slot.scrollHeight+'px',opacity:1,transform:'none',overflow:'hidden'}];
    return slot.animate(frames,{direction:opening?'normal':'reverse',duration:opening?360:230,
      easing:opening?'cubic-bezier(.2,.8,.25,1)':'ease-in-out'}).finished.catch(()=>{});
  }
  slide(true);
  const started=Date.now();
  let last=null;
  function report(event){
    stage(event.current,event.label+(event.detail?' · '+event.detail:''));
    total(event.overall,'Overall · Step '+event.step+' of '+event.steps);
    if(event.eta!=null)last={seconds:event.eta,at:Date.now()};
    updateEta();
  }
  function updateEta(){
    if(!last)return;
    const secs=Math.ceil(last.seconds-(Date.now()-last.at)/1000);
    eta.textContent=secs>60?'About '+Math.ceil(secs/60)+' min left':secs>0?'About '+secs+' s left':last.seconds?'Updating estimate…':'Finishing…';
  }
  const timer=setInterval(updateEta,1000);
  return {report,finish:async success=>{
    clearInterval(timer);
    if(success){
      stage(100,'Complete');total(100);
      eta.textContent='Done in '+((Date.now()-started)/1000).toFixed(1)+' s';
      await new Promise(resolve=>setTimeout(resolve,750));
    }
    await slide(false);slot.remove();
  }};
}

// Authenticated POST stream. Only the final result confirms success.
async function runOperation(app,action,params){
  const activity=activityPanel(app,action);
  let result;
  try{
    const response=await fetch('/api/hosting',{method:'POST',
      headers:{'Content-Type':'application/json','X-Hostman-CSRF':csrf,Accept:'application/x-ndjson'},
      body:JSON.stringify({action,id:app.id,...params})});
    if(response.status===401)showLogin();
    if(!response.ok)throw new Error((await response.json()).error||'Operation failed.');
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let buffer='';
    while(true){
      const {value,done}=await reader.read();
      buffer+=decoder.decode(value,{stream:!done});
      const lines=buffer.split('\n');buffer=lines.pop();
      for(const line of lines){
        if(!line)continue;
        const event=JSON.parse(line);
        if(event.error)throw new Error(event.error);
        if(event.progress)activity.report(event.progress);
        if(event.result)result=event.result;
      }
      if(done)break;
    }
    if(!result)throw new Error('Connection ended. Refresh to check the service.');
    return result;
  }finally{activity.finish(Boolean(result));}
}
