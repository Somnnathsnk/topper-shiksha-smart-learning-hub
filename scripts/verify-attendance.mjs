import assert from "node:assert/strict";
import {mkdir,readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {openStore} from "../backend/store.mjs";
import {seed} from "../backend/seed.mjs";
import {createApp} from "../backend/app.mjs";

const web=process.env.HUB_UI_URL||"http://localhost:3200";
process.env.WEB_ORIGIN=web;process.env.NODE_ENV="test";
const output=".data/attendance-review";
await mkdir(output,{recursive:true});
const store=await openStore({memory:true});
await seed(store);
await store.change(db=>{
 db.classes.push({id:"attendance-qa-session",title:"Attendance workflow fixture",courseId:"robotics",batchId:"weekend",startsAt:new Date().toISOString()});
 for(let i=1;i<=29;i++){
  const id="attendance-qa-"+i;
  db.users.push({id,name:"QA Learner "+String(i).padStart(2,"0"),role:"student"});
  db.enrollments.push({id:"qa-enrollment-"+i,studentId:id,courseId:"robotics",batchId:"weekend",completed:[],createdAt:"2020-01-01T00:00:00.000Z"});
 }
});
const server=await new Promise(resolve=>{const service=createApp(store).listen(0,"127.0.0.1",()=>resolve(service));});
const api="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
const errors=[];
let failedOnce=false;
async function open(role){
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage();
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/api/**",async route=>{
  const request=route.request();
  if(request.method()==="PUT"&&request.url().includes("/attendance/sessions/")&&!failedOnce){
   failedOnce=true;
   await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Simulated connection failure"})});
   return;
  }
  const response=await route.fetch({url:api+new URL(request.url()).pathname+new URL(request.url()).search});
  await route.fulfill({response});
 });
 await page.goto(web+"/login",{waitUntil:"domcontentloaded"});
 await page.getByRole("button",{name:role,exact:true}).click();
 await page.getByRole("heading",{name:/Welcome,/}).waitFor();
 await page.getByRole("navigation",{name:"Dashboard navigation",exact:true}).getByRole("button",{name:"Attendance",exact:true}).click();
 await page.getByRole("navigation",{name:"Attendance sections"}).waitFor();
 return {page,context};
}
const tab=(page,name)=>page.getByRole("navigation",{name:"Attendance sections"}).getByRole("button",{name,exact:true});
const capture=(page,name)=>page.screenshot({path:output+"/"+name+".png",animations:"disabled"});
async function fit(page,width){
 await page.setViewportSize({width,height:1000});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Attendance overflows at "+width);
}
try{
 const {page,context}=await open("trainer");
 await capture(page,"trainer-overview");
 await tab(page,"Mark attendance").click();
 const marking=page.locator(".attendance").getByRole("combobox");
 await marking.filter({visible:true}).first().selectOption("robotics");
 await page.getByRole("combobox",{name:"Batch",exact:true}).selectOption("weekend");
 await page.getByRole("combobox",{name:"Scheduled class",exact:true}).selectOption("attendance-qa-session");
 const rows=page.locator(".attendance-student");
 assert.equal(await rows.count(),30);
 await fit(page,390);
 const markStart=performance.now();
 await page.getByRole("button",{name:"Mark all present",exact:true}).click();
 await page.getByRole("button",{name:"Late for QA Learner 01",exact:true}).click();
 await page.getByRole("button",{name:"Excused leave for QA Learner 02",exact:true}).click();
 await page.getByRole("button",{name:"Submit attendance",exact:true}).click();
 await page.getByRole("button",{name:"Confirm and save"}).click();
 await page.getByText("Simulated connection failure").waitFor();
 assert.equal(store.read().attendance.filter(r=>r.classId==="attendance-qa-session").length,0);
 await page.getByRole("button",{name:"Submit attendance",exact:true}).click();
 await page.getByRole("button",{name:"Confirm and save"}).click();
 await page.getByText("30 saved",{exact:true}).waitFor();
 assert.equal(store.read().attendance.filter(r=>r.classId==="attendance-qa-session").length,30);
 console.log("30 learners marked, 2 exceptions and a simulated failed request retried in "+((performance.now()-markStart)/1000).toFixed(1)+"s");
 await page.getByRole("button",{name:"Absent for QA Learner 01",exact:true}).click();
 await page.getByRole("button",{name:"Submit attendance",exact:true}).click();
 assert(await page.getByRole("button",{name:"Confirm and save"}).isDisabled());
 await page.getByLabel("Correction reason").fill("Corrected the roster after review");
 await page.getByRole("button",{name:"Confirm and save"}).click();
 await page.getByText("0 unsaved changes",{exact:true}).waitFor();
 assert.equal(store.read().attendance.find(r=>r.classId==="attendance-qa-session"&&r.studentId==="attendance-qa-1").status,"absent");
 await capture(page,"trainer-marking-mobile");
 await fit(page,1440);
 await capture(page,"trainer-marking");
 for(const width of [360,390,768,1024,1440,1920]){
  await fit(page,width);
  if(width===390)await capture(page,"trainer-marking-mobile");
 }
 await fit(page,1440);
 for(const [section,screenshot,heading] of [
  ["Daily","trainer-daily","Daily attendance"],["Calendar","trainer-calendar",null],
  ["Learners","trainer-learner","Learner profile"],["Batches","trainer-batches","Batch attendance matrix"],
  ["History","trainer-history","Attendance history"],["Reports","trainer-reports","Attendance report"]
 ]){
  await tab(page,section).click();
  if(heading)await page.getByRole("heading",{name:heading,exact:true}).waitFor();
  await capture(page,screenshot);
  for(const width of [360,390,768,1024,1440,1920])await fit(page,width);
  await fit(page,1440);
 }
 const report=page.getByRole("combobox",{name:"Report status",exact:true});
 await report.selectOption("absent");
 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export CSV",exact:true}).click();
 const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/^attendance-.*\.csv$/);
 await download.saveAs(output+"/filtered-report.csv");
 const csv=await readFile(output+"/filtered-report.csv","utf8");
 assert.match(csv,/"QA Learner 01".*"Absent"/);
 assert.doesNotMatch(csv,/"Present"/);
 await tab(page,"Calendar").click();
 await page.getByRole("button",{name:"Next month"}).click();
 await page.getByRole("button",{name:"Today",exact:true}).click();
 await page.locator(".attendance-day.today").click();
 await page.getByRole("dialog").getByRole("article").getByText("Attendance workflow fixture",{exact:true}).waitFor();
 await context.close();
 for(const role of ["student","parent","admin"]){
  const task=await open(role);
  await capture(task.page,role+"-overview");
  for(const width of [360,390,768,1024,1440,1920])await fit(task.page,width);
  if(role==="admin"){
    await tab(task.page,"Settings").click();
    await task.page.getByRole("spinbutton",{name:/Minimum attendance/}).fill("90");
    await task.page.getByRole("button",{name:"Save settings"}).click();
    await task.page.getByText("Attendance settings saved",{exact:true}).waitFor();
    assert.equal(store.read().attendanceSettings.threshold,90);
    await capture(task.page,"admin-settings");
  }
  else{
    assert.equal(await tab(task.page,"Mark attendance").count(),0);
    await tab(task.page,"History").click();
    assert.equal(await task.page.getByText("QA Learner 01",{exact:true}).count(),0);
  }
  await task.context.close();
 }
 assert.deepEqual(errors,[]);
 console.log("Attendance browser workflow, role visibility, exports, calendar and six viewport widths passed.");
}catch(error){
 console.error(error);process.exitCode=1;
}finally{
 await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);
 server.closeAllConnections();server.close();
 process.exit(process.exitCode||0);
}
