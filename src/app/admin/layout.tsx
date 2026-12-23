/**
 * Staff surface. Light on purpose — used in daylight, and a GCash receipt
 * reads better on a pale background.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-staff-page text-staff-ink flex">
      <nav className="w-60 shrink-0 bg-staff-nav p-4 text-[#CDDDD8]">
        <div className="px-2 py-1">
          <div className="font-semibold text-[#F7EEDC]">Base 0 admin</div>
          <div className="text-xs text-[#9FBAB0]">20 Lemon St.</div>
        </div>
        <ul className="mt-6 space-y-1 text-sm">
          {['Queue', 'Payments', 'End of day', 'Menu', 'Settings'].map((item) => (
            <li key={item} className="rounded-md px-3 py-2">
              {item}
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
