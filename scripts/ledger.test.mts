import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { append, current, details, random, station, type Actor, type Receipt } from '../lib/model.ts';
import { createStation, localDb, readStation, update } from '../lib/store.ts';
import { createLot, dispute, issue, lookup, payment, resolve } from '../lib/ledger.ts';
import { reconcile, verdict } from '../lib/chain.ts';

const folder = mkdtempSync(join(tmpdir(), 'ikawa-test-'));
process.env.IKAWA_MODE = 'local';
process.env.IKAWA_SQLITE = join(folder, 'test.sqlite');
after(() => { localDb().close(); rmSync(folder, { recursive: true }); });
const date = '2026-12-03';
const clerk: Actor = { id: 'c', name: 'Clerk', role: 'clerk', station: 'a', sample: true };
const manager: Actor = { ...clerk, id: 'm', role: 'manager', name: 'Manager' };
const other: Actor = { ...clerk, station: 'b', role: 'manager' };

test('intake, duplicate requests, station scope, review, payment, and lot membership', async () => {
  await createStation('a', station('A', true));
  await createStation('b', station('B', true));
  const request = random();
  const [id, repeated] = await Promise.all([
    issue(clerk, request, 'PRIVATE-FARMER', date, '48', 'A'),
    issue(clerk, request, 'PRIVATE-FARMER', date, '48', 'A'),
  ]);
  assert.equal(id, repeated);
  const record = (await readStation('a'))!.data.receipts[id];
  assert.notEqual(record.code, id);
  assert.equal((await lookup(record.code))?.receipt.id, id);
  await Promise.all([dispute(record.code, 'PRIVATE-NOTE'), dispute(record.code, 'second review')]);
  const reviews = (await lookup(record.code))!.receipt.reviews;
  assert.equal(reviews.length, 1);
  const review = reviews[0].id;
  await assert.rejects(resolve(clerk, id, review, 'approve', 'Reason', date, '50', 'A'), /forbidden/);
  await assert.rejects(resolve(other, id, review, 'approve', 'Reason', date, '50', 'A'), /missing/);
  await Promise.all([
    resolve(manager, id, review, 'approve', 'Reweighed', date, '50', 'A'),
    resolve(manager, id, review, 'reject', 'Late decision', date, '', ''),
    resolve(manager, id, review, 'approve', 'Reweighed', date, '50', 'A'),
  ]);
  const corrected = (await lookup(record.code))!.receipt;
  assert.deepEqual(corrected.events.map(event => event.data.details?.grams), [48000, 50000]);
  assert.equal(current(corrected).grams, 50000);
  assert.equal(corrected.events[1].actor, 'Manager');
  assert.equal(await verdict(corrected.events[1]), 'simulated');
  corrected.events[1].data.details!.grams++;
  assert.equal(await verdict(corrected.events[1]), 'failed');
  await assert.rejects(payment(other, id, 'paid', date, ''), /missing/);
  await payment(clerk, id, 'due', date, '');
  await Promise.all([payment(clerk, id, 'paid', date, 'PRIVATE-PAYMENT'), payment(clerk, id, 'paid', date, 'PRIVATE-PAYMENT')]);
  assert.deepEqual((await lookup(record.code))!.receipt.events.map(event => event.kind), ['issue', 'correct', 'due', 'paid']);
  await assert.rejects(createLot(other, [id], 'LOT-1'), /invalid/);
  await assert.rejects(createLot(clerk, [id, id], 'LOT-1'), /invalid/);
  const lot = await createLot(clerk, [id], 'LOT-1');
  assert.equal(await createLot(clerk, [id], 'LOT-1'), lot);
  await assert.rejects(createLot(clerk, [id], 'LOT-2'), /invalid/);
});

test('interrupted write recovers its existing chain event', async () => {
  await createStation('recovery', station('Recovery', true));
  const record: Receipt = { id: random(), code: random(), lookup: random(), farmer: 'sample', events: [], reviews: [] };
  const entry = append(record.events, record.id, 'issue', clerk, { details: details(date, '48', 'A') });
  await update('recovery', data => { data.receipts[record.id] = record; });
  let writes = 0;
  await reconcile('recovery', record.events, () => { writes++; throw new Error('interrupted'); });
  assert.equal((await readStation('recovery'))?.data.receipts[record.id].events[0].status, 'pending');
  assert.equal(await verdict(entry), 'simulated');
  await reconcile('recovery', record.events, () => { writes++; });
  assert.equal(writes, 1);
  assert.equal((await readStation('recovery'))?.data.receipts[record.id].events[0].status, 'verified');
});

test('validates integer grams and calendar dates', () => {
  assert.equal(details(date, '48,125', 'A').grams, 48125);
  for (const weight of ['0', '-1', '1e3', '48.0001', '20000.001']) {
    assert.throws(() => details(date, weight, 'A'));
  }
  assert.throws(() => details('2026-02-29', '48', 'A'));
});
