/** Run in Node 20+ with Three 0.179.1 installed in this or a parent folder. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AnimationMixer,Vector3} from 'three';
const files=['chihuahua','dachshund','poodle','pomeranian','corgi','schnauzer','frenchie','maltese'];
const catalog=JSON.parse(readFileSync(new URL('../breeds.json',import.meta.url)));
const clips=['Idle','Walk','Run','Wag','Bow','Eat','Drink','Sit'];
let bones;
for(const id of (process.argv.length>2?process.argv.slice(2):files)) {
 const data=readFileSync(new URL('../models/'+id+'.glb',import.meta.url));
 const {animations,scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
 assert.deepEqual(animations.map(a=>a.name).sort(),[...clips].sort());
 const skins=[]; scene.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)});
 assert.equal(skins.length,1);
 const [skin]=skins, {geometry:g,skeleton:sk}=skin;
 assert.ok(g.attributes.color);
 if(!bones)bones=sk.bones.map(b=>b.name);else assert.deepEqual(bones,sk.bones.map(b=>b.name));
 assert.ok(bones.includes('Mouth'));
 const desc=catalog.find(d=>d.id===id);
 const mixer=new AnimationMixer(scene);
 assert.equal(g.index.count/3,desc.triangles);
 const v=new Vector3(),p=new Vector3(),r=new Vector3(); let low=1,high=-1;
 for(let i=0;i<g.attributes.skinWeight.count;i++) {
   const w=g.attributes.skinWeight;
   assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-4);
 }
 for(const clip of animations) {
  const action=mixer.clipAction(clip);
  for(const track of clip.tracks){
   const n=track.getValueSize(),t=track.times;
   assert(track.values.every(Number.isFinite));
   assert(t.every((x,i)=>Number.isFinite(x)&&(!i||x>t[i-1])));
   for(let j=0;j<n;j++)assert(Math.abs(track.values[j]-track.values[track.values.length-n+j])<1e-4, id+' loop seam '+clip.name+' '+track.name);
  }
  assert(Math.abs(desc.clips[clip.name]-clip.duration)<1e-4);
  action.play();
  let spread=0;
  for(let j=0;j<12;j++){
   mixer.setTime(clip.duration*j/12); scene.updateMatrixWorld(true);
   for(const b of sk.bones){assert(b.matrixWorld.elements.every(Number.isFinite))}
   const b=scene.getObjectByName('Head');
   b.getWorldPosition(v);
   if(!j)p.copy(v);else spread=Math.max(spread,p.distanceTo(v));
   let bottom=Infinity;
   for(let a=0;a<g.attributes.position.count;a++){
     skin.getVertexPosition(a,r).applyMatrix4(skin.matrixWorld);bottom=Math.min(bottom,r.y);
   }
   low=Math.min(low,bottom);high=Math.max(high,bottom);
   assert(bottom>-.06*desc.height && bottom<.14*desc.height, id+' '+clip.name+' '+j+' floor '+(bottom/desc.height).toFixed(3));
  }
  assert(spread>1e-5,'static '+clip.name);action.stop();
 }
 console.log(id, bones.length+' bones',desc.triangles+' triangles', data.byteLength+' B', 'floor (mm)',(1000*low).toFixed(1),(1000*high).toFixed(1));
}
