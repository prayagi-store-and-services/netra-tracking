/* Netra Tracking — trains between stations page.
   No data is ever invented here: every number comes from the Netra Tracking API,
   which names its source in the reply. */
(function () {
  'use strict';

  var NT = window.NT;
  var $ = NT.$, el = NT.el, clear = NT.clear, pill = NT.pill, notice = NT.notice,
      loading = NT.loading, apiGet = NT.apiGet, errorText = NT.errorText,
      showError = NT.showError, sourceLine = NT.sourceLine, telegramBlock = NT.telegramBlock;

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

    /* Station suggestions cost data, so the page asks once per distinct query
       and keeps the answer: typing a name does not re-ask for a prefix it has
       already seen, a newer keystroke cancels the request it replaced, and a
       station picked from the list is remembered, so pressing the button does
       not look the same station up a second time. */
    var stationCache = Object.create(null);
    var byCode = Object.create(null);
    var inflight = { from: null, to: null };
    var picked = { from: null, to: null };

    function cacheKey(value) {
      return value.toUpperCase().replace(/\s+/g, ' ').trim();
    }

    function lookup(value) {
      var key = cacheKey(value);
      if (stationCache[key]) return Promise.resolve(stationCache[key]);
      return apiGet('/api/v1/stations', { q: value }).then(function (res) {
        var rows = (res.body && res.body.data) || [];
        stationCache[key] = rows;
        rows.forEach(function (r) { byCode[r.code] = r; });
        return rows;
      });
    }

    function renderOptions(list, rows) {
      rows.forEach(function (r) { byCode[r.code] = r; });
      clear(list);
      rows.forEach(function (r) {
        var opt = document.createElement('option');
        opt.value = r.code;
        opt.label = r.name + (r.state ? ' (' + r.state + ')' : '');
        list.appendChild(opt);
      });
    }

    function fillList(input, list, which) {
      if (!input || !list) return;
      var value = (input.value || '').trim();
      if (value.length < 2) {
        clear(list);
        return;
      }
      var cached = stationCache[cacheKey(value)];
      if (cached) {
        renderOptions(list, cached);
        return;
      }
      if (inflight[which]) inflight[which].abort();
      var ctrl = new AbortController();
      inflight[which] = ctrl;
      apiGet('/api/v1/stations', { q: value }, ctrl.signal)
        .then(function (res) {
          var rows = (res.body && res.body.data) || [];
          stationCache[cacheKey(value)] = rows;
          if (input.value.trim() === value) renderOptions(list, rows);
        })
        .catch(function () {})
        .then(function () {
          if (inflight[which] === ctrl) inflight[which] = null;
        });
    }

    /* A station chosen from the suggestions is kept, so the search can use its
       code without asking the station service again. */
    function remember(which, input) {
      if (!input) return;
      var value = (input.value || '').trim();
      var hit = byCode[value.toUpperCase()];
      picked[which] = hit ? { value: value, code: hit.code, name: hit.name } : null;
    }

    function debounce(fn, ms) {
      var t = null;
      return function () {
        clearTimeout(t);
        t = setTimeout(fn, ms);
      };
    }

    if (fromInput) {
      fromInput.addEventListener('input', debounce(function () {
        picked.from = null;
        fillList(fromInput, $('plan-from-list'), 'from');
      }, 300));
      fromInput.addEventListener('change', function () { remember('from', fromInput); });
    }
    if (toInput) {
      toInput.addEventListener('input', debounce(function () {
        picked.to = null;
        fillList(toInput, $('plan-to-list'), 'to');
      }, 300));
      toInput.addEventListener('change', function () { remember('to', toInput); });
    }

    function resolve(input, label, which) {
      var value = (input.value || '').trim();
      if (!value) return Promise.reject(label + ' is empty. Type a station name or code.');
      if (picked[which] && picked[which].value === value) return Promise.resolve(picked[which]);
      return lookup(value).then(function (rows) {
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
      resolve(fromInput, 'The From station', 'from')
        .then(function (a) {
          return resolve(toInput, 'The To station', 'to').then(function (b) {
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

  wirePlanner();
})();
