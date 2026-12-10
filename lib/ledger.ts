import { append, details, dateValue, hash, random, requireValue, type Actor, type Receipt, type Station } from './model.ts';
import { isLegacyDemo, locate, update } from './store.ts';
import { reconcile } from './chain.ts';

function receipt(data: Station, id: string) {
  const result = data.receipts[id];
  requireValue(result, 'missing');
  return result;
}

export async function lookup(code: string) {
  if (!/^[a-f0-9]{32}$/.test(code)) return;
  const lookup = hash(code);
  const row = await locate('lookup', lookup);
  const receipt = row && Object.values(row.data.receipts).find(record => record.lookup === lookup);
  if (row && receipt) return { row, receipt };
}

export async function issue(actor: Actor, request: string, farmer: string, date: string, kg: string, grade: string) {
  requireValue(/^[a-f0-9]{32}$/.test(request) && farmer.length > 0 && farmer.length <= 80);
  const fields = details(date, kg, grade);
  const result = await update(actor.station, data => {
    const key = actor.id + ':' + request;
    const existing = data.requests[key];
    if (existing) return receipt(data, existing);
    const code = random();
    const record: Receipt = { id: random(), code, lookup: hash(code), farmer, events: [], reviews: [] };
    append(record.events, record.id, 'issue', actor, { details: fields, station: data.name, sample: data.sample });
    data.receipts[record.id] = record;
    data.requests[key] = record.id;
    return record;
  });
  await reconcile(actor.station, result.events);
  return result.id;
}

export async function dispute(code: string, note: string) {
  requireValue(note.length > 0 && note.length <= 600);
  const found = await lookup(code);
  requireValue(found, 'missing');
  requireValue(!isLegacyDemo(found.row.id), 'forbidden');
  return update(found.row.id, data => {
    const record = receipt(data, found.receipt.id);
    if (record.reviews.some(review => review.state === 'open')) return;
    requireValue(record.reviews.length < 5, 'limited');
    record.reviews.push({ id: random(), note, state: 'open', at: new Date().toISOString() });
  });
}

export async function resolve(actor: Actor, id: string, reviewId: string, decision: string, reason: string, date: string, kg: string, grade: string) {
  requireValue(actor.role === 'manager', 'forbidden');
  requireValue(['approve', 'reject'].includes(decision) && reason.length > 0 && reason.length <= 400);
  const correction = decision === 'approve' ? details(date, kg, grade) : undefined;
  const events = await update(actor.station, data => {
    const record = receipt(data, id);
    const review = record.reviews.find(item => item.id === reviewId);
    requireValue(review, 'missing');
    if (review.state !== 'open') return record.events;
    Object.assign(review, { state: correction ? 'approved' : 'rejected', reason, actor: actor.name, actorId: actor.id, resolved: new Date().toISOString() });
    if (correction) append(record.events, id, 'correct', actor, { details: correction, request: reviewId, reason });
    return record.events;
  });
  await reconcile(actor.station, events);
}

export async function payment(actor: Actor, id: string, kind: string, date: string, reference: string) {
  requireValue((kind === 'due' || kind === 'paid') && reference.length <= 120);
  dateValue(date);
  const events = await update(actor.station, data => {
    const record = receipt(data, id);
    const previous = record.events.filter(event => event.kind === 'due' || event.kind === 'paid').at(-1);
    if (previous?.kind === kind && previous.data.date === date && (previous.data.reference ?? '') === reference) return record.events;
    requireValue(previous?.kind !== 'paid' || kind === 'paid');
    append(record.events, id, kind, actor, { date, reference });
    return record.events;
  });
  await reconcile(actor.station, events);
}

export async function createLot(actor: Actor, members: string[], reference: string) {
  requireValue(members.length > 0 && members.length <= 100 && new Set(members).size === members.length);
  requireValue(/^[A-Za-z0-9-]{2,32}$/.test(reference));
  const lot = await update(actor.station, data => {
    const lots = Object.values(data.lots);
    const existing = lots.find(lot => lot.reference === reference);
    if (existing && existing.members.length === members.length && members.every(member => existing.members.includes(member))) return existing;
    requireValue(!existing);
    const assigned = new Set(lots.flatMap(lot => lot.members));
    requireValue(members.every(id => data.receipts[id]?.events.at(-1)?.status === 'verified' && !assigned.has(id)));
    const lot = { id: random(), reference, members: [...members].sort(), events: [] };
    append(lot.events, lot.id, 'lot', actor, { reference, members: lot.members, station: data.name, sample: data.sample });
    data.lots[lot.id] = lot;
    return lot;
  });
  await reconcile(actor.station, lot.events);
  return lot.id;
}

export const milestones = ['washed', 'drying', 'ready'] as const;
export async function addMilestone(actor: Actor, id: string, milestone: string, date: string) {
  requireValue(milestones.some(value => value === milestone));
  dateValue(date);
  const events = await update(actor.station, data => {
    const lot = data.lots[id];
    requireValue(lot, 'missing');
    if (lot.events.some(event => event.data.milestone === milestone && event.data.date === date)) return lot.events;
    append(lot.events, id, 'milestone', actor, { milestone, date });
    return lot.events;
  });
  await reconcile(actor.station, events);
}
