import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatRemaining, getRemainingSeconds, getStandings } from '../tableRules.js';
import './TableExtras.css';

const URGENT_SECONDS = 10;

export function TurnCountdown({ deadline, isMyTurn }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadline) return undefined;
    const intervalId = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(intervalId);
  }, [deadline]);

  const seconds = getRemainingSeconds(deadline, now);
  if (seconds === null) return null;
  const urgent = seconds <= URGENT_SECONDS;
  return (
    <span
      className={`turn-countdown ${urgent ? 'turn-countdown-urgent' : ''}`}
      role="timer"
      aria-label={`${isMyTurn ? 'Twój czas' : 'Czas gracza'}: ${seconds} s`}
    >
      {seconds > 0 ? formatRemaining(seconds) : 'Czas minął'}
    </span>
  );
}

export function MakaoCallout({ callout, playerName }) {
  if (!callout) return null;
  const caught = callout.type === 'makao_caught';
  // Portal: warstwa stołu ma własny porządek nakładania i stosy kart zasłaniałyby komunikat.
  return createPortal(
    <div className={`makao-callout ${caught ? 'makao-callout-caught' : ''}`} role="status">
      <strong>{caught ? 'Złapany!' : 'Makao!'}</strong>
      <span>{caught ? `${playerName} dobiera ${callout.amount}` : playerName}</span>
    </div>,
    document.body
  );
}

export function Standings({ entries, myPlayerId }) {
  const showWins = entries.some(entry => entry.wins > 0);
  return (
    <ol className="game-over-standings">
      {entries.map(entry => (
        <li key={entry.id} className={entry.id === myPlayerId ? 'game-over-me' : ''}>
          <span className="game-over-place">{entry.place}</span>
          <strong>{entry.name}</strong>
          {entry.cardsLeft > 0 && <span>kart: {entry.cardsLeft}</span>}
          {showWins && <span className="game-over-wins">wygrane: {entry.wins}</span>}
        </li>
      ))}
    </ol>
  );
}

export function GameOverPanel({ title, isWinner, room, gameState, players, myPlayerId, isHost, onRematch, onLobby, onLeave }) {
  const standings = getStandings({
    players,
    finishedPlayers: gameState.finishedPlayers,
    handCounts: gameState.handCounts,
    wins: room.stats?.wins
  });
  const absent = players.filter(player => !player.isOnline);

  return createPortal(
    <section className="game-over-panel" role="dialog" aria-labelledby="game-over-title">
      <h2 id="game-over-title" className={isWinner ? 'game-over-title-win' : ''}>{title}</h2>
      <Standings entries={standings} myPlayerId={myPlayerId} />
      <div className="game-over-buttons">
        {isHost && (
          <button className="btn btn-primary" type="button" onClick={onRematch} disabled={absent.length > 0}>
            Rewanż
          </button>
        )}
        {isHost && (
          <button className="btn btn-secondary" type="button" onClick={onLobby}>
            Wróć do lobby
          </button>
        )}
        <button className="btn btn-secondary" type="button" onClick={onLeave}>
          Opuść pokój
        </button>
      </div>
      {absent.length > 0
        ? <p>Czekamy na: {absent.map(player => player.name).join(', ')}</p>
        : !isHost && <p>Rewanż zaczyna host</p>}
    </section>,
    document.body
  );
}
