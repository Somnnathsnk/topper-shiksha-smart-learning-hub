"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, BookOpen, Menu, Moon, Sun, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
const themeEvent="hub-theme";
const subscribe=(listener:()=>void)=>{window.addEventListener(themeEvent,listener);return()=>window.removeEventListener(themeEvent,listener);};
export function useTheme(){
 const dark=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.theme==="dark",()=>false);
 return {dark,toggle:()=>{const theme=dark?"light":"dark";document.documentElement.dataset.theme=theme;try{localStorage.setItem(themeEvent,theme);}catch{}window.dispatchEvent(new Event(themeEvent));}};
}
export function PublicChrome({part}:{part:"header"|"footer"}){return usePathname()==="/dashboard"?null:part==="header"?<Header/>:<Footer/>;}
import { Toaster } from "sonner";
export function Brand({compact=false}:{compact?:boolean}){return <Link href="/" className="brand" aria-label="Topper Shiksha home"><span className="logo"><BookOpen size={21}/><i/></span>{!compact&&<span>Topper Shiksha<small>SMART LEARNING HUB</small></span>}</Link>;}
const links=[["Home","/"],["Courses","/courses"],["Programs","/programs"],["About","/about"],["Contact","/contact"]];
export function Header(){
 const path=usePathname(),[open,setOpen]=useState(false),{dark,toggle}=useTheme();
 return <header className="site-header"><div className="wrap nav"><Brand/><nav aria-label="Main navigation" className={open?"navlinks open":"navlinks"}>{links.map(([label,href])=><Link key={href} onClick={()=>setOpen(false)} className={path===href?"active":""} href={href}>{label}</Link>)}<Link onClick={()=>setOpen(false)} className="mobile-only" href="/login">Log in</Link><Link onClick={()=>setOpen(false)} className="mobile-only" href="/demo">Book Free Demo</Link></nav><div className="nav-actions"><button className="icon-button" aria-label="Toggle color theme" aria-pressed={dark} onClick={toggle}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button><Link className="login-link" href="/login">Log in</Link><Link className="button primary nav-demo" href="/demo">Book Free Demo <ArrowUpRight size={16}/></Link><button className="icon-button mobile-only" aria-expanded={open} aria-label="Toggle navigation" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div></div></header>;
}
export function Footer(){return <footer><div className="wrap footer-grid"><div><Brand/><p>Hands-on technology education for curious young minds.</p></div><div><strong>Explore</strong><Link href="/courses">Courses</Link><Link href="/summer-camps">Summer Camps</Link><Link href="/schools">School Partnerships</Link></div><div><strong>Get in touch</strong><Link href="/contact">Contact</Link><Link href="/demo">Book Free Demo</Link><Link href="/dashboard">Dashboard</Link></div><div><strong>Information</strong><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms and Conditions</Link></div></div><div className="wrap footer-bottom">© 2026 Topper Shiksha Smart Learning Hub · Independent technical demonstration</div></footer>}
export function Notices(){return <Toaster richColors position="bottom-right"/>;}
