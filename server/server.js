const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const GOOGLE_CLIENT_ID = '201112701165-s748lqrgjfd9inf96gotb4pdruv6l63e.apps.googleusercontent.com';
const ARENA_HALF = 3000;
const WORM_TURN_RATE = 5; // ռադիան/վրկ
const WORM_BASE_SPEED = 140;
const WORM_BOOST_SPEED = 250;
const TICK_RATE = 20;
const GRID_SIZE = 6; // 6x6 = 36 zones for balanced random fruit distribution
const ZONE_SPAN = (ARENA_HALF * 2) / GRID_SIZE;
const MIN_FRUITS_PER_ZONE = 16;
const MAX_FRUITS_PER_ZONE = 28;
const POWERUP_COUNT = 38;
const COIN_COUNT = 8;
const BOT_COUNT = 5;

const DATA_FILE = path.join(__dirname, 'users.json');

// Weighted powerup pool: Magnet appears 3x more often
const POWERUP_POOL = ['magnet', 'magnet', 'magnet', 'zoom', 'freeBoost'];
const POWERUP_TYPES = ['magnet', 'zoom', 'freeBoost'];

const BOT_NAMES = [
  'Արամ', 'Անի', 'Դավիթ', 'Max', 'Nika',
  'Leo', 'Տիգրան', 'Alex', 'Մհեր', 'Kira',
  'Նարե', 'Saro'
];

const BOT_SKINS = [
  ['#ffffff', '#e2e8f0', '#38bdf8'],
  ['#10b981', '#059669', '#a7f3d0'],
  ['#f97316', '#ef4444', '#facc15'],
  ['#a855f7', '#ec4899', '#38bdf8'],
  ['#fbbf24', '#d97706', '#fef08a'],
  ['#ef4444', '#22c55e', '#15803d']
];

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

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

// ================= ACCOUNT & PROFILE STORE =================
function loadUsersStore() {
  try {
    if (!fs.existsSync(DATA_FILE)) return { users: {} };
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (raw && typeof raw.users === 'object') return raw;
  } catch (_) {}
  return { users: {} };
}

function saveUsersStore(store) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (_) {}
}

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), String(salt), 64).toString('hex');
}

