"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useState,type FormEvent, type ReactNode} from "react";
import {api,errorText,type SessionUser,type User} from "./api";

export type Organization={id:string;slug:string;name:string;status:string;type:string;phone:string;address:string;email:string;logo:string;website:string;timezone:string;currency:string;language:string;userCount?:number};

export function WorkspaceForm({path,method="POST",label,children,saved,transform=(values)=>values}:{
 path:string;method?:string;label:string;children?:ReactNode;saved?:()=>void;
 transform?:(values:Record<string,FormDataEntryValue>)=>unknown;
}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[temporary,setTemporary]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=Object.fromEntries(new FormData(event.currentTarget));
  setBusy(true);setError("");setMessage("");setTemporary("");
  try{
   const result=await api<{temporaryPassword?:string}>(path,method,transform(data));
   setTemporary(result.temporaryPassword||"");setMessage("Saved.");saved?.();
  }catch(err){setError(errorText(err));}finally{setBusy(false);}
 }
 return <form className="form" onSubmit={submit} aria-busy={busy}>{children}
  {error&&<p className="error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {temporary&&<div className="notice"><p>Share this temporary password privately. It is shown once.</p><code>{temporary}</code> <button type="button" className="button secondary" onClick={()=>setTemporary("")}>Hide password</button></div>}
  <button disabled={busy} className="button primary">{busy?"Saving…":label}</button>
 </form>;
}

export function TenantPeople({users,saved}:{users:User[];saved:()=>void}){
 const [role,setRole]=useState("trainer");
 return <div className="panel"><h3>Create an account</h3><WorkspaceForm path="/admin/users" label="Create account" saved={saved} transform={({parentId,...values})=>parentId?{...values,parentId}:values}>
  <label>Name<input name="name" maxLength={240} required/></label>
  <label>Email<input name="email" type="email" required/></label>
  <label>Role<select name="role" value={role} onChange={event=>setRole(event.target.value)}>
   <option value="trainer">Trainer</option><option value="parent">Parent</option><option value="student">Student</option>
  </select></label>
  {role==="student"&&<><label>Learner age group<input name="age" required/></label><label>Linked parent<select name="parentId">
   <option value="">No linked parent</option>{users.filter(u=>u.role==="parent"&&!u.disabled).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
  </select></label></>}
 </WorkspaceForm></div>;
}

export function OrganizationSettings({organization,saved}:{organization:Organization;saved:()=>void}){
 const fields=[["name","Organization name","text"],["type","Organization type","text"],["email","Contact email","email"],["phone","Contact number","tel"],["address","Address","text"],["website","Website","url"],["logo","Logo URL","url"],["timezone","Timezone","text"]] as const;
 return <div className="panel"><h3>Organization settings</h3><p>Workspace slug <strong>{organization.slug}</strong></p>
  <WorkspaceForm path="/admin/organization" method="PATCH" label="Save organization" saved={saved}>
   {fields.map(([key,label,type])=><label key={key}>{label}<input type={type} name={key} defaultValue={organization[key]} required={["name","type","timezone"].includes(key)}/></label>)}
  </WorkspaceForm>
 </div>;
}

export function AccountSettings({user,saved}:{user:User;saved:()=>void}){
 return <details><summary>Account settings</summary>
  <WorkspaceForm path={"/admin/users/"+user.id} method="PUT" label="Save account" saved={saved}>
   <label>Name<input name="name" defaultValue={user.name} required/></label>
   <label>Email<input name="email" type="email" defaultValue={user.email} required/></label>
  </WorkspaceForm>
  {!user.disabled&&<WorkspaceForm path={"/admin/users/"+user.id+"/reset-password"} label="Issue temporary password">
   <p>This signs the user out and requires a password change at the next login.</p>
   <label><input type="checkbox" required/> Confirm password reset</label>
  </WorkspaceForm>}
 </details>;
}

export function ChangePassword(){
 const router=useRouter();
 const [problem,setProblem]=useState("");
 const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setProblem("");
  try{
   const user=await api<SessionUser>("/auth/change-password","POST",Object.fromEntries(new FormData(event.currentTarget)));
   router.replace(user.role==="superadmin"?"/platform":"/dashboard");
  }catch(error){setProblem(errorText(error));}finally{setBusy(false);}
 }
 return <section className="wrap narrow section"><div className="panel stack"><h1>Change password</h1>
  <form className="form" onSubmit={submit}>
   <label>Current password<input type="password" name="currentPassword" autoComplete="current-password" required/></label>
   <label>New password<input type="password" name="password" autoComplete="new-password" minLength={10} required/></label>
   {problem&&<p role="alert" className="error">{problem}</p>}
   <button className="button primary" disabled={busy}>Save password</button>
  </form>
 </div></section>;
}

export function Platform(){
 const router=useRouter();
 const [organizations,setOrganizations]=useState<Organization[]>(),[problem,setProblem]=useState("");
 const refresh=()=>api<{organizations:Organization[]}>("/platform/organizations")
  .then(result=>{setOrganizations(result.organizations);setProblem("");})
  .catch(error=>setProblem(errorText(error)));
 useEffect(()=>{void refresh();},[]);
 return <section className="wrap section stack"><h1>Platform management</h1>
  {problem&&<p className="error" role="alert">{problem} <Link href="/login?organization=platform">Platform sign-in</Link></p>}
  {organizations&&<>
   <div className="actions"><button className="button secondary" onClick={async()=>{await api("/auth/logout","POST");router.replace("/login?organization=platform");}}>Log out</button><Link href="/change-password">Change password</Link></div>
   <div className="panel group"><strong>{organizations.length} organizations</strong><strong>{organizations.filter(o=>o.status==="active").length} active</strong><strong>{organizations.reduce((total,o)=>total+(o.userCount||0),0)} organization users</strong></div>
   <div className="panel"><h2>Create organization</h2><WorkspaceForm path="/platform/organizations" label="Create organization" saved={refresh}>
    <label>Organization name<input name="name" required/></label><label>Slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label><label>Organization type<input name="type" required/></label>
   </WorkspaceForm></div>
   <div className="panel stack"><h2>Organizations</h2>{organizations.map(org=><details key={org.id}><summary>{org.name} · {org.slug} · {org.status}</summary>
    <WorkspaceForm path={"/platform/organizations/"+org.slug} method="PATCH" label={org.status==="active"?"Suspend organization":"Activate organization"} saved={refresh} transform={()=>({status:org.status==="active"?"suspended":"active"})}/>
    {org.status==="active"&&<WorkspaceForm path={"/platform/organizations/"+org.slug+"/admins"} label="Create tenant administrator" saved={refresh}>
     <label>Administrator name<input name="name" required/></label><label>Administrator email<input name="email" type="email" required/></label>
    </WorkspaceForm>}
   </details>)}</div>
  </>}
 </section>;
}
