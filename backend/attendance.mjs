import {createHash,randomUUID} from "node:crypto";
import {z} from "zod";

export const attendanceStatuses=["present","absent","late","excused"];
const id=z.string().trim().min(1).max(240);
const markSchema=z.object({studentId:id,status:z.enum(attendanceStatuses),remarks:z.string().trim().max(240).default("")});
const submission=z.object({
  marks:z.array(markSchema).min(1).max(200),
  revision:z.string().regex(/^[a-f0-9]{64}$/),
  reason:z.string().trim().max(240).default("")
}).refine(value=>new Set(value.marks.map(mark=>mark.studentId)).size===value.marks.length,"Each learner can appear only once");
const dateInIndia=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const staff=user=>user.role==="trainer"||user.role==="admin";
const disabledSession=session=>session.status==="cancelled"||session.status==="holiday";
const sessionDate=session=>dateInIndia.format(new Date(session.startsAt));
const batchMembers=(db,session)=>db.enrollments.filter(e=>e.courseId===session.courseId&&e.batchId===session.batchId&&(!e.createdAt||Date.parse(e.createdAt)<=Date.parse(session.startsAt))).map(e=>e.studentId);
const existingMarks=(db,session)=>db.attendance.filter(record=>record.classId===session.id&&record.courseId===session.courseId);
const revision=records=>createHash("sha256").update(JSON.stringify(records.map(r=>[r.studentId,r.status,r.remarks||"",r.updatedAt||"",r.version??0]).sort((a,b)=>a[0].localeCompare(b[0])))).digest("hex");
const courseAllowed=(course,user)=>user.role==="admin"||course?.trainerId===user.id;

