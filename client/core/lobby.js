//lobby.js
// ================= DEVICE & UI HELPERS =================
function isMobileOrTouchDevice() {
  if (window.__VORTEX_PLATFORM__ === 'mobile-app' || window.__VORTEX_PLATFORM__ === 'mobile-web') return true;
  const { protocol, hostname, port } = window.location;
  const isCap = Boolean(window.Capacitor) || protocol === 'capacitor:' || protocol === 'file:' || (hostname === 'localhost' && !port);
  return isCap || (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
}

function isPortraitRotated() {
  if (window.__VORTEX_PLATFORM__ === 'mobile-app') return false;
  return window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
}

function toLandscapeCoords(clientX, clientY) {
  if (!isPortraitRotated()) return { x: clientX, y: clientY };
  return {
    x: clientY,
    y: window.innerWidth - clientX
  };
}

function getAccountLabel(t) {
  return (t && (t.accountBtn || t.accountLogin || t.accountTitle)) || '';
}

function detectPreferredLanguage() {
  const supported = ['hy', 'ru', 'en'];
  const navLangs = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || navigator.userLanguage || ''];

  for (const raw of navLangs) {
    const code = String(raw).toLowerCase().split('-')[0];
    if (supported.includes(code)) return code;
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Yerevan') return 'hy';
  } catch (_) {}

  return 'en';
}

const savedChosenLang = localStorage.getItem('vortex_lang_chosen');
if (typeof state !== 'undefined') {
  if (savedChosenLang && ['hy', 'ru', 'en'].includes(savedChosenLang)) {
    state.lang = savedChosenLang;
    state.langManuallySet = true;
  } else if (!state.langManuallySet) {
    const detected = detectPreferredLanguage();
    if (state.lang !== detected) {
      state.lang = detected;
      if (typeof saveState === 'function') saveState();
    }
  }
}

