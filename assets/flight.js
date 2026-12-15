/* Netra Tracking — flight position page.
   No data is ever invented here: every number comes from the Netra Tracking API,
   which names its source in the reply. */
(function () {
  'use strict';

  var NT = window.NT;
  var $ = NT.$, el = NT.el, clear = NT.clear, pill = NT.pill, notice = NT.notice,
      loading = NT.loading, apiGet = NT.apiGet, errorText = NT.errorText,
      showError = NT.showError, sourceLine = NT.sourceLine, telegramBlock = NT.telegramBlock;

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


  wire('flight-form', 'flight-result', '/api/v1/flight', 'number', renderFlight, function (v) {
    return v ? null : 'Enter a flight number, for example 6E 6380.';
  });
})();
