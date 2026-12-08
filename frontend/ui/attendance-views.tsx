"use client";
import {useMemo,useRef,useState,type ReactNode} from "react";
import {ArrowDownToLine,CalendarDays,ChevronLeft,ChevronRight,Printer,X} from "lucide-react";
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {DataTable} from "./data-table";
import {AttendanceStatusBadge} from "./attendance-marking";
import {ProgressRing} from "./workspace-overview";
import {attendanceEntries,batchName,courseName,dateObject,dateText,downloadAttendance,initials,isActive,labels,learnerName,percentage,shiftDay,statuses,summarize,timeInIndia,timestampInIndia,type AttendanceData,type Entry,type Session,type Status} from "./attendance-data";

export type Filters={from:string;to:string;course:string;batch:string;student:string;trainer:string};
export const initialFilters:Filters={from:"",to:"",course:"",batch:"",student:"",trainer:""};

export function AttendanceFilters({data,value,onChange,today}:{data:AttendanceData;value:Filters;onChange:(value:Filters)=>void;today:string}){
 const batchOptions=data.courses.find(course=>course.id===value.course)?.batches||[];
 const trainers=[...new Set(data.courses.map(course=>course.trainer).filter(Boolean))].sort();
 const set=(key:keyof Filters,text:string)=>onChange({...value,[key]:text,...(key==="course"?{batch:""}:{})});
 return <details className="attendance-filter-drawer"><summary>Filters <span>{Object.values(value).filter(Boolean).length||"All records"}</span></summary><div className="stack">
 <div className="attendance-presets"><button className="button secondary" onClick={()=>onChange({...value,from:today,to:today})}>Today</button><button className="button secondary" onClick={()=>onChange({...value,from:shiftDay(today,-6),to:today})}>Last 7 days</button><button className="button secondary" onClick={()=>onChange({...value,from:today.slice(0,7)+"-01",to:today})}>This month</button><button className="button secondary" onClick={()=>onChange(initialFilters)}>Reset filters</button></div>
 <div className="attendance-filters"><label className="field">From date (IST)<input type="date" value={value.from} onChange={e=>set("from",e.target.value)}/></label><label className="field">To date (IST)<input type="date" value={value.to} min={value.from||undefined} onChange={e=>set("to",e.target.value)}/></label><label className="field">Course<select value={value.course} onChange={e=>set("course",e.target.value)}><option value="">All courses</option>{data.courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label><label className="field">Batch<select value={value.batch} disabled={!batchOptions.length} onChange={e=>set("batch",e.target.value)}><option value="">All batches</option>{batchOptions.map(batch=><option key={batch.id} value={batch.id}>{batch.title}</option>)}</select></label><label className="field">Learner<select value={value.student} onChange={e=>set("student",e.target.value)}><option value="">All learners</option>{data.roster.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{data.canMark&&<label className="field">Assigned trainer<select value={value.trainer} onChange={e=>set("trainer",e.target.value)}><option value="">All trainers</option>{trainers.map(trainer=><option key={trainer}>{trainer}</option>)}</select></label>}</div>
 </div></details>;
}
export function filterSessions(data:AttendanceData,value:Filters){
 const courseIds=new Set(data.courses.filter(course=>!value.trainer||course.trainer===value.trainer).map(course=>course.id));
 return data.sessions.filter(s=>courseIds.has(s.courseId)&&(!value.course||s.courseId===value.course)&&(!value.batch||s.batchId===value.batch)&&(!value.from||s.date>=value.from)&&(!value.to||s.date<=value.to)&&(!value.student||s.roster.includes(value.student)));
}
export function AttendanceWidget({title,children,wide=false}:{title:string;children:ReactNode;wide?:boolean}){return <section className={"panel attendance-panel stack"+(wide?" attendance-wide":"")}><h2>{title}</h2>{children}</section>;}
export function Trend({entries,today,period="weekly"}:{entries:Entry[];today:string;period?:"weekly"|"monthly"}){
 const monthly=period==="monthly";
 const range=monthly?Array.from({length:6},(_,index)=>{
  const date=dateObject(today.slice(0,7)+"-01");date.setUTCMonth(date.getUTCMonth()+index-5);return date.toISOString().slice(0,7);
 }):Array.from({length:7},(_,index)=>shiftDay(today,index-6));
 const values=range.map(key=>{
  const group=entries.filter(entry=>monthly?entry.session.date.startsWith(key):entry.session.date===key);
  const date=dateObject(monthly?key+"-01":key);
  return {label:new Intl.DateTimeFormat("en-IN",monthly?{month:"short",timeZone:"UTC"}:{weekday:"short",day:"numeric",timeZone:"UTC"}).format(date),rate:summarize(group).rate};
 });
 if(!values.some(value=>value.rate!==null))return <p className="attendance-empty">No recorded attendance in this chart period.</p>;
 return <><div className="attendance-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}><AreaChart data={values} margin={{left:-15,right:8,top:8,bottom:3}} accessibilityLayer><CartesianGrid strokeDasharray="4 4" vertical={false}/><XAxis dataKey="label" tick={{fontSize:10}}/><YAxis domain={[0,100]} tick={{fontSize:11}} unit="%"/><Tooltip formatter={value=>[value+"%","Attendance"]}/><Area type="monotone" dataKey="rate" stroke="#6456e5" strokeWidth={2} fill="#8173ef" fillOpacity={0.18} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div><details><summary>Chart values</summary><dl className="attendance-dl">{values.map(value=><div key={value.label}><dt>{value.label}</dt><dd>{percentage(value.rate)}</dd></div>)}</dl></details></>;
}
export function Distribution({entries}:{entries:Entry[]}){
 const summary=summarize(entries);
 return <div className="attendance-distribution"><div>{summary.rate===null?<strong className="attendance-no-rate">—</strong>:<ProgressRing value={summary.rate}/>}</div><dl className="attendance-dl">{[...statuses,"unmarked" as const].map(status=><div key={status}><dt><AttendanceStatusBadge status={status}/></dt><dd>{summary[status]}</dd></div>)}</dl></div>;
}
export function SessionList({data,sessions,student,onMark}:{data:AttendanceData;sessions:Session[];student:string;onMark?:(id:string)=>void}){
 if(!sessions.length)return <p className="attendance-empty">No scheduled classes for this view.</p>;
 return <div className="stack">{sessions.map(session=>{
  const summary=summarize(attendanceEntries([session],student));
  return <article className="attendance-session-card" key={session.id}><div><strong>{session.title}</strong><p>{courseName(data,session.courseId)} · {batchName(data,session)} · {timeInIndia.format(new Date(session.startsAt))} IST</p><small>{data.courses.find(item=>item.id===session.courseId)?.trainer}</small></div><div>{isActive(session)?<span className="attendance-tag">{summary.recorded}/{summary.total} marked</span>:<AttendanceStatusBadge status={session.status==="holiday"?"holiday":"cancelled"}/>}</div>{onMark&&isActive(session)&&<button className="button secondary" onClick={()=>onMark(session.id)}>{summary.recorded?"Review attendance":"Mark attendance"}</button>}</article>;
 })}</div>;
}
export function AttendanceCalendar({data,sessions,student,today,onMark}:{data:AttendanceData;sessions:Session[];student:string;today:string;onMark?:(id:string)=>void}){
 const [cursor,setCursor]=useState(today),[view,setView]=useState("month"),[selected,setSelected]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 const start=cursor.slice(0,7)+"-01";
 const weekStart=(date:string)=>shiftDay(date,-((dateObject(date).getUTCDay()+6)%7));
 const first=view==="month"?weekStart(start):view==="week"?weekStart(cursor):cursor;
 const cells=Array.from({length:view==="month"?42:view==="week"?7:1},(_,index)=>shiftDay(first,index));
 const move=(amount:number)=>{
  if(view!=="month"){setCursor(shiftDay(cursor,view==="week"?amount*7:amount));return;}
  const date=dateObject(start);date.setUTCMonth(date.getUTCMonth()+amount);setCursor(date.toISOString().slice(0,10));
 };
 const byDate=useMemo(()=>Map.groupBy(sessions,s=>s.date),[sessions]);
 const daySessions=byDate.get(selected)||[];
 const dayEntries=attendanceEntries(daySessions,student);
 const title=view==="month"?new Intl.DateTimeFormat("en-IN",{month:"long",year:"numeric",timeZone:"UTC"}).format(dateObject(start)):view==="week"?dateText(first)+" – "+dateText(shiftDay(first,6)):dateText(cursor);
 return <section className="panel attendance-panel stack"><div className="attendance-heading"><h2>{title}</h2><div className="actions"><button className="icon-button" aria-label={"Previous "+view} onClick={()=>move(-1)}><ChevronLeft size={18}/></button><button className="button secondary" onClick={()=>setCursor(today)}>Today</button><button className="icon-button" aria-label={"Next "+view} onClick={()=>move(1)}><ChevronRight size={18}/></button><label className="field"><span className="sr-only">Calendar view</span><select value={view} onChange={e=>setView(e.target.value)}><option value="month">Month</option><option value="week">Week</option><option value="day">Day</option></select></label></div></div>
 {view!=="day"&&<div className="attendance-calendar weekdays" aria-hidden="true">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=><span key={day}>{day}</span>)}</div>}
 <div className={"attendance-calendar "+(view==="day"?"single":"")}>{cells.map(day=>{
  const classes=byDate.get(day)||[];
  const totals=summarize(attendanceEntries(classes,student));
  const dayStatus=totals.total?[...statuses,"unmarked" as const].filter(status=>totals[status]>0):classes.length?[classes.some(s=>s.status==="holiday")?"holiday" as const:"cancelled" as const]:[];
  return <button type="button" className={"attendance-day"+(day===today?" today":"")+(view==="month"&&!day.startsWith(start.slice(0,7))?" outside":"")} aria-label={dateText(day)+(classes.length?", "+classes.length+" classes, "+dayStatus.map(s=>labels[s]).join(", "):", no scheduled classes")} key={day} onClick={()=>{setSelected(day);dialog.current?.showModal();}}><strong>{Number(day.slice(-2))}</strong><span className="attendance-calendar-dots" aria-hidden="true">{dayStatus.map(status=><i key={status} className={status}/>)}</span>{classes.length>0&&<small>{classes.length} {classes.length===1?"class":"classes"}</small>}</button>;
 })}</div><div className="attendance-legend">{[...statuses,"holiday" as const,"unmarked" as const].map(status=><AttendanceStatusBadge key={status} status={status}/>)}</div>
 <dialog ref={dialog} className="attendance-dialog attendance-drawer" aria-labelledby="attendance-date-details"><div className="stack"><div className="attendance-heading"><h2 id="attendance-date-details">{selected?dateText(selected):"Date details"}</h2><button className="icon-button" aria-label="Close date details" onClick={()=>dialog.current?.close()}><X size={18}/></button></div><SessionList data={data} sessions={daySessions} student={student} onMark={onMark?id=>{dialog.current?.close();onMark(id);}:undefined}/>{dayEntries.length>0&&<><Distribution entries={dayEntries}/><History data={data} entries={dayEntries} onMark={undefined}/></>}</div></dialog>
 </section>;
}
export function History({data,entries,onMark}:{data:AttendanceData;entries:Entry[];onMark?:(id:string)=>void}){
 const [selected,setSelected]=useState<Entry>();
 const dialog=useRef<HTMLDialogElement>(null);
 const rows=entries.slice().sort((a,b)=>b.session.startsAt.localeCompare(a.session.startsAt)).map(entry=>({...entry,id:entry.session.id+"::"+entry.studentId}));
 return <><DataTable name="Attendance records" rows={rows} searchText={item=>[learnerName(data,item.studentId),item.studentId,item.session.title,courseName(data,item.session.courseId),item.record?.remarks].join(" ")} filter={{label:"Attendance status",options:[...statuses,"unmarked" as const].map(status=>labels[status]),value:item=>labels[item.status]}} empty="Attendance records will appear here once learners are assigned to a session." onSelect={entry=>{setSelected(entry);dialog.current?.showModal();}} columns={[
 {label:"Date",value:item=>item.session.date,cell:item=>dateText(item.session.date)},
 {label:"Learner",value:item=>learnerName(data,item.studentId),cell:item=><><strong>{learnerName(data,item.studentId)}</strong><br/><small>{item.studentId}</small></>},
 {label:"Course / batch",value:item=>courseName(data,item.session.courseId),cell:item=><>{courseName(data,item.session.courseId)}<br/><small>{batchName(data,item.session)}</small></>},
 {label:"Session",value:item=>item.session.title,cell:item=>item.session.title},
 {label:"Status",value:item=>labels[item.status],cell:item=><AttendanceStatusBadge status={item.status}/>},
 {label:"Marked by",cell:item=>item.record?.marker||"—"},
 {label:"Updated (IST)",cell:item=>item.record?.updatedAt?timestampInIndia.format(new Date(item.record.updatedAt)):"—"},
 {label:"Remarks",cell:item=><span className="attendance-table-note">{item.record?.remarks||"—"}</span>}
 ]}/><dialog ref={dialog} className="attendance-dialog attendance-drawer" aria-labelledby="attendance-record-detail"><div className="stack"><div className="attendance-heading"><h2 id="attendance-record-detail">Attendance record</h2><button className="icon-button" aria-label="Close attendance record" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>{selected&&<><p><strong>{learnerName(data,selected.studentId)}</strong> · {selected.studentId}</p><p>{selected.session.title} · {dateText(selected.session.date)}</p><AttendanceStatusBadge status={selected.status}/><p>{selected.record?.remarks||"No remarks."}</p>{onMark&&<button className="button primary" onClick={()=>{dialog.current?.close();onMark(selected.session.id);}}>Open session to edit</button>}</>}</div></dialog></>;
}
export function Comparisons({data,entries,by}:{data:AttendanceData;entries:Entry[];by:"course"|"batch"|"student"|"trainer"}){
 const keyOf=(entry:Entry)=>by==="course"?courseName(data,entry.session.courseId):by==="batch"?courseName(data,entry.session.courseId)+" · "+batchName(data,entry.session):by==="student"?learnerName(data,entry.studentId):data.courses.find(item=>item.id===entry.session.courseId)?.trainer||"Unassigned";
 const groups=Map.groupBy(entries,keyOf);
 if(!groups.size)return <p className="attendance-empty">No matching sessions to compare.</p>;
 return <div className="attendance-comparisons">{[...groups].map(([name,group])=>{const summary=summarize(group);return <div key={name}><div><strong>{name}</strong><small>{summary.present} present · {summary.absent} absent · {summary.late} late · {summary.excused} excused · {summary.unmarked} unmarked</small></div><div><strong>{percentage(summary.rate)}</strong>{summary.rate!==null&&<progress aria-label={name+" attendance"} value={summary.rate} max={100}/>}</div></div>;})}</div>;
}
export function BatchMatrix({data,sessions,student}:{data:AttendanceData;sessions:Session[];student:string}){
 const [page,setPage]=useState(0);
 const groups=Map.groupBy(sessions.filter(isActive),s=>JSON.stringify([s.courseId,s.batchId]));
 const [groupKey,setGroupKey]=useState("");
 const key=groups.has(groupKey)?groupKey:[...groups.keys()][0];
 const sorted=(groups.get(key)||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
 const current=Math.min(page,Math.max(0,Math.ceil(sorted.length/8)-1));
 const shown=sorted.slice(current*8,current*8+8);
 const learners=[...new Set(sorted.flatMap(s=>s.roster))].filter(id=>!student||id===student);
 if(!sorted.length)return <p className="attendance-empty">No eligible batch sessions in the selected period.</p>;
 return <div className="stack"><label className="field">Batch matrix<select value={key} onChange={e=>{setGroupKey(e.target.value);setPage(0);}}>{[...groups].map(([id,items])=><option key={id} value={id}>{courseName(data,items[0].courseId)} · {batchName(data,items[0])}</option>)}</select></label><p>{learners.length} learners · {sorted.length} scheduled sessions · {sorted.filter(s=>s.records.length>0).length} with attendance · {data.courses.find(c=>c.id===sorted[0].courseId)?.trainer}</p><div className="data-table-scroll attendance-matrix" tabIndex={0} role="region" aria-label="Batch attendance matrix"><table className="data-table"><caption className="sr-only">Batch attendance by learner and scheduled class</caption><thead><tr><th scope="col">Learner</th>{shown.map(s=><th scope="col" key={s.id}>{dateText(s.date)}<br/><small>{s.title}</small></th>)}</tr></thead><tbody>{learners.map(id=><tr key={id}><th scope="row">{learnerName(data,id)}</th>{shown.map(s=><td key={s.id}>{s.roster.includes(id)?<AttendanceStatusBadge status={s.records.find(r=>r.studentId===id)?.status||"unmarked"}/>:<span>Ineligible</span>}</td>)}</tr>)}</tbody></table></div><div className="table-pagination"><span>Sessions {current*8+1}–{current*8+shown.length} of {sorted.length}</span><div className="group"><button className="icon-button" aria-label="Previous matrix page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button><button className="icon-button" aria-label="Next matrix page" disabled={(current+1)*8>=sorted.length} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button></div></div></div>;
}
export function LearnerProfile({data,entries,student,today}:{data:AttendanceData;entries:Entry[];student:string;today:string}){
 const person=data.roster.find(item=>item.id===student);
 if(!person)return <p className="attendance-empty">Choose a learner to view their attendance profile.</p>;
 const rows=entries.filter(entry=>entry.studentId===person.id);
 const enrollments=data.enrollments.filter(item=>item.studentId===person.id);
 return <div className="attendance-grid"><AttendanceWidget title="Learner profile"><div className="attendance-person"><span className="workspace-avatar" aria-hidden="true">{initials(person.name)}</span><div><strong>{person.name}</strong><small>ID {person.id}</small></div></div><p>{enrollments.map(item=>courseName(data,item.courseId)+" · "+batchName(data,item)).join(", ")||"No current enrollments"}</p><p>{rows.length} eligible scheduled sessions in this view</p><Distribution entries={rows}/></AttendanceWidget><AttendanceWidget title="Monthly attendance"><Trend period="monthly" entries={rows} today={today}/></AttendanceWidget><AttendanceWidget title="Course breakdown" wide><Comparisons data={data} entries={rows} by="course"/></AttendanceWidget><AttendanceWidget title="Attendance history" wide><History data={data} entries={rows}/></AttendanceWidget></div>;
}
export function Report({data,entries,filters,today}:{data:AttendanceData;entries:Entry[];filters:Filters;today:string}){
 const [group,setGroup]=useState<"course"|"batch"|"student"|"trainer">("course");
 const [selectedStatus,setSelectedStatus]=useState<Status|"unmarked"|"">("");
 const filtered=entries.filter(entry=>!selectedStatus||entry.status===selectedStatus);
 return <div className="attendance-report stack"><AttendanceWidget title="Attendance report"><div className="attendance-heading"><p><CalendarDays size={16}/> {filters.from?dateText(filters.from):"All dates"} {filters.to?"– "+dateText(filters.to):""} · IST</p><div className="actions"><button className="button secondary" disabled={!filtered.length} onClick={()=>downloadAttendance(data,filtered,filters.from,filters.to)}><ArrowDownToLine size={16}/> Export CSV</button><button className="button secondary" onClick={()=>window.print()}><Printer size={16}/> Print / PDF</button></div></div><div className="attendance-filters"><label className="field">Group report by<select value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="course">Course</option><option value="batch">Batch</option><option value="student">Learner</option>{data.canMark&&<option value="trainer">Trainer</option>}</select></label><label className="field">Report status<select value={selectedStatus} onChange={e=>setSelectedStatus(e.target.value as typeof selectedStatus)}><option value="">All statuses</option>{[...statuses,"unmarked" as const].map(status=><option value={status} key={status}>{labels[status]}</option>)}</select></label></div><p className="muted">The status filter applies to report records and CSV. Rates use all eligible outcomes in the selected period.</p><Comparisons data={data} entries={entries} by={group}/></AttendanceWidget><AttendanceWidget title="Monthly trend"><Trend entries={entries} today={today} period="monthly"/></AttendanceWidget><AttendanceWidget title="Report records"><History data={data} entries={filtered}/></AttendanceWidget></div>;
}