function renderProfileWormBadge() {
  const avatarEl = document.getElementById('lobbyAvatar');
  if (!avatarEl) return;

  const skin = (typeof SKINS !== 'undefined' && Array.isArray(SKINS))
    ? (SKINS.find(s => s.id === state.selectedSkin) || SKINS[0])
    : { colors: ['#70e000', '#38b000', '#ffd166'] };
  const colors = Array.isArray(skin.colors) && skin.colors.length > 0
    ? skin.colors
    : ['#70e000', '#38b000'];

  let canvas = avatarEl.querySelector('canvas.profile-worm-canvas');
  if (!canvas) {
    avatarEl.textContent = '';
    canvas = document.createElement('canvas');
    canvas.className = 'profile-worm-canvas';
    canvas.width = 116;
    canvas.height = 116;
    avatarEl.appendChild(canvas);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const cx = canvas.width * 0.52;
  const cy = canvas.height * 0.54;
  const r = 34;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors[1 % colors.length] || colors[0];
  ctx.lineWidth = r * 1.45;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 4);
  ctx.quadraticCurveTo(cx - 28, cy + 18, cx - 36, cy + 28);
  ctx.stroke();
  ctx.restore();

  const grad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.1, cx, cy, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');

  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  [-0.55, 0.55].forEach((angOffset) => {
    const ang = -0.35 + angOffset;
    const ex = cx + Math.cos(ang) * (r * 0.44);
    const ey = cy + Math.sin(ang) * (r * 0.44);

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(ex + 3, ey - 1, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  });
}

// ================= APPLY LANGUAGE & UI =================
function updateUI() {
  const activeLang = localStorage.getItem('vortex_lang_chosen') || state.lang || 'hy';
  const t = I18N[activeLang] || I18N[state.lang] || I18N.hy;
  const langToggleBtn = document.getElementById('langToggleBtn');
  if (langToggleBtn) langToggleBtn.remove();

  document.getElementById('logoSubText').textContent = t.sub;
  document.getElementById('startGameBtn').textContent = t.play;
  const friendsBtn = document.getElementById('openFriendsBtn');
  if (friendsBtn) friendsBtn.textContent = t.friendsBtn;
  document.getElementById('openShopBtn').textContent = t.workshop;
  document.getElementById('lobbyHintText').textContent = t.hint;
  document.getElementById('freeGiftLabel').textContent = t.free;
  const t1 = document.getElementById('timer1');
  const t2 = document.getElementById('timer2');
  if (t1) t1.textContent = activeLang === 'ru' ? '3д 11ч' : activeLang === 'en' ? '3d 11h' : '3օ 11ժ';
  if (t2) t2.textContent = activeLang === 'ru' ? '23ч 30м' : activeLang === 'en' ? '23h 30m' : '23ժ 30ր';

  renderProfileWormBadge();
  document.getElementById('lobbyLevel').textContent = state.level;

  const isLoggedIn = typeof window.isAccountLoggedIn === 'function' ? window.isAccountLoggedIn() : false;
  const nameBtn = document.getElementById('lobbyNameBtn');
  if (nameBtn) {
    nameBtn.textContent = isLoggedIn ? (state.name || '') : (t.loginShort || '');
    nameBtn.classList.toggle('guest-login', !isLoggedIn);
  }

  document.getElementById('lobbyCoins').textContent = Math.floor(state.coins);
  const xpNeeded = state.level * 100;
  document.getElementById('lobbyXpFill').style.width = Math.min(100, (state.xp / xpNeeded) * 100) + '%';
  document.getElementById('lobbyXpText').textContent = `${state.xp} / ${xpNeeded} XP`;

  const lobbyCoinWrap = document.getElementById('lobbyCoinSvgWrap');
  if (lobbyCoinWrap && !lobbyCoinWrap.dataset.ready) {
    lobbyCoinWrap.innerHTML = renderGoldCoinSvg(19);
    lobbyCoinWrap.dataset.ready = '1';
  }
  const gameCoinWrap = document.getElementById('gameCoinSvgWrap');
  if (gameCoinWrap && !gameCoinWrap.dataset.ready) {
    gameCoinWrap.innerHTML = renderGoldCoinSvg(15);
    gameCoinWrap.dataset.ready = '1';
  }

  document.getElementById('shopModalTitle').textContent = t.shopTitle;
  document.getElementById('profileModalTitle').textContent = t.profileTitle;
  document.getElementById('nameLabel').textContent = t.nameLabel;
  const avatarLabelEl = document.getElementById('avatarLabel');
  if (avatarLabelEl) avatarLabelEl.textContent = t.avatarLabel;
  document.getElementById('saveProfileBtn').textContent = t.save;

  const accBtn = document.getElementById('openAccountBtn');
  if (accBtn) accBtn.textContent = getAccountLabel(t);

  const friendsTitle = document.getElementById('friendsModalTitle');
  if (friendsTitle) friendsTitle.textContent = t.friendsTitle;
  const createRoomTitle = document.getElementById('createRoomTitle');
  if (createRoomTitle) createRoomTitle.textContent = t.createRoomTitle;
  const createRoomSubmitBtn = document.getElementById('createRoomSubmitBtn');
  if (createRoomSubmitBtn) createRoomSubmitBtn.textContent = t.createRoomBtn;
  const joinRoomTitle = document.getElementById('joinRoomTitle');
  if (joinRoomTitle) joinRoomTitle.textContent = t.joinRoomTitle;
  const joinRoomSubmitBtn = document.getElementById('joinRoomSubmitBtn');
  if (joinRoomSubmitBtn) joinRoomSubmitBtn.textContent = t.joinRoomBtn;

  document.getElementById('settingsModalTitle').textContent = t.settingsTitle;
  const musicLabel = document.getElementById('musicSettingLabel');
  if (musicLabel) musicLabel.textContent = t.musicLabel;
  const sfxLabel = document.getElementById('sfxSettingLabel');
  if (sfxLabel) sfxLabel.textContent = t.sfxLabel;

  const musicSlider = document.getElementById('musicVolSlider');
  const musicVal = document.getElementById('musicVolVal');
  if (musicSlider && musicVal) {
    musicSlider.value = state.musicVol;
    musicVal.textContent = `${state.musicVol}%`;
  }
  const sfxSlider = document.getElementById('sfxVolSlider');
  const sfxVal = document.getElementById('sfxVolVal');
  if (sfxSlider && sfxVal) {
    sfxSlider.value = state.sfxVol;
    sfxVal.textContent = `${state.sfxVol}%`;
  }

  document.getElementById('langSettingLabel').textContent = t.langLabel;
  document.getElementById('cycleLangSettingBtn').textContent = t.name;
  document.getElementById('fsSettingLabel').textContent = t.fsLabel;
  document.getElementById('fsSettingBtn').textContent = t.fsOpen;

  document.getElementById('lbTitleText').textContent = t.lb;
  document.getElementById('shieldNotice').textContent = t.shieldEnd;
  document.getElementById('goTitle').textContent = t.gameOver;
  document.getElementById('goScoreLabel').textContent = t.yourScore;
  document.getElementById('playAgainBtn').textContent = t.playAgain;
  document.getElementById('goLobbyBtn').textContent = t.toLobby;

  if (typeof updateGameCoinsHud === 'function') {
    updateGameCoinsHud(state.coins);
  }

  const isPhone = isMobileOrTouchDevice();
  const fsLobbyBtn = document.getElementById('fullscreenLobbyBtn');
  if (fsLobbyBtn) fsLobbyBtn.style.display = isPhone ? 'none' : '';
  const fsGameBtn = document.getElementById('gameFsBtn');
  if (fsGameBtn) fsGameBtn.style.display = isPhone ? 'none' : '';
  const fsSettingRow = document.getElementById('fsSettingRow');
  if (fsSettingRow) fsSettingRow.style.display = isPhone ? 'none' : '';

  if ((state.musicVol ?? 100) > 0) startBgMusic();
  else stopBgMusic();
  if (typeof applyAutoI18n === 'function') applyAutoI18n(document.body);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

// ================= SHARE GAME HELPER =================
async function shareGameInvite(roomCode = null) {
  const activeLang = localStorage.getItem('vortex_lang_chosen') || state.lang || 'hy';
  const t = I18N[activeLang] || I18N.hy;
  const shareUrl = roomCode
    ? `https://92-5-178-137.sslip.io/?room=${roomCode}`
    : 'https://92-5-178-137.sslip.io/';
  const rawText = roomCode
    ? (t.roomShareText || t.shareText || '')
    : (t.shareText || '');
  const shareText = rawText.replace('{code}', roomCode || '');

  const capShare = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
  if (capShare) {
    try {
      await capShare.share({
        title: 'Vortex Worms',
        text: shareText,
        url: shareUrl,
        dialogTitle: t.inviteTitle || 'Vortex Worms'
      });
    } catch (_) {}
    return;
  }

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Vortex Worms',
        text: shareText,
        url: shareUrl
      });
    } catch (_) {}
    return;
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    } catch (_) {}
  }
}

