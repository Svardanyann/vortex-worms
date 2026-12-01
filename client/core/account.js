//account.js
(function () {
  const ACCOUNT_KEY = 'vw_real_account_v1';
  const GMAIL_LIST_KEY = 'vw_saved_gmails_v1';
  const LANG_CHOSEN_KEY = 'vortex_lang_chosen';
  const GOOGLE_CLIENT_ID = '201112701165-s748lqrgjfd9inf96gotb4pdruv6l63e.apps.googleusercontent.com';
  const API_BASE = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
    ? window.location.origin
    : 'https://92-5-178-137.sslip.io';

  let googleInitialized = false;

  function getLangDict() {
    const lang = (typeof state !== 'undefined' && state && state.lang) || 'hy';
    if (typeof I18N !== 'undefined' && I18N[lang]) return I18N[lang];
    if (typeof I18N !== 'undefined' && I18N.hy) return I18N.hy;
    return {};
  }

  function loadAccount() {
    try {
      return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function saveAccount(acc) {
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
    } catch (_) {}
  }

  function loadSavedGmails() {
    try {
      const list = JSON.parse(localStorage.getItem(GMAIL_LIST_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function rememberGmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) return;
    const list = loadSavedGmails().filter(item => item !== clean);
    list.unshift(clean);
    try {
      localStorage.setItem(GMAIL_LIST_KEY, JSON.stringify(list.slice(0, 8)));
    } catch (_) {}
  }

  function getCandidateGmails(acc, savedGmails) {
    const combined = [];
    const pushEmail = (val) => {
      const clean = String(val || '').trim().toLowerCase();
      if (clean && clean.includes('@') && !combined.includes(clean)) {
        combined.push(clean);
      }
    };

    if (acc && acc.email) pushEmail(acc.email);
    (savedGmails || []).forEach(pushEmail);

    if (typeof state !== 'undefined' && state && state.gmail) {
      pushEmail(state.gmail);
    }

    return combined;
  }

  function decodeGoogleJwt(token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (_) {
      return null;
    }
  }

  window.isAccountLoggedIn = function () {
    const acc = loadAccount();
    return Boolean(acc && (acc.username || acc.email));
  };

  function getProfilePayload() {
    const curState = (typeof state !== 'undefined' && state) ? state : {};
    const chosenLang = localStorage.getItem(LANG_CHOSEN_KEY);
    return {
      name: curState.name || '',
      avatar: curState.avatar || '🐛',
      coins: Number(curState.coins) || 0,
      level: Number(curState.level) || 1,
      xp: Number(curState.xp) || 0,
      bestScore: Number(curState.bestScore) || 0,
      selectedSkin: curState.selectedSkin || 'classic',
      ownedSkins: Array.isArray(curState.ownedSkins) ? curState.ownedSkins : ['classic'],
      lang: (chosenLang && ['hy', 'ru', 'en'].includes(chosenLang)) ? chosenLang : (curState.lang || 'hy')
    };
  }

  function applyRemoteProfile(profile) {
    if (!profile || typeof state === 'undefined') return;
    if (typeof profile.name === 'string') state.name = profile.name.slice(0, 16);
    if (profile.avatar) state.avatar = profile.avatar;
    if (typeof profile.coins === 'number') state.coins = Math.max(0, Math.floor(profile.coins));
    if (typeof profile.level === 'number') state.level = Math.max(1, Math.floor(profile.level));
    if (typeof profile.xp === 'number') state.xp = Math.max(0, Math.floor(profile.xp));
    if (typeof profile.bestScore === 'number') state.bestScore = Math.max(0, Math.floor(profile.bestScore));
    if (profile.selectedSkin) state.selectedSkin = profile.selectedSkin;
    if (Array.isArray(profile.ownedSkins) && profile.ownedSkins.length > 0) {
      state.ownedSkins = profile.ownedSkins;
    }
    const chosenLang = localStorage.getItem(LANG_CHOSEN_KEY);
    if (chosenLang && ['hy', 'ru', 'en'].includes(chosenLang)) {
      state.lang = chosenLang;
      state.langManuallySet = true;
    } else if (!state.langManuallySet && profile.lang && ['hy', 'ru', 'en'].includes(profile.lang)) {
      state.lang = profile.lang;
    }
    if (typeof saveState === 'function') saveState();
    if (typeof updateUI === 'function') updateUI();
  }

  function restoreModalChrome(modalEl) {
    if (!modalEl) return;
    const card = modalEl.querySelector('.modal-card');
    const header = modalEl.querySelector('.modal-header');
    const body = modalEl.querySelector('.modal-body');
    if (card) {
      card.style.background = '';
      card.style.border = '';
      card.style.boxShadow = '';
      card.style.maxWidth = '';
      card.style.width = '';
      card.style.minWidth = '';
      card.style.transform = '';
      card.style.transition = '';
      card.style.opacity = '';
      card.style.animation = '';
    }
    if (header) header.style.display = '';
    if (body) {
      body.style.padding = '';
      body.style.minHeight = '';
      body.style.gap = '';
      body.style.overflow = '';
    }
    if (modalEl._gmailRevealTimer) {
      clearTimeout(modalEl._gmailRevealTimer);
      modalEl._gmailRevealTimer = null;
    }
    if (modalEl._gmailDismissTimer) {
      clearTimeout(modalEl._gmailDismissTimer);
      modalEl._gmailDismissTimer = null;
    }
    if (modalEl._gmailDismissHandler) {
      modalEl.removeEventListener('pointerdown', modalEl._gmailDismissHandler, true);
      modalEl._gmailDismissHandler = null;
    }
    if (modalEl._gmailClickDismissHandler) {
      modalEl.removeEventListener('click', modalEl._gmailClickDismissHandler, true);
      modalEl._gmailClickDismissHandler = null;
    }
    if (modalEl._gmailEscHandler) {
      document.removeEventListener('keydown', modalEl._gmailEscHandler);
      modalEl._gmailEscHandler = null;
    }
  }

  function forceCloseAccountModal() {
    const modalEl = document.getElementById('infoModal');
    if (!modalEl) return;
    restoreModalChrome(modalEl);
    modalEl.classList.remove('open');
    modalEl.style.display = '';
    if (typeof closeModal === 'function') {
      try { closeModal('infoModal'); } catch (_) {}
    }
  }

  window.closeAccountModal = forceCloseAccountModal;

  window.loginWithGmail = async function (gmailAddress) {
    const t = getLangDict();
    const email = String(gmailAddress || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { ok: false, error: t.errInvalidGmail || '' };
    }

    rememberGmail(email);
    const handle = email.split('@')[0].replace(/[^a-z0-9_]/g, '_').slice(0, 20) || 'gmail_user';
    const derivedPin = 'gm_' + email.length + '_' + handle.slice(0, 4);
    const payloadProfile = getProfilePayload();

    try {
      let res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: handle, pin: derivedPin, profile: payloadProfile })
      });
      let data = await res.json();

      if (!res.ok || !data || !data.ok) {
        res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: handle, pin: derivedPin, profile: payloadProfile })
        });
        data = await res.json();
      }

      if (res.ok && data && data.ok) {
        const accountObj = { username: handle, email, token: data.token || '', provider: 'gmail' };
        saveAccount(accountObj);
        if (data.profile) applyRemoteProfile(data.profile);
        if (typeof updateUI === 'function') updateUI();
        return { ok: true, account: accountObj };
      }
    } catch (_) {}

    const localGmailAcc = { username: handle, email, provider: 'gmail', offlineOnly: true };
    saveAccount(localGmailAcc);
    if (typeof state !== 'undefined') {
      if (typeof saveState === 'function') saveState();
      if (typeof updateUI === 'function') updateUI();
    }
    return { ok: true, account: localGmailAcc, offline: true };
  };

  async function handleGoogleCredentialResponse(response) {
    const t = getLangDict();
    const statusEl = document.getElementById('accStatusMsg');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = t.statusGmailWorking || '';
    }

    const credential = response && response.credential;
    if (!credential) {
      forceCloseAccountModal();
      return;
    }

    const decoded = decodeGoogleJwt(credential);
    const payloadProfile = getProfilePayload();

    try {
      const res = await fetch(`${API_BASE}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, profile: payloadProfile })
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && data.user && data.user.email) {
          const email = String(data.user.email).trim().toLowerCase();
          const handle = email.split('@')[0].replace(/[^a-z0-9_]/g, '_').slice(0, 20) || 'gmail_user';
          rememberGmail(email);
          saveAccount({
            username: data.username || handle,
            email,
            token: data.token || '',
            provider: 'gmail'
          });
          if (data.profile) {
            applyRemoteProfile(data.profile);
          }
          if (typeof updateUI === 'function') updateUI();
          forceCloseAccountModal();
          return;
        }
      }
    } catch (_) {}

    if (decoded && decoded.email) {
      const fallbackRes = await window.loginWithGmail(decoded.email);
      if (fallbackRes.ok) {
        forceCloseAccountModal();
        return;
      }
    }

    forceCloseAccountModal();
  }

  function ensureGoogleAuthInitialized() {
    if (!window.google || !google.accounts || !google.accounts.id) return false;
    if (!googleInitialized) {
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true
      });
      googleInitialized = true;
    }
    return true;
  }

  window.triggerGoogleLogin = function () {
    if (!ensureGoogleAuthInitialized()) return false;
    google.accounts.id.prompt();
    return true;
  };

  window.syncAccountProfile = async function () {
    const acc = loadAccount();
    if (!acc || !acc.token) return;
    try {
      await fetch(`${API_BASE}/api/profile/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${acc.token}`
        },
        body: JSON.stringify({ profile: getProfilePayload() })
      });
    } catch (_) {}
  };

  window.logoutAccount = function () {
    try { localStorage.removeItem(ACCOUNT_KEY); } catch (_) {}
    if (window.google && google.accounts && google.accounts.id) {
      try { google.accounts.id.disableAutoSelect(); } catch (_) {}
    }
    if (typeof updateUI === 'function') updateUI();
    forceCloseAccountModal();
  };

  // ---- Google կոճակը նախօրոք (թաքնված) նկարում ենք, որ մոդալը բացվելիս iframe-ը արդեն պատրաստ լինի ----
  let preWrap = null;
  let preReady = false;
  function ensureGoogleBtnPrerendered() {
    if (preWrap) return preWrap;
    if (!window.google || !google.accounts || !google.accounts.id) return null;
    if (!ensureGoogleAuthInitialized()) return null;
    const w = document.createElement('div');
    w.id = 'googleBtnPrerender';
    w.style.cssText = 'position:fixed;left:-9999px;top:0;width:246px;height:42px;overflow:hidden;z-index:70;display:flex;justify-content:center;align-items:center;';
    document.body.appendChild(w);
    try {
      google.accounts.id.renderButton(w, { theme: 'outline', size: 'large', shape: 'pill', width: 246 });
    } catch (_) { w.remove(); return null; }
    preWrap = w;
    const hook = () => {
      const fr = w.querySelector('iframe');
      if (!fr) return false;
      fr.addEventListener('load', () => setTimeout(() => { preReady = true; }, 400), { once: true });
      return true;
    };
    if (!hook()) {
      const mo = new MutationObserver(() => { if (hook()) mo.disconnect(); });
      mo.observe(w, { childList: true, subtree: true });
    }
    return w;
  }
  function placeGoogleBtn(target) {
    if (!preWrap || !target) return;
    const r = target.getBoundingClientRect();
    preWrap.style.left = r.left + 'px';
    preWrap.style.top = r.top + 'px';
  }
  function hideGoogleBtn() {
    if (preWrap) preWrap.style.left = '-9999px';
  }
  (function watchModalClose() {
    const m = document.getElementById('infoModal');
    if (!m) return;
    new MutationObserver(() => { if (!m.classList.contains('open')) hideGoogleBtn(); })
      .observe(m, { attributes: true, attributeFilter: ['class'] });
  })();
  window.addEventListener('resize', () => {
    const w = document.getElementById('googleOfficialBtnWrap');
    const m = document.getElementById('infoModal');
    if (w && m && m.classList.contains('open') && preWrap && preWrap.style.left !== '-9999px') placeGoogleBtn(w);
  });
  (function bootPrerender() {
    let n = 0;
    const iv = setInterval(() => {
      if (ensureGoogleBtnPrerendered() || ++n > 40) clearInterval(iv);
    }, 300);
  })();

  window.openAccountModal = function () {
    const t = getLangDict();
    const acc = loadAccount();
    const savedGmails = loadSavedGmails();
    const candidates = getCandidateGmails(acc, savedGmails);
    const modalEl = document.getElementById('infoModal');
    const titleEl = document.getElementById('infoModalTitle');
    const bodyEl = document.getElementById('infoModalBody');
    if (!modalEl || !titleEl || !bodyEl) return;

    restoreModalChrome(modalEl);

    const card = modalEl.querySelector('.modal-card');
    const header = modalEl.querySelector('.modal-header');
    if (card) {
      card.style.background = '#ffffff';
      card.style.border = 'none';
      card.style.boxShadow = '0 14px 36px rgba(15, 23, 42, 0.25)';
      card.style.width = '286px';
      card.style.maxWidth = '92vw';
      card.style.minWidth = '286px';
      card.style.animation = 'none';
      card.style.transition = 'none';
      card.style.opacity = '0';
    }
    if (header) header.style.display = 'none';
    bodyEl.style.padding = '14px';
    bodyEl.style.gap = '0';
    bodyEl.style.overflow = 'hidden';

    titleEl.textContent = acc ? (acc.email || `@${acc.username}`) : (t.accountTitle || '');

    const accountChoicesHtml = candidates.length > 0
      ? `
        <div id="accGmailChoices" style="display:flex;flex-direction:column;gap:6px;width:100%;margin-top:8px;">
          ${candidates.map(gm => {
            const initial = gm.charAt(0).toUpperCase() || 'G';
            return `
              <button type="button" class="acc-quick-gmail-btn" data-gmail="${gm}" style="width:100%;padding:8px 10px;border-radius:10px;border:1.5px solid #e2e8f0;background:#f8fafc;color:#0f172a;font-weight:700;font-size:13px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;">
                <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span style="width:24px;height:24px;border-radius:999px;background:#3b71e8;color:#fff;font-weight:900;font-size:12px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${initial}</span>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${gm}</span>
                </span>
                <span style="font-size:11px;font-weight:800;color:#2563eb;flex-shrink:0;">${t.loginShort || ''}</span>
              </button>
            `;
          }).join('')}
        </div>
      `
      : '';

    bodyEl.innerHTML = `
      <div id="gmailCleanCard" style="background:#ffffff;color:#1e293b;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;padding-top:26px;width:100%;">
        <button type="button" id="accCloseCleanBtn" aria-label="Close" style="position:absolute;top:0;right:0;width:24px;height:24px;border-radius:999px;border:1px solid #e2e8f0;background:#f1f5f9;color:#334155;font-weight:900;font-size:12px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">✕</button>

        <div id="googleOfficialBtnWrap" style="display:flex;justify-content:center;align-items:center;height:42px;width:246px;overflow:hidden;"></div>

        ${accountChoicesHtml}

        <div id="accStatusMsg" style="display:none;font-size:12px;color:#2563eb;font-weight:700;margin-top:6px;"></div>

        ${acc ? `<button type="button" id="accLogoutBtn" style="width:100%;margin-top:8px;padding:7px;border-radius:10px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-weight:700;font-size:12px;cursor:pointer;">${t.logoutBtn || ''}</button>` : ''}
      </div>
    `;

    if (typeof openModal === 'function') openModal('infoModal');

    document.getElementById('accCloseCleanBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      forceCloseAccountModal();
    });

    const officialWrap = document.getElementById('googleOfficialBtnWrap');
    // Նախօրոք նկարված կոճակը օգտագործում ենք միայն երբ պատրաստ է և մոդալը պտտված (transform) չէ
    const cs = card ? getComputedStyle(card) : null;
    const ms = getComputedStyle(modalEl);
    const noTransform = cs && cs.transform === 'none' && ms.transform === 'none';
    const usePre = !!(preWrap && preReady && noTransform && officialWrap);

    let googleRendered = false;
    if (usePre) {
      googleRendered = true;
    } else if (ensureGoogleAuthInitialized() && officialWrap) {
      try {
        google.accounts.id.renderButton(officialWrap, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          width: 246
        });
        googleRendered = true;
      } catch (_) {}
    }

    if (!googleRendered && officialWrap) {
      officialWrap.innerHTML = `
        <button type="button" id="accGmailFallbackBtn" style="width:100%;padding:10px 14px;border-radius:999px;border:none;background:linear-gradient(180deg,#5b8df6,#3b71e8);color:#ffffff;font-weight:800;font-size:14px;cursor:pointer;">
          ${t.gmailLoginLabel || 'Google'}
        </button>
      `;
      document.getElementById('accGmailFallbackBtn')?.addEventListener('click', () => {
        window.triggerGoogleLogin();
      });
    }

    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      if (modalEl._gmailRevealTimer) { clearTimeout(modalEl._gmailRevealTimer); modalEl._gmailRevealTimer = null; }
      if (usePre) placeGoogleBtn(officialWrap);
      if (card) card.style.opacity = '1';
    };
    if (usePre) {
      // կոճակն արդեն պատրաստ է՝ քարտը և կոճակը հայտնվում են միասին
      modalEl._gmailRevealTimer = setTimeout(reveal, 60);
    } else if (googleRendered && officialWrap) {
      const revealSoon = () => {
        if (modalEl._gmailRevealTimer) clearTimeout(modalEl._gmailRevealTimer);
        modalEl._gmailRevealTimer = setTimeout(reveal, 250);
      };
      const hookIframe = () => {
        const fr = officialWrap.querySelector('iframe');
        if (!fr) return false;
        fr.addEventListener('load', revealSoon, { once: true });
        return true;
      };
      if (!hookIframe()) {
        const mo = new MutationObserver(() => { if (hookIframe()) mo.disconnect(); });
        mo.observe(officialWrap, { childList: true, subtree: true });
        setTimeout(() => mo.disconnect(), 900);
      }
      modalEl._gmailRevealTimer = setTimeout(reveal, 900);
    } else {
      modalEl._gmailRevealTimer = setTimeout(reveal, 90);
    }

    const dismissHandler = (e) => {
      if (card && card.contains(e.target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      forceCloseAccountModal();
    };
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        forceCloseAccountModal();
      }
    };
    modalEl._gmailClickDismissHandler = dismissHandler;
    modalEl._gmailEscHandler = escHandler;
    modalEl._gmailDismissTimer = setTimeout(() => {
      modalEl.addEventListener('click', dismissHandler, true);
    }, 100);
    document.addEventListener('keydown', escHandler);

    const statusEl = document.getElementById('accStatusMsg');
    const runGmailSignIn = async (emailToUse) => {
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = t.statusGmailWorking || '';
      }
      const res = await window.loginWithGmail(emailToUse);
      if (!res.ok) {
        if (statusEl) statusEl.textContent = res.error || '';
        return;
      }
      forceCloseAccountModal();
    };

    bodyEl.querySelectorAll('.acc-quick-gmail-btn').forEach((choiceBtn) => {
      choiceBtn.addEventListener('click', async () => {
        const chosen = choiceBtn.dataset.gmail;
        if (chosen) {
          await runGmailSignIn(chosen);
        }
      });
    });

    document.getElementById('accLogoutBtn')?.addEventListener('click', () => window.logoutAccount());
  };

  async function initAccountOnBoot() {
    ensureGoogleAuthInitialized();
    const acc = loadAccount();
    if (acc && acc.token) {
      try {
        const res = await fetch(`${API_BASE}/api/profile/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${acc.token}`
          },
          body: JSON.stringify({ profile: getProfilePayload() })
        });
        const data = await res.json();
        if (res.ok && data && data.profile) {
          applyRemoteProfile(data.profile);
        }
      } catch (_) {}
    }
    if (typeof updateUI === 'function') updateUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAccountOnBoot);
  } else {
    initAccountOnBoot();
  }
})();