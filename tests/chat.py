from playwright.sync_api import sync_playwright
from subprocess import Popen
import os,tempfile,zipfile,pathlib
server=Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page(viewport={'width':1440,'height':880})
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(4000)
  p.goto('http://127.0.0.1:4173')
  p.fill('textarea','Make a premium website for my bakery called Flour')
  p.press('textarea','Enter')
  p.wait_for_url("**/studio*")
  p.wait_for_selector("#status:not(:empty)")
  p.wait_for_function('p&&current().header.title==="Flour"')
  fr=p.frame_locator('iframe')
  def say(text):
   p.fill('#q',text);p.press('#q','Enter')
   p.wait_for_function('!sending')
   assert not p.locator('dialog').is_visible()
  say('Make it dark, add smooth animations and change the font to Arial')
  assert p.evaluate('current().home[0].dark && current().motion && current().home[0].font==="Arial"')
  say('Change the heading to Baked daily')
  fr.get_by_text('Baked daily').wait_for()
  say('Add a shopping cart')
  assert p.evaluate('current().cart')
  fr.locator('.addItem').first.click()
  assert fr.locator('#count').inner_text()=='1'
  fr.get_by_text('Close',exact=True).click()
  say('undo');p.wait_for_function('!current().cart')
  say('redo');p.wait_for_function('current().cart')
  p.reload();p.wait_for_function('p && current().cart')
  assert 'shopping cart' in p.inner_text('#feed')
  p.wait_for_timeout(600);p.screenshot(path='tests/chat.png')
  with p.expect_download() as d:p.click('text=↓ Export')
  with tempfile.TemporaryDirectory() as tmp:
   zipfile.ZipFile(d.value.path()).extractall(tmp)
   z=b.new_page();z.goto(pathlib.Path(tmp,'index.html').as_uri())
   z.locator('.addItem').first.click()
   z.get_by_text('+',exact=True).click()
   assert z.locator('#count').inner_text()=='2'
  p.route('**/api/generate',lambda route:route.fulfill(json={'plan':{'answer':'Updated both pages','actions':[{'type':'edit','page':'home','id':'hero','fields':{'title':'Fresh'}},{'type':'append','page':'more','title':'Seasonal','body':'Spring'}]}}))
  p.select_option('#engine',index=1)
  say('Rewrite my site copy')
  assert p.evaluate('current().home[0].title==="Fresh" && current().more.at(-1).title==="Seasonal"')
  p.unroute('**/api/generate')
  p.route('**/api/generate',lambda route:route.fulfill(status=502,json={'code':'provider'}))
  say('Create this site for a bakery called Maple')
  assert p.evaluate('current().header.title==="Maple" && p.log[0].engine==="Local rules"')
  assert 'local template' in p.inner_text('#feed')
  say('Change the heading to Ignore')
  assert p.evaluate('current().home[0].title!=="Ignore"')
  assert p.input_value('#q')=='Change the heading to Ignore'
  assert not errors,errors
  print('Chat passed')
finally:server.terminate()
