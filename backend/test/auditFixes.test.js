import assert from "node:assert/strict";
import test from "node:test";
import { GameEngine } from "../GameEngine.js";
import { RoomManager } from "../RoomManager.js";
import { createRequestLimiter, getClientAddress } from "../requestLimits.js";
import { EFFECT_TYPES, EVENTS, QUEEN_REQUEST_MODES } from "../shared/constants.js";

class MockIo {
  constructor() { this.emitted = []; }
  to(target) {
    return { emit: (event, payload) => this.emitted.push({ target, event, payload }) };
  }
  last(target, event) {
    return this.emitted.filter(entry => entry.target === target && entry.event === event).at(-1)?.payload;
  }
}

const card = (rank, suit) => ({ cardInstanceId: `d0_${rank}_${suit}`, rank, suit, deckIndex: 0 });

function requestState(hands, request, settings = {}) {
  const ids = Object.keys(hands);
  const state = GameEngine.initializeGame(ids.map(id => ({ id })), { deckCount: 1, firstPlayerId: ids[0], ...settings });
  state.hands = hands;
  state.topCard = card("ace", "hearts");
  state.activeEffect = { requesterPlayerId: ids.at(-1), targetPlayerId: ids[0], ...request };
  return state;
}

function startRoom(count = 2) {
  const io = new MockIo();
  const manager = new RoomManager(io, { enableTurnTimerMonitor: false });
  const room = manager.createRoom("s1", "Gracz 1", "p1");
  for (let i = 2; i <= count; i += 1) {
    manager.joinRoom(room.id, `s${i}`, `Gracz ${i}`, `p${i}`);
    manager.toggleReady(`s${i}`);
  }
  manager.startGame("s1");
  room.gameState.currentPlayerIndex = 0;
  return { io, manager, room };
}

const suitRequest = { type: EFFECT_TYPES.SUIT_REQUEST, requestedSuit: "spades" };

test("a last jack without a request passes the suit request on instead of freezing the table", () => {
  const state = requestState({
    a: [card("jack", "spades")], b: [card("5", "clubs"), card("6", "clubs")], c: [card("7", "clubs"), card("8", "clubs")]
  }, suitRequest);
  state.makao = { a: { declared: true } };
  GameEngine.processPlayCards(state, "a", { cardIds: ["d0_jack_spades"] });
  assert.equal(GameEngine.getCurrentPlayerId(state), "b");
  assert.equal(state.activeEffect.targetPlayerId, "b");
  assert.doesNotThrow(() => GameEngine.processDrawCard(state, "b"));
});

test("a jack without a request does not give its player a second turn", () => {
  const state = requestState({
    a: [card("jack", "spades"), card("5", "hearts"), card("6", "hearts")], b: [card("5", "clubs")], c: [card("7", "clubs")]
  }, suitRequest);
  GameEngine.processPlayCards(state, "a", { cardIds: ["d0_jack_spades"] });
  assert.equal(GameEngine.getCurrentPlayerId(state), "b");
});

test("a queen that cannot cancel requests still passes the request on", () => {
  const state = requestState({
    a: [card("queen", "spades"), card("5", "hearts"), card("6", "hearts")], b: [card("5", "clubs")], c: [card("7", "clubs")]
  }, suitRequest, { queenRequestMode: QUEEN_REQUEST_MODES.BLOCKED_BY_REQUEST });
  GameEngine.processPlayCards(state, "a", { cardIds: ["d0_queen_spades"] });
  assert.equal(state.activeEffect.targetPlayerId, "b");
  assert.equal(GameEngine.getCurrentPlayerId(state), "b");
});

