// Orthographic backup for browsers without WebGL 2. Evaluate the same rig and
// four-tone light ramp as the hardware path. No still frames or baked sprites.
import {Matrix4, Vector3} from './three-module.js';

const toByte=x=>Math.round(255*Math.min(1,x<.0031308?12.92*x:1.055*x**(1/2.4)-.055));
const ramp=[[.64,.60,.67],[.80,.775,.808],[.965,.949,.93],[1.095,1.064,1.021]];
const band=v=>v<-.42?0:v<.06?1:v<.61?2:3;
export function softwareRenderer(canvas){
  const ctx=canvas.getContext('2d');
  const pv=new Matrix4(),light=new Vector3(),tmp=new Vector3(),cache=new WeakMap();
  let width,height,depth,image,pixels,ratio=1;
  function prepare(mesh){
    const {position,color}=mesh.geometry.attributes, base=mesh.material.color;
    const count=position.count;
    const table=new Uint32Array(4*count);
    for(let i=0;i<count;i++)for(let t=0;t<4;t++){
      const [r,g,b]=ramp[t];
      table[4*i+t]=0xff000000|(toByte((color?color.getZ(i):1)*b*base.b)<<16)|
        (toByte((color?color.getY(i):1)*g*base.g)<<8)|toByte((color?color.getX(i):1)*r*base.r);
    }
    const data={points:new Float32Array(count*4),table,matrices:mesh.skeleton?.bones.map(()=>new Matrix4())};
    cache.set(mesh,data);
    return data;
  }
  function draw(mesh){
    if(!mesh.isMesh)return;
    const {points:p,table,matrices}=cache.get(mesh)??prepare(mesh);
    const {position,normal,skinIndex,skinWeight}=mesh.geometry.attributes;
    if(matrices){
      const sk=mesh.skeleton;
      for(let j=0;j<matrices.length;j++){
        matrices[j].multiplyMatrices(sk.bones[j].matrixWorld,sk.boneInverses[j]).multiply(mesh.bindMatrix)
          .premultiply(mesh.bindMatrixInverse).premultiply(mesh.matrixWorld);
      }
    }
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const a=normal.getX(i),b=normal.getY(i),c=normal.getZ(i);
      let X=0,Y=0,Z=0,A=0,B=0,C=0;
      for(let j=0;j<(matrices?4:1);j++){
        const w=matrices?skinWeight.getComponent(i,j):1;
        if(!w)continue;
        const m=(matrices?matrices[skinIndex.getComponent(i,j)]:mesh.matrixWorld).elements;
        X+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);Y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);Z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
        A+=w*(m[0]*a+m[4]*b+m[8]*c);B+=w*(m[1]*a+m[5]*b+m[9]*c);C+=w*(m[2]*a+m[6]*b+m[10]*c);
      }
      tmp.set(X,Y,Z).applyMatrix4(pv);
      p[4*i]=(1+tmp.x)*width/2;p[4*i+1]=(1-tmp.y)*height/2;p[4*i+2]=tmp.z;
      p[4*i+3]=(A*light.x+B*light.y+C*light.z)/(Math.sqrt(A*A+B*B+C*C)||1);
    }
    const idx=mesh.geometry.index?.array;
    for(let i=0;i<(idx?.length??position.count);i+=3){
      const a=(idx?idx[i]:i)*4,b=(idx?idx[i+1]:i+1)*4,c=(idx?idx[i+2]:i+2)*4;
      const x=p[a],y=p[a+1],u=p[b],v=p[b+1],r=p[c],s=p[c+1];
      const ax=u-x,bx=r-x,ay=v-y,by=s-y,D=ax*by-bx*ay;
      if(D>=-1e-6)continue;
      const x0=Math.max(0,Math.floor(Math.min(x,u,r))),x1=Math.min(width-1,Math.ceil(Math.max(x,u,r)));
      const y0=Math.max(0,Math.floor(Math.min(y,v,s))),y1=Math.min(height-1,Math.ceil(Math.max(y,v,s)));
      const fx=by/D,gx=-ay/D,fy=-bx/D,gy=ax/D;
      const z=p[a+2],dz=p[b+2]-z,ez=p[c+2]-z,l=p[a+3],dl=p[b+3]-l,el=p[c+3]-l;
      for(let h=y0;h<=y1;h++){
        let f=(x0+.5-x)*fx+(h+.5-y)*fy,g=(x0+.5-x)*gx+(h+.5-y)*gy,j=h*width+x0;
        for(let k=x0;k<=x1;k++,f+=fx,g+=gx,j++){
          if(f<0||g<0||f+g>1)continue;
          const d=z+f*dz+g*ez;
          if(d<depth[j]){depth[j]=d;pixels[j]=table[a+band(l+f*dl+g*el)]}
        }
      }
    }
  }
  return {software:true,dispose(){},setPixelRatio(v){ratio=v},setSize(w,h){
    const d=Math.min(ratio,Math.sqrt(800000/(w*h)));
    width=canvas.width=Math.max(1,Math.round(w*d));height=canvas.height=Math.max(1,Math.round(h*d));
    depth=new Float32Array(width*height);image=ctx.createImageData(width,height);pixels=new Uint32Array(image.data.buffer);
  },render(scene,camera){
    scene.updateMatrixWorld(true);camera.updateMatrixWorld();
    light.set(-.48,.76,.46).transformDirection(camera.matrixWorld);
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    depth.fill(Infinity);pixels.fill(0);scene.traverseVisible(draw);ctx.putImageData(image,0,0);
  }};
}
