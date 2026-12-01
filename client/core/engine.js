//engine.js
// ================= MAIN GAME ENGINE =================
const gameCanvas = document.getElementById('gameCanvas');
const gCtx = gameCanvas.getContext('2d');
gameCanvas.style.touchAction = 'none';

const ARENA_HALF = 3000;
const WORM_TURN_RATE = 5; // ռադիան/վրկ (նույնը՝ server/server.js-ում)
const WORM_BASE_SPEED = 140; // (նույնը՝ server/server.js-ում)
const WORM_BOOST_SPEED = 250;
const MAX_LOCAL_FOODS = 1600;
const MAX_DEATH_DROP_FRUITS = 35;

const FRUITS = [
  { emoji: '🍒', val: 2, r: 9 },
  { emoji: '🍈', val: 3, r: 9 },
  { emoji: '🍇', val: 4, r: 10 },
  { emoji: '🍄', val: 4, r: 9 },
  { emoji: '🍓', val: 5, r: 10 },
  { emoji: '🥜', val: 6, r: 10 },
  { emoji: '🌶️', val: 7, r: 10 },
  { emoji: '🥕', val: 8, r: 11 },
  { emoji: '🍎', val: 9, r: 11 },
  { emoji: '🍏', val: 10, r: 11 },
  { emoji: '🍐', val: 11, r: 11 },
  { emoji: '🍑', val: 12, r: 12 },
  { emoji: '🍌', val: 13, r: 12 },
  { emoji: '🍊', val: 14, r: 12 },
  { emoji: '🍋', val: 15, r: 12 },
  { emoji: '🍅', val: 16, r: 12 },
  { emoji: '🥒', val: 17, r: 12 },
  { emoji: '🌽', val: 18, r: 13 },
  { emoji: '🍆', val: 20, r: 13 },
  { emoji: '🥦', val: 22, r: 13 },
  { emoji: '🥑', val: 24, r: 13 },
  { emoji: '🥭', val: 25, r: 14 },
  { emoji: '🥝', val: 26, r: 13 },
  { emoji: '🥥', val: 28, r: 14 },
  { emoji: '🍍', val: 29, r: 14 },
  { emoji: '🍉', val: 30, r: 15 }
];

const arenaTile = document.createElement('canvas');
arenaTile.width = 512;
arenaTile.height = 512;
const tCtx = arenaTile.getContext('2d');
(function buildStaticArenaTile() {
  // Նույն ոճի կանաչ գրադիենտ՝ մի փոքր խամրեցված/մգեցված, ինչպես լոբբիում
  const gradient = tCtx.createRadialGradient(
    256, 256, 10,
    256, 256, 360
  );
  gradient.addColorStop(0, '#85da4f');
  gradient.addColorStop(0.5, '#58c73a');
  gradient.addColorStop(1, '#34b029');

  tCtx.fillStyle = gradient;
  tCtx.fillRect(0, 0, 512, 512);

  // Կիսաթափանցիկ ձևեր
  tCtx.fillStyle = 'rgba(24, 145, 48, 0.14)';

  function blob(x, y, size) {
    tCtx.beginPath();
    tCtx.moveTo(x, y);
    tCtx.bezierCurveTo(
      x + size, y - size,
      x + size * 1.5, y + size,
      x, y + size * 1.5
    );
    tCtx.bezierCurveTo(
      x - size, y + size * 2,
      x - size * 1.5, y + size,
      x, y
    );
    tCtx.fill();
  }

  blob(30, 40, 65);
  blob(340, 60, 70);
  blob(90, 310, 80);
  blob(380, 340, 75);

  // Մեղմ լուսավոր շրջաններ
  const circles = [
    [0.18, 0.14, 18],
    [0.64, 0.18, 15],
    [0.88, 0.28, 20],
    [0.12, 0.56, 19],
    [0.52, 0.48, 14],
    [0.78, 0.72, 16],
    [0.32, 0.82, 18]
  ];

  circles.forEach(([x, y, r]) => {
    tCtx.beginPath();
    tCtx.arc(512 * x, 512 * y, r, 0, Math.PI * 2);
    tCtx.fillStyle = 'rgba(195, 240, 130, 0.20)';
    tCtx.fill();
  });

  // Թույլ կողմնորոշիչ ցանց/եզրեր՝ արենայում շարժումն ավելի լավ զգալու համար
  tCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  tCtx.lineWidth = 1.5;
  tCtx.strokeRect(0.75, 0.75, 510.5, 510.5);

  // Թեթև խամրեցնող շերտ, որ ավելորդ լուսավոր չլինի
  tCtx.fillStyle = 'rgba(10, 28, 14, 0.10)';
  tCtx.fillRect(0, 0, 512, 512);
})();

