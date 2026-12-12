import {randomBytes,randomUUID} from "node:crypto";
import bcrypt from "bcryptjs";
import {z} from "zod";
import {organizationFields,platformSlug,provisionUser,slugSchema} from "./tenants.mjs";

export function registerTenantRoutes(api,store,auth,fail,safeUser){
  const text=z.string().trim().min(1).max(240);
  const identity=z.object({name:text,email:z.email().trim().toLowerCase()});
  const platform=auth("superadmin");
  const admin=auth("admin");
  const createdAccount=(res,created)=>{
    if(!created)fail(409,"Email already registered in this workspace");
    res.status(201).json({user:safeUser(created.user),temporaryPassword:created.temporaryPassword});
  };
  api.get("/platform/organizations",platform,async(req,res)=>{
    res.json({organizations:await store.listOrganizations()});
  });
  api.post("/platform/organizations",platform,async(req,res)=>{
    const body=organizationFields.extend({slug:slugSchema}).parse(req.body);
    res.status(201).json(await store.createOrganization(body,{actor:req.user.id}));
  });
  api.patch("/platform/organizations/:slug",platform,async(req,res)=>{
    const {status}=z.object({status:z.enum(["active","suspended"])}).parse(req.body);
    res.json(await store.setStatus(slugSchema.parse(req.params.slug),status,req.user.id));
  });
  api.post("/platform/organizations/:slug/admins",platform,async(req,res)=>{
    const slug=slugSchema.parse(req.params.slug);
    if(slug===platformSlug)fail(404,"Organization not found");
    const body=identity.parse(req.body);
    createdAccount(res,await store.withWorkspace(slug,()=>provisionUser(store,{...body,role:"admin"},req.user.id)));
  });
  api.patch("/admin/organization",admin,async(req,res)=>{
    res.json(await store.updateOrganization(organizationFields.parse(req.body),req.user.id));
  });
  api.post("/admin/users",admin,async(req,res)=>{
    const body=identity.extend({role:z.enum(["trainer","parent","student"]),age:text.optional(),parentId:text.optional()}).parse(req.body);
    if(body.role==="student"&&!body.age)fail(400,"Learner age group is required");
    if(body.role!=="student"&&(body.age||body.parentId))fail(400,"Only students can be linked to a parent");
    createdAccount(res,await provisionUser(store,body,req.user.id));
  });
  api.put("/admin/users/:id",admin,async(req,res)=>{
    const body=identity.parse(req.body);
    const user=await store.change(db=>{
      const account=db.users.find(u=>u.id===req.params.id&&["student","parent","trainer"].includes(u.role));
      if(!account)fail(404,"Account not found");
      if(db.users.some(u=>u.id!==account.id&&u.email===body.email))fail(409,"Email already registered in this workspace");
      if(account.email!==body.email){
        account.version++;
        delete account.resetHash;
        delete account.resetUntil;
      }
      Object.assign(account,body);
      db.audit.push({id:randomUUID(),actor:req.user.id,label:"Updated account "+account.id,createdAt:new Date().toISOString()});
      return account;
    });
    res.json(safeUser(user));
  });
  api.post("/admin/users/:id/reset-password",admin,async(req,res)=>{
    const temporaryPassword=randomBytes(24).toString("base64url");
    const hash=await bcrypt.hash(temporaryPassword,12);
    await store.change(db=>{
      const account=db.users.find(u=>u.id===req.params.id&&["student","parent","trainer"].includes(u.role)&&!u.disabled);
      if(!account)fail(404,"Active account not found");
      Object.assign(account,{hash,mustChangePassword:true,version:account.version+1});
      delete account.resetHash;
      delete account.resetUntil;
      db.audit.push({id:randomUUID(),actor:req.user.id,label:"Reset password for "+account.id,createdAt:new Date().toISOString()});
    });
    res.json({temporaryPassword});
  });
  api.post("/admin/enrollments",admin,async(req,res)=>{
    const body=z.object({studentId:text,courseId:text,batchId:text}).parse(req.body);
    const enrollment=await store.change(db=>{
      if(!db.users.some(u=>u.id===body.studentId&&u.role==="student"&&!u.disabled))fail(404,"Student not found");
      const course=db.courses.find(c=>c.id===body.courseId);
      if(!course?.batches.some(b=>b.id===body.batchId))fail(404,"Batch not found");
      if(db.enrollments.some(e=>e.studentId===body.studentId&&e.courseId===body.courseId&&e.batchId===body.batchId))fail(409,"Student is already enrolled in this batch");
      const entry={...body,id:randomUUID(),completed:[],createdAt:new Date().toISOString()};
      db.enrollments.push(entry);
      return entry;
    });
    res.status(201).json(enrollment);
  });
  api.post("/admin/invoices",admin,async(req,res)=>{
    const {enrollmentId}=z.object({enrollmentId:text}).parse(req.body);
    const invoice=await store.change(db=>{
      const enrollment=db.enrollments.find(item=>item.id===enrollmentId);
      const course=db.courses.find(item=>item.id===enrollment?.courseId);
      const student=db.users.find(item=>item.id===enrollment?.studentId&&item.role==="student");
      if(!enrollment||!course||!student)fail(404,"Enrollment not found");
      if(db.orders.some(item=>item.enrollmentId===enrollmentId&&item.status!=="cancelled"))fail(409,"This enrollment already has an invoice");
      if(!course.price)fail(400,"The course has no fee");
      const {studentId,courseId,batchId}=enrollment;
      const parent=db.users.find(user=>user.id===student.parentId&&user.role==="parent"&&!user.disabled);
      const createdAt=new Date().toISOString();
      const entry={id:randomUUID(),enrollmentId,studentId,courseId,batchId,payerId:parent?.id||studentId,amount:course.price*100,status:"pending",mode:"manual",createdAt};
      db.orders.push(entry);
      db.audit.push({id:randomUUID(),actor:req.user.id,label:"Created invoice "+entry.id,createdAt});
      return entry;
    });
    res.status(201).json(invoice);
  });
  api.patch("/admin/invoices/:id",admin,async(req,res)=>{
    const {status,reference}=z.object({status:z.enum(["paid","refunded","cancelled"]),reference:text}).parse(req.body);
    const invoice=await store.change(db=>{
      const entry=db.orders.find(item=>item.id===req.params.id&&item.mode==="manual");
      if(!entry)fail(404,"Invoice not found");
      const previous=status==="refunded"?"paid":"pending";
      if(entry.status!==previous)fail(409,"Invoice status has changed");
      const createdAt=new Date().toISOString();
      entry.status=status;
      if(status==="paid")Object.assign(entry,{paidAt:createdAt,paymentId:reference});
      if(status==="refunded")Object.assign(entry,{refundedAt:createdAt,refundReference:reference});
      db.audit.push({id:randomUUID(),actor:req.user.id,label:"Invoice "+entry.id+" set to "+status,createdAt});
      return entry;
    });
    res.json(invoice);
  });
}