function sanitizeProfile(rawProfile, fallbackName) {
  const p = (rawProfile && typeof rawProfile === 'object') ? rawProfile : {};
  const owned = Array.isArray(p.ownedSkins) && p.ownedSkins.length > 0
    ? p.ownedSkins.map(String).slice(0, 30)
    : ['classic'];
  return {
    name: String(p.name || fallbackName || 'Player').trim().slice(0, 16) || 'Player',
    avatar: String(p.avatar || '🐛').slice(0, 8),
    coins: Math.max(0, Math.min(999999999, Math.floor(Number(p.coins) || 0))),
    level: Math.max(1, Math.min(9999, Math.floor(Number(p.level) || 1))),
    xp: Math.max(0, Math.min(999999999, Math.floor(Number(p.xp) || 0))),
    bestScore: Math.max(0, Math.min(999999999, Math.floor(Number(p.bestScore) || 0))),
    selectedSkin: String(p.selectedSkin || 'classic').slice(0, 32),
    ownedSkins: owned
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk.toString();
      if (data.length > 1e6) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function findUserByToken(store, authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  for (const [username, user] of Object.entries(store.users)) {
    if (user && user.token === token) {
      return { username, user };
    }
  }
  return null;
}

async function verifyGoogleIdToken(idToken) {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || data.aud !== GOOGLE_CLIENT_ID || !data.email) return null;
  return {
    googleId: data.sub,
    email: String(data.email).trim().toLowerCase(),
    name: data.name || '',
    avatar: data.picture || ''
  };
}

const httpServer = http.createServer(async (req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (cleanUrl.startsWith('/api/')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (_) {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      return;
    }

    const store = loadUsersStore();

    if (cleanUrl === '/api/auth/google') {
      try {
        const credential = String(body.credential || '').trim();
        if (!credential) {
          sendJson(res, 400, { ok: false, error: 'No Google token provided' });
          return;
        }

        const googleUser = await verifyGoogleIdToken(credential);
        if (!googleUser) {
          sendJson(res, 401, { ok: false, error: 'Invalid Google token' });
          return;
        }

        const handle = googleUser.email.split('@')[0].replace(/[^a-z0-9_]/g, '_').slice(0, 20) || 'gmail_user';
        let matchedKey = null;

        for (const [uKey, uVal] of Object.entries(store.users)) {
          if (uVal && (uVal.email === googleUser.email || uKey === handle)) {
            matchedKey = uKey;
            break;
          }
        }

        const token = crypto.randomBytes(24).toString('hex');

        if (matchedKey && store.users[matchedKey]) {
          store.users[matchedKey].email = googleUser.email;
          store.users[matchedKey].googleId = googleUser.googleId;
          store.users[matchedKey].token = token;
          store.users[matchedKey].updatedAt = Date.now();
          saveUsersStore(store);

          sendJson(res, 200, {
            ok: true,
            username: matchedKey,
            token,
            user: googleUser,
            profile: store.users[matchedKey].profile
          });
          return;
        }

        const fallbackName = googleUser.name || handle;
        const profile = sanitizeProfile(body.profile, fallbackName);
        const salt = crypto.randomBytes(16).toString('hex');

        store.users[handle] = {
          salt,
          pinHash: hashPin(crypto.randomBytes(12).toString('hex'), salt),
          email: googleUser.email,
          googleId: googleUser.googleId,
          token,
          profile,
          updatedAt: Date.now()
        };
        saveUsersStore(store);

        sendJson(res, 200, {
          ok: true,
          username: handle,
          token,
          user: googleUser,
          profile
        });
        return;
      } catch (err) {
        sendJson(res, 500, { ok: false, error: 'Google auth verification failed' });
        return;
      }
    }

    if (cleanUrl === '/api/auth/register') {
      const username = String(body.username || '').trim().toLowerCase();
      const pin = String(body.pin || '').trim();
      if (!/^[a-z0-9_]{3,20}$/.test(username) || pin.length < 4) {
        sendJson(res, 400, { ok: false, error: 'Օգտանունը պետք է լինի 3-20 տառ/թիվ/_, PIN-ը՝ մին. 4 նիշ' });
        return;
      }
      if (store.users[username]) {
        sendJson(res, 409, { ok: false, error: 'Այս օգտանունով էջ արդեն գոյություն ունի' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const token = crypto.randomBytes(24).toString('hex');
      const profile = sanitizeProfile(body.profile, username);

      store.users[username] = {
        salt,
        pinHash: hashPin(pin, salt),
        token,
        profile,
        updatedAt: Date.now()
      };
      saveUsersStore(store);
      sendJson(res, 200, { ok: true, token, profile });
      return;
    }

    if (cleanUrl === '/api/auth/login') {
      const username = String(body.username || '').trim().toLowerCase();
      const pin = String(body.pin || '').trim();
      const user = store.users[username];
      if (!user) {
        sendJson(res, 404, { ok: false, error: 'Հաշիվը չի գտնվել' });
        return;
      }

      const candidateHash = hashPin(pin, user.salt);
      const valid = crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(user.pinHash, 'hex'));
      if (!valid) {
        sendJson(res, 401, { ok: false, error: 'Սխալ PIN կամ գաղտնաբառ' });
        return;
      }

      user.token = crypto.randomBytes(24).toString('hex');
      user.updatedAt = Date.now();
      saveUsersStore(store);
      sendJson(res, 200, { ok: true, token: user.token, profile: user.profile });
      return;
    }

    if (cleanUrl === '/api/profile/sync') {
      const found = findUserByToken(store, req.headers.authorization || '');
      if (!found) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        return;
      }
      found.user.profile = sanitizeProfile(body.profile, found.username);
      found.user.updatedAt = Date.now();
      saveUsersStore(store);
      sendJson(res, 200, { ok: true, profile: found.user.profile });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }

  let filePath = path.join(__dirname, '..', 'client', cleanUrl === '/' ? 'index.html' : cleanUrl);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(__dirname, '..', 'client', 'index.html');
  }

  const ext = path.extname(filePath);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server: httpServer });
const rooms = new Map();
let nextPlayerId = 1;

function randomArenaPos(margin = 200) {
  const limit = ARENA_HALF - margin;
  return {
    x: Math.round((Math.random() * 2 - 1) * limit),
    y: Math.round((Math.random() * 2 - 1) * limit)
  };
}

function getZoneIndex(x, y) {
  const gx = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((x + ARENA_HALF) / ZONE_SPAN)));
  const gy = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((y + ARENA_HALF) / ZONE_SPAN)));
  return gy * GRID_SIZE + gx;
}

function randomPosInZone(zoneIdx, margin = 95) {
  const gx = zoneIdx % GRID_SIZE;
  const gy = Math.floor(zoneIdx / GRID_SIZE);
  const minX = -ARENA_HALF + gx * ZONE_SPAN + (gx === 0 ? margin : 16);
  const maxX = -ARENA_HALF + (gx + 1) * ZONE_SPAN - (gx === GRID_SIZE - 1 ? margin : 16);
  const minY = -ARENA_HALF + gy * ZONE_SPAN + (gy === 0 ? margin : 16);
  const maxY = -ARENA_HALF + (gy + 1) * ZONE_SPAN - (gy === GRID_SIZE - 1 ? margin : 16);
  return {
    x: Math.round(minX + Math.random() * Math.max(12, maxX - minX)),
    y: Math.round(minY + Math.random() * Math.max(12, maxY - minY))
  };
}

function packFood(f) {
  return [f.id, f.x, f.y, f.t];
}

