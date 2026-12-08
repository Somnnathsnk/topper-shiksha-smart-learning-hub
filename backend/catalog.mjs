export const categories = [
  ["Robotics", "Build machines that move", "robotics", "8–12", 2499],
  ["STEM Education", "Make science happen", "stem", "7–10", 1999],
  ["Python Programming", "Write your first Python game", "python", "11–15", 2999],
  ["Scratch Programming", "Animate an interactive story", "scratch", "7–10", 1499],
  ["Web Development", "Build your first website", "web", "11–15", 2799],
  ["Arduino and IoT", "Make a smart room sensor", "arduino", "11–15", 3299],
  ["Vedic Mathematics", "Find patterns in mental math", "math", "8–12", 1799],
  ["Design and Animation", "Bring characters to life", "design", "8–12", 2199],
  ["Artificial Intelligence Basics", "Explore how machines learn", "ai", "11–15", 2999],
  ["Summer Camps", "Creative Technology Camp", "camp", "8–12", 3499]
];
const activities = [
  ["Build a wheel-and-axle model and compare how wheel size changes distance.", "Sketch a chassis, then attach a pair of wheels. Mark a start and finish line. Repeat three trials and record the distance each time."],
  ["Test how a paper bridge holds weight.", "Fold two identical sheets into different shapes. Add coins one at a time and compare how many each bridge supports."],
  ["Use variables and conditionals to make a guessing game.", "Store a secret number in a variable. Read a guess, convert it to a number, then compare it using if and else."],
  ["Make a sprite react to keyboard input.", "Add a character. Connect a key-pressed event to a movement block, then test each direction."],
  ["Build a personal project page with HTML and CSS.", "Use a heading, paragraph and list to describe your project. Style them, then check the layout at a narrow width."],
  ["Read light levels and trigger an LED.", "Inspect a sample sensor reading, choose a threshold, and compare when the LED should switch on."],
  ["Compare two strategies for multiplying by eleven.", "Write down the tens and ones digits. Add the digits and place the result between them, carrying when needed."],
  ["Turn three drawings into a looping animation.", "Draw a beginning, middle and end pose. Play them in order and adjust the timing between poses."],
  ["Train a classifier with illustrated examples.", "Label simple shapes. Hold back some examples, train on the rest and test how the classifier handles the examples it has never seen."],
  ["Design a prototype that solves a school problem.", "Choose a problem, sketch two solutions and build the simpler model. Show a peer and record one suggested improvement."]
];
export const isoLater = (days, hour = 11) => {
  const date = new Date(); date.setUTCDate(date.getUTCDate() + days); date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};
export const catalog = categories.map(([category,title,id,age,price], index) => ({
  id, category, title, age, price, duration: index === 9 ? "1 week" : "4 weeks",
  level: [2,4,5,8].includes(index) ? "Intermediate" : "Beginner",
  trainer: ["Mira Rao","Arun Shah","Kavya Nair","Dev Iyer","Tara Menon"][index % 5],
  trainerId: "trainer-" + index % 5, description: activities[index][0],
  lessons: [
    { id: "explore", title: "Explore the challenge", text: activities[index][0] },
    { id: "build", title: "Build and test", text: activities[index][1] },
    { id: "reflect", title: "Share your results", text: "Record what you tried, what changed, and one improvement you would test next time." }
  ], outcomes: [activities[index][0],"Explain your choices using evidence from a test."],
  batches: [{id: "weekend", title: "Weekend studio", schedule: "Saturday · 11:00 AM IST"}, {id:"weekday",title:"After-school studio",schedule:"Wednesday · 5:00 PM IST"}],
  published: true
}));
