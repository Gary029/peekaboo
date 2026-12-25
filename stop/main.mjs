// Turns off billing for one project when its monthly budget is used up. The website then goes offline.
// Google sends the budget's cost here through Pub/Sub, several times a day. Only that private topic may call it.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

/** Reads Google's message. Throws if it is not a budget message, so a broken one is never taken as "all fine". */
export function overBudget(body, budgetName) {
  const { costAmount, budgetAmount, budgetDisplayName } = JSON.parse(Buffer.from(body.message.data, 'base64').toString('utf8'));
  if (!Number.isFinite(costAmount) || !Number.isFinite(budgetAmount) || budgetAmount <= 0) throw new Error('not a budget message');
  if (budgetDisplayName !== budgetName) throw new Error(`message from another budget: ${budgetDisplayName}`);
  return { stop: costAmount >= budgetAmount, costAmount, budgetAmount };
}
/** Only the project named in PROJECT can be changed. */
export async function turnOff(project, dryRun, get = fetch) {
  const url = `https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`;
  const t = await get('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
  if (!t.ok) throw new Error(`no access token: ${t.status}`);
  const headers = { authorization: `Bearer ${(await t.json()).access_token}`, 'content-type': 'application/json' };
  const now = await get(url, { headers }); if (!now.ok) throw new Error(`cannot read billing: ${now.status}`);
  if (!(await now.json()).billingEnabled) return 'already off';
  if (dryRun) return 'would turn off (test mode)';
  const r = await get(url, { method: 'PUT', headers, body: JSON.stringify({ billingAccountName: '' }) });
  if (!r.ok) throw new Error(`cannot turn billing off: ${r.status}`);
  return 'turned off';
}
export function makeServer({ project, budget, dryRun }, get = fetch) {
  return createServer(async (req, res) => {
    try {
      let text = ''; for await (const c of req) { text += c; if (text.length > 100_000) throw new Error('too large'); }
      const b = overBudget(JSON.parse(text), budget), done = b.stop ? await turnOff(project, dryRun, get) : 'under budget';
      console.log(`${b.costAmount} of ${b.budgetAmount}: ${done}`); res.writeHead(200).end(done);
    } catch (e) { console.error('stop switch failed:', e.message); res.writeHead(500).end(); } // Pub/Sub tries again after an error
  });
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { PROJECT: project, BUDGET: budget, DRY_RUN, PORT = '8080' } = process.env;
  if (!project || !budget) throw new Error('Set PROJECT and BUDGET');
  makeServer({ project, budget, dryRun: DRY_RUN === 'true' }).listen(Number(PORT));
}
