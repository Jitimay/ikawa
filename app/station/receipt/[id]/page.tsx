import { copy } from '../../../../lib/copy';
import { activeActor } from '../../../../lib/session';
import { readStation } from '../../../../lib/store';
import { recordPayment, retry } from '../../../actions';
import { Submit } from '../../../client';
import { ReceiptView } from '../../../receipt-view';
import { DateField, Notice, origin, StaffNav, type ById } from '../../../ui';

export default async function StaffReceipt({ params, searchParams }: ById) {
  const { t } = await copy();
  const actor = await activeActor('clerk');
  const id = (await params).id;
  const station = actor && (await readStation(actor.station))?.data;
  const receipt = /^[a-f0-9]{32}$/.test(id) && station && station.receipts[id];
  if (!station || !receipt) return <h1>{t(actor ? 'missing' : 'forbidden')}</h1>;
  return <>
    <StaffNav t={t} manager={actor.sample || actor.role === 'manager'} />
    <Notice t={t} notice={(await searchParams).notice} />
    <ReceiptView receipt={receipt} station={station.name} sample={station.sample} />
    <div className="actions no-print">
      <a href={new URL('/check#' + receipt.code, origin()).href} target="_blank" rel="noreferrer">{t('check')}</a>
      <form action={retry} className="secondary"><input type="hidden" name="id" value={id} />
        <Submit busy={t('wait')}>{t('retry')}</Submit></form>
    </div>
    <section className="card no-print"><h2>{t('payments')}</h2>
      <form action={recordPayment}><input type="hidden" name="id" value={id} />
        <div className="fields">
          <label>{t('payments')}<select name="kind"><option value="due">{t('due')}</option><option value="paid">{t('paid')}</option></select></label>
          <DateField t={t} />
        </div>
        <label>{t('reference')}<input name="reference" maxLength={120} /></label>
        <Submit busy={t('wait')}>{t('save')}</Submit>
      </form>
    </section>
  </>;
}
