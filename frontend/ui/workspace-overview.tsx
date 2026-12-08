"use client";
import Link from "next/link";
import {ArrowRight,ArrowUpRight,BookOpen,CalendarDays,ChartNoAxesColumnIncreasing,ClipboardList,Clock3,Code2,GraduationCap,Radio,Users,Wallet} from "lucide-react";
import {useRemote} from "./flows";
import type {Course} from "./catalog";
import type {Data,Tab} from "./dashboard";
import type {ReactNode} from "react";

export const dayKey=(date:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
const localDate=(date:Date)=>new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"numeric",month:"short",timeZone:"Asia/Kolkata"}).format(date);
const timeLabel=(date:Date)=>new Intl.DateTimeFormat("en-IN",{hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"}).format(date);
const dateValue=(value:unknown)=>new Date(String(value??""));
export function MetricCard({label,value,icon:Icon,onClick,tone}:{label:string;value:ReactNode;icon:typeof BookOpen;onClick:()=>void;tone:string}){
 return <button className="workspace-metric" onClick={onClick}><span className={"metric-icon "+tone}><Icon size={19}/></span><ArrowUpRight className="metric-arrow" size={16}/><span className="metric-label">{label}</span><strong>{value}</strong></button>;
}
function Widget({title,action,children,className=""}:{title:string;action?:ReactNode;children:ReactNode;className?:string}){
 return <section className={"workspace-widget "+className}><header><h2>{title}</h2>{action}</header>{children}</section>;
}
function Shortcut({onClick,children}:{onClick:()=>void;children:ReactNode}){
 return <button className="widget-link" onClick={onClick}>{children}<ArrowRight size={15}/></button>;
}
export function ProgressRing({value}:{value:number}){
 return <div className="progress-ring" role="progressbar" aria-label="Lesson completion" aria-valuenow={value} style={{"--progress":value+"%"} as React.CSSProperties}><strong>{value}%</strong></div>;
}
export function WorkspaceOverview({data,today,go,openDate,continueCourse,chart,metrics}:{data:Data;today:number;go:(tab:Tab)=>void;openDate:(day:string)=>void;continueCourse:(id:string)=>void;chart:ReactNode;metrics:ReactNode}){
 const role=data.user.role;
 const student=role==="student",parent=role==="parent",trainer=role==="trainer",admin=role==="admin";
 const learner=student||parent;
 const courses=new Map(data.courses.map(course=>[course.id,course]));
 const active=data.enrollments.find(item=>{const course=courses.get(item.courseId);return course?.lessons.some(lesson=>!item.completed.includes(lesson.id));});
 const course=active&&courses.get(active.courseId);
 const nextLesson=course?.lessons.find(lesson=>!active?.completed.includes(lesson.id));
 const progress=course&&active?Math.round(course.lessons.filter(item=>active.completed.includes(item.id)).length/course.lessons.length*100):0;
 const completed=data.enrollments.reduce((sum,enrollment)=>sum+enrollment.completed.length,0);
 const activeDates=new Set(data.enrollments.flatMap(item=>item.activityDates||[]));
 let streak=0;
 const dayMs=86400000;
 const streakEnd=activeDates.has(dayKey(new Date(today)))?today:today-dayMs;
 while(activeDates.has(dayKey(new Date(streakEnd-streak*dayMs))))streak++;
 const upcoming=data.classes.filter(row=>dateValue(row.startsAt).getTime()>=today).sort((a,b)=>dateValue(a.startsAt).getTime()-dateValue(b.startsAt).getTime());
 const calendar=Array.from({length:7},(_,index)=>new Date(today+index*dayMs));
 const pending=data.assignments.filter(row=>student?!data.submissions.some(submission=>submission.assignmentId===row.id):true);
 const age=data.children.length===1?data.children[0].age:"";
 const {data:recommendations}=useRemote<{items:Course[]}>(learner?"/courses?"+new URLSearchParams(age?{age}:{}):null);
 const suggested=recommendations?.items.filter(item=>!courses.has(item.id)).slice(0,2)||[];
 const paid=data.payments.filter(row=>row.status==="paid");
 const recent=admin?(data.audit||[]):data.notifications;
 const feedback=[...data.submissions,...data.attempts].filter(row=>typeof row.feedback==="string").sort((a,b)=>String(b.gradedAt??"").localeCompare(String(a.gradedAt??""))).slice(0,2);
 const scored=data.attempts.filter(attempt=>attempt.total>0);
 const objectiveTotal=scored.reduce((sum,row)=>sum+row.total,0);
 const objectivePercent=objectiveTotal?Math.round(scored.reduce((sum,row)=>sum+row.score,0)*100/objectiveTotal):null;
 const attendance=data.attendance.filter(row=>row.status==="present").length;
 const intro=student?"Pick up your next lesson or find a new project to build.":parent?"Follow lessons, attendance and feedback for your learners.":trainer?"Prepare your next class and review learner work.":"Review courses, bookings and enrollment across the hub.";
 return <>
  <section className="workspace-hero"><div className="workspace-hero-copy"><p className="workspace-date"><CalendarDays size={15}/>{localDate(new Date(today))}</p><h1>Welcome, {data.user.name.split(" ")[0]}</h1><p>{intro}</p><div className="actions">
   {student&&active?<button className="button white" onClick={()=>continueCourse(active.id)}>Continue learning <ArrowRight size={17}/></button>:student?<Link className="button white" href="/courses">Explore courses <ArrowRight size={17}/></Link>:<button className="button white" onClick={()=>go(parent?"Learning Progress":trainer?"Live Classes":"Bookings")}>{parent?"View learning progress":trainer?"Open class schedule":"Review bookings"} <ArrowRight size={17}/></button>}
   {!student&&<button className="button workspace-hero-secondary" onClick={()=>go(parent?"Children":trainer?"Attendance":"People")}>{parent?"Manage learners":trainer?"Record attendance":"Manage people"}</button>}
  </div></div><div className="workspace-hero-art" aria-hidden="true"><span/><span/><span/><GraduationCap strokeWidth={1.15}/></div></section>
  <div className="workspace-section-title"><h2>At a glance</h2></div>
  <div className="workspace-metrics">{metrics}</div>
  <div className="workspace-bento">
   {learner&&<Widget title={student?"Continue learning":"Course progress"} className="workspace-span" action={<Shortcut onClick={()=>go("My Courses")}>My courses</Shortcut>}>{course&&active?<div className="continue-tile"><span className="continue-icon"><BookOpen size={28}/></span><div><span className="eyebrow">{course.category}</span><h3>{course.title}</h3><p>{nextLesson?.title}</p><button className="widget-link" onClick={()=>student?continueCourse(active.id):go("Learning Progress")}>{student?"Resume lesson":"View progress"} <ArrowRight size={15}/></button></div><ProgressRing value={progress}/></div>:<p className="workspace-empty">{data.enrollments.length?"All enrolled lessons are complete.":"Course progress appears once a learner enrolls."}</p>}</Widget>}
   <Widget title="Learning calendar" className={learner?"":"workspace-span"} action={<Shortcut onClick={()=>go("Live Classes")}>Schedule</Shortcut>}><div className="calendar-strip">{calendar.map((day,index)=>{const count=upcoming.filter(row=>dayKey(dateValue(row.startsAt))===dayKey(day)).length;return <button type="button" key={dayKey(day)} className={index===0?"calendar-day today":"calendar-day"} aria-label={localDate(day)+", "+count+" scheduled classes"} onClick={()=>openDate(dayKey(day))}><span>{localDate(day).split(",")[0]}</span><strong>{new Intl.DateTimeFormat("en-IN",{day:"numeric",timeZone:"Asia/Kolkata"}).format(day)}</strong><i className={count?"has-class":undefined}/></button>;})}</div>{upcoming[0]?<div className="class-preview"><span className="metric-icon blue"><Radio size={17}/></span><div><strong>{String(upcoming[0].title)}</strong><small>{localDate(dateValue(upcoming[0].startsAt))} · {timeLabel(dateValue(upcoming[0].startsAt))} IST</small></div></div>:<p className="workspace-empty">No upcoming classes.</p>}</Widget>
   <Widget title={learner?"Weekly learning activity":"Enrollments by course"} className="workspace-span" action={<Shortcut onClick={()=>go(learner?"Learning Progress":admin?"Reports":"Courses")}>View details</Shortcut>}>{chart}</Widget>
   <Widget title={admin?"Booking overview":trainer?"Review queue":"Assignments"} action={<Shortcut onClick={()=>go(admin?"Bookings":"Assignments")}>View all</Shortcut>}>{admin?<dl className="workspace-totals">{["Pending","Confirmed","Completed","Converted to enrollment","Cancelled"].map(status=><div key={status}><dt>{status}</dt><dd>{data.bookings?.filter(row=>row.status===status).length||0}</dd></div>)}</dl>:trainer?<dl className="workspace-totals"><div><dt>Assignments awaiting grades</dt><dd>{data.submissions.filter(row=>row.grade===undefined).length}</dd></div><div><dt>Quizzes awaiting review</dt><dd>{data.attempts.filter(row=>row.pending).length}</dd></div><div><dt>Attendance records</dt><dd>{data.attendance.length}</dd></div></dl>:pending.length?<ul className="workspace-list">{pending.slice(0,3).map(row=><li key={row.id}><span className="metric-icon peach"><ClipboardList size={16}/></span><div><strong>{String(row.title)}</strong><small>{row.dueAt?localDate(dateValue(row.dueAt)):courses.get(String(row.courseId))?.title}</small></div></li>)}</ul>:<p className="workspace-empty">No assignments to show.</p>}</Widget>
   <Widget title={student?"Achievements":parent?"Learner performance":trainer?"Assessment performance":"Payment activity"} action={<Shortcut onClick={()=>go(student?"Certificates":parent?"Quizzes":trainer?"Assessments":"Payments")}>View details</Shortcut>}>
   {student?<dl className="workspace-totals"><div><dt>Learning streak</dt><dd>{streak} days</dd></div><div><dt>Experience points</dt><dd>{completed*20} XP</dd></div><div><dt>Lesson completions</dt><dd>{completed}</dd></div></dl>:admin?<dl className="workspace-totals"><div><dt>Paid orders</dt><dd>{paid.length}</dd></div><div><dt>Pending orders</dt><dd>{data.payments.filter(row=>row.status==="pending").length}</dd></div></dl>:<dl className="workspace-totals"><div><dt>Objective quiz accuracy</dt><dd>{objectivePercent===null?"—":objectivePercent+"%"}</dd></div><div><dt>Present</dt><dd>{attendance}/{data.attendance.length}</dd></div>{feedback.map(row=><div key={row.id}><dt>Trainer feedback</dt><dd>{String(row.feedback)}</dd></div>)}</dl>}
   </Widget>
   <Widget title={admin?"Recent activity":"Notifications"} action={<Shortcut onClick={()=>go("Notifications")}>Updates</Shortcut>}>{recent.length?<ul className="workspace-list">{recent.slice(-3).reverse().map(row=><li key={row.id}><span className="metric-icon lilac"><Clock3 size={16}/></span><div><strong>{String(row.title??row.label??"Activity")}</strong>{row.message?<small>{String(row.message)}</small>:null}</div></li>)}</ul>:<p className="workspace-empty">No recent updates.</p>}</Widget>
   {learner&&<Widget title="Explore next" action={<Link href="/courses" className="widget-link">Catalog <ArrowRight size={15}/></Link>}>{suggested.length?<ul className="workspace-list">{suggested.map(item=><li key={item.id}><span className="metric-icon mint"><Code2 size={16}/></span><Link href={"/courses/"+item.id}><strong>{item.title}</strong><small>{item.category} · Ages {item.age}</small></Link></li>)}</ul>:<p className="workspace-empty">Browse the catalog for more project-based courses.</p>}</Widget>}
  </div>
 </>;
}
export const metricIcons=[BookOpen,Users,GraduationCap,ChartNoAxesColumnIncreasing,ClipboardList,Wallet,CalendarDays];
