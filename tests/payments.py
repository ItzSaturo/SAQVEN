import os, subprocess
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  browser=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  page=browser.new_page()
  page.goto('http://127.0.0.1:4173/studio')
  page.on('console',lambda m:print('CONSOLE',m.type,m.text))
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  page.wait_for_selector('#status:not(:empty)')
  page.click('text=＋ New site')
  page.fill('#q','Create a grocery store called Green Basket and add Razorpay checkout')
  page.press('#q','Enter')
  page.wait_for_function("p && p.log.length===1 && current().payment?.provider==='razorpay'")
  assert page.evaluate('current().payment.provider')=='razorpay'
  assert 'payments.js' in page.evaluate('Object.keys(files(current()))')
  assert page.frame_locator('iframe').locator('#sq-checkout').count()==1
  page.frame_locator('iframe').locator('.addItem').first.click()
  print(page.frame_locator('iframe').locator('#bag').inner_text())
  page.frame_locator('iframe').locator('#sq-checkout').click()
  page.wait_for_timeout(600)
  print('OUTPUT=',page.frame_locator('iframe').locator('#bag output').inner_text())
  assert 'configure' in page.frame_locator('iframe').locator('#bag output').inner_text().lower()
  print('Razorpay scaffold and unconfigured endpoint warning passed')
finally:
 server.terminate()
