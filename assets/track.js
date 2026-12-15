/* Netra Tracking — PNR status and train running status pages.
   No data is ever invented here: every number comes from the Netra Tracking API,
   which names its source in the reply. */
(function () {
  'use strict';

  var NT = window.NT;
  var $ = NT.$, el = NT.el, clear = NT.clear, pill = NT.pill, notice = NT.notice,
      loading = NT.loading, apiGet = NT.apiGet, errorText = NT.errorText,
      showError = NT.showError, sourceLine = NT.sourceLine, telegramBlock = NT.telegramBlock;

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


  wireTrack();
})();
