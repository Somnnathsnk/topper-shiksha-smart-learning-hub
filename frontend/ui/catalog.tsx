import { Bot, FlaskConical, Code2, Puzzle, Globe2, Cpu, Calculator, Palette, BrainCircuit, Tent, ArrowUpRight, Clock, Users } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
export const topics=[
 ["Robotics",Bot,"lilac"],["STEM Education",FlaskConical,"mint"],["Python Programming",Code2,"blue"],
 ["Scratch Programming",Puzzle,"peach"],["Web Development",Globe2,"blue"],["Arduino and IoT",Cpu,"lilac"],
 ["Vedic Mathematics",Calculator,"mint"],["Design and Animation",Palette,"peach"],["Artificial Intelligence Basics",BrainCircuit,"lilac"],["Summer Camps",Tent,"mint"]
] as const;
export type Course = {id:string;title:string;description:string;category:string;age:string;price:number;duration:string;level:string;trainer:string;trainerId:string;published:boolean;lessons:{id:string;title:string;text:string}[];outcomes:string[];batches:{id:string;title:string;schedule:string}[]};
export const price=(amount:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(amount);
export function CourseCard({course}:{course:Pick<Course,"id"|"title"|"description"|"category"|"age"|"price"|"duration"|"level"> & {trainer?:string}}){
 const [,Icon,tone]=topics.find(([name])=>name===course.category)||topics[0];
 return <article className="course-card"><Link aria-label={course.title} href={"/courses/"+course.id} className={"course-art "+tone+(course.category==="Robotics"?" has-photo":"")}>{course.category==="Robotics"?<Image src="/robotics-lab.png" alt="" fill sizes="(max-width: 600px) 95vw, 370px"/>:<Icon size={69} strokeWidth={1.3}/>} <span>{course.level}</span></Link><div className="card-body"><p className="eyebrow">{course.category}</p><h3><Link href={"/courses/"+course.id}>{course.title}</Link></h3><p>{course.description}</p>{course.trainer&&<span className="course-trainer"><Users size={14}/>{course.trainer}</span>}<div className="meta"><span><Users size={15}/> Ages {course.age}</span><span><Clock size={15}/> {course.duration}</span></div><div className="card-bottom"><strong>{price(course.price)}</strong><Link aria-label={"View "+course.title} className="button secondary" href={"/courses/"+course.id}>View course <ArrowUpRight size={16}/></Link></div></div></article>;
}