// ================= LOBBY BACKGROUND & INTERACTIVE WORM =================
const lobbyCanvas = document.getElementById('lobbyCanvas');
const lCtx = lobbyCanvas.getContext('2d');
let lw = 0, lh = 0;

function resizeLobby() {
  if (isPortraitRotated()) {
    lw = lobbyCanvas.width = window.innerHeight;
    lh = lobbyCanvas.height = window.innerWidth;
  } else {
    lw = lobbyCanvas.width = window.innerWidth;
    lh = lobbyCanvas.height = window.innerHeight;
  }
}
window.addEventListener('resize', resizeLobby);
resizeLobby();

const lobbyWorm = {
  segments: [],
  segCount: 28,
  segDist: 2.8,
  radius: 13,
  angle: 0,
  speed: 1.5,
  targetPoint: null,
  wanderTimer: 0,
  targetAngle: 0,
  isDragging: false
};

function initLobbyWorm() {
  lobbyWorm.segments = [];
  const startX = (lw || window.innerWidth) * 0.5;
  const startY = (lh || window.innerHeight) * 0.52;
  for (let i = 0; i < lobbyWorm.segCount; i++) {
    lobbyWorm.segments.push({ x: startX - i * lobbyWorm.segDist, y: startY });
  }
}
initLobbyWorm();

lobbyCanvas.addEventListener('pointerdown', (e) => {
  const pt = toLandscapeCoords(e.clientX, e.clientY);
  const mx = pt.x;
  const my = pt.y;

  let grabbed = false;
  for (let i = 0; i < lobbyWorm.segments.length; i++) {
    const s = lobbyWorm.segments[i];
    if (Math.hypot(mx - s.x, my - s.y) < 34) {
      grabbed = true;
      break;
    }
  }
  if (grabbed) {
    lobbyWorm.isDragging = true;
    lobbyWorm.targetPoint = null;
    playTone(520, 'sine', 0.06, 0.05);
  } else {
    lobbyWorm.targetPoint = { x: mx, y: my };
    playTone(440, 'sine', 0.05, 0.04);
  }
});

