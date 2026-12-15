/* Netra Tracking — shared helpers. Loaded before the page's own module.
   No data is ever invented here: every number comes from the Netra Tracking API,
   which names its source in the reply. */
(function () {
  'use strict';

  /* Set window.NETRA_API before this file to point at a different API origin
     (the local preview leaves it unset and gets the public worker). */
  var API = (window.NETRA_API || 'https://netra-tracking-api.deepak-kushwaha5276.workers.dev').replace(/\/+$/, '');

  /* Telegram live tracking.
     The payload format is owned by the bot. A null value hides the button for
     that result type, so nothing is offered until the bot's format is verified. */
  var TELEGRAM = {
    bot: 'NetraTravelTrackerBot',
    start: {
      pnr: 'pnr_{q}',
      train: 'train_{q}',
      flight: 'flight_{q}'
    }
  };

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function pill(text, kind) {
    return el('span', 'pill' + (kind ? ' ' + kind : ''), text);
  }

  function notice(text, kind) {
    return el('div', 'notice' + (kind ? ' ' + kind : ''), text);
  }

  /* Telegram deep link: opens the bot with the query already in the payload,
     so the user types nothing. Returns null when the format is not set yet. */
  function telegramBlock(kind, value) {
    var template = TELEGRAM.start[kind];
    if (!template || !value) return null;
    var clean = String(value).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return null;
    var payload = template.replace('{q}', clean).replace(/[^A-Za-z0-9_-]/g, '');
    if (!payload || payload.length > 64) return null;

    var wrap = el('div', 'tg-track');
    var link = el('a', 'tg-btn');
    link.href = 'https://t.me/' + TELEGRAM.bot + '?start=' + encodeURIComponent(payload);
    link.rel = 'noopener';
    link.target = '_blank';

    var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '20');
    icon.setAttribute('height', '20');
    icon.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', 'M21.9 4.3l-3 14.2c-.2 1-.8 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.5.5-1 .5l.3-4.7 8.5-7.7c.4-.3-.1-.5-.6-.2L7.2 12.2l-4.5-1.4c-1-.3-1-1 .2-1.4l17.6-6.8c.8-.3 1.6.2 1.4 1.7z');
    icon.appendChild(path);
    link.appendChild(icon);
    link.appendChild(el('span', null, 'Live tracking on Telegram'));

    wrap.appendChild(link);
    wrap.appendChild(
      el(
        'p',
        'small muted',
        'Opens @' +
          TELEGRAM.bot +
          ' with this ' +
          kind +
          ' already filled in, so you type nothing. Live updates then come to you there. The bot is free and has a daily limit: if it is used up, it tells you, and tracking resumes after the reset.'
      )
    );
    return wrap;
  }

  /* Source only. The page does not print how old the data is. */
  function sourceLine(body) {
    if (!body || !body.source) return el('p', 'small muted', '');
    return el('p', 'small muted', 'Source: ' + body.source);
  }

  function loading(node, lines) {
    clear(node);
    var card = el('div', 'card');
    for (var i = 0; i < (lines || 3); i++) {
      var s = el('div', 'skeleton');
      s.style.width = (90 - i * 18) + '%';
      s.style.marginTop = i ? '10px' : '0';
      card.appendChild(s);
    }
    node.appendChild(card);
  }

  /* `outer` is optional: pass a signal to cancel a request that a newer one
     has made pointless (the station suggestions do this), so no bytes are
     spent on an answer nobody will read. */
  function apiGet(path, params, outer) {
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    if (outer) {
      if (outer.aborted) ctrl.abort();
      else outer.addEventListener('abort', function () { ctrl.abort(); }, { once: true });
    }
    return fetch(API + path + '?' + qs, { signal: ctrl.signal, headers: { accept: 'application/json' } })
      .then(function (r) { return r.json().then(function (b) { return { status: r.status, body: b }; }); })
      .then(function (out) { clearTimeout(timer); return out; })
      .catch(function (e) { clearTimeout(timer); throw e; });
  }

  /* The API answers two shapes: {error:{message}} for bad input, and a flat
     {message} for an upstream failure. Show whichever one it sent. */
  function errorText(body) {
    if (body && body.error && body.error.message) return body.error.message;
    if (body && body.message) return body.message;
    return 'That lookup did not work.';
  }

  function showError(node, message) {
    clear(node);
    var card = el('div', 'card');
    card.appendChild(notice(message, 'bad'));
    node.appendChild(card);
  }

  window.NT = {
    API: API,
    $: $,
    el: el,
    clear: clear,
    pill: pill,
    notice: notice,
    loading: loading,
    apiGet: apiGet,
    errorText: errorText,
    showError: showError,
    sourceLine: sourceLine,
    telegramBlock: telegramBlock
  };

  /* Keep digits only in the number fields. */
  document.querySelectorAll('input[data-digits]').forEach(function (input) {
    input.addEventListener('input', function () {
      var clean = input.value.replace(/[^0-9]/g, '');
      if (clean !== input.value) input.value = clean;
    });
  });
})();
