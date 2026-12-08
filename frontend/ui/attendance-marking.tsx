"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {Check,Clock3,RotateCcw,Save,Search,Users} from "lucide-react";
import {toast} from "sonner";
import {api,errorText} from "./api";
import {attendanceEntries,batchName,courseName,dateText,initials,isActive,labels,learnerName,percentage,statuses,summarize,timeInIndia,type AttendanceData,type Session,type Status} from "./attendance-data";

type DraftMark={status:Status;remarks:string};
export function AttendanceStatusBadge({status}:{status:keyof typeof labels}){
 return <span className={"attendance-badge "+status}><i/>{labels[status]}</span>;
}
export function AttendanceMarking({data,initialSession,onSaved}:{data:AttendanceData;initialSession?:string;onSaved:()=>Promise<void>}){
 const dirtyRef=useRef(false);
 const reportDirty=useCallback((value:boolean)=>{dirtyRef.current=value;},[]);
 const maySwitch=()=>!dirtyRef.current||window.confirm("Discard unsaved changes for this session?");
 const initial=data.sessions.find(item=>item.id===initialSession);
 const [day,setDay]=useState(initial?.date||""),[course,setCourse]=useState(initial?.courseId||""),[batch,setBatch]=useState(initial?.batchId||""),[selected,setSelected]=useState(initial?.id||"");
 const selectable=data.sessions.filter(s=>isActive(s)&&(!day||s.date===day)&&(!course||s.courseId===course)&&(!batch||s.batchId===batch)).sort((a,b)=>b.startsAt.localeCompare(a.startsAt));
 const session=selectable.find(s=>s.id===selected);
 const courseData=data.courses.find(item=>item.id===course);
 return <div className="stack"><section className="panel attendance-panel"><div className="attendance-heading"><div><h2>Select a session</h2><p>Choose a class to load its enrolled learners and saved records.</p></div></div><div className="attendance-filters">
 <label className="field">Date (IST)<input type="date" value={day} onChange={e=>{if(!maySwitch())return;setDay(e.target.value);setSelected("");}}/></label>
 <label className="field">Course<select value={course} onChange={e=>{if(!maySwitch())return;setCourse(e.target.value);setBatch("");setSelected("");}}><option value="">All courses</option>{data.courses.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
 <label className="field">Batch<select disabled={!courseData} value={batch} onChange={e=>{if(!maySwitch())return;setBatch(e.target.value);setSelected("");}}><option value="">All batches</option>{courseData?.batches.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
 <label className="field">Scheduled class<select value={selected} onChange={e=>{if(maySwitch())setSelected(e.target.value);}}><option value="">Select a session</option>{selectable.map(item=><option value={item.id} key={item.id}>{item.title} · {dateText(item.date)} · {batchName(data,item)}</option>)}</select></label>
 </div>{!selectable.length&&<p className="attendance-empty">No scheduled classes match those filters.</p>}</section>
 {session?<MarkingRoster key={session.id} session={session} data={data} onSaved={onSaved} onDirty={reportDirty}/>:<div className="attendance-empty panel"><Users size={22}/> Select a session to begin marking attendance.</div>}</div>;
}
function MarkingRoster({data,session,onSaved,onDirty}:{data:AttendanceData;session:Session;onSaved:()=>Promise<void>;onDirty:(value:boolean)=>void}){
 const base=useMemo(()=>Object.fromEntries(session.records.map(mark=>[mark.studentId,{status:mark.status,remarks:mark.remarks}])),[session.records]);
 const [draft,setDraft]=useState<Record<string,DraftMark>>({});
 const [chosen,setChosen]=useState<string[]>([]),[query,setQuery]=useState(""),[filter,setFilter]=useState(""),[bulk,setBulk]=useState<Status>("present");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[reason,setReason]=useState("");
 const confirmation=useRef<HTMLDialogElement>(null);
 const effective={...base,...draft};
 const stats=summarize(session.roster.map(id=>({status:effective[id]?.status||"unmarked"})));
 const visible=session.roster.filter(id=>(!filter||(effective[id]?.status||"unmarked")===filter)&&(learnerName(data,id)+" "+id).toLowerCase().includes(query.trim().toLowerCase()));
 const changes=Object.entries(draft).filter(([id,mark])=>mark.status!==base[id]?.status||mark.remarks!==base[id]?.remarks);
 const isDirty=changes.length>0;
 useEffect(()=>{onDirty(isDirty);return()=>onDirty(false);},[onDirty,isDirty]);
 const correcting=changes.some(([id])=>Boolean(base[id]));
 const previous=useMemo(()=>{
  const grouped=Map.groupBy(attendanceEntries(data.sessions.filter(s=>s.startsAt<session.startsAt)),entry=>entry.studentId);
  return new Map([...grouped].map(([id,entries])=>[id,summarize(entries).rate]));
 },[data.sessions,session.startsAt]);
 const markStudents=(ids:string[],status:Status,confirmOverwrite=false)=>{
   if(confirmOverwrite&&ids.some(id=>base[id]&&base[id].status!==status)&&!window.confirm("Change saved statuses for these learners? A correction reason will be required on submission."))return;
   setDraft(current=>{const next={...current};for(const id of ids)next[id]={status,remarks:current[id]?.remarks??base[id]?.remarks??""};return next;});
 };
 async function submit(){
   if(busy||!changes.length||!session.revision||(correcting&&!reason.trim()))return;
   setBusy(true);setError("");
   try{
    await api("/attendance/sessions/"+encodeURIComponent(session.id),"PUT",{revision:session.revision,reason,marks:changes.map(([studentId,mark])=>({studentId,...mark}))});
    confirmation.current?.close();setDraft({});setChosen([]);setReason("");
    toast.success("Attendance submitted");
    try{await onSaved();}catch{setError("Attendance was saved, but the latest records could not be loaded. Refresh the view before making another change.");}
   }catch(error){setError(errorText(error));confirmation.current?.close();}
   finally{setBusy(false);}
 }
 const reset=()=>{if(changes.length&&!window.confirm("Discard your unsaved attendance changes?"))return;setDraft({});setChosen([]);setReason("");setError("");};
 return <section className="panel attendance-panel stack" aria-busy={busy}>
 <div className="attendance-heading"><div><h2>{session.title}</h2><p>{courseName(data,session.courseId)} · {batchName(data,session)} · {data.courses.find(item=>item.id===session.courseId)?.trainer}</p><small>{dateText(session.date)} · {timeInIndia.format(new Date(session.startsAt))} IST</small></div><span className="attendance-tag">{session.records.length?session.records.length+" saved":"Awaiting submission"}</span></div>
 <div className="attendance-counts">{statuses.map(status=><div key={status}><AttendanceStatusBadge status={status}/><strong>{stats[status]}</strong></div>)}<div><AttendanceStatusBadge status="unmarked"/><strong>{stats.unmarked}</strong></div><div><span>Attendance rate</span><strong>{percentage(stats.rate)}</strong></div></div>
 {session.roster.length===0?<p className="attendance-empty">No eligible learners are enrolled in this batch.</p>:<>
 <progress aria-label="Learners marked" max={session.roster.length} value={stats.recorded}/>
 <div className="attendance-bulk"><button className="button primary" disabled={busy} onClick={()=>markStudents(session.roster,"present",true)}><Check size={17}/> Mark all present</button><button className="button secondary" disabled={busy} onClick={()=>markStudents(session.roster,"absent",true)}>Mark all absent</button><button className="button secondary" disabled={busy||!changes.length} onClick={reset}><RotateCcw size={15}/> Clear changes</button></div>
 <div className="attendance-filters"><label className="field">Search learners<span className="table-search"><Search size={15}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or ID"/></span></label><label className="field">Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All statuses</option>{[...statuses,"unmarked" as const].map(status=><option key={status} value={status}>{labels[status]}</option>)}</select></label></div>
 {visible.length>0&&<div className="attendance-selection"><label><input type="checkbox" aria-label="Select all visible learners" checked={visible.every(id=>chosen.includes(id))} onChange={e=>setChosen(current=>e.target.checked?[...new Set([...current,...visible])]:current.filter(id=>!visible.includes(id)))}/> Select visible</label><label className="field">Status for selected<select value={bulk} onChange={e=>setBulk(e.target.value as Status)}>{statuses.map(status=><option key={status} value={status}>{labels[status]}</option>)}</select></label><button className="button secondary" onClick={()=>markStudents(chosen,bulk,true)} disabled={!chosen.length||busy}>Mark selected ({chosen.length})</button></div>}
 <div className="attendance-roster">{visible.length?visible.map(id=>{
  const name=learnerName(data,id),mark=effective[id];
  return <div className="attendance-student" key={id}>
   <div className="attendance-person"><input type="checkbox" aria-label={"Select "+name} checked={chosen.includes(id)} onChange={e=>setChosen(current=>e.target.checked?[...current,id]:current.filter(item=>item!==id))}/><span className="workspace-avatar" aria-hidden="true">{initials(name)}</span><div><strong>{name}</strong><small>ID {id} · Previous {percentage(previous.get(id)??null)}</small></div></div>
   <div className="attendance-status-options" role="group" aria-label={"Status for "+name}>{statuses.map((status,index)=><button key={status} className={"attendance-choice "+status} aria-pressed={mark?.status===status} aria-label={labels[status]+" for "+name} disabled={busy} onClick={()=>markStudents([id],status)}><b>{["P","A","L","E"][index]}</b><span>{labels[status]}</span></button>)}</div>
   <label className="field attendance-remarks">Remarks<input aria-label={"Remarks for "+name} placeholder={mark?"Add a note":"Select a status first"} disabled={!mark||busy} maxLength={240} value={mark?.remarks||""} onChange={e=>{if(mark)setDraft(current=>({...current,[id]:{status:mark.status,remarks:e.target.value}}));}}/></label>
  </div>;
 }):<p className="attendance-empty">No learners match the filters.</p>}</div>
 <div className="attendance-submit"><span><strong>{stats.recorded} of {stats.total} marked</strong><small>{changes.length} unsaved {changes.length===1?"change":"changes"}</small></span><div className="actions"><button className="button secondary" onClick={reset} disabled={busy||!changes.length}>Cancel changes</button><button className="button primary" disabled={busy||!changes.length} onClick={()=>{setError("");confirmation.current?.showModal();}}><Save size={16}/> Submit attendance</button></div></div>
 </>}
 {error&&<div className="attendance-error" role="alert"><p>{error}</p>{/changed since|could not be loaded/.test(error)&&<button className="button secondary" onClick={()=>onSaved().then(()=>setError("")).catch(e=>setError(errorText(e)))}>Reload records</button>}</div>}
 <dialog ref={confirmation} className="attendance-dialog" aria-labelledby="attendance-confirm-heading" onCancel={e=>{if(busy)e.preventDefault();}}><div className="stack"><h2 id="attendance-confirm-heading">Confirm attendance</h2><p>{changes.length} {changes.length===1?"record":"records"} will be saved for {session.title}.</p>{stats.unmarked>0&&<p className="attendance-warning"><Clock3 size={15}/> {stats.unmarked} learners will remain unmarked.</p>}{correcting&&<label className="field">Correction reason<textarea value={reason} onChange={e=>setReason(e.target.value)} required maxLength={240}/></label>}<div className="actions"><button className="button secondary" disabled={busy} onClick={()=>confirmation.current?.close()}>Go back</button><button className="button primary" disabled={busy||(correcting&&!reason.trim())} onClick={submit}>{busy?"Submitting…":"Confirm and save"}</button></div></div></dialog>
 </section>;
}
