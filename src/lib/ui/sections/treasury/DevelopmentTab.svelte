<script lang="ts">
  import AdditionalTaxes from './AdditionalTaxes.svelte';
  import { onMount, untrack } from 'svelte';
  import { MAX_TURNS } from '../../../engine/constants';
  import {
    builders, constructionActionNames, constructionCapacityUSD, contractKey, contracts, quoteConstructionActions, quoteContracts, sectors,
    upsertContract, withoutConstructionAction, worksCost, type Asset, type ConstructionAction, type Contract, type Sector,
  } from '../../../engine/development';
  import { TRADE_LEVERAGE_MIN, TRADE_CUSTOMS_MAX, creditNames, partners, taxDefaults, type Credit, type Partner } from '../../../engine/policy';
  import {
    budgetStore, calculateTurnBudget, draftStore, economyPreview, industryPreview,
    projectedAuditStore, projectedTransactionsStore, projectedTurnStore, relationsPreview,
  } from '../../../stores/draft-store';
  import { gameStore } from '../../../stores/game-store';
  import { uiStore } from '../../../stores/ui-store';
  import GameIcon from '../../GameIcon.svelte';
  import { sectionNav } from '../../shell/section-nav';
  import { materialNames, number, setTrade, tradeAction, tradeWarning, usd } from './development-view';

  const limits = {
    electricity: 'التغذية الكهربائية', transport: 'الطرق والشحن', finance: 'الائتمان', market: 'الطلب',
    staff: 'العمالة المتاحة', condition: 'حالة المنشأة', unrest: 'الاحتقان المحلي', materials: 'المواد الأولية',
  };
  const pages = [
    ['construction', 'التعاقد', 'brick-wall'],
    ['operations', 'التشغيل', 'gear'],
    ['policy', 'التمويل', 'abacus'],
    ['trade', 'الاتفاقات', 'trade'],
  ] as const;
  const builderIds = Object.keys(builders) as Contract['builder'][];
  const catalogue = Object.entries(sectors);
  const partnerIds = Object.keys(partners) as Partner[];
  let page = $derived($sectionNav.developmentPage);
  let game = $derived($gameStore);
  let draft = $derived($draftStore);
  let pending = $derived(contracts(draft));
  let queue = $derived(quoteContracts(game, draft));
  // Council referrals prefill a quote only. A queued contract remains unchanged.
  const referral = untrack(() => $sectionNav.suggestedContract);
  onMount(() => { if (referral) sectionNav.suggestContract(); });
  let order = $state.raw<Contract>(untrack(() => referral ?? draft.construction ?? {
    sector: 'cement', province: $uiStore.selectedGovernorateId ?? 'aleppo', builder: 'local',
  }));
  let recipe = $derived(sectors[order.sector]);
  let builder = $derived(builders[order.builder]);
  let province = $derived(game.governorates[order.province]);
  let key = $derived(contractKey(order));
  let existing = $derived(pending.find(item => contractKey(item) === key));
  let queued = $derived(existing?.builder === order.builder);
  let proposed = $derived(upsertContract(draft, order));
  let quote = $derived(quoteContracts(game, proposed)?.items.find(item => contractKey(item.order) === key));
  let candidate = $derived(calculateTurnBudget(game, proposed));
  let affordable = $derived(candidate.constructionCovered);
  let industry = $derived($industryPreview);
  let assets = $derived(game.industry?.assets ?? []);
  let forecast = $derived(industry?.assets ?? []);
  let existingById = $derived(new Map(assets.map(a => [a.id, a])));
  let forecastById = $derived(new Map(forecast.map(a => [a.id, a])));
  // Keep the order and controls of any workshop marked for termination until confirmation.
  let register = $derived([...assets.map(a => forecastById.get(a.id) ?? a),
    ...forecast.filter(a => !existingById.has(a.id))]);
  let management = $derived(quoteConstructionActions(game, draft));
  let waiting = $derived(forecast.filter(a => {
    const current = existingById.get(a.id);
    return a.progress < a.duration && draft.constructionActions?.[a.id] !== 'pause' &&
      a.progress === (current?.progress ?? 0) && a.delays === (current?.delays ?? 0);
  }));
  function setAction(id: string, value: string) {
    const actions = value ? { ...draft.constructionActions, [id]: value as ConstructionAction }
      : withoutConstructionAction(draft, id).constructionActions;
    draftStore.setField('constructionActions', actions);
  }
  function opening(next: Asset) {
    return game.turnNumber + 1 + next.duration - next.progress;
  }
  let progress = $derived(forecast.find(a => a.start === game.turnNumber && a.id !== 'muslimiyah' && contractKey(a) === key));
  function otherBids(id: Contract['builder']) {
    return quoteContracts(game, upsertContract(draft, { ...order, builder: id }))?.items.find(
      item => contractKey(item.order) === key);
  }
  function prioritize(selected: Contract) {
    draftStore.setContracts([selected, ...pending.filter(item => contractKey(item) !== contractKey(selected))]);
  }
  function cancel(selected: Contract) {
    draftStore.setContracts(pending.filter(item => contractKey(item) !== contractKey(selected)));
  }
  let stock = $derived(game.industry?.inventory ?? {});
  let inventory = $derived([...new Set([...Object.keys(stock), ...Object.keys(industry?.inventory ?? {})])]);
  let taxes = $derived(draft.taxes ?? taxDefaults);
  let economy = $derived($economyPreview);
  let partner = $derived<Partner>(draft.partner ?? 'jordan');
  let trust = $derived(game.relations?.trust[partner] ?? 55);
  let deals = $derived(game.relations?.deals ?? []);
  let agreement = $derived(deals.find(deal => deal.partner === partner));
  let action = $derived(tradeAction(game, partner));
  let tradeBudget = $derived(calculateTurnBudget(game, {
    ...draft, partner, terminateDeal: !!agreement,
  }));
  let settlement = $derived($projectedAuditStore.tradeSettlement);
  let leverage = $derived(settlement?.leverage ?? game.macro.sovereignLeverage);
  let closingLeverage = $derived($projectedTurnStore.sovereignLeverage.projected);

  function amount(category: 'trade' | 'agreements') {
    return $projectedTransactionsStore.find(row => row.category === category)?.amount ?? 0;
  }
