import Link from 'next/link';
import { copy } from '../../lib/copy';
import { current } from '../../lib/model';
import { activeActor } from '../../lib/session';
import { readStation } from '../../lib/store';
import { resolveReview } from '../actions';
import { Submit } from '../client';
import { DeliveryFields, Notice, StaffNav, type Query } from '../ui';

export default async function Manager({ searchParams }: Query) {
  const { t, kg, time } = await copy();
  const actor = await activeActor('manager');
  const station = actor && (await readStation(actor.station))?.data;
  if (!actor || !station) return <><h1>{t('forbidden')}</h1><Link href="/station">{t('station')}</Link></>;
  const reviews = Object.values(station.receipts).flatMap(record => record.reviews.map(review => ({ record, review })));
  return <>
    <StaffNav t={t} manager />
    <div className="page-head"><div><p className="eyebrow">{station.name}{station.sample && <> · {t('sample')}</>}</p>
      <h1>{t('reviews')}</h1><p>{actor.name} · {t('manager')}</p></div></div>
    <Notice t={t} notice={(await searchParams).notice} />
    {reviews.length === 0 && <p>{t('empty')}</p>}
    {reviews.sort((a, b) => b.review.at.localeCompare(a.review.at)).map(({ record, review }) => {
      const entry = current(record);
      return <section className="card" key={review.id}>
        <p className="eyebrow">{t(review.state)} · {time(review.at)}</p>
        <h2><Link href={'/station/receipt/' + record.id}>{record.farmer} · {kg(entry.grams)} kg</Link></h2>
        <p className="private-note">{review.note}</p>
        {review.state === 'open' ? <form action={resolveReview}>
          <input type="hidden" name="id" value={record.id} /><input type="hidden" name="review" value={review.id} />
          <DeliveryFields t={t} entry={entry} />
          <label>{t('reason')}<textarea name="reason" required maxLength={400} /></label>
          <label>{t('reviews')}<select name="decision"><option value="approve">{t('approve')}</option><option value="reject">{t('reject')}</option></select></label>
          <Submit busy={t('wait')}>{t('save')}</Submit>
        </form> : <p>{review.actor} · {time(review.resolved!)} · {review.reason}</p>}
      </section>;
    })}
  </>;
}
