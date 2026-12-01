(function () {
  const NOTIF_STORAGE_KEY = 'vw_notif_prefs_v1';

  const NOTIF_TRANSLATIONS = {
    'Vortex Worms — Ամենօրյա Բոնուս': {
      hy: 'Vortex Worms — Ամենօրյա Բոնուս',
      ru: 'Vortex Worms — Ежедневный бонус',
      en: 'Vortex Worms — Daily Bonus'
    },
    'Քո հաջորդ բոնուսը պատրաստ է՝ վերցրու մետաղադրամները։': {
      hy: 'Քո հաջորդ բոնուսը պատրաստ է՝ վերցրու մետաղադրամները։',
      ru: 'Ваш следующий бонус готов — заберите монеты!',
      en: 'Your next bonus is ready — claim your coins!'
    },
    '+50 մետաղադրամ ավելացվեց քո հաշվին': {
      hy: '+50 մետաղադրամ ավելացվեց քո հաշվին',
      ru: '+50 монет добавлено на ваш счёт',
      en: '+50 coins added to your account'
    }
  };

  function getActiveLang() {
    const chosen = localStorage.getItem('vortex_lang_chosen');
    if (chosen && ['hy', 'ru', 'en'].includes(chosen)) return chosen;
    if (typeof state !== 'undefined' && state && state.lang) return state.lang;
    return 'hy';
  }

  function translateNotifText(text) {
    const str = String(text || '');
    const lang = getActiveLang();
    if (NOTIF_TRANSLATIONS[str] && NOTIF_TRANSLATIONS[str][lang]) {
      return NOTIF_TRANSLATIONS[str][lang];
    }
    return str;
  }

  function loadNotifPrefs() {
    try {
      return JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY) || '{"enabled":true}') || { enabled: true };
    } catch (_) {
      return { enabled: true };
    }
  }

  function saveNotifPrefs(prefs) {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  window.requestGameNotificationPermission = async function () {
    const prefs = loadNotifPrefs();
    prefs.enabled = true;
    saveNotifPrefs(prefs);

    const capLocal = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (capLocal && typeof capLocal.requestPermissions === 'function') {
      try {
        await capLocal.requestPermissions();
      } catch (_) {}
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (_) {}
    }
  };

  window.sendGameNotification = async function (title, body, delaySeconds = 0) {
    const prefs = loadNotifPrefs();
    if (!prefs.enabled) return;

    const safeTitle = translateNotifText(title || 'Vortex Worms');
    const safeBody = translateNotifText(body || '');

    const capLocal = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (capLocal && typeof capLocal.schedule === 'function') {
      try {
        const atDate = new Date(Date.now() + Math.max(0, delaySeconds) * 1000);
        await capLocal.schedule({
          notifications: [{
            id: Math.floor(Math.random() * 100000) + 1,
            title: safeTitle,
            body: safeBody,
            schedule: delaySeconds > 0 ? { at: atDate } : undefined
          }]
        });
        return;
      } catch (_) {}
    }

    const triggerWebNotif = () => {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(safeTitle, { body: safeBody });
        } catch (_) {}
      }
    };

    if (delaySeconds > 0) {
      setTimeout(triggerWebNotif, delaySeconds * 1000);
    } else {
      triggerWebNotif();
    }
  };

  window.scheduleDailyBonusReminder = function (hoursFromNow = 12) {
    const sec = Math.max(10, Math.floor(hoursFromNow * 3600));
    window.sendGameNotification(
      'Vortex Worms — Ամենօրյա Բոնուս',
      'Քո հաջորդ բոնուսը պատրաստ է՝ վերցրու մետաղադրամները։',
      sec
    );
  };
})();