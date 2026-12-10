import { cookies, headers } from 'next/headers';
import { origin } from './origin';
import { type Actor, requireValue } from './model';
import { mode, readStation, sampleStationId, supabase } from './store';

export const sampleEnabled = () => mode() !== 'testnet' || process.env.IKAWA_ALLOW_SAMPLE === '1';
export const cookieOptions = (maxAge: number) => ({
  httpOnly: true, secure: origin().startsWith('https:'), sameSite: 'lax' as const, path: '/', maxAge,
});

export async function activeActor(role: 'clerk' | 'manager'): Promise<Actor | undefined> {
  const jar = await cookies();
  const demo = jar.get('ikawa_sample')?.value;
  if (jar.get('ikawa_context')?.value === 'sample' && sampleEnabled() && demo && /^[a-f0-9]{32}$/.test(demo)) {
    const station = sampleStationId(demo);
    if (!(await readStation(station))?.data.sample) return;
    return { id: 'sample-' + role, name: role === 'manager' ? 'Claudine N.' : 'Jean N.', role, station, sample: true };
  }
  const token = jar.get('ikawa_auth')?.value;
  if (mode() !== 'testnet' || !token) return;
  const result = await supabase('/rest/v1/ikawa_staff?select=user_id,station,role,display_name&limit=1', {}, token);
  if (!result.ok) return;
  const [staff] = await result.json() as { user_id: string; station: string; role: Actor['role']; display_name: string }[];
  if (!staff || (role === 'manager' && staff.role !== 'manager')) return;
  return { id: staff.user_id, station: staff.station, name: staff.display_name, role: staff.role, sample: false };
}

export async function staff(role: 'clerk' | 'manager') {
  const actor = await activeActor(role);
  requireValue(actor, 'forbidden');
  return actor;
}

export async function clientBucket() {
  const trusted = process.env.IKAWA_CLIENT_IP_HEADER?.toLowerCase();
  return (trusted && (await headers()).get(trusted)?.trim().slice(0, 100)) || 'shared';
}