function createRoom(code, isPrivate = false) {
  const room = {
    code,
    isPrivate,
    players: new Map(),
    socketsById: new Map(),
    foods: new Map(),
    zoneCounts: new Array(GRID_SIZE * GRID_SIZE).fill(0),
    powerups: [],
    coins: [],
    respawnQueue: [],
    tickEatenIds: [],
    tickSpawnedFoods: [],
    tickPowerupsDirty: false,
    tickCoinsDirty: false,
    nextFoodId: 1,
    nextPowerupId: 1,
    nextCoinId: 1,
    tickCounter: 0
  };

  for (let z = 0; z < GRID_SIZE * GRID_SIZE; z++) {
    const count = MIN_FRUITS_PER_ZONE + Math.floor(Math.random() * (MAX_FRUITS_PER_ZONE - MIN_FRUITS_PER_ZONE + 1));
    for (let i = 0; i < count; i++) {
      spawnRoomFood(room, z, false);
    }
  }
  for (let i = 0; i < POWERUP_COUNT; i++) {
    room.powerups.push(createRoomPowerup(room));
  }
  for (let i = 0; i < COIN_COUNT; i++) {
    room.coins.push(createRoomCoin(room));
  }

  rooms.set(code, room);
  return room;
}

function spawnRoomFood(room, preferredZone = null, recordTick = true, customPos = null, forcedIdx = null) {
  let zone = preferredZone;
  if (zone === null && !customPos) {
    let minC = Infinity;
    const lowest = [];
    for (let z = 0; z < room.zoneCounts.length; z++) {
      if (room.zoneCounts[z] < minC) {
        minC = room.zoneCounts[z];
        lowest.length = 0;
        lowest.push(z);
      } else if (room.zoneCounts[z] === minC) {
        lowest.push(z);
      }
    }
    zone = lowest[Math.floor(Math.random() * lowest.length)];
  }

  const pos = customPos || randomPosInZone(zone);
  const actualZone = getZoneIndex(pos.x, pos.y);
  const fIdx = forcedIdx !== null
    ? forcedIdx
    : Math.min(FRUITS.length - 1, Math.floor(Math.pow(Math.random(), 1.25) * FRUITS.length));
  const spec = FRUITS[fIdx];
  const food = {
    id: room.nextFoodId++,
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    t: fIdx,
    val: spec.val,
    r: spec.r,
    zone: actualZone
  };
  room.foods.set(food.id, food);
  room.zoneCounts[actualZone]++;
  if (recordTick) room.tickSpawnedFoods.push(packFood(food));
  return food;
}

function removeRoomFood(room, id) {
  const f = room.foods.get(id);
  if (!f) return null;
  room.foods.delete(id);
  room.zoneCounts[f.zone] = Math.max(0, room.zoneCounts[f.zone] - 1);
  room.tickEatenIds.push(id);
  return f;
}

function createRoomPowerup(room) {
  const pos = randomArenaPos(260);
  const type = POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)];
  return {
    id: room.nextPowerupId++,
    x: pos.x,
    y: pos.y,
    type
  };
}

function createRoomCoin(room) {
  const pos = randomArenaPos(280);
  return {
    id: room.nextCoinId++,
    x: pos.x,
    y: pos.y,
    val: Math.random() < 0.25 ? 2 : 1
  };
}

function findSafeSpawnPos(room, margin = 500, minDist = 450) {
  let candidate = randomArenaPos(margin);
  for (let attempt = 0; attempt < 25; attempt++) {
    candidate = randomArenaPos(margin);
    let tooClose = false;
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - candidate.x, p.y - candidate.y) < minDist) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) return candidate;
  }
  return candidate;
}

function calcRadius(score) {
  return Math.min(30, 10.5 + Math.pow(Math.max(0, score), 0.34) * 0.78);
}

function calcSegmentsCount(score) {
  return Math.min(560, Math.floor(14 + Math.pow(Math.max(0, score), 0.56) * 2.5));
}

