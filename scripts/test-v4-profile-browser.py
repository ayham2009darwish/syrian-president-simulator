"""Verify reduced-motion map alignment, saved view, provincial dossiers and quote referrals."""
import argparse
from pathlib import Path
from shutil import which
from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--url', default='http://127.0.0.1:5173')
parser.add_argument('--html', type=Path)
parser.add_argument('--screens', type=Path)
parser.add_argument('--engine', choices=['chromium', 'webkit', 'firefox'], default='chromium')
args = parser.parse_args()
origin = 'https://offline.invalid' if args.html else args.url.rstrip('/')


# The original generic dimmer removed the centring transform under reduced motion.
# Compare the rendered badges to their anchors as well as to other visible items.
aligned = """(id) => {
  const box = e => e.getBoundingClientRect();
  const layer = document.querySelector('[aria-label="طبقات الخارطة"]');
  const legend = document.querySelector('[aria-label^="مفتاح طبقة"]');
  const label = document.querySelector('.map-prov-name.is-selected');
  const badges = [...document.querySelectorAll('.map-badge')];
  const overlaps = (a,b) => a.left < b.right - 1 && a.right > b.left + 1 &&
                            a.top < b.bottom - 1 && a.bottom > b.top + 1;
  if (!layer || !badges.length) return false;
  if (id && !badges.some(e => e.dataset.govId === id && e.classList.contains('is-selected'))) return false;
  if (!id && badges.length !== 14) return false;
  return badges.every((e, i) => {
    const b = box(e), anchor = box(e.parentElement);
    return Math.abs(b.x + b.width / 2 - anchor.x) < 1 &&
           Math.abs(b.y + b.height / 2 - anchor.y) < 1 &&
           b.top >= box(layer).bottom && b.left >= 0 && b.right <= innerWidth &&
           (!legend || !overlaps(b,box(legend))) && (!label || !overlaps(b,box(label))) &&
           badges.slice(i+1).every(other => !overlaps(b, box(other)));
  });
}"""


def capture(page, name):
    if args.screens:
        args.screens.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=args.screens / (args.engine + '-' + name + '.png'),
                        scale='css', animations='disabled')


