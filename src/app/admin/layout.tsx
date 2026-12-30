'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const NAV = [
  { href: '/admin', label: 'Queue' },
  { href: '/admin/stuck', label: 'Stuck orders' },
  { href: '/admin/payments', label: 'Payments' },
  { href: '/admin/void', label: 'Void' },
  { href: '/admin/manual', label: 'Manual order' },
  { href: '/admin/loyalty', label: 'Loyalty' },
  { href: '/admin/menu', label: 'Menu' },
  { href: '/admin/inventory', label: 'Inventory' },
  { href: '/admin/recipes', label: 'Recipes' },
  { href: '/admin/close', label: 'End of day' },
  { href: '/admin/locations', label: 'Locations' },
  { href: '/admin/settings', label: 'Settings' },
];

/**
 * Staff surface. Light on purpose — used in daylight, and a GCash receipt
 * reads better on a pale background.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [lowStock, setLowStock] = useState(0);

  useEffect(() => {
    if (pathname === '/admin/login') return;
    const supabase = createClient();
    supabase
      .from('stock_items')
      .select('on_hand, par_level, tracking')
      .eq('archived', false)
      .neq('tracking', 'untracked')
      .then(({ data }) => {
        const count = (data ?? []).filter(
          (i) => i.on_hand <= 0 || (i.par_level !== null && i.on_hand < i.par_level),
        ).length;
        setLowStock(count);
      });
  }, [pathname]);

  if (pathname === '/admin/login') return <>{children}</>;

  return (
    <div className="flex min-h-screen bg-staff-page text-staff-ink">
      <nav className="w-60 shrink-0 bg-staff-nav p-4 text-[#CDDDD8]">
        <div className="px-2 py-1">
          <div className="font-semibold text-[#F7EEDC]">Base 0 admin</div>
          <div className="text-xs text-[#9FBAB0]">20 Lemon St.</div>
        </div>
        <ul className="mt-6 space-y-1 text-sm">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center rounded-md px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7EEDC] ${
                    active ? 'bg-[#0F2D2C] font-semibold text-[#F7EEDC]' : 'hover:bg-[#0F2D2C]/60'
                  }`}
                >
                  {item.label}
                  {item.href === '/admin/inventory' && lowStock > 0 && (
                    <span className="ml-auto rounded-full bg-staff-danger px-2 py-0.5 text-xs font-semibold text-white">
                      {lowStock}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
