'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button, Card, Input } from '@/components/staff/ui';

type Location = { id: string; name: string; kind: string; active: boolean; live_until: string | null };

export default function LocationsPanel({ locations: initial }: { locations: Location[] }) {
  const supabase = createClient();
  const [locations, setLocations] = useState(initial);
  const [name, setName] = useState('');
  const [closeTime, setCloseTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function toggleActive(loc: Location) {
    const { error } = await supabase.from('locations').update({ active: !loc.active }).eq('id', loc.id);
    if (!error) {
      setLocations((cur) => cur.map((l) => (l.id === loc.id ? { ...l, active: !l.active } : l)));
    }
  }

  async function addPopup() {
    if (!name.trim() || !closeTime) {
      setError('Name and close time required.');
      return;
    }
    setSaving(true);
    setError('');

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
    const liveUntil = new Date(`${manilaDate}T${closeTime}:00+08:00`);

    const { data: loc, error: locErr } = await supabase
      .from('locations')
      .insert({
        name: name.trim(),
        kind: 'popup',
        active: true,
        live_until: liveUntil.toISOString(),
        pickup_on: true,
      })
      .select('id, name, kind, active, live_until')
      .single();

    if (locErr || !loc) {
      setError(locErr?.message ?? 'Could not create popup.');
      setSaving(false);
      return;
    }

    await supabase.from('opening_hours').insert({
      location_id: loc.id,
      day_of_week: dayOfWeek,
      online_open: manilaTimeNow,
      online_close: closeTime,
    });

    setLocations((cur) => [...cur, loc]);
    setName('');
    setCloseTime('');
    setSaving(false);
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-lg font-semibold">Locations</h1>
      <p className="mt-1 text-sm text-staff-muted">
        The shop, plus any pop-up that is live today. A pop-up stops taking orders on its own at its
        close time.
      </p>

      <div className="mt-5 flex flex-col gap-3">
        {locations.map((loc) => (
          <Card key={loc.id} className="flex items-center justify-between gap-3 p-4">
            <div>
              <div className="font-semibold">{loc.name}</div>
              <div className="text-xs text-staff-muted">
                {loc.kind === 'shop' ? 'Shop · permanent' : 'Pop-up'}
                {loc.live_until && ` · live until ${new Date(loc.live_until).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })}`}
              </div>
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={loc.active}
                onChange={() => toggleActive(loc)}
                className="h-[18px] w-[18px] accent-[#2E7D4F]"
              />
              On
            </label>
          </Card>
        ))}
      </div>

      <Card className="mt-6 flex flex-col gap-3 p-4">
        <div className="font-semibold">Add pop-up</div>
        <Input placeholder="e.g. SWU-PHINMA Scholars Fest" value={name} onChange={(e) => setName(e.target.value)} />
        <div>
          <label htmlFor="close" className="mb-1 block text-sm font-semibold">
            Orders close at
          </label>
          <Input id="close" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-staff-danger">
            {error}
          </p>
        )}
        <Button onClick={addPopup} disabled={saving}>
          {saving ? 'Adding…' : 'Add pop-up'}
        </Button>
      </Card>
    </main>
  );
}
