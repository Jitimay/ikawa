import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitment, type Entry } from './model.ts';
import { mode, readDemoEvent, update, writeDemoEvent } from './store.ts';

export const chainEnabled = () => mode() === 'testnet' || mode() === 'local-gno';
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

export function onyxCommitmentUrl(eventId: string) {
  if (mode() !== 'testnet' || process.env.GNO_CHAIN_ID !== 'onyx-1' || !/^[a-f0-9]{32}$/.test(eventId)) return;
  const { realm } = settings();
  return 'https://onyx.testnets.gno.land/' + realm.slice('gno.land/'.length) + ':' + eventId;
}

async function run(args: string[], password?: string) {
  return new Promise<void>((resolve, reject) => {
    const binary = process.env.GNOKEY_BIN || (process.env.VERCEL ? join(process.cwd(), '.ikawa-bin', 'gnokey') : 'gnokey');
    const homeFlag = args.indexOf('-home');
    const keybaseHome = homeFlag >= 0 ? args[homeFlag + 1] : undefined;
    const child = spawn(/* turbopackIgnore: true */ binary, args, {
      stdio: ['pipe', 'pipe', 'pipe'], timeout: 25000,
      env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, HOME: process.env.HOME || tmpdir(), GNOHOME: keybaseHome, LANG: process.env.LANG, GOMAXPROCS: '2' },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer) => { output = (output + '\n' + chunk.toString()).slice(0, 12000); });
    }
    child.stdin.on('error', () => {});
    child.on('error', (error: NodeJS.ErrnoException) => {
      console.warn('Gno executable could not start', error.code);
      reject(error);
    });
    child.on('close', code => {
      if (code === 0) return resolve();
      const failure = /GLIBC_/.test(output) ? 'incompatible system library'
        : /newosproc|pthread_create/.test(output) ? 'runtime thread limit'
        : /SIGSYS|bad system call/i.test(output) ? 'blocked system call'
        : /unexpected signal|runtime\/cgo/i.test(output) ? 'runtime native crash'
        : /out of memory/i.test(output) ? 'runtime memory limit'
        : /mmap/i.test(output) ? 'runtime memory mapping'
        : /couldn.t get user config dir/i.test(output) ? 'missing user config directory'
        : /read-only file system/i.test(output) ? 'read-only keybase path'
        : /permission denied/i.test(output) ? 'permission denied'
        : /decrypt|password.*incorrect/i.test(output) ? 'key access failed'
        : /key not found|no key/i.test(output) ? 'missing key'
        : /unauthorized/i.test(output) ? 'unauthorized signer'
        : /out of gas/i.test(output) ? 'gas limit exceeded'
        : /sequence/i.test(output) ? 'account sequence'
        : /timeout|connection refused|dial tcp|no such host/i.test(output) ? 'RPC connection'
        : code === null ? 'interrupted' : 'command rejected';
      const frames = [...output.matchAll(/^(runtime[.\/][A-Za-z0-9_./-]{1,90})\(/gm)].slice(0, 5).map(match => match[1]);
      console.warn('Gno command failed', { operation: args[0], failure, code, frames });
      reject(new Error('Gno command failed'));
    });
    child.stdin.end(password === undefined ? undefined : password + '\n');
  });
}

export async function read(entry: Entry, legacyDemo = false) {
  if (!chainEnabled() || legacyDemo) return readDemoEvent(entry.id);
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

export async function historyVerdict(entries: Entry[], legacyDemo = false) {
  if (!entries.length || entries.some((entry, i) =>
    entry.record !== entries[0].record || entry.previous !== (entries[i - 1]?.id ?? ''))) return 'failed';
  const statuses = await Promise.all(entries.map(entry => verdict(entry, legacyDemo)));
  if (statuses.includes('failed')) return 'failed';
  if (statuses.includes('unavailable')) return 'unavailable';
  if (statuses.includes('pending')) return 'pending';
  if (!chainEnabled() || legacyDemo) return 'simulated';
  try {
    return await query('Head', entries[0].record) === entries.at(-1)?.id ? 'verified' : 'failed';
  } catch {
    return 'unavailable';
  }
}

let importedKeybase: Promise<string> | undefined;
let signing = Promise.resolve();

async function keybase(signer: string, password: string) {
  const armoredKey = process.env.GNO_SIGNER_ARMOR_BASE64;
  if (!armoredKey) return process.env.GNO_HOME;
  if (!importedKeybase) {
    importedKeybase = (async () => {
      const directory = await mkdtemp(join(tmpdir(), 'ikawa-gnokey-'));
      const armor = join(directory, 'signer.asc');
      try {
        await writeFile(armor, Buffer.from(armoredKey, 'base64'), { mode: 0o600 });
        await run(['import', '-home', directory, '-armor-path', armor, '-name', signer, '-insecure-password-stdin'],
          [password, password, password].join('\n'));
        await rm(armor);
        return directory;
      } catch (error) {
        await rm(directory, { recursive: true, force: true });
        throw error;
      }
    })().catch(error => {
      importedKeybase = undefined;
      throw error;
    });
  }
  return importedKeybase;
}

async function write(entry: Entry) {
  if (!chainEnabled()) {
    await writeDemoEvent(entry.id, wire(entry), entry.record, entry.previous);
    return;
  }
  const { rpc, realm, chain } = settings();
  await assertNetwork(rpc, chain);
  const signer = process.env.GNO_SIGNER;
  const password = process.env.GNO_PASSWORD;
  if (!signer || password === undefined) throw new Error('Gno signer missing');
  const home = await keybase(signer, password);
  const transaction = signing.then(() => run([
    'maketx', 'call', ...(home ? ['-home', home] : []), '-remote', rpc, '-chainid', chain, '-broadcast', '-insecure-password-stdin',
    '-pkgpath', realm, '-func', 'Append', '-gas-wanted', process.env.GNO_GAS_WANTED || '3500000',
    '-gas-fee', process.env.GNO_GAS_FEE || '3500000ugnot',
    ...[entry.id, entry.record, entry.previous, entry.kind, entry.commitment].flatMap(value => ['-args', value]),
    signer,
  ], password));
  signing = transaction.catch(() => {});
  await transaction;
}

export async function verdict(entry: Entry, legacyDemo = false) {
  if (commitment(entry) !== entry.commitment) return 'failed';
  try {
    const value = await read(entry, legacyDemo);
    if (value === wire(entry)) return chainEnabled() && !legacyDemo ? 'verified' : 'simulated';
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
    } catch (error) {
      const failure = error instanceof Error && ['Wrong Gno network', 'Unexpected Gno response', 'Gno read unavailable', 'Invalid Gno setup'].includes(error.message)
        ? error.message : 'RPC request failed';
      if (chainEnabled()) console.warn('Gno reconciliation paused', { failure });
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