def exercise(page):
    page.goto(origin + '/?play=1', timeout=60_000)
    paths = page.locator('path[data-gov-id]')
    expect(paths).to_have_count(14, timeout=30_000)
    page.evaluate('document.fonts.ready')
    layer = page.get_by_label('طبقات التنمية', exact=True)
    modal = page.get_by_role('dialog', name='طبقات التنمية الإقليمية')
    expect(page.locator('.map-prov-name')).to_have_count(14)
    layer.focus()
    page.keyboard.press('ArrowDown')
    expect(modal).to_be_visible()
    expect(modal.locator('[data-layer-id]')).to_have_count(18)
    expect(modal.locator('[data-layer-id="recovery"]')).to_be_focused()
    page.keyboard.press('ArrowLeft')
    expect(modal.locator('[data-layer-id="health"]')).to_be_focused()
    capture(page, 'layers')
    page.keyboard.press('Enter')
    expect(layer).to_be_focused()
    expect(layer).to_have_attribute('data-active-layer', 'health')
    layer.tap()
    expect(modal.locator('[data-layer-id="health"]')).to_be_focused()
    page.keyboard.press('End')
    page.keyboard.press('Escape')
    expect(layer).to_be_focused()
    expect(layer).to_have_attribute('data-active-layer', 'health')
    for w,h in [(320,640),(393,864),(412,915),(430,932),(852,393)]:
        page.set_viewport_size(dict(width=w, height=h))
        layer.tap()
        assert modal.evaluate("""d=>d.getBoundingClientRect().height <= innerHeight &&
          [...d.querySelectorAll('button')].every(b=>b.scrollWidth <= b.clientWidth+1)""")
        modal.locator('[data-layer-id="health"]').tap()
        page.wait_for_function(aligned)
        if w < h:
            assert page.evaluate("""() => {
              const labels = [...document.querySelectorAll('.map-prov-name')];
              const boxes = [...document.querySelectorAll('.map-prov-name,.map-badge')];
              return labels.length >= 8 && labels.every(e=>boxes.every(other=>{
                const a=e.getBoundingClientRect(), b=other.getBoundingClientRect();
                return e===other || a.top >= b.bottom-1 || a.bottom <= b.top+1 ||
                       a.left >= b.right-1 || a.right <= b.left+1;
              }));
            }"""), (w, h)
    page.set_viewport_size(dict(width=393, height=864))
    page.wait_for_function(aligned)
    capture(page, 'map')
    paths.first.focus()
    page.keyboard.press('ArrowDown')
    target = paths.nth(1)
    expect(target).to_be_focused()
    selected = target.get_attribute('data-gov-id')
    page.keyboard.press('Enter')
    chooser = page.get_by_label('اختيار المحافظة', exact=True)
    expect(chooser).to_have_value(selected)
    page.keyboard.press('Escape')
    expect(chooser).to_have_count(0)
    page.reload(timeout=60_000)
    expect(layer).to_have_attribute('data-active-layer', 'health', timeout=30_000)
    expect(target).to_have_attribute('aria-pressed', 'true')
    expect(chooser).to_have_count(0)
    page.locator(f'.map-badge[data-gov-id="{selected}"]').tap()
    expect(chooser).to_have_value(selected)
    dossier = page.locator('details.profile')
    summary = dossier.locator('summary')
    chooser.select_option('aleppo')
    expect(summary).to_contain_text('حلب')
    capture(page, 'collapsed')
    provinces = chooser.locator('option').evaluate_all("els=>els.map(e=>[e.value,e.textContent.trim()])")
    assert len(provinces) == 14
    for width, height in [(393, 864), (320, 640), (864, 393), (800, 360), (1366, 768)]:
        page.set_viewport_size(dict(width=width, height=height))
        expect(summary).to_be_visible()
        if not dossier.evaluate('e=>e.open'):
            summary.tap()
        for code, name in provinces:
            chooser.select_option(code)
            expect(summary).to_contain_text(name)
            assert dossier.locator('[aria-label="أولويات الخدمات"] p').count() <= 2
            try:
                page.wait_for_function(aligned, arg=code, timeout=4000)
            except Exception:
                capture(page, f'{width}-{code}-failure')
                print(f'Badge alignment failed for {code} at {width}×{height}')
                raise
        chooser.select_option('aleppo')
        for label in ['الخدمات', 'الاقتصاد', 'الإدارة', 'المشاريع']:
            button = dossier.get_by_role('button', name=label, exact=True)
            button.tap()
            expect(button).to_have_attribute('aria-pressed', 'true')
            assert dossier.evaluate("""e=>[...e.querySelectorAll('summary,section,p,button,.row,dt,dd')]
                .every(item=>item.scrollWidth <= item.clientWidth + 1)"""), (width, label)
            if args.screens and (label == 'المشاريع' or width == 393):
                summary.evaluate('e=>e.scrollIntoView({block:"start"})')
                capture(page, str(width) + '-' + label)
    chooser.select_option('idlib')
    dossier.get_by_label('منشأة جديدة في المحافظة').select_option('water')
    dossier.get_by_role('button', name='معاينة العقد').tap()
    expect(page.get_by_role('combobox', name='نوع المشروع', exact=True)).to_have_value('water')
    expect(page.get_by_role('combobox', name='المحافظة', exact=True)).to_have_value('idlib')
    expect(page.get_by_role('combobox', name='الجهة المنفذة', exact=True)).to_have_value('local')
    assert not page.evaluate('JSON.parse(localStorage.president_campaign_v2).draft.construction')


with sync_playwright() as pw:
    executable = which('chromium') if args.engine == 'chromium' else None
    browser = getattr(pw, args.engine).launch(executable_path=executable)
    p = browser.new_page(viewport=dict(width=393, height=864), has_touch=True,
                         locale='ar-SY', reduced_motion='reduce', service_workers='block')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    if args.html:
        payload = args.html.read_bytes()
        p.route('**/*', lambda route: route.fulfill(body=payload, content_type='text/html; charset=utf-8')
                if route.request.url == origin + '/?play=1' else route.abort())
    else:
        p.route('**/*', lambda route: route.continue_()
                if route.request.url.startswith(origin + '/') else route.abort())
    exercise(p)
    assert not errors, errors
    print(args.engine, '14 governorates × 5 viewports, keyboard, reduced motion, reload and referral passed.')
    browser.close()
