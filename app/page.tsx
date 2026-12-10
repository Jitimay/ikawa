import Image from 'next/image';
import Link from 'next/link';
import harvest from '../public/images/coffee-harvest.webp';
import { copy } from '../lib/copy';
import { sampleEnabled } from '../lib/session';
import { startDemo } from './actions';
import { Submit } from './client';
import { Notice, Trust, type Query } from './ui';

export default async function Home({ searchParams }: Query) {
  const { t } = await copy();
  return <>
    <Notice t={t} notice={(await searchParams).notice} />
    <section className="hero">
      <div className="hero-copy">
        <h1>{t('tagline')}</h1>
        <p className="lead">{t('intro')}</p>
      </div>
      <div className="hero-photo">
        <Image src={harvest} alt="" fill priority sizes="(max-width: 670px) 100vw, 42vw" />
      </div>
    </section>
    <section className="entry-paths">
      <article className="card">
        <h2>{t('check')}</h2>
        <p>{t('receiptHelp')}</p>
        <Link className="button" href="/check">{t('check')}</Link>
      </article>
      {sampleEnabled() && <article className="card">
        <h2>{t('demo')}</h2>
        <p>{t('sampleAccessHelp')}</p>
        <p>{t('sampleWalkthrough')}</p>
        <form className="secondary" action={startDemo}><Submit busy={t('wait')}>{t('demo')}</Submit></form>
      </article>}
      <article className="card">
        <h2>{t('staffAccess')}</h2>
        <p>{t('staffAccessHelp')}</p>
        <Link className="button" href="/station">{t('login')}</Link>
      </article>
    </section>
    <Trust t={t} />
  </>;
}
