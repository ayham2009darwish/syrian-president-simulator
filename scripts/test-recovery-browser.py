"""Run against the production preview at 127.0.0.1:4181 with Python Playwright and Chromium."""
from playwright.sync_api import sync_playwright
from shutil import which
from sys import argv

BASE = 'http://127.0.0.1:4181/'
MAIN = 'president_campaign_v2'
SIDE = 'extras-dossier-v1'
errors = []


def isolated(browser, width=1366):
    context = browser.new_context(viewport={'width': width, 'height': 850}, reduced_motion='reduce')
    context.set_default_timeout(10000)
    context.add_init_script("localStorage.setItem('president_analytics_consent_v1', 'denied')")
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    return context


def visit(context, path='', seed=None):
    p = context.new_page()
    p.on('pageerror', lambda error: errors.append(str(error)))
    if seed:
        p.add_init_script(f'Math.random = () => {seed}/2147483648')
    p.goto(BASE + path)
    return p


def read(p, key=MAIN):
    return p.evaluate('k => JSON.parse(localStorage.getItem(k))', key)


def button(p, label):
    return p.get_by_role('button', name=label).first


def fill(p):
    p.evaluate("""() => {
      const used = Object.keys(localStorage).reduce((n,k) => n + k.length + localStorage[k].length, 0);
      localStorage.setItem('padding', 'x'.repeat(5242880 - used - 'padding'.length));
      try { localStorage.setItem('overflow','1'); } catch (e) { if (e.name === 'QuotaExceededError') return; }
      throw Error('Could not simulate full storage');
    }""")


def offline_and_title(browser):
    for width in [390, 1366]:
        ctx = isolated(browser, width)
        p = visit(ctx)
        button(p, 'الحفظ والإعادة').click()
        button(p, 'استيراد ملف').wait_for()
        assert p.locator('#campaign-name').count() == 0
        assert button(p, 'تفعيل المسار المغلق').count() == 0
        p.keyboard.press('Escape')
        if width == 1366:
            p.wait_for_function('!!navigator.serviceWorker.controller')
            caches = p.evaluate('caches.keys()')
            assert caches
            before = read(p)
            ctx.set_offline(True)
            button(p, 'تحديث اللعبة').click()
            p.get_by_text('تحقّق من اتصال الإنترنت', exact=False).wait_for()
            assert p.evaluate('caches.keys()') == caches
            assert p.url == BASE
            assert read(p) == before
            p.goto(BASE + 'extras/index.html')
            p.locator('main').wait_for()
            p.goto(BASE)
            button(p, 'تحديث اللعبة').wait_for()
        ctx.close()
    print('Title controls and offline relaunch verified')


def ironman(browser):
    ctx = isolated(browser)
    a = visit(ctx, '?play=1')
    a.wait_for_function("!!localStorage.president_campaign_v2")
    b = visit(ctx, '?play=1')
    for p in (a, b):
        p.locator('[data-tour=settings-gear]').first.click()
        button(p, 'الحفظ والإعادة').click()
        p.locator('#campaign-name').wait_for()
    a.on('dialog', lambda d: d.accept())
    button(a, 'تفعيل المسار المغلق').click()
    a.wait_for_function("JSON.parse(localStorage.president_campaign_v2).ironman")
    button(b, 'إعادة تحميل آخر حفظ').wait_for()
    assert b.locator('#campaign-name').is_disabled()
    a.keyboard.press('Escape')
    a.keyboard.press('Escape')
    fill(a)
    a.locator('[data-tour=end-turn]').first.click()
    button(a, 'تأكيد وإنهاء الدور').click()
    button(a, 'فتح الأرشيف').click()
    button(a, 'إعادة محاولة الحفظ').wait_for()
    assert button(a, 'تصدير').is_disabled()
    assert read(a)['ironman'] and not read(a)['decisions']
    assert a.evaluate("JSON.parse(JSON.parse(sessionStorage.president_campaign_v2_pending).raw).game.turnNumber") == 2
    a.reload()
    button(a, 'فتح الأرشيف').click()
    button(a, 'إعادة محاولة الحفظ').wait_for()
    a.evaluate("localStorage.removeItem('padding')")
    button(a, 'إعادة محاولة الحفظ').click()
    a.wait_for_function("JSON.parse(localStorage.president_campaign_v2).game.turnNumber === 2")
    assert read(b)['ironman'] and len(read(b)['decisions']) == 1
    assert a.evaluate("sessionStorage.getItem('president_campaign_v2_pending')") is None
    ctx.close()
    print('Stale-tab conflict, Ironman quota recovery and retry verified')


