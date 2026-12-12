import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {test} from "node:test";
import mongoose from "mongoose";
import {createApp} from "./app.mjs";
import {firstOrganization,openTenantStore,organizationFields,platformSlug,provisionUser} from "./tenants.mjs";

const localMongo=process.env.TENANT_TEST_MONGO;
test("tenant onboarding, role permissions, attendance, isolation and persistence",{
  skip:!localMongo&&"Set TENANT_TEST_MONGO to a local MongoDB port"
},async()=>{
  assert.match(localMongo,/^\d{1,5}$/);
  const uri="mongodb://127.0.0.1:"+localMongo+"/hub_test_"+randomBytes(8).toString("hex");
  const origin="https://test.example.com";
  process.env.WEB_ORIGIN=origin;
  process.env.NODE_ENV="test";
  process.env.JWT_SECRET=randomBytes(48).toString("hex");
  let store=await openTenantStore(uri);
  let server;
  const freshPassword=randomBytes(24).toString("base64url");
  async function start(){
    server=await new Promise(resolve=>{
      const app=createApp(store).listen(0,"127.0.0.1",()=>resolve(app));
    });
  }
  async function request(path,{method="GET",body,cookie,status=200}={}){
    const response=await fetch("http://127.0.0.1:"+server.address().port+"/api"+path,{
      method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{})
    });
    const data=await response.json();
    assert.equal(response.status,status,path+" "+JSON.stringify({error:data.error}));
    return {data,cookie:response.headers.get("set-cookie")?.split(";")[0]};
  }
  const post=(path,body,cookie,status)=>request(path,{method:"POST",body,cookie,status});
  const login=async(organization,email,password)=>(await post("/auth/login",{organization,email,password})).cookie;
  const activate=async(cookie,currentPassword)=>(await post("/auth/change-password",{currentPassword,password:freshPassword},cookie)).cookie;
  const adminEmail="admin@example.test";
  try{
    await store.createOrganization({slug:platformSlug,...organizationFields.parse({name:"Platform",type:"Platform"})},{platform:true});
    const org=await store.createOrganization(firstOrganization);
    assert.equal((await store.createOrganization(firstOrganization,{idempotent:true})).id,org.id);
    const root=await store.withWorkspace(platformSlug,()=>provisionUser(store,{name:"Platform operator",email:adminEmail,role:"superadmin"},"bootstrap"));
    await start();
    const rootTemporary=await login(platformSlug,adminEmail,root.temporaryPassword);
    await request("/platform/organizations",{cookie:rootTemporary,status:403});
    const platform=await activate(rootTemporary,root.temporaryPassword);
    await post("/platform/organizations",{slug:"other-school",name:"Other school",type:"School"},platform,201);
    const provision=async slug=>(await post("/platform/organizations/"+slug+"/admins",{name:"Administrator",email:adminEmail},platform,201)).data;
    const admin=await provision(org.slug);
    const other=await provision("other-school");
    const workspace=await activate(await login(org.slug,adminEmail,admin.temporaryPassword),admin.temporaryPassword);
    const otherWorkspace=await activate(await login("other-school",adminEmail,other.temporaryPassword),other.temporaryPassword);
    await request("/platform/organizations",{cookie:workspace,status:403});
    await post("/auth/register",{email:"self@example.test"},undefined,404);
    await post("/auth/demo",{role:"admin"},undefined,404);
    const account=async(role,details={})=>(await post("/admin/users",{name:role,email:role+"@example.test",role,...details},workspace,201)).data;
    const trainer=await account("trainer");
    const parent=await account("parent");
    const student=await account("student",{age:"8–12",parentId:parent.user.id});
    const course=(await post("/admin/courses",{
      title:"Actual robotics",category:"Robotics",age:"8–12",price:500,duration:"8 weeks",level:"Beginner",
      trainerId:trainer.user.id,description:"Build a robot.",lessons:[{id:"intro",title:"Introduction",text:"Build a frame."}],
      outcomes:["Build a robot"],batches:[{id:"batch-1",title:"Batch A",schedule:"Saturday"}],published:true
    },workspace,201)).data;
    const enrollment={studentId:student.user.id,courseId:course.id,batchId:"batch-1"};
    const enrollmentRow=(await post("/admin/enrollments",enrollment,workspace,201)).data;
    await post("/admin/enrollments",enrollment,otherWorkspace,404);
    const invoice=(await post("/admin/invoices",{enrollmentId:enrollmentRow.id},workspace,201)).data;
    assert.equal(invoice.payerId,parent.user.id);
    assert.equal(invoice.amount,50000);
    await post("/admin/invoices",{enrollmentId:enrollmentRow.id},otherWorkspace,404);
    await request("/admin/invoices/"+invoice.id,{method:"PATCH",cookie:workspace,body:{status:"paid",reference:"test-receipt"}});
    const trainerSession=await activate(await login(org.slug,trainer.user.email,trainer.temporaryPassword),trainer.temporaryPassword);
    const lesson=(await post("/teaching/classes",{courseId:course.id,batchId:"batch-1",title:"Class one",startsAt:new Date().toISOString()},trainerSession,201)).data;
    const attendance=(await request("/attendance",{cookie:trainerSession})).data;
    const revision=attendance.sessions.find(row=>row.id===lesson.id).revision;
    await request("/attendance/sessions/"+lesson.id,{method:"PUT",cookie:trainerSession,body:{revision,marks:[{studentId:student.user.id,status:"present"}]}});
    const learner=await activate(await login(org.slug,student.user.email,student.temporaryPassword),student.temporaryPassword);
    const guardian=await activate(await login(org.slug,parent.user.email,parent.temporaryPassword),parent.temporaryPassword);
    assert.equal((await request("/dashboard",{cookie:guardian})).data.payments[0].status,"paid");
    await post("/orders/"+invoice.id+"/verify",{},guardian,503);
    await request("/admin/invoices/"+invoice.id,{method:"PATCH",cookie:workspace,body:{status:"refunded",reference:"test-refund"}});
    for(const cookie of [learner,guardian]){
      const data=(await request("/dashboard",{cookie})).data;
      assert.equal(data.attendance[0].studentId,student.user.id);
      await post("/admin/users",{role:"admin"},cookie,403);
    }
    await request("/courses/"+course.id,{cookie:otherWorkspace,status:404});
    assert.deepEqual((await request("/dashboard",{cookie:otherWorkspace})).data.attendance,[]);
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    server=undefined;
    await store.close();
    store=await openTenantStore(uri);
    await start();
    assert.equal((await request("/dashboard",{cookie:workspace})).data.courses[0].id,course.id);
    assert.equal((await request("/dashboard",{cookie:guardian})).data.attendance.length,1);
    await request("/platform/organizations/other-school",{method:"PATCH",cookie:platform,body:{status:"suspended"}});
    await request("/dashboard",{cookie:otherWorkspace,status:404});
  }finally{
    if(server)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    await store.close();
    const cleanup=await mongoose.createConnection(uri).asPromise();
    try{await cleanup.dropDatabase();}finally{await cleanup.close();}
  }
});
