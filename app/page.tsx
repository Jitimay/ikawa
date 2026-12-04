import Link from 'next/link';
import { copy } from '../lib/copy';
import { sampleEnabled } from '../lib/session';
import { startDemo } from './actions';
import { Submit } from './client';
import { Notice, type Query } from './ui';

export default async function Home({ searchParams }: Query) {
  const { t } = await copy();
  return <>
    <Notice t={t} notice={(await searchParams).notice} />
    <section className="hero">
      <h1>{t('tagline')}</h1>
      <p className="lead">{t('intro')}</p>
      <div className="actions">
        <Link className="button" href="/check">{t('check')}</Link>
        {sampleEnabled() && <form className="secondary" action={startDemo}><Submit busy={t('wait')}>{t('demo')}</Submit></form>}
      </div>
    </section>
    <p className="trust">{t('trust')}</p>
  </>;
}
