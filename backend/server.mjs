import { createApp } from "./app.mjs";
import { openStore } from "./store.mjs";
import { seed } from "./seed.mjs";

const publicDemo=process.env.PUBLIC_DEMO==="true";
const store=await openStore({publicDemo});
if((publicDemo||process.env.NODE_ENV!=="production")&&store.read().users.length===0)await seed(store,{publicDemo});
const port=Number(process.env.PORT||4000);
createApp(store).listen(port,process.env.API_BIND_HOST||"0.0.0.0",()=>console.log(JSON.stringify({event:"api.ready",port})));
