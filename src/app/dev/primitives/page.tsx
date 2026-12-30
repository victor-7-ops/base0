// Phase 8 Milestone 1: every shared primitive, both palettes, in one place
// to check before any real screen adopts them. Remove or gate before go-live
// (BUILD-PHASE-8.md Milestone 1 acceptance / Milestone 10 cleanup).
'use client';
import * as Staff from '@/components/staff/ui';
import * as Shop from '@/components/shop/ui';

export default function PrimitivesPage() {
  return (
    <main className="min-h-screen space-y-12 p-8">
      <section className="space-y-4 rounded-lg bg-staff-page p-6">
        <h2 className="font-display text-2xl text-staff-ink">Staff (light)</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Staff.Button variant="primary">Primary</Staff.Button>
          <Staff.Button variant="good">Good</Staff.Button>
          <Staff.Button variant="danger">Danger</Staff.Button>
          <Staff.Button variant="gcash">GCash</Staff.Button>
          <Staff.Button variant="outline">Outline</Staff.Button>
          <Staff.Button variant="navOutline">Nav outline</Staff.Button>
          <Staff.Button variant="primary" disabled>
            Disabled
          </Staff.Button>
        </div>
        <Staff.Input placeholder="Input" className="max-w-xs" />
        <Staff.Card className="max-w-xs">Card content</Staff.Card>
        <Staff.LoadingState />
        <Staff.EmptyState message="No open orders." />
        <Staff.ErrorState message="Something went wrong." onRetry={() => {}} />
      </section>

      <section className="space-y-4 rounded-lg bg-shop-page p-6">
        <h2 className="font-display text-2xl text-shop-ink">Shop (dark)</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Shop.Button variant="primary">Primary</Shop.Button>
          <Shop.Button variant="outline">Outline</Shop.Button>
          <Shop.Button variant="danger">Danger</Shop.Button>
          <Shop.Button variant="primary" disabled>
            Disabled
          </Shop.Button>
        </div>
        <Shop.Input placeholder="Input" className="max-w-xs" />
        <Shop.Card className="max-w-xs">Card content</Shop.Card>
        <Shop.LoadingState />
        <Shop.EmptyState message="Tap a drink to add it." />
        <Shop.ErrorState message="Something went wrong." onRetry={() => {}} />
      </section>
    </main>
  );
}