let arenaPattern = gCtx.createPattern(arenaTile, 'repeat');

let player = null;
let bots = [];
let remoteWorms = [];
let foods = [];
let foodsById = new Map();
let localCoins = [];
let respawnQueue = [];
let floatingTexts = [];
let isBoosting = false;
let pointerAngle = 0;
let lastCursorX = null;
let lastCursorY = null;
let gameAnimId = null;
let lastFrameTime = 0;
let currentZoom = 1.24;
let lastStartAt = 0;

// Floating Joystick & 2nd-Finger / Double-Tap Boost State
const JOY_MAX_RADIUS = 46;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_DIST = 80;

let joyActive = false;
let joyPointerId = null;
let joyOriginX = 0;
let joyOriginY = 0;
let joyKnobX = 0;
let joyKnobY = 0;

let boostPointerId = null;
let doubleTapJoyBoost = false;
let spaceBoosting = false;
let pendingTaps = new Map();
let lastCompletedTap = { time: 0, x: 0, y: 0 };

function mapClientPt(clientX, clientY) {
  if (window.__VORTEX_PLATFORM__ !== 'mobile-app' &&
      window.matchMedia && window.matchMedia('(orientation: portrait)').matches) {
    return { x: clientY, y: window.innerWidth - clientX };
  }
  return { x: clientX, y: clientY };
}

// ================= MULTIPLAYER WEBSOCKET STATE =================
const PROD_WS_URL = 'ws://92.5.178.137:3000';
let wsSocket = null;
let mpConnected = false;
let mpOfflineFallback = false;
let mpPlayerId = null;
let mpServerPos = null;
let mpAwaitingJoinAck = false;
let lastInputSentAt = 0;
let lastSentAngle = null;
let lastSentBoost = null;
let offlineTimer = null;

function updateGameCoinsHud(val) {
  const safeVal = Math.max(0, Math.floor(Number(val) || 0));
  const el = document.getElementById('gameCoinsVal');
  if (!el) return;
  const str = String(safeVal);
  el.textContent = str;
  if (str.length >= 6) el.style.fontSize = '9.5px';
  else if (str.length === 5) el.style.fontSize = '10.5px';
  else if (str.length === 4) el.style.fontSize = '11.5px';
  else el.style.fontSize = '12.5px';
}

function isCapacitorEnv() {
  const { protocol, hostname } = window.location;
  return (
    window.__VORTEX_PLATFORM__ === 'mobile-app' ||
    Boolean(window.Capacitor) ||
    protocol === 'capacitor:' ||
    protocol === 'file:' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1'
  );
}

