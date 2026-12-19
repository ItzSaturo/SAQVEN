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
  c=p.click
  p.wait_for_selector('#status:not(:empty)')
  def say(text):
   p.fill('#q',text);p.press('#q','Enter');p.wait_for_function('!sending')
  say('hi')
  assert 'What would you like' in p.inner_text('#progress')
  p.route('https://commons.wikimedia.org/**',lambda r:r.fulfill(json={'query':{'pages':{}}},headers={'access-control-allow-origin':'*'}))
  say('create a website on anime character Saturo Gojo import saturo gojo from jjk')
  p.wait_for_function("current().header.title==='Satoru Gojo'")
  assert p.evaluate("files(current())['more.html'].includes('Unlimited Void')")
  assert p.evaluate("current().layout==='poster'")
  fr=p.frame_locator('iframe')
  fr.locator('.hero').click(position={'x':12,'y':12})
  photo={'title':'File:clouds.jpg','imageinfo':[{'mime':'image/jpeg','url':'https://upload.wikimedia.org/wikipedia/commons/a/ab/clouds.jpg','extmetadata':{'Artist':{'value':'Photographer'},'LicenseShortName':{'value':'CC BY 4.0'},'LicenseUrl':{'value':'https://creativecommons.org/licenses/by/4.0/'}}}]}
  assert p.evaluate('o=>!commonsAsset(o)',{'title':'File:no.jpg','imageinfo':[{}]})
  p.route('https://commons.wikimedia.org/**',lambda r:r.fulfill(json={'query':{'pages':{'1':photo}}},headers={'access-control-allow-origin':'*'}))
  p.route('https://upload.wikimedia.org/**',lambda r:r.fulfill(path='dist/apple.jpg',headers={'access-control-allow-origin':'*'}))
  c('#fields summary');c('button:has-text("Search photos")');c('text=Choose photo')
  p.get_by_text('Selected File:',exact=False).wait_for()
  c('text=Save changes')
  p.wait_for_function("files(current())['PHOTO-CREDITS.txt']?.includes('Photographer')")
  assert not errors,errors
  print('Greeting, Gojo draft, Commons import and credits passed')
finally:server.terminate()
