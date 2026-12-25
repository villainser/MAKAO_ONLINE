import assert from 'node:assert/strict';
import test from 'node:test';
import { formatRemaining, getLocalTurnDeadline, getMakaoCallout, getRemainingSeconds, getStandings } from '../src/tableRules.js';
import { shouldRetryReliableAction } from '../src/useReliableGameActions.js';
import { normalizeServerAddress } from '../src/inviteUtils.js';
import { getHumanMoveErrorMessage } from '../src/gameFeelRules.js';

test('klasyfikacja: kolejność schodzenia z kart, potem liczba kart na ręce', () => {
  const standings = getStandings({
    players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'd', name: 'D' }],
    finishedPlayers: [{ playerId: 'c', place: 1 }, { playerId: 'a', place: 2 }],
    handCounts: { a: 0, b: 7, c: 0, d: 2 },
    wins: { c: 3 }
  });
  assert.deepEqual(standings.map(entry => entry.id), ['c', 'a', 'd', 'b']);
  assert.equal(standings[0].wins, 3);
  assert.equal(standings[3].cardsLeft, 7);
});

test('odliczanie nie zależy od różnicy zegarów telefonu i serwera', () => {
  const deadline = getLocalTurnDeadline({ turnDeadlineAt: 1_030_000, serverNow: 1_000_000, receivedAt: 5_000 });
  assert.equal(deadline, 35_000);
  assert.equal(getRemainingSeconds(deadline, 5_000), 30);
  assert.equal(getRemainingSeconds(deadline, 99_000), 0);
  assert.equal(getLocalTurnDeadline({ turnDeadlineAt: null }), null);
  assert.equal(formatRemaining(75), '1:15');
});

test('okrzyk Makao pochodzi z najnowszego zdarzenia', () => {
  assert.equal(getMakaoCallout([{ type: 'player_left' }]), null);
  assert.equal(getMakaoCallout([
    { type: 'makao_declared', playerId: 'a' }, { type: 'makao_caught', playerId: 'b', amount: 5 }
  ]).playerId, 'b');
});

test('ruch odrzucony przez limit żądań jest ponawiany', () => {
  assert.equal(shouldRetryReliableAction({ success: false, retryable: true, code: 'RATE_LIMITED' }), true);
  assert.equal(shouldRetryReliableAction({ success: false, code: 'ACTION_REJECTED' }), false);
});

test('angielski błąd ze starszego serwera pokazuje się po polsku', () => {
  assert.equal(getHumanMoveErrorMessage("It's not your turn."), 'Teraz gra ktoś inny.');
});

test('HTTP zostaje tylko w sieci lokalnej i dla strony, z której działa gra', () => {
  for (const local of ['http://192.168.1.9:3001', 'http://localhost:3001', 'http://10.0.2.2:3101', 'http://172.20.0.3', 'http://nas.local']) {
    assert.equal(normalizeServerAddress(local), local);
  }
  assert.equal(normalizeServerAddress('192.168.1.9:3001'), 'http://192.168.1.9:3001');
  assert.equal(normalizeServerAddress('http://makao.example.com'), 'https://makao.example.com');
  assert.equal(normalizeServerAddress('203.0.113.10'), 'https://203.0.113.10');
  assert.equal(normalizeServerAddress('http://localhost.example.com', ''), 'https://localhost.example.com');
  assert.equal(normalizeServerAddress('http://10.example.com', ''), 'https://10.example.com');
  assert.equal(normalizeServerAddress('http://203.0.113.10', 'http://203.0.113.10'), 'http://203.0.113.10');
});
