//dailyBonus.js
(function () {
  const DAILY_REWARDS = [
    100, 150, 220, 300, 400, 550, 750,
    900, 1050, 1200, 1400, 1600, 1800, 2000
  ];
  const TOTAL_DAYS = DAILY_REWARDS.length; // 14 days
  const STORAGE_KEY = 'vw_daily_streak_v2';

  const BONUS_TEXTS = {
    hy: {
      modalTitle: 'Ամենօրյա Բոնուս (14 օր)',
      dayPrefix: 'Օր',
      bonusLine: (day, reward) => `${day}-րդ օրվա բոնուս՝ <b>+${reward}</b>`,
      claimPrefix: 'Ստանալ',
      claimedText: 'Այսօր ստացված է'
    },
    ru: {
      modalTitle: 'Ежедневный бонус (14 дней)',
      dayPrefix: 'День',
      bonusLine: (day, reward) => `Бонус дня ${day}: <b>+${reward}</b>`,
      claimPrefix: 'Забрать',
      claimedText: 'Уже получено сегодня'
    },
    en: {
      modalTitle: 'Daily Bonus (14 Days)',
      dayPrefix: 'Day',
      bonusLine: (day, reward) => `Day ${day} bonus: <b>+${reward}</b>`,
      claimPrefix: 'Claim',
      claimedText: 'Already claimed today'
    }
  };

  function dayNum(ts = Date.now()) {
    return Math.floor(ts / 86400000);
  }

  function readBonusData() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function writeBonusData(obj) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  function getBonusStatus() {
    const now = Date.now();
    const today = dayNum(now);
    const saved = readBonusData();

    if (!saved || typeof saved.lastDay !== 'number') {
      return { canClaim: true, day: 1, reward: DAILY_REWARDS[0], msLeft: 0 };
    }

    const diff = today - saved.lastDay;
    if (diff <= 0) {
      const curStreak = Math.max(1, Math.min(TOTAL_DAYS, saved.streak || 1));
      const nextDay = curStreak < TOTAL_DAYS ? curStreak + 1 : 1;
      return {
        canClaim: false,
        day: nextDay,
        reward: DAILY_REWARDS[nextDay - 1],
        msLeft: Math.max(0, (today + 1) * 86400000 - now)
      };
    }

    const nextDay = diff === 1 ? ((saved.streak || 0) % TOTAL_DAYS) + 1 : 1;
    return { canClaim: true, day: nextDay, reward: DAILY_REWARDS[nextDay - 1], msLeft: 0 };
  }

  function formatLeft(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  window.openDailyBonusModal = function () {
    const lang = (typeof state !== 'undefined' && BONUS_TEXTS[state.lang]) ? state.lang : 'hy';
    const bt = BONUS_TEXTS[lang];
    const status = getBonusStatus();
    const titleEl = document.getElementById('infoModalTitle');
    const bodyEl = document.getElementById('infoModalBody');
    if (!titleEl || !bodyEl) return;

    titleEl.textContent = bt.modalTitle;

    const daysHtml = DAILY_REWARDS.map((amt, i) => {
      const d = i + 1;
      const isCurrent = d === status.day;
      const isDone = !status.canClaim && d < status.day;
      const isBig = d === 7 || d === 14;
      const border = isCurrent
        ? '#f59e0b'
        : (isDone ? '#22c55e' : (isBig ? 'rgba(245,158,11,0.5)' : 'rgba(148,163,184,0.35)'));
      const bg = isCurrent
        ? 'rgba(245,158,11,0.16)'
        : (isDone ? 'rgba(34,197,94,0.14)' : 'rgba(15,23,42,0.05)');
      const gridSpan = d >= 13 ? 'grid-column: span 2;' : '';
      return `
        <div style="${gridSpan}padding:6px 4px;border-radius:10px;border:2px solid ${border};background:${bg};">
          <div style="font-size:10px;font-weight:800;opacity:.85;">${bt.dayPrefix} ${d}${isDone ? ' ✓' : ''}</div>
          <div style="font-size:13px;font-weight:900;color:#d97706;">+${amt}</div>
        </div>
      `;
    }).join('');

    const claimedMsg = bt.claimedText;
    const claimBtnLabel = `${bt.claimPrefix} +${status.reward}`;

    bodyEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:8px;">
        ${daysHtml}
      </div>
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;">
        ${status.canClaim
          ? bt.bonusLine(status.day, status.reward)
          : `${claimedMsg} (${formatLeft(status.msLeft)})`}
      </div>
      <button type="button" class="play-main-btn ui-btn" id="dailyBonusClaimBtn"
        style="font-size:16px;padding:9px 14px;opacity:${status.canClaim ? '1' : '0.55'};"
        ${status.canClaim ? '' : 'disabled'}>
        ${status.canClaim ? claimBtnLabel : '✓'}
      </button>
    `;

    if (typeof openModal === 'function') openModal('infoModal');

    const btn = document.getElementById('dailyBonusClaimBtn');
    if (btn && status.canClaim) {
      btn.addEventListener('click', () => {
        const fresh = getBonusStatus();
        if (!fresh.canClaim) return;
        writeBonusData({ lastDay: dayNum(), streak: fresh.day, at: Date.now() });
        state.coins = (Number(state.coins) || 0) + fresh.reward;
        state.dailyClaimed = true;
        if (typeof playTone === 'function') playTone(780, 'triangle', 0.15, 0.08);
        if (typeof saveState === 'function') saveState();
        if (typeof updateUI === 'function') updateUI();
        if (typeof window.scheduleDailyBonusReminder === 'function') {
          window.scheduleDailyBonusReminder(12);
        }
        window.openDailyBonusModal();
      });
    }
  };
})();