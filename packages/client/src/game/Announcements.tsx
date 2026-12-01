import { useEffect, useRef, useState } from 'react';
import { RAIDERS, type Notice, type PlayerView, type RaidRecord } from '@pangea/engine';
import { RaiderArt } from '../art/raiders';

const names = (view: PlayerView, ids: number[]) => {
  const n = ids.map((i) => (i === view.me ? 'you' : view.players[i].name));
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
};

/** Shown to everyone for a few seconds when raiders land. Not replayed on page load. */
export function RaidBanner({ view }: { view: PlayerView }) {
  const seen = useRef<number | null>(view.lastRaid?.seq ?? null);
  const [raid, setRaid] = useState<RaidRecord | null>(null);
  useEffect(() => {
    const r = view.lastRaid;
    if (!r || r.seq === seen.current) return;
    seen.current = r.seq;
    setRaid(r);
    const t = setTimeout(() => setRaid(null), 8000);
    return () => clearTimeout(t);
  }, [view.lastRaid]);
  if (!raid) return null;

  const theme = RAIDERS[view.raiders];
  let headline: string;
  let detail: string;
  if (raid.outcome === 'defended') {
    headline = 'The island holds!';
    if (raid.shield !== null) {
      const who = raid.shield === view.me ? 'You earn' : `${view.players[raid.shield].name} earns`;
      detail = `${who} a Shield of Pangea (+1 VP) as top defender.`;
    } else {
      detail = `${names(view, raid.tied)} tie as top defenders and each draw a progress card.`;
    }
  } else if (raid.outcome === 'sacked') {
    headline = `${theme.name} sack the island!`;
    const lose = raid.losers.length === 1 && raid.losers[0] !== view.me ? 'loses a city' : 'each lose a city';
    detail = raid.losers.length === 1 && raid.losers[0] === view.me ? 'You lose a city.' : `${names(view, raid.losers)} ${lose}.`;
  } else {
    headline = `${theme.name} land, but find nothing to take.`;
    detail = 'Nobody defended, and there were no cities to sack.';
  }

  return (
    <div className={`raid-banner ${raid.outcome}`} role="status" onClick={() => setRaid(null)}>
      <RaiderArt theme={view.raiders} width={84} />
      <div>
        <div className="raid-banner-title">{headline}</div>
        <div className="raid-banner-score">
          Raiders <b>{raid.strength}</b> vs. defenders <b>{raid.defense}</b>
        </div>
        <div>{detail}</div>
        <div className="small muted">All knights stand down.</div>
      </div>
    </div>
  );
}

/** Private notices ("Ana stole 1 Wool from you") as short-lived toasts. */
export function NoticeToasts({ notices }: { notices: Notice[] }) {
  const seen = useRef<number>(Math.max(0, ...notices.map((n) => n.seq)));
  const [shown, setShown] = useState<Notice[]>([]);
  useEffect(() => {
    const fresh = notices.filter((n) => n.seq > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((n) => n.seq));
    setShown((s) => [...s, ...fresh].slice(-4));
    const ids = new Set(fresh.map((n) => n.seq));
    const t = setTimeout(() => setShown((s) => s.filter((n) => !ids.has(n.seq))), 7000);
    return () => clearTimeout(t);
  }, [notices]);
  if (!shown.length) return null;
  return (
    <div className="notice-toasts" aria-live="polite">
      {shown.map((n) => (
        <div key={n.seq} className="notice-toast" onClick={() => setShown((s) => s.filter((x) => x.seq !== n.seq))}>
          {n.text}
        </div>
      ))}
    </div>
  );
}
