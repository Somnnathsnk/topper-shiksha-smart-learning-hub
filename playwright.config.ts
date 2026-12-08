import {defineConfig,devices} from "@playwright/test";
const webPort=process.env.HUB_TEST_WEB_PORT || "3100";
const apiPort=process.env.HUB_TEST_API_PORT || "4100";
const activeURL=process.env.HUB_TEST_BASE_URL;
const baseURL=activeURL||"http://localhost:"+webPort;
const apiURL="http://127.0.0.1:"+apiPort;
export default defineConfig({
  testDir:"./tests",
  use:{baseURL},
  webServer:activeURL?undefined:[
    {command:"node backend/server.mjs",url:apiURL+"/api/health",env:{PORT:apiPort,WEB_ORIGIN:baseURL,DATA_FILE:".data/browser-tests.json",MONGO_URI:"",NODE_ENV:"development"},timeout:120000,reuseExistingServer:process.env.HUB_TEST_REUSE==="1"},
    {command:"node node_modules/next/dist/bin/next dev frontend -p "+webPort,url:baseURL,env:{API_ORIGIN:apiURL},timeout:120000,reuseExistingServer:process.env.HUB_TEST_REUSE==="1"}
  ],
  projects:[{name:"chromium",use:{...devices["Desktop Chrome"],channel:process.env.PLAYWRIGHT_CHANNEL || undefined}}]
});
