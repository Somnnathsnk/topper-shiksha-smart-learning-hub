export async function api<T>(path:string,method="GET",body?:unknown):Promise<T>{
 const response=await fetch("/api"+path,{method,headers:body===undefined?{}:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
 const data=await response.json().catch(()=>({error:"The service is unavailable. Please try again."}));
 if(!response.ok) throw new Error(data.error||"Request failed");
 return data;
}
export const errorText=(error:unknown)=>error instanceof Error?error.message:"Something went wrong.";
export type User={id:string;role:"student"|"parent"|"trainer"|"admin";name:string;email:string;age?:string;parentId?:string;disabled?:boolean};
export type SessionUser=Omit<User,"role">&{role:User["role"]|"superadmin";mustChangePassword?:boolean};
export type Row={id:string;[key:string]:unknown};
