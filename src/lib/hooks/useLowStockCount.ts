import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function useLowStockCount(enabled: boolean): number {
  const [lowStock, setLowStock] = useState(0);

  useEffect(() => {
    if (!enabled) return;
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
  }, [enabled]);

  return lowStock;
}
