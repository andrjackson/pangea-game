import { useEffect, useMemo, useState } from 'react';
import {
  BARBARIAN_STEPS,
  CARD_NAMES,
  CARD_TYPES,
  CITY_COMMODITY,
  COSTS,
  KNIGHT_NAMES,
  LIMITS,
  PROGRESS,
  PROGRESS_HAND_LIMIT,
  TERRAIN_RESOURCE,
  TRACKS,
  TRACK_INFO,
  type Hand,
  type ProgressDef,
  type Terrain,
} from '@pangea/engine';
import { CardIcon } from '../art/tiles';
import { TERRAIN_NAME } from '../art/tiles';
import { SHORTCUTS } from './shortcuts';

const SECTIONS = [
  ['turn', 'Your turn'],
  ['costs', 'Building'],
  ['production', 'Production'],
  ['improve', 'City improvements'],
  ['knights', 'Knights'],
  ['raiders', 'Raiders'],
  ['robber', 'Sevens & the robber'],
  ['trade', 'Trading'],
  ['cards', 'Progress cards'],
  ['score', 'Scoring'],
  ['keys', 'Keyboard'],
] as const;
type SectionId = (typeof SECTIONS)[number][0];

function Cost({ cost }: { cost: Partial<Hand> }) {
  return (
    <span className="rule-cost">
      {CARD_TYPES.filter((t) => cost[t]).map((t) => (
        <span key={t} className="rule-cost-item" title={CARD_NAMES[t]}>
          {cost[t]! > 1 && <b>{cost[t]}×</b>}
          <CardIcon type={t} size={16} />
          {CARD_NAMES[t]}
        </span>
      ))}
    </span>
  );
}

function CardEntry({ def }: { def: ProgressDef }) {
  return (
    <li className="rule-card" style={{ ['--track' as string]: TRACK_INFO[def.track].color }}>
      <div className="rule-card-head">
        <b>{def.name}</b>
        <span className="muted small">
          {TRACK_INFO[def.track].name} · ×{def.count}
          {def.vp ? ' · victory point' : ''}
          {def.beforeRoll ? ' · before rolling' : ''}
        </span>
      </div>
      <div className="small">{def.text}</div>
    </li>
  );
}

