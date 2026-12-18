from playwright.sync_api import sync_playwright
from subprocess import Popen
import os
server=Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page(viewport={'width':1366,'height':820})
  p.on('pageerror',lambda e:print(e))
  p.set_default_timeout(3600)
  url='http://127.0.0.1:4173'
  p.goto(url)
  p.wait_for_timeout(1800)
  p.screenshot(path='tests/home.png')
  p.fill('textarea','A bakery called Flour')
  p.click('#prompt button')
  p.wait_for_url("**/studio*")
  p.wait_for_selector("#status:not(:empty)")
  p.wait_for_function('p && current().header.title==="Flour"')
  fr=p.frame_locator('iframe')
  fr.locator('h1').click()
  p.wait_for_selector('input[name=title]:focus')
  p.fill('input[name=title]','Sweet bread')
  p.click('text=Save changes')
  fr.get_by_text('Sweet bread').wait_for()
  assert 'Add a description' not in fr.locator('body').inner_text()
  fr.locator('section a').click()
  p.wait_for_selector('input[name=button]:focus')
  p.goto(url+'/meow')
  p.wait_for_selector('text=Restricted dashboard')
  assert p.request.get(url+'/api/admin').status==403
  p.set_viewport_size({'width':360,'height':800})
  p.goto(url)
  assert p.evaluate('document.body.scrollWidth<=360')
  p.screenshot(path='tests/phone.png')
  p.click('#login');p.wait_for_selector('#audio')
  print('Experience passed')
finally:server.terminate()
