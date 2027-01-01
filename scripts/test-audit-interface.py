"""Run against a fresh production build served on localhost, with Python Playwright."""
from collections import Counter
import os
import re
import shutil
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


URL = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4182').rstrip('/') + '/'
errors = []


def page_at(browser, width, height, path='?play=1'):
    # Isolate document requests from service-worker installation and precaching.
    p = browser.new_page(viewport=dict(width=width, height=height),
                         reduced_motion='reduce', service_workers='block')
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(URL + path)
    p.locator('[data-tour=settings-gear]').wait_for()
    p.evaluate('document.fonts.ready')
    return p


def button(p, label):
    return p.get_by_role('button', name=re.compile(label)).first


def check_network(browser):
    p = page_at(browser, 1440, 900)
    urls = p.evaluate("performance.getEntriesByType('resource').map(e => e.name)")
    paths = Counter(urlparse(url).path for url in urls if urlparse(url).path.endswith('.js'))
    for module in ('GameIcon', 'AchievementToast'):
        assert sum(count for path, count in paths.items() if module in path) == 1, paths
    assert paths and all(count == 1 for count in paths.values()), paths
    print('Single transfers', dict(paths))
    p.close()


def check_menu_overlays(p):
    for opener, selector in [('عن اللعبة', 'a[href]'), ('الإنجازات', '[role=tab]')]:
        owner = button(p, opener)
        owner.click()
        expect(p.locator('[role=dialog][inert]')).to_have_count(1)
        front = p.locator('[role=dialog]:not([inert])')
        expect(front.locator('[data-autofocus]')).to_be_focused()
        for index in (0, 1):
            p.keyboard.press('Tab')
            expect(front.locator(selector).nth(index)).to_be_focused()
        p.keyboard.press('Shift+Tab')
        expect(front.locator(selector).first).to_be_focused()
        p.keyboard.press('Escape')
        expect(owner).to_be_focused()

def check_title(browser, width, height):
    p = page_at(browser, width, height, '')
    menu = p.get_by_role('dialog', name='القائمة الرئيسية')
    expect(menu.locator('[data-autofocus]')).to_be_focused()
    # With consent unset every tab stop through Decline is unobscured.
    for _ in range(24):
        p.keyboard.press('Tab')
        assert p.evaluate("""() => {
          const e = document.activeElement, r = e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }"""), p.evaluate('document.activeElement.outerHTML.slice(0, 100)')
        if p.locator('[data-consent-action=decline]:focus').count():
            break
    expect(p.locator('[data-consent-action=decline]')).to_be_focused()
    p.keyboard.press('Enter')
    check_menu_overlays(p)
    difficulty = p.locator('select[aria-describedby=difficulty-summary]')
    difficulty.select_option('realistic')
    expect(p.locator('#difficulty-summary')).to_contain_text('تأخّر البناء')
    button(p, 'دليل البروتوكول').click()
    p.get_by_role('dialog', name='الجولة التعريفية').wait_for()
    p.keyboard.press('Escape')
    expect(difficulty).to_have_value('realistic')
    assert not p.evaluate('localStorage.president_has_started_v1 || localStorage.president_guide_tour_v2')
    button(p, 'الإعدادات$').click()
    radios = p.locator('[role=menuitemradio]')
    expect(radios).to_have_count(2)
    for radio in radios.all():
        radio.click()
        p.mouse.move(0, 0)
        expect(radio).to_have_attribute('aria-checked', 'true')
        assert radio.evaluate(r"""e => {
          const luminance = color => color.match(/\d+/g).slice(0,3).reduce((sum,c,i) => {
            const v = Number(c) / 255;
            return sum + [0.2126,0.7152,0.0722][i] *
              (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
          }, 0);
          const light = luminance(getComputedStyle(e).backgroundColor);
          const dark = luminance(getComputedStyle(e.querySelector('span')).color);
          return (light + .05) / (dark + .05) >= 4.5;
        }""")
    crt = p.locator('[role=switch][aria-label*=CRT]')
    arrows = p.locator('[role=switch][aria-label*="النزوح"]')
    crt.click()
    arrows.click()
    p.reload()
    button(p, 'الإعدادات$').click()
    expect(crt).to_have_attribute('aria-checked', 'true')
    expect(arrows).to_have_attribute('aria-checked', 'false')
    print('Title traversal, privacy, guide, contrast and preferences', width, height)
    p.close()


