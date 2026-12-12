import Link from "next/link";
import {notFound} from "next/navigation";
import {Catalog,Demo,Inquiry,Login,PageTop} from "../../ui/flows";
import Dashboard from "../../ui/dashboard";
import {ChangePassword,Platform} from "../../ui/tenant-admin";
const staticPages:Record<string,{title:string;label:string;intro:string;sections?:[string,string][]}> = {
 about:{title:"Learn by making",label:"ABOUT THE HUB",intro:"Topper Shiksha Smart Learning Hub is an independent technical demonstration inspired by activity-led education in Bengaluru.",sections:[["Build, test and explain","Learners make prototypes, record results and share what they would improve."],["Learn with a guardian","Guardians create learner profiles and follow progress from their own dashboard."]]},
 programs:{title:"Learning beyond the lesson",label:"PROGRAMS",intro:"Explore short holiday studios and programs for schools."},
 "summer-camps":{title:"Creative Technology Camp",label:"SUMMER CAMPS",intro:"A sample one-week learning program for ages 8–12.",sections:[["Design a prototype","Choose a school problem, sketch two ideas and build a model."],["Show your work","Share what worked, collect feedback and present your prototype."]]},
 schools:{title:"School partnerships",label:"FOR SCHOOLS",intro:"Use this demonstration inquiry form to describe a hands-on workshop for your school."},
 contact:{title:"Contact the hub",label:"CONTACT",intro:"Send an inquiry about courses, demo classes or this technical demonstration."},
 privacy:{title:"Privacy policy",label:"DEMONSTRATION POLICY",intro:"Use fictional information when exploring this demonstration.",sections:[["What the hub stores","The hub stores account and guardian-consent details, course activity, inquiries and booking information needed to demonstrate the workflows."],["Learner privacy","Only linked guardians and assigned staff can access learner activity. This demonstration has no public learner leaderboard."]]},
 terms:{title:"Terms and conditions",label:"DEMONSTRATION TERMS",intro:"The hub is an independent technical demonstration and is unaffiliated with the referenced company.",sections:[["Using the hub","Use fictional details and obtain guardian permission before creating learner profiles."],["Test payments","Use the simulator or Razorpay test credentials. Courses, batches and credentials are for demonstration."]]}
};
export default async function Route({params,searchParams}:{params:Promise<{page:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {page}=await params;const q=await searchParams;
 const param=(key:string)=>typeof q[key]==="string"?q[key]:undefined;
 if(page==="courses")return <Catalog initial={param("category")} initialAge={param("age")} initialQuery={param("q")}/>;
 if(page==="demo")return <Demo course={param("course")}/>;
 if(["login","register","forgot","reset"].includes(page))return <Login mode={page} next={param("next")} token={param("token")} initialOrganization={param("organization")}/>;
 if(page==="platform")return <Platform/>;
 if(page==="change-password")return <ChangePassword/>;
 if(page==="dashboard")return <Dashboard/>;
 if(!Object.hasOwn(staticPages,page))notFound();
 const data=staticPages[page];
 return <><PageTop label={data.label} title={data.title}>{data.intro}</PageTop><section className="wrap narrow section stack">{data.sections?.map(([h,p])=><article className="panel" key={h}><h3>{h}</h3><p>{p}</p></article>)}{["contact","schools"].includes(page)&&<div className="panel"><Inquiry school={page==="schools"}/></div>}{page==="programs"&&<div className="feature-pair"><article><h3>Summer camps</h3><Link className="link" href="/summer-camps">Explore camps</Link></article><article><h3>School partnerships</h3><Link className="link" href="/schools">Plan a workshop</Link></article></div>}{page==="summer-camps"&&<Link className="button primary" href="/courses/camp">View camp details</Link>}</section></>;
}
