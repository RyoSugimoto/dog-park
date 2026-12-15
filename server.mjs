import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {fileURLToPath} from 'node:url';
const types={ 'index.html':'text/html; charset=utf-8','style.css':'text/css; charset=utf-8','paw.svg':'image/svg+xml', 'game.js':'text/javascript; charset=utf-8','render.js':'text/javascript; charset=utf-8','dog.js':'text/javascript; charset=utf-8','park.js':'text/javascript; charset=utf-8','main.js':'text/javascript; charset=utf-8'};
const root=new URL('./',import.meta.url);
const port=Number(process.env.PORT||4173);
createServer((req,res)=>{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
 const url=new URL(req.url,'http://localhost');
 const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(!Object.hasOwn(types,path)){res.writeHead(404).end('Not found');return;}
 res.writeHead(200,{'Content-Type':types[path],'Cache-Control':'no-cache'});
 if(req.method==='HEAD')res.end();else createReadStream(fileURLToPath(new URL(path,root))).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
