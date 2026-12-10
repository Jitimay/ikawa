import { copy, type Key } from '../lib/copy';
import { milestones } from '../lib/ledger';
import type { Lot } from '../lib/model';
import { origin, QR, Trust, Verification } from './ui';

export async function LotView({ lot, station, sample, legacyDemo = false }: { lot: Lot; station: string; sample: boolean; legacyDemo?: boolean }) {
  const { t } = await copy();
  const url = new URL('/lot/' + lot.id, origin()).href;
  return <article className="receipt">
    <p className="eyebrow">{lot.events[0].data.station ?? station}{(lot.events[0].data.sample ?? sample) && <> · {t('sample')}</>}</p>
    <h1>{t('lot')} · {lot.events[0].data.reference}</h1>
    <Verification entries={lot.events} t={t} legacyDemo={legacyDemo} />
    <section><h2>{t('milestone')}</h2>
      <ol className="timeline">{lot.events.filter(event => event.kind === 'milestone').map(event => {
        const milestone = milestones.find(value => value === event.data.milestone) as Key | undefined;
        return <li key={event.id}><strong>{t(milestone ?? 'milestone')}</strong> · <time>{event.data.date}</time></li>;
      })}</ol>
    </section>
    <section className="proof"><div><h2>{t('copyLink')}</h2><a href={url}>{url}</a></div><QR url={url} label={t('scan')} /></section>
    <Trust t={t} legacyDemo={legacyDemo} />
  </article>;
}
