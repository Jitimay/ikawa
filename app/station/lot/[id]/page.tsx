import { copy } from '../../../../lib/copy';
import { milestones } from '../../../../lib/ledger';
import { activeActor } from '../../../../lib/session';
import { readStation } from '../../../../lib/store';
import { recordMilestone, retry } from '../../../actions';
import { Submit } from '../../../client';
import { LotView } from '../../../lot-view';
import { DateField, Notice, StaffNav, type ById } from '../../../ui';

export default async function StaffLot({ params, searchParams }: ById) {
  const { t } = await copy();
  const actor = await activeActor('clerk');
  const station = actor && (await readStation(actor.station))?.data;
  const { id } = await params;
  const lot = /^[a-f0-9]{32}$/.test(id) && station?.lots[id];
  if (!lot || !actor || !station) return <h1>{t(actor ? 'missing' : 'forbidden')}</h1>;
  return <>
    <StaffNav t={t} manager={actor.sample || actor.role === 'manager'} />
    <Notice t={t} notice={(await searchParams).notice} />
    <LotView lot={lot} station={station.name} sample={station.sample} />
    <div className="actions"><form action={retry} className="secondary">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="category" value="lot" />
      <Submit busy={t('wait')}>{t('retry')}</Submit>
    </form></div>
    <section className="card"><h2>{t('milestone')}</h2>
      <form action={recordMilestone}>
        <input type="hidden" name="id" value={id} />
        <div className="fields"><label>{t('milestone')}<select name="milestone">
          {milestones.map(value => <option key={value} value={value}>{t(value)}</option>)}
        </select></label><DateField t={t} /></div>
        <Submit busy={t('wait')}>{t('save')}</Submit>
      </form>
    </section>
  </>;
}
