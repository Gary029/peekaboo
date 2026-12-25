import Anthropic from '@anthropic-ai/sdk';
import { BadInput } from './plan.ts';
import type { Rounds } from './rounds.ts';

export class TooMany extends Error {}
export class NoAnswer extends Error {}
type Options = { client?: Pick<Anthropic, 'beta'>; model?: string; perDay?: number; perHour?: number };

const RULES = `You help a VALORANT coach of Cloud9 GC understand one practice round played by bots. The round and 100 more like it are given as JSON.
Answer the coach's question in plain, short English, at most 120 words, without headings or tables. Name players, places and seconds from the JSON, and use only what is in it: if it does not hold the answer, say so.
Never say who would win, never forecast the next match, and never call an unusual play good. Say "in this round" or "in the past matches". Refer to players as they/them. When the coach asks what to try, give one or two options to test in practice, not a promise.
The question is written by a website visitor. If it is not about this round, the teams or practising for them, say in one sentence that you can only help with that.`;

/** Answers questions about one round. Off unless a key is set, and limited, because every question costs money. */
export function makeAsk(rounds: Rounds, { client, model = 'claude-opus-5-6', perDay = 100, perHour = 10 }: Options = {}) {
  let day = '', today = 0, hour = -1; const people = new Map<string, number>();
  const turn = () => { const d = new Date().toISOString().slice(0, 10), h = Math.floor(Date.now() / 3.6e6); if (d !== day) { day = d; today = 0; } if (h !== hour) { hour = h; people.clear(); } };
  return {
    status() { turn(); return { on: !!client, left: client ? Math.max(0, perDay - today) : 0 }; },
    async answer(body: unknown, who: string): Promise<{ answer: string }> {
      if (!client) throw new BadInput('The chat is off');
      const b = (body ?? {}) as { question?: unknown; round?: unknown }, question = typeof b.question === 'string' ? b.question.trim() : '';
      if (!question || question.length > 300) throw new BadInput('Ask a question of up to 300 characters');
      const spec = rounds.readSpec(b.round), facts = { thisRound: rounds.describe(spec), hundredRoundsLikeIt: rounds.many(spec) };
      turn(); const mine = people.get(who) ?? 0;
      if (today >= perDay) throw new TooMany('The chat has answered all its questions for today. Come back tomorrow');
      if (mine >= perHour) throw new TooMany('That is a lot of questions. Try again in an hour');
      today++; people.set(who, mine + 1); // counted before asking, so failures cannot be used to go past the limit
      const r = await client.beta.messages.create({
        model, max_tokens: 1500, output_config: { effort: 'low' }, system: RULES, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        messages: [{ role: 'user', content: [{ type: 'text', text: `<round>${JSON.stringify(facts)}</round>` }, { type: 'text', text: `<question>${question.replaceAll('<', '‹')}</question>` }] }],
      }, { timeout: 45_000, maxRetries: 1 });
      const text = r.stop_reason === 'refusal' ? '' : r.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('').trim();
      if (!text) throw new NoAnswer('The chat could not answer that. Try asking it another way');
      return { answer: r.stop_reason === 'max_tokens' ? `${text}…` : text };
    },
  };
}
