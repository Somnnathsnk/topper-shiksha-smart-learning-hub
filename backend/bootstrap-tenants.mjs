import {createInterface} from "node:readline/promises";
import {z} from "zod";
import {firstOrganization,openTenantStore,organizationFields,platformSlug,provisionUser} from "./tenants.mjs";

if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error("Run bootstrap in a private interactive terminal");
const terminal=createInterface({input:process.stdin,output:process.stdout});
const identity=z.object({name:z.string().trim().min(1).max(240),email:z.email().trim().toLowerCase()});
let store;
try{
  const identities=[];
  for(const [label,role] of [["Platform Super Admin","superadmin"],["Topper Shiksha Tenant Admin","admin"]]){
    const name=await terminal.question(label+" name: ");
    const email=await terminal.question(label+" email: ");
    identities.push({...identity.parse({name,email}),label,role});
  }
  store=await openTenantStore(process.env.MONGO_URI);
  await store.createOrganization({slug:platformSlug,...organizationFields.parse({name:"Platform",type:"Platform"})},{platform:true,idempotent:true});
  const organization=await store.createOrganization(firstOrganization,{idempotent:true});
  console.log("Organization ID:",organization.id);
  for(const {label,role,...details} of identities){
    const slug=role==="superadmin"?platformSlug:organization.slug;
    const created=await store.withWorkspace(slug,()=>provisionUser(store,{...details,role},"bootstrap"));
    if(!created){console.log(label+" email already exists. Existing credentials were preserved.");continue;}
    console.log(label+" ("+slug+") temporary password: "+created.temporaryPassword);
  }
}finally{
  terminal.close();
  await store?.close();
}
