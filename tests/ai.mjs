import { generate } from "../ai.mjs";
import assert from "node:assert/strict";
const run = (response) =>
  generate(
    {
      brief: "Test",
      title: "A",
      body: "B",
      button: "Go",
      page: "home",
      kind: "Business",
    },
    { AI: { run: async () => ({ response, usage: { total_tokens: 22 } }) } },
  );
assert.deepEqual(await run('{"title":"A"}'), {
  patch: { title: "A" },
  tokens: 22,
});
for (let bad of ["{}", '{"locked":false}', "bad", '{"title":123}'])
  await assert.rejects(run(bad));
console.log("Adapter fixtures passed");
let sample = {
  title: "Design",
  body: "Studio",
  intro: "Work",
  button: "Explore",
  lead: "Projects",
  contact: "Contact",
  style: "Modern",
  items: ["A", "B", "C"].map((name) => ({
    name,
    summary: "short",
    detail: "long",
  })),
};
let full = () =>
  generate(
    {
      brief: "A",
      title: "A",
      body: "A",
      button: "A",
      page: "home",
      kind: "Portfolio",
      task: "website",
    },
    { AI: { run: async () => ({ response: JSON.stringify(sample) }) } },
  );
assert.deepEqual((await full()).site, sample);
sample.items.pop();
await assert.rejects(full());
console.log("Two-page generation contract passed");
const chat = (response) =>
  generate(
    { task: "chat", brief: "Make it mint" },
    { AI: { run: async () => ({ response }) } },
  );
let plan = {
  answer: "Changed accent",
  actions: [
    { type: "edit", page: "home", id: "hero", fields: { color: "#00cba1" } },
  ],
};
assert.deepEqual((await chat(JSON.stringify(plan))).plan, plan);
plan.actions[0].fields.locked = false;
await assert.rejects(chat(JSON.stringify(plan)));
await assert.rejects(chat("not json"));
console.log("Chat action checks passed");
let chosen
const result=await generate({task:'chat',brief:'create a site'}, {AI:{run:async model=>{
  chosen=model
  return {response:{answer:'Hello',actions:[]}}
}}})
assert.equal(chosen,'@cf/meta/llama-3.3-70b-instruct-fp8-fast')
assert.equal(result.plan.answer,'Hello')
