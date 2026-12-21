from playwright.sync_api import sync_playwright
import subprocess,os,shutil,zipfile,tempfile,pathlib,time
server=subprocess.Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page(viewport={'width':1366,'height':820})
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:print(m.text[:150]) if m.type=='error' else None)
  p.set_default_timeout(3500)
  p.goto('http://127.0.0.1:4173/studio')
  def wait(expression):
   for attempt in range(80):
    if p.evaluate(expression):return
    p.wait_for_timeout(50)
   raise AssertionError(expression)
  c=p.click
  p.wait_for_selector('#status:not(:empty)')
  p.wait_for_timeout(450)
  p.screenshot(path='tests/desktop.png')
  c('#login')
  assert p.locator('#passlogin').count()==1
  c('#audio');assert p.inner_text('#audio')=='On'
  c('text=View plans');p.wait_for_timeout(300)
  p.screenshot(path='tests/plans.png')
  c('text=Continue with Free')
  fr=p.frame_locator('iframe')
  assert fr.locator('img').evaluate('i=>i.naturalWidth')>0
  fr.locator('.hero').click(position={'x':12,'y':12})
  p.wait_for_selector('#image:focus')
  p.locator('[name=light]').evaluate("el=>{el.value=70;el.dispatchEvent(new Event('input',{bubbles:true}))}")
  p.wait_for_timeout(120)
  assert fr.locator('img').evaluate('el=>getComputedStyle(el).filter')=='brightness(0.7)'
  c('button:text-is("Reset")')
  fr.get_by_text('Trips',exact=True).click()
  wait("pg==='more'")
  p.select_option('#page','home')
  c('#design');c('#outline button:first-child');c('#lock')
  p.wait_for_selector('#lock:text("Unlock")')
  c('#assistant');p.select_option('#mode',label='Guided')
  def ask(s):
   p.fill('#q',s);p.press('#q','Enter');c('#go')
  ask('Change header to Different')
  assert 'locked' in p.inner_text('#guidedProgress')
  p.keyboard.press('Escape')
  ask('Make the hero darker and change the main button to Explore trips.')
  c('#accept')
  wait("current().home[0].dark")
  assert p.evaluate('current().header.locked && current().home[0].button==="Explore trips"')
  c('[title=Undo]');wait('!current().home[0].dark')
  c('[title=Redo]');wait('current().home[0].dark')
  p.reload();wait('p && current().home[0].dark')
  with p.expect_download() as d:c('text=↓ Export')
  d.value.save_as('Altura.zip')
  with tempfile.TemporaryDirectory() as tmp:
   zipfile.ZipFile('Altura.zip').extractall(tmp)
   z=b.new_page();z.goto(pathlib.Path(tmp,'index.html').as_uri())
   assert z.locator('img').evaluate('i=>i.naturalWidth')>0
   z.locator('section a').click();assert z.url.endswith('more.html')
   z.get_by_text('Home',exact=True).click();assert z.url.endswith('index.html')
  for n in [360,390,768,1440,1366]:
   p.set_viewport_size({'width':n,'height':800});p.wait_for_timeout(160)
   if n==390:p.screenshot(path='tests/mobile.png')
   assert p.evaluate('document.body.scrollWidth<=innerWidth')
  p.select_option('#mode',label='Guided')
  for kind in ['Restaurant','Business','Portfolio','Travel']:
   p.fill('#q','Create a '+kind+' website for Luna');p.press('#q','Enter')
   c('#go');c('#build');wait('p && current().kind==="'+kind+'"')
  c('#design');p.fill('[name=title]','বাংলা');p.set_input_files('#image','tests/desktop.png');c('text=Save changes')
  wait('current().home[0].title==="বাংলা"')
  c('#projects')
  with p.expect_download() as d:c('#backup')
  p.set_input_files('#import',d.value.path())
  wait('!D.open')
  assert p.evaluate('current().home[0].image.startsWith("data:")')
  c('#cv');c('#fork')
  p.fill('#manual',p.input_value('#manual').replace('বাংলা','Edited copy'))
  c('#saveCopy')
  assert p.inner_text('#notice')=='Saved locally'
  p.keyboard.press('Escape');c('#fork')
  assert 'Edited copy' in p.input_value('#manual')
  p.keyboard.press('Escape');c('#pv')
  c('text=History');c('text=Compare & restore >> nth=-1');c('#accept')
  wait('p.log.length===3')
  assert p.evaluate('current().home[0].title!=="বাংলা"')
  p.route('**/api/generate',lambda route:route.fulfill(json={'site':dict(title='Studio Muse',body='Welcome',button='View work',intro='Archive',lead='The collection',contact='Contact',style='Modern',items=[dict(name=n,summary='Short',detail='Extended') for n in ['A','B','C']]),'tokens':100}))
  p.select_option('#engine',index=1)
  p.fill('#q','Build a portfolio for Muse without animations');p.press('#q','Enter')
  p.wait_for_timeout(300);p.screenshot(path='tests/brief.png')
  c('#go');c('#build');wait('current().home[0].title==="Studio Muse"')
  assert p.evaluate('current().more[2].body==="Extended" && !current().motion')
  assert not errors,errors
  print('Browser checks passed')
finally:server.terminate()