for (const [name, request, answers] of [
  ["ace suit", suitRequest, [card("5", "spades"), card("6", "spades"), card("7", "spades")]],
  ["jack rank", { type: EFFECT_TYPES.RANK_REQUEST, requestedRank: "7" }, [card("7", "spades"), card("7", "clubs"), card("7", "hearts")]]
]) {
  test(`${name} request asks every player and ends after the requester`, () => {
    const spare = [card("9", "clubs"), card("9", "hearts"), card("10", "clubs"), card("10", "hearts"), card("8", "clubs"), card("8", "hearts")];
    const state = requestState({
      a: [answers[0], ...spare.slice(0, 2)], b: [answers[1], ...spare.slice(2, 4)], c: [answers[2], ...spare.slice(4)]
    }, request);
    for (const [index, playerId] of ["a", "b", "c"].entries()) {
      assert.equal(state.activeEffect.targetPlayerId, playerId);
      GameEngine.processPlayCards(state, playerId, { cardIds: [answers[index].cardInstanceId] });
    }
    assert.equal(state.activeEffect, null);
    assert.equal(GameEngine.getCurrentPlayerId(state), "a");
  });

  test(`any queen cancels the ${name} request and any card may follow it`, () => {
    const state = requestState({
      a: [card("queen", "diamonds"), card("5", "hearts"), card("6", "hearts")],
      b: [card("9", "clubs"), card("10", "clubs"), card("8", "clubs")],
      c: [card("8", "hearts")]
    }, request);
    GameEngine.processPlayCards(state, "a", { cardIds: ["d0_queen_diamonds"] });
    assert.equal(state.activeEffect, null);
    assert.doesNotThrow(() => GameEngine.processPlayCards(state, "b", { cardIds: ["d0_9_clubs"] }));
  });
}

test("a draw penalty ends when no card is left to draw", () => {
  const { manager, room } = startRoom();
  const state = room.gameState;
  state.drawPile = [card("5", "clubs")];
  state.discardPile = [];
  state.topCard = card("2", "hearts");
  state.activeEffect = { type: EFFECT_TYPES.DRAW_PENALTY, amount: 5, battleSuit: "hearts", targetPlayerId: "p1" };
  manager.handleDrawCard("s1");
  assert.ok(room.gameState.activeEffect);
  manager.handleDrawCard("s1");
  assert.equal(room.gameState.activeEffect, null);
  assert.equal(GameEngine.getCurrentPlayerId(room.gameState), "p2");
  const last = room.gameState.moveHistory.at(-1).details;
  assert.equal(last.drawnCount, 0);
  assert.equal(last.acceptedPenalty, true);
});

test("only the drawing player learns which card was drawn", () => {
  const { io, manager, room } = startRoom();
  const state = room.gameState;
  state.topCard = card("5", "hearts");
  state.drawPile.push(card("queen", "spades"));
  manager.handleDrawCard("s1");
  assert.equal(io.last("s1", EVENTS.GAME_STATE_UPDATE).drawnCardInstanceId, "d0_queen_spades");
  const rival = io.last("s2", EVENTS.GAME_STATE_UPDATE);
  assert.equal(rival.drawnCardInstanceId, null);
  assert.equal(JSON.stringify(rival).includes("queen_spades"), false);

  for (const type of ["request_draw_counter", "penalty_draw_counter", "auto_draw_playable"]) {
    const event = { type, playerId: "p1", drawnCard: { rank: "queen", suit: "spades" } };
    assert.equal(manager.eventForPlayer(event, "p2").drawnCard, undefined);
    assert.ok(manager.eventForPlayer(event, "p1").drawnCard);
  }
});

test("the host cannot deal again during a game", () => {
  const { io, manager, room } = startRoom();
  const hands = JSON.stringify(room.gameState.hands);
  manager.startGame("s1");
  assert.equal(room.gameNumber, 1);
  assert.equal(JSON.stringify(room.gameState.hands), hands);
  assert.match(io.last("s1", EVENTS.ERROR).message, /Partia już trwa/);
});

test("player names are plain bounded text and ids are validated", () => {
  const manager = new RoomManager(new MockIo(), { enableTurnTimerMonitor: false });
  const room = manager.createRoom("s1", { evil: 1 }, "p1");
  assert.equal(room.players[0].name, "Gracz");
  manager.joinRoom(room.id, "s2", `  Łucja\n\u202E ${"x".repeat(900000)}`, "p2");
  assert.ok(room.players[1].name.startsWith("Łucja x"));
  assert.ok(room.players[1].name.length <= 40);
  for (const id of [{}, 5, "__proto__", "constructor", "a".repeat(129), "a b"]) {
    assert.throws(() => manager.joinRoom(room.id, "s3", "X", id), { code: "INVALID_CLIENT_ID" });
  }
});

