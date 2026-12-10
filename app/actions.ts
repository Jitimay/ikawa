'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { InputError, fixture, random, requireValue, sampleStation, station, today } from '../lib/model';
import { mode, createStation, limit, readStation, sampleStationId, supabase } from '../lib/store';
import { issue, lookup, dispute, resolve, payment, createLot, addMilestone } from '../lib/ledger';
import { clientBucket, cookieOptions, sampleEnabled, staff } from '../lib/session';
import { reconcile } from '../lib/chain';

const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const id = (form: FormData, key = 'id') => {
  const valueId = value(form, key);
  requireValue(/^[a-f0-9]{32}$/.test(valueId));
  return valueId;
};

async function action(fallback: string, work: () => Promise<string>) {
  let destination: string;
  try {
    destination = await work();
  } catch (error) {
    const known = ['invalid', 'missing', 'forbidden', 'limited', 'credentials'];
    const message = error instanceof InputError && known.includes(error.message) ? error.message : 'unavailable';
    destination = fallback + '?notice=' + message;
  }
  redirect(destination);
}

export async function language(form: FormData) {
  const lang = value(form, 'lang');
  if (['rn', 'fr', 'en'].includes(lang)) (await cookies()).set('ikawa_lang', lang, cookieOptions(86400 * 365));
}

export async function startDemo() {
  await action('/', async () => {
    requireValue(sampleEnabled(), 'forbidden');
    requireValue(await limit('demo', await clientBucket(), 8, 3600), 'limited');
    const key = random();
    const jar = await cookies();
    await createStation(sampleStationId(key), station(sampleStation, true));
    jar.set('ikawa_sample', key, cookieOptions(86400));
    jar.set('ikawa_context', 'sample', cookieOptions(86400));
    return '/station';
  });
}

export async function login(form: FormData) {
  await action('/station', async () => {
    requireValue(mode() === 'testnet', 'forbidden');
    requireValue(await limit('login', await clientBucket(), 20), 'limited');
    const result = await supabase('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email: value(form, 'email'), password: value(form, 'password') }),
    }, process.env.SUPABASE_ANON_KEY);
    requireValue(result.ok, 'credentials');
    const { access_token: token, expires_in: expiry } = await result.json();
    const jar = await cookies();
    jar.set('ikawa_auth', token, cookieOptions(expiry));
    jar.set('ikawa_context', 'staff', cookieOptions(expiry));
    return '/station';
  });
}

export async function logout() {
  const jar = await cookies();
  jar.delete('ikawa_auth');
  jar.delete('ikawa_context');
  jar.delete('ikawa_sample');
  redirect('/');
}

export async function openReceipt(form: FormData) {
  await action('/check', async () => {
    requireValue(await limit('lookup', await clientBucket(), 60), 'limited');
    const code = value(form, 'code').toLowerCase();
    requireValue(await lookup(code), 'missing');
    (await cookies()).set('ikawa_receipt', code, cookieOptions(86400 * 7));
    return '/receipt';
  });
}

export async function requestReview(form: FormData) {
  await action('/receipt', async () => {
    const code = (await cookies()).get('ikawa_receipt')?.value ?? '';
    requireValue(await limit('review', code, 10), 'limited');
    await dispute(code, value(form, 'note'));
    return '/receipt?notice=requested';
  });
}

export async function recordDelivery(form: FormData) {
  await action('/station', async () => {
    const actor = await staff('clerk');
    const sample = actor.sample && value(form, 'sample') === 'yes';
    const receipt = await issue(actor, id(form, 'request'), sample ? fixture.farmer : value(form, 'farmer'),
      sample ? today() : value(form, 'date'), sample ? fixture.kg : value(form, 'kg'),
      sample ? fixture.grade : value(form, 'grade'));
    return '/station/receipt/' + receipt;
  });
}

export async function resolveReview(form: FormData) {
  await action('/manager', async () => {
    await resolve(await staff('manager'), id(form), id(form, 'review'), value(form, 'decision'),
      value(form, 'reason'), value(form, 'date'), value(form, 'kg'), value(form, 'grade'));
    return '/manager?notice=saved';
  });
}

export async function recordPayment(form: FormData) {
  await action('/station', async () => {
    const receipt = id(form);
    await payment(await staff('clerk'), receipt, value(form, 'kind'), value(form, 'date'), value(form, 'reference'));
    return '/station/receipt/' + receipt + '?notice=saved';
  });
}

export async function groupLot(form: FormData) {
  await action('/station', async () => {
    const lot = await createLot(await staff('clerk'), form.getAll('member').map(String), value(form, 'reference'));
    return '/station/lot/' + lot;
  });
}

export async function recordMilestone(form: FormData) {
  await action('/station', async () => {
    const lot = id(form);
    await addMilestone(await staff('clerk'), lot, value(form, 'milestone'), value(form, 'date'));
    return '/station/lot/' + lot + '?notice=saved';
  });
}

export async function retry(form: FormData) {
  await action('/station', async () => {
    const actor = await staff('clerk');
    const recordId = id(form);
    const row = await readStation(actor.station);
    const category = value(form, 'category') === 'lot' ? 'lot' : 'receipt';
    const record = (category === 'lot' ? row?.data.lots : row?.data.receipts)?.[recordId];
    requireValue(record, 'missing');
    await reconcile(actor.station, record.events);
    return '/station/' + category + '/' + recordId;
  });
}
