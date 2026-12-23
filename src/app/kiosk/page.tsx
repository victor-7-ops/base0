import { formatPeso } from '@/lib/money';

/**
 * Task 3 in BUILD-PHASE-1.md. Design board: Kiosk, KioskDone.
 *
 * Not built yet — this is the shell so the route and the palette exist.
 * Build the real thing from the board: category rail, drink grid with photos,
 * running order on the right, optional loyalty strip at the bottom that never
 * blocks sending.
 */
export default function KioskPage() {
  return (
    <main className="kiosk-surface min-h-screen bg-shop-page text-shop-ink p-12">
      <h1 className="font-display text-4xl">Counter tablet</h1>
      <p className="mt-3 text-shop-muted">
        Not built yet — task 3. Sample price formatting: {formatPeso(9500)}.
      </p>
    </main>
  );
}
