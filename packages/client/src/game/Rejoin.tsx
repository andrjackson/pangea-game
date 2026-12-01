import { useState } from 'react';
import { api, type RoomState } from '../net';

/**
 * "Rejoin link" for a seat: shown for your own seat, for any seat with no device connected, and
 * for every seat if you're the host. The link moves that seat to whichever device opens it.
 */
export function RejoinButton({ room, seatIndex }: { room: RoomState; seatIndex: number }) {
  const seat = room.seats[seatIndex];
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!seat || seat.bot || !(room.isHost || seat.isYou || !seat.connected)) return null;
  return (
    <>
      <button
        className={`btn tiny ghost rejoin-btn ${seat.connected && !seat.isYou ? 'host-only' : ''}`}
        title={seat.isYou ? 'Move your seat to another device' : `Make a link that lets ${seat.name} take their seat back on another device`}
        onClick={async (e) => {
          e.stopPropagation();
          setError('');
          try {
            setLink(await api.rejoinLink(seatIndex));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        {seat.isYou ? 'Switch device' : 'Rejoin link'}
      </button>
      {error && <span className="error-text small">{error}</span>}
      {link && <RejoinDialog name={seat.name} isYou={seat.isYou} link={link} onClose={() => setLink(null)} />}
    </>
  );
}

function RejoinDialog({ name, isYou, link, onClose }: { name: string; isYou: boolean; link: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="panel modal" role="dialog" aria-label="Rejoin link" onClick={(e) => e.stopPropagation()}>
        <h3>{isYou ? 'Move your seat to another device' : `Rejoin link for ${name}`}</h3>
        <p className="small">
          Open this link on {isYou ? 'the other device' : `${name}'s new device`}. It works once, within 30 minutes. Whatever browser
          had the seat before will be signed out.
        </p>
        <input className="rejoin-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
        <div className="btn-row end">
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
          <button
            className="btn primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </div>
    </div>
  );
}
