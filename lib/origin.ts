export function origin() {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.IKAWA_ORIGIN || (vercelDomain ? 'https://' + vercelDomain : 'http://localhost:3000');
}
