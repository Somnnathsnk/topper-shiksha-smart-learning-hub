import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import {randomBytes} from "node:crypto";
import { openStore } from "./store.mjs";
import { isoLater } from "./catalog.mjs";

export async function seed(store,{publicDemo=false}={}) {
  if(process.env.NODE_ENV==="production"&&!publicDemo)throw new Error("Development seeding is disabled in production");
  const hash=await bcrypt.hash(publicDemo?randomBytes(36).toString("base64url"):"Demo@12345",12);
  await store.change(db => {
    if(publicDemo&&db.seedVersion!=="fictional-public-v1"&&db.users.length)throw new Error("Refusing to seed an existing public demo datastore");
    if (db.users.some(user => user.id === "admin-0")) return;
    if(publicDemo)db.seedVersion="fictional-public-v1";
    for (const [role, count, names] of [
      ["admin",1,["Ananya Verma"]],["trainer",5,["Mira Rao","Arun Shah","Kavya Nair","Dev Iyer","Tara Menon"]],
      ["parent",10,["Riya Sen","Nikhil Mehta","Priya Das"]],["student",20,["Ishaan Sen","Diya Sen","Avi Mehta","Nila Mehta"]]
    ]) {
      for (let i = 0; i < count; i++) db.users.push({
        id:role+"-"+i, role, name:names[i] || (role === "student" ? "Learner " : "Guardian ") + (i+1),
        email:(i ? role+(i+1) : role)+"@example.com", hash, version:0,
        createdAt:new Date().toISOString(), ...(role === "student" ? {age:"8–12", parentId:"parent-"+Math.floor(i/2)} : {})
      });
    }
    for (const course of db.courses) {
      db.classes.push({id:"class-"+course.id, courseId:course.id,batchId:"weekend",title:"Project studio", startsAt:isoLater(3)});
      db.assignments.push({id:"assignment-"+course.id,courseId:course.id,title:"Document your first prototype",instructions:"Describe what you built, one test and one improvement."});
      db.quizzes.push({id:"quiz-"+course.id,courseId:course.id,title:"Build and reflect",minutes:5, questions:[
        {prompt:"What should you record during a test?",kind:"choice",options:["The result","Only the title","Nothing"],answer:"The result",explanation:"A record lets you compare changes between trials."},
        {prompt:"Repeating a test helps check consistency.",kind:"boolean",options:["True","False"],answer:"True",explanation:"Repeated trials show whether your results are consistent."},
        {prompt:"Describe one improvement you would make.",kind:"short",options:[],answer:"",explanation:"Your trainer will review your reasoning."}
      ]});
    }
    db.enrollments.push({id:"demo-enrollment",studentId:"student-0",courseId:"robotics",batchId:"weekend",completed:["explore"],createdAt:new Date().toISOString()});
    db.attendance.push({id:"demo-attendance",studentId:"student-0",courseId:"robotics",classId:"class-robotics",status:"present"});
    db.orders.push({id:"demo-payment",status:"paid",mode:"simulation",studentId:"student-0",payerId:"parent-0",courseId:"robotics",batchId:"weekend",amount:249900});
    db.bookings.push({id:"DEMO-WELCOME",courseId:"robotics",name:"Riya Sen",email:"parent@example.com",phone:"9000000000",age:"8–12",slot:isoLater(2),status:"Pending"});
    db.notifications.push({id:"demo-notification",courseId:"robotics",title:"Welcome to the studio",message:"Start with Explore the challenge and bring your questions to the next class."});
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await seed(await openStore()); console.log("Demo data is ready."); process.exit(0);
}
