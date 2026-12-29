"""Arabic UI, rotation and recovery in isolated Playwright contexts.
Use a local build. Family-based layouts are simulated CSS sizes, not hardware tests.
"""
import argparse
import os
from pathlib import Path
import re
import shutil
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="http://127.0.0.1:3000/")
parser.add_argument("--engine", choices=["chromium", "webkit", "firefox"])
parser.add_argument("--match", default="")
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
if args.screenshots:
    args.screenshots.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)


def box(width, height):
    return {"width": width, "height": height}


def cases(pw):
    # Android display zoom and browser controls change the available width
    # and height. Exercise different settings instead of claiming native sizes.
    for family, width, height, density in [
        ("S24-Ultra-range", 384, 832, 3.75), ("S25-Ultra-range", 412, 892, 3.5),
        ("S26-Ultra-range", 360, 780, 4), ("Redmi-Note-12-ProPlus-range", 393, 873, 2.75),
        ("Redmi-Note-13-ProPlus-range", 407, 904, 3), ("Redmi-Note-14-ProPlus-range", 412, 915, 3),
        ("Redmi-Note-15-ProPlus-range", 427, 924, 3), ("small-phone", 320, 568, 2),
        ("Android-tablet", 800, 1280, 2),
    ]:
        yield "chromium", family, dict(pw.devices["Galaxy S24"], viewport=box(width, height),
            device_scale_factor=density), box(height, width)
    for version in range(13, 18):
        device = f"iPhone {version} Pro Max"
        yield "webkit", device.replace(" ", "-"), pw.devices[device].copy(), pw.devices[device + " landscape"]["viewport"]
    # No named 18 Pro Max profile in the installed browser data. Test a
    # prospective large layout with browser chrome in both orientations.
    yield "webkit", "large-Pro-Max-proxy", dict(pw.devices["iPhone 17 Pro Max"],
        viewport=box(448, 780)), box(850, 390)
    yield "webkit", "iPad-Pro-11", pw.devices["iPad Pro 11"].copy(), box(1194, 834)
    yield "firefox", "phone-touch", dict(viewport=box(390, 844), has_touch=True), box(844, 390)
    yield "firefox", "tablet-touch", dict(viewport=box(768, 1024), has_touch=True), box(1024, 768)