def migration(browser, version):
    ctx = isolated(browser)
    p = visit(ctx, '?play=1')
    p.wait_for_function("!!localStorage.president_campaign_v2")
    p.locator('[data-tour=end-turn]').first.click()
    button(p, 'تأكيد وإنهاء الدور').click()
    p.wait_for_function("JSON.parse(localStorage.president_campaign_v2).game.turnNumber === 2")
    old = p.evaluate('''version => {
      const current = JSON.parse(localStorage.president_campaign_v2);
      current.engineVersion = version;
      if (version === '2.0') current.game.scoreHistory.version = 2;
      current.name = 'اختبار الترقية';
      localStorage.president_campaign_v2 = JSON.stringify(current);
      return localStorage.president_campaign_v2;
    }''', version)
    p.reload()
    p.wait_for_function("JSON.parse(localStorage.president_campaign_v2).engineVersion === '2.4'")
    migrated = read(p)
    assert migrated['name'] == 'اختبار الترقية'
    assert migrated['initial']['turnNumber'] == 2
    assert migrated['decisions'] == []
    keys = p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('president_campaign_v2_recovery_'))")
    assert len(keys) == 1
    assert p.evaluate("k => localStorage[k]", keys[0]) == old
    p.reload()
    p.locator('[data-tour=settings-gear]').first.wait_for()
    assert read(p) == migrated
    ctx.close()
    print(version, 'Previous-rule upgrade and byte-identical recovery copy verified')


def dossier_input(browser):
    ctx = isolated(browser)
    p = visit(ctx, 'extras/dossier/', 1)
    p.get_by_text('ابدأ الولاية', exact=True).click()
    p.locator('[data-side=left]').wait_for()
    before = read(p, SIDE)
    button(p, 'كيف تلعب').click()
    p.locator('dialog[open]').wait_for()
    for _ in range(5):
        p.keyboard.press('Tab')
        assert p.evaluate("!!document.activeElement.closest('dialog')")
    p.keyboard.press('Escape')
    assert read(p, SIDE) == before
    assert p.evaluate("document.activeElement.getAttribute('aria-label')") == 'كيف تلعب'
    p.locator('[data-side=left]').hover()
    for _ in range(7):
        p.keyboard.down('ArrowRight')
    p.keyboard.up('ArrowRight')
    assert read(p, SIDE) == before
    assert p.locator('.is-active[data-side=right]').count() == 1
    for _ in range(7):
        p.keyboard.down('Enter')
    p.keyboard.up('Enter')
    p.wait_for_function("JSON.parse(localStorage['extras-dossier-v1']).filesResolved === 1")
    assert read(p, SIDE)['lastOutcome']['side'] == 'right'
    ctx.close()
    print('Help, keyboard repeat and mixed pointer/keyboard input verified')