// ===== Պարանի նման մարմին («Որդերի դաշտ»-ի շարժումը) =====
// Մարմինը հետևում է գլխին պարանի նման. յուրաքանչյուր հանգույց քաշվում է նախորդի կողմը՝ առավելագույնը D հեռավորությամբ,
// այդ պատճառով անկյունները կլորանում են, իսկ շրջանի մեջտեղի անցքը փակվում է։ Հետո հանգույցներով անցնող
// հարթ կորը (Catmull-Rom) բաժանվում է նույն խիտ հատվածների, ինչ նախկինում (spacing = max(2.6, r*0.22)):
// Պարանի պարամետրերը (կլիենտում և սերվերում նույնն են). D-ն հանգույցների հեռավորությունն է։
// D-ն սահմանափակվում է, որ երկար որդը խիստ շրջադարձի ժամանակ «չշպրտվի» (L*D <= ~550),
// իսկ հանգույցների թիվը չգերազանցի 400-ը։
function ropeParams(targetLen, r) {
  const spacing = Math.max(2.6, r * 0.22);
  const total = targetLen * spacing;
  let D = Math.min(r * 0.8, Math.max(2.6, 550 / total));
  D = Math.max(D, total / 400, 2.6);
  const n = Math.max(3, Math.ceil(total / D) + 2);
  return { spacing, total, D, n };
}
// Նվազագույն շրջադարձի շառավիղը՝ հիմնված պարանի վրա. շատ երկար որդը ավելի լայն է թեքվում։
function ropeMinTurnRadius(targetLen, r) {
  const P = ropeParams(targetLen, r);
  return Math.max(28, 1.15 * Math.sqrt(P.total * P.D));
}
function ropeBuildSegments(w, targetLen, r) {
  const { spacing, total, D, n } = ropeParams(targetLen, r);
  let rope = w.rope;
  if (!rope || rope.length === 0) {
    rope = w.rope = [];
    const a = typeof w.angle === 'number' ? w.angle : 0;
    for (let i = 0; i < n; i++) rope.push({ x: w.x - Math.cos(a) * D * i, y: w.y - Math.sin(a) * D * i });
  }
  while (rope.length < n) {
    const l = rope[rope.length - 1], pr = rope[rope.length - 2] || l;
    let dx = l.x - pr.x, dy = l.y - pr.y; const dl = Math.hypot(dx, dy) || 1;
    rope.push({ x: l.x + (dx / dl) * D, y: l.y + (dy / dl) * D });
  }
  if (rope.length > n) rope.length = n;
  rope[0].x = w.x; rope[0].y = w.y;
  for (let i = 1; i < rope.length; i++) {
    const p = rope[i - 1], s = rope[i];
    const dx = p.x - s.x, dy = p.y - s.y, dist = Math.hypot(dx, dy);
    if (dist > D) { const k = (dist - D) / dist; s.x += dx * k; s.y += dy * k; }
  }
  // հարթ կոր հանգույցներով
  const pts = [];
  const last = rope.length - 1;
  for (let i = 0; i < last; i++) {
    const P0 = rope[Math.max(i - 1, 0)], P1 = rope[i], P2 = rope[i + 1], P3 = rope[Math.min(i + 2, last)];
    for (let k = 0; k < 4; k++) {
      const t = k / 4, t2 = t * t, t3 = t2 * t;
      pts.push({
        x: 0.5 * ((2 * P1.x) + (-P0.x + P2.x) * t + (2 * P0.x - 5 * P1.x + 4 * P2.x - P3.x) * t2 + (-P0.x + 3 * P1.x - 3 * P2.x + P3.x) * t3),
        y: 0.5 * ((2 * P1.y) + (-P0.y + P2.y) * t + (2 * P0.y - 5 * P1.y + 4 * P2.y - P3.y) * t2 + (-P0.y + 3 * P1.y - 3 * P2.y + P3.y) * t3)
      });
    }
  }
  pts.push({ x: rope[last].x, y: rope[last].y });
  // հավասար հեռավորությամբ հատվածներ կորի երկայնքով
  const segs = [{ x: w.x, y: w.y }];
  let idx = 0, carry = 0;
  while (segs.length < targetLen && idx < pts.length - 1) {
    const a = pts[idx], b = pts[idx + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1e-6) { idx++; continue; }
    const need = spacing - carry;
    if (d - 0 >= need) {
      const t = need / d;
      const np = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      segs.push(np);
      pts[idx] = np; carry = 0;
    } else { carry += d; idx++; }
  }
  const tail = pts[pts.length - 1];
  while (segs.length < targetLen) segs.push({ x: tail.x, y: tail.y });
  return segs;
}

function updatePlayerSegmentsFromPath(p) {
  const targetSegs = calcSegmentsCount(p.score);
  const r = calcRadius(p.score);
  const spacing = Math.max(2.6, r * 0.22);
  if (!p.path || p.path.length === 0) p.path = [{ x: p.x, y: p.y }];
  p.path[0].x = p.x;
  p.path[0].y = p.y;

  const newSegs = [{ x: p.x, y: p.y }];
  let pathIdx = 0;
  let segDistAcc = 0;

  for (let s = 1; s < targetSegs; s++) {
    const targetDist = s * spacing;
    while (pathIdx < p.path.length - 1) {
      const p1 = p.path[pathIdx];
      const p2 = p.path[pathIdx + 1];
      const d = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (segDistAcc + d >= targetDist && d > 0.0001) {
        const t = (targetDist - segDistAcc) / d;
        newSegs.push({
          x: p1.x + (p2.x - p1.x) * t,
          y: p1.y + (p2.y - p1.y) * t
        });
        break;
      }
      segDistAcc += d;
      pathIdx++;
    }
    if (newSegs.length <= s) {
      const tailOrigin = p.path[p.path.length - 1];
      newSegs.push({ x: tailOrigin.x, y: tailOrigin.y });
    }
  }

  if (p.path.length > pathIdx + 3) p.path.length = pathIdx + 3;
  p.segments = newSegs;
}

