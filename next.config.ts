import type { NextConfig } from 'next';

if (!['local', 'local-gno', 'hosted-demo', 'testnet'].includes(process.env.IKAWA_MODE ?? 'local')) {
  throw new Error('Set IKAWA_MODE to local, local-gno, hosted-demo, or testnet');
}

const config: NextConfig = {
  outputFileTracingIncludes: { '/*': ['./.ikawa-bin/gnokey'] },
  serverExternalPackages: ['qrcode'],
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*', headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ],
    }];
  },
};
export default config;
