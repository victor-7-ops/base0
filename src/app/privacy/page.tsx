import Link from 'next/link';

/**
 * Phase 5 Task 10d: checkout collects a name and (optional) mobile number,
 * and a GCash receipt screenshot can be collected for payment verification.
 * Data Privacy Act requires a notice saying what, why, how long, and how to
 * ask for deletion. Not legal advice -- Victor should review before go-live.
 */
export default function PrivacyPage() {
  return (
    <main className="flex min-h-screen flex-col gap-5 bg-shop-page px-5 py-8 text-shop-ink">
      <Link href="/menu" className="text-sm font-semibold text-gold">
        ← Menu
      </Link>

      <h1 className="font-display text-2xl font-semibold text-[#F4EDE1]">Privacy notice</h1>

      <section className="flex flex-col gap-2 rounded-lg border border-shop-line bg-shop-card p-4">
        <h2 className="text-sm font-semibold text-gold">What we collect</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-shop-muted">
          <li>Your name, when you place an online order — so we know whose order it is.</li>
          <li>
            Your mobile number, only if you give it — it is never required, and is used only for
            the loyalty stamp program.
          </li>
          <li>
            A screenshot of your GCash receipt, if you pay online — used only to verify the
            payment matches your order.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-shop-line bg-shop-card p-4">
        <h2 className="text-sm font-semibold text-gold">How long we keep it</h2>
        <p className="text-sm leading-relaxed text-shop-muted">
          Order and payment records are kept as part of our normal sales records. Receipt
          screenshots are kept for 90 days, long enough to resolve a payment dispute, then
          deleted.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-shop-line bg-shop-card p-4">
        <h2 className="text-sm font-semibold text-gold">Who sees it</h2>
        <p className="text-sm leading-relaxed text-shop-muted">
          Only Base 0 staff, to prepare and verify your order. We don&rsquo;t sell or share your
          information with anyone else.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-shop-line bg-shop-card p-4">
        <h2 className="text-sm font-semibold text-gold">Your choices</h2>
        <p className="text-sm leading-relaxed text-shop-muted">
          Giving your mobile number is always optional — your order works without it, you just
          won&rsquo;t collect a loyalty stamp. To ask what we hold about you, or to have it
          deleted, visit the counter or message us directly.
        </p>
      </section>
    </main>
  );
}
