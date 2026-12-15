import {act, actions, breeds, clamp, lookAtDog, parks, relocate, start, tick} from './game.js';
import {drawDog} from './dog.js';
import {drawProps,stage} from './park.js';
import {drawScene} from './render.js';

const $=s=>document.querySelector(s);
const app=$('#app'),canvas=$('#view'),status=$('#status'),picker=$('#breedOptions');
const worlds=Object.fromEntries(Object.keys(parks).map(k=>[k,stage(k)]));
const thumbs={sky:'#efe7d2',horizon:'#efe7d2',geometry:[]};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const glyph={fetch:'●',chase:'↝',pet:'♡',food:'◍',water:'◒',free:'✿'};
const buttons={},choices={},keys=new Set();
let selected='chi',selectedPark='lawn',playing=false,s=start(selected),revision=-1,celebrated='',last=0,paintTime=0,hot=false;
let look=null,move=null,joy={x:0,y:0};
let eye=1.39;
for(const [id,b] of Object.entries(breeds)){
 const button=document.createElement('button');button.type='button';button.className='breed';button.title=b.tag;
 button.setAttribute('aria-label',b.name);button.setAttribute('aria-pressed',String(id===selected));
 const icon=document.createElement('canvas');icon.width=116;icon.height=84;icon.setAttribute('aria-hidden','true');
 const label=document.createElement('span');label.textContent=b.name;button.append(icon,label);picker.append(button);choices[id]=button;
 const dog=start(id);Object.assign(dog.dog,{x:0,z:0,yaw:-.23});
 drawScene(icon,thumbs,drawDog(dog,true),{x:1.05,y:.68,z:.70,yaw:-.98,pitch:-.25});
 button.onclick=()=>{
  selected=id;s=start(selected,selectedPark);
  for(const [k,e] of Object.entries(choices))e.setAttribute('aria-pressed',String(k===id));
  $('#enter').textContent=b.nickname+'と遊ぶ';
 };
}
$('#enter').textContent=breeds[selected].nickname+'と遊ぶ';
for(const [key,def] of Object.entries(parks)){
 const o=document.createElement('option');o.value=key;o.textContent=def.name;$('#park').append(o);
}
for(const [key,label] of Object.entries(actions)){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.setAttribute('aria-pressed','false');
 const icon=document.createElement('span');icon.textContent=glyph[key];icon.setAttribute('aria-hidden','true');b.append(icon,document.createTextNode(label));$('#actions').append(b);
 buttons[key]=b;b.onclick=()=>{act(s,key);if(key==='pet')lookAtDog(s);if(key==='food'||key==='water')s.pitch=Math.min(-.37,s.pitch);};
}
function resize(){
 const w=app.clientWidth,h=app.clientHeight,d=Math.min(1,devicePixelRatio,Math.sqrt(710000/(w*h)));
 canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));
}
new ResizeObserver(resize).observe(app);resize();
function screen(inGame){
 playing=inGame;app.dataset.mode=inGame?'play':'choose';$('#choose').hidden=inGame;$('#play').hidden=!inGame;$('#chooseAgain').hidden=!inGame;
 keys.clear();neutral();look=null;
 if(inGame){
  $('#name').textContent=breeds[s.breed].nickname;$('#breedName').textContent=breeds[s.breed].name;
  $('#park').value=s.park;status.textContent='きみを見ています。';$('#centerDog').focus({preventScroll:true});
 }else choices[selected].focus({preventScroll:true});
}
$('#enter').onclick=()=>{s=start(selected,selectedPark);revision=-1;celebrated='';screen(true);};
$('#chooseAgain').onclick=()=>{s=start(selected,selectedPark);screen(false);};
$('#park').onchange=e=>{selectedPark=e.currentTarget.value;relocate(s,selectedPark);};
$('#centerDog').onclick=()=>lookAtDog(s);
function neutral(){joy={x:0,y:0};move=null;$('#stick i').style.transform='';}
const kset=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift']);
addEventListener('keydown',e=>{
 if(!playing||e.target instanceof HTMLSelectElement||e.altKey||e.metaKey||e.ctrlKey)return;
 const k=e.key.toLowerCase();
 if(kset.has(k)){e.preventDefault();keys.add(k);}
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
addEventListener('blur',()=>{keys.clear();neutral();look=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();neutral();look=null;}});
canvas.onpointerdown=e=>{
 if(!playing||look||e.button!==0)return;
 look={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
 if(!look||look.id!==e.pointerId)return;
 s.yaw+=(e.clientX-look.x)*.0065;s.pitch=clamp(s.pitch-(e.clientY-look.y)*.0059,-1.12,.85);
 look.x=e.clientX;look.y=e.clientY;
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(look?.id===e.pointerId)look=null;};
const stick=$('#stick');
function moveStick(e){
 const rect=stick.getBoundingClientRect(),u=e.clientX-rect.left-rect.width*.5,v=e.clientY-rect.top-rect.height*.5;
 const limit=Math.max(1,rect.width*.35),norm=Math.max(limit,Math.hypot(u,v));
 joy={x:u/norm,y:v/norm};stick.firstElementChild.style.transform=`translate(${joy.x*limit}px,${joy.y*limit}px)`;
}
stick.onpointerdown=e=>{if(move!==null||e.button!==0)return;move=e.pointerId;stick.setPointerCapture(move);moveStick(e);};
stick.onpointermove=e=>{if(move===e.pointerId)moveStick(e);};
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(move===e.pointerId)neutral();};
function updateUI(){
 if(revision!==s.eventId){revision=s.eventId;if(s.event)status.textContent=s.event;}
 for(const [k,b] of Object.entries(buttons)){const pressed=String(k===s.behavior);if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);}
 const mark=s.fetches+'・'+s.care;
 if(mark!==celebrated){celebrated=mark;$('#counts').textContent='ボール '+s.fetches+' ・ お世話 '+s.care;}
 const pet=s.behavior==='pet'&&s.phase==='care';if(pet!==hot){hot=pet;$('#love').textContent=pet?'♡':'';}
}
function loop(now){
 requestAnimationFrame(loop);
 if(document.hidden){last=now;return;}
 const dt=Math.min(.05,last?(now-last)/1000:0);last=now;
 if(playing){
  const u=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+joy.x;
  const v=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-joy.y;
  const speed=(keys.has('shift')?4.88:3.19)/Math.max(1,Math.hypot(u,v)),a=s.yaw;
  tick(s,dt,{x:(u*Math.cos(a)+v*Math.sin(a))*speed,z:(u*Math.sin(a)-v*Math.cos(a))*speed});
  eye+=( (s.phase==='care'&&s.behavior==='pet'?.95:1.39)-eye)*Math.min(1,dt*6.5);
  updateUI();
 }else{s.t+=dt;eye=1.39;}
 if(now-paintTime<25)return;
 paintTime=now;
 const dog=drawDog(s);drawProps(s,dog);
 if(playing){
  const bob=reduced?0:(keys.size||Math.hypot(joy.x,joy.y)>.15)?Math.sin(now*.009)*.025:0;
  drawScene(canvas,worlds[s.park],dog,{...s.player,y:eye+bob,yaw:s.yaw,pitch:s.pitch});
 }else{
  const mobile=canvas.width<canvas.height, sway=reduced?0:Math.cos(s.t*.38)*.13;
  drawScene(canvas,worlds[s.park],dog,{x:1.48+sway,y:1.13,z:3.65,yaw:mobile?-.50:-.96,pitch:mobile?-.44:-.24});
 }
}
requestAnimationFrame(loop);