window.addEventListener('pointermove', (e) => {
  if (!lobbyWorm.isDragging) return;
  const pt = toLandscapeCoords(e.clientX, e.clientY);
  const mx = pt.x;
  const my = pt.y;
  const head = lobbyWorm.segments[0];
  lobbyWorm.angle = Math.atan2(my - head.y, mx - head.x);
  head.x = mx;
  head.y = my;
  for (let i = 1; i < lobbyWorm.segments.length; i++) {
    const prev = lobbyWorm.segments[i - 1];
    const curr = lobbyWorm.segments[i];
    const a = Math.atan2(prev.y - curr.y, prev.x - curr.x);
    curr.x = prev.x - Math.cos(a) * lobbyWorm.segDist;
    curr.y = prev.y - Math.sin(a) * lobbyWorm.segDist;
  }
});

window.addEventListener('pointerup', () => {
  lobbyWorm.isDragging = false;
});

function drawLobbyBackground() {
  const w = lw || lobbyCanvas.width || window.innerWidth;
  const h = lh || lobbyCanvas.height || window.innerHeight;

  const gradient = lCtx.createRadialGradient(
    w / 2, h / 2, 10,
    w / 2, h / 2, w
  );

  gradient.addColorStop(0, '#85da4f');
  gradient.addColorStop(0.5, '#58c73a');
  gradient.addColorStop(1, '#34b029');

  lCtx.fillStyle = gradient;
  lCtx.fillRect(0, 0, w, h);

  lCtx.fillStyle = 'rgba(24, 145, 48, 0.14)';

  function blob(x, y, size) {
    lCtx.beginPath();
    lCtx.moveTo(x, y);

    lCtx.bezierCurveTo(
      x + size, y - size,
      x + size * 1.5, y + size,
      x, y + size * 1.5
    );

    lCtx.bezierCurveTo(
      x - size, y + size * 2,
      x - size * 1.5, y + size,
      x, y
    );

    lCtx.fill();
  }

  blob(-50, 20, 120);
  blob(w - 250, 40, 120);
  blob(-80, h - 250, 150);
  blob(w - 180, h - 250, 140);
  blob(w / 2, h - 30, 130);

  const circles = [
    [0.25, 0.05, 22],
    [0.65, 0.09, 17],
    [0.96, 0.14, 26],
    [0.04, 0.30, 25],
    [0.79, 0.34, 16],
    [0.90, 0.35, 25],
    [0.19, 0.48, 27],
    [0.83, 0.72, 17],
    [0.25, 0.79, 25],
    [0.07, 0.83, 17],
    [0.34, 0.91, 17],
    [0.84, 0.85, 18]
  ];

  circles.forEach(([x, y, r]) => {
    lCtx.beginPath();
    lCtx.arc(w * x, h * y, r, 0, Math.PI * 2);
    lCtx.fillStyle = 'rgba(195, 240, 130, 0.20)';
    lCtx.fill();
  });

  lCtx.fillStyle = 'rgba(10, 28, 14, 0.10)';
  lCtx.fillRect(0, 0, w, h);
}

