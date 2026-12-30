import { useEffect } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { QueueOrder } from '@/app/admin/QueueBoard';

const VISIBLE: QueueOrder['status'][] = ['placed', 'accepted', 'preparing', 'ready'];

export function useOrdersRealtime(
  supabase: SupabaseClient,
  setOrders: (fn: (current: QueueOrder[]) => QueueOrder[]) => void,
) {
  useEffect(() => {
    const channel = supabase
      .channel('orders-queue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        (payload) => {
          setOrders((current) => {
            if (payload.eventType === 'DELETE') {
              const old = payload.old as { id: string };
              return current.filter((o) => o.id !== old.id);
            }
            const row = payload.new as QueueOrder;
            if (!VISIBLE.includes(row.status)) {
              return current.filter((o) => o.id !== row.id);
            }
            const exists = current.some((o) => o.id === row.id);
            return exists
              ? current.map((o) => (o.id === row.id ? row : o))
              : [...current, row];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, setOrders]);
}
