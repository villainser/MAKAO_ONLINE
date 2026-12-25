import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RoomManager } from "../RoomManager.js";
import { GameEngine } from "../GameEngine.js";
import { EVENTS } from "../shared/constants.js";
import { hasPlayerMessage, toWireMessage } from "../shared/errorMessages.js";

const card = (rank, suit, id = `${rank}_${suit}`) => ({ cardInstanceId: id, rank, suit, deckIndex: 0 });

function startGame({ players = 2, settings = {} } = {}) {
  const emitted = [];
  const io = { to: target => ({ emit: (event, payload) => emitted.push({ target, event, payload }) }) };
  const manager = new RoomManager(io, { enableTurnTimerMonitor: false });
  const room = manager.createRoom("s0", "Gracz 0", "gracz_0", { settings });
  for (let i = 1; i < players; i += 1) {
    manager.joinRoom(room.id, `s${i}`, `Gracz ${i}`, `gracz_${i}`);
    manager.toggleReady(`s${i}`);
  }
  manager.startGame("s0");
  assert.equal(room.status, "playing");
  const state = room.gameState;
  state.currentPlayerIndex = state.turnOrder.indexOf("gracz_0");
  state.activeEffect = null;
  state.skipTurns = {};
  state.topCard = card("9", "hearts", "top");
  GameEngine.refreshTurnTimer(state, true);
  return { manager, room, state, emitted };
}

const act = (manager, socketId, actionType, version, data = {}) => new Promise(resolve => {
  manager.handleReliableGameAction(socketId, {
    actionId: `${actionType}_${socketId}_${Math.random()}`, actionType, expectedStateVersion: version, data
  }, resolve);
});

test("zgłoszenie Makao przechodzi mimo ruchu rywala wykonanego w tej samej chwili", async () => {
  const { manager, state } = startGame();
  state.hands.gracz_0 = [card("5", "clubs")];
  state.makao.gracz_0 = { declared: false, declareUntil: Date.now() + 4000, canBeCaughtAt: Date.now() + 4000, catchUntil: Date.now() + 8000 };
  state.currentPlayerIndex = state.turnOrder.indexOf("gracz_1");
  const seen = state.stateVersion;
  state.drawPile.push(card("6", "clubs", "obca"));
  assert.equal((await act(manager, "s1", EVENTS.DRAW_CARD, seen)).success, true);
  assert.ok(state.stateVersion > seen);

  const response = await act(manager, "s0", EVENTS.DECLARE_MAKAO, seen);
  assert.equal(response.success, true);
  assert.equal(state.makao.gracz_0.declared, true);
});

test("złapanie Makao przechodzi mimo nieaktualnej wersji, a zagranie karty nie", async () => {
  const { manager, state } = startGame({ players: 3 });
  state.hands.gracz_1 = [card("5", "clubs")];
  state.makao.gracz_1 = { declared: false, declareUntil: Date.now() - 10, canBeCaughtAt: Date.now() - 10, catchUntil: Date.now() + 4000 };
  const seen = state.stateVersion;
  GameEngine.recordHistory(state, "draw_card", { playerId: "gracz_0" });
  const played = await act(manager, "s0", EVENTS.PLAY_CARDS, seen, { cardIds: [state.hands.gracz_0[0].cardInstanceId] });
  assert.equal(played.code, "STATE_VERSION_MISMATCH");
  assert.equal((await act(manager, "s2", EVENTS.CATCH_MAKAO, seen, { targetPlayerId: "gracz_1" })).success, true);
  assert.equal(state.hands.gracz_1.length, 6);
});

test("po limicie czasu serwer dobiera kartę i oddaje turę", () => {
  const { manager, room, state } = startGame({ settings: { turnTimeLimitSeconds: 30 } });
  state.drawPile.push(card("5", "clubs", "niepasujaca"));
  const cards = state.hands.gracz_0.length;
  manager.checkExpiredTurnTimers(state.turnDeadlineAt + 500);
  assert.equal(state.hands.gracz_0.length, cards, "sekunda zapasu na opóźnienie sieci");
  manager.checkExpiredTurnTimers(state.turnDeadlineAt + 1500);
  assert.equal(room.gameState.hands.gracz_0.length, cards + 1);
  assert.equal(GameEngine.getCurrentPlayerId(room.gameState), "gracz_1");
  assert.equal(room.gameState.moveHistory.at(-1).details.timedOut, true);
  assert.ok(room.gameState.turnDeadlineAt > Date.now() + 25000);
});

test("po limicie karta pasująca zostaje na ręce, a następny krok pasuje", () => {
  const { manager, state } = startGame({ settings: { turnTimeLimitSeconds: 30 } });
  state.drawPile.push(card("9", "clubs", "pasujaca"));
  const late = state.turnDeadlineAt + 1500;
  manager.checkExpiredTurnTimers(late);
  assert.equal(GameEngine.getCurrentPlayerId(state), "gracz_0");
  manager.checkExpiredTurnTimers(late + 1000);
  assert.equal(GameEngine.getCurrentPlayerId(state), "gracz_1");
  assert.ok(state.hands.gracz_0.some(entry => entry.cardInstanceId === "pasujaca"));
});

