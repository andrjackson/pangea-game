/**
 * Simple test bots. They exist so one person can play a whole game alone and exercise every
 * screen; they are deliberately plain, not strong. Every move is checked against the real rules
 * before it is returned, so a bot can never send an illegal action.
 */
import { COMMODITIES, COSTS, LIMITS, PHYSICIAN_COST, PROGRESS, RESOURCES, TERRAIN_RESOURCE, TRACKS, TRACK_COMMODITY } from './data';
import { activeDecisions, applyAction, RuleError, setupSeat } from './engine';
import {
  bankRate,
  canPlaceSetupRoad,
  distanceRuleOk,
  handLimit,
  handSize,
  hasCards,
  legalKnightSpots,
  legalRoadSpots,
  legalSettlementSpots,
  legalSetupSpots,
  metropolisCandidates,
  ownedKnights,
  ownedVertices,
  pieceCounts,
  playerHexes,
  suggestDiscard,
  victoryPoints,
} from './helpers';
import type { Action, CardType, Commodity, Decision, GameState, Hand, ProgressId, Resource, Track } from './types';

const pips = (token: number | null) => (token ? 6 - Math.abs(7 - token) : 0);

function legal(s: GameState, p: number, a: Action): boolean {
  try {
    applyAction(s, p, a);
    return true;
  } catch (err) {
    if (err instanceof RuleError) return false;
    throw err;
  }
}

/** First legal action among the candidates. */
function firstLegal(s: GameState, p: number, candidates: (Action | null | undefined)[]): Action | null {
  for (const a of candidates) if (a && legal(s, p, a)) return a;
  return null;
}

function vertexScore(s: GameState, v: number, preferCity = false): number {
  const vert = s.board.vertices[v];
  let score = 0;
  const kinds = new Set<string>();
  for (const h of vert.hexes) {
    const hex = s.board.hexes[h];
    score += pips(hex.token);
    if (TERRAIN_RESOURCE[hex.terrain]) kinds.add(hex.terrain);
    if (preferCity && (hex.terrain === 'forest' || hex.terrain === 'pasture' || hex.terrain === 'mountains') && hex.token) score += 2;
  }
  return score + kinds.size + (vert.harbor ? 1 : 0);
}

function best<T>(items: T[], score: (t: T) => number): T | undefined {
  let top: T | undefined;
  let topScore = -Infinity;
  for (const it of items) {
    const sc = score(it);
    if (sc > topScore) {
      topScore = sc;
      top = it;
    }
  }
  return top;
}

/** How promising a road is: the best open building spot at or just beyond its far end. */
function roadScore(s: GameState, p: number, e: number): number {
  const edge = s.board.edges[e];
  let top = 0;
  for (const end of [edge.a, edge.b]) {
    if (s.buildings[end]?.owner === p) continue;
    if (distanceRuleOk(s, end) && !s.knights[end]) top = Math.max(top, vertexScore(s, end));
    for (const n of s.board.vertices[end].adj) if (distanceRuleOk(s, n)) top = Math.max(top, vertexScore(s, n) * 0.7);
  }
  return top;
}

function missing(hand: Hand, cost: Partial<Hand>): CardType[] {
  const out: CardType[] = [];
  for (const [t, n] of Object.entries(cost) as [CardType, number][]) for (let i = hand[t]; i < n; i++) out.push(t);
  return out;
}

/** What the bot is saving for right now. */
function goal(s: GameState, p: number): Partial<Hand> {
  const counts = pieceCounts(s, p);
  if (counts.settlements > 0 && counts.cities < LIMITS.cities) return COSTS.city;
  if (legalSettlementSpots(s, p).length && counts.settlements < LIMITS.settlements) return COSTS.settlement;
  return COSTS.knight;
}

// ---------------------------------------------------------------------------
// who is the game waiting on?
// ---------------------------------------------------------------------------

/** Players the game is waiting on right now (setup placer, decision makers, or the current player). */
export function waitingPlayers(s: GameState): number[] {
  if (s.phase === 'ended') return [];
  if (s.phase === 'setup') return [setupSeat(s)];
  const active = activeDecisions(s);
  if (active.length) return [...new Set(active.map((d) => d.player))];
  return [s.current];
}

// ---------------------------------------------------------------------------
// decisions
// ---------------------------------------------------------------------------

function robberHex(s: GameState, p: number): number {
  const scores = s.board.hexes.map((h) => {
    if (h.id === s.robber) return -Infinity;
    let sc = 0;
    for (const v of s.board.vertices) {
      if (!v.hexes.includes(h.id)) continue;
      const b = s.buildings[v.id];
      if (!b) continue;
      const w = b.kind === 'city' ? 2 : 1;
      sc += b.owner === p ? -10 * w : w * (1 + pips(h.token));
    }
    return sc;
  });
  return scores.indexOf(Math.max(...scores));
}

