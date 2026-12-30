import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminLocation = { id: string; name: string; kind: string; active: boolean; live_until: string | null };

export async function toggleLocationActive(
  supabase: SupabaseClient,
  locationId: string,
  active: boolean,
): Promise<boolean> {
  const { error } = await supabase.from('locations').update({ active }).eq('id', locationId);
  return !error;
}

export async function addPopupLocation(
  supabase: SupabaseClient,
  args: { name: string; closeTime: string },
): Promise<{ location: AdminLocation | null; error: string | null }> {
  // AUDIT-5 finding 3: `new Date(now.toLocaleString(..., {timeZone}))` parses
  // the Manila-formatted string back in the BROWSER's own timezone, so this
  // was only ever correct on a device already set to Philippine time. Manila
  // has no DST, so a fixed +08:00 offset is exact — build the instant
  // directly from Manila wall-clock parts instead of round-tripping through
  // the browser's local clock.
  const manilaParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(new Date());
  const part = (type: string) => manilaParts.find((p) => p.type === type)!.value;
  const manilaDate = `${part('year')}-${part('month')}-${part('day')}`;
  const manilaTimeNow = `${part('hour')}:${part('minute')}`;
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayOfWeek = WEEKDAYS.indexOf(part('weekday'));
  const liveUntil = new Date(`${manilaDate}T${args.closeTime}:00+08:00`);

  const { data: loc, error: locErr } = await supabase
    .from('locations')
    .insert({
      name: args.name.trim(),
      kind: 'popup',
      active: true,
      live_until: liveUntil.toISOString(),
      pickup_on: true,
    })
    .select('id, name, kind, active, live_until')
    .single();

  if (locErr || !loc) {
    return { location: null, error: locErr?.message ?? 'Could not create popup.' };
  }

  await supabase.from('opening_hours').insert({
    location_id: loc.id,
    day_of_week: dayOfWeek,
    online_open: manilaTimeNow,
    online_close: args.closeTime,
  });

  return { location: loc, error: null };
}
