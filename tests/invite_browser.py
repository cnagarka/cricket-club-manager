"""Isolated synthetic browser flow; no Supabase or WhatsApp requests."""
import os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright, expect

BASE="http://127.0.0.1:5188"
env=dict(os.environ,VITE_CCM_DEMO="true",VITE_SUPABASE_URL="",VITE_SUPABASE_PUBLISHABLE_KEY="")
proc=subprocess.Popen(["npm","run","dev","--","--host","127.0.0.1","--port","5188","--strictPort"],env=env)
try:
    for _ in range(100):
        try:
            urllib.request.urlopen(BASE,timeout=1);break
        except Exception:time.sleep(.2)
    else:raise RuntimeError("Preview server unavailable")
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None,args=["--no-sandbox","--disable-dev-shm-usage"])
        ctx=browser.new_context(viewport={"width":390,"height":844},permissions=["clipboard-read","clipboard-write"])
        ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort())
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(BASE)
        page.get_by_role("button",name="Demo owner").click()
        page.get_by_role("button",name="Manage",exact=True).click()
        page.get_by_label("Invitation role").select_option("manager")
        page.get_by_role("button",name="Create invitation").click()
        link=page.get_by_label("Private invitation link").first.input_value()
        assert "#invite=" in link
        expect(page.get_by_role("link",name="Share via WhatsApp")).to_have_attribute("href",__import__("re").compile("https://wa.me/"))
        page.get_by_role("button",name="Sign out").click()
        page.goto(link)
        expect(page.get_by_text("You have a club invitation",exact=False)).to_be_visible()
        assert "#invite=" not in page.url
        page.get_by_role("button",name="Demo manager").click()
        page.get_by_role("button",name="Review invitation").click()
        expect(page.get_by_role("heading",name="Demo Cricket Club")).to_be_visible()
        page.get_by_role("button",name="Accept invitation").click()
        expect(page.get_by_role("heading",name="Match dashboard")).to_be_visible()
        page.get_by_role("button",name="Open navigation").click()
        page.get_by_role("button",name="Collections",exact=True).click()
        expect(page.get_by_label("Match fee (₹)")).to_be_disabled()
        page.get_by_role("button",name="Open navigation").click()
        page.get_by_role("button",name="Clubs",exact=True).click()
        page.get_by_role("button",name="Sign out").click()
        page.get_by_role("button",name="Demo owner").click()
        page.get_by_role("button",name="Manage",exact=True).click()
        expect(page.get_by_text("demo-guest@example.invalid")).to_be_visible()
        page.get_by_label("Invitation role").select_option("treasurer")
        page.get_by_role("button",name="Create invitation").click()
        treas_link=page.get_by_label("Private invitation link").first.input_value()
        page.get_by_role("button",name="Sign out").click()
        page.goto(treas_link)
        page.get_by_role("button",name="Demo treasurer").click()
        page.get_by_role("button",name="Review invitation").click()
        page.get_by_role("button",name="Accept invitation").click()
        expect(page.get_by_role("heading",name="Match dashboard")).to_be_visible()
        expect(page.get_by_label("Fixture / tournament")).to_be_disabled()
        page.get_by_role("button",name="Open navigation").click()
        page.get_by_role("button",name="Collections",exact=True).click()
        expect(page.get_by_label("Match fee (₹)")).to_be_enabled()
        assert not errors,errors
        print("Invitation preview browser: manager + treasurer acceptance and role controls passed.")
        browser.close()
finally:
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()