def dossier_records(browser):
    ctx = isolated(browser)
    a = visit(ctx, 'extras/dossier/', 9075)
    b = visit(ctx, 'extras/dossier/', 127)
    for p, moves in [(a, 'llrlrrlllrrrlrrrrlrrlllrllrlrlrllllrrllrrllrllrlllllrrlllllrlllrllrrllrllrlrrlrl'),
                     (b, 'rllllllll')]:
        p.get_by_text('ابدأ الولاية', exact=True).click()
        p.locator('[data-side=left]').wait_for()
        for i, move in enumerate(moves):
            final = i == len(moves) - 1
            if final and p == a:
                p.reload()
                p.get_by_text('متابعة', exact=True).click()
                before = read(p, SIDE)
                fill(p)
            side = 'left' if move == 'l' else 'right'
            p.locator(f'[data-side={side}]').evaluate('el => el.click()')
            if not final:
                p.wait_for_function("i => JSON.parse(localStorage['extras-dossier-v1']).filesResolved === i", arg=i + 1)
            elif p == a:
                button(p, 'إعادة المحاولة').wait_for()
                assert read(p, SIDE) == before
                assert not read(p, 'records-dossier-runs-v1')
                assert read(p, 'records-dossier-counters-v1')['turns'] == 39
                p.evaluate("localStorage.removeItem('padding')")
                button(p, 'إعادة المحاولة').click()
        p.locator('main svg[role=img] polyline').first.wait_for()
        samples = p.locator('main svg[role=img] polyline').evaluate_all("list => list.map(el => el.points.length)")
        assert samples == [41 if p == a else 6] * 4, samples
        assert read(p, SIDE) is None
    assert sorted(run['score'] for run in read(b, 'records-dossier-runs-v1')) == [100, 1853]
    assert read(b, 'records-dossier-counters-v1')['turns'] == 44
    assert len(read(b, 'records-dossier-achievements-v1')) == 12
    ctx.close()
    print('Dossier victory and collapse charts, quota retry and second tab verified')


def crisis_drag(browser):
    """Use --dev with the development server. Crisis is unreleased in production."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 640}, has_touch=True, reduced_motion='reduce')
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    p = visit(ctx, 'extras/crisis/index.html')
    p.locator('main h1').wait_for()
    uid = p.evaluate("""async () => {
      const engine = await import('/src/extras/crisis/engine/index.ts');
      for (let seed = 1; seed <= 100; ++seed) {
        let run = engine.createRun('rescue', seed, { tutorial: true });
        run = engine.enterNode(run, run.map.rows[0][0].id);
        for (const action of [{type:'chooseSupply',index:0}, {type:'endRound'}, {type:'chooseSupply',index:0}]) {
          run = engine.applyRunBattleAction(run, action).run;
        }
        const committee = run.battle.hand.find(c => c.defId === 'committee');
        if (!committee || !engine.getLegalActions(run.battle).some(a => a.handUid === committee.uid)) continue;
        localStorage.setItem(engine.CRISIS_RUN_STORAGE_KEY, JSON.stringify(run));
        localStorage.setItem(engine.CRISIS_META_STORAGE_KEY, JSON.stringify({ tutorialSeen: true }));
        return committee.uid;
      }
      throw new Error('No fixture with a playable committee');
    }""")
    p.reload()
    button(p, 'تابع الجولة').click()
    key = 'extras-crisis-v1'
    before = read(p, key)
    assert before['battle']['round'] == 2
    card = p.locator(f'[data-hand-uid="{uid}"]')
    slot = p.locator('[data-slot-zone="player"][data-lane="0"]')
    card.scroll_into_view_if_needed()

    def center(item):
        box = item.bounding_box()
        return dict(x=box['x'] + box['width'] / 2, y=box['y'] + box['height'] / 2)

    client = ctx.new_cdp_session(p)
    for end in ['touchCancel', 'touchEnd']:
        start, target = center(card), center(slot)
        client.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[start]))
        client.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=[target]))
        p.locator('.crisis-drag-ghost').wait_for()
        client.send('Input.dispatchTouchEvent', dict(type=end, touchPoints=[]))
        p.locator('.crisis-drag-ghost').wait_for(state='detached')
        if end == 'touchCancel':
            assert read(p, key) == before
            assert card.get_attribute('aria-pressed') == 'false'
        else:
            assert read(p, key)['battle']['budget'] == before['battle']['budget'] - 1
            assert read(p, key)['battle']['playerLine'][0]['sourceCard']['uid'] == uid
    ctx.close()
    print('Cancelled drag preserved hand, budget and board, valid drop deployed the card')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        tests = [crisis_drag] if "--dev" in argv else [offline_and_title, ironman, lambda b: migration(b, "2.0"), lambda b: migration(b, "2.1"), lambda b: migration(b, "2.2"), lambda b: migration(b, "2.3"), dossier_input, dossier_records]
        for test in tests:
            test(browser)
        browser.close()
        assert not errors, errors
