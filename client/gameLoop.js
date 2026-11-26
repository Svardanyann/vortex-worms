// ==========================================
// VORTEX WORMS: INPUT, PHYSICS, RENDER & LOOP
// ==========================================

function setBoostState(active) {
  isBoosting = Boolean(active);
}

gameContainer.addEventListener('pointerdown', (e) => {
  if (!isPlaying) return;
  if (e.target.closest('button') || e.target.closest('#voiceBar') || e.target.closest('#activeEffects')) return;

  sfx.ensure();
  requestAppFullscreen();

  const now = Date.now();
  const isDoubleTap = now - lastTapTime < 300;
  lastTapTime = now;

  if (!joystick.active && joystick.pointerId === null) {
    joystick.active = true;
    joystick.pointerId = e.pointerId;
    joystick.originX = e.clientX;
    joystick.originY = e.clientY;
    joystick.knobX = e.clientX;
    joystick.knobY = e.clientY;

    const me = playersMap.get(myId);
    if (me) {
      const cx = gameCanvas.width / 2;
      const cy = gameCanvas.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.hypot(dx, dy) > 8) {
        steerAngle = Math.atan2(dy, dx);
      }
    }

    if (isDoubleTap) {
      boostPointerId = e.pointerId;
      setBoostState(true);
    }
  } else if (boostPointerId === null && e.pointerId !== joystick.pointerId) {
    boostPointerId = e.pointerId;
    setBoostState(true);
  }
});

window.addEventListener('pointermove', (e) => {
  if (!isPlaying) return;
  if (joystick.active && e.pointerId === joystick.pointerId) {
    joystick.knobX = e.clientX;
    joystick.knobY = e.clientY;
    const dx = e.clientX - joystick.originX;
    const dy = e.clientY - joystick.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      steerAngle = Math.atan2(dy, dx);
    }
  }
});

function releasePointerControl(pointerId) {
  if (pointerId === joystick.pointerId) {
    joystick.active = false;
    joystick.pointerId = null;
  }
  if (pointerId === boostPointerId) {
    boostPointerId = null;
    setBoostState(false);
  }
}

window.addEventListener('pointerup', (e) => releasePointerControl(e.pointerId));
window.addEventListener('pointercancel', (e) => releasePointerControl(e.pointerId));
window.addEventListener('blur', () => {
  joystick.active = false;
  joystick.pointerId = null;
  boostPointerId = null;
  setBoostState(false);
});

// ==========================================
// RENDERING HELPERS
// ==========================================
function drawArenaGrid(ctx, camX, camY, zoom) {
  if (!arenaPattern) {
    arenaPattern = ctx.createPattern(ARENA_TILE_CANVAS, 'repeat');
  }
  const viewW = gameCanvas.width / zoom;
  const viewH = gameCanvas.height / zoom;
  const startX = camX - viewW / 2 - 160;
  const startY = camY - viewH / 2 - 160;
  const spanW = viewW + 320;
  const spanH = viewH + 320;

  if (arenaPattern) {
    ctx.fillStyle = arenaPattern;
    ctx.fillRect(startX, startY, spanW, spanH);
  } else {
    ctx.fillStyle = '#47a85d';
    ctx.fillRect(startX, startY, spanW, spanH);
  }

  // Subtle danger tint outside arena bounds
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  if (startY < -arenaHalf) {
    ctx.fillRect(startX, startY, spanW, Math.min(spanH, -arenaHalf - startY));
  }
  if (startY + spanH > arenaHalf) {
    const top = Math.max(startY, arenaHalf);
    ctx.fillRect(startX, top, spanW, startY + spanH - top);
  }
  if (startX < -arenaHalf) {
    const top = Math.max(startY, -arenaHalf);
    const bot = Math.min(startY + spanH, arenaHalf);
    if (bot > top) ctx.fillRect(startX, top, Math.min(spanW, -arenaHalf - startX), bot - top);
  }
  if (startX + spanW > arenaHalf) {
    const left = Math.max(startX, arenaHalf);
    const top = Math.max(startY, -arenaHalf);
    const bot = Math.min(startY + spanH, arenaHalf);
    if (bot > top) ctx.fillRect(left, top, startX + spanW - left, bot - top);
  }

  // Crisp glowing arena border
  ctx.save();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.strokeRect(-arenaHalf, -arenaHalf, arenaHalf * 2, arenaHalf * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-arenaHalf + 5, -arenaHalf + 5, arenaHalf * 2 - 10, arenaHalf * 2 - 10);
  ctx.restore();
}