function createPlayer(room, id, name, colors, spawnHint = null) {
  const limit = ARENA_HALF - 200;
  let spawn = findSafeSpawnPos(room, 500, 450);
  let angle = Math.random() * Math.PI * 2;
  if (spawnHint && typeof spawnHint.angle === 'number' && Number.isFinite(spawnHint.angle)) {
    angle = spawnHint.angle;
  }

  if (spawnHint && typeof spawnHint.x === 'number' && typeof spawnHint.y === 'number' &&
      Number.isFinite(spawnHint.x) && Number.isFinite(spawnHint.y)) {
    spawn = {
      x: Math.max(-limit, Math.min(limit, spawnHint.x)),
      y: Math.max(-limit, Math.min(limit, spawnHint.y))
    };
  }

  const initSegs = 14;
  const spacing = Math.max(2.6, calcRadius(0) * 0.22);
  const pathPts = [];
  const segments = [];
  for (let i = 0; i < initSegs; i++) {
    const pt = {
      x: spawn.x - Math.cos(angle) * i * spacing,
      y: spawn.y - Math.sin(angle) * i * spacing
    };
    pathPts.push(pt);
    segments.push({ ...pt });
  }

  return {
    id,
    name: (name || 'Player').slice(0, 16),
    colors: Array.isArray(colors) && colors.length >= 2 ? colors : ['#ffffff', '#38bdf8'],
    x: spawn.x,
    y: spawn.y,
    angle,
    targetAngle: angle,
    boosting: false,
    isBoostingNow: false,
    isBot: false,
    score: 0,
    kills: 0,
    shield: 4.0,
    age: 0,
    inventory: { magnet: 0, zoom: 0, freeBoost: 0 },
    effects: { magnet: 0, zoom: 0, freeBoost: 0 },
    path: pathPts,
    segments,
    alive: true
  };
}

function createBot(room) {
  const id = nextPlayerId++;
  const usedNames = new Set(Array.from(room.players.values()).map((p) => p.name));
  const availableNames = BOT_NAMES.filter((n) => !usedNames.has(n));
  const pool = availableNames.length > 0 ? availableNames : BOT_NAMES;
  const name = pool[Math.floor(Math.random() * pool.length)];
  const colors = BOT_SKINS[Math.floor(Math.random() * BOT_SKINS.length)];
  const bot = createPlayer(room, id, name, colors);
  bot.isBot = true;
  bot.shield = 2.0;
  bot.score = 15 + Math.floor(Math.random() * 140);
  bot.aiTimer = 0.4 + Math.random() * 1.0;
  bot.aiTargetAngle = bot.angle;

  const targetSegs = calcSegmentsCount(bot.score);
  const spacing = Math.max(2.6, calcRadius(bot.score) * 0.22);
  bot.path = [];
  bot.segments = [];
  for (let i = 0; i < targetSegs; i++) {
    const pt = {
      x: bot.x - Math.cos(bot.angle) * i * spacing,
      y: bot.y - Math.sin(bot.angle) * i * spacing
    };
    bot.path.push(pt);
    bot.segments.push({ ...pt });
  }
  return bot;
}

function maintainRoomBots(room) {
  if (room.isPrivate) return;
  let aliveBots = 0;
  for (const [id, p] of room.players.entries()) {
    if (p.isBot) {
      if (p.alive) aliveBots++;
      else room.players.delete(id);
    }
  }
  while (aliveBots < BOT_COUNT) {
    const bot = createBot(room);
    room.players.set(bot.id, bot);
    aliveBots++;
  }
}

function updateBotAI(room, bot, dt, allAlive) {
  bot.aiTimer -= dt;

  const wallMargin = 420;
  if (bot.x > ARENA_HALF - wallMargin || bot.x < -ARENA_HALF + wallMargin ||
      bot.y > ARENA_HALF - wallMargin || bot.y < -ARENA_HALF + wallMargin) {
    bot.aiTargetAngle = Math.atan2(-bot.y, -bot.x);
    bot.boosting = false;
    bot.targetAngle = bot.aiTargetAngle;
    return;
  }

  for (const other of allAlive) {
    if (other.id === bot.id || !other.alive) continue;
    const hdx = bot.x - other.x;
    const hdy = bot.y - other.y;
    if (hdx * hdx + hdy * hdy < 130 * 130) {
      bot.aiTargetAngle = Math.atan2(hdy, hdx);
      bot.boosting = false;
      bot.targetAngle = bot.aiTargetAngle;
      return;
    }
  }

  const lookX = bot.x + Math.cos(bot.angle) * 95;
  const lookY = bot.y + Math.sin(bot.angle) * 95;
  let dangerWorm = null;
  for (const other of allAlive) {
    if (other.id === bot.id || !other.alive) continue;
    for (let s = 0; s < other.segments.length; s += 3) {
      const seg = other.segments[s];
      const dx = lookX - seg.x;
      const dy = lookY - seg.y;
      if (dx * dx + dy * dy < 110 * 110) {
        dangerWorm = seg;
        break;
      }
    }
    if (dangerWorm) break;
  }

  if (dangerWorm) {
    bot.aiTargetAngle = Math.atan2(bot.y - dangerWorm.y, bot.x - dangerWorm.x);
    bot.boosting = false;
    bot.targetAngle = bot.aiTargetAngle;
    return;
  }

  if (bot.aiTimer <= 0) {
    bot.aiTimer = 0.55 + Math.random() * 1.15;
    let bestFood = null;
    let bestDistSq = 280 * 280;
    let step = 0;
    for (const f of room.foods.values()) {
      if ((step++ % 4) !== 0) continue;
      const dx = f.x - bot.x;
      const dy = f.y - bot.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestFood = f;
      }
    }
    if (bestFood) {
      bot.aiTargetAngle = Math.atan2(bestFood.y - bot.y, bestFood.x - bot.x);
    } else {
      bot.aiTargetAngle = bot.angle + (Math.random() - 0.5) * 1.5;
    }
    bot.boosting = bot.score > 30 && Math.random() < 0.14;
  }

  bot.targetAngle = bot.aiTargetAngle;
}

