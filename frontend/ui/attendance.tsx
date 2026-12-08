"use client";
import {useCallback,useEffect,useState} from "react";
import {Activity,ArrowDownToLine,CalendarCheck,CalendarDays,Check,Clock3,ClipboardList,Layers3,Plus,ShieldCheck,UserRound,Users,X} from "lucide-react";
import {toast} from "sonner";
import {api,errorText} from "./api";
import {Busy} from "./flows";
import {AttendanceMarking} from "./attendance-marking";
import {AttendanceCalendar,AttendanceFilters,AttendanceWidget,BatchMatrix,Comparisons,Distribution,History,LearnerProfile,Report,SessionList,Trend,filterSessions,initialFilters} from "./attendance-views";
import {attendanceEntries,dateText,downloadAttendance,labels,learnerName,percentage,summarize,timestampInIndia,todayIndia,type AttendanceData} from "./attendance-data";

type View="Overview"|"Mark attendance"|"Daily"|"Calendar"|"Learners"|"Batches"|"History"|"Reports"|"Settings";
export default function Attendance({childId="",initialSession,refreshDashboard}:{childId?:string;initialSession?:string;refreshDashboard?:()=>void}){
 const [data,setData]=useState<AttendanceData>(),[error,setError]=useState("");
 const [today]=useState(()=>todayIndia());
 const [view,setView]=useState<View>(initialSession?"Mark attendance":"Overview");
 const [selectedSession,setSelectedSession]=useState(initialSession);
 const [filters,setFilters]=useState(initialFilters);
 const [daily,setDaily]=useState(today);
 const load=useCallback(async()=>{const value=await api<AttendanceData>("/attendance");setData(value);setError("");},[]);
 useEffect(()=>{
  let active=true;
  api<AttendanceData>("/attendance").then(value=>{if(active)setData(value);}).catch(error=>{if(active)setError(errorText(error));});
  return()=>{active=false;};
 },[]);
 if(!data)return <section className="attendance stack"><h1>Attendance management</h1>{error?<div className="panel attendance-error" role="alert"><p>{error}</p><button className="button primary" onClick={()=>load().catch(error=>setError(errorText(error)))}>Retry loading attendance</button></div>:<><Busy/><Busy/></>}</section>;
 const current={...filters,student:childId||filters.student};
 const scoped=childId?{...data,roster:data.roster.filter(item=>item.id===childId)}:data;
 const sessions=filterSessions(data,current);
 const entries=attendanceEntries(sessions,current.student);
 const todaySessions=filterSessions(data,{...current,from:today,to:today});
 const todayStats=summarize(attendanceEntries(todaySessions,current.student));
 const overall=summarize(entries);
 const sections:View[]=["Overview",...(data.canMark?["Mark attendance" as const]:[]),"Daily","Calendar","Learners","Batches","History","Reports",...(data.canConfigure?["Settings" as const]:[])];
 const openMark=(id?:string)=>{setSelectedSession(id);setView("Mark attendance");};
 const allowedMark=data.canMark?openMark:undefined;
 const note="Present and late count as attended. Excused leave and unmarked sessions are excluded from the rate.";
 const review=async()=>{await load();refreshDashboard?.();};
 const learner=current.student||scoped.roster[0]?.id||"";
 const attention=data.threshold===null?[]:scoped.roster.flatMap(item=>{
   if(current.student&&item.id!==current.student)return [];
   const score=summarize(entries.filter(entry=>entry.studentId===item.id)).rate;
   return score!==null&&score<data.threshold!?[{...item,score}]:[];
 });
 const batchKeys=new Set(data.enrollments.filter(item=>(!current.student||item.studentId===current.student)&&(!current.course||item.courseId===current.course)&&(!current.batch||item.batchId===current.batch)&&(!current.trainer||data.courses.some(course=>course.id===item.courseId&&course.trainer===current.trainer))).map(item=>JSON.stringify([item.courseId,item.batchId])));
 const scopedLearners=new Set(data.enrollments.filter(item=>batchKeys.has(JSON.stringify([item.courseId,item.batchId]))&&(!current.student||item.studentId===current.student)).map(item=>item.studentId));
 const cards=[
  {label:"Total learners",value:scopedLearners.size,description:"Learners in the selected courses and batches",icon:Users,target:"Learners" as const,tone:"blue"},
  {label:"Present today",value:todayStats.present,description:"Recorded as present",icon:Check,target:"Daily" as const,tone:"mint"},
  {label:"Absent today",value:todayStats.absent,description:"Recorded as absent",icon:X,target:"Daily" as const,tone:"red"},
  {label:"Late today",value:todayStats.late,description:"Recorded late arrivals",icon:Clock3,target:"Daily" as const,tone:"peach"},
  {label:"Excused today",value:todayStats.excused,description:"Recorded excused leave",icon:ShieldCheck,target:"Daily" as const,tone:"blue"},
  {label:"Not marked today",value:todayStats.unmarked,description:"Eligible learner sessions",icon:ClipboardList,target:"Daily" as const,tone:"lilac"},
  {label:"Attendance rate",value:percentage(overall.rate),description:"Calculated from recorded outcomes",icon:Activity,target:"Reports" as const,tone:"mint"},
  {label:"Active batches",value:batchKeys.size,description:"Batches with enrolled learners",icon:Layers3,target:"Batches" as const,tone:"lilac"}
 ];
 return <div className="attendance stack">
 <header className="attendance-top"><div><span className="attendance-date"><CalendarDays size={15}/> {dateText(today)} · IST</span><h1>Attendance management</h1><p>{data.canMark?"Mark class attendance and review learner and batch records.":"Follow attendance, class history and trainer remarks."}</p></div><div className="actions"><button className="button secondary" disabled={!entries.length} onClick={()=>downloadAttendance(data,entries,current.from,current.to)}><ArrowDownToLine size={17}/> Export report</button>{data.canMark&&<button className="button primary" onClick={()=>openMark()}><Plus size={17}/> Mark attendance</button>}</div></header>
 <nav className="attendance-nav" aria-label="Attendance sections">{sections.map(section=><button key={section} aria-current={view===section?"page":undefined} onClick={()=>setView(section)}>{section}</button>)}</nav>
 {!["Mark attendance","Settings"].includes(view)&&<AttendanceFilters data={scoped} value={current} onChange={setFilters} today={today}/>}
 {data.canMark&&<div hidden={view!=="Mark attendance"}><AttendanceMarking key={selectedSession||"choose"} data={data} initialSession={selectedSession} onSaved={review}/></div>}
 {!["Mark attendance","Settings"].includes(view)&&current.from&&current.to&&current.from>current.to&&<p className="attendance-error" role="alert">The start date must be on or before the end date.</p>}
 {view==="Overview"&&<>
  <div className="attendance-metrics">{cards.map(({label,value,description,icon:Icon,target,tone})=><button key={label} className="attendance-metric panel" onClick={()=>{if(target==="Daily")setDaily(today);setView(target);}}><span className={"metric-icon "+tone}><Icon size={18}/></span><strong>{value}</strong><span>{label}</span><small>{description}</small></button>)}</div>
  <div className="attendance-grid">
   <AttendanceWidget title="Weekly attendance trend" wide><Trend entries={entries} today={current.to||today}/></AttendanceWidget>
   <AttendanceWidget title="Attendance breakdown"><Distribution entries={entries}/><p className="muted">{note}</p></AttendanceWidget>
   <AttendanceWidget title="Today’s classes"><SessionList data={data} sessions={todaySessions} student={current.student} onMark={allowedMark}/></AttendanceWidget>
   <AttendanceWidget title="Monthly attendance trend" wide><Trend entries={entries} today={current.to||today} period="monthly"/></AttendanceWidget>
   <AttendanceWidget title="Course comparison"><Comparisons data={data} entries={entries} by="course"/></AttendanceWidget>
   <AttendanceWidget title="Batch comparison"><Comparisons data={data} entries={entries} by="batch"/></AttendanceWidget>
   <AttendanceWidget title="Attendance attention">{data.threshold===null?<p className="attendance-empty">An attendance threshold has not been configured.</p>:attention.length?<ul className="attendance-attention">{attention.map(item=><li key={item.id}><button className="link" onClick={()=>{setFilters({...filters,student:item.id});setView("Learners");}}>{item.name}</button><strong>{percentage(item.score)}</strong></li>)}</ul>:<p className="attendance-empty">No recorded rates below {data.threshold}% in this view.</p>}</AttendanceWidget>
  </div>
  <AttendanceWidget title="Recent attendance"><History data={data} entries={entries.filter(entry=>entry.record).sort((a,b)=>b.session.startsAt.localeCompare(a.session.startsAt)).slice(0,10)} onMark={allowedMark}/></AttendanceWidget>
 </>}
 {view==="Daily"&&<AttendanceWidget title="Daily attendance"><label className="field">Class date (IST)<input type="date" value={daily} onChange={event=>setDaily(event.target.value)}/></label><SessionList data={data} sessions={filterSessions(data,{...current,from:daily,to:daily})} student={current.student} onMark={allowedMark}/><History data={data} entries={attendanceEntries(filterSessions(data,{...current,from:daily,to:daily}),current.student)} onMark={allowedMark}/></AttendanceWidget>}
 {view==="Calendar"&&<AttendanceCalendar data={data} sessions={sessions} today={today} student={current.student} onMark={allowedMark}/>}
 {view==="Learners"&&<><label className="field attendance-learner-select"><UserRound size={16}/> Learner profile<select value={learner} onChange={event=>setFilters({...filters,student:event.target.value})} disabled={Boolean(childId)||!scoped.roster.length}><option value="" disabled>Choose learner</option>{scoped.roster.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><LearnerProfile data={data} entries={entries} student={learner} today={current.to||today}/></>}
 {view==="Batches"&&<div className="stack"><AttendanceWidget title="Batch attendance comparison"><Comparisons data={data} entries={entries} by="batch"/></AttendanceWidget><AttendanceWidget title="Batch attendance matrix"><BatchMatrix data={data} sessions={sessions} student={current.student}/></AttendanceWidget></div>}
 {view==="History"&&<><AttendanceWidget title="Attendance history"><History data={data} entries={entries} onMark={allowedMark}/></AttendanceWidget>{data.canMark&&<AttendanceWidget title="Recent audit history">{data.audits.filter(entry=>sessions.some(session=>session.id===entry.classId)&&(!current.student||entry.studentId===current.student)).slice(0,20).map(entry=><div className="attendance-audit" key={entry.id}><div><strong>{entry.label} · {learnerName(data,entry.studentId)}</strong><p>{entry.previous?labels[entry.previous.status]+" → ":""}{labels[entry.current.status]}{entry.reason?" · "+entry.reason:""}</p></div><small>{entry.actor} · {timestampInIndia.format(new Date(entry.createdAt))} IST</small></div>)}{!data.audits.length&&<p className="attendance-empty">No attendance changes have been recorded yet.</p>}</AttendanceWidget>}</>}
 {view==="Reports"&&<><Report data={data} entries={entries} filters={current} today={current.to||today}/><p className="muted">{note}</p></>}
 {view==="Settings"&&data.canConfigure&&<AttendanceSettings key={String(data.threshold)} threshold={data.threshold} onSaved={review}/>}
 </div>;
}
function AttendanceSettings({threshold,onSaved}:{threshold:number|null;onSaved:()=>Promise<void>}){
 const [value,setValue]=useState(threshold===null?"":String(threshold));
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 return <AttendanceWidget title="Attendance settings"><form className="form" onSubmit={async event=>{event.preventDefault();setBusy(true);setError("");try{await api("/attendance/settings","PATCH",{threshold:value===""?null:Number(value)});await onSaved();toast.success("Attendance settings saved");}catch(error){setError(errorText(error));}finally{setBusy(false);}}}><label>Minimum attendance for attention (%)<input type="number" min={0} max={100} step="0.1" value={value} onChange={event=>setValue(event.target.value)}/><small>Leave this blank to turn off low-attendance alerts.</small></label>{error&&<p className="attendance-error" role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?"Saving…":"Save settings"}</button></form></AttendanceWidget>;
}
