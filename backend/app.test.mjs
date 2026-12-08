import {before,after,test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createApp,signatureValid} from "./app.mjs";
import {openStore} from "./store.mjs";
import {seed} from "./seed.mjs";

process.env.NODE_ENV="test";
const origin="http://localhost:3200";
let server,url;
before(async()=>{
 const store=await openStore({memory:true});await seed(store);
 await new Promise(resolve=>{server=createApp(store).listen(0,"127.0.0.1",resolve);});
 url="http://127.0.0.1:"+server.address().port+"/api";
});
after(()=>server?.close());
const get=(path,opts={})=>fetch(url+path,opts);
const post=(path,body,cookie,method="POST")=>get(path,{method,body:JSON.stringify(body),headers:{Origin:origin,"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})}});
async function login(role){const response=await post("/auth/login",{email:role+"@example.com",password:"Demo@12345"});assert.equal(response.status,200);const cookie=response.headers.get("set-cookie");assert.match(cookie,/HttpOnly/i);return cookie.split(";")[0];}

test("guardian signup, consent validation, and linked registration",async()=>{
 const out=await post("/auth/register",{name:"Test Guardian",email:"guardian@sample.org",password:"Guardian@12345",role:"admin"});
 assert.equal(out.status,200);assert.equal((await out.json()).role,"parent");
 const cookie=out.headers.get("set-cookie").split(";")[0];
 const child={name:"Learner T",email:"learner@sample.org",password:"Learner@12345",age:"8–12"};
 assert.equal((await post("/children",child,cookie)).status,400);
 const created=await post("/children",{...child,consent:true},cookie);
 assert.equal(created.status,201);assert.equal((await created.json()).role,"student");
});

test("role and origin checks protect mutations and another student's documents",async()=>{
 const student=await login("student");
 assert.equal((await post("/admin/trainers",{},student)).status,403);
 assert.equal((await get("/reports/student-2",{headers:{Cookie:student}})).status,404);
 assert.equal((await get("/auth/logout",{method:"POST",headers:{Origin:"https://example.org",Cookie:student}})).status,403);
 const trainer=await login("trainer");
 assert.equal((await post("/teaching/notifications",{courseId:"stem",title:"Hello",message:"Studio reminder"},trainer)).status,403);
});

test("course creation, public search, editing and archival",async()=>{
 const admin=await login("admin");
 const c=await (await get("/courses/robotics")).json();
 const body={...c,title:"Fixture Project",trainerId:"trainer-0",lessons:[{id:"test",title:"Test",text:"Test lesson"}]};
 const created=await post("/admin/courses",body,admin);assert.equal(created.status,201);
 const {id}=await created.json();
 const edited=await post("/admin/courses/"+id,{...body,title:"Fixture Updated"},admin,"PUT");assert.equal(edited.status,200);
 assert.equal((await (await get("/courses?q=Fixture")).json()).total,1);
 assert.equal((await post("/admin/courses/"+id,{},admin,"DELETE")).status,200);
 assert.equal((await get("/courses/"+id)).status,404);
});

test("booking validates slots and rejects duplicate submissions",async()=>{
 const [slot]=await (await get("/demo-slots")).json();
 const b={courseId:"robotics",name:"Demo Guardian",email:"demo@test.org",phone:"9876543210",age:"8–12",slot};
 assert.equal((await post("/demo-bookings",{...b,slot:"2000-01-01T00:00:00.000Z"})).status,400);
 const good=await post("/demo-bookings",b);assert.equal(good.status,201);assert.match((await good.json()).reference,/^DEMO-/);
 assert.equal((await post("/demo-bookings",b)).status,409);
});

test("simulated verification activates once, tracks progress and generates a PDF",async()=>{
 const parent=await login("parent"),student=await login("student");
 const orderResponse=await post("/orders",{studentId:"student-0",courseId:"web",batchId:"weekend"},parent);
 assert.equal(orderResponse.status,201);const order=await orderResponse.json();assert.equal(order.mode,"simulation");
 assert.equal((await post("/orders/"+order.id+"/verify",{},student)).status,404);
 const verified=await post("/orders/"+order.id+"/verify",{},parent);
 assert.equal(verified.status,200);const enrollment=await verified.json();
 assert.equal((await (await post("/orders/"+order.id+"/verify",{},parent)).json()).id,enrollment.id);
 assert.equal((await get("/certificates/"+enrollment.id,{headers:{Cookie:student}})).status,409);
 for(const lessonId of ["explore","build","reflect"]) assert.equal((await post("/progress/"+enrollment.id,{lessonId},student)).status,200);
 const cert=await get("/certificates/"+enrollment.id,{headers:{Cookie:student}});
 assert.equal(cert.status,200);assert.match(Buffer.from(await cert.arrayBuffer()).subarray(0,5).toString(),/%PDF-/);
 assert.equal((await get("/receipts/"+order.id,{headers:{Cookie:parent}})).status,200);
});

test("timed quiz scores objective responses and queues short answers for review",async()=>{
 const student=await login("student");
 const started=await post("/quizzes/quiz-robotics/start",{},student);assert.equal(started.status,201);
 const {id}=await started.json();
 const finished=await post("/attempts/"+id+"/submit",{answers:["The result","True","I would use larger wheels."]},student);
 assert.equal(finished.status,200);const result=await finished.json();assert.equal(result.score,2);assert.equal(result.pending,true);
});

test("Razorpay signature validation rejects altered payloads",()=>{
 const secret="test-suite-only";
 const signature=createHmac("sha256",secret).update("order_1|pay_1").digest("hex");
 assert.equal(signatureValid(secret,"order_1","pay_1",signature),true);
 assert.equal(signatureValid(secret,"order_1","pay_2",signature),false);
});

test("attendance preserves legacy records, audits corrections, and prevents duplicate or stale saves",async()=>{
 const trainer=await login("trainer");
 const load=async cookie=>(await get("/attendance",{headers:{Cookie:cookie}})).json();
 const initial=await load(trainer);
 const session=initial.sessions.find(item=>item.id==="class-robotics");
 assert(session);
 assert.equal(session.records.find(item=>item.studentId==="student-0").status,"present");
 const route="/attendance/sessions/"+session.id;
 const mark={studentId:"student-0",status:"late",remarks:"Checked in after the start"};
 const submit={revision:session.revision,marks:[mark],reason:"Verified register"};
 assert.equal((await post(route,{...submit,reason:""},trainer,"PUT")).status,400);
 assert.equal((await post(route,{...submit,marks:[mark,mark]},trainer,"PUT")).status,400);
 assert.equal((await post(route,{...submit,marks:[mark,{...mark,studentId:"student-19"}]},trainer,"PUT")).status,400);
 const saved=await post(route,submit,trainer,"PUT");
 assert.equal(saved.status,200);
 const {revision}=await saved.json();
 assert.notEqual(revision,session.revision);
 const repeat=await post(route,submit,trainer,"PUT");
 assert.equal(repeat.status,200);
 assert.equal((await repeat.json()).changed,0);
 const stale=await post(route,{...submit,marks:[{...mark,status:"absent"}]},trainer,"PUT");
 assert.equal(stale.status,409);
 const latest=await load(trainer);
 assert.equal(latest.sessions.find(item=>item.id===session.id).records.filter(item=>item.studentId==="student-0").length,1);
 assert.equal(latest.audits.filter(item=>item.classId===session.id&&item.studentId==="student-0").length,1);
 assert.equal(latest.audits.find(item=>item.classId===session.id).reason,"Verified register");
 assert.equal((await post("/attendance/sessions/class-stem",submit,trainer,"PUT")).status,403);
 const student=await login("student");
 const parent=await login("parent");
 assert.equal((await post(route,submit,student,"PUT")).status,403);
 assert.equal((await post(route,submit,parent,"PUT")).status,403);
 const parentData=await load(parent);
 assert(parentData.roster.every(item=>["student-0","student-1"].includes(item.id)));
 assert.equal(parentData.audits.length,0);
 assert(parentData.sessions.every(item=>item.revision===undefined));
 const parentDashboard=await (await get("/dashboard",{headers:{Cookie:parent}})).json();
 assert(parentDashboard.notifications.some(item=>item.title==="Late arrival recorded"));
 assert.equal((await post("/attendance/settings",{threshold:75},trainer,"PATCH")).status,403);
 const admin=await login("admin");
 assert.equal((await post("/attendance/settings",{threshold:101},admin,"PATCH")).status,400);
 assert.equal((await post("/attendance/settings",{threshold:75},admin,"PATCH")).status,200);
 assert.equal((await load(parent)).threshold,75);
});
