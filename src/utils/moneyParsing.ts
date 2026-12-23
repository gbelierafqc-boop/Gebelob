/**
 * Interpreta montos escritos por personas en formato argentino o internacional.
 *
 * "50.000" -> 50000 · "50.000,50" -> 50000.5 · "50,000.50" -> 50000.5
 * "60000.00" -> 60000 · "USD 50 mil" -> 50000 · "1,5 millones" -> 1500000
 *
 * En un rango ("entre 50.000 y 100.000") devuelve el valor más bajo, para no
 * sobreestimar el capital de un interesado.
 */
export function parseMoneyInput(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : 0;
  if (typeof raw !== 'string') return 0;

  const text = raw.toLowerCase().replace(/_/g, ' ').replace(/\u00a0/g, ' ');
  const pattern =
    /(\d{1,3}(?: \d{3})+(?!\d)|\d[\d.,]*)\s*(millones|mill[oó]n|mill|mm|m|mil|k)?(?![a-záéíóúñ])/g;
  const found: Array<{ value: number; multiplier: number }> = [];

  for (const match of text.matchAll(pattern)) {
    const value = parseSeparatedNumber(match[1].replace(/ /g, ''));
    if (value === null) continue;
    found.push({ value, multiplier: unitMultiplier(match[2]) });
  }
  if (found.length === 0) return 0;

  // "50 a 100 mil": la unidad final también aplica al primer número.
  const last = found[found.length - 1];
  const amounts = found.map((item) =>
    item.multiplier === 1 && last.multiplier > 1 && item.value < 1000
      ? item.value * last.multiplier
      : item.value * item.multiplier,
  );
  const positive = amounts.filter((n) => n > 0);
  return positive.length > 0 ? Math.min(...positive) : 0;
}

function unitMultiplier(unit: string | undefined): number {
  if (!unit) return 1;
  return unit === 'mil' || unit === 'k' ? 1_000 : 1_000_000;
}

function parseSeparatedNumber(token: string): number | null {
  const clean = token.replace(/[.,]+$/, '');
  if (!/\d/.test(clean)) return null;

  const lastDot = clean.lastIndexOf('.');
  const lastComma = clean.lastIndexOf(',');
  let normalized: string;

  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    normalized = clean.split(thousands).join('').replace(decimal, '.');
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = clean.split(sep);
    const looksLikeThousands =
      parts.length > 2 || (parts[parts.length - 1].length === 3 && parts[0] !== '0');
    normalized = looksLikeThousands ? parts.join('') : parts.join('.');
  } else {
    normalized = clean;
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
