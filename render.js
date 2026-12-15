// Small perspective renderer. Flat polygons have one color per face; no assets,
// shaders, network fetches, pointer-lock dependency, or installed engine.
const near=.13;
const light=[-.43,.82,.36];
const palette=new Map();
function tint(hex,f){
 let a=palette.get(hex);
 if(!a){const n=parseInt(hex.slice(1),16);a=[n>>16&255,n>>8&255,n&255];palette.set(hex,a);}
 return `rgb(${Math.min(255,a[0]*f)|0},${Math.min(255,a[1]*f)|0},${Math.min(255,a[2]*f)|0})`;
}
export const mesh=()=>[];
export function face(out,v,color,layer=1){
 const [a,b,c]=v;
 const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
 const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx, n=Math.hypot(x,y,z)||1;
 const f=layer===0?1:.67+.41*Math.abs((x*light[0]+y*light[1]+z*light[2])/n);
 out.push({v,color:tint(color,f),layer});
}
export const axes=(x,y,z,a=0)=>{const c=Math.cos(a),s=Math.sin(a);return ([i,j,k])=>[x+i*c+k*s,y+j,z+k*c-i*s];};
export function box(out,x,y,z,w,h,d,c,a=0){
 const tx=axes(x,y,z,a),v=[[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]].map(tx);
 for(const ids of [[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[3,2,6,7],[4,5,1,0]])face(out,ids.map(i=>v[i]),c);
}
const dirs=new Map();
const ringDirs=n=>{if(!dirs.has(n))dirs.set(n,Array.from({length:n},(_,i)=>[Math.cos(i*Math.PI*2/n),Math.sin(i*Math.PI*2/n)]));return dirs.get(n);};
const bodyCache=new Map();
export function ellipsoid(out,tx,x,y,z,rx,ry,rz,col,n=8,bands=4){
 let base=bodyCache.get(n+':'+bands);
 if(!base){
  const rings=Array.from({length:bands-1},(_,b)=>{
   const t=-Math.PI/2+(b+1)*Math.PI/bands,q=Math.cos(t);
   return ringDirs(n).map(([a,k])=>[a*q,Math.sin(t),k*q]);
  });
  base=[];
  for(let i=0;i<n;i++){const j=(i+1)%n;const r=rings[0];base.push([[0,-1,0],r[i],r[j]]);
   for(let k=0;k<rings.length-1;k++){const a=rings[k],b=rings[k+1];base.push([a[i],b[i],b[j]],[a[i],b[j],a[j]]);}
   const q=rings.at(-1);base.push([q[i],[0,1,0],q[j]]);
  }
  bodyCache.set(n+':'+bands,base);
 }
 for(const p of base)face(out,p.map(([i,j,k])=>tx([x+i*rx,y+j*ry,z+k*rz])),col);
}
export function tube(out,tx,a,b,r1,r2,col,n=6){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],m=Math.hypot(dx,dy,dz)||1;
 const y=[dx/m,dy/m,dz/m], base=Math.abs(y[1])>.85?[0,0,1]:[0,1,0];
 const xp=[y[1]*base[2]-y[2]*base[1],y[2]*base[0]-y[0]*base[2],y[0]*base[1]-y[1]*base[0]];
 const len=Math.hypot(...xp)||1,x=xp.map(k=>k/len);
 const z=[y[1]*x[2]-y[2]*x[1],y[2]*x[0]-y[0]*x[2],y[0]*x[1]-y[1]*x[0]];
 const mk=(p,r)=>ringDirs(n).map(([i,j])=>tx(p.map((k,d)=>k+(x[d]*i+z[d]*j)*r)));
 const lo=mk(a,r1),hi=mk(b,r2);
 for(let i=0;i<n;i++){const j=(i+1)%n;face(out,[lo[i],lo[j],hi[j],hi[i]],col);}
 if(r2>0)face(out,hi,col);if(r1>0)face(out,[...lo].reverse(),col);
}
export function disk(out,x,y,z,rx,rz,c,layer=0,n=13){
 face(out,ringDirs(n).map(([i,j])=>[x+i*rx,y,z+j*rz]),c,layer);
}
function clip(points){
 const out=[];let a=points.at(-1);
 for(const b of points){
  if((a[2]>=near)!==(b[2]>=near)){const f=(near-a[2])/(b[2]-a[2]);out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,near]);}
  if(b[2]>=near)out.push(b);a=b;
 }
 return out;
}
export function drawScene(canvas,stage,dynamic,view){
 const ctx=canvas.getContext('2d',{alpha:false});
 const w=canvas.width,h=canvas.height,hx=w*.5,hy=h*.48,lens=Math.max(w*.57,h*.74);
 const [sy,cy,sp,cp]=[Math.sin(view.yaw),Math.cos(view.yaw),Math.sin(view.pitch),Math.cos(view.pitch)];
 const tr=([x,y,z])=>{
  const dx=x-view.x,dy=y-view.y,dz=z-view.z;
  const horizontal=dx*cy+dz*sy, depth=dx*sy-dz*cy;
  return [horizontal,dy*cp-depth*sp,depth*cp+dy*sp];
 };
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,stage.sky);g.addColorStop(.72,stage.horizon);g.addColorStop(1,stage.horizon);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const blocks=[[],[]];
 for(const source of [stage.geometry,dynamic]){
  for(const item of source){
   const p=item.v.map(tr);
   if(p.every(q=>q[2]<near))continue;
   const cut=p.some(q=>q[2]<near)?clip(p):p;
   if(cut.length<3)continue;
   const pts=cut.map(([x,y,z])=>[hx+lens*x/z,hy-lens*y/z]);
   if(pts.every(q=>q[0]<-3)||pts.every(q=>q[0]>w+3)||pts.every(q=>q[1]<-3)||pts.every(q=>q[1]>h+3))continue;
   blocks[item.layer].push([p.reduce((sum,q)=>sum+q[2],0)/p.length,pts,item.color]);
  }
 }
 for(const layer of blocks){
  if(layer!==blocks[0])layer.sort((a,b)=>b[0]-a[0]);
  for(const [,points,color] of layer){
   ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();
   ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.stroke();ctx.fill();
  }
 }
}