test("kara po limicie nadal wpada po jednej karcie na krok", () => {
  const { manager, state } = startGame({ settings: { turnTimeLimitSeconds: 30 } });
  state.topCard = card("3", "hearts", "top3");
  state.activeEffect = { type: "draw_penalty", amount: 3, targetPlayerId: "gracz_0", sourceCards: [] };
  state.drawPile.push(card("5", "clubs", "k3"), card("6", "clubs", "k2"), card("7", "clubs", "k1"));
  const cards = state.hands.gracz_0.length;
  const late = state.turnDeadlineAt + 1500;
  const sizes = [0, 1, 2].map(step => {
    manager.checkExpiredTurnTimers(late + step * 1000);
    return state.hands.gracz_0.length - cards;
  });
  assert.deepEqual(sizes, [1, 2, 3]);
  assert.equal(GameEngine.getCurrentPlayerId(state), "gracz_1");
});

test("bez limitu i w czasie pauzy serwer nie gra za nikogo", () => {
  for (const settings of [{}, { turnTimeLimitSeconds: 30 }]) {
    const { manager, state } = startGame({ settings });
    if (settings.turnTimeLimitSeconds) manager.handlePauseGame("s0");
    const version = state.stateVersion;
    manager.checkExpiredTurnTimers(Date.now() + 10 * 60 * 1000);
    assert.equal(state.stateVersion, version);
  }
});

test("tura, która od razu wraca do tego samego gracza, dostaje pełny czas", () => {
  const { state } = startGame({ settings: { turnTimeLimitSeconds: 30 } });
  state.skipTurns = { gracz_1: 1 };
  state.turnStartedAt = Date.now() - 29000;
  state.turnDeadlineAt = Date.now() + 1000;
  GameEngine.advanceTurn(state);
  GameEngine.refreshTurnTimer(state);
  assert.equal(GameEngine.getCurrentPlayerId(state), "gracz_0");
  assert.ok(state.turnDeadlineAt > Date.now() + 25000);
});

test("rewanż rusza jednym kliknięciem, liczy statystyki i kontynuuje numery wersji", () => {
  const { manager, room, state } = startGame({ players: 3 });
  state.gameOver = true;
  state.winnerId = "gracz_1";
  state.stateVersion = 40;
  room.players.forEach(player => { player.isReady = false; });

  manager.startGame("s1", { rematch: true });
  assert.equal(room.gameState, state, "rewanż uruchamia host");
  manager.startGame("s0", { rematch: true });

  assert.notEqual(room.gameState, state);
  assert.equal(room.gameState.gameOver, false);
  assert.equal(room.gameNumber, 2);
  assert.ok(room.gameState.stateVersion > 40);
  assert.equal(room.gameState.moveHistory.at(-1).version, room.gameState.stateVersion);
  assert.deepEqual([room.stats.gamesPlayed, room.stats.wins.gracz_1], [1, 1]);
});

test("rewanż czeka na nieobecnych i nie przerywa trwającej partii", () => {
  const { manager, room, state, emitted } = startGame();
  manager.startGame("s0", { rematch: true });
  assert.equal(room.gameState, state);
  state.gameOver = true;
  manager.handleDisconnect("s1");
  manager.startGame("s0", { rematch: true });
  assert.equal(room.gameState, state);
  assert.match(emitted.filter(entry => entry.event === EVENTS.ERROR).at(-1).payload.message, /Nie wszyscy są przy stole/);
});

test("archiwum pokoju trzyma tylko trzy ostatnie partie", () => {
  const { manager, room } = startGame();
  for (let i = 0; i < 6; i += 1) {
    room.gameState.gameOver = true;
    manager.startGame("s0", { rematch: true });
  }
  assert.equal(room.completedGameLogs.length, 3);
  assert.equal(room.completedGameLogs.at(-1).gameNumber, 6);
  assert.equal(room.completedGameLogs[0].stateSnapshots, undefined);
});

test("każdy angielski błąd silnika i pokoju ma polski odpowiednik", () => {
  const missing = [];
  for (const file of ["GameEngine.js", "RoomManager.js"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const [, message] of source.matchAll(/new Error\("([^"]+)"\)/g)) {
      if (/[ąćęłńóśźż]/i.test(message) || /debug/i.test(message)) continue;
      if (/\b(the|is|not|must|cannot|can|already|has|invalid|missing|no|game|player|room)\b/i.test(message) && !hasPlayerMessage(message)) {
        missing.push(message);
      }
    }
  }
  assert.deepEqual(missing, []);
  assert.equal(toWireMessage("It's not your turn."), "Teraz gra ktoś inny.");
  assert.equal(toWireMessage("Room not found"), "Room not found", "starsze aplikacje czyszczą sesję po tym tekście");
});