function getWsUrl() {
  if (isCapacitorEnv()) return PROD_WS_URL;
  const { protocol, host } = window.location;
  if (protocol === 'http:' || protocol === 'https:') {
    const proto = protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${host}`;
  }
  return PROD_WS_URL;
}

function unpackFoodTuple(tuple) {
  const [id, x, y, t] = tuple;
  const spec = FRUITS[t] || FRUITS[0];
  return { id, x, y, t, emoji: spec.emoji, val: spec.val, r: spec.r };
}

function rebuildFoodList(packedList) {
  foods = new Array(packedList.length);
  foodsById.clear();
  for (let i = 0; i < packedList.length; i++) {
    const item = unpackFoodTuple(packedList[i]);
    foods[i] = item;
    foodsById.set(item.id, i);
  }
}

function removeFoodById(id) {
  const idx = foodsById.get(id);
  if (idx === undefined) return;
  const lastIdx = foods.length - 1;
  if (idx !== lastIdx) {
    const lastItem = foods[lastIdx];
    foods[idx] = lastItem;
    foodsById.set(lastItem.id, idx);
  }
  foods.pop();
  foodsById.delete(id);
}

function addFoodTuple(tup) {
  const item = unpackFoodTuple(tup);
  const existingIdx = foodsById.get(item.id);
  if (existingIdx !== undefined) {
    foods[existingIdx] = item;
    return;
  }
  foodsById.set(item.id, foods.length);
  foods.push(item);
}

function sendMultiplayerInput(force = false) {
  if (!wsSocket || wsSocket.readyState !== WebSocket.OPEN || !inGame || !player || mpAwaitingJoinAck) return;
  const now = performance.now();
  const angleChanged = lastSentAngle === null || Math.abs(pointerAngle - lastSentAngle) > 0.015;
  const boostChanged = lastSentBoost !== Boolean(isBoosting);
  if (!force && !boostChanged && (!angleChanged || now - lastInputSentAt < 28)) return;
  lastInputSentAt = now;
  lastSentAngle = pointerAngle;
  lastSentBoost = Boolean(isBoosting);
  wsSocket.send(JSON.stringify({
    type: 'input',
    angle: Number(pointerAngle.toFixed(4)),
    boosting: Boolean(isBoosting)
  }));
}

function activateOfflineMode() {
  if (mpConnected || mpOfflineFallback) return;
  mpOfflineFallback = true;
  mpAwaitingJoinAck = false;
  populateDenseFruits();
  bots = [];
  for (let i = 0; i < 5; i++) bots.push(spawnBot());
}

function ensureSocketInitialized() {
  if (wsSocket && (wsSocket.readyState === WebSocket.OPEN || wsSocket.readyState === WebSocket.CONNECTING)) {
    return wsSocket;
  }

  const socket = new WebSocket(getWsUrl());
  wsSocket = socket;

  socket.addEventListener('open', () => {
    if (wsSocket !== socket) return;
    if (offlineTimer) {
      clearTimeout(offlineTimer);
      offlineTimer = null;
    }
    mpConnected = true;
    mpOfflineFallback = false;

    if (inGame && player) {
      bots = [];
      mpAwaitingJoinAck = true;
      socket.send(JSON.stringify({
        type: 'join',
        roomCode: activeRoomCode,
        name: state.name,
        colors: player.colors,
        x: Math.round(player.x),
        y: Math.round(player.y),
        angle: Number(player.angle.toFixed(4))
      }));
    }
  });

  socket.addEventListener('message', (event) => {
    if (wsSocket !== socket) return;
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    if (msg.type === 'room_created' || msg.type === 'room_ready') {
      activeRoomCode = msg.roomCode;
      isPrivateRoom = true;
      closeModal('friendsModal');
      startGame();
      return;
    }

    if (msg.type === 'room_error') {
      const t = I18N[state.lang] || I18N.hy;
      if (msg.reason === 'code_taken') setRoomModalMessage(t.errCodeTaken, true);
      else if (msg.reason === 'not_found') setRoomModalMessage(t.errNotFound, true);
      else setRoomModalMessage(t.errInvalidCode, true);
      return;
    }

    if (msg.type === 'room_peers') {
      if (typeof handleRoomPeersList === 'function') handleRoomPeersList(msg.peers || []);
      return;
    }

    if (msg.type === 'rtc_signal') {
      if (typeof handleIncomingRtcSignal === 'function') handleIncomingRtcSignal(msg.from, msg.signal);
      return;
    }

    if (msg.type === 'joined') {
      mpPlayerId = msg.id;
      mpServerPos = null;
      mpAwaitingJoinAck = false;
      lastSentAngle = null;
      lastSentBoost = null;
      if (Array.isArray(msg.foods)) rebuildFoodList(msg.foods);
      if (Array.isArray(msg.coins)) localCoins = msg.coins;
      if (typeof updateVoiceButtonsUI === 'function') updateVoiceButtonsUI();
      sendMultiplayerInput(true);
    } else if (msg.type === 'coin_picked') {
      const amt = Math.max(1, Number(msg.amount) || 1);
      state.coins = Math.floor((Number(state.coins) || 0) + amt);
      saveState();
      updateGameCoinsHud(state.coins);
      const lobbyCoinsEl = document.getElementById('lobbyCoins');
      if (lobbyCoinsEl) lobbyCoinsEl.textContent = state.coins;
      playTone(840, 'triangle', 0.14, 0.08);
      if (player) {
        floatingTexts.push({
          x: msg.x ?? player.x,
          y: (msg.y ?? player.y) - 14,
          text: `+${amt} 🪙`,
          alpha: 1.0,
          color: '#fef08a'
        });
      }
    } else if (msg.type === 'state') {
      if (!inGame || !player || mpAwaitingJoinAck) return;

      if (Array.isArray(msg.foodsFull)) {
        rebuildFoodList(msg.foodsFull);
      } else {
        if (Array.isArray(msg.eaten)) {
          for (let i = 0; i < msg.eaten.length; i++) removeFoodById(msg.eaten[i]);
        }
        if (Array.isArray(msg.spawned)) {
          for (let i = 0; i < msg.spawned.length; i++) addFoodTuple(msg.spawned[i]);
        }
      }
      if (Array.isArray(msg.coins)) {
        localCoins = msg.coins;
      }

      if (Array.isArray(msg.players)) {
        const prevRemoteMap = new Map(remoteWorms.map(w => [w.id, w]));
        const others = [];

        for (const sp of msg.players) {
          if (sp.id === mpPlayerId) {
            mpServerPos = {
              x: sp.x,
              y: sp.y,
              angle: sp.angle,
              boosting: Boolean(sp.boosting)
            };

            if (sp.score > player.score + 1) {
              const diff = Math.round(sp.score - player.score);
              player.mouthTimer = 0.28;
              playTone(540, 'sine', 0.05, 0.04);
              floatingTexts.push({
                x: player.x,
                y: player.y - 16,
                text: `+${diff}`,
                alpha: 1.0,
                color: diff >= 20 ? '#ffd166' : '#80ed99'
              });
            } else if (sp.score < player.score && isBoosting) {
              const dropDiff = Math.floor(player.score) - Math.floor(sp.score);
              if (dropDiff >= 1) {
                floatingTexts.push({
                  x: player.x,
                  y: player.y - 16,
                  text: `-${dropDiff}`,
                  alpha: 1.0,
                  color: '#ff6b6b'
                });
              }
            }
            player.score = sp.score;
            player.shieldTime = sp.shield || 0;
          } else {
            const prev = prevRemoteMap.get(sp.id);
            let mouthTimer = prev ? (prev.mouthTimer || 0) : 0;
            if (prev && sp.score > prev.score + 1) mouthTimer = 0.28;
            const initialPath = (sp.segments && sp.segments.length > 0)
              ? sp.segments.map(s => ({ x: s.x, y: s.y }))
              : [{ x: sp.x, y: sp.y }];
            others.push({
              id: sp.id,
              name: sp.name,
              colors: sp.colors,
              x: prev ? prev.x : sp.x,
              y: prev ? prev.y : sp.y,
              targetX: sp.x,
              targetY: sp.y,
              angle: prev ? prev.angle : sp.angle,
              targetAngle: sp.angle,
              turnVel: prev ? (prev.turnVel || 0) : 0,
              isBoostingActive: Boolean(sp.boosting),
              score: sp.score,
              shieldTime: sp.shield || 0,
              mouthTimer,
              path: prev && prev.path ? prev.path : initialPath,
              rope: mergeRemoteRope(prev, sp),
              segments: prev && prev.segments ? prev.segments : initialPath,
              isPlayer: false,
              effects: {}
            });
          }
        }
        remoteWorms = others;
      }
    } else if (msg.type === 'kill_credit') {
      playTone(680, 'triangle', 0.18, 0.09);
      showKillToast();
    } else if (msg.type === 'died') {
      if (player && inGame && !mpAwaitingJoinAck) {
        player.score = msg.score ?? player.score;
        killWorm(player, [], null);
      }
    }
  });

  socket.addEventListener('close', () => {
    if (wsSocket === socket) {
      mpConnected = false;
      remoteWorms = [];
      wsSocket = null;
      if (inGame) activateOfflineMode();
    }
  });

  socket.addEventListener('error', () => {
    mpConnected = false;
    if (inGame) activateOfflineMode();
  });

  return socket;
}

setTimeout(() => {
  try { ensureSocketInitialized(); } catch (e) {}
}, 50);

function connectMultiplayer(skinColors) {
  if (offlineTimer) {
    clearTimeout(offlineTimer);
    offlineTimer = null;
  }

  offlineTimer = setTimeout(() => {
    if (!mpConnected && inGame) activateOfflineMode();
  }, 4500);

  try {
    const socket = ensureSocketInitialized();
    if (socket && socket.readyState === WebSocket.OPEN) {
      mpConnected = true;
      mpOfflineFallback = false;
      mpAwaitingJoinAck = true;
      bots = [];
      socket.send(JSON.stringify({
        type: mpPlayerId ? 'respawn' : 'join',
        roomCode: activeRoomCode,
        name: state.name,
        colors: skinColors,
        x: Math.round(player.x),
        y: Math.round(player.y),
        angle: Number(player.angle.toFixed(4))
      }));
    }
  } catch (e) {
    mpConnected = false;
    activateOfflineMode();
  }
}

function disconnectMultiplayer() {
  if (offlineTimer) {
    clearTimeout(offlineTimer);
    offlineTimer = null;
  }
  mpConnected = false;
  mpOfflineFallback = false;
  mpPlayerId = null;
  mpServerPos = null;
  mpAwaitingJoinAck = false;
  remoteWorms = [];
  if (wsSocket) {
    try { wsSocket.close(); } catch (e) {}
    wsSocket = null;
  }
  setTimeout(() => {
    try { ensureSocketInitialized(); } catch (e) {}
  }, 150);
}

function randomPointInSquareArena(margin = 160) {
  const limit = ARENA_HALF - margin;
  return {
    x: (Math.random() * 2 - 1) * limit,
    y: (Math.random() * 2 - 1) * limit
  };
}

function createFruitItem(x, y) {
  const fIdx = Math.floor(Math.pow(Math.random(), 1.25) * FRUITS.length);
  const t = Math.min(FRUITS.length - 1, fIdx);
  const spec = FRUITS[t];
  return { id: Math.random(), x, y, t, emoji: spec.emoji, val: spec.val, r: spec.r };
}

function populateDenseFruits() {
  foods = [];
  foodsById.clear();
  respawnQueue = [];
  const grid = 6;
  const span = (ARENA_HALF * 2) / grid;
  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const count = 35 + Math.floor(Math.random() * 15);
      for (let k = 0; k < count; k++) {
        const fx = -ARENA_HALF + gx * span + 30 + Math.random() * (span - 60);
        const fy = -ARENA_HALF + gy * span + 30 + Math.random() * (span - 60);
        foods.push(createFruitItem(fx, fy));
      }
    }
  }
  localCoins = [];
  for (let c = 0; c < 8; c++) {
    const p = randomPointInSquareArena(260);
    localCoins.push({ id: c + 1, x: p.x, y: p.y, val: 1 });
  }
}

// Մյուս խաղացողների պարանը մնում է մի թարմացումից մյուսը, իսկ սերվերի պարանի հանգույցները (եթե եկել են)
// հարթ մոտեցնում են կլիենտի պարանը սերվերինին, որ բոլորը նույն մարմինը տեսնեն։
function mergeRemoteRope(prev, sp) {
  let rope = prev && prev.rope ? prev.rope : null;
  if (Array.isArray(sp.rope) && sp.rope.length > 0) {
    const srv = sp.rope;
    if (!rope) {
      rope = srv.map((a) => ({ x: a[0], y: a[1] }));
    } else {
      while (rope.length < srv.length) { const a = srv[rope.length]; rope.push({ x: a[0], y: a[1] }); }
      if (rope.length > srv.length) rope.length = srv.length;
      for (let i = 0; i < srv.length; i++) {
        rope[i].x += (srv[i][0] - rope[i].x) * 0.5;
        rope[i].y += (srv[i][1] - rope[i].y) * 0.5;
      }
    }
  }
  return rope;
}

function calcTargetSegments(score) {
  return Math.min(560, Math.floor(14 + Math.pow(Math.max(0, score), 0.56) * 2.5));
}

function calcWormRadius(score) {
  return Math.min(30, 10.5 + Math.pow(Math.max(0, score), 0.34) * 0.78);
}

function createWorm(x, y, name, skinColors, isPlayer = false, initialAngle = null, emergeFromGround = true) {
  const angle = (typeof initialAngle === 'number' && Number.isFinite(initialAngle))
    ? initialAngle
    : Math.random() * Math.PI * 2;
  const segs = [];
  for (let i = 0; i < 14; i++) {
    segs.push(emergeFromGround
      ? { x, y }
      : { x: x - Math.cos(angle) * i * 3.0, y: y - Math.sin(angle) * i * 3.0 }
    );
  }
  return {
    x,
    y,
    angle,
    turnVel: 0,
    score: 0,
    name,
    colors: skinColors,
    path: [{ x, y }],
    segments: segs,
    spawnHole: emergeFromGround ? { x, y, alpha: 1.0 } : null,
    isPlayer,
    isBoostingActive: false,
    boostDrainAcc: 0,
    shieldTime: isPlayer ? 4.0 : 2.0,
    mouthTimer: 0,
    aiTimer: 0,
    aiTargetAngle: angle,
    effects: { magnet: 0, double: 0, zoom: 0, freeBoost: 0 }
  };
}

function spawnBot() {
  const pos = randomPointInSquareArena(300);
  const botNames = ['Արամ', 'Անի', 'Դավիթ', 'Max', 'Nika', 'Leo', 'Տիգրան', 'Alex', 'Մհեր', 'Kira'];
  const skin = SKINS[Math.floor(Math.random() * SKINS.length)];
  const bot = createWorm(pos.x, pos.y, botNames[Math.floor(Math.random() * botNames.length)], skin.colors, false, null, false);
  bot.score = 10 + Math.floor(Math.random() * 180);
  const targetSegs = calcTargetSegments(bot.score);
  const spacing = Math.max(3.0, calcWormRadius(bot.score) * 0.25);
  bot.path = [];
  for (let i = 0; i < targetSegs; i++) {
    const pt = { x: bot.x - Math.cos(bot.angle) * i * spacing, y: bot.y - Math.sin(bot.angle) * i * spacing };
    bot.path.push(pt);
    if (i >= bot.segments.length) bot.segments.push({ ...pt });
    else bot.segments[i] = { ...pt };
  }
  return bot;
}

function showKillToast() {
  const container = document.getElementById('killToastContainer');
  const toast = document.createElement('div');
  toast.className = 'kill-toast';
  toast.textContent = (I18N[state.lang] || I18N.hy).wormDefeated;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 2250);
}

function resetTouchControls() {
  joyActive = false;
  joyPointerId = null;
  boostPointerId = null;
  doubleTapJoyBoost = false;
  spaceBoosting = false;
  isBoosting = false;
  pendingTaps.clear();
  lastCompletedTap = { time: 0, x: 0, y: 0 };
}

function updateBoostState() {
  const nextBoost = spaceBoosting || boostPointerId !== null || doubleTapJoyBoost;
  if (isBoosting !== nextBoost) {
    isBoosting = nextBoost;
    sendMultiplayerInput(true);
  }
}

function startGame() {
  clearAwayTimer();
  const now = performance.now();
  if (now - lastStartAt < 400) return;
  lastStartAt = now;

  inGame = true;
  resetTouchControls();
  document.body.classList.add('in-game');

  document.getElementById('lobbyScreen').style.display = 'none';
  const goScreen = document.getElementById('gameOverScreen');
  goScreen.style.display = 'none';
  document.getElementById('gameContainer').style.display = 'block';
  document.getElementById('killToastContainer').innerHTML = '';

  const isPort = window.__VORTEX_PLATFORM__ !== 'mobile-app' &&
    window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
  gameCanvas.width = isPort ? window.innerHeight : window.innerWidth;
  gameCanvas.height = isPort ? window.innerWidth : window.innerHeight;
  if (!arenaPattern) {
    arenaPattern = gCtx.createPattern(arenaTile, 'repeat');
  }

  let startAngle = null;
  if (lastCursorX !== null && lastCursorY !== null) {
    startAngle = Math.atan2(lastCursorY - gameCanvas.height / 2, lastCursorX - gameCanvas.width / 2);
  }

  const skin = SKINS.find(s => s.id === state.selectedSkin) || SKINS[0];
  const spawn = randomPointInSquareArena(500);
  player = createWorm(spawn.x, spawn.y, state.name, skin.colors, true, startAngle, true);
  pointerAngle = player.angle;
  currentZoom = 1.24;
  mpServerPos = null;
  mpOfflineFallback = false;
  mpAwaitingJoinAck = true;

  floatingTexts = [];
  bots = [];
  remoteWorms = [];

  connectMultiplayer(skin.colors);

  updateGameCoinsHud(state.coins);
  document.getElementById('shieldNotice').style.display = 'none';
  if (typeof updateVoiceButtonsUI === 'function') updateVoiceButtonsUI();

  restartBgMusicForMatch();

  lastFrameTime = performance.now();
  if (gameAnimId) cancelAnimationFrame(gameAnimId);
  gameAnimId = requestAnimationFrame(gameLoop);
}

function exitToLobby() {
  clearAwayTimer();
  inGame = false;
  musicPausedByGameOver = false;
  activeRoomCode = 'PUBLIC';
  isPrivateRoom = false;
  if (typeof stopVoiceChat === 'function') stopVoiceChat();
  resetTouchControls();
  disconnectMultiplayer();
  document.body.classList.remove('in-game');
  if (gameAnimId) cancelAnimationFrame(gameAnimId);
  document.getElementById('gameContainer').style.display = 'none';
  document.getElementById('gameOverScreen').style.display = 'none';
  document.getElementById('lobbyScreen').style.display = 'block';
  if (typeof updatePowerupHudBar === 'function') updatePowerupHudBar();
  updateUI();
}

gameCanvas.addEventListener('pointerdown', (e) => {
  if (!inGame || !player) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;

  const pt = mapClientPt(e.clientX, e.clientY);
  const now = performance.now();

  if (joyPointerId === null) {
    const isDoubleTap =
      (now - lastCompletedTap.time) <= DOUBLE_TAP_MS &&
      Math.hypot(pt.x - lastCompletedTap.x, pt.y - lastCompletedTap.y) <= DOUBLE_TAP_DIST;

    joyPointerId = e.pointerId;
    joyActive = true;
    joyOriginX = pt.x;
    joyOriginY = pt.y;
    joyKnobX = pt.x;
    joyKnobY = pt.y;

    if (isDoubleTap) {
      lastCompletedTap.time = 0;
      doubleTapJoyBoost = true;
      updateBoostState();
    } else {
      pendingTaps.set(e.pointerId, {
        downTime: now,
        downX: pt.x,
        downY: pt.y,
        moved: false
      });
    }
  } else if (boostPointerId === null && e.pointerId !== joyPointerId) {
    boostPointerId = e.pointerId;
    updateBoostState();
  }
});

window.addEventListener('pointermove', (e) => {
  const pt = mapClientPt(e.clientX, e.clientY);
  lastCursorX = pt.x;
  lastCursorY = pt.y;

  if (pendingTaps.has(e.pointerId)) {
    const tap = pendingTaps.get(e.pointerId);
    if (Math.hypot(pt.x - tap.downX, pt.y - tap.downY) > 28) tap.moved = true;
  }

  if (e.pointerId === joyPointerId) {
    const dx = pt.x - joyOriginX;
    const dy = pt.y - joyOriginY;
    const dist = Math.hypot(dx, dy);

    if (dist > JOY_MAX_RADIUS) {
      joyKnobX = joyOriginX + (dx / dist) * JOY_MAX_RADIUS;
      joyKnobY = joyOriginY + (dy / dist) * JOY_MAX_RADIUS;
    } else {
      joyKnobX = pt.x;
      joyKnobY = pt.y;
    }

    if (dist >= 6 && inGame && player) {
      pointerAngle = Math.atan2(dy, dx);
      sendMultiplayerInput(false);
    }
    return;
  }

  if (e.pointerType === 'mouse' && joyPointerId === null && inGame && player) {
    const cx = gameCanvas.width / 2;
    const cy = gameCanvas.height / 2;
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    if (dx * dx + dy * dy >= 36) {
      pointerAngle = Math.atan2(dy, dx);
      sendMultiplayerInput(false);
    }
  }
});

function handlePointerRelease(e) {
  const pt = mapClientPt(e.clientX, e.clientY);
  const now = performance.now();

  if (pendingTaps.has(e.pointerId)) {
    const tap = pendingTaps.get(e.pointerId);
    pendingTaps.delete(e.pointerId);
    if (e.type === 'pointerup' && !tap.moved && (now - tap.downTime) <= 260) {
      lastCompletedTap = { time: now, x: pt.x, y: pt.y };
    }
  }

  if (e.pointerId === joyPointerId) {
    joyPointerId = null;
    joyActive = false;
    if (doubleTapJoyBoost) {
      doubleTapJoyBoost = false;
      updateBoostState();
    }
  }

  if (e.pointerId === boostPointerId) {
    boostPointerId = null;
    updateBoostState();
  }
}

window.addEventListener('pointerup', handlePointerRelease);
window.addEventListener('pointercancel', handlePointerRelease);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    spaceBoosting = true;
    updateBoostState();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceBoosting = false;
    updateBoostState();
  }
});

document.getElementById('startGameBtn').addEventListener('click', () => {
  activeRoomCode = 'PUBLIC';
  isPrivateRoom = false;
  startGame();
});
document.getElementById('playAgainBtn').addEventListener('click', startGame);
document.getElementById('goLobbyBtn').addEventListener('click', exitToLobby);
const gameFsBtnEl = document.getElementById('gameFsBtn');
if (gameFsBtnEl) gameFsBtnEl.addEventListener('click', toggleFullscreen);

function killWorm(worm, allWorms, killer = null) {
  if (!mpConnected && worm.segments && worm.segments.length > 0) {
    const dropBudget = Math.min(MAX_DEATH_DROP_FRUITS, Math.max(8, Math.floor(worm.segments.length / 2)));
    const step = Math.max(2, Math.ceil(worm.segments.length / dropBudget));
    for (let i = 0; i < worm.segments.length; i += step) {
      const s = worm.segments[i];
      const drop = createFruitItem(
        s.x + (Math.random() - 0.5) * 20,
        s.y + (Math.random() - 0.5) * 20
      );
      drop.t = FRUITS.length - 1;
      drop.val = 15;
      drop.emoji = '🍉';
      drop.r = 14;
      foods.push(drop);
    }
  }

  if (killer && killer.isPlayer && !worm.isPlayer) {
    playTone(680, 'triangle', 0.18, 0.09);
    showKillToast();
  }

  if (worm.isPlayer) {
    if (awayKillTimer) {
      clearTimeout(awayKillTimer);
      awayKillTimer = null;
    }
    awayStartedAt = 0;
    musicPausedByGameOver = true;
    stopBgMusic();
    playTone(150, 'sawtooth', 0.35, 0.12);
    inGame = false;
    if (typeof updatePowerupHudBar === 'function') updatePowerupHudBar();
    if (typeof updateVoiceButtonsUI === 'function') updateVoiceButtonsUI();
    if (gameAnimId) {
      cancelAnimationFrame(gameAnimId);
      gameAnimId = null;
    }
    resetTouchControls();
    document.body.classList.remove('in-game');

    const finalScore = Math.max(0, Math.floor(Number(player.score) || 0));
    const earnedCoins = Math.max(5, Math.floor(finalScore / 25));
    const earnedXp = Math.max(10, Math.floor(finalScore / 15));
    state.coins = Math.floor((Number(state.coins) || 0) + earnedCoins);
    state.xp = Math.floor((Number(state.xp) || 0) + earnedXp);
    if (finalScore > state.bestScore) state.bestScore = finalScore;

    while (state.xp >= state.level * 100) {
      state.xp -= state.level * 100;
      state.level++;
    }
    saveState();
    updateUI();

    document.getElementById('finalScore').textContent = finalScore;
    document.getElementById('goRewardText').innerHTML = `+${earnedCoins} ${GOLD_COIN_SVG} | +${earnedXp} XP`;
    const goScreen = document.getElementById('gameOverScreen');
    goScreen.style.zIndex = '99999';
    goScreen.style.display = 'flex';
  } else {
    const idx = allWorms.indexOf(worm);
    if (idx !== -1) {
      allWorms.splice(idx, 1);
      allWorms.push(spawnBot());
    }
  }
}

// ================= 5-SECOND BACKGROUND / INACTIVE KILL TIMER =================
let awayKillTimer = null;
let awayStartedAt = 0;

function executeAwayKill() {
  awayKillTimer = null;
  awayStartedAt = 0;
  if (inGame && player) {
    if (wsSocket && wsSocket.readyState === WebSocket.OPEN) {
      try { wsSocket.send(JSON.stringify({ type: 'leave' })); } catch (e) {}
    }
    disconnectMultiplayer();
    killWorm(player, [], null);
  }
}

function startAwayTimer() {
  if (!inGame || !player) return;
  if (performance.now() - lastStartAt < 1000) return;
  if (!awayStartedAt) awayStartedAt = Date.now();
  if (!awayKillTimer) awayKillTimer = setTimeout(executeAwayKill, 5000);
}

function clearAwayTimer() {
  if (awayKillTimer) {
    clearTimeout(awayKillTimer);
    awayKillTimer = null;
  }
  if (inGame && player && awayStartedAt && (Date.now() - awayStartedAt >= 5000)) {
    executeAwayKill();
    return;
  }
  awayStartedAt = 0;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) startAwayTimer();
  else clearAwayTimer();
});