// Standalone viewer: no dependency on the game or its renderer.
import {AnimationMixer,Box3,GLTFLoader,MathUtils,OrthographicCamera,Scene,ShaderMaterial,Vector3,WebGLRenderer} from './three-module.js';
import {softwareRenderer} from './cpu.js';
const breeds=[
  ['corgi','コーギー','ウェルシュ・コーギー・ペンブローク'],
  ['chihuahua','チワワ'],['dachshund','ダックス','ミニチュア・ダックスフンド'],
  ['poodle','トイ・プードル'],['pomeranian','ポメラニアン'],
  ['schnauzer','シュナウザー','ミニチュア・シュナウザー'],
  ['frenchie','フレブル','フレンチ・ブルドッグ'],['maltese','マルチーズ']
];
const clips=[
  ['Idle','待機','<path d="M4 11c-1-2-1-6 0-8l6 4h4l6-4c1 2 1 6 0 8 4 10-5 10-8 10s-12 0-8-10Z M8 12h.1M16 12h.1M11 15h2l-1 1zm-2 2.5q2 1 3-1 1 2 3 1"/>'],
  ['Walk','歩く','<use href="#paw" width="13" height="13" x=".5" y="8" transform="rotate(-20 7 14)"/><use href="#paw" width="13" height="13" x="10.5" y="1" transform="rotate(12 17 7)"/>'],
  ['Run','走る','<path d="M2 8h6M1 12h5m-3 4h4"/><use href="#paw" width="16" height="16" x="7.5" y="4" transform="rotate(38 15 12)"/>'],
  ['Wag','しっぽ振り','<path d="M12 20C7 16 2 13 2 8a5.5 5.5 0 0 1 10-2 5.5 5.5 0 0 1 10 2c0 5-5 8-10 12z M6 9q.1-2 2-2"/>'],
  ['Bow','遊びの誘い','<circle cx="12" cy="12" r="9"/><path d="M4 7c7 0 8 5 8 5s1 5 8 5M7 20c1-5 4-9 10-16"/>'],
  ['Eat','食べる','<path d="M3 12h18l2 7H1zM5 12a3 3 0 0 1 3-4 4 4 0 0 1 8 0 3 3 0 0 1 3 4M10 15.5h4"/>'],
  ['Drink','飲む','<path d="M12 2C8 8 5 11 5 14a7 7 0 0 0 14 0c0-3-3-6-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>'],
  ['Sit','おすわり','<path d="M11 20H5a5 5 0 0 1 0-10h2l4-6V2l4 3 2 2h4l-1 3h-4v8l2 2h-5l-2-6M6 20c0-3 3-3 4-1M5 11Q2 10 2 7"/>']
];
const $=id=>document.getElementById(id),clamp=MathUtils.clamp;
const stage=$('stage'),timeline=$('timeline'),save=$('save'),canvas=$('dog');
const scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,.01,30),loader=new GLTFLoader();
let renderer,asset,mixer,action,mode='Idle',choice=0,pending=0,request;
let playing=!matchMedia('(prefers-reduced-motion:reduce)').matches,draggingTime=false;
let dirty=true,last=0,width,height,pixelScale,frame,footBones=[],bodyHeight;
let yaw,pitch,zoom;
const moves=new Map(),point=new Vector3(),ground=$('shade').getContext('2d');

