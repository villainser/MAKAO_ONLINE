// Kolejność końcowa: najpierw ci, którzy zeszli z kart, potem reszta według liczby kart na ręce.
export function getStandings({ players = [], finishedPlayers = [], handCounts = {}, wins = {} } = {}) {
  const places = new Map(finishedPlayers.map(entry => [entry.playerId, Number(entry.place) || 0]));
  const rank = player => places.get(player.id) || 1000 + Number(handCounts[player.id] || 0);
  return [...players]
    .sort((a, b) => rank(a) - rank(b))
    .map((player, index) => ({
      id: player.id,
      name: player.name,
      place: index + 1,
      cardsLeft: places.has(player.id) ? 0 : Number(handCounts[player.id] || 0),
      wins: Number(wins[player.id] || 0)
    }));
}

// Termin tury w zegarze tego urządzenia; różnica zegarów serwera i telefonu nie ma wtedy znaczenia.
export function getLocalTurnDeadline({ turnDeadlineAt, serverNow, receivedAt } = {}) {
  if (!turnDeadlineAt) return null;
  if (!serverNow || !receivedAt) return turnDeadlineAt;
  return receivedAt + (turnDeadlineAt - serverNow);
}

export function getRemainingSeconds(deadline, now) {
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

export function formatRemaining(seconds) {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function getMakaoCallout(turnEvents = []) {
  const event = [...turnEvents].reverse()
    .find(entry => entry.type === 'makao_declared' || entry.type === 'makao_caught');
  return event ? { type: event.type, playerId: event.playerId, amount: event.amount || 0 } : null;
}
