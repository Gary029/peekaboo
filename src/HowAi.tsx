// Part of Boo: "How does Boo know this?".
import type { LiveCheck, ModelCheck } from './Live.tsx';
import { CLEAR } from './live-logic.ts';

const pct = (v: number) => `${Math.round(100 * v)}%`;

/** What Boo's odds are made of, how often they were right, and what they cannot know. */
export function HowAi({ model, crowd, check, chat }: {
  model: ModelCheck | null;
  /** The test of counting positions, for when there is no model. */ crowd?: { named: number; right: number };
  check: LiveCheck | null;
  chat: boolean
}) {
  return <details className="how">
    <summary>How does Boo know this?</summary>
    <dl>
      {model ? <>
          <div>
            <dt>What it learned</dt>
            <dd>A small AI model looked at past pro rounds with a spike plant. It learned which signs came before each
              site: abilities near a site, how new they are, who died there, and how many attackers stand near it.
            </dd>
          </div>
          <div>
            <dt>What it does now</dt>
            <dd>It adds up the signs you tell Boo and gives each site a chance. The count of similar past rounds stands
              beside it. Boo names a site only from {pct(CLEAR)}. Below that, Boo says it is not clear.
            </dd>
          </div>
          <div>
            <dt>How often it was right</dt>
            <dd>We tested it on {model.matches} later matches that it had not seen. It named a site
              in {pct(model.model.named)} of moments and was right {pct(model.model.right)} of the time. Counting alone
              named one in {pct(model.counts.named)} and was right {pct(model.counts.right)}. {model.stand && <><b>When you
                also say where their biggest group stands, Boo takes the middle of the AI and the counts. It named a site
                in {pct(model.stand.boo.named)} of moments and was right {pct(model.stand.boo.right)}.</b> </>}The test knew every ability and kill, so with less
              to go on it will do worse.
            </dd>
          </div>
          <div>
            <dt>Why it forgets</dt>
            <dd>Players move. In our test, a position from ten seconds ago helped no more than none. So Boo drops
              positions after five seconds.
            </dd>
          </div>
        </>
        : <>
          <div>
            <dt>What it does</dt>
            <dd>Boo finds past rounds with the same abilities, or the same number of players near a site, and counts
              where the spike went down. This is counting, not a trained AI.
            </dd>
          </div>
          {check && <div>
            <dt>How often it was right</dt>
            <dd>We tested it on later matches, at 15, 25, 35 and 45 seconds. When Boo named a site and the spike went
              down, it was that site {pct(check.right)} of the time ({check.planted.toLocaleString('en-GB')} answers).
              Always saying the most common site: {pct(check.usual)}. In {pct(1 - check.planted / check.rounds)} of
              those answers there was no plant.{crowd && ` When you also tell where their biggest group stands, Boo named a site in ${pct(crowd.named)} of moments and was right ${pct(
                crowd.right)}, in rounds with a plant.`}</dd>
          </div>}</>}
      <div>
        <dt>Why the odds are the same for every opponent</dt>
        <dd>They come from all teams together. We tested adding each opponent's own rounds, and Boo was not right more
          often: one team has too few rounds. So Boo shows where this opponent planted beside the odds, and tells you
          which of their abilities to watch for.
        </dd>
      </div>
      <div>
        <dt>What it cannot know</dt>
        <dd>It does not see the game or read minds. It knows only what you say, and a team can fake.{model
          && ' The test has only rounds with a plant, and a match that is already in our data is not a fair test.'}</dd>
      </div>
      <div>
        <dt>The words</dt>
        <dd>{chat
          ? 'When Boo does not understand a sentence, another AI (Claude) works out what you meant. The numbers still come from Peekaboo. Do not say anything private.'
          : 'Boo looks for words it knows, such as "near A" or "five against four". No chat AI reads them.'}</dd>
      </div>
    </dl>
  </details>;
}
