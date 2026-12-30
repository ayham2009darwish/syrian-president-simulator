# Syria simulator | Evidence behind the opening scenario

**الخلاصة** — تتطابق أضرار المحافظات مع تقديرات البنك الدولي بعد التقريب. يبلغ مجموع السكان في إعدادات اللعبة 23,665,853 نسمة. هذا رقم خاص بالمحاكاة، ولا يمثّل تعداداً لعام 2027. ويشمل حساب الدين في اللعبة رصيداً نفطياً منفصلاً عن الدين الظاهر في بند الديون الخارجية.

## What was checked

This review compares the 2027 scenario at `3c51967` with two earlier World Bank publications. **Historical estimates** below were read directly from the linked PDFs. **Model values** describe code, including assumptions that can change with difficulty, events and decisions. **Open questions** refer to research notes whose underlying sources were not independently checked here.

The [previous audit and its original numbered rows](https://github.com/ayham2009darwish/syrian-president-simulator/blob/3c5196725b047e192647d392d3df0e7a53f3c608/FACT_CHECK_REPORT.md) remain available for provenance. Its percentages are withdrawn. Some rows combine multiple claims, and the cited design document and plans are absent from version control. No overall accuracy score is justified.

- **A** — World Bank, [Syria Macro-Fiscal Assessment, June 2025](https://documents1.worldbank.org/curated/en/099844407042516353/pdf/IDU-6adac64c-c9b1-472e-8183-ae600f64fa78.pdf). See the executive summary, budget discussion, section F on debt and the statistical table on printed page 28.
- **B** — World Bank, [The Syrian Conflict: Physical Damage and Reconstruction Assessment (2011–2024)](https://documents1.worldbank.org/curated/en/099102025095540101/pdf/P510947-f30bd5f6-78d5-4712-9f1e-a558b5c8ba75.pdf), executive summary, Tables 1–2.

## 1. Economic benchmarks

| Earlier row | Historical evidence | How to read the game |
| --- | --- | --- |
| 1.1 GDP | A, p. 28 gives nominal GDP of $67.5B in 2011 and an estimated $21.4B in 2024. | [economy.ts](src/lib/engine/economy.ts) adds two half-year flows. It substitutes $10.7B for a missing prior flow and $21.4B for missing real growth history. The historical nominal estimate cannot validate simulated real growth. |
| 1.2 Reconstruction | B estimates $140–345B, with a central estimate of $216B. Infrastructure $82B, residential $75B and other buildings $59B sum to $216B. | Physical replacement costs exclude restoring services. A project that improves electricity hours need not repair the same dollar value of damaged assets. |
| 1.3 Budget | A converts the 2024 annual budget of 35.5 trillion historical SYP to $2.5B. The previous $2.8B upper figure is not the Bank’s conversion. | The opening 42 billion game SYP is a cash balance. Comparing that stock to a year of spending mixes units and periods. |
| 1.5 Exchange rate | A reports 14,800 historical SYP per USD at end-2024. | The model uses 135 official and 162 parallel in game units. At 100 old units per new unit, the historical observation converts to 148. It does not establish a simultaneous pair of rates. |

## 2. Debt and financing

**Historical evidence.** A reports about $27B total debt at end-2024, including $22.3B external. The implied domestic remainder is about $4.7B. These estimates have different coverage and dates from the game.

**Model values.** [Constants](src/lib/engine/constants.ts) split $6.1B of recognized debt into $4.6B and $1.5B. [Public debt](src/lib/engine/public-debt.ts) adds $7B of oil credit and any negative treasury converted at the parallel rate. With positive opening cash the result is **$13.1B**. The $30B informal claim is excluded. Comparing $27B with the $6.1B component alone exaggerates the gap. The simulated overdraft does not capture all historical domestic debt.

| Mechanic | Current implementation | Evidence |
| --- | --- | --- |
| Legacy service | $45M per half-year at full original stock. Scales down with remaining eligible principal. | [legacyDebtCouponUSD](src/lib/engine/financing.ts) |
| Oil service | Separate $25M baseline coupon, subject to balance, rescheduling and repudiation. | [Revenue calculation](src/lib/engine/revenues.ts) |
| New loans | $500M at 2.5%, $400M at 3.5%, $350M at 4% annually. A newly signed $400M loan costs $7M next turn if principal is unchanged. The cash inflow is borrowing. | [Loan terms](src/lib/engine/constants.ts) and [service timing](src/lib/engine/revenues.ts) |
| Concessions | Both options specify 30 years. Tartus renegotiation offers $150M with $55M lost per turn. Phosphate rights offer $300M with $60M lost per turn. | [BASELINE_SOVEREIGN_MORTGAGES](src/lib/engine/constants.ts) |

Treat these terms, concessional facilities and asset sale prices as scenario choices. Neither PDF verifies specific contracts or valuations. See [asset research](notes/facts/confiscated-assets-and-restitution.md) and [concession history](notes/facts/russian-concessions-terminated.md).

## 3. Provincial baseline

The table below compares Table 1 of source B (31 December 2024) with [BASELINE_GOVERNORATES](src/lib/engine/constants.ts). Dollar figures are millions. Delta is game minus published damage. Population is the model field alone.

| Governorate ID | Published damage | Game damage | Delta | Game population |
| --- | ---: | ---: | ---: | ---: |
| aleppo | 30,862 | 30,860 | -2 | 4,749,350 |
| rif_dimashq | 22,296 | 22,300 | +4 | 3,386,173 |
| homs | 10,831 | 10,830 | -1 | 1,500,351 |
| hama | 7,470 | 7,470 | 0 | 1,522,898 |
| raqqa | 6,840 | 6,840 | 0 | 847,132 |
| idlib | 5,959 | 5,960 | +1 | 3,104,168 |
| deir_ez_zor | 5,757 | 5,760 | +3 | 1,200,181 |
| hasakeh | 5,578 | 5,580 | +2 | 1,431,461 |
| damascus | 5,526 | 5,530 | +4 | 1,812,911 |
| daraa | 4,304 | 4,300 | -4 | 1,075,114 |
| latakia | 1,429 | 1,430 | +1 | 1,296,899 |
| quneitra | 499 | 499 | 0 | 149,326 |
| as_suwayda | 464 | 464 | 0 | 650,000 |
| tartus | 383 | 383 | 0 | 939,889 |
| **Sum of rows** | **108,198** | **108,206** | **+8** | **23,665,853** |

Source B prints a national total of **108,197**. Its displayed rows sum to 108,198, consistent with independent rounding. The game is $9M above the printed total and $8M above the row sum. All 14 game values match rounding to $10M for amounts above $1B and retaining the three smaller amounts at $1M precision.

**Source discrepancy.** B, Table 5 (p. 20) assigns $5,578M, $6,840M, $5,959M and $5,757M to Raqqa, Idleb, Deir-ez-Zor and Al-Hasakeh respectively. Table 1 (p. 8) assigns the same amounts differently. We retain Table 1 pending clarification. Matching it cannot settle which allocation is correct.

The former population total of 23,462,346 used 446,493 for As-Suwayda. Substituting 650,000 adds 203,507. The code counts some displacement by origin. Treat the sum as a scenario population pending a consistent residence-based dataset. Do not add host, displaced or returnee counts to it.

To reproduce the input rows from the repository root after installing dependencies, run

```sh
node_modules/.bin/tsx -e "import { BASELINE_GOVERNORATES as g } from './src/lib/engine/constants'; console.table(Object.values(g).map(x => [x.id, x.population, x.unrepairedDamageUSD / 1e6]))"
```

## 4. Open evidence questions

These are leads from the repository’s research notes. The older verification labels should not be carried forward without checking the underlying documents.

| Earlier rows | Finding and next check |
| --- | --- |
| 1.4 [Reserves](notes/facts/partial-fx-reserves.md) | $320M is the base setting. The earlier $320–450M range lacks an identified primary series. Verify date, liquidity and exclusions before quoting import cover. |
| 1.6 [Power](notes/facts/outdated-electricity-grid.md) | The 2,250 MW setting needs a dated operational capacity source. Separate available MW, installed MW and daily hours supplied. |
| 1.7–1.8 [Poverty and expenditure](notes/facts/partial-poverty-and-food-basket.md) | Withdraw the claim that 90% lived below $3/day. Household hardship and individual monetary poverty have different denominators. The [October 2026 Macro Poverty Outlook](https://thedocs.worldbank.org/en/doc/65cf93926fdb3ea23b72f277fc249a72-0500042021/related/mpo-syr.pdf), p. 2, gives 20.9% for 2024 at $3 (2021 PPP), differing from the note’s 21.1%. This URL changes with the edition. |
| 1.9 [Remittances](notes/facts/remittances.md) | Source A, p. 8, attributes an estimate of $8B received by households in 2023 to the central bank. The note’s $1B estimate requires reconciliation by year and coverage. The previous $2.2B informal estimate needs an identifiable year and channel definition. Do not equate gross transfers with central bank receipts. |
| 1.10 [Staffing and wages](notes/facts/civil-service-wage.md) | Base headcount is 1.4M. One monthly wage of 4,050 covers 21.3% of the 19,000 household basket. This ratio alone cannot establish household poverty. |
| 2.1–2.9 [Legal instruments](notes/facts/decrees-13-16-illicit-wealth.md) | The alleged May 2025 founding instrument remains unverified. A decree numbered 13 in 2026 cannot resolve a 2025 attribution. Check [19 and 20](notes/facts/decrees-19-20-transitional-justice.md) and [59, 98, 100 and 101](notes/facts/decrees-59-98-100-101.md) separately by year and issuing authority. |
| 3–5 Provincial risks, trade and events | Population, mine prevalence, fees, commodity shares and event probabilities still need dated sources. [Regional background](notes/facts/suwayda-and-al-lajat.md) does not validate game probabilities. |
| 6–7 Assets and earlier fixes | Obtain dated transaction records for valuations. Reproduce earlier software fixes against the current engine separately from historical verification. |

For future updates, record the source edition, page or table, reference period, units, population covered and engine revision. Keep a model assumption explicitly labelled when no comparable observation exists.

## 5. سجل مصادر الأزمات | 30 كانون الأول 2026

تستخدم [بطاقات اللعبة](src/lib/engine/deck/research-events.ts) سياقاً منشوراً لبناء قرارات افتراضية. اختار المصمم تكاليفها وعتبات ظهورها وآثارها. لا تتنبأ البطاقات بتكرار الوقائع أو مواعيدها.

| البطاقة | الدليل وحدوده |
| --- | --- |
| إثبات الإرث في الغوطة | يشرح المصدر A، ص 8، أثر نقص الوثائق المدنية على حقوق الإرث والسكن. ربط الأزمة بإنجاز المسح العقاري في ريف دمشق اختيار للعبة. |
| تدعيم المساكن في حلب | يعرض المصدر B، ص 22 و25، أضرار السكن وتكاليف مقاومة الزلازل. انتهاء بدل الإيجار بعد دورين نتيجة افتراضية لا تظهر إلا عند تمويله. |
| فائض الظهيرة في القامشلي | تناقش [دراسة IDOS، القسم 5.4، ص 14–15](https://www.idos-research.de/fileadmin/user_upload/pdfs/publikationen/discussion_paper/2026/DP_6.2026.pdf) فاقد الطاقة الشمسية في بعض الأنظمة. تجربة البطاريات محلية ولا تُضاف قدرة الألواح المنفصلة إلى الشبكة الوطنية. |
| توقف ضخ علوك | نقلت [زمان الوصل](https://www.zamanalwsl.net/news/article/180743) في 30 كانون الأول 2026 عن سانا توقف الضخ إثر عطل كهربائي. خبر [سانا عن تجهيزات الصيانة](https://sana.sy/governorates/alhassakeh/2679325/) منفصل ولا يثبت عودة الضخ. |

### مواد للبحث قبل إضافة أحداث أخرى

- تحققت [منصة تأكد](https://www.verify-sy.com/ar/factcheck/rif-dimashq-electricity-meter-settlement) في 17 كانون الأول 2026 من تعميم عدادات ريف دمشق. تبدأ مهلة الأيام العشرة عند تبليغ السكان. يمكن بناء قرار حول ترتيب تركيب العدادات. التعميم لا يثبت انقطاعاً في الحسكة.
- يناقش [تلفزيون سوريا](https://www.syria.tv/ثلاث-مطالبات-وشقة-واحدة-ما-الذي-يستحقه-المهجّرون-من-إعادة-الإعمار؟) حقوق المهجّرين، وتعرض [الوطن](https://alwatan.sy/بوابة-دمشق-استثمار-أم-تنمية؟-الشي/) رأياً حول فرص العمل في مشروع بوابة دمشق. يصلح الرأيان لصياغة خيارات التفاوض. لا يثبتان ملكية شقة بعينها أو عدد الوظائف المحققة.
- تنقل [زمان الوصل](https://www.zamanalwsl.net/news/article/180750) توضيحاً للمصرف المركزي بشأن توثيق تصريف العملات الأجنبية. يجب فصل هذا الإجراء عن استبدال العملة المحلية وعن تقدير انتشار المخالفات.
