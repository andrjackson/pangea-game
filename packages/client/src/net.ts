import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { Action, CivId, GameOptions, PlayerView } from '@pangea/engine';

export interface SeatInfo {
  /** Game player index once the game has started. */
  player: number | null;
  name: string;
  civ: CivId | null;
  isHost: boolean;
  isYou: boolean;
  /** A test bot the server plays for. */
  bot: boolean;
  connected: boolean;
}

export interface RoomState {
  code: string;
  started: boolean;
  isHost: boolean;
  options: GameOptions;
  seats: SeatInfo[];
  view: PlayerView | null;
}

const SESSION_KEY = 'pangea:session';

export const socket = io({ autoConnect: true, transports: ['websocket', 'polling'] });

interface Saved {
  code: string;
  token: string;
}

function loadSession(): Saved | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function saveSession(s: Saved | null): void {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode: sessions just won't survive a reload */
  }
}

type Reply = { ok: true; code?: string; token?: string; key?: string } | { ok: false; error: string };

function emit(event: string, payload: unknown): Promise<Reply> {
  return new Promise((resolve) => {
    socket.timeout(10000).emit(event, payload, (err: Error | null, res: Reply) => {
      if (err) resolve({ ok: false, error: 'The server did not answer. Is it still running?' });
      else resolve(res);
    });
  });
}

async function must(event: string, payload: unknown): Promise<Reply & { ok: true }> {
  const res = await emit(event, payload);
  if (!res.ok) throw new Error(res.error);
  return res;
}

export const api = {
  async create(name: string) {
    const res = await must('create', { name });
    saveSession({ code: res.code!, token: res.token! });
  },
  async join(code: string, name: string) {
    const res = await must('join', { code: code.trim().toUpperCase(), name });
    saveSession({ code: res.code!, token: res.token! });
  },
  pickCiv: (civ: CivId) => must('pickCiv', { civ }),
  start: () => must('start', {}),
  act: (action: Action) => must('action', { action }),
  report: (note: string) => must('report', { note }),
  rematch: () => must('rematch', {}),
  addBot: () => must('addBot', {}),
  removeBot: (seat: number) => must('removeBot', { seat }),
  setOptions: (opts: Partial<GameOptions>) => must('setOptions', opts),
  /** A one-time link that moves a seat to another device. */
  async rejoinLink(seat: number): Promise<string> {
    const res = await must('rejoinLink', { seat });
    return `${window.location.origin}/?rejoin=${res.code}.${res.key}`;
  },
  async leave() {
    await emit('leave', {});
    saveSession(null);
    window.location.reload();
  },
  forget() {
    saveSession(null);
    window.location.reload();
  },
};

/** A rejoin link in the address bar (?rejoin=CODE.KEY), used once on first connect. */
let pendingRejoin: { code: string; key: string } | null = (() => {
  const raw = new URLSearchParams(window.location.search).get('rejoin');
  if (!raw || !raw.includes('.')) return null;
  const [code, key] = raw.split('.');
  return { code, key };
})();

export function useConnection(): { room: RoomState | null; connected: boolean; resuming: boolean; notice: string | null } {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [resuming, setResuming] = useState(() => loadSession() !== null || pendingRejoin !== null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onRoom = (r: RoomState) => setRoom(r);
    const onConnect = async () => {
      setConnected(true);
      if (pendingRejoin) {
        const claim = pendingRejoin;
        pendingRejoin = null;
        window.history.replaceState(null, '', window.location.pathname);
        const res = await emit('claim', claim);
        if (res.ok) {
          saveSession({ code: res.code!, token: res.token! });
          setResuming(false);
          return;
        }
        setNotice(res.error);
      }
      const saved = loadSession();
      if (!saved) {
        setResuming(false);
        return;
      }
      const res = await emit('resume', saved);
      if (!res.ok) {
        saveSession(null);
        setRoom(null);
      }
      setResuming(false);
    };
    const onDisconnect = () => setConnected(false);
    const onKicked = (msg: { message: string }) => {
      saveSession(null);
      setRoom(null);
      setNotice(`${msg.message} This browser has left the game.`);
    };
    socket.on('room', onRoom);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('kicked', onKicked);
    if (socket.connected) void onConnect();
    return () => {
      socket.off('room', onRoom);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('kicked', onKicked);
    };
  }, []);

  return { room, connected, resuming, notice };
}
