import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.HUB_DIST_DIR || ".next",
  async rewrites() {
    const configured=process.env.API_ORIGIN;
    const hosted=process.env.VERCEL==="1";
    if(hosted&&!configured)throw new Error("API_ORIGIN is required on Vercel");
    const upstream=new URL(configured||"http://127.0.0.1:4000");
    if(upstream.pathname!=="/"||upstream.search||upstream.hash||upstream.username||upstream.password||
      (hosted?upstream.protocol!=="https:":!["http:","https:"].includes(upstream.protocol)))throw new Error("API_ORIGIN must be a bare API origin using HTTPS in hosted environments");
    return [{source:"/api/:path*",destination:upstream.origin+"/api/:path*"}];
  },
};
export default config;
