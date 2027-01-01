/** A turn is six months. The engine clips both estimates at 99, and its
 * monthly estimate has a 0.1 floor even when the closing balance is zero.
 * Never present those sentinels as an exact estimate to the player. */
export function reserveRunway(
  closingUSD: number,
  deltaUSD: number,
  estimatedMonths: number,
  fullTurns?: number,
) {
  const unknown = 'غير متاح';
  const unavailable = { months: unknown, turns: unknown, detail: 'تقدير كفاية الاحتياطي غير متاح.', tone: 'muted' };
  if (!Number.isFinite(closingUSD)) return unavailable;
  if (closingUSD <= 0) {
    return { months: 'نافد', turns: 'نافد', detail: 'لا يتبقّى رصيد في الاحتياطي بنهاية الدور.', tone: 'neg' };
  }
  if (!Number.isFinite(deltaUSD)) return unavailable;
  if (deltaUSD >= 0) {
    const status = deltaUSD > 0 ? 'يرتفع' : 'ثابت';
    return { months: status, turns: status, detail: 'لا استنزاف صافياً للاحتياطي هذا الدور.', tone: 'pos' };
  }
  if (!Number.isFinite(estimatedMonths) || estimatedMonths <= 0) return unavailable;

  // Use the receipt for the displayed duration and warning bands. Check the
  // boundaries against the actual drain so 98.96 months never claims 99+.
  let months = monthCount(estimatedMonths);
  if (estimatedMonths >= 99) {
    months = closingUSD * 6 >= -deltaUSD * 99 ? '99 شهراً فأكثر' : 'نحو 99 شهراً';
  } else if (estimatedMonths <= 0.1 && closingUSD * 6 < -deltaUSD * 0.1) {
    months = 'أقل من 0.1 شهر';
  }
  const turns = fullTurns == null || !Number.isInteger(fullTurns) || fullTurns < 0 ? unknown
    : fullTurns === 0 ? 'أقل من دور'
    : fullTurns === 1 ? 'دور واحد'
    : fullTurns === 2 ? 'دوران'
    : fullTurns <= 10 ? `${fullTurns} أدوار`
    : fullTurns >= 99 ? '99 دوراً فأكثر'
    : `${fullTurns} دوراً`;
  return {
    months, turns,
    detail: `المدّة المتبقّية بمعدّل الاستنزاف الصافي الحالي هي ${months}.`,
    tone: estimatedMonths <= 3 ? 'neg' : estimatedMonths <= 6 ? 'accent' : 'pos',
  };
}

export function monthCount(months: number) {
  const n = Number(months.toFixed(1));
  if (n === 1) return 'شهر واحد';
  if (n === 2) return 'شهران';
  if (!Number.isInteger(n)) return `${n} شهر`;
  return n <= 10 ? `${n} أشهر` : `${n} شهراً`;
}