function drawLobbyWormBody(ctx, segs, r, colors) {
  const len = segs.length;
  if (len === 0) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.strokeStyle = 'rgba(8, 16, 24, 0.35)';
  ctx.lineWidth = r * 2 + 2.4;
  ctx.beginPath();
  ctx.moveTo(segs[0].x, segs[0].y);
  for (let i = 1; i < len; i++) ctx.lineTo(segs[i].x, segs[i].y);
  ctx.stroke();

  const bandStep = 6;
  for (let end = len - 1; end > 0; end -= bandStep) {
    const start = Math.max(0, end - bandStep);
    const bandIdx = Math.floor(start / bandStep);
    ctx.strokeStyle = colors[bandIdx % colors.length];
    ctx.lineWidth = r * 2;
    ctx.beginPath();
    ctx.moveTo(segs[start].x, segs[start].y);
    for (let i = start + 1; i <= end; i++) ctx.lineTo(segs[i].x, segs[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function updateAndDrawLobbyWorm() {
  const head = lobbyWorm.segments[0];
  const padX = Math.min(120, lw * 0.15);
  const minY = lh * 0.28;
  const maxY = lh * 0.74;

  if (!lobbyWorm.isDragging) {
    if (lobbyWorm.targetPoint) {
      const dx = lobbyWorm.targetPoint.x - head.x;
      const dy = lobbyWorm.targetPoint.y - head.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        lobbyWorm.targetPoint = null;
      } else {
        const desired = Math.atan2(dy, dx);
        let diff = desired - lobbyWorm.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        lobbyWorm.angle += diff * 0.08;
        head.x += Math.cos(lobbyWorm.angle) * 2.6;
        head.y += Math.sin(lobbyWorm.angle) * 2.6;
      }
    } else {
      lobbyWorm.wanderTimer--;
      if (lobbyWorm.wanderTimer <= 0) {
        lobbyWorm.wanderTimer = 90 + Math.random() * 90;
        lobbyWorm.targetAngle = lobbyWorm.angle + (Math.random() - 0.5) * 1.1;
      }
      if (head.x < padX) lobbyWorm.targetAngle = 0;
      if (head.x > lw - padX) lobbyWorm.targetAngle = Math.PI;
      if (head.y < minY) lobbyWorm.targetAngle = Math.PI * 0.5;
      if (head.y > maxY) lobbyWorm.targetAngle = -Math.PI * 0.5;

      let diff = lobbyWorm.targetAngle - lobbyWorm.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      lobbyWorm.angle += diff * 0.035;

      head.x += Math.cos(lobbyWorm.angle) * lobbyWorm.speed;
      head.y += Math.sin(lobbyWorm.angle) * lobbyWorm.speed;
    }

    for (let i = 1; i < lobbyWorm.segments.length; i++) {
      const prev = lobbyWorm.segments[i - 1];
      const curr = lobbyWorm.segments[i];
      const a = Math.atan2(prev.y - curr.y, prev.x - curr.x);
      curr.x = prev.x - Math.cos(a) * lobbyWorm.segDist;
      curr.y = prev.y - Math.sin(a) * lobbyWorm.segDist;
    }
  }

  if (lobbyWorm.targetPoint) {
    lCtx.strokeStyle = 'rgba(255, 243, 176, 0.7)';
    lCtx.lineWidth = 2;
    lCtx.beginPath();
    lCtx.arc(lobbyWorm.targetPoint.x, lobbyWorm.targetPoint.y, 10, 0, Math.PI * 2);
    lCtx.stroke();
  }

  const skin = SKINS.find(s => s.id === state.selectedSkin) || SKINS[0];
  const r = lobbyWorm.radius;

  if (typeof renderContinuousWormBody === 'function') {
    renderContinuousWormBody(lCtx, lobbyWorm.segments, r, skin.colors, false);
  } else {
    drawLobbyWormBody(lCtx, lobbyWorm.segments, r, skin.colors);
  }

  const headGrad = lCtx.createRadialGradient(
    head.x - r * 0.28, head.y - r * 0.28, r * 0.12,
    head.x, head.y, r
  );
  headGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  headGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  headGrad.addColorStop(1, 'rgba(0, 0, 0, 0.16)');

  lCtx.fillStyle = skin.colors[0];
  lCtx.beginPath();
  lCtx.arc(head.x, head.y, r, 0, Math.PI * 2);
  lCtx.fill();

  lCtx.fillStyle = headGrad;
  lCtx.beginPath();
  lCtx.arc(head.x, head.y, r, 0, Math.PI * 2);
  lCtx.fill();

  const mx = head.x + Math.cos(lobbyWorm.angle) * (r * 0.66);
  const my = head.y + Math.sin(lobbyWorm.angle) * (r * 0.66);
  lCtx.save();
  lCtx.translate(mx, my);
  lCtx.rotate(lobbyWorm.angle);
  lCtx.strokeStyle = 'rgba(35, 10, 15, 0.65)';
  lCtx.lineWidth = Math.max(1.5, r * 0.09);
  lCtx.lineCap = 'round';
  lCtx.beginPath();
  lCtx.arc(-r * 0.08, 0, r * 0.24, -0.45, 0.45);
  lCtx.stroke();
  lCtx.restore();

  const eyeDist = r * 0.42;
  [-0.58, 0.58].forEach(offset => {
    const ex = head.x + Math.cos(lobbyWorm.angle + offset) * eyeDist;
    const ey = head.y + Math.sin(lobbyWorm.angle + offset) * eyeDist;
    lCtx.fillStyle = '#fff';
    lCtx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    lCtx.lineWidth = 1;
    lCtx.beginPath();
    lCtx.arc(ex, ey, r * 0.29, 0, Math.PI * 2);
    lCtx.fill();
    lCtx.stroke();

    const px = ex + Math.cos(lobbyWorm.angle) * (r * 0.11);
    const py = ey + Math.sin(lobbyWorm.angle) * (r * 0.11);
    lCtx.fillStyle = '#111';
    lCtx.beginPath();
    lCtx.arc(px, py, r * 0.15, 0, Math.PI * 2);
    lCtx.fill();

    lCtx.fillStyle = '#fff';
    lCtx.beginPath();
    lCtx.arc(px - r * 0.04, py - r * 0.04, r * 0.05, 0, Math.PI * 2);
    lCtx.fill();
  });
}

function lobbyLoop() {
  if (!inGame) {
    const isPort = isPortraitRotated();
    const targetW = isPort ? window.innerHeight : window.innerWidth;
    const targetH = isPort ? window.innerWidth : window.innerHeight;
    if (lobbyCanvas.width !== targetW || lobbyCanvas.height !== targetH || lw <= 0 || lh <= 0) {
      resizeLobby();
    }
    // Մոդալ բաց ժամանակ ֆոնը չենք վերագծում՝ blur շերտի տակ canvas-ը կանգնած է, չի թրթռում
    if (!document.querySelector('.modal-backdrop.open')) {
      drawLobbyBackground();
      updateAndDrawLobbyWorm();
    }
  }
  requestAnimationFrame(lobbyLoop);
}
requestAnimationFrame(lobbyLoop);

// ================= MODALS LOGIC =================
function resetInfoModalChrome() {
  const infoModal = document.getElementById('infoModal');
  if (!infoModal) return;
  const card = infoModal.querySelector('.modal-card');
  const header = infoModal.querySelector('.modal-header');
  const body = infoModal.querySelector('.modal-body');
  if (card) {
    card.style.background = '';
    card.style.border = '';
    card.style.boxShadow = '';
    card.style.maxWidth = '';
  }
  if (header) header.style.display = '';
  if (body) body.style.padding = '';
  if (infoModal._gmailDismissTimer) {
    clearTimeout(infoModal._gmailDismissTimer);
    infoModal._gmailDismissTimer = null;
  }
  if (infoModal._gmailDismissHandler) {
    infoModal.removeEventListener('pointerdown', infoModal._gmailDismissHandler, true);
    infoModal._gmailDismissHandler = null;
  }
  if (infoModal._gmailClickDismissHandler) {
    infoModal.removeEventListener('click', infoModal._gmailClickDismissHandler, true);
    infoModal._gmailClickDismissHandler = null;
  }
  if (infoModal._gmailEscHandler) {
    document.removeEventListener('keydown', infoModal._gmailEscHandler);
    infoModal._gmailEscHandler = null;
  }
}

function openModal(id) {
  playTone(500, 'sine', 0.06, 0.05);
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
}

function closeModal(id) {
  playTone(360, 'sine', 0.05, 0.05);
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'infoModal') resetInfoModalChrome();
  el.classList.remove('open');
}

document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('pointerdown', (e) => {
    if (backdrop.id === 'infoModal' && backdrop._gmailDismissHandler) return;
    if (e.target === backdrop) {
      closeModal(backdrop.id);
    }
  });
});

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

