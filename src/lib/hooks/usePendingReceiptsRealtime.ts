import { useEffect } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PendingReceipt } from '@/app/admin/QueueBoard';

export function usePendingReceiptsRealtime(
  supabase: SupabaseClient,
  setReceipts: (fn: (current: PendingReceipt[]) => PendingReceipt[]) => void,
) {
  useEffect(() => {
    const channel = supabase
      .channel('payments-queue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payments' },
        (payload) => {
          setReceipts((current) => {
            if (payload.eventType === 'DELETE') {
              const old = payload.old as { id: string };
              return current.filter((r) => r.id !== old.id);
            }
            const row = payload.new as PendingReceipt & { state: string; method: string };
            if (row.state !== 'pending' || row.method !== 'gcash_receipt') {
              return current.filter((r) => r.id !== row.id);
            }
            const exists = current.some((r) => r.id === row.id);
            return exists ? current.map((r) => (r.id === row.id ? row : r)) : [...current, row];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, setReceipts]);
}
