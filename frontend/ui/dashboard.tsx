"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useCallback,useEffect,useState,type FormEvent,type ReactNode} from "react";
import {Activity, Award, Bell, BookOpen, Calendar, ChartColumn, ClipboardList, Code2, CreditCard, House, Settings, Shield, UserRound, Users} from "lucide-react";
import {motion} from "framer-motion";
import {Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {toast} from "sonner";
import {api,errorText,type Row,type User} from "./api";
import {price,topics,type Course} from "./catalog";
import {AgeSelect,Busy,fieldValues} from "./flows";
import {WorkspaceShell} from "./workspace-shell";
import {WorkspaceOverview,MetricCard,metricIcons,dayKey} from "./workspace-overview";
import {Brand} from "./chrome";
import Attendance from "./attendance";
import {AccountSettings,OrganizationSettings,TenantPeople,WorkspaceForm,type Organization} from "./tenant-admin";

type Enrollment={id:string;studentId:string;courseId:string;batchId:string;completed:string[];activityDates?:string[]};
type Quiz={id:string;title:string;courseId:string;minutes:number;questions:{prompt:string;options:string[];kind:string}[]};
type Attempt=Row & {id:string;quizId:string;deadline?:string;score:number;total:number;results:{answer:string;correct:boolean|null;explanation:string}[]};
export type Data={user:User;publicDemo:boolean;organization?:Organization;children:User[];courses:Course[];enrollments:Enrollment[];classes:Row[];assignments:Row[];submissions:Row[];quizzes:Quiz[];attempts:Attempt[];attendance:Row[];notifications:Row[];payments:Row[];users?:User[];bookings?:Row[];inquiries?:Row[];audit?:Row[];roster?:{id:string;name:string}[]};
const icons={Overview:House,"My Courses":BookOpen,"Live Classes":Calendar,Assignments:ClipboardList,Quizzes:ClipboardList,Projects:Code2,"Learning Progress":Activity,Certificates:Award,Leaderboard:Award,Notifications:Bell,Profile:UserRound,Settings,Children:Users,Payments:CreditCard,Attendance:Calendar,Courses:BookOpen,Assessments:ClipboardList,People:Users,Bookings:Calendar,Inquiries:Bell,Reports:ChartColumn,Enrollments:Shield} as const;
export type Tab=keyof typeof icons;
const tabs:Record<User["role"],Tab[]>={
 student:["Overview","My Courses","Live Classes","Attendance","Assignments","Quizzes","Projects","Learning Progress","Certificates","Leaderboard","Notifications","Profile","Settings"],
 parent:["Overview","Children","My Courses","Attendance","Assignments","Quizzes","Learning Progress","Certificates","Payments","Notifications","Profile","Settings"],
 trainer:["Overview","Courses","Live Classes","Attendance","Assignments","Assessments","Notifications","Profile","Settings"],
 admin:["Overview","People","Courses","Enrollments","Bookings","Live Classes","Attendance","Assignments","Assessments","Payments","Certificates","Inquiries","Notifications","Reports","Profile","Settings"]
};
const string=(row:Row,key:string)=>String(row[key]??"");
const date=(value:string)=>value?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(value))+" IST":"";
const pct=(c:Course|undefined,e:Enrollment)=>c?.lessons.length?Math.round(100*c.lessons.filter(l=>e.completed.includes(l.id)).length/c.lessons.length):0;
const courseTitle=(data:Data,id:unknown)=>data.courses.find(c=>c.id===id)?.title||"Course";
const learner=(data:Data,id:unknown)=>(data.roster||data.children).find(s=>s.id===id)?.name||"Learner";
function List({rows,empty,render}:{rows:Row[];empty:string;render:(r:Row)=>ReactNode}){
 return <div className="panel">{rows.length?rows.map(r=><div key={r.id} className="row">{render(r)}</div>):<p>{empty}</p>}</div>;
}
function Action({path,method="POST",fields,label,done,transform}:{path:string;method?:string;fields:ReactNode;label:string;done:()=>void;transform?:(b:Record<string,FormDataEntryValue>)=>unknown}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget;const data=fieldValues(form);setBusy(true);setError("");try{await api(path,method,transform?transform(data):data);toast.success("Saved");done();}catch(err){setError(errorText(err));}finally{setBusy(false);}}
 return <form className="form" onSubmit={submit} aria-busy={busy}>{fields}{error&&<p className="error" role="alert">{error}</p>}<button disabled={busy} className="button primary">{busy?"Saving…":label}</button></form>;
}
function Text({name,label,type="text",initial}:{name:string;label:string;type?:string;initial?:string}){return <label>{label}<input name={name} type={type} defaultValue={initial} required/></label>;}
function Select({name,label,items}:{name:string;label:string;items:{id:string;title:string}[]}){return <label>{label}<select name={name} required><option value="">Select {label.toLowerCase()}</option>{items.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>;}
 function progress(c:Course|undefined,e:Enrollment){return <><div className="progress" role="progressbar" aria-label="Lesson completion" aria-valuenow={pct(c,e)}><motion.span initial={{width:0}} animate={{width:pct(c,e)+"%"}}/></div><small>{pct(c,e)}% complete</small></>;}
function Chart({data}:{data:{label:string;count:number}[]}){
 return <div className="graph"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{left:-20}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tick={{fontSize:11}}/><YAxis allowDecimals={false} tick={{fontSize:11}}/><Tooltip/><Bar name="Count" dataKey="count" fill="#6556eb" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div>;
}
function forChild(data:Data,childId:string):Data{
 const children=data.children.filter(child=>child.id===childId);
 if(!children.length)return data;
 const enrollments=data.enrollments.filter(enrollment=>enrollment.studentId===childId);
 const ids=new Set(enrollments.map(enrollment=>enrollment.courseId));
 const hasChild=(row:Row)=>row.studentId===childId;
 return {...data,children,enrollments,courses:data.courses.filter(course=>ids.has(course.id)),
  classes:data.classes.filter(row=>enrollments.some(enrollment=>enrollment.courseId===row.courseId&&enrollment.batchId===row.batchId)),
  assignments:data.assignments.filter(row=>ids.has(String(row.courseId))),quizzes:data.quizzes.filter(row=>ids.has(row.courseId)),
  notifications:data.notifications.filter(row=>ids.has(String(row.courseId))),submissions:data.submissions.filter(hasChild),
  attempts:data.attempts.filter(hasChild),attendance:data.attendance.filter(hasChild),payments:data.payments.filter(hasChild)};
}
export default function Dashboard(){
 const [state,setState]=useState<Data>(),[error,setError]=useState(""),[tab,setTab]=useState<Tab>("Overview"),[childId,setChildId]=useState(""),[classDay,setClassDay]=useState(""),[attendanceSession,setAttendanceSession]=useState<string>(),[enrollmentId,setEnrollment]=useState(""),[lessonId,setLesson]=useState(""),[busy,setBusy]=useState(false);
 const router=useRouter();
 const [today]=useState(()=>Date.now());
 const refresh=useCallback(()=>{api<Data>("/dashboard").then(value=>{setState(value);setError("");}).catch(e=>{setState(undefined);setError(errorText(e));});},[]);
 useEffect(()=>{refresh();},[refresh]);
 if(!state)return <section className="workspace-signin wrap narrow section"><Brand/>{error?<div className="panel"><h1>Open your workspace</h1><p role="alert">{error}</p><div className="actions"><Link className="button primary" href="/login">Log in</Link><button className="button secondary" onClick={refresh}>Try again</button></div></div>:<Busy/>}</section>;
 const data=state.user.role==="parent"?forChild(state,childId):state,u=data.user,staff=u.role==="trainer"||u.role==="admin",admin=u.role==="admin",student=u.role==="student";
 const enroll=data.enrollments.find(e=>e.id===enrollmentId),c=data.courses.find(x=>x.id===enroll?.courseId);
 const current=c?.lessons.find(l=>l.id===lessonId)||c?.lessons[0];
 const switchTab=(next:Tab)=>{setTab(next);setEnrollment("");setLesson("");setClassDay("");setAttendanceSession(undefined);};
 const done=()=>refresh();
 const logout=async()=>{try{await api("/auth/logout","POST",{});router.push("/login");}catch(e){toast.error(errorText(e));}};
 const stats=admin?[["Students",data.users?.filter(x=>x.role==="student").length],["Parents",data.users?.filter(x=>x.role==="parent").length],["Trainers",data.users?.filter(x=>x.role==="trainer").length],["Active courses",data.courses.filter(x=>x.published).length],["Enrollments",data.enrollments.length],["Revenue",price(data.payments.filter(p=>p.status==="paid").reduce((sum,p)=>sum+Number(p.amount),0)/100)],["Demo conversions",data.bookings?.filter(b=>b.status==="Converted to enrollment").length]]:
 [["Courses",data.courses.length],["Enrollments",data.enrollments.length],["Lessons complete",data.enrollments.reduce((sum,e)=>sum+e.completed.length,0)],["Quiz attempts",data.attempts.length]];
 const metricTabs:Tab[]=admin?["People","People","People","Courses","Enrollments","Payments","Bookings"]:staff?["Courses","Courses","Assessments","Assessments"]:["My Courses","My Courses","Learning Progress","Quizzes"];
 const weekly=Array.from({length:7},(_,i)=>{const d=new Date(today-(6-i)*86400000);return {label:d.toLocaleDateString("en-IN",{weekday:"short"}),count:data.enrollments.filter(e=>e.activityDates?.includes(d.toISOString().slice(0,10))).length};});
 const run=async(path:string,method:string,b:unknown)=>{setBusy(true);try{await api(path,method,b);done();toast.success("Saved");}catch(e){toast.error(errorText(e));}finally{setBusy(false);}};
 let content:ReactNode;
 if(tab==="Overview")content=<>{admin&&data.organization&&<Onboarding data={data} go={switchTab}/>}<WorkspaceOverview data={data} today={today} go={switchTab} openDate={day=>{switchTab("Live Classes");setClassDay(day);}} continueCourse={id=>{switchTab("My Courses");setEnrollment(id);}} metrics={stats.map(([label,value],index)=><MetricCard key={String(label)} label={String(label)} value={value??0} icon={metricIcons[index%metricIcons.length]} tone={["lilac","mint","blue","peach"][index%4]} onClick={()=>switchTab(metricTabs[index])}/>)} chart={<Chart data={staff?data.courses.slice(0,8).map(x=>({label:x.category.split(" ")[0],count:data.enrollments.filter(e=>e.courseId===x.id).length})):weekly}/>}/></>;
 else if(tab==="My Courses"&&student&&enroll&&c&&current)content=<div className="split"><div className="panel stack"><h3>{current.title}</h3><p>{current.text}</p><a download={current.id+".txt"} href={"data:text/plain;charset=utf-8,"+encodeURIComponent(current.text)} className="link">Download lesson notes</a><button disabled={busy||enroll.completed.includes(current.id)} className="button primary" onClick={()=>run("/progress/"+enroll.id,"POST",{lessonId:current.id})}>{enroll.completed.includes(current.id)?"Lesson complete":"Mark lesson complete"}</button></div><div className="panel stack"><h3>{c.title}</h3>{progress(c,enroll)}{c.lessons.map(l=><button key={l.id} aria-pressed={l.id===current.id} className="button secondary" onClick={()=>setLesson(l.id)}>{l.title}</button>)}<button className="button secondary" onClick={()=>setEnrollment("")}>Back to courses</button></div></div>;
 else if(tab==="My Courses"||tab==="Learning Progress"||tab==="Enrollments")content=<>{tab==="Enrollments"&&admin&&data.organization&&<EnrollStudent data={data} saved={done}/>}<div className="actions"><Link href="/courses" className="button primary">Browse courses</Link>{!staff&&data.children.map(x=><a key={x.id} className="button secondary" href={"/api/reports/"+x.id}>Download report · {x.name}</a>)}</div>{data.enrollments.length?data.enrollments.map(e=>{const course=data.courses.find(x=>x.id===e.courseId);return <article className="panel" key={e.id}><h3>{course?.title}</h3><p>{learner(data,e.studentId)} · {e.batchId}</p>{progress(course,e)}{student&&<button className="button secondary" onClick={()=>{setTab("My Courses");setEnrollment(e.id);setLesson("");}}>Open course player</button>}</article>;}):<p className="panel">Enroll in a course to start tracking progress.</p>}</>;
 else if(tab==="Children")content=<><div className="panel"><h3>Add a learner</h3><Action path="/children" label="Add child profile" done={done} transform={x=>({...x,consent:x.consent==="on"})} fields={<><Text name="name" label="Learner display name"/><Text name="email" type="email" label="Learner sign-in email"/><Text name="password" type="password" label="Initial password (10 characters minimum)"/><label>Age group<AgeSelect/></label><label><span><input type="checkbox" name="consent" required/> I am their guardian and consent to creating this learner profile.</span></label></>}/></div><div className="panel">{data.children.map(x=><div key={x.id} className="row"><strong>{x.name}</strong><span>Ages {x.age}</span><Link className="link" href={"/courses?age="+encodeURIComponent(x.age||"")}>Browse courses</Link></div>)}</div></>;
 else if(tab==="Assignments")content=<>{staff&&<Teaching mode="assignments" data={data} done={done}/>}<div className="panel stack">{data.assignments.length?data.assignments.map(a=><article key={a.id}><h3>{string(a,"title")}</h3><p>{string(a,"instructions")}</p>{student&&!data.submissions.some(s=>s.assignmentId===a.id)&&<Action path={"/assignments/"+a.id+"/submit"} label="Submit assignment" done={done} fields={<label>Your project notes<textarea name="text" minLength={5} required/></label>}/>}</article>):<p>Assignments will appear here after a trainer publishes them.</p>}</div><Grades rows={data.submissions} type="submissions" staff={staff} data={data} done={done}/></>;
 else if(tab==="Quizzes"||tab==="Assessments")content=<>{staff&&<Teaching mode="quizzes" data={data} done={done}/>}<div className="panel stack">{data.quizzes.length?data.quizzes.map(q=><div key={q.id}>{student?<QuizPlayer q={q} done={done}/>:<h3>{q.title}</h3>}</div>):<p>Your published quizzes will appear here.</p>}</div><Grades rows={data.attempts} type="attempts" staff={staff} data={data} done={done}/></>;
 else if(tab==="Live Classes")content=<>{staff&&<Teaching mode="classes" data={data} done={done}/>}{classDay&&<div className="group"><span className="pill">Classes on {classDay} IST</span><button className="button secondary" onClick={()=>setClassDay("")}>Show all classes</button></div>}<List rows={classDay?data.classes.filter(row=>row.startsAt&&dayKey(new Date(String(row.startsAt)))===classDay):data.classes} empty="No classes have been scheduled for this view." render={x=><><div><strong>{string(x,"title")}</strong><div className="muted">{courseTitle(data,x.courseId)} · {date(string(x,"startsAt"))}</div></div><div className="actions">{string(x,"url")&&<a href={string(x,"url")} target="_blank" rel="noreferrer" className="button primary">Join class</a>}{staff&&x.status!=="cancelled"&&x.status!=="holiday"&&<button className="button secondary" onClick={()=>{switchTab("Attendance");setAttendanceSession(x.id);}}>Mark attendance</button>}</div></>}/></>;
 else if(tab==="Attendance")content=<Attendance childId={childId} initialSession={attendanceSession} refreshDashboard={refresh}/>;
 else if(tab==="Notifications")content=<>{staff&&<Teaching mode="notifications" data={data} done={done}/>}<List rows={data.notifications} empty="You’re all caught up." render={x=><div><strong>{string(x,"title")}</strong><p>{string(x,"message")}</p></div>}/></>;
 else if(tab==="Payments")content=<>
  {admin&&data.organization&&<div className="panel"><h3>Create a fee invoice</h3><WorkspaceForm path="/admin/invoices" label="Create invoice" saved={done}>
   <Select name="enrollmentId" label="Enrollment" items={data.enrollments.map(e=>({id:e.id,title:learner(data,e.studentId)+" · "+courseTitle(data,e.courseId)+" · "+e.batchId}))}/>
  </WorkspaceForm></div>}
  <List rows={data.payments} empty="No invoices or payments yet." render={x=><div className="stack">
   <div><strong>{courseTitle(data,x.courseId)} · {price(Number(x.amount)/100)}</strong><div className="muted">{string(x,"status")} · {string(x,"mode")}</div></div>
   {x.status==="paid"&&<a href={"/api/receipts/"+x.id} className="link">Download receipt</a>}
   {admin&&data.organization&&x.mode==="manual"&&["paid","pending"].includes(string(x,"status"))&&<details><summary>Update invoice</summary>
    <WorkspaceForm path={"/admin/invoices/"+x.id} method="PATCH" label="Save invoice update" saved={done}>
     <label>Status<select name="status">{x.status==="paid"?<option value="refunded">Record refund</option>:<><option value="paid">Record payment</option><option value="cancelled">Void invoice</option></>}</select></label>
     <Text name="reference" label="Reference or reason"/>
    </WorkspaceForm>
   </details>}
  </div>}/>
 </>;
 else if(tab==="Certificates")content=<div className="panel">{data.enrollments.filter(e=>pct(data.courses.find(course=>course.id===e.courseId),e)===100).map(e=><div className="row" key={e.id}><strong>{courseTitle(data,e.courseId)} · {learner(data,e.studentId)}</strong>{!staff&&<a className="link" href={"/api/certificates/"+e.id}>Download certificate</a>}</div>)}<p>Certificates become available after every lesson is complete.</p></div>;
 else if(tab==="Projects")content=<Playground/>;
 else if(tab==="Leaderboard")content=<div className="panel"><h3>Your achievements</h3><p>Private progress for your learner account.</p><div className="group"><span className="pill">{data.enrollments.reduce((n,e)=>n+e.completed.length*20,0)} XP</span>{data.enrollments.some(e=>e.completed.length>0)&&<span className="pill">First lesson</span>}{data.enrollments.some(e=>pct(data.courses.find(x=>x.id===e.courseId),e)===100)&&<span className="pill">Course finisher</span>}</div></div>;
 else if(tab==="Profile")content=<div className="panel"><p>{u.email} · {u.role}</p><Action path="/auth/me" method="PATCH" done={done} label="Save profile" fields={<Text name="name" label="Display name" initial={u.name}/>}/></div>;
 else if(tab==="Settings")content=<>{admin&&data.organization&&<OrganizationSettings organization={data.organization} saved={done}/>}<div className="panel stack">{!data.publicDemo&&<Link className="link" href="/change-password">Change password</Link>}<button className="button secondary" onClick={logout}>Log out</button></div></>;
 else if(tab==="Courses")content=<CourseAdmin data={data} done={done}/>;
 else if(tab==="People")content=<People data={data} done={done}/>;
 else if(tab==="Bookings"||tab==="Inquiries")content=<StatusTable rows={tab==="Bookings"?data.bookings||[]:data.inquiries||[]} booking={tab==="Bookings"} publicDemo={data.publicDemo} done={done}/>;
 else content=<div className="panel"><h3>Enrollment report</h3><Chart data={data.courses.map(c=>({label:c.category.split(" ")[0],count:data.enrollments.filter(e=>e.courseId===c.id).length}))}/><a className="button secondary" download="enrollments.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("Enrollment ID,Course ID,Batch ID,Lessons completed\n"+data.enrollments.map(x=>[x.id,x.courseId,x.batchId,x.completed.length].join(",")).join("\n"))}>Download enrollment report</a></div>;
 return <WorkspaceShell user={u} items={tabs[u.role].map(label=>({label,icon:icons[label]}))} active={tab} onChange={switchTab} logout={logout} notifications={data.notifications}><section className="dash-main stack" key={tab}>{(tab!=="Overview"||u.role==="parent")&&<div className="workspace-page-title">{tab!=="Overview"&&tab!=="Attendance"&&<h1>{tab}</h1>}{u.role==="parent"&&<label className="field learner-switch">Learner<select value={childId} onChange={event=>setChildId(event.target.value)}><option value="">All learners</option>{state.children.map(child=><option key={child.id} value={child.id}>{child.name}</option>)}</select></label>}</div>}{content}</section></WorkspaceShell>;
}
function Playground(){
 const [code,setCode]=useState('<h1>Hello, maker!</h1>\n<style>h1 { color: rebeccapurple; }</style>'),[preview,setPreview]=useState("");
 const policy="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'\">";
 return <div className="panel stack"><h3>HTML, CSS and JavaScript playground</h3><label className="field">Project code<textarea rows={9} value={code} onChange={e=>setCode(e.target.value)}/></label><button className="button primary" onClick={()=>setPreview(policy+code)}>Run preview</button><iframe className="frame" title="Isolated playground output" sandbox="allow-scripts" srcDoc={preview}/></div>;
}
function QuizPlayer({q,done}:{q:Quiz;done:()=>void}){
 const [attempt,setAttempt]=useState<Attempt>(),[result,setResult]=useState<Attempt>(),[seconds,setSeconds]=useState<number>(),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!attempt?.deadline||result)return;const deadline=attempt.deadline;const tick=()=>setSeconds(Math.max(0,Math.ceil((Date.parse(deadline)-Date.now())/1000)));tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[attempt,result]);
 async function start(){setBusy(true);try{setResult(undefined);setAttempt(await api<Attempt>("/quizzes/"+q.id+"/start","POST",{}));}catch(e){toast.error(errorText(e));}finally{setBusy(false);}}
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);const fields=fieldValues(e.currentTarget);try{setResult(await api<Attempt>("/attempts/"+attempt?.id+"/submit","POST",{answers:q.questions.map((_,i)=>String(fields["q"+i]||""))}));done();}catch(err){toast.error(errorText(err));}finally{setBusy(false);}}
 return <details><summary>{q.title} · {q.minutes} min</summary>{result?<div className="stack"><p>Objective score {result.score}/{result.total}</p>{result.results.map((r,i)=><p key={i}>{r.correct===null?"Trainer review pending":r.correct?"Correct":"Incorrect"} · {r.explanation}</p>)}<button className="button secondary" disabled={busy} onClick={start}>Try again</button></div>:attempt?<form className="form" onSubmit={submit}><p className="timing">{seconds??0} seconds remaining</p>{q.questions.map((x,i)=><fieldset className="stack" key={i}><legend>{x.prompt}</legend>{x.kind==="short"?<textarea required maxLength={2000} name={"q"+i}/>:x.options.map(o=><label key={o}><span><input type="radio" required className="!w-auto" name={"q"+i} value={o}/> {o}</span></label>)}</fieldset>)}{seconds===0?<button type="button" disabled={busy} className="button secondary" onClick={start}>Restart quiz</button>:<button disabled={busy} className="button primary">Submit quiz</button>}</form>:<button className="button primary" disabled={busy} onClick={start}>Start quiz</button>}</details>;
}
function Grades({rows,type,staff,data,done}:{rows:Row[];type:"attempts"|"submissions";staff:boolean;data:Data;done:()=>void}){
 return <div className="panel stack"><h3>{type==="attempts"?"Attempt history":"Submissions"}</h3>{!rows.length&&<p>Results will appear here after submission.</p>}{rows.map(r=><details key={r.id}><summary>{learner(data,r.studentId)} · {courseTitle(data,r.courseId)}{r.grade!==undefined?" · "+r.grade+"%":r.score!==undefined?" · "+r.score+"/"+r.total:""}</summary>{r.text? <p>{string(r,"text")}</p>:null}{Array.isArray(r.results)&&r.results.map((item,i)=><p key={i}>{String(item.answer)} · {String(item.explanation)}</p>)}{r.feedback?<p>{string(r,"feedback")}</p>:null}{staff&&<Action path={"/teaching/"+type+"/"+r.id+"/grade"} method="PATCH" done={done} label="Save grade" transform={x=>({...x,grade:Number(x.grade)})} fields={<><Text name="grade" type="number" label="Grade out of 100"/><Text name="feedback" label="Feedback"/></>}/>}</details>)}</div>;
}
function Teaching({mode,data,done}:{mode:"assignments"|"classes"|"quizzes"|"notifications";data:Data;done:()=>void}){
 const [courseId,setCourse]=useState("");
 const c=data.courses.find(x=>x.id===courseId);
 const [kind,setKind]=useState("choice");
 const title={assignments:"Create assignment",classes:"Schedule class",quizzes:"Create quiz",notifications:"Send course notification"}[mode];
 const transform=(x:Record<string,FormDataEntryValue>)=>{
  if(mode==="classes")return {...x,startsAt:new Date(String(x.startsAt)).toISOString(),url:x.url||undefined};
  if(mode==="quizzes")return {courseId:x.courseId,title:x.title,minutes:Number(x.minutes),questions:[{kind, prompt:x.prompt,options:kind==="short"?[]:kind==="boolean"?["True","False"]:String(x.options).split(",").map(s=>s.trim()).filter(Boolean),answer:kind==="short"?"":x.answer,explanation:x.explanation}]};
  return x;
 };
 return <div className="panel"><h3>{title}</h3><Action path={"/teaching/"+mode} done={done} label={title} transform={transform} fields={<><label>Course<select name="courseId" required value={courseId} onChange={e=>{setCourse(e.target.value);}}><option value="">Select course</option>{data.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label><Text name="title" label="Title"/>{mode==="classes"&&<><Select name="batchId" label="Batch" items={c?.batches||[]}/><Text name="startsAt" type="datetime-local" label="Start time (your local time)"/><label>Meeting URL (optional)<input type="url" name="url"/></label></>}{mode==="assignments"&&<label>Instructions<textarea minLength={5} required name="instructions"/></label>}{mode==="notifications"&&<label>Message<textarea minLength={2} required name="message"/></label>}{mode==="quizzes"&&<><Text type="number" name="minutes" label="Minutes"/><label>Question type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="choice">Multiple choice</option><option value="boolean">True or false</option><option value="short">Short answer</option></select></label><Text name="prompt" label="Question"/>{kind==="choice"&&<Text name="options" label="Options (comma-separated)"/>}{kind!=="short"&&<Text name="answer" label="Correct answer"/>}<Text name="explanation" label="Explanation"/></>}</>}/></div>;
}
const sampleCourse={title:"",category:"Robotics",age:"8–12",price:2499,duration:"4 weeks",level:"Beginner",trainerId:"",description:"",lessons:[{id:"intro",title:"Introduction",text:"Introduce the project and describe the first task."}],batches:[{id:"weekend",title:"Weekend studio",schedule:"Saturday · 11:00 AM IST"}],outcomes:["Build and test a prototype"],published:true};
function CourseAdmin({data,done}:{data:Data;done:()=>void}){
 const [edit,setEdit]=useState<Course|null>(),[query,setQuery]=useState("");
 const isAdmin=data.user.role==="admin";
 return <><div className="panel stack"><div className="actions"><input aria-label="Search managed courses" placeholder="Search courses" value={query} onChange={e=>setQuery(e.target.value)}/>{isAdmin&&<button className="button primary" onClick={()=>setEdit(null)}>Create course</button>}</div>{data.courses.filter(c=>c.title.toLowerCase().includes(query.toLowerCase())).map(c=><div className="row" key={c.id}><strong>{c.title}</strong><div className="actions"><span className="pill">{c.published?"Published":"Archived"}</span><button className="button secondary" onClick={()=>setEdit(c)}>Edit course</button>{isAdmin&&c.published&&<button className="button secondary" onClick={async()=>{if(!confirm("Archive this course? Existing learners will keep access."))return;try{await api("/admin/courses/"+c.id,"DELETE",{});done();toast.success("Course archived");}catch(e){toast.error(errorText(e));}}}>Archive</button>}</div></div>)}</div>{edit!==undefined&&<div className="panel"><h3>{edit?"Edit "+edit.title:"Create course"}</h3><Action key={edit?.id||"new"} path={"/admin/courses"+(edit?"/"+edit.id:"")} method={edit?"PUT":"POST"} label="Save course" done={()=>{done();setEdit(undefined);}} transform={b=>{
  const original=edit||sampleCourse;
  try{return {...original,title:b.title,category:b.category,age:b.age,duration:b.duration,level:b.level,description:b.description,
    price:isAdmin?Number(b.price):original.price,trainerId:isAdmin?b.trainerId:original.trainerId,published:isAdmin?b.published==="on":original.published,
    outcomes:String(b.outcomes).split("\n").map(x=>x.trim()).filter(Boolean),lessons:JSON.parse(String(b.lessons)),batches:JSON.parse(String(b.batches))};}
  catch{throw new Error("Enter valid JSON for the lessons and batches.");}
 }} fields={<><div className="table-toolbar"><Text name="title" label="Course title" initial={edit?.title}/><label>Category<select name="category" defaultValue={edit?.category||sampleCourse.category}>{topics.map(([label])=><option key={label}>{label}</option>)}</select></label><Text name="age" label="Age group" initial={edit?.age||sampleCourse.age}/><Text name="duration" label="Duration" initial={edit?.duration||sampleCourse.duration}/><label>Level<select name="level" defaultValue={edit?.level||sampleCourse.level}><option>Beginner</option><option>Intermediate</option></select></label>{isAdmin&&<><Text name="price" label="Price in INR" type="number" initial={String(edit?.price??sampleCourse.price)}/><label>Trainer<select name="trainerId" defaultValue={edit?.trainerId||""} required><option value="">Select trainer</option>{data.users?.filter(user=>user.role==="trainer"&&!user.disabled).map(user=><option key={user.id} value={user.id}>{user.name}</option>)}</select></label><label><span><input name="published" type="checkbox" defaultChecked={edit?.published??true}/> Published</span></label></>}</div><label>Description<textarea name="description" required defaultValue={edit?.description}/></label><label>Learning outcomes<textarea name="outcomes" required defaultValue={(edit||sampleCourse).outcomes.join("\n")}/><small className="field-help">Enter one outcome per line.</small></label><details><summary>Lessons and batches</summary><label>Lessons JSON<textarea name="lessons" rows={9} required defaultValue={JSON.stringify((edit||sampleCourse).lessons,null,2)}/></label><label>Batches JSON<textarea name="batches" rows={5} required defaultValue={JSON.stringify((edit||sampleCourse).batches,null,2)}/></label></details></>}/></div>}</>;
}
function Onboarding({data,go}:{data:Data;go:(tab:Tab)=>void}){
 const steps=[
  {title:"Add organization contact details",tab:"Settings",done:Boolean(data.organization?.email)},
  {title:"Add a trainer",tab:"People",done:data.users?.some(user=>user.role==="trainer"&&!user.disabled)},
  {title:"Create a course and batch",tab:"Courses",done:data.courses.some(course=>course.batches.length>0)},
  {title:"Enroll a student",tab:"Enrollments",done:data.enrollments.length>0},
  {title:"Schedule a class",tab:"Live Classes",done:data.classes.length>0},
  {title:"Mark attendance",tab:"Attendance",done:data.attendance.length>0}
 ] as const;
 if(steps.every(step=>step.done))return null;
 return <section className="panel stack"><h2>Set up {data.organization?.name}</h2><ul>{steps.map(step=><li key={step.title}>
  {step.done?<span>{step.title} · Complete</span>:<button className="button secondary" onClick={()=>go(step.tab)}>{step.title}</button>}
 </li>)}</ul></section>;
}
function EnrollStudent({data,saved}:{data:Data;saved:()=>void}){
 const [courseId,setCourseId]=useState("");
 const course=data.courses.find(item=>item.id===courseId);
 return <div className="panel"><h3>Enroll a student</h3><WorkspaceForm path="/admin/enrollments" label="Enroll student" saved={saved}>
  <Select name="studentId" label="Student" items={(data.users||[]).filter(u=>u.role==="student"&&!u.disabled).map(u=>({id:u.id,title:u.name}))}/>
  <label>Course<select name="courseId" required value={courseId} onChange={event=>setCourseId(event.target.value)}>
   <option value="">Select course</option>{data.courses.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
  </select></label>
  <Select key={courseId} name="batchId" label="Batch" items={course?.batches||[]}/>
 </WorkspaceForm></div>;
}
function People({data,done}:{data:Data;done:()=>void}){
 const [query,setQuery]=useState(""),[role,setRole]=useState(""),[page,setPage]=useState(1);
 const users=(data.users||[]).filter(x=>(!role||x.role===role)&&(x.name+" "+x.email).toLowerCase().includes(query.toLowerCase()));
 return <>{data.organization?<TenantPeople users={data.users||[]} saved={done}/>:<div className="panel"><h3>Create trainer account</h3><Action path="/admin/trainers" label="Create trainer" done={done} fields={<><Text name="name" label="Trainer name"/><Text name="email" label="Email" type="email"/><Text name="password" label="Initial password (10 characters minimum)" type="password"/></>}/></div>}<div className="panel stack"><div className="actions"><input aria-label="Search people" placeholder="Search names and emails" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/><select aria-label="Filter role" value={role} onChange={e=>{setRole(e.target.value);setPage(1);}}><option value="">All roles</option>{["student","parent","trainer","admin"].map(x=><option key={x}>{x}</option>)}</select></div>{users.slice((page-1)*8,page*8).map(x=><div className="row" key={x.id}><div><strong>{x.name}</strong><p>{x.email}</p></div><div className="group"><span className="pill">{x.role}</span>{data.organization&&x.role!=="admin"&&<AccountSettings user={x} saved={done}/>} {x.role!=="admin"&&<button className="button secondary" onClick={async()=>{if(!confirm(x.disabled?"Restore this account?":"Disable this account and sign it out?"))return;try{await api("/admin/users/"+x.id,"PATCH",{disabled:!x.disabled});done();toast.success("Account updated");}catch(e){toast.error(errorText(e));}}}>{x.disabled?"Restore":"Disable"}</button>}</div></div>)}<div className="actions"><button className="button secondary" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button className="button secondary" disabled={page*8>=users.length} onClick={()=>setPage(page+1)}>Next</button></div></div></>;
}
function StatusTable({rows,booking,publicDemo,done}:{rows:Row[];booking:boolean;publicDemo:boolean;done:()=>void}){
 const [search,setSearch]=useState("");
 const items=booking?["Pending","Confirmed","Completed","Cancelled","Converted to enrollment"]:["New","Reviewed","Closed"];
 return <div className="panel stack">{publicDemo&&<p>{booking?"Booking changes apply to this demo session.":"Statuses are read-only in the public demo."}</p>}<input aria-label="Search records" placeholder="Search by name or email" value={search} onChange={e=>setSearch(e.target.value)}/>{rows.filter(x=>(string(x,"name")+" "+string(x,"email")).toLowerCase().includes(search.toLowerCase())).map(x=><details key={x.id}><summary>{string(x,"name")} · {string(x,"status")} · {booking?x.id:string(x,"kind")}</summary><p>{string(x,"email")} · {booking?date(string(x,"slot")):string(x,"message")}</p>{(booking||!publicDemo)&&<Action path={"/admin/"+(booking?"bookings":"inquiries")+"/"+x.id} method="PATCH" label="Update status" done={done} fields={<label>Status<select name="status" key={string(x,"status")} defaultValue={string(x,"status")}>{items.map(s=><option key={s}>{s}</option>)}</select></label>}/>}</details>)}{!rows.length&&<p>New requests will appear here.</p>}</div>;
}