document.getElementById('openShopBtn').addEventListener('click', () => {
  if (typeof window.renderShop === 'function') {
    window.renderShop();
  }
  openModal('shopModal');
});

function renderProfileAvatarPicker() {
  const picker = document.getElementById('avatarPicker');
  if (!picker) return;
  const list = (typeof AVATARS !== 'undefined' && Array.isArray(AVATARS))
    ? AVATARS
    : ['🐛', '🐉', '🐍', '🦊', '🦁', '🐼', '🐸', '👾'];

  picker.innerHTML = list.map((av) => {
    const isActive = (state.avatar || '🐛') === av;
    return `<button type="button" class="avatar-choice ui-btn${isActive ? ' active' : ''}" data-avatar="${av}">${av}</button>`;
  }).join('');

  picker.querySelectorAll('.avatar-choice').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosen = btn.dataset.avatar;
      if (!chosen) return;
      state.avatar = chosen;
      playTone(520, 'sine', 0.05, 0.05);
      renderProfileAvatarPicker();
    });
  });
}

function openProfile() {
  const nameInput = document.getElementById('playerNameInput');
  if (nameInput) nameInput.value = state.name || '';
  renderProfileAvatarPicker();
  if (typeof window.requestGameNotificationPermission === 'function') {
    window.requestGameNotificationPermission();
  }
  openModal('profileModal');
}

