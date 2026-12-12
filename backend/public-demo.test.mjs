import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes} from "node:crypto";
import {createApp} from "./app.mjs";
import {openStore} from "./store.mjs";
import {seed} from "./seed.mjs";

test("production public demo exposes limited sessions and protects fictional data",async()=>{
 process.env.NODE_ENV="production";process.env.PUBLIC_DEMO="true";
 process.env.JWT_SECRET=randomBytes(48).toString("hex");
 const Origin="https://portfolio.example.com";
 process.env.WEB_ORIGIN=Origin;
 const store=await openStore({memory:true,publicDemo:true});
 assert.throws(()=>createApp(store),/fictional/);
 await seed(store,{publicDemo:true});
 const snapshot=store.read();
 const server=await new Promise(resolve=>{const service=createApp(store).listen(0,"127.0.0.1",()=>resolve(service));});
 const base="http://127.0.0.1:"+server.address().port+"/api";
 const write=(path,body,cookie,method="POST",origin=Origin)=>fetch(base+path,{method,body:JSON.stringify(body),headers:{Origin:origin,"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})}});
 const read=(path,cookie)=>fetch(base+path,{headers:cookie?{Cookie:cookie}:{}});
 try{
  const health=await (await read("/health")).json();
  assert.equal(health.publicDemo,true);assert.equal(health.demo,false);assert.equal(health.payments,"unavailable");
  assert.equal((await write("/auth/demo",{role:"admin"},undefined,"POST","https://untrusted.example.org")).status,403);
  assert.equal((await write("/auth/login",{email:"admin@example.com",password:"Demo@12345"})).status,403);
  for(const role of ["student","parent","trainer","admin"]){
   const access=await write("/auth/demo",{role});
   assert.equal(access.status,200);
   const header=access.headers.get("set-cookie");
   assert.match(header,/HttpOnly/i);assert.match(header,/Secure/i);assert.match(header,/SameSite=Lax/i);
   const cookie=header.split(";")[0];
   const dashboard=await (await read("/dashboard",cookie)).json();
   assert.equal(dashboard.user.role,role);
   assert.equal(dashboard.publicDemo,true);
   if(role==="admin"){
    const path="/admin/bookings/DEMO-WELCOME";
    const bookingStatus=async session=>(await (await read("/dashboard",session)).json()).bookings.find(b=>b.id==="DEMO-WELCOME").status;
    const otherAdmin=(await write("/auth/demo",{role:"admin"})).headers.get("set-cookie").split(";")[0];
    for(const status of ["Confirmed","Completed","Pending"]){
     assert.equal((await write(path,{status},cookie,"PATCH")).status,200);
     assert.equal(await bookingStatus(cookie),status);
     assert.equal(await bookingStatus(otherAdmin),"Pending");
    }
   }else{
    assert.equal((await write("/admin/bookings/DEMO-WELCOME",{status:"Confirmed"},cookie,"PATCH")).status,403);
   }
   const attendance=await (await read("/attendance",cookie)).json();
   assert.equal(attendance.canMark,false);assert.equal(attendance.canConfigure,false);
   assert.equal((await write("/attendance/sessions/class-robotics",{},cookie,"PUT")).status,403);
   assert.equal((await write("/orders",{},cookie)).status,403);
   assert.equal((await write("/admin/courses",{},cookie)).status,403);
   assert.equal((await write("/auth/logout",{},cookie)).status,200);
  }
  assert.deepEqual(store.read(),snapshot);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
