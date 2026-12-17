// Run from this directory. Dev dependencies: three@0.179.1 esbuild@0.25.9
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const root=dirname(createRequire(import.meta.url).resolve('three'));
const license=readFileSync(resolve(root,'../LICENSE'),'utf8');
await build({
  stdin:{contents:`export { AnimationMixer, Box3, Color, Matrix4, MathUtils, OrthographicCamera, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three';
export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';`,resolveDir:process.cwd()},
  bundle:true,minify:true,legalComments:'none',format:'esm',target:'es2020',
  outfile:'three-module.js',banner:{js:'/*!\n'+license+'\n*/'}
});
