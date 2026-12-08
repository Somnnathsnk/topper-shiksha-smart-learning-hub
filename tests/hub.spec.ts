import {expect,test} from "@playwright/test";
test("mobile navigation reaches searchable courses",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/");
 await expect(page.getByRole("heading",{name:/Learn Today/})).toBeVisible();
 await page.getByRole("button",{name:"Toggle navigation"}).click();
 await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Courses"}).click();
 await page.getByRole("textbox",{name:"Search courses"}).fill("wheel");
 await expect(page.getByRole("heading",{name:"Build machines that move"})).toBeVisible();
});
test("student quick login opens the seeded course player",async({page})=>{
 await page.goto("/login");
 await page.getByRole("button",{name:"student",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Welcome, Ishaan"})).toBeVisible();
 await page.getByRole("button",{name:"Continue learning"}).click();
 await expect(page.getByRole("link",{name:"Download lesson notes"})).toBeVisible();
});
test("demo booking confirms a reference",async({page})=>{
 await page.goto("/demo");
 await page.getByRole("combobox",{name:"Course",exact:true}).selectOption("robotics");
 await page.getByRole("button",{name:"Choose a time"}).click();
 await page.getByLabel("Guardian name").fill("Demo Guardian");
 await page.getByLabel("Email").fill("test-"+Date.now()+"@example.org");
 await page.getByLabel("Phone").fill("9876543210");
 await page.getByLabel("Learner age group").selectOption("8–12");
 await page.getByRole("combobox",{name:"Preferred demo slot"}).selectOption({index:1});
 await page.getByRole("button",{name:"Confirm booking"}).click();
 await expect(page.getByText(/DEMO-[A-F0-9]+/)).toBeVisible();
});