def check_layout(browser):
    p = page_at(browser, 568, 320)
    p.get_by_role('button', name='طبقات التنمية', exact=True).click()
    p.locator('[data-layer-id="people"]').click()
    for w, h in [(568, 320), (320, 256), (320, 568), (375, 667), (812, 375), (1440, 900)]:
        p.set_viewport_size(dict(width=w, height=h))
        p.wait_for_function("""() => {
          const hits = [...document.querySelectorAll('.map-badge')].map(e => e.getBoundingClientRect());
          const legend = document.querySelector('[aria-label^="مفتاح طبقة"]').getBoundingClientRect();
          const controls = document.querySelector('[aria-label="طبقات الخارطة"]').getBoundingClientRect();
          return hits.length === 14 && hits.every((r,i) =>
            r.top >= controls.bottom && r.bottom <= legend.top && r.left >= 0 && r.right <= innerWidth &&
            hits.every((b,j) => i===j || b.right<=r.left || r.right<=b.left || b.bottom<=r.top || r.bottom<=b.top));
        }""", timeout=3000)
        if (w, h) == (320, 256):
            expect(p.locator('.stats-bar button')).to_have_count(4)
            assert p.locator('.stats-bar button').evaluate_all("bs=>bs.every(b=>b.scrollWidth <= b.clientWidth+1)")
        if (w, h) == (568, 320):
            p.locator('[data-tour=settings-gear]').click()
            cells = p.locator('[aria-label="ملخص الحفظ الحالي"] > div')
            expect(cells).to_have_count(4)
            assert cells.evaluate_all("cs => cs.every(c=> c.scrollWidth<=c.clientWidth+1)")
            p.keyboard.press('Escape')
        p.locator('[data-flow-open=review]').click()
        confirm = button(p, 'تأكيد وإنهاء')
        expect(confirm).to_be_in_viewport(ratio=1)
        if h < 400:
            content = p.locator('.review-content')
            assert content.evaluate("e=> e.clientHeight > 160 && e.scrollHeight > e.clientHeight")
            assert p.locator('.flow-tray-ledger td').evaluate_all(
                "cells=>cells.every(c => c.clientWidth >= 80 && c.scrollWidth <= c.clientWidth + 1)")
            content.evaluate("e=>e.scrollTop=e.scrollHeight")
            expect(p.locator('.flow-tray-warn')).to_be_in_viewport()
            expect(confirm).to_be_in_viewport(ratio=1)
        p.keyboard.press('Escape')
        print('Population and review geometry', w, h)
    p.close()


def check_panels(browser):
    p = page_at(browser, 1440, 900)
    p.locator('[data-flow-open=review]').click()
    button(p, 'تجربة تعديل').click()
    tabs = p.get_by_role('tab')
    tabs.first.focus()
    for key, index in [('ArrowLeft', 1), ('ArrowRight', 0), ('End', 3), ('Home', 0)]:
        p.keyboard.press(key)
        expect(tabs.nth(index)).to_be_focused()
        expect(tabs.nth(index)).to_have_attribute('aria-selected', 'true')
    p.keyboard.press('Tab')
    expect(p.locator('[role=tab]:focus')).to_have_count(0)
    p.locator('input[aria-label="ضريبة أرباح الشركات"]').press('ArrowUp')
    p.locator('[data-flow-open=review]').click()
    compare = p.locator('summary[aria-label^="مقارنة أثر"]')
    compare.click()
    p.set_viewport_size(dict(width=568, height=320))
    expect(button(p, 'تأكيد وإنهاء')).to_be_in_viewport(ratio=1)
    p.locator('[data-flow-stage=review] button[aria-label*="ضريبة"]').click()
    expect(compare).to_have_count(0)
    p.keyboard.press('Escape')
    p.set_viewport_size(dict(width=1440, height=900))
    p.locator('[data-panel-btn=stats]').click()
    p.locator('summary').filter(has_text='شروط العنقاء').click()
    expect(p.get_by_text('متوسط تعافي المحافظات', exact=True)).to_be_visible()
    print('RTL tabs, first-turn edit, comparison, undo and Phoenix goals')
    p.close()


