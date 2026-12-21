"""Run after node server.mjs, using a disposable Chromium context."""
import os
import zipfile
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("http://127.0.0.1:4173/")
    page.locator("#idea").fill("Create a photography portfolio")
    page.locator("#brief button").click()
    page.wait_for_url("**/builder")
    expect(page.locator("#prompt")).to_have_value("Create a photography portfolio")
    page.select_option("#mode", "local")
    page.fill("#count", "12")
    page.click("#generate")
    assert page.locator("#page option").count() == 12
    page.frame_locator("#frame").get_by_role("link", name="Gallery",exact=True).click()
    expect(page.locator("#page")).to_have_value("1")
    page.select_option("#page", "0")
    page.fill("#title", "A new heading")
    page.locator("#edit button.primary").click()
    assert page.frame_locator("#frame").locator("h1").text_content() == "A new heading"
    page.click("#undo")
    assert page.frame_locator("#frame").locator("h1").text_content() != "A new heading"
    page.click("#redo")
    assert page.frame_locator("#frame").locator("h1").text_content() == "A new heading"
    page.select_option("#device", "390px")
    page.click("#codemode")
    assert "A new heading" in page.locator("#code").text_content()
    page.click("#previewmode")
    page.click("#save")
    page.get_by_text("Project saved", exact=False).wait_for()
    page.click("#projects")
    page.get_by_role("button", name="Open", exact=True).first.click()
    page.wait_for_selector("#dialog", state="hidden")
    with page.expect_download() as download:
        page.click("#export")
    with zipfile.ZipFile(download.value.path()) as archive:
        assert len(archive.namelist()) == 14
        assert b"A new heading" in archive.read("index.html")
    page.fill("#title","Another version")
    page.locator("#edit button.primary").click()
    page.click("#save")
    page.get_by_text("Project saved (revision 2).",exact=True).wait_for()
    page.click("#versions")
    page.get_by_text("Load revision 1",exact=False).click()
    page.wait_for_selector("#dialog", state="hidden")
    assert page.locator("#title").input_value()=="A new heading"
    page.click("#publish")
    assert page.locator("#dialog select option").count() == 4
    page.click("#close")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
    assert not errors, errors
    browser.close()
print("V19 Chromium landing, edit, undo/redo, save, history restore, export, publish dialog and mobile checks passed")
