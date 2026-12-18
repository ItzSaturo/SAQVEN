from playwright.sync_api import sync_playwright
import os,subprocess
server=subprocess.Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page()
  p.set_default_timeout(5000)
  url='http://127.0.0.1:4173'
  p.route('**/api/region',lambda r:r.fulfill(json={'country':'CA'}))
  p.goto(url)
  p.wait_for_selector('#regional section')
  assert '$0.49' in p.inner_text('#regional') and '₹' not in p.inner_text('#plans')
  assert '$4.99' in p.inner_text('#plans')
  p.goto(url+'/studio');p.wait_for_selector('#status:not(:empty)')
  p.click('#plans');assert '₹' not in p.inner_text('dialog')
  p.keyboard.press('Escape')
  calls=[]
  def mock(r):
   body=r.request.post_data_json
   calls.append(body['action'])
   assert 'index.html' in body['request']['assets']
   assert '.env' not in body['request']['assets']
   r.fulfill(json={'approval':'fixture','branch':'saqven-fixture','sub':'demo','files':5,'visibility':'Private'} if len(calls)==1 else {'receipt':{'verified':True,'url':'https://demo.example/'}})
  p.route('**/api/release',mock)
  p.fill('#q','deploy to GitHub and Cloudflare');p.press('#q','Enter')
  p.fill('#repo','demo/test');p.fill('#gitKey','fake');p.fill('#cloudKey','demo');p.fill('#accountId','a'*32)
  p.click('#check');p.wait_for_selector('#approve')
  assert calls==['review']
  p.click('#approve');p.wait_for_selector('#confirm a')
  assert calls==['review','publish']
  assert p.input_value('#gitKey')==''
  print('Currency and publish UI passed')
finally:server.terminate()
