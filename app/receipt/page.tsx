import { cookies } from 'next/headers';
import Link from 'next/link';
import { copy } from '../../lib/copy';
import { lookup } from '../../lib/ledger';
import { isLegacyDemo } from '../../lib/store';
import { requestReview } from '../actions';
import { Submit } from '../client';
import { Notice, type Query } from '../ui';
import { ReceiptView } from '../receipt-view';

export default async function FarmerReceipt({ searchParams }: Query) {
  const { t } = await copy();
  const found = await lookup((await cookies()).get('ikawa_receipt')?.value ?? '');
  if (!found) return <section className="fill"><h1>{t('missing')}</h1><Link href="/check">{t('check')}</Link></section>;
  const legacyDemo = isLegacyDemo(found.row.id);
  return <>
    <div className="actions no-print"><Link href="/check">{t('check')}</Link><a href="/receipt">{t('refresh')}</a></div>
    <Notice t={t} notice={(await searchParams).notice} />
    <ReceiptView receipt={found.receipt} station={found.row.data.name} sample={found.row.data.sample} legacyDemo={legacyDemo} />
    {!legacyDemo && !found.receipt.reviews.some(review => review.state === 'open') && <section className="card no-print">
      <h2>{t('review')}</h2>
      <form action={requestReview}><label>{t('note')}<textarea name="note" maxLength={600} required /></label>
        <Submit busy={t('wait')}>{t('review')}</Submit></form>
    </section>}
  </>;
}
