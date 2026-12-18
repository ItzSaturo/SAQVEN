from playwright.sync_api import sync_playwright
from subprocess import Popen
import os,tempfile,zipfile,pathlib
server=Popen(['node','server.mjs'],env={**os.environ,'SAQVEN_COUNTRY':'IN'})
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page(viewport={'width':1440,'height':900})
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(7500)
  p.goto('http://127.0.0.1:4173')
  p.wait_for_selector('#regional section')
  assert '₹79' in p.inner_text('#plans') and '$' not in p.inner_text('#plans')
  p.fill('textarea','A grocery shop called Green Basket')
  p.press('textarea','Enter')
  p.wait_for_url('**/studio*')
  p.wait_for_selector('#status:not(:empty)')
  p.wait_for_function('p&&current().kind==="Grocery"')
  fr=p.frame_locator('iframe')
  fr.locator('.item img').first.wait_for()
  assert fr.locator('.item img').count()==6
  fr.locator('.item h2').first.click()
  p.fill('[name=price]','120.50');p.click('text=Save changes')
  p.wait_for_function('current().home[2].price===12050')
  assert p.evaluate('current().more[1].price===12050')
  p.click('#assistant')
  fr.locator('.addItem').first.click()
  fr.get_by_text('+',exact=True).click()
  assert '₹241.00' in fr.locator('dialog').inner_text()
  assert fr.locator('[data-review]').count()==0
  fr.get_by_text('Close',exact=True).click()
  with p.expect_download() as d:p.click('text=↓ Export')
  d.value.save_as('Green-Basket.zip')
  with tempfile.TemporaryDirectory() as tmp:
   zf=zipfile.ZipFile('Green-Basket.zip')
   assert 'PHOTO-CREDITS.txt' in zf.namelist()
   zf.extractall(tmp)
   z=b.new_page(viewport={'width':1250,'height':950})
   z.goto(pathlib.Path(tmp,'index.html').as_uri())
   assert z.locator('img').evaluate_all('imgs=>imgs.length===6&&imgs.every(x=>x.naturalWidth>0)')
   z.wait_for_timeout(600);z.screenshot(path='tests/store.png')
   z.set_viewport_size({'width':360,'height':780})
   assert z.evaluate('document.body.scrollWidth<=360')
   z.locator('.addItem').first.click()
   assert '₹120.50' in z.locator('dialog').inner_text()
  fr.locator('.item h2').first.click()
  p.select_option('[name=photo]','carrot.jpg');p.click('text=Save changes')
  p.wait_for_function('current().more[1].image==="carrot.jpg"')
  assert not errors,errors
  print('Grocery, pricing and offline export checks passed')
finally:server.terminate()
