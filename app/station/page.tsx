import Link from 'next/link';
import { copy } from '../../lib/copy';
import { current, random } from '../../lib/model';
import { activeActor, sampleEnabled } from '../../lib/session';
import { mode, readStation } from '../../lib/store';
import { groupLot, login, logout, recordDelivery, startDemo } from '../actions';
import { Submit } from '../client';
import { DeliveryFields, Notice, StaffNav, type Query } from '../ui';

export default async function StationPage({ searchParams }: Query) {
  const { t, kg } = await copy();
  const actor = await activeActor('clerk');
  const notice = (await searchParams).notice;
  if (!actor) return <section className="fill"><h1>{t('staffAccess')}</h1><Notice t={t} notice={notice} />
    {mode() === 'testnet' ? <><p>{t('staffAccessHelp')}</p><form className="card" action={login}>
      <label>{t('email')}<input name="email" type="email" autoComplete="username" required /></label>
      <label>{t('password')}<input name="password" type="password" autoComplete="current-password" required /></label>
      <Submit busy={t('wait')}>{t('login')}</Submit>
    </form>{sampleEnabled() && <form className="secondary" action={startDemo}><p>{t('sampleAccessHelp')}</p><Submit busy={t('wait')}>{t('demo')}</Submit></form>}</> : <Link href="/">{t('demo')}</Link>}
  </section>;
  const station = (await readStation(actor.station))?.data;
  if (!station) return <h1>{t('missing')}</h1>;
  const receipts = Object.values(station.receipts).reverse();
  const lots = Object.values(station.lots).reverse();
  const assigned = new Set(lots.flatMap(lot => lot.members));
  const eligible = receipts.filter(record => !assigned.has(record.id) && record.events.at(-1)?.status === 'verified');

  return <>
    <StaffNav t={t} manager={actor.sample || actor.role === 'manager'} />
    <div className="page-head">
      <div><p className="eyebrow">{station.sample ? t('sample') : t('station')}</p>
        <h1>{station.name}</h1><p>{actor.name} · {t(actor.role === 'manager' ? 'manager' : 'staff')}</p></div>
      <form className="secondary" action={logout}><Submit busy={t('wait')}>{t('logout')}</Submit></form>
    </div>
    <Notice t={t} notice={notice} />
    <div className="dashboard">
      <section className="card">
        <h2>{t('intake')}</h2>
        {actor.sample && <form className="sample-box" action={recordDelivery}>
          <p>{t('demoHelp')}</p><input type="hidden" name="request" value={random()} />
          <input type="hidden" name="sample" value="yes" /><Submit busy={t('wait')}>{t('sample48')}</Submit>
        </form>}
        <form action={recordDelivery}>
          <input type="hidden" name="request" value={random()} />
          <label>{t('farmer')}<input name="farmer" required maxLength={80} autoComplete="off" /></label>
          <DeliveryFields t={t} />
          <Submit busy={t('wait')}>{t('save')}</Submit>
        </form>
      </section>
      <section className="card">
        <h2>{t('deliveries')}</h2>
        {receipts.length === 0 ? <p>{t('empty')}</p> : <ul className="records">{receipts.map(record => {
          const detail = current(record);
          return <li key={record.id}><Link href={'/station/receipt/' + record.id}>
            <span>{record.farmer} · {detail.date}</span><strong>{kg(detail.grams)} kg</strong>
          </Link></li>;
        })}</ul>}
      </section>
      <section className="card">
        <h2>{t('lots')}</h2>
        {lots.length > 0 && <ul className="records">{lots.map(lot =>
          <li key={lot.id}><Link href={'/station/lot/' + lot.id}>{lot.reference}</Link></li>)}</ul>}
        <p>{t('eligible')}</p>
        {eligible.length > 0 && <form action={groupLot}>
          <label>{t('lotReference')}<input name="reference" minLength={2} maxLength={32} required /></label>
          <div className="checkboxes">{eligible.map(record =>
            <label key={record.id}><input type="checkbox" name="member" value={record.id} />{record.farmer} · {kg(current(record).grams)} kg</label>)}</div>
          <Submit busy={t('wait')}>{t('group')}</Submit>
        </form>}
      </section>
    </div>
  </>;
}
