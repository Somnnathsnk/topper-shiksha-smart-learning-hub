export const statuses=["present","absent","late","excused"] as const;
export type Status=typeof statuses[number];
export const labels:Record<Status|"unmarked"|"cancelled"|"holiday",string>={present:"Present",absent:"Absent",late:"Late",excused:"Excused leave",unmarked:"Not marked",cancelled:"Cancelled",holiday:"Holiday"};
export type Learner={id:string;name:string};
export type Mark={id:string;studentId:string;status:Status;remarks:string;updatedAt?:string;marker?:string};
export type Session={id:string;title:string;courseId:string;batchId:string;startsAt:string;date:string;status:string;roster:string[];records:Mark[];revision?:string};
export type AttendanceData={sessions:Session[];courses:{id:string;title:string;trainer:string;batches:{id:string;title:string}[]}[];roster:Learner[];enrollments:{studentId:string;courseId:string;batchId:string}[];audits:{id:string;label:string;actor:string;studentId:string;classId:string;reason:string;createdAt:string;previous:{status:Status}|null;current:{status:Status}}[];threshold:number|null;canMark:boolean;canConfigure:boolean};
export type Entry={session:Session;studentId:string;record?:Mark;status:Status|"unmarked"};
export const timeInIndia=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"});
export const timestampInIndia=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"});
const indiaDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
export const todayIndia=(time=new Date())=>indiaDate.format(time);
export const dateObject=(value:string)=>new Date(value+"T12:00:00Z");
export function shiftDay(value:string,days:number){const date=dateObject(value);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}
export const dateText=(value:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"UTC"}).format(dateObject(value));
export const isActive=(session:Session)=>!["cancelled","holiday"].includes(session.status);
export function attendanceEntries(sessions:Session[],studentId=""):Entry[]{
 return sessions.filter(isActive).flatMap(session=>{
  const records=new Map(session.records.map(record=>[record.studentId,record]));
  return session.roster.filter(id=>!studentId||id===studentId).map(id=>({session,studentId:id,record:records.get(id),status:records.get(id)?.status||"unmarked"}));
 });
}
export function summarize(entries:Pick<Entry,"status">[]){
 const counts={present:0,absent:0,late:0,excused:0,unmarked:0};
 for(const entry of entries)counts[entry.status]++;
 const attended=counts.present+counts.late,eligible=attended+counts.absent;
 return {...counts,total:entries.length,recorded:eligible+counts.excused,eligible,attended,rate:eligible?Math.round(attended/eligible*100):null};
}
export const percentage=(rate:number|null)=>rate===null?"—":rate+"%";
export const courseName=(data:AttendanceData,id:string)=>data.courses.find(course=>course.id===id)?.title||"Course";
export const batchName=(data:AttendanceData,session:Pick<Session,"courseId"|"batchId">)=>data.courses.find(course=>course.id===session.courseId)?.batches.find(batch=>batch.id===session.batchId)?.title||session.batchId;
export const learnerName=(data:AttendanceData,id:string)=>data.roster.find(learner=>learner.id===id)?.name||"Learner";
export const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
function csvValue(value:unknown){const text=String(value??"");const safe=/^\s*[=+\-@]|^[\t\r\n]/.test(text)?"'"+text:text;return '"'+safe.replaceAll('"','""')+'"';}
export function downloadAttendance(data:AttendanceData,entries:Entry[],from:string,to:string){
 const header=["Date (IST)","Learner","Student ID","Course","Batch","Session","Trainer","Status","Marked by","Updated (IST)","Remarks"];
 const lines=entries.map(({session,studentId,status,record})=>[session.date,learnerName(data,studentId),studentId,courseName(data,session.courseId),batchName(data,session),session.title,data.courses.find(course=>course.id===session.courseId)?.trainer,labels[status],record?.marker,record?.updatedAt?timestampInIndia.format(new Date(record.updatedAt)):"",record?.remarks]);
 const file=new Blob(["\uFEFF"+[header,...lines].map(line=>line.map(csvValue).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(file);
 const link=document.createElement("a");link.href=url;link.download="attendance-"+(from||"all")+"-"+(to||"dates")+".csv";link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
