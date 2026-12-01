(function () {
  const LEVEL_KEY = 'vw_skin_levels_v1';
  const MAX_SKIN_LEVEL = 5;

  const SHOP_LABELS = {
    hy: {
      selected: 'Ընտրված է',
      select: 'Ընտրել',
      bonusPrefix: 'Բոնուս'
    },
    ru: {
      selected: 'Выбрано',
      select: 'Выбрать',
      bonusPrefix: 'Бонус'
    },
    en: {
      selected: 'Selected',
      select: 'Select',
      bonusPrefix: 'Bonus'
    }
  };

  function loadLevels() {
    try {
      return JSON.parse(localStorage.getItem(LEVEL_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function saveLevels(obj) {
    try {
      localStorage.setItem(LEVEL_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  function getUpgradePrice(skin, level) {
    const base = Math.max(100, Math.round((skin.price || 150) * 0.4));
    return Math.round(base * Math.pow(1.4, Math.max(0, level - 1)));
  }

  window.getEquippedSkinLevel = function () {
    const levels = loadLevels();
    const id = (typeof state !== 'undefined' && state.selectedSkin) ? state.selectedSkin : 'white_pro';
    return levels[id] || 1;
  };

  window.renderShop = function () {
    if (typeof SKINS === 'undefined' || typeof state === 'undefined') return;
    const lang = SHOP_LABELS[state.lang] ? state.lang : 'hy';
    const t = (typeof I18N !== 'undefined' && I18N[state.lang]) ? I18N[state.lang] : {};
    const sl = SHOP_LABELS[lang];
    const grid = document.getElementById('skinsGrid');
    if (!grid) return;

    const levels = loadLevels();
    grid.innerHTML = '';

    SKINS.forEach(skin => {
      const owned = Array.isArray(state.ownedSkins) && state.ownedSkins.includes(skin.id);
      const selected = state.selectedSkin === skin.id;
      const lvl = levels[skin.id] || 1;
      const upgCost = getUpgradePrice(skin, lvl);
      const price = Number(skin.price) || 0;

      const div = document.createElement('div');
      div.className = 'skin-item' + (selected ? ' selected' : '');

      const coinSvg = (typeof GOLD_COIN_SVG !== 'undefined') ? GOLD_COIN_SVG : '';
      let btnsHtml = '';

      if (!owned) {
        btnsHtml = `
          <button type="button" class="skin-action-btn buy ws-buy-btn">
            ${price} ${coinSvg}
          </button>`;
      } else {
        const eqLabel = selected ? (t.selected || sl.selected) : (t.select || sl.select);
        btnsHtml = `
          <button type="button" class="skin-action-btn ws-eq-btn">
            ${eqLabel}
          </button>
          ${lvl < MAX_SKIN_LEVEL
            ? `<button type="button" class="skin-action-btn buy ws-upg-btn" style="margin-top:4px;font-size:11px;padding:4px 6px;">
                 Lv.${lvl + 1} (${upgCost} ${coinSvg})
               </button>`
            : `<div style="font-size:10px;font-weight:800;color:#80ed99;margin-top:4px;">MAX Lv.${MAX_SKIN_LEVEL}</div>`}`;
      }

      div.innerHTML = `
        <div class="skin-preview-dots">
          <span class="skin-dot" style="background:${skin.colors[0]}"></span>
          <span class="skin-dot" style="background:${skin.colors[1]}"></span>
          <span class="skin-dot" style="background:${skin.colors[2]}"></span>
        </div>
        <div class="skin-name">${skin.name[state.lang] || skin.name.hy}</div>
        <div style="font-size:11px;opacity:.8;margin-bottom:4px;">Lv.${lvl}/${MAX_SKIN_LEVEL} (${sl.bonusPrefix} +${lvl * 5}%)</div>
        ${btnsHtml}
      `;

      const buyBtn = div.querySelector('.ws-buy-btn');
      if (buyBtn) {
        buyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if ((Number(state.coins) || 0) >= price) {
            state.coins = (Number(state.coins) || 0) - price;
            if (!Array.isArray(state.ownedSkins)) state.ownedSkins = [];
            if (!state.ownedSkins.includes(skin.id)) state.ownedSkins.push(skin.id);
            state.selectedSkin = skin.id;
            levels[skin.id] = levels[skin.id] || 1;
            saveLevels(levels);
            if (typeof playTone === 'function') playTone(750, 'triangle', 0.14, 0.08);
            if (typeof saveState === 'function') saveState();
            if (typeof updateUI === 'function') updateUI();
            window.renderShop();
          } else if (typeof playTone === 'function') {
            playTone(200, 'sawtooth', 0.12, 0.06);
          }
        });
      }

      const eqBtn = div.querySelector('.ws-eq-btn');
      if (eqBtn) {
        eqBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.selectedSkin = skin.id;
          if (typeof playTone === 'function') playTone(600, 'sine', 0.08, 0.06);
          if (typeof saveState === 'function') saveState();
          if (typeof updateUI === 'function') updateUI();
          window.renderShop();
        });
      }

      const upgBtn = div.querySelector('.ws-upg-btn');
      if (upgBtn) {
        upgBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const curLvl = levels[skin.id] || 1;
          const cost = getUpgradePrice(skin, curLvl);
          if (curLvl < MAX_SKIN_LEVEL && (Number(state.coins) || 0) >= cost) {
            state.coins = (Number(state.coins) || 0) - cost;
            levels[skin.id] = curLvl + 1;
            saveLevels(levels);
            if (typeof playTone === 'function') playTone(860, 'triangle', 0.14, 0.08);
            if (typeof saveState === 'function') saveState();
            if (typeof updateUI === 'function') updateUI();
            window.renderShop();
          } else if (typeof playTone === 'function') {
            playTone(200, 'sawtooth', 0.12, 0.06);
          }
        });
      }

      grid.appendChild(div);
    });
  };
})();