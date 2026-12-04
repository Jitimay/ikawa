import { spawn } from 'node:child_process';
import { commitment, type Entry } from './model.ts';
import { localDb, mode, update } from './store.ts';

const isReal = () => mode() === 'testnet' || mode() === 'local-gno';
const wire = (entry: Entry) => [entry.commitment, entry.record, entry.previous, entry.kind].join('|');

function settings() {
  const rpc = process.env.GNO_RPC;
  const chain = process.env.GNO_CHAIN_ID;
  const realm = process.env.GNO_REALM;
  if (!rpc || !realm || !/^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)+$/.test(realm) || !chain || (mode() === 'testnet' ? chain === 'gnoland-1' || chain === 'dev' : chain !== 'dev')) {
    throw new Error('Invalid Gno setup');
  }
  return { rpc, realm, chain };
}

async function run(args: string[], password?: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(/* turbopackIgnore: true */ process.env.GNOKEY_BIN || 'gnokey', args, {
      stdio: ['pipe', 'ignore', 'ignore'], timeout: 25000,
      env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG },
    });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error('Gno command failed')));
    child.stdin.end(password === undefined ? undefined : password + '\n');
  });
}

export async function read(entry: Entry) {
  if (!isReal()) {
    const value = localDb().prepare('select value from demo_chain where id = ?').get(entry.id)?.value;
    return typeof value === 'string' ? value : '';
  }
  return query('Read', entry.id);
}

let checkedNetwork: { key: string; expires: number; ready: Promise<void> } | undefined;
async function assertNetwork(rpc: string, chain: string) {
  const key = rpc + '|' + chain;
  if (checkedNetwork?.key === key && checkedNetwork.expires > Date.now()) return checkedNetwork.ready;
  const ready = (async () => {
    const response = await fetch(new URL('/status', rpc), { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    const status = await response.json();
    if (!response.ok || status.result?.node_info?.network !== chain) throw new Error('Wrong Gno network');
  })();
  const check = { key, expires: Date.now() + 60_000, ready };
  checkedNetwork = check;
  try {
    await ready;
  } catch (error) {
    if (checkedNetwork === check) checkedNetwork = undefined;
    throw error;
  }
}

async function query(fn: 'Read' | 'Head', arg: string) {
  if (!/^[a-f0-9]{32}$/.test(arg)) throw new Error('Invalid Gno record ID');
  const { rpc, realm, chain } = settings();
  await assertNetwork(rpc, chain);
  const url = new URL('/abci_query', rpc);
  url.searchParams.set('path', '"vm/qeval"');
  url.searchParams.set('data', '0x' + Buffer.from(realm + '.' + fn + '("' + arg + '")').toString('hex'));
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  const body = await response.json();
  const result = body.result?.response?.ResponseBase;
  if (!response.ok || !result || result.Error || typeof result.Data !== 'string') throw new Error('Gno read unavailable');
  const value = Buffer.from(result.Data, 'base64').toString().trim();
  if (value === "( string)" || value === '("" string)') return "";
  const match = /^\("([0-9a-z|]*)" string\)$/.exec(value);
  if (!match) throw new Error('Unexpected Gno response');
  return match[1];
}

export async function historyVerdict(entries: Entry[]) {
  if (!entries.length || entries.some((entry, i) =>
    entry.record !== entries[0].record || entry.previous !== (entries[i - 1]?.id ?? ''))) return 'failed';
  const statuses = await Promise.all(entries.map(verdict));
  if (statuses.includes('failed')) return 'failed';
  if (statuses.includes('unavailable')) return 'unavailable';
  if (statuses.includes('pending')) return 'pending';
  if (!isReal()) return 'simulated';
  try {
    return await query('Head', entries[0].record) === entries.at(-1)?.id ? 'verified' : 'failed';
  } catch {
    return 'unavailable';
  }
}

async function write(entry: Entry) {
  if (!isReal()) {
    localDb().prepare('insert or ignore into demo_chain values (?, ?, ?, ?)').run(entry.id, wire(entry), entry.record, entry.previous);
    return;
  }
  const { rpc, realm, chain } = settings();
  await assertNetwork(rpc, chain);
  const signer = process.env.GNO_SIGNER;
  if (!signer || process.env.GNO_PASSWORD === undefined) throw new Error('Gno signer missing');
  await run([
    'maketx', 'call', ...(process.env.GNO_HOME ? ['-home', process.env.GNO_HOME] : []), '-remote', rpc, '-chainid', chain, '-broadcast', '-insecure-password-stdin',
    '-pkgpath', realm, '-func', 'Append', '-gas-wanted', process.env.GNO_GAS_WANTED || '3500000',
    '-gas-fee', process.env.GNO_GAS_FEE || '3500000ugnot',
    ...[entry.id, entry.record, entry.previous, entry.kind, entry.commitment].flatMap(value => ['-args', value]),
    signer,
  ], process.env.GNO_PASSWORD);
}

export async function verdict(entry: Entry) {
  if (commitment(entry) !== entry.commitment) return 'failed';
  try {
    const value = await read(entry);
    if (value === wire(entry)) return isReal() ? 'verified' : 'simulated';
    return value || entry.status !== 'pending' ? 'failed' : 'pending';
  } catch {
    return 'unavailable';
  }
}

export async function reconcile(station: string, entries: Entry[], afterWrite?: () => void) {
  for (const entry of entries) {
    if (entry.status === 'verified') continue;
    if (commitment(entry) !== entry.commitment) break;
    let status: Entry['status'] = 'pending';
    try {
      const prior = await read(entry);
      if (!prior) {
        try { await write(entry); } catch { /* The transaction may have committed. */ }
        afterWrite?.();
      }
      const confirmed = prior || await read(entry);
      status = confirmed === wire(entry) ? 'verified' : confirmed ? 'failed' : 'pending';
    } catch {
      break;
    }
    if (status === 'pending') break;
    await update(station, data => {
      const record = data.receipts[entry.record] ?? data.lots[entry.record];
      const stored = record?.events.find(candidate => candidate.id === entry.id);
      if (stored?.commitment === entry.commitment) stored.status = status;
    });
    if (status === 'failed') break;
  }
}
