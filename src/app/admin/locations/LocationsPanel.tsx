'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toggleLocationActive, addPopupLocation, type AdminLocation } from '@/lib/actions/locations';
import { Button, Card, Input } from '@/components/staff/ui';

export default function LocationsPanel({ locations: initial }: { locations: AdminLocation[] }) {
  const supabase = createClient();
  const [locations, setLocations] = useState(initial);
  const [name, setName] = useState('');
  const [closeTime, setCloseTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function toggleActive(loc: AdminLocation) {
    const ok = await toggleLocationActive(supabase, loc.id, !loc.active);
    if (ok) {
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

    const { location, error: addError } = await addPopupLocation(supabase, { name, closeTime });

    if (addError || !location) {
      setError(addError ?? 'Could not create popup.');
      setSaving(false);
      return;
    }

    setLocations((cur) => [...cur, location]);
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
