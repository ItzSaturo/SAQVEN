import os,subprocess,pathlib,tempfile,zipfile
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','server.mjs'])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--disable-gpu'])
  p=b.new_page(viewport={'width':1440,'height':900})
  p.set_default_timeout(5500)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://127.0.0.1:4173/studio')
  p.wait_for_selector('#status:not(:empty)')
  photo={'title':'File:Satoru Gojo.jpg','imageinfo':[{'mime':'image/jpeg','url':'https://upload.wikimedia.org/wikipedia/commons/a/ab/test.jpg','extmetadata':{'Artist':{'value':'Test Author'},'LicenseShortName':{'value':'CC BY 4.0'},'LicenseUrl':{'value':'https://creativecommons.org/licenses/by/4.0/'}}}]}
  p.route('https://commons.wikimedia.org/**',lambda r:r.fulfill(json={'query':{'pages':{'1':photo}}},headers={'access-control-allow-origin':'*'}))
  p.route('https://upload.wikimedia.org/**',lambda r:r.fulfill(path='dist/apple.jpg',headers={'access-control-allow-origin':'*'}))
  p.fill('#q','Create a website about Satoru Gojo and import his pictures with a gallery, search bar, dark mode, FAQ and download button')
  p.press('#q','Enter')
  p.wait_for_function("current().home[0].credit?.includes('Test Author')")
  f=p.frame_locator('iframe')
  f.locator('#sq-search').fill('Infinity')
  assert f.locator('#sq-results').inner_text()=='1 matching sections'
  f.locator('#sq-search').fill('')
  f.locator('#sq-theme').click()
  assert f.locator('#sq-theme').inner_text()=='Original theme'
  f.locator('.sq-open').click()
  f.locator('#sq-close').click()
  with p.expect_download() as dl:f.locator('#sq-download').click()
  assert 'Gojo' in dl.value.path().read_text()
  p.click('#pick')
  f.locator('.hero a').click()
  p.wait_for_function("pg==='more'")
  with p.expect_download() as dl:p.click('text=↓ Export')
  with tempfile.TemporaryDirectory() as tmp:
   zipfile.ZipFile(dl.value.path()).extractall(tmp)
   z=b.new_page(viewport={'width':390,'height':860})
   z.set_default_timeout(4000)
   z.on('pageerror',lambda e:errors.append(str(e)))
   z.goto(pathlib.Path(tmp,'index.html').as_uri())
   z.click('#sq-theme')
   z.click('.sq-open')
   z.click('#sq-close')
   z.click('main summary')
   with z.expect_download() as doc:z.click('#sq-download')
   assert 'Gojo' in doc.value.path().read_text()
   assert z.evaluate('document.body.scrollWidth<=390')
   z.click('.hero a')
   assert z.url.endswith('more.html')
   z.click('header a')
   assert z.url.endswith('index.html')
  assert p.evaluate("""imageQuery('Import "Ada Lovelace pic"',current())""")=="Ada Lovelace"
  assert p.evaluate("""imageQuery('no pictures',current())""")==""
  assert not errors,errors
  print('Auto image, search, gallery, theme, download, FAQ, mobile and navigation passed')
finally:server.terminate()
