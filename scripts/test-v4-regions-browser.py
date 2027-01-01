"""Offline phone flow for the compact reports, regional portfolio and independent cancellation."""
from pathlib import Path
import argparse
from shutil import which
import re
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html', type=Path, required=True)
parser.add_argument('--width', type=int, default=393)
parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
parser.add_argument('--screens', type=Path)
args = parser.parse_args()
url = 'https://offline.invalid/?play=1'


def press(scope, name):
    scope.get_by_role('button', name=re.compile(name)).first.tap()


def capture(p, name):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), name
    if args.screens:
        args.screens.mkdir(parents=True, exist_ok=True)
        p.screenshot(path=args.screens / (name + '.png'), scale='css', animations='disabled')


def exercise(p):
    p.goto(url)
    p.wait_for_function('!!localStorage.president_campaign_v2')
    p.evaluate('document.fonts.ready')
    p.locator('[data-panel-btn=stats]').first.tap()
    brief = p.locator('section.brief')
    expect(brief.locator('article')).to_have_count(8)
    press(brief, 'الصحة والغذاء')
    press(brief, 'تثبيت في الأعلى')
    expect(brief.locator('article').first).to_contain_text('الصحة والغذاء')
    capture(p, 'sectors')
    press(p, 'كل المؤشرات')
    expect(p.locator('.oc-kpi-grid')).to_be_visible()
    press(p, 'موجز القطاعات')
    press(brief, 'الصحة والغذاء')
    press(brief, 'جولات رقابة الأغذية')
    food = p.locator('details.food-safety')
    expect(food).to_be_visible()
    expect(food).to_have_attribute('open', '')
    food.get_by_label('المحافظة المستهدفة').select_option('aleppo')
    food.get_by_label('نوع المنشأة').select_option('factory')
    press(food, 'إضافة جولة إلى المسودة')
    capture(p, 'food')
    press(p, 'إغلاق اللوحة')
    p.locator('.map-badge[data-gov-id="aleppo"]').tap()
    chooser = p.get_by_label('اختيار المحافظة', exact=True)
    for province in ['aleppo', 'idlib', 'homs']:
        chooser.select_option(province)
        for label in ['تطوير شبكة الكهرباء المحلية', 'أولوية إزالة الألغام']:
            press(p.locator('.act').filter(has_text=label), 'تفعيل')
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).draft.additionalPowerGovIds?.length === 2')
    p.reload()
    p.locator('[data-panel-btn=tax]').first.tap()
    p.get_by_text('التنمية', exact=True).first.tap()
    portfolio = p.locator('details.portfolio')
    portfolio.locator('summary').tap()
    expect(portfolio.locator('article')).to_have_count(6)
    capture(p, 'portfolio')
    press(p, 'إغلاق اللوحة')
    p.locator('[data-flow-open=review]').first.tap()
    review = p.locator('[data-flow-stage=review]')
    expect(review.locator('.group-fold[aria-expanded=false]')).to_have_count(2)
    capture(p, 'review')
    press(review, 'الخريطة')
    press(review, 'إلغاء.*إدلب.*تطوير شبكة')
    expect(review).to_contain_text('إدلب · أولوية')
    expect(review).to_contain_text('حلب · تطوير')
    capture(p, 'removed')
    press(review, 'تأكيد وإنهاء')
    p.locator('[data-flow-stage=results]').wait_for()
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).game.turnNumber===2')
    game = p.evaluate('JSON.parse(localStorage.president_campaign_v2)')
    charges = game['game']['transactions']
    for category, expected in [('power', 4), ('clearance', 6), ('inspection', 1)]:
        assert sum(t['category'] == category for t in charges) == expected, charges
    assert {t['relatedDecisionId'] for t in charges if t['category'] == 'power'} == {'aleppo', 'homs'}
    assert not any(game['draft'].get(k) for k in ('powerBoostGovId','deminingPriorityId',
        'additionalPowerGovIds','additionalDeminingGovIds','foodInspection'))
    p.reload()
    p.wait_for_function('JSON.parse(localStorage.president_campaign_v2).game.turnNumber===2')



def verify_factory(p):
    # A separate, seeded opening with a completed factory exercises operating details.
    p.evaluate("""() => {
        const c = JSON.parse(localStorage.president_campaign_v2);
        const s = c.initial;
        Object.assign(s, {turnNumber:5, calendarYear:2029, activeEvents:[], industry: {
          jobs:0, inventory:{cement:2}, importedUSD:0, upkeepUSD:0, soldUSD:0, outputUSD:0,
          constructionIndex:1, assets:[{id:'plant-0', province:'aleppo', sector:'cement',
          builder:'local', start:1, duration:2, progress:2, delays:0, priceUSD:50000000,
          condition:1, output:0, employed:0, profitUSD:0}]}});
        c.game=s;
        c.decisions=[];
        localStorage.president_campaign_v2=JSON.stringify(c);
    }""")
    p.reload()
    p.locator('[data-panel-btn=tax]').first.tap()
    p.get_by_role('tab', name='التنمية').tap()
    press(p, '^التشغيل')
    inventory = p.locator('summary').filter(has_text='المخزون بالدفعات')
    inventory.tap()
    cement = p.locator('details.movement').filter(has_text='إسمنت')
    cement.locator('summary').tap()
    expect(cement).to_contain_text('استهلاك')
    expect(cement).to_contain_text('مبيع')
    expect(cement).to_contain_text('فاقد')
    expect(p.locator('.development')).to_contain_text('أكبر قيد على الإنتاج')
    cement.scroll_into_view_if_needed()
    capture(p, 'factory')

with sync_playwright() as pw:
    executable = which('chromium') if args.engine == 'chromium' else None
    browser = getattr(pw, args.engine).launch(executable_path=executable)
    context = browser.new_context(viewport={'width':args.width,'height':844}, has_touch=True,
                                  is_mobile=True, reduced_motion='reduce', locale='ar-SY', service_workers='block')
    payload = args.html.read_bytes()
    context.route('**/*', lambda r: r.fulfill(body=payload, content_type='text/html; charset=utf-8')
                  if r.request.url == url else r.abort())
    # WebKit blocks the intercepted document itself in offline mode. The route above
    # supplies only the test HTML and aborts every other request in both engines.
    if args.engine == 'chromium':
        context.set_offline(True)
    p = context.new_page()
    p.set_default_timeout(16000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    try:
        exercise(p)
        verify_factory(p)
        assert not errors, errors
        print('PASS', args.engine, args.width, 'offline: sectors, pin, inspection, six orders, reload, removal, charges, commit, seeded factory')
    except Exception:
        print(errors)
        capture(p, 'failure')
        raise
    finally:
        browser.close()
