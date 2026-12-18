from playwright.sync_api import sync_playwright
import os,subprocess
server=subprocess.Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page()
  p.set_default_timeout(4000)
  p.on('pageerror',lambda e:print(e))
  p.on('response',lambda r: print(r.status,r.url) if 'auth/' in r.url else None)
  p.on('console',lambda m:print(m.text[:120]) if m.type=='error' else None)
  c=p.context.new_cdp_session(p)
  c.send('WebAuthn.enable')
  c.send('WebAuthn.addVirtualAuthenticator',{'options':{'protocol':'ctap2','transport':'internal','hasResidentKey':True,'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}})
  p.goto('http://localhost:4173/studio#login')
  p.click('#passcreate')
  p.wait_for_selector('#login:has-text("Creator")')
  who=p.inner_text('#login')
  p.click('#login');p.click('text=Sign out')
  p.wait_for_selector('#login:has-text("Sign in")')
  p.click('#login');p.click('#passlogin')
  p.wait_for_selector('#login:has-text("Creator")')
  assert p.inner_text('#login')==who
  print('Passkey creation, logout and return passed')
finally:server.terminate()
