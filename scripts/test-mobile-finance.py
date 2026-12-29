"""Replay the zero-credit draft and Arabic financial controls on a disposable phone profile."""
import argparse
import os
from pathlib import Path
import re
import shutil
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="http://127.0.0.1:3000/")
parser.add_argument("--html", type=Path, help="Serve only this self-contained test file, offline")
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
if args.screenshots:
    args.screenshots.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=12_000)


def button(page, name):
    return page.get_by_role("button", name=re.compile(name)).first


def capture(page, label):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    if args.screenshots:
        page.screenshot(path=str(args.screenshots / f"{label}.png"), scale="css")


def shortfall(page):
    # Model an existing commitment that now costs more than the opening balance.
    page.wait_for_function("!!localStorage.president_campaign_v2")
    page.evaluate("""() => {
        const save = JSON.parse(localStorage.president_campaign_v2);
        for (const state of [save.initial, save.game]) {
            state.macro.politicalCapital = 0;
            state.macro.treasurySYP = -88100000000;
            state.enactedDecrees = ['ANTI_CORRUPTION_COMMISSION'];
        }
        save.draft.activePoliticalActions = ['SMUGGLING_BORDER_SWEEP'];
        localStorage.president_campaign_v2 = JSON.stringify(save);
    }""")
    page.reload()
    panel = page.locator('[data-panel-btn=decrees]').first
    panel.tap()
    hearing = page.locator('[data-decree-id=CABINET_HEARING]')
    strip = page.locator('[data-tour=pc-budget]')
    expect(strip).to_contain_text("−12")
    expect(hearing).to_have_attribute("data-state", "available")
    expect(page.locator('[data-decree-id=PROPERTY_RESTITUTION_PORTAL]')).to_have_attribute("data-state", "locked")
    capture(page, "opening")
    button(hearing, "أضف إلى الحصيلة").tap()
    expect(strip).to_contain_text("−4")
    button(page, "إغلاق اللوحة").tap()
    seal = page.locator('[data-flow-open=review]').first
    seal.tap()
    confirm = button(page, "تأكيد وإنهاء")
    expect(confirm).to_be_disabled()
    button(page, "^عودة").tap()
    panel.tap()
    action = page.locator('[data-decree-id=UNITY_SPEECH]')
    button(action, "أضف إلى الحصيلة").tap()
    button(page, "تأكيد التفعيل").tap()
    expect(action).to_have_attribute("data-state", "queued")
    expect(strip).not_to_contain_text("−4")
    button(page, "إغلاق اللوحة").tap()
    seal.tap()
    expect(confirm).to_be_enabled()
    capture(page, "funded")
    print("PASS carried 12-point shortfall, hearing +8, blocked signature at -4, speech +4, signature enabled")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
    ctx = browser.new_context(**pw.devices["Pixel 5"], locale="ar-SY", reduced_motion="reduce",
                              service_workers="block")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    origin = args.url.rstrip("/") + "/"
    path = origin + "?play=1"
    if args.html:
        data = args.html.read_bytes()
        ctx.route("**/*", lambda route: route.fulfill(content_type="text/html; charset=utf-8", body=data)
                  if route.request.url == path else route.abort())
        ctx.set_offline(True)
    else:
        ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    try:
        page.goto(path)
        page.evaluate("document.fonts.ready")
        shortfall(page)
        assert not errors, errors
    except Exception:
        capture(page, "failure")
        raise
    finally:
        browser.close()
