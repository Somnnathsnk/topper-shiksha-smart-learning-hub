import mongoose from "mongoose";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { catalog } from "./catalog.mjs";

export async function openStore({ memory = false, publicDemo = false } = {}) {
  const path = resolve(process.env.DATA_FILE || ".data/hub.json");
  let model;
  const recordId=publicDemo?"public-demo-v1":"hub";
  if(publicDemo && !memory && !process.env.MONGO_URI) throw new Error("Public demo requires an isolated MongoDB database");
  if (!memory && process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI,publicDemo?{dbName:"topper_shiksha_demo",serverSelectionTimeoutMS:15000}:{serverSelectionTimeoutMS:15000});
    const schema = new mongoose.Schema({
      _id: String, state: { type: mongoose.Schema.Types.Mixed, required: true }
    }, { timestamps: true });
    model = mongoose.models.Hub || mongoose.model("Hub", schema);
  } else if (!memory && process.env.NODE_ENV === "production") {
    throw new Error("MONGO_URI is required in production");
  }
  const initial = () => ({
    courses: structuredClone(catalog), users: [], bookings: [], inquiries: [],
    enrollments: [], orders: [], attendance: [], classes: [], assignments: [],
    submissions: [], quizzes: [], attempts: [], notifications: [], audit: []
  });
  const record = model ? await model.findById(recordId).lean() : null;
  let state = record?.state || initial();
  if(publicDemo&&record&&state.seedVersion!=="fictional-public-v1")throw new Error("Public demo database record is not a recognized fictional fixture");
  if (!memory && !model) {
    try { state = JSON.parse(await readFile(path, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  let queue = Promise.resolve();
  return {
    read: () => structuredClone(state),
    change(fn) {
      const operation = queue.then(async () => {
        const draft = structuredClone(state);
        const result = await fn(draft);
        if (model) await model.replaceOne({_id:recordId}, {_id:recordId, state:draft}, {upsert:true});
        else if (!memory) {
          await mkdir(dirname(path), {recursive:true});
          await writeFile(path + ".tmp", JSON.stringify(draft), {mode:0o600});
          await rename(path + ".tmp", path);
        }
        state = draft;
        return result;
      });
      queue = operation.catch(() => {});
      return operation;
    }
  };
}