function shadeHexColor(hex, amount) {
  const clean = (hex || '#38bdf8').replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawWorm(ctx, p, timeSec) {
  const segs = p.segments;
  if (!segs || segs.length === 0) return;

  const baseR = calcClientRadius(p.score);
  const colors = p.colors && p.colors.length ? p.colors : ['#ffffff', '#38bdf8'];
  const isMe = p.id === myId;
  const head = segs[0];

  // Soft ground shadow under worm for depth
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  const shadowStep = Math.max(1, Math.floor(segs.length / 70));
  for (let i = segs.length - 1; i >= 0; i -= shadowStep) {
    const t = segs.length > 1 ? i / (segs.length - 1) : 0;
    const taper = t > 0.72 ? Math.max(0.32, 1 - ((t - 0.72) / 0.28) * 0.68) : 1;
    ctx.beginPath();
    ctx.arc(segs[i].x + 2, segs[i].y + 4, baseR * taper * 0.96, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Smooth rounded segments from tail to neck
  const step = segs.length > 180 ? 2 : 1;
  for (let i = segs.length - 1; i >= 1; i -= step) {
    const seg = segs[i];
    const t = segs.length > 1 ? i / (segs.length - 1) : 0;
    const taper = t > 0.72 ? Math.max(0.32, 1 - ((t - 0.72) / 0.28) * 0.68) : 1;
    const r = baseR * taper;
    const bandIdx = Math.floor(i / 4) % colors.length;
    const col = colors[bandIdx];

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 3D shading & smooth rim (no harsh blocky rectangles)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(seg.x - r * 0.22, seg.y - r * 0.24, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = shadeHexColor(col, -36);
    ctx.lineWidth = Math.max(1, r * 0.11);
    ctx.beginPath();
    ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Boost aura
  if (p.boosting) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 180, 0.62)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(head.x, head.y, baseR + 5 + Math.sin(timeSec * 18) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Spawn protection shield
  if (p.shield > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(head.x, head.y, baseR + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle direction indicator arrow ahead of player's head
  if (isMe) {
    const arrowDist = baseR + 17;
    const ax = head.x + Math.cos(p.renderAngle) * arrowDist;
    const ay = head.y + Math.sin(p.renderAngle) * arrowDist;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(p.renderAngle);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.9)';
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4.5, -4.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Head
  const headCol = colors[0] || '#ffffff';
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(p.renderAngle);

  const hg = ctx.createRadialGradient(-baseR * 0.28, -baseR * 0.28, baseR * 0.1, 0, 0, baseR * 1.06);
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.35, headCol);
  hg.addColorStop(1, shadeHexColor(headCol, -42));

  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(0, 0, baseR * 1.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shadeHexColor(headCol, -55);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Expressive eyes
  const eyeFwd = baseR * 0.34;
  const eyeSide = baseR * 0.48;
  const eyeR = Math.max(3.6, baseR * 0.34);

  for (const side of [-1, 1]) {
    const ex = eyeFwd;
    const ey = side * eyeSide;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.32, ey, eyeR * 0.54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.48, ey - eyeR * 0.25, eyeR * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Player name label
  ctx.save();
  ctx.font = '800 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeText(p.name, head.x, head.y - baseR - 12);
  ctx.fillStyle = isMe ? '#fef08a' : '#ffffff';
  ctx.fillText(p.name, head.x, head.y - baseR - 12);
  ctx.restore();
}

function drawJoystick(ctx) {
  if (!joystick.active) return;
  ctx.save();
  ctx.globalAlpha = 0.78;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const dx = joystick.knobX - joystick.originX;
  const dy = joystick.knobY - joystick.originY;
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, joystick.radius);
  const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
  const kx = joystick.originX + Math.cos(ang) * clampedDist;
  const ky = joystick.originY + Math.sin(ang) * clampedDist;

  ctx.fillStyle = isBoosting ? '#fb923c' : '#ffffff';
  ctx.beginPath();
  ctx.arc(kx, ky, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMinimap(ctx, me) {
  const size = 68;
  const pad = 12;
  const x0 = pad;
  const y0 = gameCanvas.height - size - pad;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, 10);
  ctx.fill();
  ctx.stroke();

  const scale = (size - 8) / (arenaHalf * 2);
  const cx = x0 + size / 2;
  const cy = y0 + size / 2;

  for (const p of playersMap.values()) {
    const px = cx + p.renderX * scale;
    const py = cy + p.renderY * scale;
    const isSelf = p.id === myId;
    ctx.fillStyle = isSelf ? '#fde047' : '#fb7185';
    ctx.beginPath();
    ctx.arc(px, py, isSelf ? 3.4 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function updateLeaderboard(me) {
  const listEl = document.getElementById('leaderboardList');
  if (!listEl) return;

  const sorted = Array.from(playersMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  listEl.innerHTML = sorted
    .map((p, idx) => {
      const cls = p.id === myId ? 'lb-row me' : 'lb-row';
      const safeName = String(p.name || 'Worm').replace(/[<>&]/g, '');
      return `<div class="${cls}"><span>${idx + 1}. ${safeName}</span><span>${Math.floor(p.score)}</span></div>`;
    })
    .join('');

  const coinsValEl = document.getElementById('gameCoinsVal');
  if (coinsValEl) coinsValEl.textContent = String(profile.coins);

  const shieldNotice = document.getElementById('shieldNotice');
  if (shieldNotice && me) {
    shieldNotice.style.display = me.shield > 0 && me.shield < 1.2 ? 'block' : 'none';
  }
}

// ==========================================
// MAIN CLIENT SIMULATION & RENDER LOOP
// ==========================================
let lastFrameTime = performance.now();
let lastHudUpdate = 0;

function gameFrame(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  const timeSec = now / 1000;

  if (isPlaying) {
    const me = playersMap.get(myId);

    for (let k = 0; k < PU_TYPES.length; k++) {
      const type = PU_TYPES[k];
      if (localEffects[type] > 0) {
        localEffects[type] = Math.max(0, localEffects[type] - dt);
      }
    }

    if (me) {
      const targetZoom = localEffects.zoom > 0 ? 0.72 : 1.0;
      cameraZoom += (targetZoom - cameraZoom) * Math.min(1, dt * 6);

      const hasFreeBoost = localEffects.freeBoost > 0;
      const canBoost = hasFreeBoost || (isBoosting && me.score > 1);
      me.boosting = canBoost;
      const speed = canBoost ? 280 : 160;
      const r = calcClientRadius(me.score);

      let diff = steerAngle - me.renderAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRadius = r * 0.98;
      const maxStep = (speed / turnRadius) * dt;
      me.renderAngle = Math.abs(diff) <= maxStep ? steerAngle : me.renderAngle + Math.sign(diff) * maxStep;

      me.renderX += Math.cos(me.renderAngle) * speed * dt;
      me.renderY += Math.sin(me.renderAngle) * speed * dt;

      if (Math.hypot(me.targetX - me.renderX, me.targetY - me.renderY) < 150) {
        me.renderX += (me.targetX - me.renderX) * Math.min(1, dt * 8);
        me.renderY += (me.targetY - me.renderY) * Math.min(1, dt * 8);
      }

      if (!me.path || me.path.length === 0) me.path = [{ x: me.renderX, y: me.renderY }];
      if (Math.hypot(me.renderX - me.path[0].x, me.renderY - me.path[0].y) >= 0.8) {
        me.path.unshift({ x: me.renderX, y: me.renderY });
      } else {
        me.path[0].x = me.renderX;
        me.path[0].y = me.renderY;
      }
      rebuildSmoothSegments(me);

      cameraX += (me.renderX - cameraX) * Math.min(1, dt * 12);
      cameraY += (me.renderY - cameraY) * Math.min(1, dt * 12);

      // Smoothly pull nearby & magnetized fruits toward mouth
      const isMag = localEffects.magnet > 0;
      const pullRadius = r + (isMag ? 225 : 54);
      const eatRadius = r + (isMag ? 34 : 18);

      for (const [id, f] of foodsMap.entries()) {
        const dx = me.renderX - f.x;
        const dy = me.renderY - f.y;
        const dist = Math.hypot(dx, dy);

        if (dist < pullRadius && dist > 0.001) {
          const pullStrength = isMag ? 15.5 : 11.5;
          const stepPull = Math.min(dist, dist * Math.min(1, dt * pullStrength) + 180 * dt);
          f.x += (dx / dist) * stepPull;
          f.y += (dy / dist) * stepPull;
        }

        if (dist <= eatRadius) {
          const sp = FRUIT_SPRITES[f.t] || FRUIT_SPRITES[0];
          flyingFoods.push({
            x: f.x,
            y: f.y,
            sprite: sp.canvas,
            scale: 1.0,
            alpha: 1.0
          });
          foodsMap.delete(id);
          pendingEatIds.push(id);
          me.score += sp.val;
          sfx.playEat();
        }
      }

      if (now - lastEatSend >= 65 && pendingEatIds.length > 0) {
        lastEatSend = now;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'eat_food', ids: pendingEatIds }));
        }
        pendingEatIds = [];
      }

      if (now - lastInputSend >= 45) {
        lastInputSend = now;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'input',
            angle: Number(steerAngle.toFixed(3)),
            boosting: isBoosting
          }));
        }
      }
    }

    for (const p of playersMap.values()) {
      if (p.id === myId) continue;

      let adiff = p.targetAngle - p.renderAngle;
      while (adiff > Math.PI) adiff -= Math.PI * 2;
      while (adiff < -Math.PI) adiff += Math.PI * 2;
      p.renderAngle += adiff * Math.min(1, dt * 14);

      const speed = p.boosting ? 280 : 160;
      p.renderX += Math.cos(p.renderAngle) * speed * dt;
      p.renderY += Math.sin(p.renderAngle) * speed * dt;

      const errX = p.targetX - p.renderX;
      const errY = p.targetY - p.renderY;
      const errDist = Math.hypot(errX, errY);
      if (errDist > 220) {
        p.renderX = p.targetX;
        p.renderY = p.targetY;
      } else if (errDist > 1) {
        p.renderX += errX * Math.min(1, dt * 10);
        p.renderY += errY * Math.min(1, dt * 10);
      }

      if (!p.path || p.path.length === 0) p.path = [{ x: p.renderX, y: p.renderY }];
      if (Math.hypot(p.renderX - p.path[0].x, p.renderY - p.path[0].y) >= 0.8) {
        p.path.unshift({ x: p.renderX, y: p.renderY });
      } else {
        p.path[0].x = p.renderX;
        p.path[0].y = p.renderY;
      }
      rebuildSmoothSegments(p);
    }

    // Animate flying fruits gliding straight into mouth
    for (let i = flyingFoods.length - 1; i >= 0; i--) {
      const ff = flyingFoods[i];
      if (me) {
        const dx = me.renderX - ff.x;
        const dy = me.renderY - ff.y;
        const d = Math.hypot(dx, dy);
        if (d < 14) {
          flyingFoods.splice(i, 1);
          continue;
        }
        const move = Math.min(d, d * Math.min(1, dt * 22) + 260 * dt);
        ff.x += (dx / d) * move;
        ff.y += (dy / d) * move;
        ff.scale = Math.max(0.35, d / 44);
        ff.alpha = Math.min(1, d / 26);
      } else {
        flyingFoods.splice(i, 1);
      }
    }

    gctx.save();
    gctx.translate(gameCanvas.width / 2, gameCanvas.height / 2);
    gctx.scale(cameraZoom, cameraZoom);
    gctx.translate(-cameraX, -cameraY);

    drawArenaGrid(gctx, cameraX, cameraY, cameraZoom);

    const viewHalfW = (gameCanvas.width / cameraZoom) * 0.62;
    const viewHalfH = (gameCanvas.height / cameraZoom) * 0.62;

    for (const f of foodsMap.values()) {
      if (Math.abs(f.x - cameraX) > viewHalfW || Math.abs(f.y - cameraY) > viewHalfH) continue;
      const sp = FRUIT_SPRITES[f.t] || FRUIT_SPRITES[0];
      gctx.drawImage(sp.canvas, f.x - 26, f.y - 26);
    }

    for (let i = 0; i < flyingFoods.length; i++) {
      const ff = flyingFoods[i];
      gctx.save();
      gctx.globalAlpha = ff.alpha;
      gctx.translate(ff.x, ff.y);
      gctx.scale(ff.scale, ff.scale);
      gctx.drawImage(ff.sprite, -26, -26);
      gctx.restore();
    }

    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (Math.abs(c.x - cameraX) > viewHalfW || Math.abs(c.y - cameraY) > viewHalfH) continue;
      const bob = Math.sin(timeSec * 4 + c.id) * 3;
      gctx.drawImage(COIN_SPRITE, c.x - 24, c.y - 24 + bob);
    }

    for (let i = 0; i < powerups.length; i++) {
      const pu = powerups[i];
      if (Math.abs(pu.x - cameraX) > viewHalfW || Math.abs(pu.y - cameraY) > viewHalfH) continue;
      const sp = POWERUP_SPRITES[pu.type] || POWERUP_SPRITES.magnet;
      const bob = Math.sin(timeSec * 3.5 + pu.id) * 3.5;
      gctx.drawImage(sp, pu.x - 32, pu.y - 32 + bob);
    }

    for (const p of playersMap.values()) {
      if (p.id === myId) continue;
      drawWorm(gctx, p, timeSec);
    }
    if (me) {
      drawWorm(gctx, me, timeSec);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 36 * dt;
      ft.alpha -= 1.15 * dt;
      if (ft.alpha <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      gctx.save();
      gctx.globalAlpha = Math.max(0, ft.alpha);
      gctx.font = '900 18px system-ui, -apple-system, sans-serif';
      gctx.textAlign = 'center';
      gctx.lineWidth = 4;
      gctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
      gctx.strokeText(ft.text, ft.x, ft.y);
      gctx.fillStyle = ft.color;
      gctx.fillText(ft.text, ft.x, ft.y);
      gctx.restore();
    }

    gctx.restore();

    drawJoystick(gctx);
    drawMinimap(gctx, me);

    if (now - lastHudUpdate >= 120) {
      lastHudUpdate = now;
      updateLeaderboard(me);
      updatePowerupHud();
    }
  }

  requestAnimationFrame(gameFrame);
}

requestAnimationFrame(gameFrame);