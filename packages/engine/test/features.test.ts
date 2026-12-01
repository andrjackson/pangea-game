import { describe, expect, it } from 'vitest';
import { generateBoard, hexNeighbors } from '../src/board';
import { RAIDERS, TOKEN_SEQUENCE } from '../src/data';
import { createGame, upgradeState } from '../src/engine';
import { handSize, suggestDiscard, victoryPoints, vpBreakdown } from '../src/helpers';
import type { GameState } from '../src/types';
import { viewFor } from '../src/view';
import { act, rollWith, setHand, setupGame } from './util';

describe('game options', () => {
  it('a lower victory target ends the game sooner', () => {
    let s = setupGame(42);
    s.options.winVp = 10;
    s.rolled = true;
    s.players[0].shields = 10 - victoryPoints(s, 0) - 1;
    setHand(s, 0, { grain: 2, ore: 3 });
    const v = Number(Object.entries(s.buildings).find(([, b]) => b.owner === 0 && b.kind === 'settlement')![0]);
    s = act(s, 0, { type: 'buildCity', vertex: v });
    expect(s.winner).toBe(0);
  });

  it('rejects targets outside 10–15', () => {
    const players = [
      { name: 'A', civ: 'rome' as const },
      { name: 'B', civ: 'japan' as const },
      { name: 'C', civ: 'mali' as const },
    ];
    expect(() => createGame(players, 1, { winVp: 9 })).toThrow(/between 10 and 15/);
    expect(createGame(players, 1, { winVp: 15 }).options.winVp).toBe(15);
  });

  it('balanced layout never puts 6s and 8s next to each other', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const board = generateBoard({ rng: seed }, 'balanced');
      const red = (n: number | null) => n === 6 || n === 8;
      for (const h of board.hexes) if (red(h.token)) expect(hexNeighbors(board.hexes, h).some((x) => red(x.token))).toBe(false);
      const tokens = board.hexes.filter((h) => h.token !== null).map((h) => h.token).sort((a, b) => a! - b!);
      expect(tokens).toEqual([...TOKEN_SEQUENCE].sort((a, b) => a - b));
    }
  });
});

describe('raider themes', () => {
  it('picks a theme, never Vikings when a Norse player is at the table', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const s = createGame(
        [
          { name: 'A', civ: 'norse' },
          { name: 'B', civ: 'japan' },
          { name: 'C', civ: 'mali' },
        ],
        seed,
      );
      expect(Object.keys(RAIDERS)).toContain(s.raiders);
      expect(s.raiders).not.toBe('vikings');
      seen.add(s.raiders);
    }
    expect(seen.size).toBeGreaterThan(2);
  });
});

describe('production record and stats', () => {
  it('records what each tile paid to whom, and counts it', () => {
    const s = setupGame(42);
    const producing = s.board.hexes.find((h) => h.token !== null && h.id !== s.robber && s.board.vertices.some((v) => v.hexes.includes(h.id) && s.buildings[v.id]))!;
    const red = Math.min(6, producing.token! - 1);
    const after = rollWith(s, red, producing.token! - red, 'politics');
    const rec = after.production!;
    expect(rec.sum).toBe(producing.token);
    expect(rec.items.some((i) => i.hex === producing.id)).toBe(true);
    for (const p of after.players) {
      const fromRecord = rec.items.filter((i) => i.player === p.id).reduce((n, i) => n + handSize(i.cards), 0);
      expect(after.stats.produced[p.id]).toBe(fromRecord);
      expect(handSize(p.hand) - handSize(s.players[p.id].hand)).toBe(fromRecord);
    }
  });

  it('counts trades, steals and played cards', () => {
    let s = setupGame(42);
    s.rolled = true;
    setHand(s, 0, { brick: 1 });
    setHand(s, 1, { ore: 1 });
    s = act(s, 0, { type: 'offerTrade', give: { brick: 1 }, get: { ore: 1 } });
    s = act(s, 1, { type: 'respondTrade', offer: s.trades[0].id, accept: true });
    s = act(s, 0, { type: 'confirmTrade', offer: s.trades[0].id, with: 1 });
    expect(s.stats.trades).toEqual([1, 1, 0]);
    s.players[0].progress = ['highPriest'];
    s.robberActive = true;
    setHand(s, 2, { wool: 2 });
    const v = Number(Object.entries(s.buildings).find(([, b]) => b.owner === 2)![0]);
    const hex = s.board.vertices[v].hexes.find((h) => h !== s.robber)!;
    s = act(s, 0, { type: 'playProgress', card: 'highPriest', params: { hex } });
    expect(s.stats.progressPlayed[0]).toBe(1);
    expect(s.stats.robbed[0]).toBeGreaterThanOrEqual(1);
    expect(s.stats.lostToRobber[2]).toBeGreaterThanOrEqual(1);
  });
});