function richest(s: GameState, candidates: number[]): number {
  return best(candidates, (o) => victoryPoints(s, o) * 100 + handSize(s.players[o].hand))!;
}

function mostHeld<T extends CardType>(hand: Hand, types: readonly T[]): T | undefined {
  return best(
    types.filter((t) => hand[t] > 0),
    (t) => hand[t],
  );
}

function decide(s: GameState, p: number, d: Decision): Action | null {
  const me = s.players[p];
  const hand = me.hand;
  switch (d.kind) {
    case 'discard':
      return { type: 'discard', cards: suggestDiscard(hand, d.count, me.improvements) };
    case 'giveCards':
      return { type: 'giveCards', cards: suggestDiscard(hand, d.count, me.improvements) };
    case 'moveRobber':
      return { type: 'moveRobber', hex: robberHex(s, p) };
    case 'steal':
      return { type: 'steal', victim: richest(s, d.candidates) };
    case 'pickResource': {
      const need = missing(hand, goal(s, p)).find((t): t is Resource => (RESOURCES as string[]).includes(t));
      return { type: 'pickResource', resource: need ?? 'ore' };
    }
    case 'loseCity': {
      const cities = metropolisCandidates(s, p);
      return { type: 'loseCity', vertex: best(cities, (v) => -vertexScore(s, v))! };
    }
    case 'pickTrack': {
      const t = best(
        TRACKS.filter((x) => s.decks[x].length),
        (x) => me.improvements[x],
      );
      return { type: 'pickTrack', track: t ?? 'science' };
    }
    case 'discardProgress':
      return { type: 'discardProgress', card: me.progress[0] };
    case 'relocateKnight':
      return { type: 'relocateKnight', vertex: d.options[0] };
    case 'harborLevyOffer':
      return { type: 'harborLevyOffer', resource: mostHeld(hand, RESOURCES) ?? null };
    case 'harborLevyReturn':
      return { type: 'harborLevyReturn', commodity: mostHeld(hand, COMMODITIES) ?? 'paper' };
    case 'tributeTake': {
      const theirs = { ...s.players[d.target].hand };
      const cards: Partial<Hand> = {};
      for (let i = 0; i < d.count; i++) {
        const t = mostHeld(theirs, [...RESOURCES, ...COMMODITIES]);
        if (!t) break;
        theirs[t]--;
        cards[t] = (cards[t] ?? 0) + 1;
      }
      return { type: 'tributeTake', cards };
    }
    case 'informantTake':
      return { type: 'informantTake', card: s.players[d.target].progress[0] };
    case 'turncoatRemove': {
      const ks = ownedKnights(s, p);
      return { type: 'turncoatRemove', vertex: best(ks, (v) => -s.knights[v].level)! };
    }
    case 'turncoatPlace':
      return { type: 'turncoatPlace', vertex: legalKnightSpots(s, p)[0] ?? null };
    case 'envoyRebuild':
      return { type: 'envoyRebuild', edge: best(legalRoadSpots(s, p), (e) => roadScore(s, p, e)) ?? null };
  }
}

// ---------------------------------------------------------------------------
// turns
// ---------------------------------------------------------------------------

function cardPlay(s: GameState, p: number, card: ProgressId): Action | null {
  const me = s.players[p];
  const others = s.players.filter((o) => o.id !== p).map((o) => o.id);
  const myVp = victoryPoints(s, p);
  const play = (params = {}) => ({ type: 'playProgress', card, params }) as Action;
  switch (card) {
    case 'canals':
    case 'deepShafts': {
      const terrain = card === 'canals' ? 'fields' : 'mountains';
      return playerHexes(s, p).some((h) => s.board.hexes[h].terrain === terrain) ? play() : null;
    }
    case 'marketCorner': {
      const need = missing(me.hand, goal(s, p)).find((t): t is Resource => (RESOURCES as string[]).includes(t));
      return play({ resource: need ?? 'ore' });
    }
    case 'guildCharter':
      return play({ commodity: best([...COMMODITIES], (c) => -me.hand[c]) as Commodity });
    case 'warHorn':
      return s.barbarian.position >= 4 && ownedKnights(s, p).some((v) => !s.knights[v].active) ? play() : null;
    case 'roadCorps':
      return legalRoadSpots(s, p).length ? play() : null;
    case 'masterMason': {
      const v = ownedVertices(s, p, 'city').find((x) => !s.buildings[x].wall);
      return v !== undefined ? play({ vertex: v }) : null;
    }
    case 'physician': {
      const v = best(ownedVertices(s, p, 'settlement'), (x) => vertexScore(s, x));
      return v !== undefined && hasCards(me.hand, PHYSICIAN_COST) ? play({ vertex: v }) : null;
    }
    case 'unrest':
      return others.some((o) => victoryPoints(s, o) >= myVp) ? play() : null;
    case 'dynasticMarriage':
      return others.some((o) => victoryPoints(s, o) > myVp) ? play() : null;
    case 'tribute': {
      const t = others.find((o) => victoryPoints(s, o) > myVp && handSize(s.players[o].hand) > 0);
      return t !== undefined ? play({ target: t }) : null;
    }
    case 'informant': {
      const t = others.find((o) => s.players[o].progress.length > 0);
      return t !== undefined ? play({ target: t }) : null;
    }
    case 'highPriest':
      return s.robberActive ? play({ hex: robberHex(s, p) }) : null;
    case 'caravan': {
      const h = best(
        playerHexes(s, p).filter((x) => s.board.hexes[x].terrain !== 'desert'),
        (x) => pips(s.board.hexes[x].token),
      );
      return h !== undefined ? play({ hex: h }) : null;
    }
    default:
      return null; // the rest are held (and discarded if over the limit)
  }
}

