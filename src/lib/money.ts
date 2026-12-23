/**
 * Money is integer centavos. Everywhere. Always.
 *
 * This file exists so that rule has one place to live. If you find yourself
 * writing `price / 100` anywhere else in the codebase, use these instead —
 * the point is not convenience, it is that a float never gets created.
 *
 * Why it matters here specifically: the day close compares what the system
 * recorded against what is in the drawer. A half-centavo of float drift turns
 * a clean reconciliation into a variance nobody can explain, and the staff
 * stop trusting the screen.
 */

/** A whole number of centavos. ₱95.00 is 9500. */
export type Centavos = number;

const PESO = '\u20B1';

export function isCentavos(n: unknown): n is Centavos {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

/** Throws rather than silently rounding. Call it at every boundary. */
export function assertCentavos(n: unknown, where: string): Centavos {
  if (!isCentavos(n)) {
    throw new Error(
      `${where}: expected an integer number of centavos, got ${JSON.stringify(n)}`,
    );
  }
  return n;
}

/** 9500 → "₱95" · 9550 → "₱95.50" — trailing .00 dropped, as the menu prints it. */
export function formatPeso(c: Centavos, opts?: { alwaysCents?: boolean }): string {
  assertCentavos(c, 'formatPeso');
  const neg = c < 0;
  const abs = Math.abs(c);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const body =
    cents === 0 && !opts?.alwaysCents
      ? whole.toLocaleString('en-PH')
      : `${whole.toLocaleString('en-PH')}.${String(cents).padStart(2, '0')}`;
  return `${neg ? '-' : ''}${PESO}${body}`;
}

/**
 * Parse what a person typed into a cash or GCash field.
 * Accepts "95", "95.5", "₱95.50", "1,840". Rejects anything else — a bad
 * amount at the day close should stop the close, not become a zero.
 */
export function parsePeso(input: string): Centavos | null {
  const cleaned = input.trim().replace(/[₱\s,]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const neg = cleaned.startsWith('-');
  const [w, f = ''] = cleaned.replace('-', '').split('.');
  const c = Number(w) * 100 + Number(f.padEnd(2, '0'));
  return neg ? -c : c;
}

export function sum(values: readonly Centavos[]): Centavos {
  return values.reduce<Centavos>((t, v) => t + assertCentavos(v, 'sum'), 0);
}

/** Line total for a quantity of something, add-ons already included in unit. */
export function lineTotal(unit: Centavos, quantity: number): Centavos {
  assertCentavos(unit, 'lineTotal unit');
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error(`lineTotal: quantity must be a positive integer, got ${quantity}`);
  }
  return unit * quantity;
}

/**
 * Day-close variance: counted minus recorded.
 * Negative means short — money the system expected and the drawer does not
 * have. That is the number the owner cares about, so it is never hidden
 * behind an absolute value.
 */
export function variance(recorded: Centavos, counted: Centavos): Centavos {
  return assertCentavos(counted, 'variance counted') - assertCentavos(recorded, 'variance recorded');
}

/** Margin as a whole percent. Returns null when cost is unknown. */
export function marginPercent(price: Centavos, cost: Centavos | null): number | null {
  if (cost === null) return null;
  assertCentavos(price, 'marginPercent price');
  assertCentavos(cost, 'marginPercent cost');
  if (price <= 0) return null;
  return Math.round(((price - cost) / price) * 100);
}
