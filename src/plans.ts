// Saves plans in the browser, and on the server if there is one.
import type { Card } from './cards.ts';

export type Plan = { title: string; opponent: string; map: string; notes: string; cards: Card[] };
/** What this browser remembers. Only plans on the server have a `version`; only plans made here have a `key` to change them. */
export type Saved = Plan & { id: string; key?: string; version?: number };

export class PlanError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Empty when the site has no plan server. Plans then stay in this browser. */
const API: string = import.meta.env.VITE_PLANS_API ?? (import.meta.env.DEV ? 'http://localhost:8787' : '');
export const hasServer = API !== '';
const STORE = 'peekaboo.plans';

export function list(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    // Damaged entries are left out, so one of them cannot stop the page.
    return Array.isArray(v) ? v.filter((p) => typeof p?.id === 'string' && Array.isArray(p.cards)) : [];
  } catch { return []; }
}

function keep(p: Saved, replaces?: string) {
  localStorage.setItem(
    STORE,
    JSON.stringify([p, ...list().filter((x) => x.id !== p.id && x.id !== replaces)])
  );
}

const forget = (id: string) => localStorage.setItem(STORE, JSON.stringify(list().filter((x) => x.id !== id)));

/** Status 0 means the server could not be reached. */
async function call(method: string, path: string, body?: unknown, key?: string) {
  if (!hasServer) throw new PlanError(0, 'No plan server');
  let r: Response;
  try {
    r = await fetch(`${API}/api/plans${path}`, {
      method, signal: AbortSignal.timeout(8000), body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }), ...(key
          && { authorization: `Bearer ${key}` })
      }
    });
  } catch { throw new PlanError(0, 'The plan server is not answering'); }
  const text = await r.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { throw new PlanError(0, 'The plan server is not answering'); }
  if (!r.ok) throw new PlanError(r.status, data?.error ?? 'The plan server refused this');
  return data;
}

const only = ({ title, opponent, map, notes, cards }: Plan): Plan => ({ title, opponent, map, notes, cards });

/** Changes the plan if this browser made it, else saves a new one. Falls back to this browser when the server is down. */
export async function save(plan: Plan, from: Saved | null): Promise<Saved> {
  const mine = from?.key && from.version ? from : null;
  try {
    const r = mine ? await call('PUT', `/${mine.id}`, { ...only(plan), version: mine.version }, mine.key) : await call(
      'POST',
      '',
      only(plan)
    );
    const s: Saved = { ...only(r), id: r.id, version: r.version, key: mine?.key ?? r.editKey };
    keep(s, from?.id.startsWith('local-') ? from.id : undefined);
    return s;
  } catch (e) {
    if (!(e instanceof PlanError) || (e.status !== 0 && e.status !== 500)) throw e;
    // Keep the server's version number, so the next save still goes to the same plan.
    const s: Saved = {
      ...only(plan), ...(mine
        ? { id: mine.id, key: mine.key, version: mine.version }
        : { id: from?.id.startsWith('local-') ? from.id : `local-${crypto.randomUUID()}` })
    };
    keep(s);
    throw new LocalOnly(s);
  }
}

/** The plan is safe, but only in this browser. */
export class LocalOnly extends Error {
  saved: Saved;

  constructor(saved: Saved) {
    super('Saved in this browser only');
    this.saved = saved;
  }
}

export async function open(id: string): Promise<Saved> {
  const here = list().find((p) => p.id === id);
  if (id.startsWith('local-')) {
    if (here) return here;
    throw new PlanError(404, 'Plan not found');
  }
  try {
    const r = await call('GET', `/${encodeURIComponent(id)}`);
    return { ...only(r), id: r.id, version: r.version, key: here?.key };
  } catch (e) {
    if (here && e instanceof PlanError && e.status === 0) return here;
    if (e instanceof PlanError && e.status === 404) throw new PlanError(404, 'Plan not found. Check the link');
    throw e;
  }
}

export async function remove(p: Saved) {
  if (p.key && !p.id.startsWith('local-')) await call(
    'DELETE',
    `/${p.id}`,
    undefined,
    p.key
  ).catch((e) => { if (e.status !== 404) throw e; });
  forget(p.id);
}
