// Explicit, anonymous events through PostHog's public capture API.
// No autocapture, cookies, recordings, user text, URL parameters or filenames.
(() => {
  'use strict';
  const config = window.EXAM_ANALYTICS_CONFIG || {};
  const consentKey = 'examCoachAnalyticsConsent';
  const visitorKey = 'examCoachAnalyticsVisitor';
  const sessionKey = 'examCoachAnalyticsSession';
  const schema = {
    $pageview: [],
    app_opened: [],
    ai_request_finished: ['mode', 'outcome', 'duration_ms'],
    exercise_created: ['mode', 'count'],
    quiz_started: ['count', 'review'],
    quiz_completed: ['count', 'correct', 'review'],
    review_started: ['review', 'count'],
    material_loaded: ['format'],
    question_saved: []
  };
  const enums = {
    language: ['en', 'ru', 'kk'],
    mode: ['chat', 'quiz', 'multiquiz', 'coding', 'flashcards', 'explain', 'summary'],
    outcome: ['success', 'error', 'cancelled', 'invalid_response'],
    review: ['none', 'saved', 'mistakes'],
    format: ['pdf', 'docx', 'xlsx', 'xls']
  };
  let optedIn = false, visitor = null, opened = false;
  const supported = /^phc_[A-Za-z0-9_-]+$/.test(config.projectKey || '') &&
    ['EU', 'US'].includes(config.region) &&
    Array.isArray(config.allowedHosts) && config.allowedHosts.includes(location.hostname) &&
    !location.pathname.startsWith('/tests/') && location.protocol === 'https:';
  function enabled() {
    return supported && optedIn && navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl;
  }
  function sessionId() {
    const now = Date.now();
    let session;
    try { session = JSON.parse(localStorage.getItem(sessionKey)); } catch (_) {}
    if (!session || !/^[a-f0-9-]{36}$/.test(session.id || '') ||
        !Number.isFinite(session.last) || !Number.isFinite(session.start) ||
        now < session.last || now - session.last >= 30 * 60 * 1000 ||
        now - session.start >= 24 * 60 * 60 * 1000) {
      session = {id: crypto.randomUUID(), start: now};
    }
    session.last = now;
    localStorage.setItem(sessionKey, JSON.stringify(session));
    return session.id;
  }
  function capture(event, input = {}) {
    try {
      if (!enabled() || !Object.hasOwn(schema, event)) return;
      if (!visitor) {
        visitor = localStorage.getItem(visitorKey);
        if (!/^[a-f0-9-]{36}$/.test(visitor || '')) visitor = crypto.randomUUID();
        localStorage.setItem(visitorKey, visitor);
      }
      const properties = {
        $process_person_profile: false, $is_identified: false, $geoip_disable: true,
        $session_id: sessionId(),
        // This app has one public page. Never include search, hash or study content.
        $current_url: 'https://' + location.hostname + '/', $pathname: '/',
        $host: location.hostname
      };
      for (const key of ['language', ...schema[event]]) {
        const value = input[key];
        if (enums[key]?.includes(value)) properties[key] = value;
        else if (!enums[key] && typeof value === 'number' && Number.isFinite(value) && value >= 0)
          properties[key] = Math.min(Math.round(value), 86400000);
      }
      // Best effort, no retry backlog and no impact on learning requests.
      void fetch('https://' + config.region.toLowerCase() + '.i.posthog.com/i/v0/e/', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        body: JSON.stringify({api_key: config.projectKey, distinct_id: visitor, event, properties})
      }).catch(() => {});
    } catch (_) { /* Storage, crypto and network failures must never break the app. */ }
  }
  function open() {
    if (enabled() && !opened) {
      opened = true;
      capture('$pageview', {language: document.documentElement.lang});
      capture('app_opened', {language: document.documentElement.lang});
    }
  }
  function setConsent(value) {
    optedIn = value === true;
    try {
      localStorage.setItem(consentKey, optedIn ? 'yes' : 'no');
      if (!optedIn) {
        localStorage.removeItem(visitorKey); localStorage.removeItem(sessionKey);
        visitor = null; opened = false;
      }
    } catch (_) {}
    open();
  }
  window.examAnalytics = Object.freeze({capture, setConsent});
  document.addEventListener('DOMContentLoaded', () => {
    // Start automatically unless this browser previously opted out.
    try { optedIn = localStorage.getItem(consentKey) !== 'no'; } catch (_) {}
    const panel = document.getElementById('analyticsSettings');
    const checkbox = document.getElementById('analyticsConsent');
    if (panel) panel.hidden = !supported;
    if (checkbox) {
      checkbox.checked = enabled();
      checkbox.disabled = navigator.doNotTrack === '1' || !!navigator.globalPrivacyControl;
      checkbox.addEventListener('change', () => setConsent(checkbox.checked));
    }
    // app.js applies the saved interface language in its DOMContentLoaded handler.
    queueMicrotask(open);
  });
})();
