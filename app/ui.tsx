import Link from 'next/link';
import QRCode from 'qrcode';
import type { Key, T } from '../lib/copy';
import { grades, today, type Details, type Entry } from '../lib/model';
import { historyVerdict, verdict } from '../lib/chain';

export type Query = { searchParams: Promise<{ notice?: string }> };
export type ById = Query & { params: Promise<{ id: string }> };

export function Notice({ notice, t }: { notice?: string; t: T }) {
  const codes = ['requested', 'saved', 'invalid', 'missing', 'forbidden', 'limited', 'unavailable', 'credentials'] as const;
  const key = codes.find(item => item === notice);
  return key ? <p className="notice no-print" role="status">{t(key)}</p> : null;
}

export function DateField({ t, label = 'date', date = today() }: { t: T; label?: Key; date?: string }) {
  return <label>{t(label)}<input type="date" name="date" defaultValue={date} min="2000-01-01" max="2100-12-31" required /></label>;
}

export function DeliveryFields({ t, entry, kg }: { t: T; entry?: Details; kg?: string }) {
  return <div className="fields">
    <DateField t={t} label="deliveryDate" date={entry?.date} />
    <label>{t('kg')}<input name="kg" inputMode="decimal" pattern="[0-9]{1,5}([.,][0-9]{1,3})?"
      defaultValue={kg ?? (entry && String(entry.grams / 1000))} required /></label>
    <label>{t('grade')}<select name="grade" defaultValue={entry?.grade}>{grades.map(grade => <option key={grade}>{grade}</option>)}</select></label>
  </div>;
}

export async function Verification({ entries, t, single = false }: { entries: Entry[]; t: T; single?: boolean }) {
  const status = single && entries.length === 1 ? await verdict(entries[0]) : await historyVerdict(entries);
  return <span className="status" data-status={status} role="status">{t(status)}</span>;
}

export function origin() {
  return process.env.IKAWA_ORIGIN || 'http://localhost:3000';
}

export async function QR({ url, label }: { url: string; label: string }) {
  const src = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', width: 156, margin: 3 });
  // Embedded QR contains a receipt capability. No external image service is used.
  // eslint-disable-next-line @next/next/no-img-element
  return <img width={156} height={156} className="qr" src={src} alt={label} />;
}

export function StaffNav({ t, manager }: { t: T; manager: boolean }) {
  return <nav className="subnav no-print"><Link href="/station">{t('station')}</Link>
    {manager && <Link href="/manager">{t('manager')}</Link>}
  </nav>;
}
