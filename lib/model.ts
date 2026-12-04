import { createHash, randomBytes } from 'node:crypto';

export const random = (bytes = 16) => randomBytes(bytes).toString('hex');
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const grades = ['A', 'B', 'C'] as const;
export type Role = 'clerk' | 'manager';
export type Actor = { id: string; name: string; role: Role; station: string; sample: boolean };
export type Details = { date: string; grams: number; grade: string };
export type Kind = 'issue' | 'correct' | 'due' | 'paid' | 'lot' | 'milestone';
export type Entry = {
  id: string; record: string; previous: string; kind: Kind; nonce: string;
  at: string; actor: string; actorId: string; data: {
    details?: Details; request?: string; reason?: string; date?: string;
    station?: string; sample?: boolean; reference?: string; milestone?: string; members?: string[];
  }; commitment: string; status: 'pending' | 'verified' | 'failed';
};
export type Review = {
  id: string; note: string; at: string; state: 'open' | 'approved' | 'rejected';
  reason?: string; actor?: string; actorId?: string; resolved?: string;
};
export type Receipt = { id: string; code: string; lookup: string; farmer: string; events: Entry[]; reviews: Review[] };
export type Lot = { id: string; reference: string; members: string[]; events: Entry[] };
export type Station = { name: string; sample: boolean; receipts: Record<string, Receipt>; lots: Record<string, Lot>; requests: Record<string, string> };
export const sampleStation = 'Kibira Hills · Burundi';
export const fixture = { farmer: 'SAMPLE-001', kg: '48', grade: 'A', corrected: '50' };
export const station = (name: string, sample: boolean): Station => ({ name, sample, receipts: {}, lots: {}, requests: {} });
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Bujumbura' }).format(new Date());

export function commitment(entry: Entry) {
  const { details, request, reason, date, reference, milestone, members, station, sample } = entry.data;
  return hash(JSON.stringify([
    'ikawa/v1', entry.record, entry.id, entry.previous, entry.kind, entry.nonce,
    entry.at, entry.actor, entry.actorId, details ? [details.date, details.grams, details.grade] : null,
    request ?? null, reason ?? null, date ?? null, reference ?? null, milestone ?? null, members ?? null, station ?? null, sample ?? null,
  ]));
}

export function append(events: Entry[], record: string, kind: Kind, actor: Actor, data: Entry['data']) {
  const entry: Entry = {
    id: random(), record, previous: events.at(-1)?.id ?? '', kind, nonce: random(32),
    at: new Date().toISOString(), actor: actor.name, actorId: actor.id, data, commitment: '', status: 'pending',
  };
  entry.commitment = commitment(entry);
  events.push(entry);
  return entry;
}

export class InputError extends Error {}
export function requireValue(condition: unknown, message = 'invalid'): asserts condition {
  if (!condition) throw new InputError(message);
}

export function dateValue(value: string) {
  requireValue(/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '2000-01-01' && value <= '2100-12-31');
  const date = new Date(value);
  requireValue(Number.isFinite(+date) && date.toISOString().slice(0, 10) === value);
  return value;
}

export function details(date: string, kg: string, grade: string): Details {
  requireValue(/^\d{1,5}(?:[.,]\d{1,3})?$/.test(kg) && grades.some(value => value === grade));
  const [whole, fraction = ''] = kg.split(/[.,]/);
  const grams = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
  requireValue(grams > 0 && grams <= 20_000_000);
  return { date: dateValue(date), grams, grade };
}

export function current(receipt: Receipt) {
  return receipt.events.filter(event => event.data.details).at(-1)!.data.details!;
}
