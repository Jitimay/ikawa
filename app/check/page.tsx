import { copy } from '../../lib/copy';
import { openReceipt } from '../actions';
import { Scan } from '../client';
import { Notice, type Query } from '../ui';

export default async function Check({ searchParams }: Query) {
  const { t } = await copy();
  return <section className="fill">
    <h1>{t('check')}</h1>
    <Notice t={t} notice={(await searchParams).notice} />
    <div className="card"><Scan action={openReceipt} code={t('code')} button={t('check')} busy={t('wait')} />
      <p className="muted">{t('secret')}</p></div>
  </section>;
}