document.getElementById('openProfileBtn').addEventListener('click', () => {
  openProfile();
});

document.getElementById('lobbyNameBtn').addEventListener('click', () => {
  const isLoggedIn = typeof window.isAccountLoggedIn === 'function' ? window.isAccountLoggedIn() : false;
  if (!isLoggedIn && typeof window.openAccountModal === 'function') {
    window.openAccountModal();
  } else {
    openProfile();
  }
});

document.getElementById('saveProfileBtn').addEventListener('click', () => {
  const val = document.getElementById('playerNameInput').value.trim();
  if (val) state.name = val;
  saveState();
  updateUI();
  if (typeof window.requestGameNotificationPermission === 'function') {
    window.requestGameNotificationPermission();
  }
  if (typeof window.syncAccountProfile === 'function') {
    window.syncAccountProfile();
  }
  closeModal('profileModal');
});

document.getElementById('openSettingsBtn').addEventListener('click', () => openModal('settingsModal'));
document.getElementById('shareGameBtn').addEventListener('click', () => shareGameInvite(null));

document.getElementById('cycleLangSettingBtn').addEventListener('click', () => {
  const idx = (LANGS.indexOf(state.lang) + 1) % LANGS.length;
  state.lang = LANGS[idx];
  state.langManuallySet = true;
  localStorage.setItem('vortex_lang_chosen', state.lang);
  saveState();
  updateUI();
  if (typeof window.syncAccountProfile === 'function') {
    window.syncAccountProfile();
  }
});

const musicSliderEl = document.getElementById('musicVolSlider');
if (musicSliderEl) {
  musicSliderEl.addEventListener('input', (e) => {
    state.musicVol = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    const valEl = document.getElementById('musicVolVal');
    if (valEl) valEl.textContent = `${state.musicVol}%`;
    if (state.musicVol > 0) startBgMusic();
    else stopBgMusic();
    saveState();
  });
}

const sfxSliderEl = document.getElementById('sfxVolSlider');
if (sfxSliderEl) {
  sfxSliderEl.addEventListener('input', (e) => {
    state.sfxVol = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    const valEl = document.getElementById('sfxVolVal');
    if (valEl) valEl.textContent = `${state.sfxVol}%`;
    saveState();
  });
  sfxSliderEl.addEventListener('change', () => playTone(560, 'sine', 0.06, 0.06));
}

document.getElementById('fullscreenLobbyBtn').addEventListener('click', toggleFullscreen);
document.getElementById('fsSettingBtn').addEventListener('click', toggleFullscreen);

document.getElementById('openRecordsBtn').addEventListener('click', () => {
  resetInfoModalChrome();
  const activeLang = localStorage.getItem('vortex_lang_chosen') || state.lang || 'hy';
  const t = I18N[activeLang] || I18N.hy;
  document.getElementById('infoModalTitle').textContent = t.recordsTitle;
  document.getElementById('infoModalBody').innerHTML = `
    <div style="font-size:42px;">🏆</div>
    <div style="font-size:18px;font-weight:800;">${t.bestScore}: <span style="color:#ffd166;">${state.bestScore}</span></div>
    <div style="font-size:15px;color:#cbd5e1;">Level ${state.level}</div>
  `;
  openModal('infoModal');
});

document.querySelectorAll('.promo-card').forEach(card => {
  card.addEventListener('click', () => {
    resetInfoModalChrome();
    if (typeof window.openDailyBonusModal === 'function') {
      window.openDailyBonusModal();
    }
  });
});

document.getElementById('addFreeCoinsBtn').addEventListener('click', () => {
  state.coins += 50;
  playTone(680, 'sine', 0.1, 0.07);
  saveState();
  updateUI();
  if (typeof window.sendGameNotification === 'function') {
    const activeLang = localStorage.getItem('vortex_lang_chosen') || state.lang || 'hy';
    const notifText = activeLang === 'ru'
      ? '+50 монет добавлено на ваш счёт'
      : activeLang === 'en'
        ? '+50 coins added to your account'
        : '+50 մետաղադրամ ավելացվեց քո հաշվին';
    window.sendGameNotification('Vortex Worms', notifText);
  }
});