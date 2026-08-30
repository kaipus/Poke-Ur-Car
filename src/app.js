/**
 * UI wiring: combobox -> party -> matcher -> results.
 */
(function (PUC) {
  'use strict';

  var MAX_PARTY = 6;
  var QUICK = ['pikachu', 'charizard', 'eevee', 'snorlax', 'gengar', 'lucario', 'sylveon', 'garchomp', 'mimikyu', 'magikarp'];

  var el = {};
  var party = [];      // [{mon, vibe}]
  var names = [];      // autocomplete index
  var activeIdx = -1;
  var suggestions = [];

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function money(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  // ------------------------------------------------------------------ party

  function renderParty() {
    el.party.innerHTML = party
      .map(function (m, i) {
        var types = m.mon.types
          .map(function (t) {
            return (
              '<span class="type-pill" style="background:' +
              (PUC.TYPE_COLOR[t] || '#888') +
              '">' + esc(t) + '</span>'
            );
          })
          .join('');
        return (
          '<span class="chip">' +
          '<img src="' + esc(m.mon.sprite) + '" alt="" loading="lazy">' +
          '<span>' + esc(m.mon.displayName) + '</span>' +
          '<span class="types">' + types + '</span>' +
          '<button type="button" data-remove="' + i + '" aria-label="Remove ' +
          esc(m.mon.displayName) + '">&times;</button>' +
          '</span>'
        );
      })
      .join('');

    el.input.placeholder = party.length >= MAX_PARTY
      ? 'Party full (6) — remove one to swap'
      : 'Start typing… e.g. charizard, eevee, snorlax';
    el.input.disabled = party.length >= MAX_PARTY;
  }

  el = {
    form: $('form'),
    party: $('party'),
    input: $('mon-input'),
    suggest: $('suggest'),
    quick: $('quick-picks'),
    monError: $('mon-error'),
    zip: $('zip'),
    zipNote: $('zip-note'),
    budget: $('budget'),
    budgetRange: $('budget-range'),
    budgetNote: $('budget-note'),
    count: $('count'),
    go: $('go'),
    status: $('status'),
    results: $('results'),
    summary: $('summary'),
    cards: $('cards'),
  };

  function showError(msg) {
    el.monError.textContent = msg;
    el.monError.hidden = !msg;
  }

  function addMon(name) {
    if (party.length >= MAX_PARTY) return Promise.resolve();
    if (party.some(function (m) { return m.mon.name === name; })) {
      showError(PUC.prettyName(name) + ' is already in your party.');
      return Promise.resolve();
    }
    showError('');
    el.input.value = '';
    hideSuggest();
    return PUC.loadPokemon(name)
      .then(function (mon) {
        if (party.some(function (m) { return m.mon.name === mon.name; })) return;
        party.push({ mon: mon, vibe: PUC.vibeOf(mon) });
        renderParty();
      })
      .catch(function () {
        showError('Couldn’t find “' + name + '”. Try a different spelling.');
      });
  }

  el.party.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-remove]');
    if (!btn) return;
    party.splice(parseInt(btn.dataset.remove, 10), 1);
    renderParty();
    el.input.focus();
  });

  // ----------------------------------------------------------- autocomplete

  function hideSuggest() {
    el.suggest.hidden = true;
    el.suggest.innerHTML = '';
    el.input.setAttribute('aria-expanded', 'false');
    activeIdx = -1;
    suggestions = [];
  }

  function renderSuggest(q) {
    q = q.trim().toLowerCase();
    if (!q) return hideSuggest();

    var starts = [], contains = [];
    for (var i = 0; i < names.length && starts.length + contains.length < 60; i++) {
      var n = names[i];
      if (n.indexOf(q) === 0) starts.push(n);
      else if (n.indexOf(q) > 0) contains.push(n);
    }
    suggestions = starts.concat(contains).slice(0, 12);

    if (!suggestions.length) return hideSuggest();

    el.suggest.innerHTML = suggestions
      .map(function (n, i) {
        return (
          '<li role="option" data-name="' + esc(n) + '" aria-selected="' +
          (i === activeIdx) + '"><span>' + esc(PUC.prettyName(n)) + '</span></li>'
        );
      })
      .join('');
    el.suggest.hidden = false;
    el.input.setAttribute('aria-expanded', 'true');
  }

  function moveActive(delta) {
    if (!suggestions.length) return;
    activeIdx = (activeIdx + delta + suggestions.length) % suggestions.length;
    Array.prototype.forEach.call(el.suggest.children, function (li, i) {
      li.setAttribute('aria-selected', i === activeIdx);
      if (i === activeIdx) li.scrollIntoView({ block: 'nearest' });
    });
  }

  el.input.addEventListener('input', function () {
    activeIdx = -1;
    renderSuggest(el.input.value);
  });

  el.input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') { hideSuggest(); }
    else if (e.key === 'Enter') {
      e.preventDefault(); // never submit the form from the combobox
      var pick = activeIdx >= 0 ? suggestions[activeIdx] : (suggestions[0] || el.input.value);
      if (pick) addMon(String(pick).trim().toLowerCase().replace(/\s+/g, '-'));
    }
  });

  el.suggest.addEventListener('mousedown', function (e) {
    var li = e.target.closest('li[data-name]');
    if (!li) return;
    e.preventDefault();
    addMon(li.dataset.name);
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.combo')) hideSuggest();
  });

  // ------------------------------------------------------------ quick picks

  QUICK.forEach(function (n) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = PUC.prettyName(n);
    b.addEventListener('click', function () { addMon(n); });
    el.quick.appendChild(b);
  });

  // -------------------------------------------------------------- zip/budget

  el.zip.addEventListener('input', function () {
    el.zip.value = el.zip.value.replace(/\D/g, '').slice(0, 5);
    var v = el.zip.value;
    if (v.length < 5) { el.zipNote.textContent = ''; return; }
    var r = PUC.regionProfile(v);
    if (!r.state) {
      el.zipNote.textContent = 'Not a recognized U.S. ZIP prefix — using national averages.';
      return;
    }
    var bits = [r.stateName];
    if (r.snow >= 0.7) bits.push('serious winters → AWD matters');
    else if (r.snow <= 0.15) bits.push('no real winter');
    if (r.ev >= 0.8) bits.push('excellent EV charging');
    else if (r.ev <= 0.35) bits.push('thin EV charging');
    if (r.truck >= 0.85) bits.push('truck country');
    if (r.urban >= 0.8) bits.push('tight city parking');
    el.zipNote.textContent = bits.join(' · ');
  });

  function syncBudget(source) {
    var v = parseInt((source === 'range' ? el.budgetRange : el.budget).value, 10);
    if (isNaN(v)) return;
    if (source === 'range') el.budget.value = v;
    else el.budgetRange.value = Math.max(18000, Math.min(80000, v));

    var affordable = PUC.CARS.filter(function (c) { return c.msrp <= v; }).length;
    var cheapest = Math.min.apply(null, PUC.CARS.map(function (c) { return c.msrp; }));
    el.budgetNote.textContent = v < cheapest
      ? 'Nothing new starts below ' + money(cheapest) + '.'
      : affordable + ' of ' + PUC.CARS.length + ' models in our 2026 list start at or under this.';
  }

  el.budget.addEventListener('input', function () { syncBudget('number'); });
  el.budgetRange.addEventListener('input', function () { syncBudget('range'); });

  // ----------------------------------------------------------------- results

  /**
   * Preference profile: 10 categories, ONE measure — so one series, one hue and
   * no legend (the heading names what is plotted). Sorted descending.
   *
   * No value is printed on the bars. The scale is normalised so the strongest
   * axis is always exactly 100, which makes a direct label on the top bar
   * tautological; the numbers live in the hover/focus tooltip and the table
   * view instead.
   */
  function renderProfile(desire) {
    var rows = PUC.AXES.map(function (ax) {
      return { axis: ax, label: PUC.AXIS_LABEL[ax], value: desire[ax] || 0 };
    }).sort(function (a, b) { return b.value - a.value; });

    var bars = rows
      .map(function (r) {
        var pct = Math.round(r.value * 100);
        return (
          '<div class="bar-row" tabindex="0" role="img" aria-label="' +
          esc(r.label) + ': ' + pct + ' out of 100">' +
          '<span class="cat">' + esc(r.label) + '</span>' +
          '<span class="bar-track"><span class="bar-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="tip">' + esc(r.label) + ' — ' + pct + '/100</span>' +
          '</div>'
        );
      })
      .join('');

    var table =
      '<table class="profile-table" hidden id="profile-table">' +
      '<caption>Preference strength by axis, relative to your strongest (=100).</caption>' +
      '<thead><tr><th scope="col">Axis</th><th scope="col">Strength</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.label) + '</td><td>' + Math.round(r.value * 100) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    return (
      '<div class="profile">' +
      '<div class="profile-head">' +
      '<h3>What your party says you want ' +
      '<span class="cap">· strongest first, scaled to your top preference. Hover a bar for its value.</span></h3>' +
      '<button type="button" class="table-toggle" id="table-toggle" aria-expanded="false" aria-controls="profile-table">Table view</button>' +
      '</div>' +
      '<div class="bars" id="profile-bars">' + bars + '</div>' +
      table +
      '</div>'
    );
  }

  var SWATCH = {
    red: '#c62828', blue: '#1565c0', yellow: '#f9a825', green: '#2e7d32',
    black: '#212121', brown: '#795548', purple: '#6a1b9a', gray: '#9e9e9e',
    white: '#eceff1', pink: '#ec407a',
  };

  function renderCar(entry, rank, firstMon) {
    var c = entry.car;
    var specs = [
      PUC.BODY_LABEL[c.body],
      PUC.POWERTRAIN_LABEL[c.powertrain],
      c.hp + ' hp',
      c.powertrain === 'ev' ? c.rangeMi + ' mi range' : c.mpg + ' mpg combined',
      c.drive + (c.awdAvailable && c.drive === 'FWD' ? ' (AWD available)' : ''),
      c.seats + ' seats',
    ];

    var why = entry.reasons
      .map(function (r) {
        var warn = r.indexOf('⚠︎') === 0 ? ' class="warn"' : '';
        return '<li' + warn + '>' + esc(r) + '</li>';
      })
      .join('');

    var availNotes = entry.availability.notes.length
      ? '<ul>' + entry.availability.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>'
      : '<p style="margin:0">Nothing unusual for your area — normal inventory and normal running costs.</p>';

    var paint = firstMon ? PUC.paintFor(firstMon.color) : null;

    return (
      '<article class="car">' +
      '<div class="car-top">' +
      '<span class="rank">' + rank + '</span>' +
      '<div class="car-name">' +
      '<h3>' + c.year + ' ' + esc(c.make) + ' ' + esc(c.model) + '</h3>' +
      '<p class="blurb">' + esc(c.note) + '</p>' +
      '</div>' +
      '<div class="price"><span class="msrp">' + money(c.msrp) + '</span>' +
      '<span class="from">starting MSRP</span></div>' +
      '</div>' +

      '<div class="match">' +
      '<span class="match-bar"><span style="width:' + entry.match + '%"></span></span>' +
      '<span>' + entry.match + '/100 match</span>' +
      '</div>' +

      '<div class="specs">' +
      specs.map(function (s) { return '<span class="spec">' + esc(s) + '</span>'; }).join('') +
      '</div>' +

      '<ul class="why">' + why + '</ul>' +

      '<div class="panel">' +
      '<h4>In your area · modeled, not a stock check</h4>' +
      availNotes +
      '</div>' +

      '<div class="panel">' +
      '<h4>What it actually costs</h4>' +
      '<div class="cost">' +
      '<div><span class="k">Est. out the door</span><span class="v">' + money(entry.cost.outTheDoor) + '</span></div>' +
      '<div><span class="k">10% down</span><span class="v">' + money(entry.cost.down) + '</span></div>' +
      '<div><span class="k">Est. monthly · 60 mo</span><span class="v">' + money(entry.cost.monthly) + '</span></div>' +
      '</div>' +
      (paint
        ? '<p class="paint"><span class="swatch" style="background:' +
          (SWATCH[firstMon.color] || '#ccc') + '"></span><span>Color to ask for: <strong>' +
          esc(paint) + '</strong>, after ' + esc(firstMon.displayName) + '</span></p>'
        : '') +
      '</div>' +

      '</article>'
    );
  }

  function renderResults(result, budget, count) {
    var monNames = party.map(function (m) { return m.mon.displayName; });
    var listed = monNames.length === 1
      ? monNames[0]
      : monNames.slice(0, -1).join(', ') + ' and ' + monNames[monNames.length - 1];

    var axisWords = result.topAxes.map(function (a) { return PUC.AXIS_LABEL[a]; });

    el.summary.innerHTML =
      '<h2>' + result.picks.length + ' car' + (result.picks.length === 1 ? '' : 's') +
      ' for a ' + esc(listed) + ' fan in ' + esc(result.region.stateName) + '</h2>' +
      '<p class="sub">Under ' + money(budget) + ' MSRP · ' + result.considered +
      ' of ' + PUC.CARS.length + ' 2026 models qualified' +
      (result.overBudget ? ' (' + result.overBudget + ' priced out)' : '') +
      (axisWords.length ? ' · leaning toward ' + esc(axisWords.join(', ')) : '') +
      '</p>' +
      renderProfile(result.desire);

    var firstMon = party.length ? party[0].mon : null;
    el.cards.innerHTML = result.picks
      .map(function (p, i) { return renderCar(p, i + 1, firstMon); })
      .join('');

    if (result.picks.length < count) {
      el.cards.innerHTML +=
        '<div class="status" style="margin:0">Only ' + result.picks.length +
        ' model' + (result.picks.length === 1 ? '' : 's') +
        ' in our 2026 list fit under ' + money(budget) +
        '. Raise the ceiling to see more.</div>';
    }

    var toggle = $('table-toggle');
    toggle.addEventListener('click', function () {
      var table = $('profile-table');
      var bars = $('profile-bars');
      var showTable = table.hidden;
      table.hidden = !showTable;
      bars.hidden = showTable;
      toggle.setAttribute('aria-expanded', String(showTable));
      toggle.textContent = showTable ? 'Chart view' : 'Table view';
    });

    el.results.hidden = false;
    el.status.hidden = true;
    el.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ------------------------------------------------------------------ submit

  el.form.addEventListener('submit', function (e) {
    e.preventDefault();
    hideSuggest();

    if (!party.length) {
      showError('Add at least one Pokémon first.');
      el.input.focus();
      return;
    }
    var budget = parseInt(el.budget.value, 10);
    if (isNaN(budget) || budget < 1000) {
      el.budgetNote.textContent = 'Enter a budget ceiling.';
      el.budget.focus();
      return;
    }
    var count = Math.max(1, Math.min(10, parseInt(el.count.value, 10) || 3));
    el.count.value = count;

    var cheapest = Math.min.apply(null, PUC.CARS.map(function (c) { return c.msrp; }));
    if (budget < cheapest) {
      el.results.hidden = true;
      el.status.hidden = false;
      el.status.textContent =
        'Nothing new in the U.S. starts under ' + money(budget) + '. The cheapest 2026 car ' +
        'in our list is the Nissan Versa at about ' + money(cheapest) +
        '. Under that, a 2–3 year old used car is the honest answer.';
      return;
    }

    var result = PUC.recommend({
      party: party,
      budget: budget,
      zip: el.zip.value,
      count: count,
    });
    renderResults(result, budget, count);
    writeUrl(budget, count);
  });

  // ------------------------------------------------ shareable URL parameters

  /** Reflect the current search in the address bar so results can be linked. */
  function writeUrl(budget, count) {
    var p = new URLSearchParams();
    p.set('mon', party.map(function (m) { return m.mon.name; }).join(','));
    if (el.zip.value.length === 5) p.set('zip', el.zip.value);
    p.set('budget', budget);
    if (count !== 3) p.set('n', count);
    try {
      history.replaceState(null, '', location.pathname + '?' + p.toString());
    } catch (e) {
      // Some browsers reject replaceState on file:// — sharing just isn't
      // available there, which is not worth failing the search over.
    }
  }

  /** Restore a shared search: ?mon=pikachu,eevee&zip=90210&budget=32000&n=3 */
  function readUrl() {
    var p = new URLSearchParams(location.search);
    var mons = (p.get('mon') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!mons.length) return Promise.resolve(false);

    if (p.get('zip')) {
      el.zip.value = p.get('zip').replace(/\D/g, '').slice(0, 5);
      el.zip.dispatchEvent(new Event('input'));
    }
    if (p.get('budget')) {
      el.budget.value = parseInt(p.get('budget'), 10) || el.budget.value;
      syncBudget('number');
    }
    if (p.get('n')) el.count.value = Math.max(1, Math.min(10, parseInt(p.get('n'), 10) || 3));

    return mons
      .slice(0, MAX_PARTY)
      .reduce(function (chain, n) {
        return chain.then(function () { return addMon(n.toLowerCase()); });
      }, Promise.resolve())
      .then(function () {
        return party.length > 0;
      });
  }

  // -------------------------------------------------------------------- init

  $('data-as-of').textContent = PUC.DATA_AS_OF;
  syncBudget('number');
  renderParty();

  el.go.disabled = true;
  PUC.loadNameIndex()
    .then(function (list) {
      names = list;
      el.go.disabled = false;
      if (PUC.isOfflineIndex()) {
        el.status.hidden = false;
        el.status.textContent =
          'Offline mode: PokéAPI is unreachable, so autocomplete is limited to ' +
          names.length + ' bundled Pokémon. Everything else works normally.';
      }
      return readUrl();
    })
    .then(function (restored) {
      if (restored) el.form.requestSubmit();
    });
})(window.PUC);
