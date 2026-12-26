<script lang="ts">
  import { gameStore } from '../../stores/game-store';
  import { nationalScore, EXCELLENCE_TARGET } from '../../engine/national-score';

  const score = $derived(nationalScore($gameStore));
  const fmt = (n: number) => n.toFixed(2);
</script>

<details class="border border-[var(--c-line)] bg-[var(--c-panel)] p-3 text-start text-sm leading-7">
  <summary class="cursor-pointer font-bold text-[var(--c-accent)]">
    التقييم الوطني · <bdi dir="ltr">{score.finalScore} / 100</bdi> · تفاصيل النقاط
  </summary>
  <div class="mt-2 text-[var(--c-text-2)]">
    <p>الإصدار {score.version} · نحتسب ٥٠٪ من الوضع الحالي و٣٠٪ من متوسط آخر عشرة أدوار و٢٠٪ من متوسط العهد.</p>
    {#if score.samples}
      <p>عدد الأدوار المسجّلة {score.samples}، وتشمل المتوسطات الأدوار المكتملة المتاحة فقط.</p>
    {:else}
      <p>قبل تسجيل أول دور نعتمد الوضع الحالي لجميع المتوسطات.</p>
    {/if}
    <p>المجموع المرجّح {fmt(score.weighted)} نقطة. نضربه في ١٠٠ ونقسمه على هدف التعافي {EXCELLENCE_TARGET} ثم نقرّب إلى أقرب عدد صحيح بحدّ أقصى ١٠٠.</p>
    <p>افتح كل محور لعرض المؤشرات المتساوية الوزن. تتدرّج النقاط خطياً من حدّ الصفر إلى الهدف، ونأخذ الجذر التربيعي لنسبة تغطية الواردات لتقليل عائد تكديس الاحتياطي.</p>
  </div>
  {#each score.breakdown as row}
    <details class="border-b border-[var(--c-line)] py-2">
      <summary class="cursor-pointer font-bold">
        {row.label}
        <bdi dir="ltr" class="num text-[var(--c-accent)]">{fmt(row.weighted)} / {row.maximum}</bdi>
      </summary>
      <p class="text-[var(--c-text-2)]">
        الآن {fmt(row.points)} · آخر عشرة {fmt(row.last10)} · العهد {fmt(row.campaign)}
      </p>
      <ul class="space-y-1">
        {#each row.metrics as m}
          <li class="bg-[var(--c-bg)] px-2 py-1">
            {m.label} <bdi>{fmt(m.value)}{m.unit}</bdi>
            · حدّ الصفر <bdi>{m.zero}{m.unit}</bdi>
            · الهدف <bdi>{m.target}{m.unit}</bdi>
            · تحقق <bdi dir="ltr">{fmt(100 * m.fraction)}%</bdi>
          </li>
        {/each}
      </ul>
    </details>
  {/each}
</details>
