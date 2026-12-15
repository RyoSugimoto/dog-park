export const breeds={
 chi:{name:'チワワ',tag:'小さな体と大きな耳',nickname:'モカ',coat:'#be824f',light:'#edcb9f',ear:'#8c563a',length:.76,girth:.79,leg:.78,head:1.07,snout:.63,earType:'bat',tail:'curve',speed:3.2},
 dach:{name:'ミニチュア・ダックスフンド',tag:'長い胴、短い脚',nickname:'マロン',coat:'#985439',light:'#b77049',ear:'#703b2d',length:1.46,girth:.93,leg:.59,head:.96,snout:1.32,earType:'drop',tail:'straight',speed:3.0},
 toy:{name:'トイ・プードル',tag:'すらっとした脚と巻き毛',nickname:'メープル',coat:'#ad6f50',light:'#d59c70',ear:'#985736',length:.92,girth:.83,leg:1.18,head:1.02,snout:.92,earType:'wool',tail:'puff',speed:3.6},
 pom:{name:'ポメラニアン',tag:'ふわっとした胸と巻き尾',nickname:'きなこ',coat:'#d88b43',light:'#f4d299',ear:'#b56c43',length:.84,girth:1.21,leg:.82,head:1.02,snout:.76,earType:'point',tail:'plume',speed:3.3},
 corgi:{name:'ウェルシュ・コーギー',tag:'低い重心と立ち耳',nickname:'こむぎ',coat:'#c5874a',light:'#f3e6c9',ear:'#a96443',length:1.31,girth:1.19,leg:.66,head:1.08,snout:1.03,earType:'tall',tail:'nub',speed:3.4},
};
export const parks={lawn:{name:'芝生の広場',desc:'日なたの白い柵',x:10,z:12},room:{name:'ファンシーな室内',desc:'パステル色のプレイルーム',x:8,z:10},camp:{name:'森のキャンプ場',desc:'木立とテントの広場',x:11,z:13}};
export const actions={fetch:'ボール遊び',chase:'追いかけっこ',pet:'なでる',food:'ご飯',water:'お水',free:'自由に遊ぶ'};
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const bounded=(s,p,m=.65)=>{const a=parks[s.park];return {x:clamp(p.x,-a.x+m,a.x-m),z:clamp(p.z,-a.z+m,a.z-m)};};
export const start=(breed,park='lawn')=>({breed,park,player:{x:0,z:4.8},yaw:0,pitch:-.28,dog:{x:0,z:1.1,yaw:0,pace:0,gait:0},behavior:'idle',phase:'idle',ball:null,bowl:null,t:0,phaseTime:0,fetches:0,care:0,roamPoint:null,chaseLeg:null,event:null,eventId:0});
const announce=(s,line)=>{s.event=line;s.eventId++;};
export function relocate(s,park){
 if(!parks[park]||park===s.park)return;
 Object.assign(s,{park,player:{x:0,z:4.8},yaw:0,pitch:-.28,ball:null,bowl:null,behavior:'idle',phase:'idle',chaseLeg:null,roamPoint:null});
 Object.assign(s.dog,{x:0,z:1.1,yaw:0,pace:0});
 announce(s,parks[park].name+'に到着！');
}
const playerFront=(s,d)=>({x:s.player.x+Math.sin(s.yaw)*d,z:s.player.z-Math.cos(s.yaw)*d});
export function lookAtDog(s){
 s.yaw=Math.atan2(s.dog.x-s.player.x,s.player.z-s.dog.z);
 s.pitch=Math.atan2(-1.11,Math.max(.7,gap(s.player,s.dog)));
}
export function act(s,action){
 if(!actions[action])return;
 Object.assign(s,{behavior:action,phase:'approach',phaseTime:0,ball:null,bowl:null,chaseLeg:null,roamPoint:null});
 const name=breeds[s.breed].nickname;
 switch(action){
  case 'fetch':{const from=playerFront(s,.6),dest=bounded(s,playerFront(s,6.5),1);
    s.ball={...from,y:1,from,dest,time:0};s.phase='throw';announce(s,'ボールを投げた！ '+name+'が追いかけます。');break;}
  case 'chase':s.chaseLeg='away';announce(s,'追いかけてみよう。次は'+name+'がおいかけます。');break;
  case 'pet':announce(s,name+'を呼びました。近くに来たら、なでなで。');break;
  case 'food':
  case 'water':s.bowl={...bounded(s,playerFront(s,1.65)),kind:action};
    announce(s,action==='food'?'ご飯のお皿を置きました。':'水のお皿を置きました。');break;
  case 'free':announce(s,name+'は気の向くままに探検します。');break;
 }
}
function advance(s,target,speed,dt,keep=.16){
 const d=s.dog,goal=bounded(s,target),dx=goal.x-d.x,dz=goal.z-d.z,dist=Math.hypot(dx,dz);
 if(dist<=keep){d.pace=0;return true;}
 const a=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(a-d.yaw),Math.cos(a-d.yaw));
 d.yaw+=delta*Math.min(1,dt*13);
 const amount=Math.min(dist-keep,dt*speed);d.x+=amount*dx/dist;d.z+=amount*dz/dist;d.pace=speed;d.gait+=amount*9;return false;
}
function finish(s,line){s.behavior='idle';s.phase='idle';s.bowl=null;s.ball=null;announce(s,line);}
export function tick(s,dt,velocity={x:0,z:0}){
 dt=clamp(dt,0,.1);s.t+=dt;s.phaseTime+=dt;
 s.player=bounded(s,{x:s.player.x+velocity.x*dt,z:s.player.z+velocity.z*dt});
 const speed=breeds[s.breed].speed,name=breeds[s.breed].nickname;
 s.dog.pace=0;
 switch(s.behavior){
  case 'fetch':{
   const q=s.ball;
   if(s.phase==='throw'){
    q.time=Math.min(1,q.time+dt*1.2);const a=q.time;
    q.x=q.from.x+(q.dest.x-q.from.x)*a;q.z=q.from.z+(q.dest.z-q.from.z)*a;q.y=.11+(1-a)*.9+Math.sin(Math.PI*a)*1.75;
    advance(s,q.dest,speed*1.22,dt);
    if(a===1)s.phase='retrieve';
   }else if(s.phase==='retrieve'){
    if(advance(s,q,speed*1.24,dt,.34)){s.phase='return';announce(s,name+'がボールをくわえた！');}
   }else{
    const reached=advance(s,s.player,speed,dt,1.17),d=s.dog;
    if(reached){s.fetches++;finish(s,'ボールを持って帰ってきた！');}
    else Object.assign(q,{x:d.x+Math.sin(d.yaw)*.46,z:d.z+Math.cos(d.yaw)*.46,y:.47});
   }break;
  }
  case 'chase':{
   if(s.phaseTime<5&&s.chaseLeg==='away'){
    const a=s.t*.87;s.roamPoint=bounded(s,{x:Math.cos(a)*5.2,z:Math.sin(a)*5.2});advance(s,s.roamPoint,speed*.9,dt);
   }else{
    if(s.chaseLeg!=='after'){s.chaseLeg='after';announce(s,'交代！ '+name+'があなたを追いかけます。');}
    advance(s,s.player,speed*1.09,dt,1.1);
   }
   if(s.phaseTime>16){s.chaseLeg=null;finish(s,'ひと休み。もう一度遊んでもいいよ。');}break;
  }
  case 'pet':
  case 'food':
  case 'water':{
   if(s.phase==='approach'){
    const target=s.bowl||s.player;
    if(advance(s,target,speed*.8,dt,s.bowl?.53:1.04)){
     const d=s.dog;d.yaw=Math.atan2(target.x-d.x,target.z-d.z);
     s.phase='care';s.phaseTime=0;
    }
   }else if(s.phaseTime>2.05){
    s.care++;
    finish(s,s.behavior==='pet'?'しっぽを振ってくれた。':s.behavior==='food'?'ごちそうさま！':'お水を飲んでひと休み。');
   }break;
  }
  case 'free':{
   if(!s.roamPoint||gap(s.dog,s.roamPoint)<.24){
    if(s.phaseTime<1)break;
    s.phaseTime=0;s.roamPoint=bounded(s,{x:Math.cos(s.t*.69)*6.2,z:Math.sin(s.t*.53)*6.1});
   }
   advance(s,s.roamPoint,speed*.49,dt,.21);break;
  }
  default:
   if(gap(s.dog,s.player)>4.6)advance(s,s.player,speed*.71,dt,2.5);
 }
}
