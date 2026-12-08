import Link from "next/link";
import {ArrowRight,Compass} from "lucide-react";
export default function NotFound(){return <section className="wrap narrow section"><div className="panel stack"><span className="metric-icon lilac"><Compass size={20}/></span><h1>Page not found</h1><p>Try the homepage or browse the course catalog.</p><div className="actions"><Link className="button primary" href="/">Go home <ArrowRight size={17}/></Link><Link className="button secondary" href="/courses">Browse courses</Link></div></div></section>;}
