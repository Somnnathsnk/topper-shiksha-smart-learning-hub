import { createApp } from "./app.mjs";
import { openStore } from "./store.mjs";
import { seed } from "./seed.mjs";

const publicDemo=process.env.PUBLIC_DEMO==="true";
const memory=process.env.PUBLIC_DEMO_MEMORY==="true";
if(memory&&!publicDemo)throw new Error("PUBLIC_DEMO_MEMORY requires PUBLIC_DEMO=true");
if(memory&&process.env.MONGO_URI)throw new Error("Unset PUBLIC_DEMO_MEMORY before configuring MONGO_URI");
const store=await openStore({publicDemo,memory});
if((publicDemo||process.env.NODE_ENV!=="production")&&store.read().users.length===0)await seed(store,{publicDemo});
const port=Number(process.env.PORT||4000);
createApp(store).listen(port,process.env.API_BIND_HOST||"0.0.0.0",()=>console.log(JSON.stringify({event:"api.ready",port})));
