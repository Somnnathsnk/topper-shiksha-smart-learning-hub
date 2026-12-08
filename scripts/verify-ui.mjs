import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";

const base=process.env.HUB_UI_URL||"http://localhost:3200";
const output=".data/ui-review";
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
const publicRoutes=["/","/about","/programs","/summer-camps","/schools","/contact","/privacy","/terms","/courses","/courses/robotics","/demo","/login","/register","/forgot","/reset","/missing-page-for-ui-check"];
const widths=[360,390,768,1024,1440,1920];
const consoleErrors=[];
function observe(page){
  page.on("pageerror",error=>consoleErrors.push(error.message));
  page.on("console",message=>{
    if(message.type()==="error"&&!message.text().includes("Failed to load resource"))consoleErrors.push(message.text());
  });
}
async function visit(page,route){
  const response=await page.goto(base+route,{waitUntil:"domcontentloaded",timeout:15000});
  assert(response);
  if(route.startsWith("/missing")){assert([200,404].includes(response.status()),route);await page.getByRole("heading",{name:"Page not found"}).waitFor();}
  else assert.equal(response.status(),200,route);
  await page.getByRole("heading",{level:1}).waitFor();
}
async function fits(page,label){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const layout=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
  assert(layout.document<=layout.viewport+1,"Horizontal overflow on "+label+": "+JSON.stringify(layout));
}
try{
 const publicPage=await browser.newPage({viewport:{width:1440,height:1000}});
 observe(publicPage);
 for(const route of publicRoutes){await visit(publicPage,route);await fits(publicPage,route);}
 for(const route of ["/","/courses","/courses/robotics","/login"]){
  for(const width of widths){
    await publicPage.setViewportSize({width,height:1000});
    await visit(publicPage,route);await fits(publicPage,route+" at "+width);
    if(route==="/"&&[390,1440].includes(width)){
      await publicPage.evaluate(()=>document.fonts.ready);
      await publicPage.screenshot({path:output+"/after-home-"+width+".png"});
    }
  }
 }
 await visit(publicPage,"/demo");
 await publicPage.getByRole("combobox",{name:"Course",exact:true}).selectOption("robotics");
 await publicPage.getByRole("button",{name:"Choose a time"}).click();
 await publicPage.getByRole("combobox",{name:"Learner age group"}).selectOption("8–12");
 await publicPage.getByRole("combobox",{name:"Preferred demo slot"}).selectOption({index:1});
 await publicPage.getByLabel("Guardian name").fill("Browser Verification");
 await publicPage.getByLabel("Email").fill("ui-review-"+Date.now()+"@example.org");
 await publicPage.getByLabel("Phone").fill("9876543210");
 await publicPage.getByRole("button",{name:"Confirm booking"}).click();
 await publicPage.getByRole("heading",{name:"Booking received"}).waitFor();
 await publicPage.close();
 for(const role of ["student","parent","trainer","admin"]){
   const page=await browser.newPage({viewport:{width:1440,height:1000}});
   observe(page);
   await visit(page,"/login");
   await page.getByRole("button",{name:role,exact:true}).click();
   await page.getByRole("heading",{name:/Welcome,/}).waitFor();
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:output+"/after-"+role+"-1440.png"});
   for(const width of widths){
     await page.setViewportSize({width,height:1000});
     await fits(page,role+" overview at "+width);
     if(width===390){
       await page.screenshot({path:output+"/after-"+role+"-390.png"});
       await page.getByRole("button",{name:"Open dashboard navigation"}).click();
       await page.getByRole("dialog").getByRole("button",{name:"Notifications",exact:true}).click();
       await page.getByRole("heading",{name:"Notifications",level:1}).waitFor();
       await page.getByRole("button",{name:"Open dashboard navigation"}).click();
       await page.getByRole("dialog").getByRole("button",{name:"Overview",exact:true}).click();
       await page.getByRole("heading",{name:/Welcome,/}).waitFor();
     }
   }
   await page.setViewportSize({width:1440,height:1000});
   const nav=page.getByRole("navigation",{name:"Dashboard navigation",exact:true});
   const labels=await nav.locator(".workspace-group .workspace-link").evaluateAll(buttons=>buttons.map(button=>button.getAttribute("aria-label")));
   for(const label of labels.filter(label=>label!=="Overview")){
     await nav.getByRole("button",{name:label,exact:true}).click();
     await page.getByRole("heading",{name:label==="Attendance"?"Attendance management":label,level:1,exact:true}).waitFor();
     await fits(page,role+" / "+label);
   }
   await page.getByRole("button",{name:"Search workspace"}).click();
   await page.getByRole("textbox",{name:"Search workspace"}).fill("overview");
   await page.getByRole("textbox",{name:"Search workspace"}).press("Enter");
   await page.getByRole("heading",{name:/Welcome,/}).waitFor();
   if(role==="student"){
     await page.getByRole("button",{name:"Continue learning"}).click();
     await page.getByRole("link",{name:"Download lesson notes"}).waitFor();
     const denied=await page.request.post(base+"/api/admin/trainers",{headers:{Origin:base},data:{}});
     assert.equal(denied.status(),403);
   }
   if(role==="parent"){
     const selector=page.getByRole("combobox",{name:"Learner",exact:true});
     await selector.selectOption({index:1});
     await page.getByRole("heading",{name:"Course progress"}).waitFor();
     await selector.selectOption({index:0});
   }
   await page.close();
   console.log(role+": navigation, search and six responsive widths verified");
 }
 assert.deepEqual(consoleErrors,[]);
 console.log(publicRoutes.length+" public routes, demo booking and dashboard checks passed.");
}catch(error){
 console.error(error);
 process.exitCode=1;
}finally{
 await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);
 process.exit(process.exitCode||0);
}
