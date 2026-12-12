import express from "express";
import {registerAttendance,saveAttendance,attendanceStatuses} from "./attendance.mjs";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import {rateLimit} from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import Razorpay from "razorpay";
import PDFDocument from "pdfkit";
import {createHash, createHmac, randomBytes, randomUUID, timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {categories,isoLater} from "./catalog.mjs";
import {defaultSlug,platformSlug,slugSchema} from "./tenants.mjs";
import {registerTenantRoutes} from "./tenant-routes.mjs";

const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
const str = z.string().trim().min(1).max(240);
const email = z.email().trim().toLowerCase();
const password = z.string().min(10).refine(v => Buffer.byteLength(v) <= 72,"Password must be at most 72 bytes");
const opt = (v) => typeof v === "string" ? v : "";
const requireItem = (item) => item || fail(404,"Record not found");
const stamp = () => new Date().toISOString();
const safeUser = ({id,role,name,email,age,parentId,disabled,mustChangePassword}) => ({id,role,name,email,age,parentId,disabled,mustChangePassword});
const hash = token => createHash("sha256").update(token).digest("hex");
const money = n => "INR " + (n/100).toFixed(2);
export const signatureValid = (secret,order,payment,signature) => {
  if (!/^[0-9a-f]{64}$/i.test(signature || "")) return false;
  return timingSafeEqual(createHmac("sha256",secret).update(order+"|"+payment).digest(),Buffer.from(signature,"hex"));
};
const states = ["Pending","Confirmed","Completed","Cancelled","Converted to enrollment"];
const slots = () => [1,2,3,4,5,6,7].flatMap(day=>[isoLater(day,5),isoLater(day,11)]);
const purchaseCourse = (db,id) => requireItem(db.courses.find(c=>c.id===id && c.published));
const ownsStudent = (user,student) => student?.role === "student" && (user.id===student.id || (user.role==="parent" && student.parentId===user.id));
const inCourse = (db,user,courseId) => user.role==="admin" || (user.role==="trainer" && db.courses.some(c=>c.id===courseId && c.trainerId===user.id)) ||
  (["student","parent"].includes(user.role) && db.enrollments.some(e=>e.courseId===courseId && ownsStudent(user,db.users.find(u=>u.id===e.studentId))));
const manageCourse = (db,user,courseId) => ["trainer","admin"].includes(user.role) && inCourse(db,user,courseId);
const publicCourse = course => ({...course,lessons:course.lessons.map((item,index)=>index===0?item:{id:item.id,title:item.title})});
const showQuiz = quiz => ({...quiz,questions:quiz.questions.map(({prompt,kind,options})=>({prompt,kind,options}))});
const lesson = z.object({id:str,title:str,text:z.string().trim().min(1).max(6000)});
const batch = z.object({id:str,title:str,schedule:str});
const courseSchema = z.object({
  title:str,category:z.enum(categories.map(row=>row[0])),age:str,price:z.number().int().min(0).max(1000000),duration:str,
  level:z.enum(["Beginner","Intermediate"]),trainerId:str,description:str,lessons:z.array(lesson).min(1).max(40),
  outcomes:z.array(str).min(1),batches:z.array(batch).min(1).max(20),published:z.boolean()
}).refine(data=>[data.batches,data.lessons].every(items=>new Set(items.map(item=>item.id)).size===items.length),"Lesson and batch IDs must be unique");

export function createApp(store) {
  const app=express();
  const production=process.env.NODE_ENV==="production";
  const publicDemo=process.env.PUBLIC_DEMO==="true";
  const tenantMode=typeof store.withWorkspace==="function";
  if(publicDemo&&store.read().seedVersion!=="fictional-public-v1")throw new Error("Public demo requires fictional seed data");
  const origin=process.env.WEB_ORIGIN||"http://localhost:3200";
  if(production){
    const parsed=new URL(origin);
    if(parsed.protocol!=="https:"||parsed.origin!==origin)throw new Error("WEB_ORIGIN must be an exact HTTPS origin");
  }
  const proxyHops=Number(process.env.TRUST_PROXY_HOPS||0);
  if(!Number.isInteger(proxyHops)||proxyHops<0||proxyHops>3)throw new Error("Invalid TRUST_PROXY_HOPS");
  if(proxyHops)app.set("trust proxy",proxyHops);
  if (production && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) throw new Error("JWT_SECRET must be at least 32 characters");
  const secret=process.env.JWT_SECRET || randomBytes(48).toString("hex");
  const key=process.env.RAZORPAY_KEY_ID;
  const gateway=!publicDemo && !tenantMode && key?.startsWith("rzp_test_") && process.env.RAZORPAY_KEY_SECRET ? new Razorpay({key_id:key,key_secret:process.env.RAZORPAY_KEY_SECRET}) : null;
  const cookie={httpOnly:true,sameSite:"lax",secure:production,path:"/api"};
  const api=express.Router();
  const demoBookingEdits=new Map();
  app.disable("x-powered-by");
  app.use(helmet(),cors({origin,credentials:true}),express.json({limit:"96kb"}),cookieParser());
  app.use((req,res,next)=>{
    const started=Date.now();
    res.on("finish",()=>{if(process.env.NODE_ENV!=="test") console.log(JSON.stringify({method:req.method,status:res.statusCode,ms:Date.now()-started}));});
    next();
  });
  api.use(rateLimit({windowMs:60000,limit:150,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many requests. Please try again shortly."}}));
  api.get("/health",(req,res)=>res.set("Cache-Control","no-store").json({status:"ok",tenantMode,demo:!tenantMode&&!production&&!publicDemo,publicDemo,payments:gateway?"razorpay":production||publicDemo||tenantMode?"unavailable":"simulation"}));
  api.use(async(req,res,next)=>{
    res.set("Cache-Control","no-store");
    if (["POST","PUT","PATCH","DELETE"].includes(req.method) && req.get("origin")!==origin) return next(Object.assign(new Error("Request origin rejected"),{status:403}));
    req.publicDemo=publicDemo;
    const demoBookingUpdate=req.method==="PATCH"&&/^\/admin\/bookings\/[^/]+\/?$/.test(req.path);
    if(publicDemo&&!demoBookingUpdate&&!["GET","HEAD","OPTIONS"].includes(req.method)&&!(req.method==="POST"&&["/auth/demo","/auth/logout"].includes(req.path)))return next(Object.assign(new Error("Changes are disabled in the public demo"),{status:403}));
    let claim;
    try { claim=jwt.verify(req.cookies.hub_session,secret,{algorithms:["HS256"],audience:"learning-hub"}); } catch {}
    function authenticate(){
      if(claim && (!tenantMode||claim.workspace===store.organization().id)){
        req.user=store.read().users.find(u=>u.id===claim.sub && u.version===claim.ver && !u.disabled);
        if(publicDemo&&req.user?.role==="admin"&&claim.jti)req.demoSession=claim.jti;
      }
      if(tenantMode&&store.organization().slug===platformSlug&&!req.path.startsWith("/auth/")&&!req.path.startsWith("/platform/"))
        fail(404,"Route not found");
      if(tenantMode&&req.user?.mustChangePassword&&!["/auth/change-password","/auth/logout","/auth/me","/auth/login","/auth/forgot","/auth/reset"].includes(req.path))
        fail(403,"Change your temporary password to continue");
      next();
    }
    if(!tenantMode)return authenticate();
    const selectsWorkspace=req.method==="POST"&&["/auth/login","/auth/forgot","/auth/reset"].includes(req.path);
    if(selectsWorkspace){
      const slug=slugSchema.parse(req.body?.organization||defaultSlug);
      return store.withWorkspace(slug,authenticate);
    }
    if(req.method==="POST"&&req.path==="/auth/logout"&&claim?.slug){
      res.clearCookie("hub_session",cookie);
    }
    return store.withWorkspace(claim?.slug||defaultSlug,authenticate);
  });
  const auth=(...roles)=>(req,res,next)=>{
    if (!req.user) return next(Object.assign(new Error("Sign in to continue"),{status:401}));
    if (roles.length && !roles.includes(req.user.role)) return next(Object.assign(new Error("You do not have access"),{status:403}));
    next();
  };
  const setSessionCookie=(res,user)=>{
    const scope=tenantMode?{workspace:store.organization().id,slug:store.organization().slug}:{};
    res.cookie("hub_session",jwt.sign({ver:user.version,...scope},secret,{subject:user.id,audience:"learning-hub",expiresIn:"8h",algorithm:"HS256",...(publicDemo?{jwtid:randomUUID()}:{})}),{...cookie,maxAge:28800000});
  };
  const session=(res,user)=>{
    setSessionCookie(res,user);
    res.json(safeUser(user));
  };
  const addUser=async (body,role,other={})=>{
    const digest=await bcrypt.hash(body.password,12);
    return store.change(db=>{
      if(db.users.some(u=>u.email===body.email)) fail(409,"Email already registered");
      const u={id:randomUUID(),name:body.name,email:body.email,hash:digest,role,version:0,createdAt:stamp(),...other};
      db.users.push(u); return u;
    });
  };
  const registration=z.object({name:str,email,password});
  const authLimit=rateLimit({windowMs:60000,limit:18,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many attempts. Please try again shortly."}});
  api.post("/auth/demo",authLimit,(req,res)=>{
    if(!publicDemo)fail(404,"Route not found");
    const {role}=z.object({role:z.enum(["student","parent","trainer","admin"])}).parse(req.body);
    const user=store.read().users.find(item=>item.id===role+"-0"&&item.role===role&&!item.disabled);
    if(!user)fail(503,"Demo account is unavailable");
    session(res,user);
  });
  api.post("/auth/register",authLimit,async(req,res)=>{
    if(tenantMode)fail(404,"Route not found");
    session(res,await addUser(registration.parse(req.body),"parent"));
  });
  api.post("/auth/login",authLimit,async(req,res)=>{
    const body=z.object({email,password}).parse(req.body);
    const user=store.read().users.find(u=>u.email===body.email && !u.disabled);
    const dummy="$2b$12$Ruwx1yAOV2Ub.SiHjcx83.7wKrb2TsNXIrfvfTsvj4SI0cAMsA5eW";
    if(!await bcrypt.compare(body.password,user?.hash || dummy) || !user) fail(401,"Email or password is incorrect");
    session(res,user);
  });
  api.get("/auth/me",auth(),(req,res)=>res.json(safeUser(req.user)));
  api.post("/auth/logout",auth(),async(req,res)=>{
    if(req.demoSession)demoBookingEdits.delete(req.demoSession);
    if(!publicDemo)await store.change(db=>{db.users.find(u=>u.id===req.user.id).version++;});
    res.clearCookie("hub_session",cookie).json({ok:true});
  });
  api.patch("/auth/me",auth(),async(req,res)=>{
    const {name}=z.object({name:str}).parse(req.body);
    res.json(await store.change(db=>{const u=db.users.find(u=>u.id===req.user.id);u.name=name;return safeUser(u);}));
  });
  api.post("/auth/forgot",authLimit,async(req,res)=>{
    const body=z.object({email}).parse(req.body);
    const token=randomBytes(32).toString("hex");
    const user=await store.change(db=>{
      const u=db.users.find(u=>u.email===body.email && !u.disabled);
      if(u){u.resetHash=hash(token);u.resetUntil=Date.now()+1800000;}
      return u;
    });
    const link=origin+"/reset?token="+token+(tenantMode?"&organization="+encodeURIComponent(store.organization().slug):"");
    if(user && process.env.SMTP_URL) {
      await nodemailer.createTransport(process.env.SMTP_URL).sendMail({from:process.env.SMTP_FROM||"learning@example.com",to:user.email,subject:"Reset your Smart Learning Hub password",text:link});
    }
    res.json({message:"If the account exists, reset instructions are available.",...(!production && user && !process.env.SMTP_URL?{preview:link}:{})});
  });
  api.post("/auth/reset",authLimit,async(req,res)=>{
    const body=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password}).parse(req.body);
    const digest=await bcrypt.hash(body.password,12);
    await store.change(db=>{
      const u=db.users.find(x=>x.resetHash===hash(body.token) && x.resetUntil>Date.now() && !x.disabled);
      if(!u) fail(400,"This reset link has expired or was already used");
      Object.assign(u,{hash:digest,version:u.version+1,mustChangePassword:false}); delete u.resetHash; delete u.resetUntil;
    });
    res.json({ok:true});
  });
  api.post("/auth/change-password",authLimit,auth(),async(req,res)=>{
    if(publicDemo)fail(403,"Changes are disabled in the public demo");
    const body=z.object({currentPassword:password,password}).parse(req.body);
    if(body.currentPassword===body.password)fail(400,"Choose a different password");
    if(!await bcrypt.compare(body.currentPassword,req.user.hash))fail(401,"Current password is incorrect");
    const digest=await bcrypt.hash(body.password,12);
    const user=await store.change(db=>{
      const u=requireItem(db.users.find(u=>u.id===req.user.id&&u.version===req.user.version&&!u.disabled));
      Object.assign(u,{hash:digest,version:u.version+1,mustChangePassword:false});
      delete u.resetHash; delete u.resetUntil;
      return u;
    });
    session(res,user);
  });
  api.post("/children",auth("parent"),async(req,res)=>{
    const b=registration.extend({age:str,consent:z.literal(true,"Guardian consent is required")}).parse(req.body);
    res.status(201).json(safeUser(await addUser(b,"student",{age:b.age,parentId:req.user.id,consentAt:stamp()})));
  });
  api.get("/courses",(req,res)=>{
    const q=opt(req.query.q).toLowerCase().trim(); const category=opt(req.query.category); const age=opt(req.query.age);
    const page=Math.max(1,Math.min(1000,parseInt(opt(req.query.page),10)||1));
    const all=store.read().courses.filter(c=>c.published && (!category || c.category===category) && (!age || c.age===age) && (c.title+" "+c.category+" "+c.description).toLowerCase().includes(q));
    if(req.query.sort==="price") all.sort((a,b)=>a.price-b.price);
    if(req.query.sort==="title") all.sort((a,b)=>a.title.localeCompare(b.title));
    res.json({items:all.slice((page-1)*6,page*6).map(publicCourse),total:all.length,page});
  });
  api.get("/courses/:id",(req,res)=>res.json(publicCourse(purchaseCourse(store.read(),req.params.id))));
  api.get("/demo-slots",(req,res)=>res.json(slots()));
  api.post("/demo-bookings",authLimit,async(req,res)=>{
    const b=z.object({courseId:str,name:str,email,phone:z.string().regex(/^\+?[0-9 ]{10,16}$/,"Enter a valid phone number"),age:str,slot:z.iso.datetime()}).parse(req.body);
    if(!slots().includes(b.slot)) fail(400,"Choose an available demo slot");
    const booking=await store.change(db=>{
      purchaseCourse(db,b.courseId);
      if(db.bookings.some(x=>x.email===b.email && x.courseId===b.courseId && x.slot===b.slot && x.status!=="Cancelled")) fail(409,"You already booked this slot");
      const ref={...b,id:"DEMO-"+randomBytes(5).toString("hex").toUpperCase(),status:"Pending",createdAt:stamp()};
      db.bookings.push(ref); return ref;
    });
    res.status(201).json({reference:booking.id});
  });
  api.post("/inquiries",authLimit,async(req,res)=>{
    const b=z.object({name:str,email,message:z.string().trim().min(10).max(2000),kind:z.enum(["contact","school"])}).parse(req.body);
    await store.change(db=>db.inquiries.push({...b,id:randomUUID(),createdAt:stamp(),status:"New"}));
    res.status(201).json({ok:true});
  });
  api.post("/orders",auth("student","parent"),async(req,res)=>{
    if(tenantMode)fail(503,"Online payment collection is disabled");
    const b=z.object({studentId:str,courseId:str,batchId:str}).parse(req.body);
    const order=await store.change(async db=>{
      const student=db.users.find(u=>u.id===b.studentId);
      if(!ownsStudent(req.user,student)) fail(403,"Choose a linked learner");
      const course=purchaseCourse(db,b.courseId);
      if(!course.batches.some(batch=>batch.id===b.batchId)) fail(400,"Choose an available batch");
      if(db.enrollments.some(e=>e.studentId===b.studentId && e.courseId===b.courseId)) fail(409,"Learner is already enrolled");
      const existing=db.orders.find(o=>o.studentId===b.studentId && o.courseId===b.courseId && o.status==="pending");
      if(existing){
        if(existing.payerId===req.user.id && existing.batchId===b.batchId) return existing;
        fail(409,"There is already a pending order for this learner and course");
      }
      if(!gateway && production) fail(503,"Payments are unavailable");
      const id=randomUUID(); const amount=course.price*100;
      const remote=gateway && amount ? await gateway.orders.create({amount,currency:"INR",receipt:id}) : null;
      const o={...b,id,payerId:req.user.id,amount,mode:remote?"razorpay":amount?"simulation":"free",remoteId:remote?.id,status:"pending",createdAt:stamp()};
      db.orders.push(o); return o;
    });
    res.status(201).json({...order,key:order.mode==="razorpay"?key:undefined});
  });
  api.post("/orders/:id/verify",auth("parent","student"),async(req,res)=>{
    if(tenantMode)fail(503,"Online payment collection is disabled");
    const b=z.object({paymentId:str.optional(),signature:str.optional()}).parse(req.body);
    const enrollment=await store.change(async db=>{
      const order=requireItem(db.orders.find(x=>x.id===req.params.id && x.payerId===req.user.id));
      if(order.status==="paid") return db.enrollments.find(x=>x.id===order.enrollmentId);
      if(order.status!=="pending") fail(409,"Start a new order to retry payment");
      if(order.mode==="razorpay"){
        if(!b.paymentId || !signatureValid(process.env.RAZORPAY_KEY_SECRET,order.remoteId,b.paymentId,b.signature)) fail(400,"Payment signature was rejected");
        const payment=await gateway.payments.fetch(b.paymentId);
        if(payment.status!=="captured" || payment.order_id!==order.remoteId || Number(payment.amount)!==order.amount || payment.currency!=="INR") fail(409,"Payment has not been captured");
      } else if(order.mode==="simulation" && production) fail(403,"Simulated checkout is disabled");
      const e=db.enrollments.find(x=>x.studentId===order.studentId && x.courseId===order.courseId) || {id:randomUUID(),studentId:order.studentId,courseId:order.courseId,batchId:order.batchId,completed:[],createdAt:stamp()};
      if(!db.enrollments.some(x=>x.id===e.id)) db.enrollments.push(e);
      Object.assign(order,{status:"paid",paidAt:stamp(),paymentId:b.paymentId,enrollmentId:e.id});
      return e;
    });
    res.json(enrollment);
  });
  api.post("/orders/:id/cancel",auth("parent","student"),async(req,res)=>{
    if(tenantMode)fail(503,"Online payment collection is disabled");
    await store.change(db=>{const o=requireItem(db.orders.find(x=>x.id===req.params.id && x.payerId===req.user.id));if(o.status==="pending" && o.mode!=="razorpay") o.status="cancelled";});
    res.json({ok:true});
  });
  api.get("/dashboard",auth(),(req,res)=>{
    const db=store.read(); const u=req.user; const staff=["admin","trainer"].includes(u.role);
    if(publicDemo&&u.role==="admin"&&!req.demoSession)setSessionCookie(res,u);
    const courses=db.courses.filter(c=>inCourse(db,u,c.id));
    const courseSet=new Set(courses.map(c=>c.id));
    const students=db.users.filter(s=>u.role==="admin"?s.role==="student":ownsStudent(u,s));
    const studentSet=new Set(students.map(s=>s.id));
    const visible=x=>courseSet.has(x.courseId) && (staff || !x.studentId || studentSet.has(x.studentId));
    const enrollments=db.enrollments.filter(visible);
    res.json({
      publicDemo,organization:tenantMode?store.organization():undefined,user:safeUser(u),children:students.map(safeUser),courses,enrollments,
      assignments:db.assignments.filter(visible),quizzes:db.quizzes.filter(visible).map(showQuiz),
      submissions:db.submissions.filter(visible),attempts:db.attempts.filter(a=>a.submittedAt && visible(a)),
      attendance:db.attendance.filter(visible),classes:db.classes.filter(x=>visible(x) && (staff || enrollments.some(e=>e.courseId===x.courseId && e.batchId===x.batchId))),notifications:db.notifications.filter(visible),
      payments:db.orders.filter(o=>u.role==="admin" || o.payerId===u.id),
      ...(u.role==="admin"?{users:db.users.map(safeUser),bookings:publicDemo?db.bookings.map(b=>({...b,status:demoBookingEdits.get(req.demoSession)?.get(b.id)??b.status})):db.bookings,inquiries:db.inquiries,audit:db.audit}:{}),
      ...(staff?{roster:db.users.filter(s=>enrollments.some(e=>e.studentId===s.id)).map(({id,name})=>({id,name}))}:{})
    });
  });
  api.post("/progress/:id",auth("student"),async(req,res)=>{
    const {lessonId}=z.object({lessonId:str}).parse(req.body);
    res.json(await store.change(db=>{
      const e=requireItem(db.enrollments.find(x=>x.id===req.params.id && x.studentId===req.user.id));
      const course=requireItem(db.courses.find(c=>c.id===e.courseId));
      requireItem(course.lessons.find(l=>l.id===lessonId));
      if(!e.completed.includes(lessonId)){e.completed.push(lessonId);e.lastActivity=stamp(); e.activityDates=[...new Set([...(e.activityDates||[]),e.lastActivity.slice(0,10)])];}
      return e;
    }));
  });
  api.post("/quizzes/:id/start",auth("student"),async(req,res)=>{
    const attempt=await store.change(db=>{
      const quiz=requireItem(db.quizzes.find(q=>q.id===req.params.id));
      if(!inCourse(db,req.user,quiz.courseId)) fail(403,"Enrollment required");
      const existing=db.attempts.find(a=>a.studentId===req.user.id && a.quizId===quiz.id && !a.submittedAt && Date.parse(a.deadline)>Date.now());
      if(existing) return existing;
      const a={id:randomUUID(),studentId:req.user.id,quizId:quiz.id,courseId:quiz.courseId,deadline:new Date(Date.now()+quiz.minutes*60000).toISOString()};
      db.attempts.push(a); return a;
    });
    res.status(201).json(attempt);
  });
  api.post("/attempts/:id/submit",auth("student"),async(req,res)=>{
    const {answers}=z.object({answers:z.array(z.string().max(2000)).max(20)}).parse(req.body);
    res.json(await store.change(db=>{
      const a=requireItem(db.attempts.find(x=>x.id===req.params.id && x.studentId===req.user.id));
      if(a.submittedAt) return a;
      if(Date.parse(a.deadline)<Date.now()) fail(409,"Quiz time has expired");
      const q=requireItem(db.quizzes.find(x=>x.id===a.quizId));
      if(answers.length!==q.questions.length) fail(400,"Answer each question");
      const results=q.questions.map((x,i)=>({answer:answers[i],correct:x.kind==="short"?null:answers[i]===x.answer,explanation:x.explanation}));
      Object.assign(a,{submittedAt:stamp(),results,score:results.filter(r=>r.correct).length,total:results.filter(r=>r.correct!==null).length,pending:results.some(r=>r.correct===null)});
      return a;
    }));
  });
  api.post("/assignments/:id/submit",auth("student"),async(req,res)=>{
    const {text}=z.object({text:z.string().trim().min(5).max(5000)}).parse(req.body);
    res.status(201).json(await store.change(db=>{
      const a=requireItem(db.assignments.find(x=>x.id===req.params.id));
      if(!inCourse(db,req.user,a.courseId)) fail(403,"Enrollment required");
      if(db.submissions.some(s=>s.assignmentId===a.id && s.studentId===req.user.id)) fail(409,"Assignment already submitted");
      const submission={id:randomUUID(),courseId:a.courseId,assignmentId:a.id,studentId:req.user.id,text,createdAt:stamp()};
      db.submissions.push(submission); return submission;
    }));
  });
  const pdf=(res,title,lines)=>{
    res.attachment(title.toLowerCase().replaceAll(" ","-")+".pdf").type("application/pdf");
    const doc=new PDFDocument({size:"A4",margin:55});
    doc.pipe(res); doc.fillColor("#4F46E5").fontSize(14).text(tenantMode?store.organization().name:"TOPPER SHIKSHA  /  SMART LEARNING HUB");
    doc.moveDown(2).fillColor("#0F172A").fontSize(32).text(title);
    doc.moveDown().fontSize(14); for(const line of lines) doc.text(line).moveDown(0.6);
    if(!tenantMode)doc.moveDown(2).fontSize(10).text("Independent technical demonstration");
    doc.end();
  };
  api.get("/certificates/:id",auth("parent","student"),(req,res)=>{
    const db=store.read();
    const e=requireItem(db.enrollments.find(x=>x.id===req.params.id && ownsStudent(req.user,db.users.find(u=>u.id===x.studentId))));
    const c=requireItem(db.courses.find(x=>x.id===e.courseId));
    if(!c.lessons.every(l=>e.completed.includes(l.id))) fail(409,"Complete all lessons to earn this certificate");
    pdf(res,"Certificate of Completion",[db.users.find(u=>u.id===e.studentId).name,c.title,"Reference "+e.id,"Completed "+(e.lastActivity||e.createdAt).slice(0,10)]);
  });
  api.get("/receipts/:id",auth(),(req,res)=>{
    const db=store.read();
    const o=requireItem(db.orders.find(x=>x.id===req.params.id && x.status==="paid" && (req.user.role==="admin" || x.payerId===req.user.id)));
    pdf(res,"Payment Receipt",[db.users.find(user=>user.id===o.payerId)?.name||"Account holder",money(o.amount),"Reference "+o.id,"Mode "+o.mode]);
  });
  api.get("/reports/:id",auth("parent","student"),(req,res)=>{
    const db=store.read();
    const learner=requireItem(db.users.find(u=>u.id===req.params.id && ownsStudent(req.user,u)));
    pdf(res,"Learning Progress",[learner.name,...db.enrollments.filter(x=>x.studentId===learner.id).map(e=>{
      const c=db.courses.find(x=>x.id===e.courseId);return c.title+" - "+c.lessons.filter(l=>e.completed.includes(l.id)).length+"/"+c.lessons.length+" lessons completed";
    })]);
  });
  api.post("/admin/trainers",auth("admin"),async(req,res)=>{
    if(tenantMode)fail(404,"Use workspace user management");
    res.status(201).json(safeUser(await addUser(registration.parse(req.body),"trainer")));
  });
  api.patch("/admin/users/:id",auth("admin"),async(req,res)=>{
    const {disabled}=z.object({disabled:z.boolean()}).parse(req.body);
    await store.change(db=>{
      const u=requireItem(db.users.find(x=>x.id===req.params.id && x.role!=="admin"));u.disabled=disabled;u.version++;
      if(tenantMode)db.audit.push({id:randomUUID(),actor:req.user.id,label:(disabled?"Deactivated ":"Activated ")+u.id,createdAt:stamp()});
    });
    res.json({ok:true});
  });
  api.post("/admin/courses",auth("admin"),async(req,res)=>res.status(201).json(await saveCourse(req)));
  api.put("/admin/courses/:id",auth("admin","trainer"),async(req,res)=>res.json(await saveCourse(req)));
  async function saveCourse(req){
    const b=courseSchema.parse(req.body);
    return store.change(db=>{
      const trainer=requireItem(db.users.find(u=>u.id===b.trainerId && u.role==="trainer" && !u.disabled));
      const current=req.params.id ? requireItem(db.courses.find(c=>c.id===req.params.id)) : null;
      if(req.user.role==="trainer" && (current?.trainerId!==req.user.id || b.trainerId!==req.user.id || b.price!==current.price || b.published!==current.published)) fail(403,"Course access restricted");
      if(current){
        for(const e of db.enrollments.filter(e=>e.courseId===current.id)){
          if(!b.batches.some(x=>x.id===e.batchId) || e.completed.some(id=>!b.lessons.some(l=>l.id===id))) fail(409,"Keep batches and lessons already used by learners");
        }
        Object.assign(current,b,{trainer:trainer.name});return current;
      }
      const course={...b,id:randomUUID(),trainer:trainer.name};
      db.courses.push(course);return course;
    });
  }
  api.delete("/admin/courses/:id",auth("admin"),async(req,res)=>{
    await store.change(db=>{
      const c=requireItem(db.courses.find(c=>c.id===req.params.id)); c.published=false;
    }); res.json({ok:true});
  });
  api.patch("/admin/bookings/:id",auth("admin"),async(req,res)=>{
    const {status}=z.object({status:z.enum(states)}).parse(req.body);
    if(publicDemo){
      if(!req.demoSession)fail(401,"Sign out and reopen the administrator demo to edit bookings");
      const booking=requireItem(store.read().bookings.find(b=>b.id===req.params.id));
      const edits=demoBookingEdits.get(req.demoSession)??new Map();
      edits.set(booking.id,status);
      demoBookingEdits.delete(req.demoSession);
      demoBookingEdits.set(req.demoSession,edits);
      if(demoBookingEdits.size>1000)demoBookingEdits.delete(demoBookingEdits.keys().next().value);
      return res.json({ok:true});
    }
    await store.change(db=>{
      const b=requireItem(db.bookings.find(x=>x.id===req.params.id)); b.status=status;
      db.audit.push({id:randomUUID(),actor:req.user.id,label:"Booking "+b.id+" → "+status,createdAt:stamp()});
    });res.json({ok:true});
  });
  api.patch("/admin/inquiries/:id",auth("admin"),async(req,res)=>{
    const {status}=z.object({status:z.enum(["New","Reviewed","Closed"])}).parse(req.body);
    await store.change(db=>{requireItem(db.inquiries.find(x=>x.id===req.params.id)).status=status;});res.json({ok:true});
  });
  const schemas={
    classes:z.object({courseId:str,batchId:str,title:str,startsAt:z.iso.datetime(),url:z.url().refine(value=>value.startsWith("https://")).optional()}),
    assignments:z.object({courseId:str,title:str,instructions:z.string().min(5).max(2500)}),
    quizzes:z.object({courseId:str,title:str,minutes:z.number().int().min(1).max(60),questions:z.array(z.object({prompt:str,kind:z.enum(["choice","boolean","short"]),options:z.array(str).max(8),answer:z.string().max(240),explanation:str}).refine(q=>q.kind==="short" || q.options.includes(q.answer),"Correct answer must match an option")).min(1).max(20)}),
    attendance:z.object({courseId:str,classId:str,studentId:str,status:z.enum(attendanceStatuses)}),
    notifications:z.object({courseId:str,title:str,message:z.string().trim().min(2).max(2000)})
  };
  api.post("/teaching/:resource",auth("trainer","admin"),async(req,res)=>{
    const resource=req.params.resource;
    if(!Object.hasOwn(schemas,resource)) fail(404,"Unknown resource");
    const b=schemas[resource].parse(req.body);
    res.status(201).json(await store.change(db=>{
      if(!manageCourse(db,req.user,b.courseId)) fail(403,"Course access restricted");
      const c=requireItem(db.courses.find(x=>x.id===b.courseId));
      if(resource==="classes" && !c.batches.some(x=>x.id===b.batchId)) fail(400,"Choose a valid batch");
      if(resource==="attendance"){
        const cls=requireItem(db.classes.find(x=>x.id===b.classId && x.courseId===c.id));
        const saved=saveAttendance(db,req.user,cls,[b],{legacy:true});
        return saved.records.find(record=>record.studentId===b.studentId);
      }
      const row={...b,id:randomUUID(),createdAt:stamp()};db[resource].push(row);return row;
    }));
  });
  api.patch("/teaching/:resource/:id/grade",auth("trainer","admin"),async(req,res)=>{
    const resource=req.params.resource;
    if(!["submissions","attempts"].includes(resource)) fail(404,"Unknown resource");
    const b=z.object({grade:z.number().int().min(0).max(100),feedback:str}).parse(req.body);
    res.json(await store.change(db=>{
      const row=requireItem(db[resource].find(x=>x.id===req.params.id && (resource!=="attempts" || x.submittedAt)));
      if(!manageCourse(db,req.user,row.courseId)) fail(403,"Course access restricted");
      Object.assign(row,b,{gradedAt:stamp(),pending:false});return row;
    }));
  });
  if(tenantMode)registerTenantRoutes(api,store,auth,fail,safeUser);
  registerAttendance(api,store,auth);
  app.use("/api",api);
  app.use((req,res)=>res.status(404).json({error:"Route not found"}));
  app.use((error,req,res,next)=>{
    if(res.headersSent) return next(error);
    if(error instanceof z.ZodError) return res.status(400).json({error:error.issues.map(i=>i.path.join(".")+": "+i.message).join("; ")});
    const status=error.status || 500;
    if(status>=500) console.error(JSON.stringify({event:"request.error",name:error.name,status}));
    res.status(status).json({error:status>=500?"Service temporarily unavailable":error.message});
  });
  return app;
}
