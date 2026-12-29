<script lang="ts">
  import { phoenixCriteria } from '../../engine/century-engine';
  import { gameStore } from '../../stores/game-store';

  let { handover = false }: { handover?: boolean } = $props();
  const goals = $derived(phoenixCriteria($gameStore).goals);
  const missing = $derived(goals.filter(goal => !goal.met).length);

  // Show enough digits to distinguish either side of the threshold. For
  // ordinary readings keep the checklist short, even with large debt values.
  const format = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
  function reading(value: number, target: number): string {
    return value !== target && format(value) === format(target)
      ? (value < target ? '< ' : '> ') + format(target)
      : format(value);
  }
  function gapText(gap: number): string {
    if (gap > 0 && gap < 0.001) return '< 0.001';
    return format(gap);
  }
</script>

<details open={handover} class="mb-2 border border-[var(--c-line)] bg-[var(--c-panel)] p-3 text-start text-sm leading-6">
  <summary class="cursor-pointer font-bold text-[var(--c-accent)]">
    شروط العنقاء السيادية · {missing ? `المتبقي ${missing} من ${goals.length}` : 'تحقّقت جميع الشروط'}
  </summary>
  {#if !handover}
    <p class="my-1 text-xs leading-relaxed text-[var(--c-muted)]">هذه قراءاتك الحالية. تُحسم النتيجة عند تسليم السلطة بعد الدور الأربعين.</p>
  {/if}
  <ul class="divide-y divide-[var(--c-line)]">
    {#each goals as goal}
      <li class="py-2">
        <div class="flex flex-wrap justify-between gap-x-2">
          <strong>{goal.label}</strong>
          <span class={goal.met ? 'text-[var(--c-pos)]' : 'text-[var(--c-accent)]'}>
            {#if goal.met}تحقّق
            {:else if goal.rule === '<' && goal.gap === 0}يلزم خفضه دون الحدّ
            {:else}
              {goal.rule === '≥' ? 'يلزم رفعه بمقدار' : goal.rule === '<' ? 'يلزم خفضه بأكثر من' : 'يلزم خفضه بمقدار'}
              <bdi dir="ltr" class="num">{gapText(goal.gap * goal.scale)}</bdi>
              {goal.unit === '٪' ? 'نقطة مئوية' : goal.unit}
            {/if}
          </span>
        </div>
        <div class="flex flex-wrap gap-x-3 text-xs leading-5 text-[var(--c-text-2)]">
          <span>{handover ? 'عند التسليم' : 'الآن'} <bdi dir="ltr" class="num">{reading(goal.value * goal.scale, goal.target * goal.scale)}</bdi> {goal.unit}</span>
          <span>الشرط <bdi dir="ltr" class="num">{goal.rule} {format(goal.target * goal.scale)}</bdi> {goal.unit}</span>
        </div>
      </li>
    {/each}
  </ul>
</details>
