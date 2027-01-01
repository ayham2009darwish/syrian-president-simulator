"""Opening and ledger workflow against an isolated copy of the exact offline build."""
from pathlib import Path
import argparse
import re
from shutil import which
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html', type=Path, required=True)
parser.add_argument('--screens', type=Path)
parser.add_argument('--engine', choices=['chromium', 'webkit', 'firefox'], default='chromium')
parser.add_argument('--width', type=int, default=393)
args = parser.parse_args()
payload = args.html.read_bytes()
origin = 'https://offline.invalid/'
expect.set_options(timeout=15000)


def capture(p, name):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    if args.screens:
        args.screens.mkdir(parents=True, exist_ok=True)
        p.screenshot(path=args.screens / f'{args.engine}-{args.width}-{name}.png',
                     scale='css', animations='disabled')


def exercise(p):
    def btn(text):
        return p.get_by_role('button', name=re.compile(text)).first

    p.goto(origin)
    p.locator('[data-consent-action=decline]').first.tap()
    p.get_by_role('combobox', name='صعوبة اللعبة الجديدة').first.select_option('sandbox')
    expect(p.locator('#difficulty-summary').first).to_contain_text('110 مليار')
    btn('لعبة جديدة').tap()
    btn('تخطي الجولة').tap()
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).initial.macro.treasurySYP === 110e9')
    expect(p.locator('.map-prov-name')).to_have_count(14)
    capture(p, 'map')
    p.locator('[data-panel-btn=stats]').first.tap()
    expect(p.locator('span[title]').filter(has_text='الاحتياطي المتوقع')).to_contain_text('يرتفع')
    capture(p, 'reserves')
    btn('إغلاق اللوحة').tap()
    # Existing version 2.4 sandbox campaign with its original opening balance.
    p.evaluate("""() => {
      const c = JSON.parse(localStorage.president_campaign_v2);
      for (const g of [c.initial,c.game]) { g.macro.treasurySYP = 42e9; g.seed = 26; }
      localStorage.president_campaign_v2 = JSON.stringify(c);
    }""")
    p.goto(origin + '?play=1')
    p.locator('[data-panel-btn=tax]').first.tap()
    compare = p.locator('details.budget-options:visible')
    compare.locator('summary').tap()
    expect(compare).to_contain_text('23٪')
    expect(compare).to_contain_text('1.08')
    expect(compare.locator('article')).to_have_count(3)
    compare.locator('summary').evaluate("e => e.scrollIntoView({block:'center'})")
    capture(p, 'choices')
    btn('جرّب في المسوّدة · رسم الاتصالات').tap()
    rate = p.get_by_role('slider', name='رسم الاتصالات')
    expect(rate).to_have_value('23')
    corp = p.get_by_role('slider', name='ضريبة أرباح الشركات')
    corp.focus()
    p.keyboard.press('ArrowUp')
    expect(corp).to_have_value('23')
    btn('تراجع عن التعديل').tap()
    expect(rate).to_have_value('15')
    expect(corp).to_have_value('23')
    corp.focus()
    p.keyboard.press('ArrowDown')
    btn('إغلاق اللوحة').tap()
    p.locator('[data-flow-open=review]').first.tap()
    compare.locator('summary').tap()
    btn('جرّب في المسوّدة · ضريبة دخل').tap()
    expect(p.locator('.trial:visible')).to_contain_text('ضريبة دخل')
    btn('تراجع عن التعديل').tap()
    compare.locator('summary').tap()
    btn('جرّب في المسوّدة · رسم الاتصالات').tap()
    btn('احتفظ بالتعديل').tap()
    expect(p.locator('[data-flow-stage=review]')).to_contain_text('1.08B')
    btn('تأكيد وإنهاء').tap()
    btn('تخطي إلى الملخص المالي').tap()
    btn('متابعة المهام').tap()
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).decisions[0]?.treasurySYP === 1078626686')
    # The grain corridor is mandatory even in sandbox. Its USD charge must
    # appear once, in turn two, and must leave the opening SYP receipt intact.
    p.locator('[data-event-option-id=opt_absorb]').tap()
    btn('تنفيذ القرار').tap()
    btn('تأكيد واعتماد القرار').tap()
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).decisions.length === 2')
    p.reload()
    p.locator('[data-panel-btn=stats]').first.tap()
    p.get_by_role('tab', name='التحليل').tap()
    ledger = p.locator('.financial-history')
    ledger.locator('summary').first.tap()
    expect(ledger).to_contain_text('التحمل المالي الكامل')
    ledger.get_by_role('combobox', name='الدور').select_option(index=1)
    expect(ledger).to_contain_text('1,078,626,686')
    ledger.get_by_role('combobox', name='الحساب').select_option('treasurySYP')
    ledger.locator('.lines summary').tap()
    expect(ledger).to_contain_text('ضريبة الاتصالات')
    expect(ledger).not_to_contain_text('صافي الحركة')
    ledger.locator('summary').first.evaluate("e => e.scrollIntoView({block:'center'})")
    capture(p, 'ledger')
    with p.expect_download() as downloaded:
        btn('تصدير كل الحركات').tap()
    csv = downloaded.value.path().read_text(encoding='utf-8-sig')
    assert 'SYP' in csv and 'USD' in csv and 'ضريبة الاتصالات' in csv
    assert csv.count('opt_absorb') == 1
    assert p.evaluate('JSON.parse(localStorage.president_campaign_v2).decisions.length') == 2


with sync_playwright() as pw:
    executable = which('chromium') if args.engine == 'chromium' else None
    browser = getattr(pw, args.engine).launch(executable_path=executable)
    p = browser.new_page(viewport=dict(width=args.width, height=800), has_touch=True, accept_downloads=True,
                         locale='ar-SY', reduced_motion='reduce', service_workers='block')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(20000)
    p.route('**/*', lambda r: r.fulfill(body=payload, content_type='text/html; charset=utf-8')
            if r.request.url in [origin, origin + '?play=1'] else r.abort())
    try:
        exercise(p)
        assert not errors, errors
        print('PASS', args.engine, args.width, 'sandbox, old cash, comparison, undo, close, reload, ledger and CSV')
    except Exception:
        capture(p, 'failure')
        print(errors)
        raise
    finally:
        browser.close()
