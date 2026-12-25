import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from '../stop/main.mjs';

const message = (data) => JSON.stringify({ message: { data: Buffer.from(JSON.stringify(data)).toString('base64') } });
/** Sends one message to the switch, with a pretend Google behind it. */
async function send(body, { on = true, dryRun = false, putStatus = 200 } = {}) {
  const puts = [];
  const google = async (url, o = {}) => {
    if (url.includes('metadata')) return Response.json({ access_token: 'x' });
    if (o.method === 'PUT') { puts.push([url, o.body]); return new Response('{}', { status: putStatus }); }
    return Response.json({ billingEnabled: on });
  };
  const s = makeServer({ project: 'mine', budget: 'B', dryRun }, google); await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const r = await fetch(`http://127.0.0.1:${s.address().port}`, { method: 'POST', body }); const text = await r.text(); s.close();
  return { status: r.status, text, puts };
}
const cost = (costAmount, more) => message({ budgetDisplayName: 'B', costAmount, budgetAmount: 100000, ...more });

test('leaves billing on below the limit', async () => { const r = await send(cost(99999.99)); assert.equal(r.status, 200); assert.equal(r.puts.length, 0); });
test('turns billing off at the limit, for this project only', async () => {
  const r = await send(cost(100000)); assert.equal(r.text, 'turned off');
  assert.deepEqual(r.puts, [['https://cloudbilling.googleapis.com/v1/projects/mine/billingInfo', '{"billingAccountName":""}']]);
});
test('test mode and an already stopped project change nothing', async () => {
  assert.equal((await send(cost(200000), { dryRun: true })).puts.length, 0); assert.equal((await send(cost(200000), { on: false })).text, 'already off');
});
test('another budget or a broken message never turns billing off, and reports an error', async () => {
  for (const b of [cost(200000, { budgetDisplayName: 'Other' }), message({ budgetDisplayName: 'B' }), cost('200000'), 'nonsense', '{}']) { const r = await send(b); assert.equal(r.status, 500); assert.equal(r.puts.length, 0); }
});
test('asks Google to try again when turning off fails', async () => assert.equal((await send(cost(200000), { putStatus: 403 })).status, 500));
