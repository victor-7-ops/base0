import Link from 'next/link';

/**
 * Placeholder. In Phase 2 this becomes the customer homepage
 * (design board: Home). For now it is a signpost for the two
 * surfaces Phase 1 builds.
 */
export default function Page() {
  return (
    <main className="min-h-screen bg-shop-page text-shop-ink flex items-center">
      <div className="mx-auto max-w-xl px-8 py-16">
        <p className="text-sm tracking-widest uppercase text-gold">Base 0</p>
        <h1 className="font-display text-5xl mt-3 leading-tight">
          Specialty coffee
          <br />
          on Lemon St.
        </h1>
        <p className="mt-6 text-shop-muted leading-relaxed">
          The customer site is Phase 2. Phase 1 builds the counter tablet and the
          staff queue.
        </p>
        <div className="mt-8 flex gap-3">
          <Link
            href="/kiosk"
            className="rounded-lg bg-gold px-5 py-3 font-medium text-gold-on"
          >
            Counter tablet
          </Link>
          <Link
            href="/admin"
            className="rounded-lg border border-shop-line px-5 py-3 font-medium"
          >
            Staff admin
          </Link>
        </div>
      </div>
    </main>
  );
}
