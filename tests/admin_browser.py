import os, subprocess, secrets, time
from playwright.sync_api import sync_playwright, expect
username = "Local owner"
password = secrets.token_urlsafe(28)
env = dict(os.environ, ADMIN_LOGIN_USR=username, ADMIN_LOGIN_PS=password)
server = subprocess.Popen(["node", "server.mjs"], env=env)
try:
 with sync_playwright() as pw:
  browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_PATH"), args=["--no-sandbox","--disable-gpu"])
  page = browser.new_page(viewport={"width":390,"height":844})
  errors=[]
  page.on("pageerror",lambda err:errors.append(str(err)))
  page.goto("http://127.0.0.1:4173/meow")
  expect(page.locator("#login")).to_be_visible()
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  page.fill("#username",username)
  page.fill("#password","wrong")
  page.click("#submit")
  expect(page.locator("#error")).to_contain_text("Incorrect")
  expect(page.locator("#password")).to_have_value("")
  page.fill("#password",password)
  page.click("#submit")
  expect(page.locator("#dashboard")).to_be_visible()
  assert "sq_admin" not in page.evaluate("document.cookie")
  page.reload()
  expect(page.locator("#dashboard")).to_be_visible()
  page.set_viewport_size({"width":1320,"height":850})
  page.get_by_role("button",name="Sign out").click()
  expect(page.locator("#login")).to_be_visible()
  page.reload()
  expect(page.locator("#login")).to_be_visible()
  expect(page.locator("#dashboard")).to_be_hidden()
  assert not errors,errors
  browser.close()
  print("Admin login, mobile width, persistence and logout passed")
finally:
 server.terminate()
 server.wait()