function turnAction(s: GameState, p: number, steps: number): Action {
  if (!s.rolled) return { type: 'roll' };
  const end: Action = { type: 'endTurn' };
  if (steps > 40) return firstLegal(s, p, [end, { type: 'discardProgress', card: s.players[p].progress[0] }]) ?? end;
  const me = s.players[p];
  const hand = me.hand;
  const counts = pieceCounts(s, p);

  const myCities = ownedVertices(s, p, 'city');
  const myKnights = ownedKnights(s, p);
  const strength = myKnights.reduce((n, v) => n + (s.knights[v].active ? s.knights[v].level : 0), 0);
  const raidSoon = s.barbarian.position >= 4;

  const candidates: (Action | null | undefined)[] = [];

  // 1. progress cards worth playing now
  for (const card of me.progress) candidates.push(cardPlay(s, p, card));

  // 2. a city on the best settlement
  if (hasCards(hand, COSTS.city)) {
    const v = best(ownedVertices(s, p, 'settlement'), (x) => vertexScore(s, x));
    if (v !== undefined) candidates.push({ type: 'buildCity', vertex: v });
  }

  // 3. city improvements
  for (const t of [...TRACKS].sort((a, b) => me.improvements[b] - me.improvements[a])) {
    const level = me.improvements[t];
    if (level >= 5 || !myCities.length) continue;
    const metroCity = metropolisCandidates(s, p)[0];
    candidates.push({ type: 'improve', track: t, vertex: level + 1 >= 4 && s.metropolis[t] !== p ? metroCity : undefined });
  }

  // 4. defend against raiders
  if (raidSoon && strength < Math.max(1, myCities.length)) {
    const sleeper = myKnights.find((v) => !s.knights[v].active);
    if (sleeper !== undefined) candidates.push({ type: 'activateKnight', vertex: sleeper });
    const spot = legalKnightSpots(s, p)[0];
    if (spot !== undefined) candidates.push({ type: 'buildKnight', vertex: spot });
  }

  // 5. a settlement on the best open spot
  const spot = best(legalSettlementSpots(s, p), (v) => vertexScore(s, v));
  if (spot !== undefined) candidates.push({ type: 'buildSettlement', vertex: spot });

  // 6. a free road (Road Corps), or a road toward a new spot if there is nowhere to settle yet
  const roads = legalRoadSpots(s, p);
  if (roads.length && (s.flags.freeRoads > 0 || (spot === undefined && counts.roads < LIMITS.roads))) {
    candidates.push({ type: 'buildRoad', edge: best(roads, (e) => roadScore(s, p, e))! });
  }

  // 7. walls when holding lots of cards
  if (handSize(hand) > handLimit(s, p) - 2) {
    const v = myCities.find((x) => !s.buildings[x].wall);
    if (v !== undefined) candidates.push({ type: 'buildWall', vertex: v });
  }

  // 8. a knight or two in peacetime, if there is spare wool and ore
  if (myKnights.length < 2 && hand.wool >= 2 && hand.ore >= 4) {
    const k = legalKnightSpots(s, p)[0];
    if (k !== undefined) candidates.push({ type: 'buildKnight', vertex: k });
  }

  // 9. one bank trade toward the goal, giving up something the goal doesn't use
  const target = goal(s, p);
  const need = missing(hand, target);
  if (need.length) {
    const give = best(
      [...RESOURCES, ...COMMODITIES].filter((t) => !(t in target) && hand[t] >= bankRate(s, p, t, s.flags.monsoon)),
      (t) => hand[t] - bankRate(s, p, t, s.flags.monsoon),
    );
    if (give) candidates.push({ type: 'bankTrade', give, get: need[0] });
  }

  // 10. stay under the progress card limit
  if (me.progress.length > 4) candidates.push({ type: 'discardProgress', card: me.progress[0] });

  return firstLegal(s, p, candidates) ?? end;
}

