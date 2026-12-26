<script lang="ts">
  import { gameStore } from '../stores/game-store';
  import { projectionInput, projectInBatches, SCENARIO_COUNT, YEARS, type Projection } from '../engine/century-projection';
  import GroupDivider from './kit/GroupDivider.svelte';

  const input = $derived(projectionInput($gameStore));
  let report = $state.raw<Projection | null>(null);
  let example = $state(1);
  let offset = $state(YEARS);
  const selected = $derived(report?.examples[example]);
  const year = $derived(selected?.years[offset]);
  const names = ['دخل منخفض · المئين ١٠', 'الدخل الوسيط · المئين ٥٠', 'دخل مرتفع · المئين ٩٠'];
  const billions = (x: number) => (x / 1e9).toFixed(1);
  const millions = (x: number) => (x / 1e6).toFixed(2);
  const rounded = (x: number) => Math.round(x).toLocaleString('en-US');
  const projects = $derived(input.regions.filter(r => r.project).length);

  $effect(() => {
    const snapshot = input;
    report = null;
    let active = true;
    let worker: Worker | undefined;
    let cancelBatch: (() => void) | undefined;
    function publish(result: Projection) {
      worker?.terminate();
      if (active) report = result;
    }
    function fallback() {
      worker?.terminate();
      if (active && !cancelBatch) cancelBatch = projectInBatches(snapshot, publish);
    }
    try {
      worker = new Worker(new URL('../engine/century.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Projection>) => publish(data);
      worker.onerror = fallback;
      worker.onmessageerror = fallback;
      worker.postMessage(snapshot);
    } catch {
      fallback();
    }
    return () => {
      active = false;
      worker?.terminate();
      cancelBatch?.();
    };
  });
</script>

<section class="space-y-3 text-start text-sm leading-7">
  <GroupDivider label="ثمانون عاماً بعد انتقال السلطة" />
  <p class="text-[var(--c-text-2)]">
    محاكاة خيالية لمستقبل سوريا. تتغيّر التجارة والإصلاحات والمخاطر المناخية بين المسارات.
    النسب تكرارات داخل اللعبة وليست تنبؤات فعلية.
  </p>
  {#if report && selected && year}
    <div class="border-s-2 border-[var(--c-accent)] bg-[var(--c-panel)] p-3" role="status">
      <h3 class="font-bold text-[var(--c-accent)]">
        النتيجة الأكثر تكراراً · {report.ranking[0].outcome}
      </h3>
      {#each report.ranking as result}
        <div class="flex flex-wrap justify-between gap-x-3">
          <span>{result.outcome}</span>
          <bdi dir="ltr" class="num">{result.count} / {SCENARIO_COUNT}</bdi>
        </div>
      {/each}
    </div>

    <p>
      في نهاية العهد بلغت التغذية الكهربائية <bdi>{(24 * input.power).toFixed(1)}</bdi> ساعة يومياً،
      وهي تؤثّر في حصة الصناعة من الناتج. أُنجز <bdi>{projects}</bdi> من أصل <bdi>{input.regions.length}</bdi> مشروعاً،
      فتتحسّن قدرة المحافظات المستفيدة على إصلاح مرافقها. يبدأ سداد الديون من رصيد
      <bdi>{billions(input.initial.debtUSD)}</bdi> مليار دولار يشمل رصيد النفط المعترف به.
    </p>
    <label class="block">
      قارن ثلاثة مسارات حسب نصيب الفرد من الناتج في نهاية القرن
      <select class="mt-1 block min-h-11 w-full border border-[var(--c-line-strong)] bg-[var(--c-panel)] px-2"
        bind:value={example}>
        {#each names as label, i}
          <option value={i}>{label}</option>
        {/each}
      </select>
    </label>
    <p class="font-bold">خاتمة المسار · {selected.outcome}</p>
    <table class="w-full text-center text-xs leading-6">
      <caption class="pb-1 text-start text-[var(--c-text-2)]">الناتج والصناعة بمليارات الدولارات الثابتة، والسكان بالملايين</caption>
      <thead><tr>
        <th>السنة</th><th>الناتج</th><th>الصناعة</th><th>السكان</th><th>المعيشة<br/>من ١٠٠</th>
      </tr></thead>
      <tbody>
        {#each selected.years.filter((_, i) => i % 20 === 0) as point}
          <tr class="num border-t border-[var(--c-line)]">
            <th>{point.year}</th>
            <td>{billions(point.gdpUSD)}</td>
            <td>{billions(point.industryUSD)}</td>
            <td>{millions(point.population)}</td>
            <td>{rounded(point.living)}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <details class="border border-[var(--c-line)] p-3">
      <summary class="cursor-pointer font-bold">المؤشرات السنوية وتفاصيل المسار</summary>
      <label class="mt-2 block">
        اختر السنة · <bdi class="num">{year.year}</bdi>
        <input class="block min-h-10 w-full accent-[var(--c-accent)]" type="range" min="0" max={YEARS} step="1" bind:value={offset} />
      </label>
      <dl class="divide-y divide-[var(--c-line)]">
        {#each [
          ['الناتج بمليارات الدولارات', billions(year.gdpUSD)],
          ['نصيب الفرد بالدولار', rounded(year.gdpUSD / year.population)],
          ['الإنتاج الصناعي بالمليارات', billions(year.industryUSD)],
          ['رأس المال بالمليارات', billions(year.capitalUSD)],
          ['الدين بالمليارات', billions(year.debtUSD)],
          ['السكان', rounded(year.population)],
          ['صافي الهجرة السنوي', offset ? rounded(year.netMigration) : '—'],
          ['سكان المدن', rounded(year.urbanPct) + '%'],
          ['المعيشة من ١٠٠', rounded(year.living)],
          ['التعليم من ١٠٠', rounded(year.education)],
          ['استقرار المؤسسات من ١٠٠', rounded(year.institutions)],
          ['البنية التحتية من ١٠٠', rounded(year.infrastructure)],
          ['التكنولوجيا من ١٠٠', rounded(year.technology)],
          ['جودة البيئة من ١٠٠', rounded(year.environment)],
          ['التعرض للمناخ من ١٠٠', rounded(year.climateExposure)],
        ] as pair}
          <div class="flex flex-wrap justify-between gap-x-2">
            <dt>{pair[0]}</dt><dd class="num" dir="ltr">{pair[1]}</dd>
          </div>
        {/each}
      </dl>
      <p class="text-xs text-[var(--c-text-2)]">بذرة المسار <bdi>{selected.seed}</bdi></p>
    </details>
    <details class="border border-[var(--c-line)] p-3">
      <summary class="cursor-pointer font-bold">تطور خدمات المحافظات</summary>
      <p>مؤشر من ١٠٠ يبدأ من تعافي المرافق والتغذية الكهربائية، وتتأثر صيانتها بالمشاريع والألغام والجفاف.</p>
      <table class="w-full text-start">
        <thead><tr>
          <th class="text-start">المحافظة</th><th>{input.initial.year}</th><th>{selected.end.year}</th>
        </tr></thead>
        <tbody>
          {#each selected.regions as region, i}
            <tr class="border-t border-[var(--c-line)] text-center">
              <th class="text-start">{region.name}</th>
              <td>{rounded(input.regions[i].service)}</td><td>{rounded(region.service)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </details>
    <p>
      <strong>نقاط الضعف في نهاية المسار</strong> · يبلغ التعرض للمناخ {rounded(selected.end.climateExposure)} من ١٠٠،
      ويبلغ الدين {rounded(100 * selected.end.debtUSD / selected.end.gdpUSD)}٪ من الناتج.
      {#if selected.end.environment < 55}تحت ضغط الجفاف والصناعة، تزداد الحاجة إلى حماية الموارد.{/if}
      {#if selected.end.institutions < 60}يحد ضعف المؤسسات من قدرة الدولة على صيانة المرافق.{/if}
      {#if selected.end.debtUSD > 0.5 * selected.end.gdpUSD}تستهلك خدمة الدين جزءاً من الأموال المتاحة للاستثمار.{/if}
    </p>
  {:else}
    <p role="status">جارٍ حساب {SCENARIO_COUNT} مسار محتمل…</p>
  {/if}
</section>
