"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight, CalendarDays, Check, Clock, Eye, EyeOff, Users } from "lucide-react";
import { api, errorText, type User, type SessionUser } from "./api";
import { CourseCard, price, topics, type Course } from "./catalog";
export const ages=["7–10","8–12","11–15"];
export const fieldValues=(form:HTMLFormElement)=>Object.fromEntries(new FormData(form));
export function PageTop({label,title,children}:{label:string;title:string;children?:ReactNode}){return <div className="page-top"><div className="wrap"><span className="eyebrow">{label}</span><h1>{title}</h1>{children&&<p>{children}</p>}</div></div>;}
export function Busy(){return <div className="skeleton" aria-label="Loading" aria-busy="true"/>;}
export function AgeSelect({name="age",empty=false,label="Age group"}:{name?:string;empty?:boolean;label?:string}){return <select name={name} aria-label={label} required={!empty} defaultValue=""><option value="" disabled={!empty}>{empty?"All ages":"Choose age group"}</option>{ages.map(x=><option key={x}>{x}</option>)}</select>;}
export function useRemote<T>(path:string|null):{data?:T;error?:string}{
 const [current,setCurrent]=useState<{path:string;data?:T;error?:string}>();
 useEffect(()=>{if(!path)return;let active=true;api<T>(path).then(data=>{if(active)setCurrent({path,data});}).catch(error=>{if(active)setCurrent({path,error:errorText(error)});});return()=>{active=false;};},[path]);
 return current?.path===path?current:{};
}
export function Catalog({initial="",initialAge="",initialQuery=""}:{initial?:string;initialAge?:string;initialQuery?:string}){
 const [category,setCategory]=useState(initial),[age,setAge]=useState(initialAge),[query,setQuery]=useState(initialQuery),[sort,setSort]=useState(""),[page,setPage]=useState(1);
 const {data,error}=useRemote<{items:Course[];total:number}>("/courses?"+new URLSearchParams({category,age,q:query,sort,page:String(page)}));
 return <><PageTop label="COURSES" title="Find your next project">Explore hands-on programs by interest, age group and experience.</PageTop><section className="wrap section"><div className="filters"><input aria-label="Search courses" placeholder="Search courses" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/><select aria-label="Category" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">All categories</option>{topics.map(([x])=><option key={x}>{x}</option>)}</select><select aria-label="Age group" value={age} onChange={e=>{setAge(e.target.value);setPage(1);}}><option value="">All ages</option>{ages.map(x=><option key={x}>{x}</option>)}</select><select aria-label="Sort courses" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="">Featured</option><option value="price">Price low to high</option><option value="title">Title A to Z</option></select></div>{error?<p role="alert" className="error">{error}</p>:!data?<Busy/>:data.items.length?<div className="cards">{data.items.map(course=><CourseCard key={course.id} course={course}/>)}</div>:<p className="panel">No courses match those filters. Try a different age group or clear the search.</p>}{data&&data.total>6&&<div className="pagination"><button className="button secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {Math.ceil(data.total/6)}</span><button className="button secondary" disabled={page*6>=data.total} onClick={()=>setPage(page+1)}>Next</button></div>}</section></>;
}
type Order={id:string;mode:string;key?:string;remoteId?:string;amount:number};
type RazorpayOptions={key?:string;order_id?:string;amount:number;currency:string;name:string;handler:(r:{razorpay_payment_id:string;razorpay_signature:string})=>void;modal:{ondismiss:()=>void}};
async function openRazorpay(order:Order,verified:(paymentId:string,signature:string)=>void,dismiss:()=>void){
 const browser=window as Window & {Razorpay?:new (opts:RazorpayOptions)=>{open:()=>void}};
 if(!browser.Razorpay) await new Promise<void>((resolve,reject)=>{const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";script.onload=()=>resolve();script.onerror=()=>reject(new Error("Checkout could not be loaded"));document.head.append(script);});
 if(!browser.Razorpay) throw new Error("Checkout could not be loaded");
 new browser.Razorpay({key:order.key,order_id:order.remoteId,amount:order.amount,currency:"INR",name:"Smart Learning Hub (test)",handler:r=>verified(r.razorpay_payment_id,r.razorpay_signature),modal:{ondismiss:dismiss}}).open();
}
export function CourseDetail({id}:{id:string}){
 const {data:c,error}=useRemote<Course>("/courses/"+encodeURIComponent(id));
 const {data:user}=useRemote<User>("/auth/me");
 const {data:dash}=useRemote<{children:User[]}>("/dashboard");
 const {data:health}=useRemote<{payments:string}>("/health");
 const [order,setOrder]=useState<Order>(),[busy,setBusy]=useState(false),router=useRouter();
 if(error)return <section className="wrap section"><p className="error">{error}</p><Link className="link" href="/courses">Back to courses</Link></section>;
 if(!c)return <section className="wrap section"><Busy/></section>;
 const verify=async(paymentId?:string,signature?:string)=>{setBusy(true);try{await api("/orders/"+order?.id+"/verify","POST",{paymentId,signature});toast.success("Enrollment confirmed");router.push("/dashboard");}catch(e){toast.error(errorText(e));}finally{setBusy(false);}};
 const create=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setBusy(true);try{setOrder(await api<Order>("/orders","POST",{...fieldValues(e.currentTarget),courseId:c.id}));}catch(err){toast.error(errorText(err));}finally{setBusy(false);}};
 return <><PageTop label={c.category.toUpperCase()} title={c.title}>{c.description}</PageTop><div className="wrap section split"><div className="stack"><div className="panel"><div className="meta"><span><Users size={18}/> Ages {c.age}</span><span><Clock size={18}/> {c.duration}</span><span>{c.level}</span></div><br/><h2>What you’ll learn</h2>{c.outcomes.map(x=><p key={x} className="group"><Check size={16}/> {x}</p>)}<div className="course-instructor"><span className="workspace-avatar">{c.trainer.split(" ").map(word=>word[0]).slice(0,2).join("")}</span><div><strong>{c.trainer}</strong><p>Course trainer</p></div></div></div><div className="panel"><h3>Curriculum</h3>{c.lessons.map((l,index)=><details key={l.id}><summary>{l.title}{index===0?" · Demo lesson":""}</summary><p>{index===0?l.text:"Enroll to open the full lesson in your course player."}</p></details>)}</div></div><aside className="panel stack sticky-enrollment"><h3>{price(c.price)}</h3><Link className="button secondary" href={"/demo?course="+c.id}><CalendarDays size={18}/> Book Free Demo</Link>{!user?<Link className="button primary" href={"/login?next="+encodeURIComponent("/courses/"+c.id)}>Log in to enroll <ArrowRight size={18}/></Link>:user.role==="student"||user.role==="parent"?order?<div className="stack"><p className="notice">{order.mode==="simulation"?"Simulated checkout · No money is charged.":order.mode==="free"?"Free enrollment":"Razorpay test checkout"}</p><p>Amount · {price(order.amount/100)}</p><button disabled={busy} className="button primary" onClick={()=>order.mode==="razorpay"?openRazorpay(order,verify,()=>toast.info("Checkout closed. You can retry this order.")).catch(e=>toast.error(errorText(e))):void verify()}>{order.mode==="simulation"?"Confirm simulated payment":order.mode==="free"?"Confirm enrollment":"Open test checkout"}</button><button disabled={busy} className="button secondary" onClick={async()=>{try{await api("/orders/"+order.id+"/cancel","POST",{});setOrder(undefined);}catch(e){toast.error(errorText(e));}}}>Back to batch selection</button></div>:<form className="form" onSubmit={create}><label>Batch<select name="batchId" required>{c.batches.map(b=><option key={b.id} value={b.id}>{b.title} · {b.schedule}</option>)}</select></label>{user.role==="parent"?<label>Learner<select name="studentId" required><option value="">Choose a linked learner</option>{dash?.children.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>:<input type="hidden" name="studentId" value={user.id}/>} {user.role==="parent"&&!dash?.children.length&&<Link className="link" href="/dashboard">Add a learner in your dashboard</Link>}<button disabled={busy||health?.payments==="unavailable"} className="button primary">Review enrollment</button></form>:<Link className="button primary" href="/dashboard">Open dashboard</Link>}</aside></div></>;
}
const dateLabel=(x:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(x))+" IST";
export function Demo({course}:{course?:string}){
 const {data:listing}=useRemote<{items:Course[]}>("/courses?page=1");
 const {data:second}=useRemote<{items:Course[]}>("/courses?page=2");
 const {data:slots,error}=useRemote<string[]>("/demo-slots");
 const [step,setStep]=useState(1),[selected,setSelected]=useState(course||""),[reference,setReference]=useState(""),[busy,setBusy]=useState(false),[problem,setProblem]=useState("");
 const courses=[...(listing?.items||[]),...(second?.items||[])];
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setProblem("");try{const data=await api<{reference:string}>("/demo-bookings","POST",{...fieldValues(e.currentTarget),courseId:selected});setReference(data.reference);setStep(3);}catch(e){setProblem(errorText(e));}finally{setBusy(false);}}
 return <><PageTop label="FREE DEMO" title="Try a hands-on class">Choose a course and a time that works for your family.</PageTop><div className="wrap narrow section"><div className="panel stack"><span className="eyebrow">STEP {step} OF 3</span>{step===1?<form className="form" onSubmit={e=>{e.preventDefault();setStep(2);}}><label>Course<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button className="button primary">Choose a time <ArrowRight size={18}/></button></form>:step===2?<form className="form" onSubmit={submit}><label>Guardian name<input name="name" required maxLength={240}/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone" type="tel" pattern="[+0-9 ]{10,16}" required/></label><label>Learner age group<AgeSelect label="Learner age group"/></label><label>Preferred demo slot<select name="slot" required><option value="">Select a slot</option>{slots?.map(s=><option key={s} value={s}>{dateLabel(s)}</option>)}</select></label>{(error||problem)&&<p className="error" role="alert">{error||problem}</p>}<div className="actions"><button type="button" className="button secondary" onClick={()=>setStep(1)}>Back</button><button disabled={busy} className="button primary">Confirm booking</button></div></form>:<><h2>Booking received</h2><p>Save your reference <strong>{reference}</strong>. Your booking is pending confirmation.</p><Link className="link" href="/courses">Explore courses</Link></>}</div></div></>;
}
const authForm=z.object({email:z.email(),password:z.string().min(10,"Use at least 10 characters"),name:z.string().max(240)});
type AuthForm=z.infer<typeof authForm>;
export function Login({mode,next,token,initialOrganization}:{mode:string;next?:string;token?:string;initialOrganization?:string}){
 const router=useRouter(),{data:health}=useRemote<{demo:boolean;publicDemo:boolean;tenantMode?:boolean}>("/health");
 const [organization,setOrganization]=useState(initialOrganization||"topper-shiksha");
 const destination=next&&/^\/courses\/[a-zA-Z0-9-]+$/.test(next)?next:"/dashboard";
 const [busy,setBusy]=useState(false),[problem,setProblem]=useState(""),[message,setMessage]=useState(""),[preview,setPreview]=useState(""),[showPassword,setShowPassword]=useState(false);
 const form=useForm<AuthForm>({resolver:zodResolver(authForm),defaultValues:{email:mode==="reset"?"reset@example.com":"",password:mode==="forgot"?"placeholder":"",name:""}});
 async function send(credentials:AuthForm){
  setBusy(true);setProblem("");setMessage("");setPreview("");
  try{
   if(mode==="forgot"){const res=await api<{message:string;preview?:string}>("/auth/forgot","POST",{email:credentials.email,organization});setMessage(res.message);setPreview(res.preview||"");}
   else if(mode==="reset"){await api("/auth/reset","POST",{password:credentials.password,token,organization});toast.success("Password updated");router.push("/login");}
   else{const user=await api<SessionUser>("/auth/"+(mode==="register"?"register":"login"),"POST",{...credentials,organization});router.push(user.mustChangePassword?"/change-password":user.role==="superadmin"?"/platform":destination);}
  }catch(e){setProblem(errorText(e));}finally{setBusy(false);}
 }
 async function enterPublicDemo(role:string){
  setBusy(true);setProblem("");
  try{await api("/auth/demo","POST",{role});router.push(destination);}
  catch(error){setProblem(errorText(error));}
  finally{setBusy(false);}
 }
 if(health?.publicDemo)return <><PageTop label="PUBLIC DEMONSTRATION" title="Explore a demo workspace">Choose a role to enter with fictional records. Changes and payments are disabled.</PageTop><section className="wrap narrow section"><div className="panel stack"><h2>Choose a role</h2><div className="group">{["student","parent","trainer","admin"].map(role=><button key={role} disabled={busy} className="button secondary capitalize" onClick={()=>enterPublicDemo(role)}>{role==="admin"?"Administrator":role}</button>)}</div>{problem&&<p className="error" role="alert">{problem}</p>}</div></section></>;
 if(mode==="register"&&health?.tenantMode)return <section className="wrap narrow section"><div className="panel"><h1>Request an account</h1><p>Contact your organization administrator for access.</p><Link href="/login">Back to login</Link></div></section>;
 const title=({register:"Create a guardian account",forgot:"Reset your password",reset:"Choose a new password"} as Record<string,string>)[mode]||"Welcome back";
 return <><PageTop label="SMART LEARNING HUB" title={title}>{mode==="register"?"Start with your guardian account. Add a child profile after signing in.":undefined}</PageTop><section className="wrap narrow section"><div className="panel stack"><form className="form" onSubmit={form.handleSubmit(send)}>{health?.tenantMode&&mode!=="reset"&&<label>Organization slug<input value={organization} onChange={event=>setOrganization(event.target.value)} required autoComplete="organization"/></label>}{mode==="register"&&<label>Guardian name<input autoComplete="name" required {...form.register("name")}/></label>}{mode!=="reset"&&<label>Email<input type="email" autoComplete="email" required {...form.register("email")}/><span className="error">{form.formState.errors.email?.message}</span></label>}{mode!=="forgot"&&<label>Password<span className="password-field"><input type={showPassword?"text":"password"} autoComplete={mode==="login"?"current-password":"new-password"} required {...form.register("password")}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></span><span className="error">{form.formState.errors.password?.message}</span></label>}{problem&&<p className="error" role="alert">{problem}</p>}{message&&<p role="status">{message}</p>}{preview&&<a className="link" href={preview}>Open development reset preview</a>}<button className="button primary" disabled={busy}>{mode==="login"?"Log in":mode==="forgot"?"Request reset":mode==="reset"?"Set password":"Create account"}</button></form>{mode==="login"?<div className="actions">{health&&!health.tenantMode&&<Link className="link" href={"/register"+(next?"?next="+encodeURIComponent(next):"")}>Create account</Link>}<Link className="link" href={"/forgot?organization="+encodeURIComponent(organization)}>Forgot password?</Link></div>:<Link className="link" href="/login">Back to login</Link>}{mode==="login"&&health?.demo&&<div className="notice"><h3>Development quick login</h3><div className="group">{["student","parent","trainer","admin"].map(role=><button key={role} disabled={busy} className="button secondary capitalize" onClick={()=>send({email:role+"@example.com",password:"Demo@12345",name:""})}>{role}</button>)}</div></div>}</div></section></>;
}
export function Inquiry({school=false}:{school?:boolean}){
 const [sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <>{sent?<p className="notice" role="status">Your message has been received.</p>:<form className="form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{await api("/inquiries","POST",{...fieldValues(e.currentTarget),kind:school?"school":"contact"});setSent(true);}catch(e){setError(errorText(e));}finally{setBusy(false);}}}><label>Name<input required name="name"/></label><label>Email<input required name="email" type="email"/></label><label>{school?"School and workshop goals":"Message"}<textarea name="message" required minLength={10} maxLength={2000}/></label>{error&&<p role="alert" className="error">{error}</p>}<button disabled={busy} className="button primary">Send inquiry</button></form>}</>;
}

export function FeaturedCourses(){
 const {data,error}=useRemote<{items:Course[]}>("/courses");
 if(error)return <div className="panel"><p>Featured courses couldn’t load.</p><Link className="link" href="/courses">Open catalog</Link></div>;
 if(!data)return <div className="cards"><Busy/><Busy/><Busy/></div>;
 if(!data.items.length)return <p className="workspace-empty">New courses will appear here when published.</p>;
 return <div className="cards">{data.items.slice(0,3).map(course=><CourseCard key={course.id} course={course}/>)}</div>;
}
export function PublicDemoNotice(){
 const {data}=useRemote<{publicDemo:boolean}>("/health");
 if(!data?.publicDemo)return null;
 return <aside className="public-demo-notice">Independent read-only demonstration · Fictional records · <Link href="/login">Choose a demo role</Link></aside>;
}
