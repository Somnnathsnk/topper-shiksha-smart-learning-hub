import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {setTimeout as delay} from "node:timers/promises";

const port=Number(process.env.PORT||10000);
const apiPort=4000;
if(!Number.isInteger(port)||port<1||port>65535||port===apiPort){
 throw new Error("PORT must be a valid public port distinct from the internal API port");
}

const origin=process.env.WEB_ORIGIN||process.env.RENDER_EXTERNAL_URL;
if(!origin)throw new Error("Set WEB_ORIGIN to the public HTTPS origin");
const env={...process.env,NODE_ENV:"production",WEB_ORIGIN:origin};
const root=fileURLToPath(new URL("../",import.meta.url));
const backend=fileURLToPath(new URL("../backend/",import.meta.url));
const children=[];
let stopping=false;
function shutdown(code){
 if(stopping)return;
 stopping=true;
 process.exitCode=code;
 for(const child of children)if(child.exitCode===null)child.kill();
}
function run(args,cwd,childEnv){
 const child=spawn(process.execPath,args,{cwd,env:childEnv,stdio:"inherit"});
 children.push(child);
 child.on("error",error=>{console.error(error.message);shutdown(1);});
 child.on("exit",code=>shutdown(code||1));
}
process.on("SIGINT",()=>shutdown(0));
process.on("SIGTERM",()=>shutdown(0));

run(["server.mjs"],backend,{...env,PORT:String(apiPort),API_BIND_HOST:"127.0.0.1"});
for(let attempt=0;attempt<60&&!stopping;attempt++){
 const response=await fetch("http://127.0.0.1:"+apiPort+"/api/health",{signal:AbortSignal.timeout(1000)}).catch(()=>null);
 if(response?.ok){
  await response.body?.cancel();
  run(["node_modules/next/dist/bin/next","start","frontend","-H","0.0.0.0","-p",String(port)],root,env);
  break;
 }
 if(attempt===59){console.error("The internal API did not become healthy");shutdown(1);}
 else await delay(500);
}
