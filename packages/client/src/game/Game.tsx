import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Action } from '@pangea/engine';
import { api, type RoomState } from '../net';
import { NoticeToasts, RaidBanner } from './Announcements';
import { Board } from './Board';
import { EndScreen } from './EndScreen';
import { RulesReference } from './RulesReference';
import { useAttention, useMuted } from './attention';
import { useSoundEffects } from './sound';
import { buildOptions, computeInteraction, isMyTurn, knightReadiness, myDecision, type Mode } from './interaction';
import { BUILD_KEYS, shortcutKey } from './shortcuts';
import {
  ActionBar,
  DecisionPanel,
  HandBar,
  Improvements,
  LogPanel,
  PlayerList,
  ProgressHand,
  ReportDialog,
  TopBar,
  TradePanel,
  TurnBanner,
  WaitingOn,
} from './Panels';

export function Game({ room }: { room: RoomState }) {
  const view = room.view!;
  const [mode, setMode] = useState<Mode | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, toggleMute] = useMuted();
  const [reporting, setReporting] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [resultsClosed, setResultsClosed] = useState(false);
  useEffect(() => {
    if (view.phase !== 'ended') setResultsClosed(false);
  }, [view.phase]);
  const [notice, setNotice] = useState<string | null>(null);
  useAttention(view, muted);
  useSoundEffects(view, muted);

  // Drop stale modes when the turn or situation changes.
  useEffect(() => {
    if (view.current !== view.me || view.queue.length > 0) setMode(null);
  }, [view.current, view.me, view.queue.length]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const send = useCallback(async (action: Action) => {
    try {
      await api.act(action);
      setMode(null);
      return true;
    } catch (err) {
      setToast((err as Error).message);
      return false;
    }
  }, []);

  // Keyboard shortcuts (listed in the rules reference); they do exactly what the buttons do.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = shortcutKey(e);
      if (!key) return;
      const toggle = (m: Mode) => setMode(mode?.t === m.t ? null : m);
      const myTurn = isMyTurn(view);
      let handled = true;
      if (key === 'Escape') setMode(null);
      else if (key === '?') setRulesOpen(true);
      else if (key === 'r' && myTurn && !view.rolled && !e.repeat) void send({ type: 'roll' });
      else if (key === 'e' && myTurn && view.rolled && !e.repeat) void send({ type: 'endTurn' });
      else if (key === 'm' && myTurn && view.rolled && knightReadiness(view).label !== 'no knights') toggle({ t: 'move' });
      else if ((BUILD_KEYS as readonly string[]).includes(key) && myTurn && view.rolled) {
        const b = buildOptions(view)[Number(key) - 1];
        if (b.enabled) toggle({ t: b.m });
      } else handled = false;
      if (handled && key !== 'Escape') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, mode, send]);

  const interaction = useMemo(() => computeInteraction(view, mode), [view, mode]);
  const decision = myDecision(view);

  const pick = (kind: 'vertex' | 'edge' | 'hex', id: number) => {
    const res = interaction.pick?.(kind, id);
    if (!res) return;
    if (res.mode !== undefined) setMode(res.mode);
    if (res.send) void send(res.send);
  };

  const armoryPicks = mode?.t === 'card' && mode.card === 'armory' ? mode.picks : [];

  return (
    <div className="game">
      <TopBar view={view} muted={muted} onToggleMute={toggleMute} onReport={() => setReporting(true)} onRules={() => setRulesOpen(true)} />
      {rulesOpen && <RulesReference winVp={view.options.winVp} onClose={() => setRulesOpen(false)} />}
      {view.phase === 'ended' && !resultsClosed && <EndScreen view={view} onClose={() => setResultsClosed(true)} />}
      {reporting && (
        <ReportDialog
          onClose={() => setReporting(false)}
          onSend={async (note) => {
            try {
              await api.report(note);
              setNotice('Report saved on the host computer. Thanks!');
              return true;
            } catch (err) {
              setToast((err as Error).message);
              return false;
            }
          }}
        />
      )}
      <main className="table">
        <div className="board-wrap">
          <Board
            view={view}
            targets={interaction.targets}
            selected={interaction.selected}
            onVertex={(id) => pick('vertex', id)}
            onEdge={(id) => pick('edge', id)}
            onHex={(id) => pick('hex', id)}
          />
          <RaidBanner view={view} />
          <NoticeToasts notices={view.notices} />
          {notice && <div className="toast ok">{notice}</div>}
          {toast && (
            <div className="toast" role="alert" onClick={() => setToast(null)}>
              {toast}
            </div>
          )}
        </div>
        <aside className="sidebar">
          <TurnBanner view={view} hint={interaction.hint} onShowResults={() => setResultsClosed(false)} />
          <WaitingOn view={view} />
          {decision && <DecisionPanel view={view} decision={decision} send={send} />}
          <PlayerList view={view} room={room} />
          <TradePanel view={view} send={send} />
          <LogPanel view={view} />
        </aside>
      </main>
      <footer className="dock">
        <div className="dock-left">
          <HandBar view={view} />
          <ProgressHand view={view} send={send} setMode={setMode} />
        </div>
        <Improvements view={view} send={send} setMode={setMode} />
        <ActionBar view={view} send={send} mode={mode} setMode={setMode} armoryPicks={armoryPicks} />
      </footer>
    </div>
  );
}
