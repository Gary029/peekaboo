// Read-only tools for AI programs (MCP).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { STYLES, type Style } from '../../src/round.ts';
import { BadInput } from './plan.ts';
import { LIMITS, type Rounds } from './rounds.ts';

/** Peekaboo for AI tools such as Claude, Junie or AI Assistant in WebStorm. Read-only: no plans, no accounts, nothing is saved. */
export function makeMcp(rounds: Rounds) {
  const build = () => {
    const s = new McpServer(
      { name: 'peekaboo', version: '0.1.0' },
      {
        instructions: `Scouting help for the VALORANT team Cloud9 GC, from counts of past matches${rounds.siteNames.length
          ? ` on ${rounds.siteNames.join(', ')}`
          : ''}. Start with list_teams. ${LIMITS}`
      }
    );
    const look = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      map = z.enum(rounds.siteNames as [string, ...string[]]),
      team = z.string().max(40).describe('Team name from list_teams, for example "FlyQuest Red"');
    const answer = (make: () => unknown) => {
      try {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(make())
            }
          ]
        };
      } catch (e) {
        if (!(e instanceof BadInput)) throw e;
        return { isError: true, content: [{ type: 'text' as const, text: e.message }] };
      }
    };
    const choice = {
      opponent: team,
      map,
      opponent_side: z.enum(['attack', 'defend']),
      play_styles: z.record(z.string().max(40), z.enum(Object.keys(STYLES) as [Style, ...Style[]])).optional().describe(
        'What if: a play style for some players, by name. Our own setting, not data.'),
      agents: z.record(z.string().max(40), z.string().max(40)).optional().describe(
        'What if: another agent for some players, by name, for example {"evv": "jett"}')
    };
    type Choice = {
      opponent: string;
      map: string;
      opponent_side: 'attack' | 'defend';
      play_styles?: Record<string, Style>;
      agents?: Record<string, string>
    };
    const spec = (c: Choice, more: object = {}) => {
      const picks: Record<string, { agent?: string; style?: Style }> = {},
        who = (n: string) => {
          const id = rounds.playerId(n);
          if (!id) throw new BadInput(`Unknown player: ${n}`);
          return (picks[id] ??= {});
        };
      for (const [n, style] of Object.entries(c.play_styles ?? {})) who(n).style = style;
      for (const [n, agent] of Object.entries(c.agents ?? {})) who(n).agent = agent.toLowerCase();
      return rounds.readSpec({ team: c.opponent, map: c.map, side: c.opponent_side, picks, ...more });
    };
    s.registerTool(
      'list_teams',
      {
        title: 'List teams',
        description: 'Teams, their latest line-up, and how many rounds and matches the data has on each map and side.',
        annotations: look
      },
      () => answer(rounds.teams)
    );
    s.registerTool(
      'rare_plays',
      {
        title: 'Rare plays',
        description: 'Ability uses that were very unusual for that player, with the match and round to watch. Unusual does not mean good.',
        inputSchema: { team, map },
        annotations: look
      },
      (a) => answer(() => rounds.rare(a.team, a.map))
    );
    s.registerTool(
      'after_the_plant',
      {
        title: 'After the plant',
        description: 'What happens once the spike is down: rounds won by players alive (all teams on this map), where this team plants, and which abilities its players use then.',
        inputSchema: { team, map },
        annotations: look
      },
      (a) => answer(() => rounds.spike(a.team, a.map))
    );
    s.registerTool(
      'practice_round',
      {
        title: 'Play a practice round',
        description: 'One round of the opponent\'s bots against Cloud9 GC\'s bots, second by second: abilities, places and who would meet. The same round number and choices always give the same round, also on the website.',
        inputSchema: {
          ...choice,
          round: z.number().int().min(1).max(1_000_000).default(1),
          surprise: z.boolean().default(true).describe('Add one rare play from the opponent')
        },
        annotations: look
      },
      (a) => answer(() => rounds.describe(spec(a, { seed: a.round, surprise: a.surprise })))
    );
    s.registerTool(
      'try_100_rounds',
      {
        title: 'Try 100 rounds',
        description: 'Plays 100 bot rounds and gives averages: how many opponents are near each site at 20 seconds, and which opponents Cloud9 GC would meet most. A summary of the past, not a forecast.',
        inputSchema: choice,
        annotations: look
      },
      (a) => answer(() => rounds.many(spec(a)))
    );
    s.registerTool(
      'what_usually_follows', {
        title: 'What usually follows',
        description: 'For a round in progress, in review or training: which site usually follows these signs, what the opponent usually uses next, and how often rounds with these numbers are won. Counts of past rounds, not a prediction. Not for use by teams during official matches.',
        annotations: look,
        inputSchema: {
          team,
          map,
          opponent_side: z.enum(['attack', 'defend']),
          seconds: z.number().int().min(0).max(100).optional(),
          abilities_near: z.record(z.string().max(1), z.number().int().min(0).max(9)).default({}).describe(
            'Different abilities the opponent used near each site so far, for example {"A": 2}'),
          players_near: z.record(z.string().max(1), z.number().int().min(0).max(5)).default({}).describe(
            'Opponents standing near each site right now, if they attack, for example {"A": 3}'),
          cloud9_alive: z.number().int().min(1).max(5).default(5),
          opponent_alive: z.number().int().min(1).max(5).default(5),
          spike_down_at: z.string().max(1).optional().describe('Site letter'),
          asking_about: z.string().max(1).optional().describe('Site letter')
        }
      },
      (a) => answer(() => {
        const { say, facts, clear } = rounds.likelyNow(
          a.team,
          a.map,
          {
            side: a.opponent_side,
            t: a.seconds,
            near: a.abilities_near,
            stand: a.players_near,
            us: a.cloud9_alive,
            them: a.opponent_alive,
            plant: a.spike_down_at,
            site: a.asking_about
          }
        );
        return { answer: say, facts, clear };
      })
    );
    return s;
  };
  // Every request stands alone, so nothing is remembered between callers.
  return async (req: IncomingMessage, res: ServerResponse, body: unknown) => {
    const server = build(),
      transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport as Parameters<McpServer['connect']>[0]);
    await transport.handleRequest(req, res, body);
  };
}