function broadcastRoomPeers(room) {
  if (!room || !room.isPrivate) return;
  const peers = [];
  for (const p of room.players.values()) {
    if (!p.isBot) peers.push({ id: p.id, name: p.name });
  }
  const msg = JSON.stringify({ type: 'room_peers', roomCode: room.code, peers });
  for (const ws of room.socketsById.values()) {
    if (ws.readyState === 1) ws.send(msg);
  }
}

function leaveCurrentRoom(ws, id) {
  const room = ws.currentRoom;
  if (!room) return;
  room.players.delete(id);
  room.socketsById.delete(id);
  ws.currentRoom = null;
  if (room.isPrivate) {
    let humans = 0;
    for (const p of room.players.values()) {
      if (!p.isBot) humans++;
    }
    if (humans === 0) {
      rooms.delete(room.code);
    } else {
      broadcastRoomPeers(room);
    }
  }
}

function spawnOrRespawnSocketPlayer(ws, id, msg, existingPlayer) {
  const requestedCode = String(msg.roomCode || '').trim();
  let targetRoom = publicRoom;

  if (requestedCode && requestedCode !== 'PUBLIC') {
    if (!rooms.has(requestedCode)) {
      ws.send(JSON.stringify({ type: 'room_error', reason: 'not_found' }));
      return null;
    }
    targetRoom = rooms.get(requestedCode);
  }

  if (ws.currentRoom && ws.currentRoom !== targetRoom) {
    leaveCurrentRoom(ws, id);
  }

  ws.currentRoom = targetRoom;
  const fresh = createPlayer(
    targetRoom,
    id,
    msg.name || (existingPlayer && existingPlayer.name),
    msg.colors || (existingPlayer && existingPlayer.colors),
    { x: msg.x, y: msg.y, angle: msg.angle }
  );
  targetRoom.players.set(id, fresh);
  targetRoom.socketsById.set(id, ws);

  const packedFoods = [];
  for (const f of targetRoom.foods.values()) {
    packedFoods.push(packFood(f));
  }

  ws.send(JSON.stringify({
    type: 'joined',
    id,
    roomCode: targetRoom.code,
    isPrivate: targetRoom.isPrivate,
    arenaHalf: ARENA_HALF,
    foods: packedFoods,
    powerups: targetRoom.powerups,
    coins: targetRoom.coins
  }));

  if (targetRoom.isPrivate) {
    broadcastRoomPeers(targetRoom);
  }
  return fresh;
}

const publicRoom = createRoom('PUBLIC', false);
maintainRoomBots(publicRoom);

wss.on('connection', (ws) => {
  const id = nextPlayerId++;
  let player = null;
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'create_room') {
      const code = String(msg.roomCode || '').trim();
      if (!/^\d{5}$/.test(code)) {
        ws.send(JSON.stringify({ type: 'room_error', reason: 'invalid_code' }));
        return;
      }
      if (rooms.has(code)) {
        ws.send(JSON.stringify({ type: 'room_error', reason: 'code_taken' }));
        return;
      }
      createRoom(code, true);
      ws.send(JSON.stringify({ type: 'room_created', roomCode: code }));
      return;
    }

    if (msg.type === 'check_room') {
      const code = String(msg.roomCode || '').trim();
      if (!rooms.has(code) || code === 'PUBLIC') {
        ws.send(JSON.stringify({ type: 'room_error', reason: 'not_found' }));
        return;
      }
      ws.send(JSON.stringify({ type: 'room_ready', roomCode: code }));
      return;
    }

    if (msg.type === 'join' || msg.type === 'respawn') {
      player = spawnOrRespawnSocketPlayer(ws, id, msg, player);
      return;
    }

    if (msg.type === 'leave') {
      leaveCurrentRoom(ws, id);
      player = null;
      return;
    }

    const room = ws.currentRoom;
    if (!room || !player) return;

    if (msg.type === 'input' && player.alive) {
      if (typeof msg.angle === 'number' && Number.isFinite(msg.angle)) {
        player.targetAngle = msg.angle;
      }
      player.boosting = Boolean(msg.boosting);
    } else if (msg.type === 'eat_food' && player.alive && Array.isArray(msg.ids)) {
      const rHead = calcRadius(player.score);
      const maxReach = rHead + (player.effects.magnet > 0 ? 220 : 52);
      for (let i = 0; i < msg.ids.length; i++) {
        const f = room.foods.get(msg.ids[i]);
        if (!f) continue;
        if (Math.hypot(player.x - f.x, player.y - f.y) <= maxReach) {
          removeRoomFood(room, f.id);
          player.score += f.val;
          room.respawnQueue.push({ timer: 1.0 + Math.random() * 1.1 });
        }
      }
    } else if (msg.type === 'use_powerup' && player.alive) {
      const pType = msg.powerup;
      if (POWERUP_TYPES.includes(pType) && player.inventory[pType] > 0) {
        player.inventory[pType] -= 1;
        player.effects[pType] = 12.0;
        ws.send(JSON.stringify({
          type: 'powerup_state',
          inventory: player.inventory,
          effects: player.effects
        }));
      }
    } else if (msg.type === 'rtc_signal' && msg.to && room.isPrivate) {
      const targetWs = room.socketsById.get(Number(msg.to));
      if (targetWs && targetWs.readyState === 1) {
        targetWs.send(JSON.stringify({ type: 'rtc_signal', from: id, signal: msg.signal }));
      }
    }
  });

  ws.on('close', () => {
    leaveCurrentRoom(ws, id);
  });

  ws.on('error', () => {
    leaveCurrentRoom(ws, id);
  });
});

