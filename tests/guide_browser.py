"""Browser test / annotated screen capture for the public guide.

Requirements: Python playwright and Chromium (set CHROMIUM_PATH if needed).
Run from the project root:
    python tests/guide_browser.py --capture
    python tests/guide_browser.py

Uses an isolated mock Supabase endpoint and a temporary browser profile. Never
connects to production or reads real records. The app's actual components render
and its normal event handlers calculate and save against the fake backend.
"""
import argparse, base64, json, os, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:5175"
FAKE_HOST = "https://guide-demo.supabase.co"
CLUB_ID = "00000000-0000-4000-8000-000000000001"
USER_ID = "00000000-0000-4000-8000-000000000002"
EMAIL = "manager@example.test"
NAMES = ["Arjun", "Bhavin", "Dev", "Ishan", "Kabir", "Milan", "Neel", "Ravi", "Sameer", "Varun", "Yash"]

def token(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--capture", action="store_true")
    parser.add_argument("--production", action="store_true", help="Build the fake-config production bundle and test its output")
    args = parser.parse_args()
    env = dict(os.environ, VITE_SUPABASE_URL=FAKE_HOST, VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_guide_demo")
    if args.production:
        import tempfile
        out = tempfile.TemporaryDirectory(prefix="ccm-guide-build-")
        subprocess.run(["npm","run","build","--","--outDir",out.name], cwd=ROOT,env=env,check=True)
        cmd = ["npm","run","preview","--","--host","127.0.0.1","--port","5175","--strictPort","--outDir",out.name]
    else:
        cmd = ["npm","run","dev","--","--host","127.0.0.1","--port","5175","--strictPort"]
    proc = subprocess.Popen(cmd,cwd=ROOT,env=env)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(BASE,timeout=1); break
            except Exception: time.sleep(.2)
        else: raise RuntimeError("Local test server did not start")
        run(args.capture)
    finally:
        proc.terminate()
        try: proc.wait(timeout=3)
        except subprocess.TimeoutExpired: proc.kill()

def run(capture):
    with sync_playwright() as pw:
        executable = os.environ.get("CHROMIUM_PATH")
        browser = pw.chromium.launch(executable_path=executable or None,args=["--no-sandbox","--no-zygote","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader"])
        try:
            markers = {}
            ctx = browser.new_context(viewport={"width":1440,"height":1800},device_scale_factor=1,permissions=["clipboard-read","clipboard-write"])
            seen = []
            ctx.route("**/*",lambda route:route.continue_() if route.request.url.startswith(BASE) else route.abort())
            anon = ctx.new_page()
            anon.on("pageerror",lambda error:seen.append(str(error)))
            anon.goto(BASE)
            anon.get_by_role("heading",name="Sign in",exact=True).wait_for()
            assert anon.get_by_role("link",name="How to Use",exact=True).is_visible()

            def shot(page,name,area,targets,limit=None):
                if not capture: return
                area.scroll_into_view_if_needed()
                box = area.bounding_box()
                scroll = page.evaluate("({x:scrollX,y:scrollY})")
                x,y,w,h=box["x"],box["y"],box["width"],box["height"]
                if limit: h=min(h,limit)
                points=[]
                for target in targets:
                    t=target.bounding_box()
                    if not t: raise RuntimeError(f"Target not visible for {name}")
                    # Place marker on the upper-right edge of the indicated control.
                    px=t["x"]+t["width"]-9
                    py=t["y"]+6
                    points.append({"x":round(max(2.4,min(97.6,(px-x)/w*100)),2),"y":round(max(2.4,min(97.6,(py-y)/h*100)),2)})
                page.screenshot(path=str(ROOT/"public/guide-images"/(name+".png")),full_page=True,
                    clip={"x":x+scroll["x"],"y":y+scroll["y"],"width":w,"height":h},animations="disabled")
                markers[name]=points
                print(f"Captured {name}: {round(w)} × {round(h)}",flush=True)

            shot(anon,"signin",anon.locator(".auth-card"),[anon.get_by_label("Password",exact=True),anon.get_by_role("button",name="Sign in",exact=True),anon.locator(".cloud-actions")])
            # Public page must work without a backend, session or auth API.
            anon.get_by_role("link",name="How to Use",exact=True).click()
            anon.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
            assert anon.title()=="How to Use | Cricket Club Manager"
            assert not anon.locator("input[type=email]").count()
            # Screenshots are generated below during capture; validate on later runs.
            if not capture:
                verify_guide(anon)
            anon.get_by_role("link",name="Get Started",exact=True).first.click()
            anon.get_by_role("heading",name="Sign in",exact=True).wait_for()
            assert not seen,seen
            ctx.close()

            # Mock all backend requests in a fresh, isolated test profile.
            user={"id":USER_ID,"email":EMAIL,"aud":"authenticated","role":"authenticated","created_at":"2026-12-24T00:00:00Z","app_metadata":{},"user_metadata":{}}
            now=int(time.time())
            jwt=token({"alg":"HS256","typ":"JWT"})+"."+token({"sub":USER_ID,"aud":"authenticated","role":"authenticated","exp":now+3600,"iat":now})+".demo"
            session={"access_token":jwt,"refresh_token":"synthetic-demo-token","token_type":"bearer","expires_in":3600,"expires_at":now+3600,"user":user}
            mock={"state":None,"revision":0,"clubs":[]}
            ctx=browser.new_context(viewport={"width":1440,"height":1800},device_scale_factor=1,permissions=["clipboard-read","clipboard-write"])
            ctx.add_init_script("localStorage.setItem('sb-guide-demo-auth-token',"+json.dumps(json.dumps(session))+");")
            def backend(route):
                req=route.request
                url=req.url
                if url.startswith(BASE):
                    route.continue_(); return
                if not url.startswith(FAKE_HOST):
                    route.abort(); return
                headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"}
                if req.method=="OPTIONS":
                    route.fulfill(status=200,headers=headers,body=""); return
                if "/auth/v1/user" in url: body=user
                elif "/auth/v1/token" in url: body=session
                elif "/rest/v1/ccm_memberships" in url: body=mock["clubs"]
                elif "/rest/v1/ccm_clubs" in url: body={"state":mock["state"],"revision":mock["revision"]}
                elif "/rpc/ccm_create_club" in url:
                    mock["state"]=req.post_data_json["p_state"]
                    mock["revision"]=0
                    mock["clubs"]=[{"role":"owner","ccm_clubs":{"id":CLUB_ID,"name":mock["state"]["clubName"],"revision":0}}]
                    body=CLUB_ID
                elif "/rpc/ccm_save_club" in url:
                    mock["state"]=req.post_data_json["p_state"]; mock["revision"]+=1; body=mock["revision"]
                elif "/rpc/ccm_list_managers" in url: body=[]
                elif "/rpc/ccm_invite_manager" in url: body="DEMO-ONLY-NOT-A-REAL-CODE"
                else:
                    raise RuntimeError("Unexpected mock request "+url)
                route.fulfill(status=200,headers=headers,content_type="application/json",body=json.dumps(body))
            ctx.route("**/*",backend)
            page=ctx.new_page()
            page.set_default_timeout(10000)
            page.on("pageerror",lambda e:seen.append(str(e)))
            page.goto(BASE)
            page.get_by_role("heading",name="Club workspaces").wait_for(timeout=15000)
            page.get_by_label("Club name",exact=True).fill("Riverbank CC")
            page.get_by_role("button",name="Create club",exact=True).click()
            page.get_by_role("heading",name="Match dashboard").wait_for()
            # Build the example through the real application interactions.
            field=lambda label:page.get_by_label(label,exact=True)
            field("Fixture / tournament").fill("Sunday League")
            field("Opponent").fill("Hilltop XI")
            field("Match date").fill("2027-01-10")
            field("Start time").fill("09:00")
            field("Ground / venue").fill("Riverside Ground")
            field("Meeting point / time").fill("Clubhouse, 8 AM")
            field("Kit / dress code").fill("Colour")
            field("Match notes").fill("Bring water and club kit.")
            field("Fixture status").last.select_option("Confirmed")
            page.get_by_role("button",name="Players",exact=True).click()
            for name in NAMES:
                field("New player name").fill(name)
                page.get_by_role("button",name="Add player",exact=True).click()
                field(name+" availability").select_option("Available")
            page.get_by_role("button",name="Travel",exact=True).click()
            field("Choose car owner").select_option(label=NAMES[0])
            page.get_by_role("button",name="Add car",exact=True).click()
            field("Choose car owner").select_option(label=NAMES[5])
            page.get_by_role("button",name="Add car",exact=True).click()
            for name in NAMES[1:5]:
                field("Add passenger to Arjun's car").select_option(label=name)
            for name in NAMES[6:10]:
                field("Add passenger to Milan's car").select_option(label=name)
            field("Yash travel").select_option(label="Self travel")
            page.locator(".field").filter(has=page.get_by_text("Settlement",exact=True)).locator("select").last.select_option(label="Pay separately")
            field("Pickup / car notes").first.fill("Clubhouse, 8 AM")
            field("Pickup / car notes").last.fill("Station gate, 8 AM")
            # Match plan is ready before recording expenses.
            panel=lambda title:page.locator("section.panel").filter(has=page.get_by_role("heading",name=title,exact=True))
            page.get_by_role("button",name="WhatsApp",exact=True).click()
            page.get_by_role("button",name="Match plan",exact=True).click()
            assert "Self travel: Yash" in page.locator(".message-bubble").inner_text()
            shot(page,"match-plan",panel("Message preview"),[page.get_by_role("button",name="Match plan",exact=True),page.locator(".message-bubble"),page.get_by_role("button",name="Copy WhatsApp message")])
            page.get_by_role("button",name="Copy WhatsApp message").click()
            page.get_by_role("button",name="Copied!").wait_for()
            assert "Sunday League" in page.evaluate("navigator.clipboard.readText()")
            page.get_by_role("button",name="Travel",exact=True).click()
            shot(page,"travel",panel("Car assignments"),[page.get_by_role("button",name="Add car",exact=True),page.locator(".field").filter(has=page.get_by_text("Settlement",exact=True)).locator("select").first,field("Add passenger to Arjun's car")])
            page.get_by_role("button",name="Collections",exact=True).click()
            field("Match fee (₹)").fill("10500")
            field("Other expenses (₹)").fill("500")
            assert "₹12,000" in panel("Match expenses").inner_text()
            assert "₹11,500" in panel("Settlement breakdown").inner_text()
            assert "₹500" in panel("Settlement breakdown").inner_text()
            expenses=page.locator(".overview-grid").filter(has=page.get_by_role("heading",name="Match expenses",exact=True))
            shot(page,"expenses",expenses,[field("Other expenses (₹)"),panel("Match expenses").locator(".mini-detail").last,panel("Settlement breakdown").locator(".expense-total.grand")])
            shot(page,"reimbursements",panel("Car-owner reimbursements"),[panel("Car-owner reimbursements").get_by_text("Credited",exact=True),panel("Car-owner reimbursements").get_by_role("button",name="⬜ Pending",exact=True)])
            rows=panel("Individual contributions").locator("tbody tr")
            rows.filter(has_text="Arjun").get_by_role("button",name="Pending",exact=True).click()
            field("Amount received from Bhavin").fill("500")
            assert "₹10,400" in panel("Settlement breakdown").inner_text()
            assert rows.filter(has_text="Bhavin").get_by_role("button",name="Partial",exact=True).is_visible()
            shot(page,"payments",panel("Individual contributions"),[rows.first.locator("td").nth(4),field("Amount received from Bhavin"),rows.first.locator(".payment-status")],limit=400)
            page.get_by_role("button",name="Payment summary",exact=True).click()
            assert "Pending Collections – ₹10,400" in page.locator(".message-bubble").inner_text()
            shot(page,"payment-summary",panel("Message preview"),[page.get_by_role("button",name="Payments",exact=True),page.locator(".message-bubble"),page.get_by_role("button",name="Copy WhatsApp message")])
            page.get_by_role("button",name="Players",exact=True).click()
            shot(page,"players",panel("Squad & availability"),[page.get_by_role("button",name="Add player",exact=True),field("Arjun availability"),panel("Squad & availability").locator("tbody tr").first.locator(".checkbox-cell")],limit=415)
            page.get_by_role("button",name="Overview",exact=True).click()
            shot(page,"fixture",panel("Fixture details"),[field("Opponent"),field("Ground / venue"),panel("Fixture details").locator(".field").filter(has=page.get_by_text("Fixture status",exact=True)).locator("select")])
            page.evaluate("scrollTo(0,0)")
            shot(page,"overview",page.locator(".app-shell"),[page.get_by_role("button",name="New match"),panel("Weekly checklist"),panel("Collection progress")],limit=1140)
            # Confirm final payments and separate reimbursement.
            page.get_by_role("button",name="Collections",exact=True).click()
            for name in NAMES[1:]:
                rows.filter(has_text=name).locator("button.payment-status").click()
            panel("Car-owner reimbursements").get_by_role("button",name="⬜ Pending",exact=True).click()
            assert "₹0" in panel("Settlement breakdown").locator(".expense-total.grand").inner_text()
            assert "✅ Reimbursed" in panel("Car-owner reimbursements").inner_text()
            field("Fixture status").first.select_option("Completed")
            page.get_by_text("Saved to cloud",exact=True).wait_for(timeout=10000)
            assert mock["state"]["matches"][0]["status"]=="Completed"
            # Verify workspace nav opens public docs without changing any match.
            with page.expect_popup() as popup:
                page.get_by_role("link",name="How to Use",exact=False).click()
            popup.value.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
            popup.value.close()
            assert page.get_by_role("heading",name="Match collections").is_visible()
            if not capture:
                page.set_viewport_size({"width":390,"height":844})
                page.get_by_role("button",name="Open navigation").click()
                with page.expect_popup() as mobile_popup:
                    page.get_by_role("link",name="How to Use",exact=False).click()
                mobile_popup.value.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
                mobile_popup.value.close()
                page.get_by_role("button",name="Close navigation").click()
                page.set_viewport_size({"width":1440,"height":1800})
            page.get_by_role("button",name="Clubs",exact=True).click()
            page.get_by_role("heading",name="Club workspaces").wait_for()
            shot(page,"clubs",page.locator(".club-card"),[page.get_by_role("button",name="Manage",exact=True),page.get_by_role("button",name="Create club",exact=True),page.get_by_role("button",name="Review invitation",exact=True)])
            assert page.get_by_role("link",name="How to Use").is_visible()
            page.get_by_role("link",name="How to Use").click()
            page.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
            if capture:
                (ROOT/"src/guide/annotations.json").write_text(json.dumps(markers,indent=2)+"\n")
            assert not seen,seen
            ctx.close()

            if not capture:
                # Every guide navigation link and image at representative screen sizes.
                for width,height in [(320,730),(390,844),(768,1024),(1024,768),(1440,900)]:
                    context=browser.new_context(viewport={"width":width,"height":height})
                    external=[]
                    def public_route(route):
                        if route.request.url.startswith(BASE):route.continue_()
                        else:external.append(route.request.url);route.abort()
                    context.route("**/*",public_route)
                    p=context.new_page()
                    p.goto(BASE+"/how-to-use")
                    p.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
                    verify_guide(p)
                    assert not external,external
                    # Test every home CTA, the brand, and the walkthrough link.
                    p.get_by_role("link",name="Start the walkthrough").click()
                    assert p.evaluate("location.hash")=="#club-setup"
                    for index in range(p.get_by_role("link",name="Get Started",exact=True).count()):
                        p.get_by_role("link",name="Get Started",exact=True).nth(index).click()
                        p.get_by_role("heading",name="Sign in",exact=True).wait_for()
                        p.go_back();p.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
                    p.locator(".guide-brand").click()
                    p.get_by_role("heading",name="Sign in",exact=True).wait_for()
                    p.go_back();p.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
                    if width>=768:
                        p.locator(".guide-current").click()
                        p.get_by_role("heading",name="Manage your cricket club with confidence.").wait_for()
                    p.evaluate("scrollTo(0,0)")
                    if width in (390,768,1440):
                        p.screenshot(path=str(ROOT.parent/f"guide-review-{width}.png"),full_page=False)
                    # Mobile sign-in guide entry remains directly visible.
                    p.get_by_role("link",name="Get Started",exact=True).first.click()
                    p.get_by_role("heading",name="Sign in",exact=True).wait_for()
                    assert p.get_by_role("link",name="How to Use",exact=True).is_visible()
                    p.get_by_role("button",name="Create account",exact=True).click()
                    p.get_by_role("heading",name="Create your account").wait_for()
                    assert p.get_by_role("link",name="How to Use",exact=True).is_visible()
                    p.get_by_role("button",name="Back to sign in").click()
                    p.get_by_role("button",name="Forgot password?").click()
                    p.get_by_role("heading",name="Reset your password").wait_for()
                    assert p.get_by_role("link",name="How to Use",exact=True).is_visible()
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                    context.close()
                    print(f"PASS layout and navigation at {width} × {height}",flush=True)
            print("PASS signed-out guide, synthetic match lifecycle, workspace entry, and no external data access",flush=True)
        finally:
            browser.close()

def verify_guide(page):
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    links=page.locator("nav[aria-label='Guide contents'] a")
    for link in links.all():
        target=link.get_attribute("href")
        link.click()
        assert page.evaluate("location.hash")==target
        assert page.locator(target).is_visible()
    for image in page.locator(".guide-shot img").all():
        image.scroll_into_view_if_needed()
        image.evaluate("(img) => img.decode()")
        assert image.evaluate("img=>img.naturalWidth>0")
    for faq in page.locator(".guide-faq details").all():
        faq.locator("summary").click()
        assert faq.get_attribute("open") is not None
        faq.locator("summary").click()
    for link in page.locator(".guide-image-link").all():
        with page.expect_popup() as popup:
            link.click()
        popup.value.wait_for_load_state()
        assert popup.value.url.endswith(".png")
        popup.value.close()
    page.get_by_role("link",name="Back to top").click()
    assert page.evaluate("location.hash")=="#guide-main"
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    page.evaluate("scrollTo(0,0)")

if __name__=="__main__":
    main()