// ---------------------------------------------------------------------------
// trades
// ---------------------------------------------------------------------------

/** A bot answers offers aimed at it: yes if it gives up spare cards for ones its goal needs. */
function tradeResponse(s: GameState, p: number): Action | null {
  if (s.phase !== 'play' || !s.rolled || s.queue.length) return null;
  const target = goal(s, p);
  const need = new Set(missing(s.players[p].hand, target));
  for (const o of s.trades) {
    const forMe = o.to === p || (o.to === null && o.from !== p && !o.accepted.includes(p) && !o.declined.includes(p));
    if (!forMe) continue;
    // the bot would receive o.give and pay o.get
    const gains = (Object.keys(o.give) as CardType[]).some((t) => need.has(t));
    const paysSpare = (Object.entries(o.get) as [CardType, number][]).every(([t, n]) => !(t in target) || s.players[p].hand[t] - n >= (target[t] ?? 0));
    const accept = gains && paysSpare && hasCards(s.players[p].hand, o.get);
    const a: Action = { type: 'respondTrade', offer: o.id, accept };
    if (legal(s, p, a)) return a;
  }
  return null;
}

// ---------------------------------------------------------------------------
// entry points
// ---------------------------------------------------------------------------

/** The next move for bot `p`, or null if the game isn't waiting on it. Always legal. */
export function botAction(s: GameState, p: number, stepsThisTurn = 0): Action | null {
  if (s.phase === 'ended') return null;
  if (s.phase === 'setup') {
    if (setupSeat(s) !== p) return null;
    if (s.setup.awaiting === 'building') {
      const second = s.setup.index >= s.players.length;
      const v = best(legalSetupSpots(s), (x) => vertexScore(s, x, second))!;
      return { type: 'setupBuilding', vertex: v };
    }
    const from = s.setup.lastVertex!;
    const edges = s.board.edges.filter((e) => canPlaceSetupRoad(s, e.id, from)).map((e) => e.id);
    return { type: 'setupRoad', edge: best(edges, (e) => roadScore(s, p, e))! };
  }
  const d = activeDecisions(s).find((x) => x.player === p);
  if (d) {
    const a = decide(s, p, d);
    if (a && legal(s, p, a)) return a;
    return fallbackDecision(s, p, d);
  }
  if (s.queue.length) return null;
  if (s.current === p) return turnAction(s, p, stepsThisTurn);
  return tradeResponse(s, p);
}

/** If the preferred choice for a decision is somehow illegal, try every simple option. */
function fallbackDecision(s: GameState, p: number, d: Decision): Action | null {
  const tries: Action[] = [];
  switch (d.kind) {
    case 'moveRobber':
      for (const h of s.board.hexes) tries.push({ type: 'moveRobber', hex: h.id });
      break;
    case 'relocateKnight':
      for (const v of d.options) tries.push({ type: 'relocateKnight', vertex: v });
      break;
    case 'loseCity':
      for (const v of ownedVertices(s, p, 'city')) tries.push({ type: 'loseCity', vertex: v });
      break;
    case 'pickTrack':
      for (const t of TRACKS as Track[]) tries.push({ type: 'pickTrack', track: t });
      break;
    case 'turncoatPlace':
      tries.push({ type: 'turncoatPlace', vertex: null });
      break;
    case 'envoyRebuild':
      tries.push({ type: 'envoyRebuild', edge: null });
      break;
    case 'harborLevyReturn':
      for (const c of COMMODITIES) tries.push({ type: 'harborLevyReturn', commodity: c });
      break;
    case 'discardProgress':
      for (const c of s.players[p].progress) tries.push({ type: 'discardProgress', card: c });
      break;
    default:
      break;
  }
  return firstLegal(s, p, tries);
}

/** Picks which bot moves next, and its move. Trade answers come first so humans aren't kept waiting. */
export function nextBotMove(s: GameState, bots: number[], stepsThisTurn = 0): { player: number; action: Action } | null {
  if (!bots.length || s.phase === 'ended') return null;
  for (const b of bots) {
    if (s.current === b) continue;
    const a = tradeResponse(s, b);
    if (a) return { player: b, action: a };
  }
  for (const p of waitingPlayers(s)) {
    if (!bots.includes(p)) continue;
    const a = botAction(s, p, stepsThisTurn);
    if (a) return { player: p, action: a };
  }
  return null;
}

// re-export for tests
export const _bot = { vertexScore, goal, PROGRESS, TRACK_COMMODITY };
