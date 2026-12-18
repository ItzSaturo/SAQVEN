import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cli='node_modules/wrangler/bin/wrangler.js'
const config='wrangler.online.json', state='.saqven-name'
const read=p=>JSON.parse(readFileSync(p,'utf8'))
function run(args,mode='interactive'){
 const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',stdio:mode==='interactive'?'inherit':['inherit','pipe','inherit'],env:{...process.env,NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'}})
 if(mode==='check')return r.status===0
 if(mode==='show'||r.status!==0)console.log(r.stdout||'')
 if(r.status!==0)throw Error('Wrangler failed during '+args[0]+'. Review the output above and retry from this folder.')
 return r.stdout
}
async function deploy(){
 run(['deploy','--dry-run','--config','wrangler.jsonc'])
 if(!run(['whoami','--json'],'check'))run(['login'])
 if(!run(['whoami','--json'],'check'))throw Error('Cloudflare login required.')
 if(!existsSync(state))writeFileSync(state,'saqven-'+randomBytes(6).toString('hex'),{flag:'wx'})
 const name=readFileSync(state,'utf8').trim()
 if(!/^saqven-[a-f0-9]{12}$/.test(name))throw Error('Invalid deployment name')
 const find=()=>JSON.parse(run(['d1','list','--json'],'json')).find(d=>d.name===name)
 let db=find()
 if(!db&&!existsSync(config)){
   run(['d1','create',name,'--update-config=false'])
   db=find()
 }
 if(!db?.uuid||!/^[a-f0-9-]{36}$/i.test(db.uuid))throw Error('Cannot verify D1. Check the selected Cloudflare account and retry.')
 const cfg=read('wrangler.jsonc')
 if(existsSync(config)){
  const previous=read(config)
  if(previous.name!==name||previous.d1_databases[0].database_id!==db.uuid)throw Error('Deployment identity changed. Verify account and database.')
 }
 cfg.name=name
 Object.assign(cfg.d1_databases[0],{database_name:name,database_id:db.uuid})
 writeFileSync(config,JSON.stringify(cfg,null,2))
 run(['d1','execute','DB','--remote','--file','schema.sql','--yes','--config',config])
 const output=run(['deploy','--config',config,'--keep-vars'],'show')
 const url=output.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/ig)?.find(u=>new URL(u).hostname.startsWith(name+'.'))
 if(!url)throw Error('Upload returned without a recognized URL. Check Workers in the dashboard.')
 for(let n=0;n<8;n++){
  try{
   const get=path=>fetch(url+path,{redirect:'error',signal:AbortSignal.timeout(7000)})
   const health=await (await get('/api/health')).json()
   const home=await get('/')
   const studio=await get('/studio')
   if(health.ok&&health.version===read('package.json').version&&health.ai&&home.ok&&studio.ok&&/saqven/i.test(await home.text())&&/saqven/i.test(await studio.text())){
    console.log('Verified homepage, studio and D1. AI binding detected.\n'+url)
    return
   }
  }catch{}
  await sleep(3500)
 }
 throw Error('Upload may be live. Verification incomplete at '+url+' /api/health. Check Cloudflare before retrying.')
}
deploy().catch(e=>{console.error(e.message);process.exitCode=1})