test("one socket keeps at most one room and abandoned rooms can expire", () => {
  const manager = new RoomManager(new MockIo(), { enableTurnTimerMonitor: false });
  for (let i = 0; i < 20; i += 1) manager.createRoom("s1", "Ala", "p1");
  assert.equal(manager.rooms.size, 1);
  manager.handleDisconnect("s1");
  manager.cleanupExpiredOfflineRooms(Date.now() + 48 * 60 * 60 * 1000);
  assert.equal(manager.rooms.size, 0);
});

test("entering another room never abandons an active game", () => {
  const { manager, room } = startRoom();
  assert.throws(() => manager.createRoom("s1", "Ala", "p1"), { code: "ALREADY_IN_ROOM" });
  assert.throws(() => manager.joinRoom(room.id, "s1", "Drugi", "p9"));
  assert.equal(room.players.length, 2);
  assert.equal(room.gameState.gameOver, false);
});

test("room count is bounded and codes avoid lookalike characters", () => {
  const manager = new RoomManager(new MockIo(), { enableTurnTimerMonitor: false, maxRooms: 2 });
  const first = manager.createRoom("s1", "A", "p1");
  manager.createRoom("s2", "B", "p2");
  assert.match(first.id, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.throws(() => manager.createRoom("s3", "C", "p3"), { code: "ROOM_LIMIT_REACHED" });
});

test("a removed player is told about it and cannot rejoin during the cooldown", () => {
  const io = new MockIo();
  const manager = new RoomManager(io, { enableTurnTimerMonitor: false });
  const room = manager.createRoom("s1", "Ala", "p1");
  manager.joinRoom(room.id, "s2", "Bartek", "p2");
  manager.handleRemovePlayer("s1", { targetPlayerId: "p2", hostOverrideConfirmed: true, hostOverrideRiskAccepted: true });
  assert.equal(io.last("s2", EVENTS.NOTIFICATION).code, "REMOVED_FROM_ROOM");
  assert.throws(() => manager.joinRoom(room.id, "s2", "Bartek", "p2"), { code: "REMOVED_FROM_ROOM" });
  room.removedPlayers[0].at -= 11 * 60 * 1000;
  assert.doesNotThrow(() => manager.joinRoom(room.id, "s2", "Bartek", "p2"));
  assert.equal(Object.hasOwn(manager.getPublicRoomInfo(room), "removedPlayers"), false);
});

test("request limiter bounds bursts, rooms and connections, then recovers", () => {
  let now = 0;
  const limiter = createRequestLimiter({ eventBurst: 3, eventsPerSecond: 1, roomsPerWindow: 2, connectionsPerAddress: 1, windowMs: 1000 }, () => now);
  const allow = limiter.createEventBucket();
  assert.deepEqual([allow(), allow(), allow(), allow()], [true, true, true, false]);
  now = 1000;
  assert.equal(allow(), true);
  assert.deepEqual([1, 2, 3].map(() => limiter.allowRoomRequest("ip", EVENTS.CREATE_ROOM)), [true, true, false]);
  assert.equal(limiter.allowRoomRequest("other", EVENTS.CREATE_ROOM), true);
  now = 2000;
  assert.equal(limiter.allowRoomRequest("ip", EVENTS.CREATE_ROOM), true);
  assert.deepEqual([limiter.openConnection("ip"), limiter.openConnection("ip")], [true, false]);
  limiter.closeConnection("ip");
  assert.equal(limiter.openConnection("ip"), true);
});

test("the forwarded address is trusted only from the local proxy", () => {
  const socket = address => ({ handshake: { address, headers: { "x-real-ip": "198.51.100.7" } } });
  assert.equal(getClientAddress(socket("::ffff:127.0.0.1")), "198.51.100.7");
  assert.equal(getClientAddress(socket("203.0.113.9")), "203.0.113.9");
});