function cel(source){
  const mat=new ShaderMaterial({
    vertexColors:true,uniforms:{tint:{value:source.color}},
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 coat;
      varying vec3 n;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        n=normalize(normalMatrix*objectNormal);
        coat=color.rgb;
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
      }`,
    fragmentShader:`
      varying vec3 coat;
      varying vec3 n;
      uniform vec3 tint;
      void main(){
        float v=dot(normalize(n),normalize(vec3(-.48,.76,.46)));
        vec3 band=v<-.42 ? vec3(.64,.60,.67) : v<.06 ? vec3(.80,.775,.808) :
                  v<.61 ? vec3(.965,.949,.93) : vec3(1.095,1.064,1.021);
        gl_FragColor=vec4(tint*coat*band,1.);
        #include <colorspace_fragment>
      }`
  });
  mat.color=source.color; // CPU renderer reads the same base tint.
  return mat;
}
const breedButtons=breeds.map(([id,name,full],i)=>{
  const b=document.createElement('button');
  b.className='breed';b.title=full||name;b.setAttribute('aria-label',b.title);
  b.innerHTML='<span class="portrait" style="background-image:url(./portraits.webp);background-position:'+100*i/7+'% center"></span><span>'+name+'</span><svg aria-hidden="true"><use href="#check"/></svg>';
  b.onclick=()=>choose(i);
  $('breeds').append(b);
  return b;
});
const clipButtons=clips.map(([name,label,drawing])=>{
  const b=document.createElement('button');
  b.className='motion';b.dataset.clip=name;
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+drawing+'</svg>'+label;
  b.onclick=()=>{motion(name);setPlaying(true)};
  $('motions').append(b);
  return b;
});
function showChoice(i){
  const [,name,full]=breeds[i];
  $('breedName').title=full||name;
  $('breedName').textContent=full||name;
  $('breedName').dataset.short=i===0?'ウェルシュ・コーギー':i===2?'ミニチュア・ダックス':i===5?'ミニ・シュナウザー':full||name;
  $('number').textContent='No. '+String(i+1).padStart(2,'0')+'  /  08';
  breedButtons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  const row=$('breeds'),b=breedButtons[i];
  if(row.scrollWidth>row.clientWidth)row.scrollLeft+=b.getBoundingClientRect().left-row.getBoundingClientRect().left-(row.clientWidth-b.clientWidth)/2;
}
function setPlaying(value){
  playing=value;
  $('state').setAttribute('href',playing?'#pause':'#resume');
  $('play').title=playing?'一時停止':'再生';
  $('play').setAttribute('aria-label',$('play').title);dirty=true;
}
function motion(name){
  mode=name;
  clipButtons.forEach(b=>b.setAttribute('aria-pressed',String(name===b.dataset.clip)));
  if(!asset)return;
  mixer.stopAllAction();
  action=mixer.clipAction(asset.animations.find(c=>c.name===name)).reset().play();
  mixer.update(0);
  dirty=true;
}
function release(gltf){
  if(!gltf)return;
  gltf.scene.traverse(n=>{
    if(n.isMesh){n.geometry.dispose();n.material.dispose();n.skeleton?.dispose()}
  });
  scene.remove(gltf.scene);
}
function message(error){
  $('notice').hidden=false;
  $('status').textContent=error||'読み込み中…';
  $('retry').hidden=!error;
}
async function choose(i){
  const token=++pending;
  request?.abort();request=new AbortController();
  choice=(i+breeds.length)%breeds.length;
  const path='./models/'+breeds[choice][0]+'.glb';
  showChoice(choice);
  message();
  save.removeAttribute('href');save.setAttribute('aria-disabled','true');
  mixer?.stopAllAction();
  release(asset);asset=mixer=action=null;
  canvas.hidden=$('shade').hidden=true;
  try{
    const response=await fetch(path,{signal:request.signal});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const binary=await response.arrayBuffer();
    if(token!==pending)return;
    const incoming=await loader.parseAsync(binary,'');
    if(token!==pending){release(incoming);return}
    if(!clips.every(([name])=>incoming.animations.some(a=>a.name===name&&a.duration>0)))throw new Error('Missing animation');
    asset=incoming;footBones=[];
    asset.scene.traverse(n=>{
      if(n.isMesh){n.frustumCulled=false;const old=n.material;n.material=cel(old);old.dispose()}
      if(n.isBone&&n.name.endsWith('Paw'))footBones.push(n);
    });
    scene.add(asset.scene);
    mixer=new AnimationMixer(asset.scene);
    asset.scene.updateMatrixWorld(true);
    const box=new Box3().setFromObject(asset.scene,true);
    frame={size:box.getSize(new Vector3()),center:box.getCenter(new Vector3())};
    bodyHeight=asset.scene.getObjectByName('Body')?.getWorldPosition(point).y||frame.size.y*.43;
    motion(mode);
    canvas.hidden=$('shade').hidden=false;
    save.href=path;save.download=breeds[choice][0]+'.glb';save.removeAttribute('aria-disabled');
    $('notice').hidden=true;
  }catch(e){
    if(token!==pending)return;
    console.error(e);message('読み込めませんでした。');
  }
}
function resize(){
  width=stage.clientWidth;height=stage.clientHeight;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);
  $('shade').width=Math.round(width*dpr);$('shade').height=Math.round(height*dpr);
  ground.setTransform(dpr,0,0,dpr,0,0);
  dirty=true;
}
function reset(){yaw=.81;pitch=.215;setZoom(1)}
function setZoom(z){
  zoom=clamp(z,.58,3.2);dirty=true;
  $('zoomIn').disabled=zoom>=3.2;$('zoomOut').disabled=zoom<=.58;
}
function view(){
  const {size,center}=frame;
  const top=height>430?Math.min(80,height*.14):Math.min(53,height*.17);
  const bottom=height>430?Math.min(60,height*.12):Math.min(38,height*.14);
  const useH=height-top-bottom;
  const depth=size.z*Math.abs(Math.cos(yaw))+size.x*Math.abs(Math.sin(yaw));
  const vert=size.y*Math.cos(pitch)+Math.abs(Math.sin(pitch))*depth*.60;
  const span=Math.max(size.z,size.y*.81);
  const safeW=width-Math.min(width*.23,126);
  pixelScale=zoom*Math.min(safeW/span,useH/Math.max(size.y*.88,vert));
  // A wide dog fitted to a narrow screen still needs to stand on the grass.
  const middle=(height+top-bottom)/2;
  const footOffset=pixelScale/zoom*(size.y*.5*Math.cos(pitch)+depth*.27*Math.sin(pitch));
  const mid=middle+clamp(.785*height-middle-footOffset,0,height*.19);
  camera.left=-width/(2*pixelScale);camera.right=-camera.left;
  camera.top=mid/pixelScale;camera.bottom=(mid-height)/pixelScale;
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(4).add(center);
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function shadows(){
  ground.clearRect(0,0,width,height);
  if(pitch<-.03)return;
  function ellipse(x,z,radius,stretch,opacity){
    point.set(x,0,z).project(camera);
    ground.save();ground.translate((point.x+1)*width/2,(1-point.y)*height/2);
    ground.scale(radius*pixelScale,radius*pixelScale*stretch);
    const g=ground.createRadialGradient(0,0,.15,0,0,1);
    g.addColorStop(0,'rgba(75,60,90,'+opacity+')');g.addColorStop(1,'rgba(60,63,87,0)');
    ground.fillStyle=g;ground.fillRect(-1,-1,2,2);ground.restore();
  }
  const y=Math.max(.08,Math.sin(pitch));
  for(let i=-2;i<=2;i++)ellipse(0,i*frame.size.z*.092,bodyHeight*.83,y+.045,.128);
  for(const b of footBones){
    const {x,z,y:lift}=b.getWorldPosition(point);
    ellipse(x,z,bodyHeight*.34,y+.095,.37*clamp(1.24-lift/bodyHeight*2,0,1));
  }
}
function step(now){
  if(!last)last=now;
  const dt=(now-last)/1000;
  if(!asset||!action||(!playing&&!dirty)||(renderer.software&&!dirty&&dt<.032)){if(!asset||!playing)last=now;requestAnimationFrame(step);return}
  last=now;
  if(playing&&!draggingTime)mixer.update(Math.min(.13,dt)*Number($('speed').value));
  if(dirty)view();
  const t=action.time,d=action.getClip().duration;
  if(!draggingTime)timeline.value=String(Math.round(t/d*1000));
  timeline.style.setProperty('--p',timeline.value/10+'%');
  $('seconds').textContent=t.toFixed(2)+' / '+d.toFixed(2)+' s';
  scene.updateMatrixWorld(true);
  shadows();renderer.render(scene,camera);dirty=false;
  requestAnimationFrame(step);
}
$('back').onclick=()=>choose(choice-1);$('forward').onclick=()=>choose(choice+1);
$('retry').onclick=()=>choose(choice);$('reset').onclick=reset;
$('zoomIn').onclick=()=>setZoom(zoom*1.2);$('zoomOut').onclick=()=>setZoom(zoom/1.2);
$('play').onclick=()=>setPlaying(!playing);
timeline.onpointerdown=()=>{draggingTime=true};
timeline.oninput=()=>{
  if(!action)return;
  setPlaying(false);
  action.time=action.getClip().duration*Math.min(.999999,Number(timeline.value)/1000);
  mixer.update(0);dirty=true;
};
window.addEventListener('pointerup',()=>{draggingTime=false});
window.addEventListener('pointercancel',()=>{draggingTime=false});
window.addEventListener('blur',()=>{draggingTime=false;moves.clear()});
canvas.onkeydown=e=>{
  const step=.14;
  switch(e.key){
    case 'ArrowLeft':yaw+=step;break;
    case 'ArrowRight':yaw-=step;break;
    case 'ArrowUp':pitch=clamp(pitch+step,-1.3,1.49);break;
    case 'ArrowDown':pitch=clamp(pitch-step,-1.3,1.49);break;
    case '+':case '=':setZoom(zoom*1.2);break;
    case '-':setZoom(zoom/1.2);break;
    case 'Home':reset();break;
    case ' ':setPlaying(!playing);break;
    default:return;
  }
  e.preventDefault();dirty=true;
};
canvas.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);moves.set(e.pointerId,[e.clientX,e.clientY]);
};
function pinch(){const [a,b]=moves.values();return Math.max(8,Math.hypot(a[0]-b[0],a[1]-b[1]))}
canvas.onpointermove=e=>{
  if(!moves.has(e.pointerId))return;
  const [x,y]=moves.get(e.pointerId),prev=moves.size===2?pinch():0;
  moves.set(e.pointerId,[e.clientX,e.clientY]);
  if(prev)setZoom(zoom*pinch()/prev);
  else if(moves.size===1){
    yaw-=(e.clientX-x)*4.2/Math.min(width,610);
    pitch=clamp(pitch+(e.clientY-y)*3.0/Math.min(height,560),-1.3,1.49);
    dirty=true;
  }
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>moves.delete(e.pointerId);
canvas.ondblclick=reset;
function boot(){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  renderer=gl?new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true}):softwareRenderer(canvas);
  new ResizeObserver(resize).observe(stage);
  resize();reset();setPlaying(playing);motion(mode);choose(0);requestAnimationFrame(step);
}
try{boot()}catch(e){console.error(e);message('表示できませんでした。');$('retry').onclick=()=>location.reload()}