def exercise(browser, label, options, landscape):
    options.pop("default_browser_type", None)
    portrait = options["viewport"]
    context = browser.new_context(**options, locale="ar-SY", reduced_motion="reduce", service_workers="block")
    page = context.new_page()
    page.set_default_timeout(30_000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    origin = args.url.rstrip("/") + "/"
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    stage = "menu"

    def btn(name):
        return page.get_by_role("button", name=re.compile(name)).first

    def geometry(name):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), name
        assert page.evaluate("getComputedStyle(document.body).direction === 'rtl'"), name
        if args.screenshots:
            page.screenshot(path=str(args.screenshots / f"{label}-{name}.png"), scale="css")

    try:
        page.goto(origin)
        page.locator("[data-consent-action=decline]").first.tap()
        page.evaluate("document.fonts.ready")
        geometry("title")
        btn("لعبة جديدة").tap()
        stage = "first-run tour"
        btn("تخطي الجولة").tap()
        expect(btn("تخطي الجولة")).to_be_hidden()
        stage = "map"
        seal = page.locator("[data-flow-open=review]").first
        expect(seal).to_be_in_viewport()
        geometry("map")
        page.locator("[data-panel-btn=tax]").first.tap()
        expect(page.get_by_role("dialog", name="الخزينة")).to_be_visible()
        btn("إغلاق اللوحة").tap()
        stage = "mortgage amounts"
        page.locator("[data-panel-btn=emergency]").first.tap()
        btn("رهون سيادية").tap()
        mortgages = page.locator("article[id^=mortgage_]")
        expect(mortgages).to_have_count(2)
        page.evaluate("document.fonts.ready")
        mortgages.first.evaluate("el => el.scrollIntoView({block: 'start', behavior: 'instant'})")
        geometry("mortgages")
        # A document-wide scroll check misses a price spilling out of its box.
        for card_id, amount in [("mortgage_tartus_port", "+$150M"), ("mortgage_khneifis_phosphate", "+$300M")]:
            card = page.locator("#" + card_id)
            expect(card.locator(".cost b")).to_have_text(amount)
            expect(card.locator(".cost small")).to_have_text("دفعة واحدة")
            expect(card.locator(".fx-chip.dn")).to_contain_text("كل دور")
            expect(card.locator(".cost b")).to_have_css("direction", "ltr")
            sizes = card.evaluate("""card => {
                const rect = selector => card.querySelector(selector).getBoundingClientRect();
                const box = rect('.cost'), copy = rect('.ct'), money = rect('.cost b');
                return [card.getBoundingClientRect().left, box.left, money.left, money.right,
                        box.right, copy.left, copy.right, card.getBoundingClientRect().right];
            }""")
            assert all(a <= b + 0.5 for a, b in zip(sizes, sizes[1:])), (label, amount, sizes)
        btn("إغلاق اللوحة").tap()
        stage = "review"
        seal.tap()
        confirm = btn("تأكيد وإنهاء")
        expect(confirm).to_be_in_viewport(ratio=.98)
        page.set_viewport_size(landscape)
        page.wait_for_function("innerWidth > innerHeight")
        expect(confirm).to_be_in_viewport(ratio=.98)
        geometry("review-landscape")
        page.set_viewport_size(portrait)
        page.wait_for_function("innerWidth < innerHeight")
        expect(confirm).to_be_in_viewport(ratio=.98)
        geometry("review")
        confirm.tap()
        stage = "results"
        page.locator("[data-flow-stage=results]").wait_for()
        btn("تخطي إلى الملخص المالي").tap()
        btn("متابعة المهام").tap()
        option = page.locator('[data-event-option-id][aria-disabled=false]').first
        option.wait_for()
        page.wait_for_function("JSON.parse(localStorage.president_campaign_v2).game.turnNumber===2")
        before = page.evaluate("JSON.parse(localStorage.president_campaign_v2).game.activeEvents.map(e=>e.id)")
        assert before
        stage = "reload"
        page.reload()
        resume = page.get_by_role("dialog", name="القائمة الرئيسية").get_by_role("button", name=re.compile("متابعة")).first
        resume.or_(option).first.wait_for()
        if resume.is_visible():
            resume.tap()
        option.wait_for()
        expect(seal).to_be_disabled()
        assert page.evaluate("JSON.parse(localStorage.president_campaign_v2).game.activeEvents.map(e=>e.id)") == before
        geometry("pending")
        stage = "confirmation"
        option.tap()
        expect(option).to_have_attribute("aria-pressed", "true")
        btn("تنفيذ القرار").tap()
        approve = btn("تأكيد واعتماد القرار")
        expect(approve).to_be_visible()
        approve.tap()
        page.wait_for_function("JSON.parse(localStorage.president_campaign_v2).game.activeEvents.length===0")
        expect(seal).to_be_enabled()
        assert page.evaluate("JSON.parse(localStorage.president_campaign_v2).game.turnNumber") == 2
        assert not errors, errors
        print("PASS", label, portrait, landscape, flush=True)
    except Exception as error:
        print("FAIL", label, stage, str(error)[:650], errors, flush=True)
        if args.screenshots:
            page.screenshot(path=str(args.screenshots / f"{label}-failure.png"), scale="css")
        raise
    finally:
        context.close()


with sync_playwright() as pw:
    failed = []
    total = 0
    for engine in ("chromium", "webkit", "firefox"):
        if args.engine and engine != args.engine:
            continue
        profiles = [c for c in cases(pw) if c[0] == engine and re.search(args.match, c[1])]
        if not profiles:
            continue
        launch = {}
        if engine == "chromium":
            launch["executable_path"] = os.getenv("CHROMIUM") or shutil.which("chromium")
        browser = getattr(pw, engine).launch(**launch)
        print(engine, browser.version, flush=True)
        for _, name, profile, rotated in profiles:
            total += 1
            try:
                exercise(browser, name, profile, rotated)
            except Exception:
                failed.append(name)
        browser.close()
    print(f"{total-len(failed)}/{total} profiles passed", failed)
    if failed or not total:
        raise SystemExit(1)
