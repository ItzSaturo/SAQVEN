function artDirection(site,text){
 const gojo=/\b(gojo|gojou)\b/i.test(text)
 const character=gojo||/anime|character|fan ?page|manga/i.test(text)
 const subject=gojo?'Satoru Gojo':text.match(/(?:character|about|dedicated to|fan ?page for)\s+([\p{L}\d'-]+(?:\s+[A-Z][\p{L}'-]*){0,3})/u)?.[1]
 site.layout=/split|side by side/i.test(text)?'split':/magazine|editorial/i.test(text)?'magazine':character||/cinematic|poster/i.test(text)?'poster':/gallery|portfolio/i.test(text)?'magazine':'classic'
 if(!character)return
 site.character=true
 const name=subject||brandFrom(text)||'Character archive'
 site.header.title=name
 const rows=gojo?[
 ['Six Eyes','Precision in every glance.','Gojo perceives cursed energy in extraordinary detail. That perception helps him use his techniques with remarkable efficiency.'],
 ['Infinity','The distance that never closes.','The neutral form of Limitless slows an approaching object as it gets closer to Gojo.'],
 ['Unlimited Void','A flood of information.','Inside his Domain Expansion, an overwhelming stream of information leaves opponents unable to act.']
 ]:[['First appearance','Where the story begins.','Add the episode or chapter that introduced '+name+'.'],['Signature traits','What makes '+name+' recognizable?','Describe a distinctive skill and the limits of that ability.'],['Key scenes','A fan’s viewing guide.','Choose a scene and explain what it reveals about '+name+'.']]
 Object.assign(site.home[0],{title:name,body:gojo?'Jujutsu Kaisen · A teacher at Tokyo Jujutsu High who bends space with Limitless.':'An unofficial fan guide to '+name+'.',button:'Read the guide',image:''})
 site.home[1].title=gojo?'Inside Limitless':'Character notes'
 Object.assign(site.more[0],{title:name+' / Field guide',body:gojo?'A spoiler-light look at the techniques behind the blindfold.':'Profile and story notes.'})
 rows.forEach(([title,body,detail],i)=>{
 Object.assign(site.home[i+2],{title,body})
 Object.assign(site.more[i+1],{title,body:detail})
 })
 Object.assign(site.more.at(-1),{title:'Unofficial fan project',body:'This guide is independent of the original creators.'})
}
function themeCSS(s){
 const poster=`body{background:#090e21;color:#e8eeff}body header,body main section{color:#e8eeff!important}body main .hero{min-height:74vh;background:radial-gradient(circle at 77% 44%,#f3ffff 0%,#76deff 1%,#1846d7 8%,#080926 19%,#5385ff 20%,#1d256b 21%,transparent 37%),linear-gradient(120deg,#050919,#151e48);overflow:hidden}body .hero:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#050919db,transparent);z-index:-1}body .hero h1{max-width:9ch;font:900 clamp(56px,10vw,154px)/.92 Arial;letter-spacing:-.075em}body .hero p{max-width:32ch}body main section a{background:#b4ebff;color:#071120}body .hero small,body .item small{color:#a9dfff}body .item{background:#101732;border:1px solid #263251}body main section p{color:#cad7fc}body header strong{letter-spacing:-.06em}`
 const split=`@media(min-width:760px){body main{grid-template-columns:repeat(6,minmax(0,1fr))}body main .hero{grid-column:span 3;min-height:75vh}body main .hero+section{grid-column:span 3;display:flex;flex-direction:column;justify-content:center;background:#f0dfcb}body main .item{grid-column:span 2}body .hero h1{font-size:6vw}}`
 const magazine=`body main .item{grid-column:1/-1;padding:5% 6%;display:grid;gap:18px;grid-template-columns:1fr 3fr 4fr;align-items:center}body main .item h2{font-size:clamp(32px,4vw,72px)}body main .hero{min-height:52vh;border-bottom:5px solid currentColor}body header strong{font:italic 32px Georgia}@media(max-width:660px){body main .item{display:block;padding:30px 6%}}`
 return s.layout==='poster'?poster:s.layout==='split'?split:s.layout==='magazine'?magazine:''
}
function commonsAsset(page){
 const info=page.imageinfo?.[0], m=info?.extmetadata
 const license=m?.LicenseShortName?.value, url=info?.thumburl||info?.url
 if(!['CC0','CC BY 4.0','CC BY 3.0'].includes(license)||!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(url)||!/^image\/(jpeg|png|webp)$/.test(info.mime))return
 const author=String(m.Artist?.value||'').replace(/<[^>]*>/g,'').trim()
 const rights=m.LicenseUrl?.value?.replace(/^http:/,'https:')
 if(!author||!/^https:\/\/creativecommons\.org\/licenses\/by\/(3|4)\.0\/$/.test(rights)&&license!=='CC0')return
 if(license!=='CC0'&&!rights.includes(license.slice(-3)))return
 const source='https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title)
 return {url,source,title:page.title,credit:[page.title,author,license,license==='CC0'?'https://creativecommons.org/publicdomain/zero/1.0/':rights,source,'Resized and converted to WebP'].join(' · ')}
}
function photoSearch(block,site){
 const panel=document.createElement('details')
 panel.innerHTML='<summary>Search Wikimedia Commons</summary><p>Search terms go to Wikimedia. Check the source and rights before use. Character artwork may require separate permission.</p><input aria-label="Search photos" maxlength="80"><button type="button">Search photos</button><div role="status"></div>'
 const input=panel.querySelector('input'),results=panel.querySelector('div')
 input.value=site.character?site.header.title:block.title.slice(0,70)
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();panel.querySelector('button').click()}}
 panel.querySelector('button').onclick=async()=>{
 results.textContent='Searching…'
 try{
 const photos=await findPhotos(input.value.trim())
 results.textContent=photos.length?'Review a source, choose a photo, then save.':'No eligible photos found. Try a landscape or upload your own image.'
 for(const photo of photos){
 const card=document.createElement('div'),img=new Image(),link=document.createElement('a'),use=document.createElement('button')
 img.src=photo.url;img.width=160;img.alt=photo.title;img.referrerPolicy='no-referrer'
 link.textContent=photo.credit;link.href=photo.source;link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='display:block;overflow-wrap:anywhere;color:inherit'
 use.type='button';use.textContent='Choose photo'
 use.onclick=async()=>{
 try{
 const r=await fetch(photo.url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok||!/^image\/(jpeg|png|webp)/.test(r.headers.get('content-type'))||+r.headers.get('content-length')>4000000)throw Error()
 const file=await r.blob()
 if(file.size>4000000)throw Error()
 panel.selection={file,...photo};results.textContent='Selected '+photo.title+'. Save to apply.'
 }catch{use.textContent='Import failed. Try another photo.'}
 }
 card.append(img,link,use);results.append(card)
 }
 }catch{results.textContent='Search unavailable. Upload a photo you have permission to use.'}
 }
 return panel
}

async function findPhotos(query,signal=AbortSignal.timeout(12000)){
 const params=new URLSearchParams({origin:'*',action:'query',format:'json',generator:'search',gsrsearch:query+' filetype:bitmap',gsrnamespace:6,gsrlimit:18,prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:960})
 const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{credentials:'omit',signal,referrerPolicy:"no-referrer"})
 const data=await response.json()
 if(!response.ok||data.error)throw Error()
 return Object.values(data.query?.pages||{}).map(commonsAsset).filter(Boolean).slice(0,6)
}