const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 20000);

wss.on('close', () => clearInterval(heartbeatInterval));

function killRoomPlayer(room, victim, killer) {
  if (!victim || !victim.alive) return;
  victim.alive = false;

  const highTierStart = Math.max(8, FRUITS.length - 12);
  const segs = Array.isArray(victim.segments) && victim.segments.length > 0
    ? victim.segments
    : [{ x: victim.x, y: victim.y }];

  const isImportantKill = Boolean(killer && !killer.isBot) || !victim.isBot;
  const maxDrops = isImportantKill ? 45 : 14;
  const step = Math.max(1, Math.ceil(segs.length / maxDrops));

  for (let i = 0; i < segs.length; i += step) {
    const seg = segs[i];
    if (isImportantKill || room.foods.size < 2200) {
      const dropIdx = highTierStart + (i % (FRUITS.length - highTierStart));
      spawnRoomFood(room, null, true, {
        x: Math.max(-ARENA_HALF + 80, Math.min(ARENA_HALF - 80, Math.round(seg.x + (Math.random() - 0.5) * 16))),
        y: Math.max(-ARENA_HALF + 80, Math.min(ARENA_HALF - 80, Math.round(seg.y + (Math.random() - 0.5) * 16)))
      }, dropIdx);
    }
  }

  if (killer && killer.id !== victim.id && killer.alive) {
    killer.kills += 1;
    const killerWs = room.socketsById.get(killer.id);
    if (killerWs && killerWs.readyState === 1) {
      killerWs.send(JSON.stringify({ type: 'kill_credit', victimName: victim.name }));
    }
  }
}

function stepRoomSimulation(room, dt) {
  maintainRoomBots(room);

  for (let i = room.respawnQueue.length - 1; i >= 0; i--) {
    room.respawnQueue[i].timer -= dt;
    if (room.respawnQueue[i].timer <= 0) {
      spawnRoomFood(room, null, true);
      room.respawnQueue.splice(i, 1);
    }
  }

  while (room.powerups.length < POWERUP_COUNT) {
    room.powerups.push(createRoomPowerup(room));
    room.tickPowerupsDirty = true;
  }
  while (room.coins.length < COIN_COUNT) {
    room.coins.push(createRoomCoin(room));
    room.tickCoinsDirty = true;
  }

  const activePlayers = Array.from(room.players.values()).filter((p) => p.alive);

  for (const p of activePlayers) {
    p.age = (p.age || 0) + dt;
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    for (const k of POWERUP_TYPES) {
      if (p.effects[k] > 0) p.effects[k] = Math.max(0, p.effects[k] - dt);
    }

    if (p.isBot) {
      updateBotAI(room, p, dt, activePlayers);
    }

    const r = calcRadius(p.score);
    const hasFreeBoost = p.effects.freeBoost > 0;
    const canBoost = hasFreeBoost || (p.boosting && p.score > 1);
    p.isBoostingNow = canBoost;
    const speed = canBoost ? WORM_BOOST_SPEED : WORM_BASE_SPEED;

    let diff = p.targetAngle - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // խաղացողի շրջադարձը՝ հաստատուն 5 ռադ/վրկ (պետք է համընկնի client/core/gameLoop.js-ի WORM_TURN_RATE-ի հետ)
    const turnRadius = Math.min(r * 1.45, 28);
    const maxStep = p.isBot ? (speed / turnRadius) * dt
      : Math.min(WORM_TURN_RATE, WORM_BASE_SPEED / ropeMinTurnRadius(calcSegmentsCount(p.score), r)) * dt;
    p.angle = Math.abs(diff) <= maxStep ? p.targetAngle : p.angle + Math.sign(diff) * maxStep;

    if (canBoost && !hasFreeBoost) {
      p.score = Math.max(0, p.score - dt * 1);
    }

    p.x += Math.cos(p.angle) * speed * dt;
    p.y += Math.sin(p.angle) * speed * dt;

    if (Math.hypot(p.x - p.path[0].x, p.y - p.path[0].y) >= 0.8) {
      p.path.unshift({ x: p.x, y: p.y });
    } else {
      p.path[0].x = p.x;
      p.path[0].y = p.y;
    }

    if (Math.abs(p.x) >= ARENA_HALF - r || Math.abs(p.y) >= ARENA_HALF - r) {
      const ws = room.socketsById.get(p.id);
      killRoomPlayer(room, p, null);
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'died', score: Math.floor(p.score), kills: p.kills }));
      }
      continue;
    }

    p.segments = ropeBuildSegments(p, calcSegmentsCount(p.score), calcRadius(p.score));

    const isMag = !p.isBot && p.effects.magnet > 0;
    const puEatR = r + (isMag ? 220 : 18);
    for (let i = room.powerups.length - 1; i >= 0; i--) {
      const pu = room.powerups[i];
      const dx = p.x - pu.x;
      const dy = p.y - pu.y;
      if (dx * dx + dy * dy < puEatR * puEatR) {
        if (!p.isBot) {
          p.inventory[pu.type] = (p.inventory[pu.type] || 0) + 1;
          const ws = room.socketsById.get(p.id);
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify({
              type: 'powerup_state',
              picked: pu.type,
              inventory: p.inventory,
              effects: p.effects
            }));
          }
        }
        room.powerups.splice(i, 1);
        room.tickPowerupsDirty = true;
      }
    }

    if (!p.isBot) {
      for (let i = room.coins.length - 1; i >= 0; i--) {
        const c = room.coins[i];
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        if (dx * dx + dy * dy < puEatR * puEatR) {
          const ws = room.socketsById.get(p.id);
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'coin_picked', amount: c.val, x: c.x, y: c.y }));
          }
          room.coins.splice(i, 1);
          room.tickCoinsDirty = true;
        }
      }
    }

    if (p.isBot) {
      const eatR = r + 14;
      for (const f of room.foods.values()) {
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        if (dx * dx + dy * dy < eatR * eatR) {
          p.score += f.val;
          removeRoomFood(room, f.id);
          room.respawnQueue.push({ timer: 1.2 + Math.random() * 1.2 });
          break;
        }
      }
    }
  }

  const stillAlive = Array.from(room.players.values()).filter((p) => p.alive);
  for (const p1 of stillAlive) {
    if (!p1.alive || p1.shield > 0) continue;
    const r1 = calcRadius(p1.score) * 0.78;
    for (const p2 of stillAlive) {
      if (p1.id === p2.id || !p2.alive) continue;
      const r2 = calcRadius(p2.score) * 0.78;
      for (let s = 4; s < p2.segments.length; s += 2) {
        const seg = p2.segments[s];
        const dx = p1.x - seg.x;
        const dy = p1.y - seg.y;
        if (dx * dx + dy * dy < (r1 + r2) * (r1 + r2)) {
          const ws1 = room.socketsById.get(p1.id);
          killRoomPlayer(room, p1, p2);
          if (ws1 && ws1.readyState === 1) {
            ws1.send(JSON.stringify({ type: 'died', score: Math.floor(p1.score), kills: p1.kills }));
          }
          break;
        }
      }
      if (!p1.alive) break;
    }
  }
}

