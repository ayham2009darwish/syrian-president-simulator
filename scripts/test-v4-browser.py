"""Exercise the advisory council, fiscal choices and the two-turn emergency offline."""
import argparse
from pathlib import Path
import re
from shutil import which
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html', type=Path, required=True)
parser.add_argument('--screens', type=Path)
parser.add_argument('--width', type=int, default=393)
args = parser.parse_args()
payload = args.html.read_bytes()
url = 'https://offline.invalid/?play=1'


def press(scope, label):
    scope.get_by_role('button', name=re.compile(label)).first.tap()


def summary(scope, label):
    scope.locator('summary').filter(has_text=label).first.tap()


def capture(page, title):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    if args.screens:
        args.screens.mkdir(parents=True, exist_ok=True)
        page.evaluate('document.fonts.ready')
        page.screenshot(path=args.screens / (title + '.png'), scale='css', animations='disabled')


def exercise(p):
    p.goto(url)
    p.wait_for_function('!!localStorage.president_campaign_v2')
    review = p.locator('[data-flow-stage=review]')
    seal = p.locator('[data-flow-open=review]').first
    seal.tap()
    breakdown = p.locator('.treasury-breakdown:visible')
    totals = breakdown.locator('summary .totals bdi')
    expect(review).to_contain_text('تستمر الجباية')
    expect(totals).to_have_count(3)
    initial = totals.all_text_contents()
    revenue, expenses, change = map(float, initial)
    assert abs(revenue - expenses - change) <= .011, initial
    assert breakdown.evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    summary(review, 'حساب الخزينة')
    expect(review).to_contain_text('صافي التشغيل قبل الفائدة')
    expect(breakdown).to_contain_text('أكبر مصادر الإيرادات')
    expect(breakdown).to_contain_text('تشغيل الوزارات')
    capture(p, 'bill')
    summary(review, 'مقارنة مسودتين')
    press(review, 'تثبيت المسودة')
    press(review, '^عودة')
    p.locator('[data-panel-btn=tax]').first.tap()
    expect(totals).to_have_text(initial)
    assert breakdown.evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    summary(p, 'الضرائب الإضافية')
    summary(p, 'جرّب توزيعاً ضريبياً')
    press(p, 'جرّب في المسودة')
    expect(p.get_by_role('slider', name='دخل الأفراد')).to_have_value('4')
    expect(totals.first).not_to_have_text(initial[0])
    expect(totals.nth(1)).to_have_text(initial[1])
    press(p, 'استعادة النسب السابقة')
    expect(totals).to_have_text(initial)
    expect(p.get_by_role('slider', name='دخل الأفراد')).to_have_value('0')
    p.get_by_role('button', name='جرّب في المسودة').last.tap()
    expect(p.get_by_role('slider', name='دخل الأفراد')).to_have_value('6')
    capture(p, 'taxes')
    press(p, 'إغلاق اللوحة')
    seal.tap()
    expect(review).to_contain_text('أبرز الفروق المالية')
    press(review, 'استعادة المثبّتة')
    expect(review).to_contain_text('لا فرق في بنود')
    press(review, 'إلغاء التثبيت')
    press(review, '^عودة')
    p.locator('[data-panel-btn=decrees]').first.tap()
    summary(p, 'مجلس المستشارين')
    summary(p, 'تشكيل المجلس')
    press(p, 'تعيين سلمى')
    p.get_by_label('ملف المرشّح').select_option('health')
    p.get_by_role('combobox', name='المقعد').select_option('first')
    press(p, 'تعيين هند')
    summary(p, 'تشكيل المجلس')
    p.get_by_label('موضوع الاستشارة').select_option('health')
    p.get_by_label('رأي ثانٍ').select_option('education')
    council = p.locator('details.council')
    expect(council).to_contain_text('يتنافس المقترحان')
    expect(council.locator('article')).to_have_count(2)
    press(council, 'ذكّرني الدور المقبل')
    capture(p, 'council')
    press(council, 'معاينة العقد')
    expect(p.get_by_label('نوع المشروع')).to_have_value('hospital')
    p.wait_for_function("JSON.parse(localStorage.president_campaign_v2).council?.reminder?.due === 2")
    saved = p.evaluate('JSON.parse(localStorage.president_campaign_v2)')
    assert saved['council']['first'] == 'health'
    assert not saved['draft'].get('construction') and not saved['decisions']
    capture(p, 'quote')
    press(p, 'إغلاق اللوحة')
    p.locator('[data-panel-btn=decrees]').first.tap()
    sweep = p.locator('[data-decree-id=SMUGGLING_BORDER_SWEEP]')
    press(sweep, 'أضف إلى الحصيلة')
    toggle = p.get_by_role('checkbox', name='تكرار حملة')
    expect(toggle).not_to_be_checked()
    toggle.check()
    expect(p.locator('#sweep-duration')).to_contain_text('12')
    toggle.uncheck()
    press(p, 'إغلاق اللوحة')
    # Narrowly seed a clean opening with no spendable PC to force mediation.
    p.evaluate("""() => {
        const c = JSON.parse(localStorage.president_campaign_v2);
        for (const s of [c.initial,c.game]) {
          s.turnNumber=6; s.calendarYear=2029; s.season='H2_WINTER'; s.macro.politicalCapital=0;
        }
        c.draft.activePoliticalActions=[];
        delete c.council.reminder;
        localStorage.president_campaign_v2 = JSON.stringify(c);
    }""")
    p.reload()
    seal.tap()
    expect(review).to_contain_text('الموارد غير كافية')
    expect(review).to_contain_text('12 نقطة')
    expect(review).to_contain_text('رأي المجلس في المسودة')
    capture(p, 'notice')
    for choice, number in [('opt_civil_mediation', 7), ('opt_lajat_hearings', 8)]:
        if number == 8:
            seal.tap()
        press(p, 'تأكيد وإنهاء')
        press(p, 'تخطي إلى الملخص المالي')
        press(p, 'متابعة المهام')
        option = p.locator('[data-event-option-id=' + choice + ']')
        expect(option).to_be_visible()
        p.reload()
        expect(option).to_be_visible()
        option.tap()
        capture(p, 'turn-' + str(number))
        press(p, 'تنفيذ القرار')
        press(p, 'تأكيد واعتماد القرار')
        expect(seal).to_be_enabled()
    p.wait_for_function("JSON.parse(localStorage.president_campaign_v2).game.flags.event_resolved_event_lajat_review===1")
    assert p.evaluate("JSON.parse(localStorage.president_campaign_v2).game.turnNumber") == 8


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    context = browser.new_context(**dict(pw.devices['Pixel 5'], viewport={'width':args.width,'height':760}),
                                  reduced_motion='reduce', locale='ar-SY', service_workers='block')
    context.route('**/*', lambda r: r.fulfill(body=payload, content_type='text/html; charset=utf-8')
                  if r.request.url == url else r.abort())
    context.set_offline(True)
    page = context.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    try:
        exercise(page)
        assert not errors, errors
        print('PASS', args.width, 'offline: receipt, pin, compare, undo, council, quote, sweep, warning, T7-8 & reload')
    except Exception:
        print(errors)
        capture(page, 'failure')
        raise
    finally:
        browser.close()
