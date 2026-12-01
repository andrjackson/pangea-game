import { describe, expect, it } from 'vitest';
import { botAction, nextBotMove, waitingPlayers } from '../src/bot';
import { applyAction, createGame } from '../src/engine';
import { CARD_TYPES } from '../src/data';
import type { CivId, GameState } from '../src/types';

const CIVS: CivId[] = ['rome', 'japan', 'mali', 'norse'];

function botGame(seed: number, n: number): { s: GameState; moves: number; turns: number } {
  let s = createGame(
    CIVS.slice(0, n).map((civ, i) => ({ name: `Bot ${i + 1}`, civ })),
    seed,
  );
  const all = s.players.map((p) => p.id);
  let moves = 0;
  let steps = 0;
  let turn = s.turn;
  while (s.phase !== 'ended' && moves < 20000) {
    if (s.turn !== turn) {
      turn = s.turn;
      steps = 0;
    }
    const next = nextBotMove(s, all, steps);
    expect(next, `bots stuck at move ${moves} (turn ${s.turn}, queue ${JSON.stringify(s.queue[0] ?? null)})`).not.toBeNull();
    s = applyAction(s, next!.player, next!.action); // throws if a bot ever sends an illegal move
    if (next!.player === s.current) steps++;
    moves++;
    for (const p of s.players) for (const t of CARD_TYPES) expect(p.hand[t]).toBeGreaterThanOrEqual(0);
  }
  return { s, moves, turns: s.turn };
}

describe('test bots', () => {
  for (const [seed, n] of [
    [11, 3],
    [12, 4],
    [13, 3],
    [14, 4],
    [15, 3],
  ] as const) {
    it(`play a whole ${n}-player game to a winner (seed ${seed})`, () => {
      const { s, turns } = botGame(seed, n);
      expect(s.phase).toBe('ended');
      expect(s.winner).not.toBeNull();
      expect(turns).toBeLessThan(400);
    });
  }

  it('wait for a human instead of moving for them', () => {
    let s = createGame(
      CIVS.slice(0, 3).map((civ, i) => ({ name: `P${i}`, civ })),
      5,
    );
    const bots = [1, 2];
    // play setup until it's the human's placement
    while (s.phase === 'setup' && waitingPlayers(s)[0] !== 0) {
      const next = nextBotMove(s, bots)!;
      s = applyAction(s, next.player, next.action);
    }
    expect(waitingPlayers(s)).toEqual([0]);
    expect(nextBotMove(s, bots)).toBeNull();
    expect(botAction(s, 1)).toBeNull();
  });

  it('answer trade offers aimed at them', () => {
    let s = createGame(
      CIVS.slice(0, 3).map((civ, i) => ({ name: `P${i}`, civ })),
      6,
    );
    while (s.phase === 'setup') {
      const p = waitingPlayers(s)[0];
      s = applyAction(s, p, botAction(s, p)!);
    }
    s.rolled = true;
    s.players[0].hand = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 3, paper: 0, cloth: 0, coin: 0 };
    s.players[1].hand = { brick: 0, lumber: 0, wool: 3, grain: 2, ore: 0, paper: 0, cloth: 0, coin: 0 };
    s.players[2].hand = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0, paper: 0, cloth: 0, coin: 0 };
    s = applyAction(s, 0, { type: 'offerTrade', give: { ore: 1 }, get: { wool: 1 } });
    const ans = nextBotMove(s, [1, 2]);
    expect(ans?.action.type).toBe('respondTrade');
  });
});