describe('saves from before these features', () => {
  it('are upgraded with defaults', () => {
    const s = setupGame(42) as Partial<GameState>;
    delete s.options;
    delete s.stats;
    delete s.raiders;
    delete s.production;
    const up = upgradeState(s as GameState);
    expect(up.options.winVp).toBe(13);
    expect(up.stats.produced).toEqual([0, 0, 0]);
    expect(up.raiders).toBe('vikings');
  });
});

describe('VP breakdown', () => {
  it('adds up to the total', () => {
    const s = setupGame(42);
    s.players[1].shields = 2;
    s.players[1].vpCards = ['writing'];
    s.caravan = { hex: 0, owner: 1 };
    const b = vpBreakdown(s, 1);
    expect(b).toMatchObject({ settlements: 1, cities: 2, shields: 2, progress: 1, caravan: 1 });
    expect(b.total).toBe(victoryPoints(s, 1));
  });
});

describe('raid record and notices', () => {
  it('records who held the line or lost a city', () => {
    const s = setupGame(42);
    s.barbarian.position = 6;
    const after = rollWith(s, 2, 3, 'ship');
    expect(after.lastRaid).toMatchObject({ outcome: 'sacked', defense: 0 });
    expect(after.lastRaid!.strength).toBe(3);
    expect([...after.lastRaid!.losers].sort()).toEqual([0, 1, 2]);
    // single-city players lose it automatically and are told privately
    for (const p of [0, 1, 2]) expect(after.notices.some((n) => n.to === p && n.text.includes('sacked your city'))).toBe(true);
  });

  it('tells a robbed player what they lost, and only them', () => {
    let s = setupGame(42);
    s.rolled = true;
    s.robberActive = true;
    s.players[0].progress = ['highPriest'];
    setHand(s, 2, { wool: 1 });
    const v = Number(Object.entries(s.buildings).find(([, b]) => b.owner === 2)![0]);
    const hex = s.board.vertices[v].hexes.find((h) => h !== s.robber && !s.board.vertices.some((x) => x.hexes.includes(h) && s.buildings[x.id]?.owner === 1))!;
    s = act(s, 0, { type: 'playProgress', card: 'highPriest', params: { hex } });
    expect(viewFor(s, 2).notices.map((n) => n.text)).toContain(`${s.players[0].name} stole 1 Wool from you.`);
    expect(viewFor(s, 1).notices).toEqual([]);
    expect(viewFor(s, 0).notices.map((n) => n.text)).toContain(`You stole 1 Wool from ${s.players[2].name}.`);
  });
});

describe('discard suggestion', () => {
  it('sheds surplus and keeps what the next builds need', () => {
    const hand = { brick: 5, lumber: 1, wool: 1, grain: 2, ore: 3, paper: 0, cloth: 0, coin: 1 };
    const out = suggestDiscard(hand, 6, { science: 0, trade: 0, politics: 0 });
    expect(handSize(out)).toBe(6);
    expect(out.brick).toBe(4);
    for (const t of ['brick', 'lumber', 'wool', 'grain', 'ore', 'paper', 'cloth', 'coin'] as const) expect(out[t] ?? 0).toBeLessThanOrEqual(hand[t]);
  });

  it('gives up resources before commodities when nothing is surplus', () => {
    const hand = { brick: 1, lumber: 1, wool: 1, grain: 2, ore: 3, paper: 1, cloth: 1, coin: 1 };
    const out = suggestDiscard(hand, 2, { science: 0, trade: 0, politics: 0 });
    expect((out.paper ?? 0) + (out.cloth ?? 0) + (out.coin ?? 0)).toBe(0);
  });
});
