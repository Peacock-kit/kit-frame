'use strict';
const $ = q => document.querySelector(q);
const stage = $('.stage'), player = $('.player'), track = $('.track'), divider = $('.divider');
const names = ['原片 / 預演','AI 版本 A','AI 版本 B'];
const clips = [], pending = new Map();
let mode='wipe', time=0, playing=false, loop=true, generation=0, raf, drag;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const active=()=>clips.slice(0,mode==='grid'?3:2);
const ready=()=>active().every(c=>c.video);
const duration=()=>ready()?($('#sync').value==='short'?Math.min(...active().map(c=>c.video.duration)):clips[1].video.duration):0;
const ratio=c=>$('#sync').value==='short'?1:c.video.duration/duration();
const target=c=>clamp(time*ratio(c),0,Math.max(0,c.video.duration-.002));
const pad=n=>String(n).padStart(2,'0');
function stamp(t){
 const h=Math.floor(t*100);
 return pad(Math.floor(h/6000))+':'+pad(Math.floor(h/100)%60)+'.'+pad(h%100);
}
function error(text=''){ $('#error').textContent=text; $('#error').hidden=!text; }
function split(n){
 const pct=clamp(Math.round(n),0,100);
 stage.style.setProperty('--pct',pct+'%');
 divider.setAttribute('aria-valuenow',pct);
 $('#splitValue').value=pct;
 $('#splitValue').style.setProperty('--progress',pct+'%');
 $('#centre').textContent=pct+'%';
}
function scrub(e){const b=stage.getBoundingClientRect();split((e.clientX-b.left)*100/b.width);}
stage.onpointerdown=e=>{
 if(mode!=='wipe'||!e.isPrimary||e.button!==0)return;
 stage.setPointerCapture(e.pointerId);drag=e.pointerId;scrub(e);
};
stage.onpointermove=e=>{if(e.pointerId===drag)scrub(e);};
stage.onlostpointercapture=()=>drag=null;
stage.ondblclick=()=>split(50);
divider.onkeydown=e=>{
 const curr=+$('#splitValue').value;
 const v={ArrowLeft:curr-2,ArrowRight:curr+2,Home:0,End:100}[e.key];
 if(v!==undefined){e.stopPropagation();e.preventDefault();split(v);}
};
$('#splitValue').oninput=e=>split(e.target.value);
$('#centre').onclick=()=>split(50);
function showTime(){
 $('.readout').textContent=stamp(time);
 track.value=time;
 track.style.setProperty('--progress',100*time/(duration()||1)+'%');
}
function state(){
 $('.play').classList.toggle('playing',playing);
 $('.play').title=playing?'暫停 (Space)':'播放 (Space)';
 $('.play').setAttribute('aria-label',$('.play').title);
 $('.loop').classList.toggle('on',loop);
 $('.loop').setAttribute('aria-pressed',loop);
}
function pause(){
 playing=false;generation++;cancelAnimationFrame(raf);
 for (const c of clips)c.video?.pause();
 state();
}
function seek(t){
 pause();time=clamp(t,0,duration());
 if(ready())for(const c of active())c.video.currentTime=target(c);
 showTime();
}
function tick(){
 if(!playing)return;
 const master=clips[1].video;
 time=master.currentTime;
 if(time>=duration()-.001||master.ended){
  if(loop){seek(0);play();}else seek(duration());
  return;
 }
 for(const c of active()){
  if(c.video===master||c.video.seeking)continue;
  const goal=target(c);
  if(Math.abs(c.video.currentTime-goal)>.045||c.manual)c.video.currentTime=goal;
 }
 showTime();raf=requestAnimationFrame(tick);
}
async function play(){
 if(!ready()||playing)return;
 if(time>=duration()-.005)seek(0);
 const id=++generation;playing=true;state();error();
 try{
  await Promise.all(active().map(c=>{
   const v=c.video,r=ratio(c)*Number($('.speed').value);
   c.manual=r<.25||r>4;
   if(Math.abs(v.currentTime-target(c))>.02)v.currentTime=target(c);
   if(c.manual)return;
   v.playbackRate=r;return v.play();
  }));
  if(id===generation)raf=requestAnimationFrame(tick);
 }catch(e){if(id===generation){pause();error('播放未能開始，請重試或轉用 H.264 MP4。');}}
}
function toggle(){if(playing)pause();else play();}
function full(){
 if(document.fullscreenElement)document.exitFullscreen();
 else if(player.classList.contains('maxed'))player.classList.remove('maxed');
 else if(player.requestFullscreen)player.requestFullscreen().catch(()=>player.classList.add('maxed'));
 else player.classList.add('maxed');
}
track.step='0.001';track.oninput=()=>seek(Number(track.value));
$('.speed').onchange=()=>{if(playing){pause();play();}};
$('.play').onclick=toggle;
$('.prev').onclick=()=>seek(time-1/24);
$('.next').onclick=()=>seek(time+1/24);
$('.loop').onclick=()=>{loop=!loop;state();};
$('.full').onclick=full;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
document.onkeydown=e=>{
 if(e.key==='Escape')player.classList.remove('maxed');
 if(e.target.closest('button,select,input,[role=slider]')||e.ctrlKey||e.metaKey||e.altKey||!ready())return;
 const action={Space:toggle,ArrowLeft:()=>seek(time-1/24),ArrowRight:()=>seek(time+1/24),KeyF:full}[e.code];
 if(action){e.preventDefault();action();}
};
function refresh(){
 pause();
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 stage.className='stage '+mode;
 clips[2].slot.hidden=mode!=='grid';
 $('#split').hidden=mode!=='wipe';
 $('.transport').hidden=!ready();
 const count=active().filter(c=>c.video).length;
 $('#demoNote').hidden=ready();
 $('#demoNote span').textContent=count?'預覽中':'示範插畫';
 $('#hint').textContent=count?'尚未加入影片的位置以插畫示意。':mode==='wipe'?'左右拖動分界線，看看原稿和成品的分別。':'選取自己的影片即可同步播放。';
 $('#status').textContent=count&&!ready()?'請加入'+active().filter(c=>!c.video).map(c=>'「'+c.name+'」').join('、')+'。':'';
 $('#intro').textContent=mode==='grid'?'上排比較兩個 AI 版本，下排顯示原片。':'按下方選取原片及 AI 成片，或直接拖入影片。';
 $('#reset').disabled=!clips.some(c=>c.video)&&!pending.size;
 $('#explain').textContent=$('#sync').value==='short'?'同時由起點播放，按最短片長結束。':'以版本 A 為準，調節其餘影片速度，一起播完。';
 for(const c of clips){
  const loaded=!!c.video;
  c.slot.classList.toggle('loaded',loaded);
  c.slot.querySelector('.remove').hidden=!loaded;
  c.slot.querySelector('.detail').textContent=pending.has(c)?'讀取中…':loaded?c.file:'選擇影片';
  c.slot.querySelector('.pick').title=loaded?c.file+' · 按此替換':'按此選取影片';
  c.scene.querySelector('figcaption').textContent=loaded?c.name:c.id===0?'原稿':'版本 '+(c.id===1?'A':'B');
 }
 track.max=duration()||1;
 $('.duration').textContent=stamp(duration());
 seek(time);
}
function release(v){
 if(!v)return;
 v.onloadeddata=v.onerror=null;v.pause();
 const url=v.src;
 v.removeAttribute('src');v.load();v.remove();URL.revokeObjectURL(url);
}
function cancel(c){
 if(!pending.has(c))return;
 const p=pending.get(c);clearTimeout(p.timer);release(p.v);pending.delete(c);
}
function remove(c){
 pause();cancel(c);release(c.video);c.video=null;time=0;c.file='';error();
}
function choose(c,file){
 if(!file)return;
 if(!file.type.startsWith('video/')&&!/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)){
  error('請選擇影片，例如 H.264 MP4。');return;
 }
 cancel(c);pause();error();
 const v=document.createElement('video');
 v.autoplay=false;v.muted=true;v.playsInline=true;v.preload='auto';v.disableRemotePlayback=true;
 function fail(){
  if(pending.get(c)?.v===v)cancel(c);
  else if(c.video===v)remove(c);
  else return;
  refresh();error(c.name+' 讀取失敗，請選擇瀏覽器支援的影片，例如 H.264 MP4。');
 }
 pending.set(c,{v,timer:setTimeout(fail,30000)});
 v.onerror=fail;
 v.onloadeddata=()=>{
  if(pending.get(c)?.v!==v)return;
  if(!v.videoWidth||!v.videoHeight||!Number.isFinite(v.duration)||v.duration<=0)return fail();
  v.onloadeddata=null;clearTimeout(pending.get(c).timer);pending.delete(c);
  release(c.video);c.video=v;c.file=file.name;c.scene.prepend(v);
  time=0;refresh();
 };
 v.src=URL.createObjectURL(file);v.load();refresh();
}
function batch(files,offset){
 const list=Array.from(files);
 if(list.length===3&&offset===0)mode='grid';
 if(list.length>active().length-offset){error('影片數目超出可用位置。請逐一選擇，或切換至三畫面。');return;}
 list.forEach((file,i)=>choose(clips[offset+i],file));
}
for(const [id,scene] of Array.from(document.querySelectorAll('.scene')).entries()){
 const slot=$('#picker').content.firstElementChild.cloneNode(true),input=slot.querySelector('input');
 const c={scene,slot,id,name:names[id]};clips.push(c);
 slot.querySelector('b').textContent=c.name;
 slot.querySelector('.pick').onclick=()=>input.click();
 slot.querySelector('.remove').setAttribute('aria-label','移除'+c.name);
 slot.querySelector('.remove').onclick=()=>{remove(c);refresh();};
 input.onchange=()=>{choose(c,input.files[0]);input.value='';};
 slot.ondragover=e=>{e.preventDefault();slot.classList.add('over');};
 slot.ondragleave=e=>{if(!slot.contains(e.relatedTarget))slot.classList.remove('over');};
 slot.ondrop=e=>{e.preventDefault();e.stopPropagation();slot.classList.remove('over');batch(e.dataTransfer.files,id);};
 $('.slots').append(slot);
}
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();const files=e.dataTransfer.files;batch(files,files.length===1?Math.max(0,active().findIndex(c=>!c.video)):0);};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;error();refresh();});
$('#sync').onchange=()=>{time=0;refresh();};
$('#reset').onclick=()=>{
 clips.forEach(remove);$('.speed').value='1';$('#sync').value='short';mode='wipe';loop=true;split(43);refresh();
};
split(43);refresh();

