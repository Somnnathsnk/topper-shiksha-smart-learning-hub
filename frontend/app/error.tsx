"use client";
import Link from "next/link";
import {RefreshCw} from "lucide-react";
export default function ErrorPage({reset}:{error:Error & {digest?:string};reset:()=>void}){return <section className="wrap narrow section"><div className="panel stack"><h1>This page couldn’t load</h1><p>Retry the page or return to the homepage.</p><div className="actions"><button className="button primary" onClick={reset}><RefreshCw size={17}/> Try again</button><Link className="button secondary" href="/">Go home</Link></div></div></section>;}
