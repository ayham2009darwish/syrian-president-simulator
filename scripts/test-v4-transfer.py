"""Verify export from a prior offline game and import in a separate clean browser context."""
import argparse
import json
from pathlib import Path
import re
from shutil import which
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--previous', type=Path, required=True)
parser.add_argument('--html', type=Path, required=True)
args = parser.parse_args()
expect.set_options(timeout=30000)
errors = []


def isolated(b, path):
    page = b.new_page(viewport=dict(width=393, height=800), has_touch=True, accept_downloads=True,
                      locale='ar-SY', reduced_motion='reduce', service_workers='block')
    page.set_default_timeout(40000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    origin = 'https://offline.invalid/'
    page.route('**/*', lambda r: r.fulfill(body=path.read_bytes(), content_type='text/html; charset=utf-8')
               if r.request.url == origin else r.abort())
    page.goto(origin)
    page.locator('[data-consent-action=decline]').first.tap()
    return page


def tap(page, label):
    page.get_by_role('button', name=re.compile(label)).first.tap()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    old = isolated(browser, args.previous)
    old.get_by_role('combobox', name='صعوبة اللعبة الجديدة').first.select_option('sandbox')
    tap(old, 'لعبة جديدة')
    tap(old, 'تخطي الجولة')
    old.locator('[data-flow-open=review]').first.tap()
    tap(old, 'تأكيد وإنهاء')
    tap(old, 'تخطي إلى الملخص المالي')
    tap(old, 'متابعة المهام')
    old.locator('[data-event-option-id=opt_absorb]').tap()
    tap(old, 'تنفيذ القرار')
    tap(old, 'تأكيد واعتماد القرار')
    tap(old, 'الإعدادات والقائمة')
    tap(old, 'الحفظ والإعادة')
    with old.expect_download() as download:
        tap(old, '^تصدير$')
    raw = download.value.path().read_bytes()
    source = json.loads(raw)
    assert source['initial']['macro']['treasurySYP'] == 42e9
    assert len(source['decisions']) == 2 and source['game']['turnNumber'] == 2
    old.context.close()

    fresh = isolated(browser, args.html)
    tap(fresh, 'الحفظ والإعادة')
    fresh.on('dialog', lambda d: d.accept() if d.type == 'confirm' else d.dismiss())
    with fresh.expect_file_chooser() as picker:
        tap(fresh, 'استيراد ملف')
    picker.value.set_files({'name':'test.json', 'mimeType':'application/json', 'buffer':raw})
    fresh.wait_for_function('JSON.parse(localStorage.president_campaign_v2).decisions.length === 2')
    restored = fresh.evaluate('JSON.parse(localStorage.president_campaign_v2)')
    assert restored['decisions'] == source['decisions']
    for key in ['initial', 'game']:
        for field in ['turnNumber', 'seed', 'difficulty', 'macro', 'transactions', 'statistics']:
            assert restored[key].get(field) == source[key].get(field), (key, field)
    fresh.locator('[data-panel-btn=stats]').first.tap()
    fresh.get_by_role('tab', name='التحليل').tap()
    history = fresh.locator('.financial-history')
    history.locator('summary').first.tap()
    expect(history).to_contain_text('التحمل المالي الكامل')
    assert not errors, errors
    print('PASS | separate contexts, actual previous sandbox JSON export, new game import, both actions, '
          'opening and current balances, ledger rows, statistics and financial replay')
    browser.close()
