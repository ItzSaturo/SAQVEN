import assert from "node:assert/strict";
import { normalize,localPlan,html,files,audit } from "../dist/engine.js";
import { builderAPI,buildSite } from "../builder.mjs";
import { database } from "../sqlite.mjs";
import { release } from "../release.mjs";
import { staticZip } from "../staticzip.mjs";
const s=localPlan("Create a photography portfolio",12);
assert.equal(s.pages.length,12);assert.equal(Object.keys(files(s)).length,14);
s.pages[0].sections[0].title="<script>alert(1)</script>";
assert.match(html(s,s.pages[0]),/&lt;script&gt;/);
assert.doesNotMatch(html(s,s.pages[0]),/<script>alert/);
s.pages[0].sections[0].target="missing";assert.ok(audit(s).length);
assert.throws(()=>normalize({...s,pages:[s.pages[0],{...s.pages[1],id:"index"}]}));
let calls=0;
const input={prompt:"Create a three-page bakery",count:3,task:"plan"};
const result=await buildSite(input,{AI:{run:async()=>({response:++calls===1?"bad":localPlan("Bakery",3)})}},async()=>true);
assert.equal(result.site.pages.length,3);assert.equal(result.retried,true);
const refined=await buildSite({task:"page",page:"index",site:result.site,prompt:"new heading",count:3},{AI:{run:async()=>({response:{sections:[{type:"hero",title:"Fresh bread",body:"Our bakery"}]}})}},async()=>true);
assert.equal(refined.site.pages[0].sections[0].title,"Fresh bread");assert.deepEqual(refined.site.pages[1],result.site.pages[1]);
await assert.rejects(buildSite(input,{},async()=>false),/LIMIT/);
const origin="http://127.0.0.1:4173",db=database(":memory:"),env={DB:db,LOCAL_ONLY:true,APP_ORIGIN:origin};
const req=(path,data)=>new Request(origin+path,data===undefined?{}:{method:"POST",headers:{origin,"content-type":"application/json","content-length":String(JSON.stringify(data).length)},body:JSON.stringify(data)});
const id=crypto.randomUUID();
let saved=await builderAPI(req("/api/projects",{id,revision:0,site:s}),env);assert.equal(saved.status,200);assert.equal((await saved.json()).revision,1);
assert.equal((await builderAPI(req("/api/projects",{id,revision:0,site:s}),env)).status,409);
assert.equal((await (await builderAPI(req("/api/projects"),env)).json()).projects.length,1);
assert.equal((await (await builderAPI(req("/api/projects?id="+id),env)).json()).site.pages.length,12);
assert.equal((await builderAPI(req("/api/projects?id="+id),{...env,LOCAL_ONLY:false})).status,401);
const foreign="foreign-owner";db.prepare("INSERT INTO projects VALUES(?,?,?,?,?,?,0)").bind(crypto.randomUUID(),foreign,"private",JSON.stringify(s),1,Date.now()).run();
assert.equal((await (await builderAPI(req("/api/projects"),env)).json()).projects.length,1);
const zip=await staticZip([["index.html",new TextEncoder().encode("hello")]]).arrayBuffer();
assert.equal(new DataView(zip).getUint32(0,true),0x04034b50);
for(const provider of ["netlify","vercel"]){
 const request={revision:1,assets:{"index.html":btoa("hello")},[provider]:{token:"fixture"}};
 let writes=0;
 const stub=async(url,opts)=>{
  if(opts.method==="GET")return Response.json({});
  writes++;
  if(url.includes("netlify")){assert.equal(opts.body.type,"application/zip");return Response.json({id:"site",ssl_url:"https://example.netlify.app"})}
  if(url.includes("/v2/files")){assert.equal(opts.headers["x-vercel-digest"].length,40);return new Response()}
  return Response.json({id:"deployment",url:"example.vercel.app",readyState:"QUEUED"});
 };
 const check=await release(req("/api/release",{action:"review",request}),env,stub);assert.equal(check.status,200);assert.equal(writes,0);
 const {approval}=await check.json();
 const publish=await release(req("/api/release",{action:"publish",request,approval}),env,stub);assert.equal(publish.status,200);assert.match((await publish.json()).receipt.url,/^https:/);
 assert.ok(writes>0);
}
console.log("V18 multi-page rendering, injection escaping, retry, isolated saves, conflicts and provider fixtures passed");
