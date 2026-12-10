import { copy } from '../lib/copy';
import { current, type Receipt } from '../lib/model';
import { Print } from './client';
import { origin, QR, Trust, Verification } from './ui';

export async function ReceiptView({ receipt, station, sample, legacyDemo = false }: { receipt: Receipt; station: string; sample: boolean; legacyDemo?: boolean }) {
  const { t, kg, time } = await copy();
  const details = current(receipt);
  const paid = receipt.events.filter(event => event.kind === 'paid' || event.kind === 'due').at(-1);
  return <article className="receipt">
    <div className="receipt-head">
      <div><p className="eyebrow">{receipt.events[0].data.station ?? station}{(receipt.events[0].data.sample ?? sample) && <> · {t('sample')}</>}</p>
        <h1>{t('receipt')}</h1><Verification entries={receipt.events} t={t} legacyDemo={legacyDemo} /></div>
      <div className="no-print"><Print label={t('printed')} /></div>
    </div>
    <section className="current">
      <h2>{t('details')}</h2>
      <strong className="weight">{kg(details.grams)} <small>kg</small></strong>
      <dl><div><dt>{t('grade')}</dt><dd>{details.grade}</dd></div>
        <div><dt>{t('deliveryDate')}</dt><dd>{details.date}</dd></div></dl>
      <p className="payment">{t(paid?.kind === 'paid' ? 'paid' : paid ? 'due' : 'unpaid')} {paid?.data.date && <time>{paid.data.date}</time>}</p>
    </section>
    <section className="proof">
      <div><h2>{t('code')}</h2><code>{receipt.code}</code><p>{t('secret')} {t('paper')}</p></div>
      <QR url={new URL('/check#' + receipt.code, origin()).href} label={t('scan')} />
    </section>
    <section><h2>{t('history')}</h2>
      <ol className="timeline">
        {receipt.events.map(event => <li key={event.id}>
          <div><strong>{t(event.kind)}</strong><time dateTime={event.at}>{time(event.at)}</time></div>
          {event.data.details && <p>{kg(event.data.details.grams)} kg · {t('grade')} {event.data.details.grade} · {event.data.details.date}</p>}
          {event.data.date && <p><time>{event.data.date}</time></p>}
          <p>{t(event.kind === 'correct' ? 'approver' : 'actor')} <strong>{event.actor}</strong></p>
          {event.data.reason && <p>{t('reason')} · {event.data.reason}</p>}
          <Verification entries={[event]} t={t} single legacyDemo={legacyDemo} />
        </li>)}
      </ol>
      {receipt.reviews.length > 0 && <div><h3>{t('reviews')}</h3>
        <ul className="review-history">{receipt.reviews.map(review =>
          <li key={review.id}>{t(review.state)} · {time(review.resolved ?? review.at)}
            {review.state === 'rejected' && review.actor && <> · {review.actor}</>}{review.state === 'rejected' && review.reason && <> · {review.reason}</>}
          </li>)}</ul></div>}
    </section>
    <Trust t={t} legacyDemo={legacyDemo} />
  </article>;
}
