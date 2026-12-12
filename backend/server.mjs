import { createApp } from "./app.mjs";
import { openStore } from "./store.mjs";
import { seed } from "./seed.mjs";
import { defaultSlug, openTenantStore } from "./tenants.mjs";

const publicDemo=process.env.PUBLIC_DEMO==="true";
const memory=process.env.PUBLIC_DEMO_MEMORY==="true";
const tenantMode=process.env.TENANT_MODE==="true";
if(tenantMode&&(publicDemo||memory))throw new Error("Tenant mode requires the demo settings to be disabled");
if(memory&&!publicDemo)throw new Error("PUBLIC_DEMO_MEMORY requires PUBLIC_DEMO=true");
if(memory&&process.env.MONGO_URI)throw new Error("Unset PUBLIC_DEMO_MEMORY before configuring MONGO_URI");
const store=tenantMode?await openTenantStore(process.env.MONGO_URI):await openStore({publicDemo,memory});
if(tenantMode)await store.withWorkspace(defaultSlug,()=>{},{includeSuspended:true});
else if((publicDemo||process.env.NODE_ENV!=="production")&&store.read().users.length===0)await seed(store,{publicDemo});
const port=Number(process.env.PORT||4000);
createApp(store).listen(port,process.env.API_BIND_HOST||"0.0.0.0",()=>console.log(JSON.stringify({event:"api.ready",port})));