function broadcastRoomState(room) {
  if (room.socketsById.size === 0) return;
  room.tickCounter++;

  const snapshotPlayers = Array.from(room.players.values())
    .filter((p) => p.alive)
    .map((p) => {
      const includeSegs = p.age < 1.0;
      const compactSegs = [];
      if (includeSegs) {
        for (let i = 0; i < p.segments.length; i += 4) {
          compactSegs.push({ x: Math.round(p.segments[i].x), y: Math.round(p.segments[i].y) });
        }
      }
      // Պարանի հանգույցները՝ ամեն 0.5 վրկ (և նոր խաղացողի համար), որ բոլոր կլիենտները նույն մարմինը տեսնեն
      const ropeSync = (p.rope && (room.tickCounter % 10 === 0 || p.age < 1.0))
        ? p.rope.map((n) => [Math.round(n.x * 10) / 10, Math.round(n.y * 10) / 10])
        : undefined;
      return {
        id: p.id,
        name: p.name,
        colors: p.colors,
        rope: ropeSync,
        x: Math.round(p.x),
        y: Math.round(p.y),
        angle: Number(p.angle.toFixed(3)),
        boosting: Boolean(p.isBoostingNow),
        score: Math.floor(p.score),
        shield: Number(p.shield.toFixed(1)),
        segments: compactSegs
      };
    });

  const stateMsg = { type: 'state', players: snapshotPlayers };
  if (room.tickEatenIds.length > 0) stateMsg.eaten = room.tickEatenIds;
  if (room.tickSpawnedFoods.length > 0) stateMsg.spawned = room.tickSpawnedFoods;
  if (room.tickPowerupsDirty) stateMsg.powerups = room.powerups;
  if (room.tickCoinsDirty) stateMsg.coins = room.coins;

  room.tickEatenIds = [];
  room.tickSpawnedFoods = [];
  room.tickPowerupsDirty = false;
  room.tickCoinsDirty = false;

  const payload = JSON.stringify(stateMsg);
  for (const ws of room.socketsById.values()) {
    if (ws.readyState === 1) ws.send(payload);
  }
}

let lastTime = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.06, (now - lastTime) / 1000);
  lastTime = now;
  for (const room of rooms.values()) {
    stepRoomSimulation(room, dt);
    broadcastRoomState(room);
  }
}, 1000 / TICK_RATE);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Vortex Worms server running on http://0.0.0.0:${PORT}`);
});