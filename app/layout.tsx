import type { Metadata } from 'next';
import Link from 'next/link';
import { copy } from '../lib/copy';
import { mode } from '../lib/store';
import { language } from './actions';
import './styles.css';

export const metadata: Metadata = { title: 'Ikawa Ledger' };

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { lang, t } = await copy();
  const modes = { local: 'local', 'local-gno': 'localGno', 'hosted-demo': 'hostedDemo', testnet: 'testnet' } as const;
  const label = modes[mode() as keyof typeof modes];
  return <html lang={lang}><body>
    <a href="#main" className="skip">{t('skip')}</a>
    <header className="site-header no-print">
      <div className="shell bar">
        <Link className="brand" href="/"><span aria-hidden="true" className="mark">✦</span> Ikawa Ledger</Link>
        <nav aria-label={t('staff')}><Link href="/check">{t('check')}</Link><Link href="/station">{t('staff')}</Link></nav>
        <form action={language} className="languages" aria-label={t('pick')}>
          {(['rn', 'fr', 'en'] as const).map((item, index) =>
            <button key={item} name="lang" value={item} lang={item} aria-pressed={item === lang}>
              {['Kirundi', 'Français', 'English'][index]}
            </button>)}
        </form>
      </div>
    </header>
    <main id="main" className="shell">{children}</main>
    <footer className="shell no-print"><span className="mode">{t(label)}</span></footer>
  </body></html>;
}
