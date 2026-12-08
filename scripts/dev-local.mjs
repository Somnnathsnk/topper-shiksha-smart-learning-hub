import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const backend=fileURLToPath(new URL("../backend/",import.meta.url));
const env={...process.env,PORT:"4200",WEB_ORIGIN:"http://localhost:3200",API_ORIGIN:"http://127.0.0.1:4200",HUB_DIST_DIR:".next-local"};
const services=[
 spawn(process.execPath,["--env-file-if-exists=../.env","--watch","server.mjs"],{cwd:backend,env,stdio:"inherit"}),
 spawn(process.execPath,["node_modules/next/dist/bin/next","dev","frontend","-p","3200","-H","127.0.0.1"],{cwd:root,env,stdio:"inherit"})
];
let stopping=false;
function stop(code){if(stopping)return;stopping=true;process.exitCode=code;for(const service of services)if(service.exitCode===null)service.kill();}
for(const service of services){service.on("error",error=>{console.error(error.message);stop(1);});service.on("exit",code=>stop(code??1));}
process.on("SIGINT",()=>stop(0));
process.on("SIGTERM",()=>stop(0));
