import worker from '../worker.mjs'
import {database} from '../sqlite.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const origin='https://saqven.example.workers.dev'
const env={DB:database(':memory:'),ENABLE_AI:'yes',AI:{},ASSETS:{fetch:async req=>new Response(await readFile('dist'+new URL(req.url).pathname))}}
const get=path=>worker.fetch(new Request(origin+path),env)
assert.deepEqual(await (await get('/api/health')).json(),{ok:true,version:'19.1.0',ai:true,google:false,database:'ready',patch:'studio-19.1'})
for(const path of ['/','/studio','/builder','/engine.js','/meow','/passkeys.js'])assert.equal((await get(path)).status,200)
assert.equal((await get('/api/projects')).status,401)
assert.equal((await get('/api/builderusage')).status,401)
assert.equal((await get('/api/admin')).status,403)
assert.equal((await get('/.env')).status,404)
assert.equal((await worker.fetch(new Request('https://another.example/'),env)).status,503)
const body='{"kind":"register"}'
const reg=await worker.fetch(new Request(origin+'/auth/passkey',{method:'POST',headers:{origin,'content-type':'application/json','content-length':String(body.length)},body}),env)
assert.equal((await reg.json()).rp.id,new URL(origin).hostname)
assert.match(reg.headers.get('set-cookie'),/Secure/)
await worker.scheduled({},env)
console.log('Worker route, D1 adapter, challenge and cleanup checks passed')

for(const [DB,expected] of [[undefined,'missing_binding'],[{prepare:()=>({first:()=>({total:3})})},'missing_tables'],[{prepare(){throw Error()}},'query_failed']]){
 const res=await worker.fetch(new Request(origin+'/api/health'),{...env,DB})
 assert.equal(res.status,503)
 assert.equal((await res.json()).database,expected)
}
import {reliable} from '../worker.mjs'
let attempts=0
const input={task:'chat',brief:'create a website'}
const recovered=await reliable(input,{AI:{run:async()=>++attempts===1?{response:'bad'}:{response:{answer:'OK',actions:[]}}}},new AbortController().signal,async()=>true)
assert.equal(recovered.retried,true)
assert.equal(attempts,2)
await assert.rejects(reliable(input,{AI:{run:async()=>{attempts++;throw Error('429 quota')}}},new AbortController().signal,async()=>true))
assert.equal(attempts,3)