</script>

{#snippet metric(label: string, value: string, unit = '')}
  <div>
    <dt>{label}</dt>
    <dd><bdi dir="ltr">{value}</bdi> {unit}</dd>
  </div>
{/snippet}

<div class="development oc-kit-num" dir="rtl" role="tabpanel" aria-label="التنمية">
  <div class="pages" role="group" aria-label="قرارات التنمية">
    {#each pages as [id, label, icon]}
      <button type="button" aria-pressed={page === id} onclick={() => sectionNav.setDevelopmentPage(id)}>
        <GameIcon name={icon} cls="h-5 w-5" />
        {label}
      </button>
    {/each}
  </div>

  {#if !management}
    <section>
      <p class="danger" role="alert">تعذّرت مطابقة أوامر إدارة الورشات بالعقود الجارية. يمكنك مسح أوامر الإدارة من المسودة مع الاحتفاظ بعروض المشاريع الجديدة.</p>
      <button type="button" class="kit-btn sec" onclick={() => draftStore.setField('constructionActions', undefined)}>مسح أوامر إدارة الورشات</button>
    </section>
  {/if}

  {#if page === 'construction'}
    <section>
      <h3>مشروع جديد <small>عقود الدور · {pending.length}</small></h3>
      <p>يمكنك إضافة مشاريع في أكثر من محافظة أو جمع مشاريع مختلفة في محافظة واحدة. تغيير الجهة المنفّذة يعدّل عرض المشروع نفسه.</p>
      <div class="fields">
        <label>نوع المشروع
          <select value={order.sector} onchange={e => order = { ...order, sector: e.currentTarget.value as Sector }}>
            {#each [true, false] as productive}
              <optgroup label={productive ? 'الصناعة والإنتاج' : 'البنية التحتية والخدمات'}>
                {#each catalogue.filter(([, item]) => !!item.output === productive) as [id, item]}
                  <option value={id}>{item.name}</option>
                {/each}
              </optgroup>
            {/each}
          </select>
        </label>
        <label>المحافظة
          <select aria-label="المحافظة" value={order.province} onchange={e => order = { ...order, province: e.currentTarget.value }}>
            {#each Object.values(game.governorates) as gov}
              <option value={gov.id}>{gov.nameAr}</option>
            {/each}
          </select>
        </label>
      </div>
      <label>الجهة المنفذة
        <select value={order.builder} onchange={e => order = { ...order, builder: e.currentTarget.value as Contract['builder'] }}>
          {#each Object.entries(builders) as [id, item]}
            <option value={id}>{item.name}</option>
          {/each}
        </select>
      </label>
      {#if quote}
        <div class="quote" aria-live="polite">
          <h4>تكلفة العقد <small>مرة واحدة</small></h4>
          <dl class="metrics">
            {@render metric('من الاحتياطي', usd(quote.costUSD))}
            {@render metric('من الخزينة', number(quote.costSYP / 1e9), 'مليار ل.س')}
          </dl>
          <div class="line"><span>المدة المقدّرة</span><strong>{quote.duration === 2 ? 'دوران' : quote.duration + ' أدوار'} · {quote.duration * 6} شهراً</strong></div>
          <div class="line"><span>جودة التنفيذ</span><strong><bdi dir="ltr">{number(builder.quality * 100)}%</bdi></strong></div>
          <div class="line"><span>الصيانة بعد التشغيل</span><strong><bdi dir="ltr">{usd(Math.round(quote.value * .0075))}</bdi> كل دور</strong></div>
        </div>
        {#if quote.support}<p>يشمل السعر دعم الإسمنت لأول عقد سكن مقبول فقط.</p>{/if}
        <p>يمكن أن يتأخر التنفيذ حتى ثلاثة أدوار بسبب مخاطر العمل، إضافةً إلى وقت انتظار فرق الإشراف. يبدأ الإنتاج في الدور التالي للإنجاز.</p>
        {#if game.turnNumber + quote.duration > MAX_TURNS}
          <p class="danger">لن يبدأ تشغيل هذا المشروع قبل نهاية الحملة حتى لو أُنجز في الموعد.</p>
        {/if}
        <p>يزيد تقديم العروض مخاطر الفساد حتى إن لم يبدأ التنفيذ. الزيادة المتوقعة لجميع العروض مع هذا الاختيار
          <bdi dir="ltr">+{number(candidate.bidCorruption)}</bdi> نقطة. يُخصم ثمن العقد عند البدء فقط.</p>
        {#if candidate.constructionCoverUSD > 0}
          <p>يتطلب عجز الليرة غطاءً قدره <bdi dir="ltr">{usd(candidate.constructionCoverUSD)}</bdi> بعد الالتزامات الأخرى.
            يبقى العجز على الخزينة ولا يُخصم هذا الغطاء من الاحتياطي.</p>
        {/if}
        {#if !affordable}
          <p class="danger">الرصيد المتاح لا يغطي جميع العقود. اختر عرضاً أقل كلفة أو أجّل مشروعاً بإلغائه من القائمة.</p>
        {:else if !candidate.constructionFunded}
          <p class="danger">لن يبدأ تنفيذ العقود معاً لأن دفعات التسهيلات وتسويات الأصول تصل بعد فحص التمويل. يبقى أثر العروض على الفساد.</p>
        {:else if queued && progress}
          <p class="positive" role="status">أُدرج العقد للمراجعة · الإنجاز المتوقع بعد الدور <bdi dir="ltr">{number(100 * progress.progress / quote.duration)}%</bdi></p>
        {/if}
        {#if !queued}
          <button type="button" class="kit-btn pri" disabled={!affordable} onclick={() => draftStore.setContracts(contracts(proposed))}>
            {existing ? 'تعديل الجهة المنفّذة لهذا المشروع' : 'إضافة العقد إلى قرارات الدور'}
          </button>
        {/if}
        <details>
          <summary>مقارنة عروض التنفيذ</summary>
          <p>إجمالي السعر بالدولار المكافئ، بما فيه الجزء المدفوع بالليرة.</p>
          {#each builderIds as id}
            {@const bid = otherBids(id)}
            {#if bid}
              <button type="button" class="bid" aria-pressed={order.builder === id}
                onclick={() => order = { ...order, builder: id }}>
                <strong>{builders[id].name}</strong>
                <bdi dir="ltr">{usd(bid.value)}</bdi>
                <span>{bid.duration * 6} شهراً · جودة <bdi dir="ltr">{number(builders[id].quality * 100)}%</bdi></span>
                <span>احتياطي <bdi dir="ltr">{usd(bid.costUSD)}</bdi></span>
              </button>
            {/if}
          {/each}
        </details>
        <details>
          <summary>متطلبات التشغيل والعائد</summary>
          <p>يستهلك البناء حتى أربع دفعات إسمنت في كل دور. المخزون الحالي للدولة <bdi dir="ltr">{stock.cement ?? 0}</bdi> دفعة.</p>
          <p>تحتاج المنشأة إلى {number(recipe.jobs)} عامل عند التشغيل الكامل. تتوافر الكهرباء حالياً في {province.nameAr} لمدة {number(24 - province.dailyBlackoutHours)} ساعة يومياً.</p>
          {#if recipe.output}
            {#if recipe.output === 'flour' || recipe.output === 'bread'}
              <p>يُخصّص الطحين والخبز للإمداد المحلي. تخفّض الدفعات الموزّعة الحاجة للاستيراد ولا تولّد أرباح بيع.</p>
            {:else}
            <p>تستهلك {recipe.needs.map(id => materialNames[id]).join(' و')} لإنتاج {materialNames[recipe.output]}. تبلغ حصّة الدولة <bdi dir="ltr">{order.builder === 'concession' ? '4%' : '12%'}</bdi> من المبيعات الفعلية قبل الصيانة والاستيراد.</p>
            {/if}
          {:else}
            <p>يضيف المشروع رأسمالاً للمحافظة ويدعم التعافي دون عائد بيع مباشر.</p>
          {/if}
        </details>
      {:else}
        <p class="danger">تعذّر تسعير المشروع. تحقّق من المحافظة ونوع المشروع والجهة المنفّذة.</p>
      {/if}
    </section>
    {#if queue}
      <section>
        <h3>عقود بانتظار التوقيع <small>{queue.items.length}</small></h3>
        <dl class="metrics" aria-live="polite">
          {@render metric('إجمالي الاحتياطي المطلوب', usd(queue.costUSD))}
          {@render metric('إجمالي المطلوب من الخزينة', number(queue.costSYP / 1e9), 'مليار ل.س')}
        </dl>
        {#if !$budgetStore.constructionFunded}
          <p class="danger" role="status">التمويل الحالي غير كافٍ لبدء العقود. ألغِ عقداً أو عدّل التمويل قبل الاعتماد.</p>
        {/if}
        {#if waiting.length}
          <p class="danger" role="status">ستنتظر {waiting.length} من الورشات تفرّغ فرق الإشراف. تُدفع قيمة العقد عند التوقيع حتى لو تأخّر العمل.</p>
          <button type="button" class="kit-btn sec" onclick={() => sectionNav.setDevelopmentPage('operations')}>مراجعة طابور التنفيذ</button>
        {/if}
        {#if queue.items.length > 1}
          <p>تبدأ العقود معاً عند توفّر التمويل الكامل. يحدّد الترتيب أولوية المواد بعد المشاريع الجارية. يذهب دعم الإسمنت عند توفّره إلى أول مشروع سكني.</p>
        {/if}
        {#each queue.items as item, i (contractKey(item.order))}
          {@const name = sectors[item.order.sector].name + ' · ' + game.governorates[item.order.province].nameAr}
          <article>
            <h4>{i + 1} · {name}<small>{builders[item.order.builder].name}</small></h4>
            <div class="line">
              <span>الاحتياطي <bdi dir="ltr">{usd(item.costUSD)}</bdi></span>
              <span>الخزينة <bdi dir="ltr">{number(item.costSYP / 1e9)}</bdi> مليار ل.س</span>
            </div>
            <p>المدة المقدّرة {item.duration * 6} شهراً{item.support ? ' · مع دعم الإسمنت' : ''}</p>
            <div class="actions">
              {#if i > 0}
                <button type="button" class="kit-btn sec" aria-label={'منح الأولوية لعقد ' + name} onclick={() => prioritize(item.order)}>منح الأولوية</button>
              {/if}
              <button type="button" class="kit-btn sec" aria-label={'إلغاء عقد ' + name} onclick={() => cancel(item.order)}>إلغاء العقد</button>
            </div>
          </article>
        {/each}
      </section>
    {/if}
  {:else if page === 'operations'}
    <section>
      <h3>التشغيل والصيانة <small>مستمر حتى التعديل</small></h3>
      <label class="toggle">
        <input type="checkbox" checked={draft.importMaterials !== false} onchange={e => draftStore.setField('importMaterials', e.currentTarget.checked ? undefined : false)} />
        استيراد المواد الناقصة
        <bdi dir="ltr">{usd(industry?.importedUSD ?? 0)}</bdi>
      </label>
      <p>تبلغ كلفة الدفعة <bdi dir="ltr">$80K</bdi>. قد ينخفض الإنتاج عند نفاد المخزون المحلي إذا توقف الاستيراد.</p>
      <label class="toggle">
        <input type="checkbox" checked={draft.maintainAssets !== false} onchange={e => draftStore.setField('maintainAssets', e.currentTarget.checked ? undefined : false)} />
        صيانة المنشآت
        <bdi dir="ltr">{usd(industry?.upkeepUSD ?? 0)}</bdi>
      </label>
      <p>بلا صيانة تتراجع السلامة ٥٫٥ نقاط كل دور، فتضعف خدمات المياه وبناء المساكن. عند توقف الإنتاج تبقى ٤٠٪ من الوظائف لدور ثم ٢٠٪، وتختفي في الثالث حتى استئناف العمل.</p>
      <p>تُخصم دفعات الخبز الموزعة من المخزون مرة واحدة. التوزيع المتوقع هذا الدور <bdi dir="ltr">{industry?.breadConsumed ?? 0}</bdi> دفعة.</p>
      {#if industry}
        <h4>توقعات الدور لجميع المنشآت</h4>
        <dl class="metrics">
          {@render metric('الوظائف', number(industry.jobs))}
          {@render metric('قيمة الإنتاج', usd(industry.outputUSD))}
          {@render metric('المبيعات', usd(industry.salesUSD ?? 0))}
          {@render metric('حصة الدولة', usd(industry.soldUSD))}
          {@render metric('الصيانة والاستيراد', usd(industry.upkeepUSD + industry.importedUSD))}
          {@render metric('صافي عائد الدولة', usd(industry.soldUSD - industry.importedUSD - industry.upkeepUSD))}
        </dl>
      {/if}
      <details>
        <summary>المخزون بالدفعات · {inventory.length} مادة</summary>
        {#if inventory.length}
          <p>تُباع دفعات من الإنتاج الجديد حسب الطلب والنقل. يبقى الطحين والخبز للإمداد المحلي. لا تُباع الدفعة نفسها مرتين.</p>
          {#each inventory as id}
            {@const row = industry?.flows?.[id]}
            <details class="movement">
              <summary>{materialNames[id] ?? id} · من {stock[id] ?? 0} إلى {industry?.inventory[id] ?? 0}</summary>
              {#if row}
                <p>وارد محلي {row.supplied} · استيراد {row.imported} · إنتاج {row.produced}</p>
                <p>استهلاك {row.consumed} · مبيع {row.sold} · توزيع {row.distributed} · فاقد {row.spoiled}</p>
              {:else}
                <p>لا حركة متوقعة.</p>
              {/if}
            </details>
          {/each}
        {:else}
          <p>يبدأ التوريد مع أول مشروع.</p>
        {/if}
      </details>
    </section>
    <section>
      <h3>سجل المنشآت <small>{assets.length} حالياً</small></h3>
      {#if management?.items.length}
        <div class="line" aria-live="polite">
          <span>أوامر الإدارة · {management.items.length}</span>
          <strong>كلفة الدور <bdi dir="ltr">{usd(management.costUSD)}</bdi></strong>
        </div>
        <button type="button" class="kit-btn sec" onclick={() => draftStore.setField('constructionActions', undefined)}>التراجع عن كل أوامر الإدارة</button>
      {/if}
      {#if register.some(a => a.progress < a.duration)}
        <p>تقدير قدرة الإشراف عند افتتاح الدور <bdi dir="ltr">{usd(constructionCapacityUSD(game))}</bdi> من الأعمال. تتغيّر مع الكادر الهندسي وكفاءة وزارة الأشغال، ولا تُخصم من الرصيد.</p>
        {#if waiting.length}
          <p class="danger" role="status">بانتظار فرق الإشراف · {waiting.map(a => sectors[a.sector].name + ' في ' + game.governorates[a.province].nameAr).join('، ')}</p>
        {/if}
        <p>يسري قرار الإدارة لدور واحد. الفسخ نهائي عند اعتماد الدور، وتُدفع كلفة التسريع والتعويض من الاحتياطي.</p>
      {/if}
      {#each register as next (next.id)}
        {@const current = existingById.get(next.id)}
        {@const action = draft.constructionActions?.[next.id]}
        <article>
          <h4>{next.id === 'muslimiyah' ? 'إسمنت المسلمية' : sectors[next.sector].name} · {game.governorates[next.province].nameAr}
            <small>{action === 'terminate' ? 'بانتظار الفسخ' : !current ? 'مسودة' : current.progress === current.duration ? 'مكتمل' : 'قيد التنفيذ'}</small>
          </h4>
          <p>{builders[next.builder].name} · الدور {next.start} · قيمة العقد <bdi dir="ltr">{usd(next.priceUSD)}</bdi></p>
          <div class="line">
            <span>الإنجاز الحالي <bdi dir="ltr">{number((current?.progress ?? 0) * 100 / next.duration)}%</bdi></span>
            <strong>المتوقع <bdi dir="ltr">{number(next.progress * 100 / next.duration)}%</bdi></strong>
          </div>
          <progress aria-label="الإنجاز المتوقع" value={next.progress} max={next.duration}></progress>
          {#if current && current.progress === current.duration}
            <p>توقعات التشغيل · {number(next.employed)} عامل · {#if sectors[next.sector].output}{next.output} دفعة · {/if}السلامة <bdi dir="ltr">{number(next.condition * 100)}%</bdi></p>
            {#if sectors[next.sector].output}
              <p>مبيع {next.soldBatches ?? 0} دفعة · عمر المنشأة منذ التعاقد {game.turnNumber - next.start + 1} دور</p>
              {#if next.operatingLimit}<p>أكبر قيد على الإنتاج · {limits[next.operatingLimit]}</p>{/if}
            {/if}
            <div class="line"><span>العائد بعد الصيانة وقبل الاستيراد</span><bdi dir="ltr">{usd(next.profitUSD)}</bdi></div>
          {:else}
            {#if current && current.start < game.turnNumber}
              <label>إدارة العقد · {sectors[current.sector].name} في {game.governorates[current.province].nameAr} · الدور {current.start}
                <select value={action ?? ''} onchange={event => setAction(current.id, event.currentTarget.value)}>
                  <option value="">متابعة التنفيذ</option>
                  <option value="prioritize">{constructionActionNames.prioritize}</option>
                  <option value="pause">{constructionActionNames.pause}</option>
                  {#if current.duration - current.progress >= 2}
                    <option value="accelerate">{constructionActionNames.accelerate} · {usd(worksCost(current, 'accelerate'))}</option>
                  {/if}
                  {#if current.id !== 'muslimiyah'}
                    <option value="terminate">{constructionActionNames.terminate} · {usd(worksCost(current, 'terminate'))}</option>
                  {/if}
                </select>
              </label>
              {#if action === 'terminate'}
                <p class="danger" role="status">ستُلغى المنشأة ولن يُردّ ما دُفع. تعويض الفسخ 8% من قيمة العمل المتبقّي، أي <bdi dir="ltr">{usd(worksCost(current, action))}</bdi>.</p>
              {:else if action === 'accelerate'}
                <p>تنفّذ فرق إضافية مرحلتين خلال هذا الدور مقابل 8% من قيمة العقد، أي <bdi dir="ltr">{usd(worksCost(current, action))}</bdi>.</p>
              {:else if action === 'pause'}
                <p>تتوقّف الورشة هذا الدور وتُتاح موادها وفرقها لمشاريع أخرى.</p>
              {:else if action === 'prioritize'}
                <p>تسبق الورشة المشاريع العادية في الحصول على الفرق والإسمنت. عند تعدّد الأولويات يُراعى ترتيب التوقيع.</p>
              {/if}
            {/if}
            {#if action !== 'terminate'}
              {#if waiting.includes(next)}
                <p class="danger">ينتظر تفرّغ فريق إشراف. قدّم المشروع في الطابور أو أوقف ورشة أخرى لدور واحد.</p>
              {:else if next.delays > (current?.delays ?? 0)}
                <p class="danger">تأخير في التنفيذ هذا الدور. يتأثّر الخطر بجودة المقاول وكفاية الكادر والفساد وتوافر الإسمنت.</p>
              {/if}
              <p>تأخيرات التنفيذ حتى نهاية الدور · {next.delays}</p>
              <p>{opening(next) <= MAX_TURNS ? 'بدء التشغيل في الدور ' + opening(next) + ' إذا لم يتأخّر العمل مجدداً.' : 'موعد التشغيل المتوقع بعد نهاية الحملة.'}</p>
            {/if}
          {/if}
        </article>
      {:else}
        <p>لا توجد منشآت بعد. اختر مشروعاً من التعاقد لمتابعة تنفيذه هنا.</p>
      {/each}
    </section>
  {:else if page === 'policy'}
    <section>
      <AdditionalTaxes />
    </section>
    <section>
      <h3>الائتمان المصرفي <small>مستمر حتى التعديل</small></h3>
      <label>أولوية الإقراض
        <select value={draft.credit ?? 'balanced'} onchange={e => draftStore.setField('credit', e.currentTarget.value === 'balanced' ? undefined : e.currentTarget.value as Credit)}>
          {#each Object.entries(creditNames) as [id, label]}
            <option value={id}>{label}</option>
          {/each}
        </select>
      </label>
      {#if economy}
        <h4>توقعات ما بعد الدور</h4>
        <dl class="metrics">
          {@render metric('الودائع', usd(economy.depositsUSD))}
          {@render metric('رصيد القروض', usd(economy.loansUSD))}
          {@render metric('الفائدة', number(economy.interestPct) + '%')}
          {@render metric('القروض المتعثرة', number(economy.badLoanPct) + '%')}
        </dl>
      {/if}
      <p>يتوسع الإقراض عند توجيهه إلى قطاع محدد. تزداد معه مخاطر التعثر، بينما يحدّ النهج الحذر من القروض الجديدة.</p>
    </section>
  {:else}
    <section>
      <h3>الاتفاقات التجارية <small>قرار واحد في الدور</small></h3>
      <label>الشريك
        <select value={partner} onchange={e => partner = e.currentTarget.value as Partner}>
          {#each partnerIds as id}
            <option value={id}>{partners[id]}{deals.some(d => d.partner === id) ? ' · اتفاق سارٍ' : ''}</option>
          {/each}
        </select>
      </label>
      <dl class="metrics">
        {@render metric('الثقة الحالية', number(trust), 'من 100')}
        {@render metric('المتوقعة بعد الدور', number($relationsPreview?.trust[partner] ?? trust), 'من 100')}
      </dl>
      {#if agreement}
        <p>الاتفاق سارٍ تلقائياً حتى نهاية الدور {agreement.end}. يكلّف الإنهاء المبكر <bdi dir="ltr">$5M</bdi> ويخصم 25 نقطة ثقة ويسجّل مخالفة.</p>
      {:else if trust < 40}
        <p>يتطلب التوقيع 40 نقطة ثقة. تدفع <bdi dir="ltr">$2M</bdi> مرة واحدة لاستعادة 10 نقاط، ثم تعيد طلب التوقيع في دور لاحق.</p>
      {:else}
        <p>تدفع <bdi dir="ltr">$10M</bdi> للتوقيع ومليون دولار كل دور بدءاً من التوقيع. يُتوقع عائد مشروط قدره <bdi dir="ltr">{usd(3e6 + trust * 30_000)}</bdi> في كل من الأدوار الخمسة التالية.</p>
      {/if}
      <div class="quote">
        <h4>شروط العائد <small>بعد دور التوقيع</small></h4>
        <div class="line"><span>الجمارك حتى <bdi dir="ltr">{TRADE_CUSTOMS_MAX}%</bdi></span><bdi class:danger={taxes.customs > TRADE_CUSTOMS_MAX} dir="ltr">{taxes.customs}%</bdi></div>
        <div class="line"><span>الاستقلال السيادي عند التسوية {TRADE_LEVERAGE_MIN} فأكثر</span><bdi class:danger={leverage < TRADE_LEVERAGE_MIN} dir="ltr">{number(leverage)}</bdi></div>
        <div class="line"><span>الاستقلال المتوقع في نهاية الدور</span><bdi dir="ltr">{number(closingLeverage)}</bdi></div>
        <p>تُفحص الشروط بعد القروض والرهون وقبل التسهيلات وفسخ القروض والسداد المبكر.</p>
        {#if settlement?.suspended.length}
          <p class="danger">{tradeWarning(settlement)}</p>
        {/if}
        <p>يزيد الالتزام الثقة نقطتين. عند المخالفة يُحجب العائد وتنخفض الثقة 8 نقاط.</p>
      </div>
      {#if tradeBudget.remainingUSD < 0}
        <p class="danger">الاحتياطي لا يغطي رسوم القرار بعد الالتزامات الأخرى.</p>
      {/if}
      {#if partner !== draft.partner}
        <button type="button" class="kit-btn" disabled={tradeBudget.remainingUSD < 0} class:danger={!!agreement} class:pri={!agreement} onclick={() => setTrade(partner, !!agreement)}>
          {draft.partner ? 'استبدال القرار · ' : ''}{action.label} · {partners[partner]} · <bdi dir="ltr">{usd(action.fee)}</bdi>
        </button>
      {/if}
      {#if draft.partner}
        <button type="button" class="kit-btn sec" onclick={() => setTrade()}>التراجع عن قرار {tradeAction(game, draft.partner).label} · {partners[draft.partner]}</button>
      {/if}
    </section>
    <section>
      <h3>سجل الاتفاقات <small>{deals.length} سارية</small></h3>
      {#each deals as deal}
        <div class="line">
          <strong>{partners[deal.partner]}</strong>
          <span>من الدور {deal.start} إلى {deal.end}</span>
          <bdi dir="ltr">{usd(deal.tradeUSD)}</bdi>
        </div>
      {/each}
      <h4>توقعات الدور لجميع الشركاء</h4>
      <dl class="metrics">
        {@render metric('الرسوم', usd(amount('agreements')))}
        {@render metric('العائد', usd(amount('trade')))}
        {@render metric('اتفاقات مكتملة', number($relationsPreview?.completed ?? 0))}
        {@render metric('إجمالي المخالفات', number($relationsPreview?.breaches ?? 0))}
      </dl>
      <p>بعد انتهاء الاتفاق يمكنك إعادة التوقيع إذا بلغت الثقة 40 نقطة.</p>
    </section>
  {/if}
</div>

<style>
  .development {
    container-type: inline-size;
    font-size: calc(var(--kit-desc-fs) + 1px);
    line-height: 1.55;
    color: var(--c-text);
    display: grid;
    gap: 8px;
    grid-template-columns: minmax(0, 1fr);
  }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .actions button { flex: 1 1 104px; }
  .pages, .fields, .metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .pages {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
  }
  .pages button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 60px;
    gap: 4px;
    cursor: pointer;
    font-weight: 600;
    color: var(--c-text-2);
    border: 1px solid var(--c-line);
    background: var(--c-panel);
  }
  .bid {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 3px 6px;
    width: 100%;
    padding: 8px;
    text-align: start;
    margin-top: 6px;
    cursor: pointer;
    border: 1px solid var(--c-line);
  }
  .bid > :nth-child(even) { justify-self: end; }
  .bid span { color: var(--c-text-2); }
  .bid:hover, .bid[aria-pressed=true], .pages button:hover, .pages [aria-pressed=true] {
    background: var(--c-strip);
    color: var(--c-accent);
    border-color: var(--c-accent);
  }
  .pages [aria-pressed=true] { border-bottom-width: 3px; }
  section, article, .quote { display: grid; gap: 9px; grid-template-columns: minmax(0, 1fr); }
  section {
    background: var(--c-panel);
    padding: var(--kit-card-px);
    border: 1px solid var(--c-line);
  }
  h3, h4, .line, .toggle, summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 8px;
  }
  h3 { font-weight: 700; font-size: calc(var(--kit-title-fs) + 2px); }
  h4, summary { font-size: var(--kit-title-fs); font-weight: 700; }
  p, dt, small { color: var(--c-text-2); }
  small { font-size: var(--kit-desc-fs); font-weight: 500; }
  label { display: grid; gap: 4px; font-weight: 600; min-width: 0; }
  select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding-inline: 8px;
    cursor: pointer;
    background: var(--c-bg);
    color: var(--c-text);
    border: 1px solid var(--c-line-strong);
    border-radius: 0;
    font: inherit;
  }
  label:focus-within, summary { color: var(--c-accent); }
  :is(select, input, button, summary):focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  input, progress { accent-color: var(--c-accent); }
  input { cursor: pointer; min-width: 0; }
  input[type=checkbox] { width: 20px; height: 20px; }
  .toggle { min-height: 44px; cursor: pointer; }
  .toggle bdi { margin-inline-start: auto; }
  .quote { background: var(--c-strip); padding: 10px; }
  .quote { border-inline-start: 3px solid var(--c-accent); }
  .metrics { gap: 1px; background: var(--c-line); border: 1px solid var(--c-line); }
  .metrics div { padding: 7px 9px; background: var(--c-bg); }
  dt { font-size: var(--kit-desc-fs); }
  dd { font-weight: 600; }
  dd bdi { font-size: var(--kit-val-fs); font-weight: 700; }
  .quote dd bdi { color: var(--c-accent); }
  .danger { color: var(--c-neg); }
  .positive { color: var(--c-pos); }
  .kit-btn { white-space: normal; min-height: 44px; line-height: 1.5; }
  details, article { border-top: 1px solid var(--c-line); }
  article { padding-top: 8px; }
  summary { cursor: pointer; min-height: 44px; }
  summary::after { content: '+'; font-size: 19px; }
  details[open] > summary::after { content: '−'; }
  details p + p { margin-top: 5px; }
  .movement { padding-inline:8px; }
  .movement summary { min-height:44px; }
  .movement p:last-child { padding-bottom:10px; }
  progress { width: 100%; height: 10px; }
  @container (max-width: 290px) {
    .fields, .metrics { grid-template-columns: minmax(0, 1fr); }
    .pages { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>