export function saveAttendance(db,user,session,marks,{expected,reason="",legacy=false}={}){
  const course=db.courses.find(c=>c.id===session.courseId);
  if(!staff(user)||!courseAllowed(course,user))fail(403,"Course access restricted");
  if(disabledSession(session))fail(409,"Attendance is unavailable for a cancelled class or holiday");
  const records=existingMarks(db,session);
  const members=new Set(batchMembers(db,session));
  const oldByLearner=new Map(records.map(record=>[record.studentId,record]));
  for(const mark of marks){
    if(!members.has(mark.studentId)&&!oldByLearner.has(mark.studentId))fail(400,"Learner is outside this scheduled batch");
  }
  const changes=marks.filter(mark=>{
    const old=oldByLearner.get(mark.studentId);
    return !old||old.status!==mark.status||(!legacy&&(old.remarks||"")!==mark.remarks);
  });
  if(changes.length&&expected!==undefined&&expected!==revision(records))fail(409,"Attendance changed since you opened this session. Reload the records before submitting.");
  if(!legacy&&changes.some(mark=>oldByLearner.has(mark.studentId))&&!reason)fail(400,"Enter a reason when correcting saved attendance");
  const now=new Date().toISOString();
  for(const mark of changes){
    const old=oldByLearner.get(mark.studentId);
    const previous=old?{status:old.status,remarks:old.remarks||""}:null;
    const fields={studentId:mark.studentId,courseId:session.courseId,batchId:session.batchId,classId:session.id,date:sessionDate(session),
      status:mark.status,remarks:legacy?(old?.remarks||""):mark.remarks,markedBy:user.id,updatedAt:now,version:(old?.version??0)+1};
    if(old)Object.assign(old,fields);
    else db.attendance.push({id:randomUUID(),createdAt:now,...fields});
    db.audit.push({id:randomUUID(),type:"attendance",label:old?"Attendance corrected":"Attendance marked",
      actor:user.id,studentId:mark.studentId,courseId:session.courseId,classId:session.id,previous,current:{status:mark.status,remarks:fields.remarks},
      reason:old?(reason||"Single-record attendance update"):"",createdAt:now});
    if(previous?.status!==mark.status&&["absent","late"].includes(mark.status)){
      db.notifications.push({id:randomUUID(),createdAt:now,type:"attendance",studentId:mark.studentId,
        classId:session.id,courseId:session.courseId,title:mark.status==="absent"?"Attendance marked absent":"Late arrival recorded",
        message:session.title+" · "+sessionDate(session)+" IST"});
    }
  }
  const saved=existingMarks(db,session);
  return {changed:changes.length,revision:revision(saved),records:saved};
}
function attendanceWorkspace(db,user){
  const courses=db.courses.filter(course=>staff(user)?courseAllowed(course,user):db.enrollments.some(e=>e.courseId===course.id&&canRead(e.studentId)));
  const courseIds=new Set(courses.map(course=>course.id));
  const users=new Map(db.users.map(item=>[item.id,item]));
  function canRead(studentId){
    if(user.role==="student")return user.id===studentId;
    return user.role==="parent"&&db.users.some(item=>item.id===studentId&&item.role==="student"&&item.parentId===user.id);
  }
  const sessions=db.classes.filter(session=>courseIds.has(session.courseId)).flatMap(session=>{
    const saved=existingMarks(db,session).filter(record=>staff(user)||canRead(record.studentId));
    const roster=[...new Set([...batchMembers(db,session).filter(studentId=>staff(user)||canRead(studentId)),...saved.map(record=>record.studentId)])];
    const linkedBatch=db.enrollments.some(e=>e.courseId===session.courseId&&e.batchId===session.batchId&&canRead(e.studentId));
    if(!staff(user)&&!roster.length&&!linkedBatch)return [];
    return [{id:session.id,title:session.title,courseId:session.courseId,batchId:session.batchId,startsAt:session.startsAt,date:sessionDate(session),
      status:session.status||"scheduled",roster,revision:staff(user)?revision(saved):undefined,records:saved.map(record=>({
        id:record.id,studentId:record.studentId,status:record.status,remarks:record.remarks||"",updatedAt:record.updatedAt||record.createdAt,
        marker:record.markedBy?(users.get(record.markedBy)?.name||"Staff"):undefined
      }))}];
  });
  const learners=new Set(sessions.flatMap(session=>session.roster));
  for(const enrollment of db.enrollments)if(courseIds.has(enrollment.courseId)&&(staff(user)||canRead(enrollment.studentId)))learners.add(enrollment.studentId);
  const audits=staff(user)?db.audit.filter(entry=>entry.type==="attendance"&&courseIds.has(entry.courseId)).slice(-100).reverse().map(entry=>({
    ...entry,actor:users.get(entry.actor)?.name||"Staff"
  })):[];
  const roster=[...learners].map(studentId=>({id:studentId,name:users.get(studentId)?.name||"Learner"}));
  const enrollments=db.enrollments.filter(e=>courseIds.has(e.courseId)&&learners.has(e.studentId)&&(staff(user)||canRead(e.studentId))).map(({studentId,courseId,batchId})=>({studentId,courseId,batchId}));
  return {sessions,roster,enrollments,audits,courses:courses.map(({id,title,trainer,batches})=>({id,title,trainer,batches})),
    threshold:db.attendanceSettings?.threshold??null,canMark:staff(user),canConfigure:user.role==="admin"};
}

export function registerAttendance(api,store,auth){
  api.get("/attendance",auth(),(req,res)=>{
    const data=attendanceWorkspace(store.read(),req.user);
    if(req.publicDemo){data.canMark=false;data.canConfigure=false;}
    res.json(data);
  });
  api.patch("/attendance/settings",auth("admin"),async(req,res)=>{
    const settings=z.object({threshold:z.number().min(0).max(100).nullable()}).parse(req.body);
    await store.change(db=>{db.attendanceSettings=settings;});
    res.json(settings);
  });
  api.put("/attendance/sessions/:id",auth("trainer","admin"),async(req,res)=>{
    const body=submission.parse(req.body);
    const result=await store.change(db=>{
      const session=db.classes.find(item=>item.id===req.params.id);
      if(!session)fail(404,"Scheduled class not found");
      return saveAttendance(db,req.user,session,body.marks,{expected:body.revision,reason:body.reason});
    });
    res.json({changed:result.changed,revision:result.revision});
  });
}
