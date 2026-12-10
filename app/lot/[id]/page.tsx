import { copy } from '../../../lib/copy';
import { isLegacyDemo, locate } from '../../../lib/store';
import { LotView } from '../../lot-view';
import type { ById } from '../../ui';

export default async function PublicLot({ params }: ById) {
  const { t } = await copy();
  const { id } = await params;
  const row = /^[a-f0-9]{32}$/.test(id) && await locate('lot', id);
  const lot = row && row.data.lots[id];
  if (!lot || !row) return <h1>{t('missing')}</h1>;
  return <LotView lot={lot} station={row.data.name} sample={row.data.sample} legacyDemo={isLegacyDemo(row.id)} />;
}
