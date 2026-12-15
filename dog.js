import {axes,ellipsoid,tube,face,disk,mesh} from './render.js';
import {breeds} from './game.js';

export function drawDog(s,preview=false){
 const d=s.dog,b=breeds[s.breed], t=s.t, moving=d.pace>.1;
 const base=axes(d.x,0,d.z,d.yaw),out=mesh(), L=b.length,G=b.girth,LEG=b.leg;
 const bob=moving?Math.sin(d.gait*2)*.016:Math.sin(t*2.5)*.009;
 const mid=.46+(.24*(LEG-1))+bob,headH=mid+.19,length=.43*L;
 const co=b.coat,cream=b.light,ear=b.ear;
 const e=(x,y,z,a,c,k,m,n=8,bands=4)=>ellipsoid(out,base,x,y,z,a,c,k,m,n,bands);
 const segment=(p,q,r,u,m)=>tube(out,base,p,q,r,u,m);
 if(!preview) disk(out,d.x,.007,d.z,.31*G,.57*L,s.park==='lawn'?'#87a770':s.park==='room'?'#d6bdcb':'#ad9978');
 e(0,mid,-.055*L,.193*G,.175*G,.425*L,co,10,4);
 e(0,mid+.018,.207*L,.189*G,.206*G,.224,co);
 e(0,mid-.064,.306*L,.145*G,.151*G,.134,s.breed==='corgi'||s.breed==='pom'?cream:co);
 e(0,mid+.007,-.308*L,.165*G,.165*G,.167,co);
 if(s.breed==='pom'){
  e(0,mid+.11,.265,.223,.241,.193,cream,9,4);
  for(const side of [-1,1])e(side*.122,mid-.015,.24,.093,.149,.163,co,6,3);
 }
 if(s.breed==='toy'){
  for(const [x,y,z] of [[.12,.08,0],[-.12,.07,0],[0,.10,-.15],[0,-.05,.16]]) e(x,mid+y,z,.109,.112,.144,co,6,3);
 }
 for(const side of [-1,1]){
  for(const front of [-1,1]){
   const zz=front*length*.65+(front>0?.033:-.021);
   const stride=moving?Math.sin(d.gait+((front===side)?0:Math.PI))*.107*Math.min(1,d.pace/2):0;
   const lift=moving?Math.max(0,Math.cos(d.gait+((front===side)?0:Math.PI)))*.074:0;
   const x=side*.133*G,thigh=front===1?.077:.107;
   const knee=[x*1.03,.135*LEG+lift*.3,zz+stride*.46+(front===1?.003:.064)];
   const ankle=[x*1.08,.047+lift,zz+stride+(front===1?.026:-.023)];
   segment([x,mid-.066,zz],knee,thigh*G,.046*G,co);
   segment(knee,ankle,.046*G,.032*G,s.breed==='corgi'?cream:co);
   e(ankle[0],ankle[1],ankle[2]+.013,.046*G,.045,.073,s.breed==='corgi'||s.breed==='pom'?cream:co,6,3);
  }
 }
 const lower=(s.phase==='care'&&(s.behavior==='food'||s.behavior==='water'))?.28:0;
 const cuddle=(s.phase==='care'&&s.behavior==='pet')?.04:0;
 const H=headH+.044+cuddle-lower+Math.sin(t*11)*lower*.018, z=.265*L+.132+lower*.50;
 const A=b.head, muzzle=b.snout;
 e(0,(mid+H)*.5,z-.088,.129*G,.179,.132,s.breed==='pom'?cream:co);
 e(0,H,z,.151*A,.142*A,.158*A,co,10,5);
 e(0,H-.078,z+.044,.107*A,.067,.112,cream,8,4);
 e(0,H-.036,z+.109,.087*A,.060,.108*muzzle,cream,8,4);
 e(0,H-.018,z+.14+.070*muzzle,.049,.035,.033,'#302825',7,4);
 for(const side of [-1,1]){
  e(side*.105*A,H+.027,z+.096,.030,.033,.023,'#302825',7,4);
  e(side*.110*A,H+.037,z+.113,.008,.009,.009,'#eee4ce',5,3);
  if(b.earType==='drop'||b.earType==='wool'){
   const wool=b.earType==='wool',len=wool?.12:.146;
   e(side*.137,H-.036+Math.sin(t*6+side)*.009,z-.039,wool?.075:.052,len,.079,ear,8,4);
   if(wool)e(side*.145,H-.082,z-.011,.061,.083,.071,co,7,4);
  }else{
   const l={bat:.22,point:.115,tall:.204}[b.earType],w={bat:.1,point:.059,tall:.085}[b.earType],f={bat:.09,point:.039,tall:.066}[b.earType];
   const x=side*.105*A,y=H+.072;
   const edge=[x+side*w*.62,y+l*.37,z-.035],tip=[x+side*f,y+l,z-.071];
   const p=[x-side*w*.50,y,z+.030],q=[x+side*w*.59,y,z+.018],r=[x,y+.022,z-.069];
   for(const [a,c,d,m] of [[p,q,edge,ear],[p,edge,tip,ear],[p,tip,r,co],[q,r,edge,co],[r,tip,edge,co]])face(out,[a,c,d].map(base),m);
   const m=(u,v,a)=>u.map((k,i)=>k+(v[i]-k)*a);
   face(out,[m(p,tip,.24),m(q,edge,.29),m(p,tip,.78)].map(([i,j,k])=>base([i,j,k+.009])),'#cc8b79');
  }
 }
 if(s.breed==='toy')for(const [i,j] of [[0,.115],[.07,.097],[-.07,.097]]) e(i,H+j,z-.017,.082,.071,.095,co,7,4);
 const tailZ=-.43*L,wag=Math.sin(t*(s.phase==='care'?13:8))*(s.phase==='care'?.15:.092);
 const shapes={
  nub:[[0,mid+.05,tailZ],[wag*.29,mid+.083,tailZ-.098]],
  straight:[[0,mid+.047,tailZ],[wag,mid+.11,tailZ-.18],[wag*1.7,mid+.16,tailZ-.33]],
  curve:[[0,mid+.05,tailZ],[wag,mid+.18,tailZ-.145],[wag*1.5,mid+.27,tailZ-.09],[wag,mid+.29,tailZ+.016]],
  plume:[[0,mid+.066,tailZ],[wag,mid+.212,tailZ-.148],[wag*.9,mid+.315,tailZ-.071],[wag*.53,mid+.307,tailZ+.133]],
  puff:[[0,mid+.051,tailZ],[wag,mid+.209,tailZ-.146],[wag*1.1,mid+.275,tailZ-.166]],
 };
 const joints=shapes[b.tail];
 for(let j=1;j<joints.length;j++){
  const r=b.tail==='plume'?.086:.046;
  segment(joints[j-1],joints[j],r*(1-.22*(j-1)),r*(1-.23*j),co);
  if(b.tail==='plume'||(b.tail==='puff'&&j===joints.length-1))e(...joints[j],r*.95,r, r*1.25,b.tail==='plume'?cream:co,7,3);
 }
 return out;
}
