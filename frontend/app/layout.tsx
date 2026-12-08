import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import "./enhancement.css";
import "./attendance.css";
import { PublicChrome, Notices } from "../ui/chrome";
import { PublicDemoNotice } from "../ui/flows";
const title="Topper Shiksha | Smart Learning Hub";
const description="Independent EdTech demonstration for hands-on learning, attendance, and classroom management.";
export const metadata: Metadata={
 title,description,
 metadataBase:new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL?"https://"+process.env.VERCEL_PROJECT_PRODUCTION_URL:"http://localhost:3200"),
 openGraph:{title,description,type:"website",images:[{url:"/robotics-lab.png",alt:"Learners building a robotics project"}]},
 twitter:{card:"summary_large_image",title,description,images:["/robotics-lab.png"]}
};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{__html:"try{document.documentElement.dataset.theme=localStorage.getItem('hub-theme')||'light'}catch{}"}}/><a className="skip" href="#main">Skip to content</a><PublicDemoNotice/><PublicChrome part="header"/><main id="main">{children}</main><PublicChrome part="footer"/><Notices/></body></html>;
}
