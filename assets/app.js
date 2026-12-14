/* Netra Tracking — page logic. No data is ever invented here: every number
   comes from the Netra Tracking API, which names its source in the reply. */

(function () {
  'use strict';

  var API = (window.NETRA_API || '').replace(/\/+$/, '');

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

  function apiGet(path, params) {
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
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

  /* ------------------------------------------------------------------ PNR */

  function formatJourneyTime(v) {
    if (!v) return null;
    var m = /^(\d+)H\s*(\d+)M$/i.exec(v.replace(/\s+/g, ''));
    if (!m) return v;
    return m[1] + 'h ' + (m[2].length === 1 ? '0' + m[2] : m[2]) + 'm';
  }

  function renderPnr(node, body) {
    clear(node);
    if (!body.ok) { showError(node, errorText(body)); return; }
    var d = body.data;

    var card = el('div', 'card stack');
    var head = el('div', 'spread');
    var left = el('div');
    left.appendChild(el('p', 'big', d.train ? d.train.number + ' ' + d.train.name : 'PNR ' + d.pnr));
    left.appendChild(el('p', 'small muted', 'PNR ' + d.pnr));
    head.appendChild(left);
    var pills = el('div', 'row');
    if (d.status_summary) pills.appendChild(pill(d.status_summary, /CNF|CONFIRM/i.test(d.status_summary) ? 'ok' : /WL|RAC/i.test(d.status_summary) ? 'warn' : ''));
    var chart = d.chart || 'unknown';
    var chartKind = /not prepared/i.test(chart) ? 'info' : /prepared/i.test(chart) ? 'ok' : '';
    pills.appendChild(pill('Chart: ' + chart, chartKind));
    head.appendChild(pills);
    card.appendChild(head);

    if (d.journey) {
      var j = el('dl', 'kv');
      function kv(k, v) {
        if (v === null || v === undefined || v === '') return;
        j.appendChild(el('dt', null, k));
        j.appendChild(el('dd', null, v));
      }
      kv('From', d.journey.from.name + ' (' + d.journey.from.code + ')');
      kv('Scheduled departure', d.journey.from.departure);
      kv('To', d.journey.to.name + ' (' + d.journey.to.code + ')');
      kv('Scheduled arrival', d.journey.to.arrival);
      kv('Boarding date', d.journey.boarding_date);
      kv('Class', d.journey.travel_class);
      kv('Journey time', formatJourneyTime(d.journey.journey_time));
      kv('Platform', d.journey.platform_hint);
      card.appendChild(j);
    }

    if (d.passengers && d.passengers.length) {
      card.appendChild(el('h3', null, 'Passengers'));
      d.passengers.forEach(function (p) {
        var row = el('div', 'passenger');
        row.appendChild(el('span', 'who', 'Passenger ' + p.no));
        var what = 'Booked ' + p.booking + ' · now ' + p.current;
        if (p.berth) what += ' · berth ' + p.berth;
        row.appendChild(el('span', 'what', what));
        card.appendChild(row);
      });
    } else {
      card.appendChild(el('p', 'small muted', 'No passenger rows in the reply. That usually means the chart is not prepared yet.'));
    }

    card.appendChild(notice('Scheduled times are the booking times, not a live position. "Chart NOT PREPARED" means berths are not final yet.'));
    card.appendChild(sourceLine(body));
    var tg = telegramBlock('pnr', d.pnr);
    if (tg) card.appendChild(tg);
    node.appendChild(card);
  }

  /* ---------------------------------------------------------------- train */

  function renderTrain(node, body) {
    clear(node);
    if (!body.ok) { showError(node, errorText(body)); return; }
    var d = body.data;

    var card = el('div', 'card stack');
    card.appendChild(el('p', 'big', d.train ? d.train.number + ' ' + d.train.name : 'Train status'));

    if (!d.running) {
      card.appendChild(pill('Not running today', 'warn'));
      card.appendChild(el('p', null, d.message || 'This train is not running today.'));
      if (d.runs_on && d.runs_on.length) {
        card.appendChild(el('p', 'small muted', 'Runs on: ' + d.runs_on.join(', ')));
      }
      card.appendChild(notice('We only show a position the railway source has actually reported. When a train is not running today there is nothing to show, so we show nothing instead of a guess.'));
      card.appendChild(sourceLine(body));
      var tgOff = telegramBlock('train', d.train && d.train.number);
      if (tgOff) card.appendChild(tgOff);
      node.appendChild(card);
      return;
    }

    if (!d.last_report) {
      card.appendChild(pill('No position yet', 'info'));
      card.appendChild(el('p', null, d.message || 'The source has not reported a position for this run yet.'));
      card.appendChild(sourceLine(body));
      node.appendChild(card);
      return;
    }

    var r = d.last_report;
    var mins = r.delay_minutes;
    var kind = mins === null ? '' : mins <= 2 ? 'ok' : mins < 20 ? 'warn' : 'bad';
    card.appendChild(pill(r.delay_approx || 'Delay unknown', kind));

    var dl = el('dl', 'kv');
    dl.appendChild(el('dt', null, 'Last station left'));
    dl.appendChild(el('dd', null, r.station));
    dl.appendChild(el('dt', null, 'Reported'));
    dl.appendChild(el('dd', null, (r.event === 'crossed' ? 'crossed at ' : r.event === 'departed' ? 'departed at ' : 'arrived at ') + r.reported_at));
    if (d.start_date) {
      dl.appendChild(el('dt', null, 'Run started'));
      dl.appendChild(el('dd', null, d.start_date));
    }
    card.appendChild(dl);

    if (d.next_station) {
      var next = el('div', 'card');
      next.style.background = '#0d1a2e';
      next.appendChild(el('p', 'small muted', 'Next station'));
      next.appendChild(el('p', 'big', d.next_station.name));
      next.appendChild(el('p', 'small muted', 'Name only. Arrival time and platform appear after the train has crossed it, because we do not publish a time we cannot stand behind.'));
      card.appendChild(next);
    }

    card.appendChild(notice('Delay is approximate, rounded, and comes from the last report. It is not a promise of when the train will reach the next station.'));
    card.appendChild(sourceLine(body));
    var tgTrain = telegramBlock('train', d.train && d.train.number);
    if (tgTrain) card.appendChild(tgTrain);
    node.appendChild(card);
  }

  /* --------------------------------------------------------------- flight */

  function displayFlight(q) {
    var m = /^([A-Z0-9]{2})(\d{1,4})$/.exec(String(q || '').toUpperCase().replace(/[\s-]+/g, ''));
    return m ? m[1] + ' ' + m[2] : q;
  }

  /* Flight card. Only what the feed reports: in the air, on the ground, or
     unavailable. No inferred states. */
  function renderFlight(node, body) {
    clear(node);
    if (!body.ok) { showError(node, errorText(body)); return; }
    var d = body.data;

    var card = el('div', 'card stack');
    card.appendChild(el('p', 'big', (d.airline ? d.airline + ' ' : '') + displayFlight(d.query)));
    card.appendChild(el('p', 'small muted', 'Radio callsign ' + d.callsign));

    if (!d.found) {
      card.appendChild(pill('Unavailable', ''));
      card.appendChild(el('p', null, 'Free position data does not cover this case.'));
      card.appendChild(
        notice(
          'Community receivers only hear aircraft within range, mostly over land and near populated areas. A flight can be missing while it is flying. We do not guess a state.',
          'bad'
        )
      );
      card.appendChild(sourceLine(body));
      var tgNone = telegramBlock('flight', d.query);
      if (tgNone) card.appendChild(tgNone);
      node.appendChild(card);
      return;
    }

    var dl = el('dl', 'kv');
    function kv(k, v) {
      if (v === null || v === undefined || v === '') return;
      dl.appendChild(el('dt', null, k));
      dl.appendChild(el('dd', null, v));
    }

    if (d.on_ground) {
      card.appendChild(pill('On the ground', 'warn'));
      card.appendChild(el('p', null, 'The feed is reporting the aircraft on the ground, still transmitting a position.'));
      kv('Aircraft', d.aircraft && d.aircraft.type ? d.aircraft.type : null);
      kv('Registration', d.aircraft && d.aircraft.registration ? d.aircraft.registration : null);
      if (d.position) kv('Position', d.position.lat.toFixed(3) + ', ' + d.position.lon.toFixed(3));
      card.appendChild(dl);
    } else {
      card.appendChild(pill('In the air', 'ok'));
      card.appendChild(el('p', null, 'The aircraft is airborne and the position feed is reporting it now.'));
      kv('Aircraft', d.aircraft && d.aircraft.type ? d.aircraft.type : null);
      kv('Registration', d.aircraft && d.aircraft.registration ? d.aircraft.registration : null);
      kv('Altitude', d.altitude_ft === null || d.altitude_ft === undefined ? null : d.altitude_ft.toLocaleString('en-IN') + ' ft');
      kv('Climb rate', d.vertical_rate_fpm === null || d.vertical_rate_fpm === undefined ? null : (d.vertical_rate_fpm > 0 ? '+' : '') + d.vertical_rate_fpm.toLocaleString('en-IN') + ' ft/min');
      kv('Ground speed', d.speed_kmh === null || d.speed_kmh === undefined ? null : d.speed_kmh + ' km/h');
      kv('Heading', d.heading_deg === null || d.heading_deg === undefined ? null : d.heading_deg + '\u00b0');
      if (d.position) kv('Position', d.position.lat.toFixed(3) + ', ' + d.position.lon.toFixed(3));
      card.appendChild(dl);

      if (d.position) {
        var map = el('a', 'small', 'Open this position on a map');
        map.href = 'https://www.openstreetmap.org/?mlat=' + d.position.lat + '&mlon=' + d.position.lon + '#map=9/' + d.position.lat + '/' + d.position.lon;
        map.rel = 'noopener nofollow';
        map.target = '_blank';
        card.appendChild(map);
      }
      card.appendChild(notice(d.limits || 'Position only. No gate, terminal, delay or schedule.', 'warn'));
    }

    card.appendChild(sourceLine(body));
    var tgFlight = telegramBlock('flight', d.query);
    if (tgFlight) card.appendChild(tgFlight);
    node.appendChild(card);
  }

  /* --------------------------------------------------------------- wiring */

  var MODES = {
    pnr: {
      label: 'PNR number',
      placeholder: '10 digit PNR',
      maxlength: 10,
      button: 'Check PNR',
      path: '/api/v1/pnr',
      param: 'pnr',
      invalid: 'A PNR has 10 digits. Check the number on the ticket.'
    },
    train: {
      label: 'Train number',
      placeholder: 'For example 12626',
      maxlength: 5,
      button: 'Check train',
      path: '/api/v1/train',
      param: 'number',
      invalid: 'A train number has 4 or 5 digits, for example 12626.'
    }
  };

  function wireTrack() {
    var tool = document.querySelector('[data-track-tool]');
    if (!tool) return;
    var form = tool.querySelector('#track-form');
    var input = tool.querySelector('#track-input');
    var label = tool.querySelector('#track-label');
    var submit = tool.querySelector('#track-submit');
    var errorEl = tool.querySelector('#track-error');
    var out = document.getElementById('track-result');
    var buttons = Array.prototype.slice.call(tool.querySelectorAll('.chooser-opt'));
    var mode = tool.getAttribute('data-default') === 'train' ? 'train' : 'pnr';

    function setError(text) {
      if (!text) {
        errorEl.hidden = true;
        errorEl.textContent = '';
        input.removeAttribute('aria-invalid');
        return;
      }
      errorEl.hidden = false;
      errorEl.textContent = text;
      input.setAttribute('aria-invalid', 'true');
    }

    function applyMode(next, keepValue) {
      mode = next;
      var m = MODES[mode];
      label.textContent = m.label;
      input.placeholder = m.placeholder;
      input.maxLength = m.maxlength;
      submit.textContent = m.button;
      buttons.forEach(function (b) {
        b.setAttribute('aria-checked', b.getAttribute('data-mode') === mode ? 'true' : 'false');
      });
      setError('');
      if (!keepValue) {
        input.value = '';
        clear(out);
      }
      input.focus();
    }

    function digits(v) { return String(v || '').replace(/[^0-9]/g, ''); }

    function isValid(v) {
      if (mode === 'pnr') return digits(v).length === 10;
      return /^[0-9]{4,5}$/.test(digits(v));
    }

    function run(value) {
      var clean = digits(value);
      if (!isValid(clean)) {
        setError(MODES[mode].invalid);
        clear(out);
        input.focus();
        return;
      }
      setError('');
      var m = MODES[mode];
      var params = {};
      params[m.param] = clean;
      submit.disabled = true;
      loading(out);
      if (out.getBoundingClientRect().top > window.innerHeight - 80) {
        out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      apiGet(m.path, params)
        .then(function (res) {
          if (mode === 'pnr') renderPnr(out, res.body);
          else renderTrain(out, res.body);
        })
        .catch(function () {
          showError(out, 'Could not reach the lookup service. Check your connection and try again.');
        })
        .then(function () { submit.disabled = false; });
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () { applyMode(b.getAttribute('data-mode'), false); });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run((input.value || '').trim());
    });

    input.addEventListener('input', function () {
      if (!errorEl.hidden) setError('');
    });

    /* A link like ?pnr=... or ?number=... opens with that lookup already done. */
    var qs = new URLSearchParams(window.location.search);
    var presetPnr = qs.get('pnr');
    var presetTrain = qs.get('number');
    if (presetPnr) {
      applyMode('pnr', true);
      input.value = presetPnr;
      run(presetPnr);
    } else if (presetTrain) {
      applyMode('train', true);
      input.value = presetTrain;
      run(presetTrain);
    } else {
      applyMode(mode, false);
    }
  }

  /* Generic single-input form: used by the flight page. */
  function wire(formId, resultId, path, field, render, validate) {
    var form = $(formId);
    var out = $(resultId);
    if (!form || !out) return;
    var input = form.querySelector('input[name="' + field + '"]');
    var btn = form.querySelector('button[type="submit"]');

    function run(value) {
      var problem = validate(value);
      if (problem) { showError(out, problem); input.focus(); return; }
      if (btn) btn.disabled = true;
      loading(out);
      if (out.getBoundingClientRect().top > window.innerHeight - 80) {
        out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      var params = {};
      params[field] = value;
      apiGet(path, params)
        .then(function (res) { render(out, res.body); })
        .catch(function () {
          showError(out, 'Could not reach the lookup service. Check your connection and try again.');
        })
        .then(function () { if (btn) btn.disabled = false; });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run((input.value || '').trim());
    });

    /* A link like ?number=6E6380 opens with the lookup already done. */
    var preset = new URLSearchParams(window.location.search).get(field);
    if (preset) {
      input.value = preset;
      run(preset.trim());
    }
  }


  /* -------------------------------------------------------------- planner */

  function durationText(mins) {
    if (mins === null || mins === undefined) return '';
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return h + 'h ' + (m < 10 ? '0' + m : m) + 'm';
  }

  function dayText(day) {
    if (!day) return 'same day';
    if (day === 1) return 'next day';
    return 'day ' + day;
  }

  function runsText(days) {
    if (!days || days.length === 7) return 'Daily';
    return days.join(', ');
  }

  function renderPlan(node, body) {
    clear(node);
    if (!body.ok) {
      showError(node, errorText(body));
      return;
    }
    var d = body.data;
    var cov = d.coverage || {};

    var head = el('div', 'card stack');
    head.appendChild(el('p', 'big', d.from.name + ' to ' + d.to.name));
    if (d.direct.length) {
      var shown = d.direct.length;
      var total = cov.direct_found || shown;
      head.appendChild(
        el(
          'p',
          'muted',
          total > shown
            ? shown + ' of ' + total + ' direct trains shown, earliest first.'
            : total + (total === 1 ? ' direct train' : ' direct trains') + ' in our timetable.'
        )
      );
    }
    node.appendChild(head);

    if (!d.direct.length) {
      var empty = el('div', 'card stack');
      empty.appendChild(el('p', 'big', 'Is timetable me is route ki train nahi mili'));
      empty.appendChild(
        el(
          'p',
          null,
          'Ho sakta hai dataset me wo train na ho, matlab ye nahi ki train hi nahi hai. Our free timetable has ' +
            (cov.trains_serving_from || 0) +
            ' trains that stop at ' +
            d.from.name +
            ' and ' +
            (cov.trains_serving_to || 0) +
            ' that stop at ' +
            d.to.name +
            ', but no single train covers both.'
        )
      );
      empty.appendChild(notice('Direct trains only in this version. Trains that need a change of train are not worked out yet, so this list is not the whole picture.'));
      node.appendChild(empty);
      return;
    }

    d.direct.forEach(function (t) {
      var card = el('div', 'card stack');
      card.appendChild(el('p', 'big', t.train.number + ' ' + t.train.name));
      var dl = el('dl', 'kv');
      dl.appendChild(el('dt', null, 'Departs'));
      dl.appendChild(el('dd', null, t.depart.time + ', ' + dayText(t.depart.day)));
      dl.appendChild(el('dt', null, 'Arrives'));
      dl.appendChild(el('dd', null, t.arrive.time + ', ' + dayText(t.arrive.day)));
      dl.appendChild(el('dt', null, 'Journey'));
      dl.appendChild(el('dd', null, durationText(t.duration_minutes)));
      dl.appendChild(el('dt', null, 'Runs on'));
      dl.appendChild(el('dd', null, runsText(t.runs_on)));
      card.appendChild(dl);
      card.appendChild(el('p', 'small muted', 'Timetable time, not today\'s running position. Seats and fares are on IRCTC.'));
      node.appendChild(card);
    });

    if (cov.direct_found > d.direct.length) {
      node.appendChild(notice('Showing the first ' + d.direct.length + ' of ' + cov.direct_found + ' direct trains, earliest departure first.'));
    }
  }

  function wirePlanner() {
    var form = $('plan-form');
    var out = $('plan-result');
    if (!form || !out) return;
    var fromInput = $('plan-from');
    var toInput = $('plan-to');
    var dateInput = $('plan-date');
    var btn = $('plan-submit');
    var errBox = $('plan-error');

    function setError(text) {
      if (!errBox) return;
      if (!text) {
        errBox.hidden = true;
        errBox.textContent = '';
        return;
      }
      errBox.hidden = false;
      errBox.textContent = text;
    }

    function fillList(input, list) {
      if (!input || !list) return;
      var value = (input.value || '').trim();
      if (value.length < 2) {
        clear(list);
        return;
      }
      apiGet('/api/v1/stations', { q: value })
        .then(function (res) {
          clear(list);
          var rows = (res.body && res.body.data) || [];
          rows.forEach(function (r) {
            var opt = document.createElement('option');
            opt.value = r.code;
            opt.label = r.name + (r.state ? ' (' + r.state + ')' : '');
            list.appendChild(opt);
          });
        })
        .catch(function () {});
    }

    function debounce(fn, ms) {
      var t = null;
      return function () {
        clearTimeout(t);
        t = setTimeout(fn, ms);
      };
    }

    if (fromInput) fromInput.addEventListener('input', debounce(function () { fillList(fromInput, $('plan-from-list')); }, 250));
    if (toInput) toInput.addEventListener('input', debounce(function () { fillList(toInput, $('plan-to-list')); }, 250));

    function resolve(input, label) {
      var value = (input.value || '').trim();
      if (!value) return Promise.reject(label + ' is empty. Type a station name or code.');
      return apiGet('/api/v1/stations', { q: value }).then(function (res) {
        var rows = (res.body && res.body.data) || [];
        var up = value.toUpperCase().replace(/\s+/g, '');
        var exact = rows.filter(function (r) { return r.code === up; })[0];
        var pick = exact || rows[0];
        if (!pick) {
          throw new Error('We could not find a station called "' + value + '" in our timetable. Try the station code, or pick from the suggestions.');
        }
        return pick;
      });
    }

    function run() {
      setError('');
      var date = (dateInput && dateInput.value) || '';
      if (btn) btn.disabled = true;
      loading(out);
      resolve(fromInput, 'The From station')
        .then(function (a) {
          return resolve(toInput, 'The To station').then(function (b) {
            if (a.code === b.code) throw new Error('Pick two different stations.');
            var params = { from: a.code, to: b.code };
            if (date) params.date = date;
            return apiGet('/api/v1/plan', params).then(function (res) {
              renderPlan(out, res.body);
            });
          });
        })
        .catch(function (e) {
          clear(out);
          setError(e && e.message ? e.message : 'Could not reach the timetable service. Check your connection and try again.');
        })
        .then(function () {
          if (btn) btn.disabled = false;
        });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run();
    });

    var q = new URLSearchParams(window.location.search);
    if (q.get('from') && toInput) {
      fromInput.value = q.get('from');
      toInput.value = q.get('to') || '';
      if (dateInput && q.get('date')) dateInput.value = q.get('date');
      if (toInput.value) run();
    }
  }

  wireTrack();
  wirePlanner();
  wire('flight-form', 'flight-result', '/api/v1/flight', 'number', renderFlight, function (v) {
    return v ? null : 'Enter a flight number, for example 6E 6380.';
  });

  /* Keep digits only in the number fields. */
  document.querySelectorAll('input[data-digits]').forEach(function (input) {
    input.addEventListener('input', function () {
      var clean = input.value.replace(/[^0-9]/g, '');
      if (clean !== input.value) input.value = clean;
    });
  });
})();
