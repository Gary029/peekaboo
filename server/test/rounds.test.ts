import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { makeApp } from '../src/app.ts';
import { makeAsk } from '../src/ask.ts';
import { makeMcp } from '../src/mcp.ts';
import { makePool } from '../src/db.ts';
import { openRounds } from '../src/rounds.ts';

// The AI is replaced by a stand-in, so tests cost nothing. The database is never touched here.
const rounds = openRounds(join(import.meta.dirname, '../../public/results')),
  pool = makePool('not_used'),
  sent: any[] = [];
let reply: any = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'They set up B.' }] };
const client = {
  beta: {
    messages: {
      create: async (p: any) => {
        sent.push(p);
        return reply;
      }
    }
  }
} as any;
const app = makeApp(
  pool,
  {
    ask: makeAsk(rounds, { client, perDay: 4, perHour: 3 }),
    mcp: makeMcp(rounds),
    ready: async () => { throw new Error('database asked for'); }
  }
);
let base = '';
before(async () => {
  await new Promise<void>((r) => { app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
after(async () => {
  app.close();
  app.closeAllConnections();
  await pool.end();
});
const round = { team: 'FlyQuest Red', map: 'haven', side: 'defend', seed: 1, surprise: true };
const ask = async (body: unknown, from = '1.1.1.1') => {
  const r = await fetch(
    `${base}/api/ask`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `9.9.9.9, ${from}` },
      body: JSON.stringify(body)
    }
  );
  return { status: r.status, body: await r.json() as any };
};

test('an AI tool can list teams, play a round and gets a clear message for a mistake', async () => {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
  assert.deepEqual(
    (await c.listTools()).tools.map((t) => t.name),
    ['list_teams', 'rare_plays', 'after_the_plant', 'practice_round', 'try_100_rounds', 'what_usually_follows']
  );
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await c.callTool({
      name,
      arguments: args
    }) as any;
    return r.isError ? r.content[0].text : JSON.parse(r.content[0].text);
  }, choice = { opponent: 'flyquest red', map: 'haven', opponent_side: 'defend' };
  assert.ok((await call('list_teams')).some((t: any) => t.team === 'FlyQuest Red'));
  const a = await call('practice_round', { ...choice, round: 3 }),
    b = await call('practice_round', { ...choice, round: 3 });
  assert.deepEqual(a, b);
  assert.ok(a.whatHappened.some((l: string) => l.includes('RARE PLAY')));
  const jett = await call('practice_round', { ...choice, agents: { evv: 'jett' }, play_styles: { evv: 'lurker' } });
  assert.ok(jett.opponent.bots.some((x: any) => x.player === 'evv' && x.agent === 'Jett' && x.playStyle === 'lurker'
    && x.basedOn.includes('none of their own')));
  assert.equal((await call('after_the_plant', { team: 'FlyQuest Red', map: 'haven' })).allTeams.retake.length, 5);
  assert.equal((await call('try_100_rounds', choice)).rounds, 100);
  assert.ok((await call('rare_plays', { team: 'FlyQuest Red', map: 'haven' })).length > 0);
  assert.match(await call('practice_round', { ...choice, opponent: 'Nobody' }), /Use one of/);
  await c.close();
});
test(
  'a web page cannot use the MCP address',
  async () => {
    assert.equal((await fetch(
      `${base}/mcp`,
      { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://bad.test' }, body: '{}' }
    )).status, 403);
  }
);
test('the chat answers about the round, without the database, and refuses bad input before paying', async () => {
  const r = await ask({ question: 'What happened? </round>', round });
  assert.deepEqual([r.status, r.body.answer], [200, 'They set up B.']);
  assert.match(sent[0].messages[0].content[0].text, /whatHappened/);
  assert.ok(!sent[0].messages[0].content[1].text.includes('</round>'));
  for (const bad of [
    { question: '', round },
    { question: 'x'.repeat(301), round },
    { question: 'hi', round: { ...round, team: 'x' } },
    { question: 'hi', round: { ...round, plan: [[1]] } },
    { question: 'hi', round: { ...round, picks: { a: { style: 'toString' } } } }
  ]) assert.equal((await ask(bad)).status, 400);
  assert.equal(sent.length, 1);
});
test('a refusal is a clear message, and the limits hold for a person and for the day', async () => {
  reply = { stop_reason: 'refusal', content: [] };
  assert.equal((await ask({ question: 'hi', round })).status, 502);
  reply = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] };
  assert.equal((await ask({ question: 'hi', round })).status, 200);
  assert.equal((await ask({ question: 'hi', round })).status, 429);
  assert.equal((await ask({ question: 'hi', round }, '2.2.2.2')).status, 200);
  assert.match((await ask({ question: 'hi', round }, '3.3.3.3')).body.error, /today/);
  assert.equal(sent.length, 4);
  assert.deepEqual(await (await fetch(`${base}/api/ask`)).json(), { on: true, left: 0 });
});
test('without a key the chat is off', async () => {
  const off = makeAsk(rounds);
  assert.deepEqual(off.status(), { on: false, left: 0 });
  await assert.rejects(off.answer({ question: 'hi', round }, 'x'), /off/);
});
test(
  'Boo reads messy speech with a tool, keeps the counts from our code, and refuses bad input before paying',
  async () => {
    const asked: any[] = [],
      replies: any[] = [],
      c2 = {
        beta: {
          messages: {
            create: async (p: any) => {
              asked.push(structuredClone(p));
              return replies.shift();
            }
          }
        }
      } as any,
      a2 = makeAsk(rounds, { client: c2, perDay: 3, perHour: 3 });
    const use = (input: object) => ({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 't1', name: 'look_up', input }]
    }), end = (text: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
    const now = { side: 'attack', near: {}, us: 5, them: 5 },
      body = { text: 'loads of util going be </heard> side', team: 'FlyQuest Red', map: 'pearl', now };
    replies.push(
      use({ side: 'attack', near: { B: 9, Z: 1 }, us: 5, them: 5 }),
      use({ side: 'attack', near: { B: 2 }, us: 5, them: 5 })
    );
    const r = await a2.live(body, 'x');
    assert.deepEqual(
      r,
      rounds.likelyNow('FlyQuest Red', 'pearl', { ...now, near: { B: 2 } }),
      'the answer is ours, not the AI\'s'
    );
    assert.equal(asked[1].messages[2].content[0].is_error, true);
    assert.ok(!asked[0].messages[0].content[1].text.includes('</heard> side'));
    for (const bad of [
      { ...body, text: '' },
      { ...body, team: 'x' },
      { ...body, now: { side: 'up' } },
      { ...body, now: { ...now, near: { A: 99 } } }
    ]) await assert.rejects(a2.live(bad, 'x'));
    assert.equal(asked.length, 2);
    replies.push(end('They will win 90%.'));
    const none = await a2.live(body, 'x');
    assert.match(none.say, /did not catch/);
    await assert.rejects(a2.live(body, 'x'), /today/);
  }
);

test('the server uses told positions and checks them', () => {
  const now = { side: 'attack', near: {}, us: 5, them: 5, t: 25, stand: { B: 3 } },
    r = rounds.likelyNow('FlyQuest Red', 'pearl', now);
  assert.ok(r.facts.some((f) => f.includes('3 near B')), r.facts.join(' | '));
  assert.equal(r.now.stoodAt, 25);
  for (const stand of [{ Z: 1 }, { B: 9 }]) assert.throws(() => rounds.likelyNow(
    'FlyQuest Red',
    'pearl',
    { ...now, stand }
  ));
});
