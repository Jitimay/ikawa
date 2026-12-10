import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { hash, requireValue, type Station } from './model.ts';

export const mode = () => process.env.IKAWA_MODE ?? 'local';
const hosted = () => mode() === 'testnet' || mode() === 'hosted-demo';
export const sampleStationId = (key: string) => (mode() === 'testnet' ? 'sample-onyx-' : 'sample-') + key;
export const isLegacyDemo = (stationId: string) => mode() === 'testnet' && /^sample-[a-f0-9]{32}$/.test(stationId);
type Row = { id: string; version: number; data: Station };

let db: DatabaseSync | undefined;
export function localDb() {
  if (!db) {
    const path = process.env.IKAWA_SQLITE ?? '.data/ikawa.sqlite';
    mkdirSync(dirname(path), { recursive: true });
    db = new DatabaseSync(path);
    db.exec(`pragma journal_mode=WAL; pragma busy_timeout=5000;
      create table if not exists stations (id text primary key, version integer not null, data text not null);
      create table if not exists limits (key text primary key, n integer not null, expires integer not null);
      create table if not exists demo_chain (id text primary key, value text not null, record text not null, previous text not null);
    `);
  }
  return db;
}

export async function supabase(path: string, options: RequestInit = {}, auth?: string) {
  const key = auth ? process.env.SUPABASE_ANON_KEY : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Error('Supabase configuration missing');
  return fetch(new URL(path, process.env.SUPABASE_URL), {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: `Bearer ${auth || key}`, 'Content-Type': 'application/json', ...options.headers },
  });
}

async function rpc<T>(name: string, body: object): Promise<T> {
  const response = await supabase('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(body) });
  if (!response.ok) throw new Error('Station database unavailable');
  return response.json();
}

const parse = (row: { id: string; version: number; data: string } | undefined): Row | undefined =>
  row && { ...row, data: JSON.parse(row.data) };

export async function readStation(id: string) {
  if (hosted()) return (await rpc<Row[]>('ikawa_read', { station_id: id }))[0];
  return parse(localDb().prepare('select * from stations where id = ?').get(id) as Parameters<typeof parse>[0]);
}

export async function createStation(id: string, data: Station) {
  if (hosted()) return rpc<boolean>('ikawa_cas', { station_id: id, expected: -1, snapshot: data });
  return Boolean(localDb().prepare('insert or ignore into stations values (?, 0, ?)').run(id, JSON.stringify(data)).changes);
}

export async function update<T>(id: string, change: (station: Station) => T): Promise<T> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const row = await readStation(id);
    requireValue(row, 'missing');
    const result = change(row.data);
    const saved = hosted()
      ? await rpc<boolean>('ikawa_cas', { station_id: id, expected: row.version, snapshot: row.data })
      : localDb().prepare('update stations set version = version + 1, data = ? where id = ? and version = ?')
        .run(JSON.stringify(row.data), id, row.version).changes;
    if (saved) return result;
  }
  throw new Error('Station busy');
}

export async function locate(field: 'lookup' | 'lot', value: string) {
  if (hosted()) return (await rpc<Row[]>('ikawa_find', { field, needle: value }))[0];
  const sql = field === 'lookup'
    ? "select stations.* from stations, json_each(stations.data, '$.receipts') as receipt where json_extract(receipt.value, '$.lookup') = ? limit 1"
    : "select * from stations where json_type(data, '$.lots.' || ?) = 'object' limit 1";
  return parse(localDb().prepare(sql).get(value) as Parameters<typeof parse>[0]);
}

export async function limit(scope: string, identity: string, max: number, seconds = 900) {
  const now = Math.floor(Date.now() / 1000);
  const expires = Math.floor(now / seconds) * seconds + seconds;
  const key = hash(scope + ':' + identity + ':' + expires);
  if (hosted()) return rpc<boolean>('ikawa_limit', { bucket: key, ceiling: max, expiry: expires });
  localDb().prepare('delete from limits where expires <= ?').run(now);
  const result = localDb().prepare(`insert into limits values (?, 1, ?)
    on conflict(key) do update set n = n + 1 where n < ?`).run(key, expires, max);
  return Boolean(result.changes);
}

export async function readDemoEvent(id: string) {
  if (hosted()) return rpc<string>('ikawa_demo_read', { event_id: id });
  return String(localDb().prepare('select value from demo_chain where id = ?').get(id)?.value ?? '');
}

export async function writeDemoEvent(id: string, value: string, record: string, previous: string) {
  if (mode() === 'hosted-demo') {
    await rpc<boolean>('ikawa_demo_write', { event_id: id, event_value: value });
    return;
  }
  localDb().prepare('insert or ignore into demo_chain values (?, ?, ?, ?)').run(id, value, record, previous);
}
