import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { z } from "zod";

export const platformSlug = "platform";
export const defaultSlug = "topper-shiksha";
export const slugSchema = z.string().trim().toLowerCase().min(2).max(63).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z.string().trim().max(240);
const website = z.union([z.literal(""), z.url({protocol:/^https$/})]);
export const organizationFields = z.object({
  name: text.min(1), type: text.min(1), logo: website.default(""),
  email: z.union([z.literal(""),z.email()]).default(""), phone: text.default(""),
  address: text.default(""), website: website.default(""),
  timezone: text.refine(value => {
    try { new Intl.DateTimeFormat("en",{timeZone:value}); return true; }
    catch { return false; }
  }).default("Asia/Kolkata"),
  currency: z.literal("INR").default("INR"), language: z.literal("English").default("English")
});

export const firstOrganization = {
  slug: defaultSlug, ...organizationFields.parse({name:"Topper Shiksha",type:"Educational Technology"})
};

const emptyState = () => ({
  users: [], courses: [], bookings: [], inquiries: [], enrollments: [], orders: [],
  attendance: [], classes: [], assignments: [], submissions: [], quizzes: [],
  attempts: [], notifications: [], audit: []
});
const conflict = () => Object.assign(new Error("The workspace changed. Refresh and retry."),{status:409});
const auditEntry = (actor,label) => ({id:randomUUID(),actor,label,createdAt:new Date().toISOString()});

export async function provisionUser(store,details,actor){
  const temporaryPassword=randomBytes(24).toString("base64url");
  const hash=await bcrypt.hash(temporaryPassword,12);
  const user=await store.change(db=>{
    if(db.users.some(u=>u.email===details.email))return null;
    if(details.parentId&&!db.users.some(u=>u.id===details.parentId&&u.role==="parent"&&!u.disabled))
      throw Object.assign(new Error("Choose an active parent in this organization"),{status:400});
    const createdAt=new Date().toISOString();
    const user={...details,id:randomUUID(),hash,version:0,mustChangePassword:true,createdAt};
    db.users.push(user);
    db.audit.push({id:randomUUID(),actor,label:"Created "+user.role+" account "+user.id,createdAt});
    return user;
  });
  return user?{user,temporaryPassword}:null;
}

export async function openTenantStore(uri) {
  if (!uri) throw new Error("MONGO_URI is required in tenant mode");
  const connection = await mongoose.createConnection(uri,{serverSelectionTimeoutMS:15000}).asPromise();
  const collection = connection.collection("tenant_workspaces");
  await collection.createIndex({slug:1},{unique:true});
  await collection.createIndex({status:1,kind:1});
  const context = new AsyncLocalStorage();
  const toOrganization = ({_id,slug,status,settings,createdAt,updatedAt}) =>
    ({id:_id,slug,status,...settings,createdAt,updatedAt});
  const find = slug => collection.findOne({slug});

  const store = {
    async createOrganization({slug,...settings}, {platform=false,idempotent=false,actor} = {}) {
      if ((slug===platformSlug)!==platform) throw Object.assign(new Error("Reserved organization slug"),{status:400});
      const now = new Date();
      const record = {_id:randomUUID(),slug,kind:platform?"platform":"organization",status:"active",settings,createdAt:now,updatedAt:now,revision:0,state:emptyState()};
      if(actor)record.state.audit.push(auditEntry(actor,"Created organization "+slug));
      try { await collection.insertOne(record); return toOrganization(record); }
      catch (error) {
        if (error.code!==11000) throw error;
        if (idempotent) return toOrganization(await find(slug));
        throw Object.assign(new Error("Organization slug already exists"),{status:409});
      }
    },
    async withWorkspace(slug, callback, {includeSuspended=false} = {}) {
      const record = await collection.findOne({slug,...(includeSuspended?{}:{status:"active"})});
      if (!record) throw Object.assign(new Error("Workspace is unavailable"),{status:404});
      return context.run(record,callback);
    },
    organization: () => toOrganization(context.getStore()),
    read: () => structuredClone(context.getStore().state),
    async change(fn) {
      const record = context.getStore();
      const state = structuredClone(record.state);
      const result = await fn(state);
      const updated = await collection.updateOne(
        {_id:record._id,revision:record.revision,status:"active"},
        {$set:{state,updatedAt:new Date()},$inc:{revision:1}}
      );
      if (!updated.matchedCount) throw conflict();
      record.state=state;
      record.revision++;
      return result;
    },
    async listOrganizations() {
      const records = await collection.aggregate([
        {$match:{kind:"organization"}},
        {$project:{slug:1,status:1,settings:1,createdAt:1,updatedAt:1,userCount:{$size:"$state.users"}}},
        {$sort:{createdAt:1}}
      ]).toArray();
      return records.map(record=>({...toOrganization(record),userCount:record.userCount}));
    },
    async setStatus(slug,status,actor) {
      const record = await collection.findOneAndUpdate(
        {slug,kind:"organization"},{$set:{status,updatedAt:new Date()},$inc:{revision:1},$push:{"state.audit":auditEntry(actor,"Organization set to "+status)}},
        {returnDocument:"after"}
      );
      if (!record) throw Object.assign(new Error("Organization not found"),{status:404});
      return toOrganization(record);
    },
    async updateOrganization(settings,actor) {
      const record = context.getStore();
      const updated = await collection.findOneAndUpdate(
        {_id:record._id,kind:"organization",status:"active",revision:record.revision},
        {$set:{settings,updatedAt:new Date()},$inc:{revision:1},$push:{"state.audit":auditEntry(actor,"Updated organization settings")}},{returnDocument:"after"}
      );
      if (!updated) throw conflict();
      Object.assign(record,updated);
      return toOrganization(updated);
    },
    close: () => connection.close()
  };
  return store;
}