/** Pangea's rules at a glance, built from the same constants the engine uses. */
export function RulesReference({ winVp, onClose, initial = 'turn' }: { winVp: number; onClose: () => void; initial?: SectionId }) {
  const [section, setSection] = useState<SectionId>(initial);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const [query, setQuery] = useState('');
  const cards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(PROGRESS).filter((d) => !q || d.name.toLowerCase().includes(q) || d.text.toLowerCase().includes(q));
  }, [query]);

  let body: JSX.Element;
  switch (section) {
    case 'turn':
      body = (
        <>
          <p>
            First to <b>{winVp} victory points</b> on their own turn wins. Each turn:
          </p>
          <ol>
            <li>
              <b>Before rolling</b> you may play <i>Augury</i> to choose the number dice.
            </li>
            <li>
              <b>Roll</b> the red and yellow number dice and the event die. The event die is resolved first: three faces move the raiders one step closer;
              the other three open a city gate (Science, Trade or Politics), and everyone whose improvement level in that track is high enough draws a
              progress card.
            </li>
            <li>
              <b>Production</b>: every tile showing the rolled number pays its neighbors (see Production). A 7 pays nothing and triggers discards (see
              Sevens).
            </li>
            <li>
              <b>Act in any order</b>: trade, build, improve cities, use knights, play any number of progress cards.
            </li>
            <li>
              <b>End your turn.</b> You may hold at most {PROGRESS_HAND_LIMIT} progress cards when you do (victory point cards don't count).
            </li>
          </ol>
          <p className="muted small">Setup: everyone places a settlement and road, then in reverse order a city and road. The city collects one resource per tile it touches.</p>
        </>
      );
      break;
    case 'costs':
      body = (
        <table className="rule-table">
          <tbody>
            <tr>
              <th>Road</th>
              <td>
                <Cost cost={COSTS.road} />
              </td>
              <td className="muted small">{LIMITS.roads} each</td>
            </tr>
            <tr>
              <th>Settlement (1 VP)</th>
              <td>
                <Cost cost={COSTS.settlement} />
              </td>
              <td className="muted small">{LIMITS.settlements} each, not next to another building</td>
            </tr>
            <tr>
              <th>City (2 VP)</th>
              <td>
                <Cost cost={COSTS.city} />
              </td>
              <td className="muted small">replaces a settlement; {LIMITS.cities} each</td>
            </tr>
            <tr>
              <th>City wall</th>
              <td>
                <Cost cost={COSTS.wall} />
              </td>
              <td className="muted small">+2 to your hand limit on a 7; {LIMITS.walls} each</td>
            </tr>
            <tr>
              <th>Knight</th>
              <td>
                <Cost cost={COSTS.knight} />
              </td>
              <td className="muted small">placed as an inactive {KNIGHT_NAMES[1]} next to your road</td>
            </tr>
            <tr>
              <th>Activate a knight</th>
              <td>
                <Cost cost={COSTS.activate} />
              </td>
              <td className="muted small">it can act from your next turn</td>
            </tr>
            <tr>
              <th>Promote a knight</th>
              <td>
                <Cost cost={COSTS.promote} />
              </td>
              <td className="muted small">once per knight per turn</td>
            </tr>
          </tbody>
        </table>
      );
      break;
    case 'production':
      body = (
        <>
          <p>A settlement takes 1 resource from each touching tile that produces. A city takes 2, and on three terrains the second one is a commodity:</p>
          <table className="rule-table">
            <tbody>
              {(Object.keys(TERRAIN_RESOURCE) as Terrain[])
                .filter((t) => TERRAIN_RESOURCE[t])
                .map((t) => {
                  const r = TERRAIN_RESOURCE[t]!;
                  const c = CITY_COMMODITY[t];
                  return (
                    <tr key={t}>
                      <th>{TERRAIN_NAME[t]}</th>
                      <td>
                        Settlement: <Cost cost={{ [r]: 1 }} />
                      </td>
                      <td>
                        City: <Cost cost={c ? { [r]: 1, [c]: 1 } : { [r]: 2 }} />
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <p className="muted small">The tile with the robber produces nothing. The desert never produces.</p>
        </>
      );
      break;
    case 'improve':
      body = (
        <>
          <p>
            Spend commodities to improve your cities (you need at least one city). Level <i>n</i> costs <i>n</i> of that track's commodity, up to level 5.
          </p>
          <table className="rule-table">
            <thead>
              <tr>
                <th>Track</th>
                <th>Commodity</th>
                <th>Level 3 ability</th>
              </tr>
            </thead>
            <tbody>
              {TRACKS.map((t) => (
                <tr key={t}>
                  <th style={{ color: TRACK_INFO[t].color }}>{TRACK_INFO[t].name}</th>
                  <td>
                    <Cost cost={{ [TRACK_INFO[t].commodity]: 1 }} />
                  </td>
                  <td>
                    <b>{TRACK_INFO[t].ability}</b>: {TRACK_INFO[t].abilityText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            <b>Metropolis:</b> the first player to reach level 4 in a track turns one of their cities into that track's metropolis (+2 VP, safe from
            raiders). Reaching level 5 first takes it from a level-4 holder. Going past level 3 needs a city that isn't already a metropolis.
          </p>
          <p>
            <b>Progress cards:</b> when the event die shows a track's gate, you draw that track's card if your level is at least 1 and the red die is at most
            your level + 1:
          </p>
          <table className="rule-table compact">
            <tbody>
              {[1, 2, 3, 4, 5].map((l) => (
                <tr key={l}>
                  <th>Level {l}</th>
                  <td>red die 1–{l + 1}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
      break;
    case 'knights':
      body = (
        <>
          <p>
            Knights come in three levels: {KNIGHT_NAMES[1]} (strength 1), {KNIGHT_NAMES[2]} (2) and {KNIGHT_NAMES[3]} (3, needs the Citadel: Politics level
            3). You may have {LIMITS.knightsPerLevel} of each level.
          </p>
          <p>An active knight that wasn't activated this turn may take one action per turn, which makes it inactive again:</p>
          <ul>
            <li>
              <b>Move</b> along your roads to an empty intersection.
            </li>
            <li>
              <b>Displace</b> a weaker enemy knight it can reach along your roads; its owner moves it along their own roads, or removes it if it has
              nowhere to go.
            </li>
            <li>
              <b>Chase the robber</b> from a tile it stands next to (once the robber is awake), and steal as usual.
            </li>
          </ul>
          <p className="muted small">Enemy knights block your roads for the longest road, just like buildings.</p>
        </>
      );
      break;
    case 'raiders':
      body = (
        <>
          <p>
            The raiders move one step on each raider face of the event die. After {BARBARIAN_STEPS} steps they land: their <b>strength</b> is the number of
            cities on the island (metropolises included); the <b>defense</b> is the total level of all active knights.
          </p>
          <ul>
            <li>
              <b>Defense holds:</b> the single top defender earns a Shield of Pangea (+1 VP). If several tie, each draws a progress card from a track of their
              choice.
            </li>
            <li>
              <b>Raiders win:</b> among players with an ordinary city, those who contributed the least each lose one city (it becomes a settlement, and its wall
              is lost). Metropolises are never sacked.
            </li>
            <li>Afterwards every knight becomes inactive and the raiders start over. The first landing also wakes the robber.</li>
          </ul>
        </>
      );
      break;
    case 'robber':
      body = (
        <>
          <p>
            On a 7, everyone holding more than <b>7 cards</b> (resources and commodities, plus 2 per city wall they own) discards half, rounded down.
          </p>
          <p>
            Until the raiders first land, the robber sleeps on the desert and 7s only cause discards. After that, the roller moves the robber to any other tile
            and steals one random card from a player with a building there. The robber's tile produces nothing.
          </p>
        </>
      );
      break;
    case 'trade':
      body = (
        <>
          <ul>
            <li>
              <b>Bank:</b> 4 of one card for 1 of any card (resources and commodities alike).
            </li>
            <li>
              <b>Harbors:</b> a 3:1 harbor trades any 3 of a kind; a 2:1 harbor trades 2 of its resource.
            </li>
            <li>
              <b>Also 2:1:</b> the Caravan's tile resource while you hold it, the card named by Monsoon Winds this turn, and any commodity once you have the
              Counting House (Trade level 3).
            </li>
            <li>
              <b>Players:</b> only with whoever's turn it is, and both sides must give at least one card.
            </li>
          </ul>
        </>
      );
      break;
    case 'cards':
      body = (
        <>
          <input className="rule-search" placeholder="Search cards…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search progress cards" />
          {TRACKS.map((t) => {
            const list = cards.filter((d) => d.track === t);
            if (!list.length) return null;
            return (
              <div key={t}>
                <h4 style={{ color: TRACK_INFO[t].color }}>{TRACK_INFO[t].name}</h4>
                <ul className="rule-cards">
                  {list.map((d) => (
                    <CardEntry key={d.id} def={d} />
                  ))}
                </ul>
              </div>
            );
          })}
          {!cards.length && <p className="muted">No card matches.</p>}
        </>
      );
      break;
    case 'score':
      body = (
        <table className="rule-table">
          <tbody>
            <tr>
              <th>Settlement</th>
              <td>1</td>
            </tr>
            <tr>
              <th>City</th>
              <td>2</td>
            </tr>
            <tr>
              <th>Metropolis</th>
              <td>4 in total (the city's 2, plus 2)</td>
            </tr>
            <tr>
              <th>Longest road (5+ connected roads)</th>
              <td>2</td>
            </tr>
            <tr>
              <th>Shield of Pangea (top defender)</th>
              <td>1 each</td>
            </tr>
            <tr>
              <th>Writing, Law Code</th>
              <td>1 each, revealed when drawn</td>
            </tr>
            <tr>
              <th>Holding the Caravan</th>
              <td>1</td>
            </tr>
            <tr>
              <th>To win</th>
              <td>{winVp} on your own turn</td>
            </tr>
          </tbody>
        </table>
      );
      break;
    case 'keys':
      body = (
        <>
          <table className="rule-table shortcuts">
            <tbody>
              {SHORTCUTS.map((k) => (
                <tr key={k.keys}>
                  <th>
                    <kbd>{k.keys}</kbd>
                  </th>
                  <td>{k.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Shortcuts do the same as the buttons, only when that button could be used. They're ignored while you type in a box.</p>
        </>
      );
      break;
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="panel modal rules" role="dialog" aria-label="Rules reference" onClick={(e) => e.stopPropagation()}>
        <div className="rules-head">
          <h2>How to play</h2>
          <button className="btn tiny ghost" onClick={onClose} aria-label="Close rules">
            ✕
          </button>
        </div>
        <div className="rules-layout">
          <nav className="rules-nav">
            {SECTIONS.map(([id, label]) => (
              <button key={id} className={`rules-tab ${section === id ? 'on' : ''}`} onClick={() => setSection(id)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="rules-body">{body}</div>
        </div>
      </div>
    </div>
  );
}
