// Only generated, fixed behavior runs inside the site. Prompt text remains data.
function requestedFeatures(s,text){
 const flags=s.features??={}
 const changes=[]
 for(const [key,re] of Object.entries({search:/\bsearch(?: bar| box)?\b/i,theme:/\b(?:theme (?:switch|toggle)|dark (?:mode|theme)|light switch)\b/i,download:/\bdownload(?:able|s)?\b/i,gallery:/\b(?:gallery|lightbox|slideshow)\b/i,faq:/\b(?:faq|frequently asked questions)\b/i})){
  const match=re.exec(text)
  if(!match)continue
  flags[key]=!/(?:without|remove|disable|no) (?:the |a )?$/i.test(text.slice(0,match.index))
  changes.push((flags[key]?'enabled ':'removed ')+({download:'page text download',gallery:'photo viewer',theme:'theme switch'}[key]||key))
 }
 if(/\b(contact form|email form|contact button)\b/i.test(text)){
   const email=text.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0]
   if(email){flags.email=email;changes.push('added an email draft form')}
   else changes.push('provide a destination email to enable the contact form')
 }
 if(/\b(log ?in|sign ?up|authentication|booking|database|dashboard)\b/i.test(text))changes.push('server features need a connected backend')
 return changes
}
function actionPanel(s){
 const f=s.features||{}
 const controls=[
 f.search?'<label>Search this page <input type="search" id="sq-search" placeholder="Type a keyword"></label><output id="sq-results" aria-live="polite"></output>':'',
 f.theme?'<button id="sq-theme" aria-pressed="false">Night mode</button>':'',
 f.download?'<button id="sq-download">Download page text</button>':''
 ].join('')
 return controls?'<nav class="sq-tools" aria-label="Page tools">'+controls+'</nav>':''
}
function actionFooter(s){
 const email=s.features?.email
 return (typeof email==='string'&&/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email)?
 '<form class="sq-tools" id="sq-mail" data-email="'+esc(email)+'"><label>Message to '+esc(email)+'<textarea required maxlength="1200" placeholder="Write your message"></textarea></label><button>Open email draft</button><output aria-live="polite"></output></form>':'')+
 (s.features?.gallery?'<dialog id="sq-view"><button id="sq-close">Close viewer</button><img alt=""><p></p><button id="sq-prev">Previous</button><button id="sq-next">Next</button></dialog>':'')
}
const actionCSS=`
.sq-tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 6%;border-block:1px solid #8885}
.sq-tools input,.sq-tools textarea{display:block;background:transparent;color:inherit;border:1px solid currentColor;padding:10px;border-radius:8px;max-width:100%;font:inherit}
.sq-tools label{min-width:0}.sq-tools button,.sq-open{border:1px solid #aaa8}.sq-open{margin-top:12px}
body.sq-night,body.sq-night header,body.sq-night main section{background-color:#10151e!important;color:#f1f6ff!important}
body.sq-night main section:not(.photo){background-image:none!important}
body.sq-night button{background:#eef4ff;color:#152238}
main section[hidden]{display:none!important}
#sq-view img{display:block;position:static;width:auto;height:auto;max-width:76vw;max-height:56vh;object-fit:contain;filter:none;margin:10px auto}
#sq-view p{font-size:15px;max-width:72vw}main summary{cursor:pointer;font-weight:bold;padding:12px 0}
`
function installActions(){
 const one=id=>document.getElementById('sq-'+id)
 const sections=Array.from(document.querySelectorAll('main section'))
 const search=one('search')
 if(search)search.oninput=()=>{
  const q=search.value.trim().toLowerCase()
  let count=0
  for(const s of sections){
   s.hidden=!s.textContent.toLowerCase().includes(q)
   if(!s.hidden)count++
  }
  one('results').textContent=q?(count?count+' matching sections':'No matches. Try another word.'):''
 }
 const mode=one('theme')
 if(mode){
  const set=on=>{
   document.body.classList.toggle('sq-night',on)
   mode.setAttribute('aria-pressed',String(on))
   mode.textContent=on?'Original theme':'Night mode'
  }
  try{set(localStorage.getItem('sq-night')==='yes')}catch{}
  mode.onclick=()=>{
   const on=!document.body.classList.contains('sq-night')
   set(on)
   try{localStorage.setItem('sq-night',on?'yes':'no')}catch{}
  }
 }
 if(one('download'))one('download').onclick=()=>{
  const text=sections.map(s=>Array.from(s.querySelectorAll('h1,h2,p,summary')).map(n=>n.textContent).join('\n')).join('\n\n')
  if(window.parent!==window&&document.URL==='about:srcdoc')return parent.postMessage({pageDownload:true},'*')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  a.download='page.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 const photos=sections.filter(s=>s.querySelector('.sq-open'))
 const dialog=one('view')
 function show(i){
  const section=photos[(i+photos.length)%photos.length]
  const img=section.querySelector('img'),viewer=dialog.querySelector('img')
  viewer.src=img.src;viewer.alt=img.alt
  dialog.querySelector('p').textContent=img.alt||section.querySelector('h1,h2').textContent
  for(const id of ['prev','next'])one(id).hidden=photos.length<2
  one('prev').onclick=()=>show(photos.indexOf(section)-1)
  one('next').onclick=()=>show(photos.indexOf(section)+1)
  if(!dialog.open)dialog.showModal()
 }
 photos.forEach((s,i)=>s.querySelector('.sq-open').onclick=()=>show(i))
 if(dialog)one('close').onclick=()=>dialog.close()
 const form=one('mail')
 if(form)form.onsubmit=e=>{
  e.preventDefault()
  const body=form.querySelector('textarea').value.trim()
  const status=form.querySelector('output')
  if(!body){status.textContent='Enter a message.';return}
  if(document.URL==='about:srcdoc'){status.textContent='Preview only. Published sites open your email app for '+form.dataset.email+'.';return}
  status.textContent='Send the draft in your email app. If it did not open, copy your message to '+form.dataset.email+'.'
  location.href='mailto:'+form.dataset.email+'?body='+encodeURIComponent(body)
 }
}
function auditSite(site,output){
 const warnings=[]
 for(const key of ['home','more']){
  const visible=site[key].filter(b=>!b.hidden)
  if(!visible.length)throw Error('Each page needs visible content.')
  for(const b of visible){
   if(b.button&&!b.link)warnings.push('Set a link for “'+b.button+'” in Design.')
   if(b.link&&/^(?:https:|mailto:)/.test(b.link))warnings.push('Check the external destination for '+b.title+'.')
   if(b.image&&!b.alt)warnings.push('Add image description for '+b.title+'.')
  }
  const html=output[key==='home'?'index.html':'more.html']
  for(const [,path] of html.matchAll(/<(?:a|img|script|link) [^>]*?\b(?:src|href)="([^"]+)"/g)){
   if(!/^(https:|mailto:)/.test(path)&&!Object.hasOwn(output,path))throw Error('Missing file '+path)
  }
 }
 if(site.features?.email)warnings.push('Contact opens an email draft. Check the recipient.')
 if(site.features?.gallery&&![...site.home,...site.more].some(b=>b.image&&!b.hidden))warnings.push('Add a photo to activate the viewer.')
 return [...new Set(warnings)]
}
function imageQuery(text,site){
 if(/\b(?:no|without|remove|delete) (?:any )?(?:photos?|images?|pictures?)\b/i.test(text))return ''
 if(!/\b(?:import|find|fetch|insert|include|add|use|show)\b/i.test(text)||!(/\b(?:photos?|pics?|pictures?|images?|portraits?|artwork)\b/i.test(text)||/import .*gojo/i.test(text)))return ''
 if(/\bgojo(u)?\b/i.test(text))return 'Satoru Gojo'
 const phrase=text.match(/(?:import|add|use|fetch|find|show)\s+([A-Z][a-z]+(?: [A-Z][a-z]+){1,3})\b/)?.[1]||text.match(/["“]([^"”]{2,60})["”]/)?.[1]||
 text.match(/(?:photos?|images?|pictures?|pics?|portraits?) (?:of|for) ([^.,;!?]+)/i)?.[1]||
 text.match(/(?:import|add|use|find|fetch|insert|include|show) (?:an? )?([\p{L} '-]{2,55}?) (?:photos?|pics?|images?|pictures?)\b/iu)?.[1]||
 (site.character?site.header.title:'')
 const subject=phrase.split(/\s+(?:and|from|with|on|into|as|to)\s+/i)[0].replace(/\s+(?:pics?|photos?|images?|pictures?)$/i,'').trim()
 return /^[\p{L}\p{N}][\p{L}\p{N} .'-]{1,55}$/u.test(subject)&&!/^my |^me$|^this |^google$|^some |^the /i.test(subject)?subject:''
}
async function importPhoto(site,query,signal,fresh){
 const block=fresh?site.home[0]:chosen(site)
 if(block.locked||block===site.header)return 'Select an unlocked content section to import an image.'
 const stop=AbortSignal.any([signal,AbortSignal.timeout(11000)])
 try{
 const photos=await findPhotos(query,stop)
 const normalize=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(' ')
 const required=normalize(query)
 for(const photo of photos.filter(p=>{
   const words=normalize(p.title)
   return required.every(w=>words.includes(w))&&!/cosplay|impersonator|lookalike|statue|logo|signature/i.test(p.title)
 }).slice(0,2)){
 try{
 const r=await fetch(photo.url,{credentials:'omit',redirect:'error',signal:stop,referrerPolicy:'no-referrer'})
 if(!r.ok||!/^image\/(jpeg|png|webp)/.test(r.headers.get('content-type'))||Number(r.headers.get('content-length'))>4000000)continue
 const blob=await r.blob()
 if(blob.size>4000000)continue
 const im=await createImageBitmap(blob)
 try{
 if(im.width*im.height>16000000)continue
 const c=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(im.width,im.height))
 c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale)
 c.getContext('2d').drawImage(im,0,0,c.width,c.height)
 const data=c.toDataURL('image/webp',.81)
 if(!data.startsWith('data:image/webp;')||data.length>1200000)continue
 Object.assign(block,{image:data,alt:photo.title.replace(/^File:/,''),credit:photo.credit})
 return 'Imported '+photo.title+' from Commons. Check the match and rights in Photo credits before publishing.'
 }finally{im.close()}
 }catch{if(stop.aborted)break}
 }
 return 'No eligible exact image match for '+query+'. Use Design to search or upload a permitted image.'
 }catch{return 'Commons search unavailable. Existing photos were preserved.'}
}
