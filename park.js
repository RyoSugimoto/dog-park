import {axes, box, disk, face, tube, ellipsoid, mesh} from './render.js';
import {parks} from './game.js';
const plain=axes(0,0,0);
function pine(out,x,z,h,color){
 tube(out,plain,[x,0,z],[x,h*.7,z],.13,.09,'#775c42',5);
 for(let k=0;k<3;k++)tube(out,plain,[x,h*(.26+k*.19),z],[x,h*(.64+k*.18),z],h*(.25-k*.048),0,color,6);
}
function leafy(out,x,z,h,c){
 tube(out,plain,[x,0,z],[x,h*.81,z],.15,.10,'#8f7050',5);
 ellipsoid(out,plain,x,h*.72,z,h*.26,h*.36,h*.24,c,7,3);
 ellipsoid(out,plain,x+.55,h*.64,z-.32,h*.19,h*.22,h*.20,'#96b776',7,3);
}
function fence(out,w,d,c,h,room){
 for(const side of [-1,1]){
  for(const y of [.34,.76]){
   box(out,side*w,y,0,.055,.048,d,c);box(out,0,y,side*d,w,.048,.055,c);
  }
  for(let v=-d;v<d+.1;v+=2)box(out,side*w,h*.49,v,.092,h*.51,.092,c);
  for(let v=-w+2;v<w;v+=2)box(out,v,h*.49,side*d,.092,h*.51,.092,c);
 }
 if(room)return;
 for(const x of [-w,w])for(const z of [-d,d])box(out,x,h*.58,z,.13,h*.60,.13,c);
}
function tent(out,x,z,a,c){
 const f=axes(x,0,z,a),p=[[-1.55,0,-1.38],[1.55,0,-1.38],[0,2.04,-1.38],[-1.55,0,1.38],[1.55,0,1.38],[0,2.04,1.38]].map(f);
 for(const [ids,color] of [[[0,3,5,2],c],[[1,2,5,4],c],[[0,1,2],'#d6b181'],[[3,4,5],'#c48c59']])face(out,ids.map(i=>p[i]),color);
 face(out,[[-.64,.02,1.39],[.64,.02,1.39],[0,1.36,1.39]].map(f),'#594443');
}
function panel(out,x,y,z,s,c){box(out,x,y,z,s,.37,.055,c);}
export function stage(key){
 const {x:w,z:d}=parks[key],out=mesh();
 let seed=0x248070;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const ranges={lawn:['#9bc8c8','#e3ece3','#a2bd82'],room:['#f1dbe9','#eeced5','#e6c9ce'],camp:['#82aeb0','#f0d4a6','#c6af88']};
 const [sky,horizon,base]=ranges[key];
 face(out,[[-75,0,-75],[75,0,-75],[75,0,75],[-75,0,75]],base,0);
 if(key!=='room'){
  const shades=key==='lawn'?['#9fba80','#a9c389','#abc58d','#a3bd84','#96b47e']:['#c5af88','#c4aa82','#ccba91','#c5b28e','#bdab85'];
  for(let x=-21;x<21;x+=3)for(let z=-22;z<22;z+=3){
   const col=()=>shades[rnd()*5|0],y=.002;
   face(out,[[x,y,z],[x+3,y,z],[x+3,y,z+3]],col(),0);
   face(out,[[x,y,z],[x+3,y,z+3],[x,y,z+3]],col(),0);
  }
  for(let i=0;i<26;i++){
   const a=(i+.3)*Math.PI*2/26,dist=16+rnd()*10;
   const x=Math.sin(a)*dist,z=Math.cos(a)*dist,h=3.1+rnd()*4.4;
   if(key==='camp'||i%3===0)pine(out,x,z,h,['#4d7867','#577f65','#628b66'][i%3]);
   else leafy(out,x,z,h,['#76a579','#86af79','#8eb77f'][i%3]);
  }
  fence(out,w,d,key==='lawn'?'#f2e8d5':'#a07c5c',1.10,false);
  if(key==='lawn'){
   for(const x of [-7.8,7.8]){box(out,x,.49,-7.8,1.12,.13,.34,'#efc780');box(out,x,.86,-8.1,1.12,.19,.07,'#edb364');for(const v of [-.92,.92])box(out,x+v,.22,-7.8,.088,.23,.32,'#826651');}
   for(let i=0;i<53;i++){
    const x=(i%2?1:-1)*(w-.8-rnd()*1.65),z=(rnd()-.5)*d*1.90;
    tube(out,plain,[x,0,z],[x,.15,z],.015,.01,'#688853',4);
    ellipsoid(out,plain,x,.158,z,.069,.032,.065,i%4===0?'#f0d28a':'#f3e3c7',5,3);
   }
   box(out,5.1,.19,-8.7,1.26,.19,.83,'#719c9a');box(out,5.1,.40,-8.7,1.2,.06,.78,'#d9a96b');
  }else{
   tent(out,-7.4,-8.4,.24,'#dcab68');tent(out,6.8,-9.1,-.51,'#698d87');tent(out,8.2,6.9,-2.1,'#d29968');
   for(let i=0;i<18;i++){const x=(i%2?1:-1)*(w-.5-rnd()*1.5),z=(rnd()-.5)*d*2;
    ellipsoid(out,plain,x,.13,z,.26,.22,.32,'#aaa28d',5,3);}
   for(const side of [-1,1]){box(out,side*7,.12,-1.3,.83,.13,.34,'#946e50',.48);box(out,side*7,.27,-1.3,.83,.085,.29,'#b68c66',.48);}
  }
 }else{
  for(let x=-w;x<w;x+=1.6)for(let z=-d;z<d;z+=1.6){
   const i=Math.round((x+w)/1.6+(z+d)/1.6),c=['#f0d8d9','#e7cbd3','#eed4de','#e3c4d2'][i%4];
   face(out,[[x,.001,z],[x+1.6,.001,z],[x+1.6,.001,z+1.6],[x,.001,z+1.6]],c,0);
  }
  disk(out,0,.004,0,4.1,4.55,'#a6c7b1',0,19);disk(out,0,.005,0,3.69,4.15,'#b3d0bb',0,19);
  for(const side of [-1,1]){
   box(out,side*(w+.13),2.28,0,.15,2.28,d+.12,side===1?'#d0afd5':'#b7cfc1');
   box(out,0,2.28,side*(d+.13),w,2.28,.15,side===1?'#dbbdd4':'#d5b4d0');
   for(let k=-5;k<=5;k+=2.5)box(out,side*(w-.065),.62,k,.07,.64,1.12,'#f4e8dc');
  }
  for(let i=0;i<3;i++){
   const x=(i-1)*4.1;
   box(out,x,2.73,-d+.10,1.32,.83,.08,'#f8e8de');box(out,x,2.73,-d+.27,1.18,.69,.075,'#a6c8cd');
   box(out,x,2.73,-d+.36,.039,.69,.051,'#f8e8de');box(out,x,2.71,-d+.36,1.16,.035,.051,'#f8e8de');
   ellipsoid(out,plain,x,3.98,-4.1,.48,.18,.48,'#f9e0b7',8,3);
   for(let k=0;k<3;k++)panel(out,x+(k-1)*.73,.35,d-1.1,.32,['#d494aa','#a4c3b3','#e5bd88'][k]);
  }
  for(let i=0;i<12;i++){const x=-5.6+i*1.02,y=3.94-.06*i+.005*i*i;face(out,[[x,y,-d+.34],[x+.54,y,-d+.34],[x+.27,y-.42,-d+.34]],['#e9b27f','#e8a7ab','#a2c4ae'][i%3]);}
  for(const side of [-1,1]){
   box(out,side*6.3,.33,-6.2,.84,.35,1.27,'#b89ebc');
   box(out,side*6.3,.71,-6.2,.77,.10,1.24,'#e6bbc6');
  }
 }
 return {sky,horizon,geometry:out};
}
export function drawProps(s,out){
 if(s.ball){
  const {x,y,z}=s.ball;ellipsoid(out,plain,x,y,z,.112,.112,.112,'#ed8458',8,4);
  ellipsoid(out,plain,x+.081,y+.031,z,.036,.068,.095,'#f4bd79',7,3);
 }
 if(s.bowl){
  const {x,z,kind}=s.bowl;
  tube(out,plain,[x,.006,z],[x,.075,z],.168,.196,kind==='food'?'#db9a63':'#629896',10);
  face(out,Array.from({length:10},(_,i)=>[x+Math.cos(i*Math.PI/5)*.153,.086,z+Math.sin(i*Math.PI/5)*.153]),kind==='food'?'#925f44':'#a9d7dc');
 }
}