def check_loans(browser, width, height):
    p = page_at(browser, width, height)
    p.locator('[data-tour=settings-gear]').click()
    check_menu_overlays(p)
    p.keyboard.press('Escape')
    p.locator('[data-panel-btn=emergency]').click()
    sign = button(p, '^توقيع$')
    sign.click()
    dialog = p.locator('dialog[open]')
    expect(dialog.locator('[data-autofocus]')).to_be_focused()
    for key, selector in [('Tab', 'footer button:first-child'), ('Tab', 'footer button:last-child'),
                          ('Tab', 'header button'), ('Shift+Tab', 'footer button:last-child')]:
        p.keyboard.press(key)
        expect(dialog.locator(selector)).to_be_focused()
    p.keyboard.press('Escape')
    expect(sign).to_be_focused()
    print('Loan focus wrapping', width, height)
    p.close()


def check_crisis(browser):
    p = page_at(browser, 1440, 900)
    p.locator('[data-flow-open=review]').click()
    button(p, 'تأكيد وإنهاء').click()
    button(p, 'تخطي إلى الملخص').click()
    button(p, 'متابعة المهام').click()
    rows = p.locator('[data-event-option-id]')
    expect(rows.first).to_be_focused()
    snapshot = lambda: p.evaluate('localStorage.president_campaign_v2')
    before = snapshot()
    p.keyboard.press('2')
    expect(rows.nth(1)).to_be_focused()
    prompt = p.get_by_role('dialog', name='تأكيد الخيار', exact=True)
    for trigger in (rows.nth(1), button(p, 'تنفيذ القرار')):
        trigger.focus()
        p.keyboard.down('Enter')
        expect(prompt.locator('[data-autofocus]')).to_be_focused()
        p.keyboard.down('Enter')
        p.keyboard.up('Enter')
        expect(prompt).to_be_visible()
        for key in ['Tab', 'Tab', 'Tab', 'Shift+Tab']:
            p.keyboard.press(key)
            expect(prompt.locator('button:focus')).to_have_count(1)
        assert snapshot() == before
        p.keyboard.press('Escape')
        expect(trigger).to_be_focused()
    for key in ('Space', 'Enter'):
        p.keyboard.press('Escape')
        rows.first.press(key)
        expect(rows.first).to_have_attribute('aria-pressed', 'true')
        expect(prompt).to_have_count(0)
    p.keyboard.press('Enter')
    expect(prompt).to_be_visible()
    assert snapshot() == before
    p.keyboard.press('Enter')
    expect(prompt).to_have_count(0)
    assert p.evaluate('JSON.parse(localStorage.president_campaign_v2).game.activeEvents.length === 0')
    assert 'opt_absorb' in snapshot() and before != snapshot()
    print('Crisis selection, held Enter on both controls, modal focus and separate confirmation')
    p.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    check_network(browser)
    for size in [(360, 740), (390, 844), (1440, 900)]:
        check_title(browser, *size)
    check_layout(browser)
    check_panels(browser)
    check_loans(browser, 1440, 900)
    check_loans(browser, 360, 740)
    check_crisis(browser)
    browser.close()
    assert not errors, errors
