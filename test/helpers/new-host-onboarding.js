import {readFile} from 'node:fs/promises';

const sources = await Promise.all(['connect-onboarding', 'connect-status'].map(name =>
  readFile(new URL(`../../api/${name}.js`, import.meta.url), 'utf8')));

// Run the actual endpoints with local boundaries. Never import _lib.js here:
// its module initialization creates clients from deployment credentials.
export function createHostOnboardingHandlers({
  db, stripe, requireUser, getOrigin,
  appUrl = 'https://new-host.example.invalid',
}) {
  const dependencies = {
    supabaseAdmin: db,
    stripe,
    requireUser,
    getOrigin,
    jsonMethod(req, res, method = 'POST') {
      if (req.method === method) return true;
      res.setHeader('Allow', method);
      res.status(405).json({error: 'Method not allowed'});
      return false;
    },
    process: {env: {APP_URL: appUrl}},
    console: {error() {}},
  };
  const handlers = sources.map(source => new Function(...Object.keys(dependencies), source
    .replace(/^import .*\n/gm, '')
    .replace('export default async function handler', 'return async function handler'))(...Object.values(dependencies)));
  return {onboarding: handlers[0], status: handlers[1]};
}
