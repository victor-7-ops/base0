'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button, Input } from '@/components/staff/ui';

type Staff = { id: string; display_name: string; role: string };
type DayHours = { day_of_week: number; online_open: string | null; online_close: string | null };

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function SettingsForm({
  gcashAccountName,
  gcashAccountNumber,
  gcashQrUrl,
  staff,
  isOwner,
  locationId,
  prepMinutes,
  slotMinutes,
  hours,
  capacityBandId,
  drinksPerSlot,
}: {
  gcashAccountName: string;
  gcashAccountNumber: string;
  gcashQrUrl: string;
  staff: Staff[];
  isOwner: boolean;
  locationId: string | null;
  prepMinutes: number;
  slotMinutes: number;
  hours: DayHours[];
  capacityBandId: string | null;
  drinksPerSlot: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState(gcashAccountName);
  const [number, setNumber] = useState(gcashAccountNumber);
  const [qrUrl, setQrUrl] = useState(gcashQrUrl);
  const [uploading, setUploading] = useState(false);
  const [names, setNames] = useState(
    Object.fromEntries(staff.map((s) => [s.id, s.display_name])),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dayHours, setDayHours] = useState(() =>
    DAYS.map((_, i) => {
      const existing = hours.find((h) => h.day_of_week === i);
      return { online_open: existing?.online_open ?? '', online_close: existing?.online_close ?? '' };
    }),
  );
  const [prep, setPrep] = useState(String(prepMinutes));
  const [slot, setSlot] = useState(String(slotMinutes));
  const [drinks, setDrinks] = useState(String(drinksPerSlot));

  async function uploadQr(file: File) {
    setUploading(true);
    setError(null);
    const path = `qr-${Date.now()}.${file.name.split('.').pop()}`;
    const { error: uploadErr } = await supabase.storage.from('gcash-qr').upload(path, file, {
      upsert: true,
    });
    if (uploadErr) {
      setUploading(false);
      setError(uploadErr.message);
      return;
    }
    const { data } = supabase.storage.from('gcash-qr').getPublicUrl(path);
    const { error: settingsErr } = await supabase
      .from('store_settings')
      .update({ gcash_qr_url: data.publicUrl })
      .eq('id', true);
    setUploading(false);
    if (settingsErr) {
      setError(settingsErr.message);
      return;
    }
    setQrUrl(data.publicUrl);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const { error: settingsErr } = await supabase
      .from('store_settings')
      .update({ gcash_account_name: name.trim() || null, gcash_account_number: number.trim() || null })
      .eq('id', true);
    if (settingsErr) {
      setSaving(false);
      setError(settingsErr.message);
      return;
    }

    if (locationId) {
      const { error: locErr } = await supabase
        .from('locations')
        .update({ prep_minutes: Number(prep), slot_minutes: Number(slot) })
        .eq('id', locationId);
      if (locErr) {
        setSaving(false);
        setError(locErr.message);
        return;
      }

      const { error: hoursErr } = await supabase.from('opening_hours').upsert(
        dayHours.map((h, i) => ({
          location_id: locationId,
          day_of_week: i,
          online_open: h.online_open || null,
          online_close: h.online_close || null,
        })),
      );
      if (hoursErr) {
        setSaving(false);
        setError(hoursErr.message);
        return;
      }

      const { error: capErr } = await supabase.from('capacity_bands').upsert({
        id: capacityBandId ?? undefined,
        location_id: locationId,
        from_time: '00:00',
        to_time: '23:59',
        drinks_per_slot: Number(drinks),
      });
      if (capErr) {
        setSaving(false);
        setError(capErr.message);
        return;
      }
    }

    if (!isOwner) {
      setSaving(false);
      setSaved(true);
      return;
    }

    for (const s of staff) {
      const newName = names[s.id].trim();
      if (newName && newName !== s.display_name) {
        const { error: staffErr } = await supabase
          .from('staff')
          .update({ display_name: newName })
          .eq('id', s.id);
        if (staffErr) {
          setSaving(false);
          setError(staffErr.message);
          return;
        }
      }
    }

    setSaving(false);
    setSaved(true);
  }

  return (
    <main className="max-w-md p-6">
      <h1 className="font-display text-2xl text-staff-ink">Store settings</h1>

      <section className="mt-5 rounded-lg bg-staff-card p-4">
        <h2 className="text-sm font-semibold text-staff-ink">GCash account</h2>
        <p className="mt-1 text-xs text-staff-muted">
          Shown to staff when taking a GCash payment.
        </p>
        <label htmlFor="gcash-name" className="mt-3 block text-xs font-semibold text-staff-muted">
          Account name
        </label>
        <Input
          id="gcash-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Juan Dela Cruz"
          className="mt-1 w-full"
        />
        <label htmlFor="gcash-number" className="mt-3 block text-xs font-semibold text-staff-muted">
          Account number
        </label>
        <Input
          id="gcash-number"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="09XXXXXXXXX"
          className="mt-1 w-full tabular-nums"
        />

        <label htmlFor="gcash-qr-upload" className="mt-3 block text-xs font-semibold text-staff-muted">
          QR code
        </label>
        {qrUrl && (
          <img
            src={qrUrl}
            alt="Current GCash payment QR code"
            className="mt-2 h-40 w-40 rounded-md border border-staff-line object-contain"
          />
        )}
        <input
          id="gcash-qr-upload"
          type="file"
          accept="image/*"
          disabled={uploading}
          onChange={(e) => e.target.files?.[0] && uploadQr(e.target.files[0])}
          className="mt-2 block w-full cursor-pointer text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav disabled:cursor-not-allowed"
        />
        {uploading && (
          <div role="status" className="mt-1 text-xs text-staff-muted">
            Uploading...
          </div>
        )}
      </section>

      <section className="mt-4 rounded-lg bg-staff-card p-4">
        <h2 className="text-sm font-semibold text-staff-ink">Owner / manager names</h2>
        {!isOwner && (
          <p className="mt-1 text-xs text-staff-muted">Only the owner can rename staff.</p>
        )}
        {staff.map((s) => (
          <div key={s.id} className="mt-3">
            <label htmlFor={`staff-name-${s.id}`} className="block text-xs font-semibold text-staff-muted">
              {s.role}
            </label>
            <Input
              id={`staff-name-${s.id}`}
              value={names[s.id]}
              disabled={!isOwner}
              onChange={(e) => setNames((cur) => ({ ...cur, [s.id]: e.target.value }))}
              className="mt-1 w-full"
            />
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-lg bg-staff-card p-4">
        <h2 className="text-sm font-semibold text-staff-ink">Online ordering hours</h2>
        <p className="mt-1 text-xs text-staff-muted">
          Blank a day&apos;s times to take online ordering off that day. Orders stop at the close time.
        </p>
        {DAYS.map((day, i) => (
          <div key={day} className="mt-3 flex items-center gap-2">
            <span className="w-9 text-xs font-semibold text-staff-muted">{day}</span>
            <Input
              type="time"
              aria-label={`${day} online opens`}
              value={dayHours[i].online_open ?? ''}
              onChange={(e) =>
                setDayHours((cur) =>
                  cur.map((h, j) => (j === i ? { ...h, online_open: e.target.value } : h)),
                )
              }
              className="w-full"
            />
            <span className="text-xs text-staff-muted">to</span>
            <Input
              type="time"
              aria-label={`${day} online closes`}
              value={dayHours[i].online_close ?? ''}
              onChange={(e) =>
                setDayHours((cur) =>
                  cur.map((h, j) => (j === i ? { ...h, online_close: e.target.value } : h)),
                )
              }
              className="w-full"
            />
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-lg bg-staff-card p-4">
        <h2 className="text-sm font-semibold text-staff-ink">Prep time and capacity</h2>
        <label htmlFor="prep-minutes" className="mt-3 block text-xs font-semibold text-staff-muted">
          Prep time per drink (minutes)
        </label>
        <Input
          id="prep-minutes"
          type="number"
          min={1}
          value={prep}
          onChange={(e) => setPrep(e.target.value)}
          className="mt-1 w-full tabular-nums"
        />
        <label htmlFor="slot-minutes" className="mt-3 block text-xs font-semibold text-staff-muted">
          Collection slot length (minutes)
        </label>
        <Input
          id="slot-minutes"
          type="number"
          min={1}
          value={slot}
          onChange={(e) => setSlot(e.target.value)}
          className="mt-1 w-full tabular-nums"
        />
        <label htmlFor="drinks-per-slot" className="mt-3 block text-xs font-semibold text-staff-muted">
          Drinks per slot
        </label>
        <Input
          id="drinks-per-slot"
          type="number"
          min={1}
          value={drinks}
          onChange={(e) => setDrinks(e.target.value)}
          className="mt-1 w-full tabular-nums"
        />
      </section>

      <Button disabled={saving} onClick={save} className="mt-4 w-full">
        {saving ? 'Saving...' : 'Save'}
      </Button>
      {saved && (
        <div role="status" className="mt-2 text-xs font-semibold text-staff-good">
          Saved.
        </div>
      )}
      {error && (
        <div role="alert" className="mt-2 text-xs font-semibold text-staff-danger">
          {error}
        </div>
      )}
    </main>
  );
}
