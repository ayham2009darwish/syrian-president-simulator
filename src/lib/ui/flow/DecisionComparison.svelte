<script lang="ts">
  import { compareDecision, durationLabel } from '../../engine/decision-preview';
  import { gameStore } from '../../stores/game-store';
  import { draftStore } from '../../stores/draft-store';
  let { id, title }: { id: string; title: string } = $props();
  let open = $state(false);
  let comparison = $derived(open ? compareDecision($gameStore, $draftStore, id) : undefined);
  const format = new Intl.NumberFormat('en-US', { signDisplay:'exceptZero', maximumFractionDigits:2 });
  const fields = [
    ['treasury','الخزينة · مليار ل.س',1e9], ['reserves','الاحتياطي · مليون دولار',1e6],
    ['pc','الرصيد السياسي',1], ['power','الكهرباء · ساعة',1], ['risk','الاحتقان · نقطة',1],
    ['trust','الثقة · نقطة',1], ['jobs','التوظيف · نقطة',1], ['gdp','الناتج · مليون دولار',1e6],
  ] as const;
</script>
<details bind:open class="border-x border-b border-[var(--c-line)] bg-[var(--c-strip)] px-2.5 text-xs leading-5 text-[var(--c-text-2)]">
  <summary class="cursor-pointer py-2 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--c-accent)]" aria-label={'مقارنة أثر ' + title}>
    مقارنة الأثر · {durationLabel($draftStore,id)}
  </summary>
  {#if comparison}
    <p>الفرق بين اعتماد المسوّدة وإلغاء هذا البند وحده. نفترض بقاء السياسات المستمرة دون أزمات جديدة. هذه تقديرات مشروطة.</p>
    <div class="my-2 overflow-x-auto">
      <table class="w-full text-start">
        <thead><tr><th scope="col">المؤشر</th>{#each comparison.rows as row}<th scope="col">دور {row.turn}</th>{/each}</tr></thead>
        <tbody>
          {#each fields as [key,label,scale]}
            <tr class="border-t border-[var(--c-line)]">
              <th scope="row" class="py-1 text-start font-normal">{label}</th>
              {#each comparison.rows as row}
                <td class="num px-1 text-center font-bold"><bdi dir="ltr">{format.format(row[key]/scale)}</bdi></td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if comparison.rows.some(row=>row.failure)}<p class="text-[var(--c-neg)]">يتوقف أحد المسارين عند حدّ انهيار الدولة.</p>{/if}
    {#if comparison.regions.length}<p>تتغيّر مؤشرات {comparison.regions.length === 14 ? 'جميع المحافظات' : comparison.regions.join('، ')}.</p>{/if}
    {#if comparison.ministries.length}<p>يتغيّر أداء {comparison.ministries.length === Object.keys($gameStore.ministries).length ? 'جميع الوزارات' : comparison.ministries.join('، ')}.</p>{/if}
    <p class="py-2 text-[var(--c-muted)]">الأرقام فروق في الأرصدة لكل دور. لا تجمع الأعمدة أو آثار البنود المتداخلة.</p>
  {/if}
</details>
