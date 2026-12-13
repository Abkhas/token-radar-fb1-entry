// Token Radar's page. It renders window.RADAR, which main.ts writes to data.js from the same board
// it hands in: no network, no framework, no second copy of the numbers.
(() => {
  'use strict';
  const R = window.RADAR;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // ---------------------------------------------------------------- formatting

  const usd = (v) => {
    if (v === null || !Number.isFinite(v)) return 'n/a';
    const a = Math.abs(v);
    if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
    if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
    return `$${v.toFixed(0)}`;
  };
  const mult = (v) => (v === null || !Number.isFinite(v) ? 'n/a' : `${v >= 1 ? v.toFixed(2) : v.toFixed(3)}x`);
  const pct = (v) => (v === null || !Number.isFinite(v) ? 'n/a' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
  const age = (d) => (d === null ? 'n/a' : d >= 730 ? `${(d / 365).toFixed(1)}y` : `${d}d`);
  const num = (v, places = 3) => (Number.isFinite(v) ? v.toFixed(places) : 'n/a');
  const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  // ---------------------------------------------------------------- the header and the facts

  $('meta').append(
    Object.assign(el('span'), { innerHTML: '' }),
    el('span', '', `Snapshot ${day(R.as_of)}`),
    el('span', '', `Floor ${usd(R.floor_usd)}`),
    el('span', '', `Model ${R.model_version}`),
  );

  const c = R.counts;
  $('lede-p').textContent =
    `The snapshot holds ${c.protocols} protocols; ${c.watchlist} are on make.fun's watchlist and ${c.live} already have a token that trades. ` +
    `Each one left is scored with a model fitted on those live protocols: their market cap over TVL says what the market pays for a dollar of TVL, and the same multiple is applied to the protocol's own TVL. ` +
    `The ${c.live} live protocols stay in their own view, so the board never mixes a guess with a price.`;
  $('lede-note').textContent =
    `The board is a claim about what a token would be worth if the protocol's record stayed as it is; it is not a forecast of whether or when a token is issued.`;

  const facts = [
    ['Protocols scored', c.pre_token],
    ['On the watchlist', c.watchlist],
    ['Live tokens set aside', c.live],
    ['Live with a market cap', c.live_with_mcap],
    ['Fitted on', `${R.model.fitted_on} multiples`],
    ['5-fold CV MAE', num(R.model.cv_mae)],
    ['Median live multiple', mult(R.model.observed_median_multiple)],
  ];
  for (const [label, value] of facts) {
    const f = el('div', 'fact');
    f.append(el('span', '', label), el('b', '', String(value)));
    $('facts').append(f);
  }

  // ---------------------------------------------------------------- the model panel

  for (const t of R.model.terms) {
    const tr = el('tr');
    tr.append(el('td', '', t.label), el('td', 'num', num(t.coefficient, 4)), el('td', 'num', `± ${num(t.std_error, 4)}`));
    $('coef-body').append(tr);
  }
  $('coef-note').textContent = `λ = ${R.model.lambda}; TVL is standardised (mean ${num(R.model.mean_log10_tvl)} log10, sd ${num(R.model.sd_log10_tvl)}), growth is clamped, age is capped.`;

  for (const b of R.model.calibration) {
    const tr = el('tr');
    tr.append(el('td', 'num', mult(b.predicted)), el('td', 'num', mult(b.observed)), el('td', 'num', String(b.n)));
    $('calib-body').append(tr);
  }

  const chosen = R.model.variants.reduce((a, v) => (Math.abs(v.cv_mae - R.model.cv_mae) < Math.abs(a.cv_mae - R.model.cv_mae) ? v : a));
  for (const v of R.model.variants) {
    const tr = el('tr', v === chosen ? 'chosen' : '');
    tr.append(el('td', '', v.name), el('td', 'num', String(v.k)), el('td', 'num', num(v.cv_mae)), el('td', 'num', num(v.cv_median_ape)));
    $('ablate-body').append(tr);
  }

  const f = el('p', 'formula');
  f.append(el('b', '', 'log multiple = '));
  f.append(
    document.createTextNode(
      R.model.terms.map((t) => `${num(t.coefficient, 4)} × ${t.label.toLowerCase()}`).join('  +  ') +
        `   ·   multiple at $10M TVL ${mult(R.model.multiple_at_10m)}   ·   at median TVL ${mult(R.model.multiple_median)}   ·   observed p10 ${mult(R.model.observed_p10_multiple)} p90 ${mult(R.model.observed_p90_multiple)}`,
    ),
  );
  $('formula').replaceChildren(f);

  // ---------------------------------------------------------------- the board

  const state = { tab: 'pre', q: '', category: 'all', sort: 'rank', dir: 1, selected: null };
  const categories = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
  for (const name of categories) $('category').append(new Option(name, name));

  const valueOf = (r, key) => {
    switch (key) {
      case 'name': return r.name.toLowerCase();
      case 'tvl': return r.tvl_usd;
      case 'multiple': return r.multiple;
      case 'implied': return r.implied_value_usd;
      case 'age': return r.age_days ?? -1;
      case 'growth': return r.change_7d ?? -1e9;
      default: return r.rank;
    }
  };

  function visiblePre() {
    const q = state.q.trim().toLowerCase();
    return R.rows.filter((r) => {
      if (state.tab === 'watch' && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      return `${r.name} ${r.slug} ${r.category ?? ''} ${r.chains.join(' ')}`.toLowerCase().includes(q);
    });
  }
  function visibleLive() {
    const q = state.q.trim().toLowerCase();
    return R.live.filter((r) => {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      return `${r.name} ${r.slug} ${r.category ?? ''} ${r.chains.join(' ')}`.toLowerCase().includes(q);
    });
  }

  const maxImplied = Math.max(...R.rows.map((r) => r.implied_value_usd));

  function render() {
    const body = $('board-body');
    body.replaceChildren();
    const live = state.tab === 'live';
    const list = (live ? visibleLive() : visiblePre()).slice().sort((a, b) => state.dir * (valueOf(a, state.sort) > valueOf(b, state.sort) ? 1 : valueOf(a, state.sort) < valueOf(b, state.sort) ? -1 : 0));
    if (!live) {
      $('board-note').textContent = `${list.length} of ${R.rows.length} pre-token protocols shown, ranked by implied value. Click a row for its model terms and farm plan.`;
    } else {
      $('board-note').textContent = `${list.length} of ${R.live.length} trading protocols shown, with the market's own multiple (market cap over TVL). These are not on the board.`;
    }
    $('count').textContent = `${list.length} shown`;

    if (list.length === 0) {
      const tr = el('tr');
      const td = el('td');
      td.colSpan = 7;
      const empty = el('div', 'empty');
      empty.append(el('h3', '', 'Nothing matches these filters'), el('p', '', `No ${live ? 'live' : 'pre-token'} protocol matches "${state.q || 'the chosen category'}".`));
      const reset = el('button', 'button primary', 'Clear filters');
      reset.type = 'button';
      reset.addEventListener('click', () => {
        state.q = '';
        state.category = 'all';
        $('q').value = '';
        $('category').value = 'all';
        render();
      });
      empty.append(reset);
      td.append(empty);
      tr.append(td);
      body.append(tr);
      return;
    }

    for (const r of list) {
      const tr = el('tr');
      tr.dataset.slug = r.slug;
      tr.dataset.selected = String(state.selected === r.slug);
      tr.tabIndex = 0;
      tr.addEventListener('click', () => open(r.slug));
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open(r.slug);
        }
      });

      const rank = el('td', 'num', live ? '' : `#${r.rank}`);
      const name = el('td');
      const wrap = el('div', 'name');
      const b = el('b', '', r.name);
      if (!live && r.watchlist) b.append(el('span', 'watch', 'watchlist'));
      wrap.append(b, el('span', 'sub', [r.category, ...r.chains.slice(0, 2)].filter(Boolean).join(' · ') || r.slug));
      name.append(wrap);

      const tvl = el('td', 'num', usd(r.tvl_usd));
      const m = el('td', 'num', mult(r.multiple));
      let implied;
      if (live) {
        implied = el('td', 'num', usd(r.mcap_usd));
        m.title = 'market cap over TVL';
      } else {
        const box = el('div', 'implied');
        const bar = el('div', 'bar');
        const fill = el('i');
        fill.style.width = `${Math.max(2, (r.implied_value_usd / maxImplied) * 100).toFixed(1)}%`;
        bar.append(fill);
        box.append(el('span', 'num', usd(r.implied_value_usd)), bar);
        implied = el('td');
        implied.append(box);
      }
      const ageCell = el('td', 'num', live ? '' : age(r.age_days));
      const growth = el('td', `num ${r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'}`, pct(r.change_7d));

      tr.append(rank, name, tvl, m, implied, ageCell, growth);
      body.append(tr);
    }
  }

  function open(slug) {
    const r = R.rows.find((x) => x.slug === slug);
    const l = R.live.find((x) => x.slug === slug);
    const row = r ?? l;
    if (!row) return;
    state.selected = slug;
    $('detail').hidden = false;
    $('detail-name').textContent = row.name;
    $('detail-slug').textContent = [row.slug, row.category, ...row.chains].filter(Boolean).join(' · ');
    const body = $('detail-body');
    body.replaceChildren();

    const facts = [
      ['TVL', usd(row.tvl_usd)],
      ['7d change', pct(row.change_7d)],
    ];
    if (r) {
      facts.push(['Implied value', usd(r.implied_value_usd)], ['Multiple', mult(r.multiple)], ['Age', age(r.age_days)], ['Board rank', `#${r.rank}`], ['Watchlist', r.watchlist ? 'yes' : 'no']);
    } else {
      facts.push(['Market cap', usd(l.mcap_usd)], ['Market multiple', mult(l.multiple)], ['On the board', 'no, its token trades']);
    }
    const table = el('table', 'mini');
    const tb = el('tbody');
    for (const [k, v] of facts) {
      const tr = el('tr');
      tr.append(el('th', '', k), el('td', 'num', String(v)));
      tb.append(tr);
    }
    table.append(tb);
    body.append(table);

    if (r) {
      const eq = el('section', 'detail-section');
      eq.append(el('h3', '', 'How the multiple is made'));
      const grid = el('div', 'equation');
      const lines = [
        ['size (z of log10 TVL)', num(r.model_terms.size)],
        ['growth term', num(r.model_terms.growth)],
        ['age term', num(r.model_terms.age)],
        ['multiple', mult(r.multiple)],
        ['TVL × multiple', `${usd(r.tvl_usd)} × ${mult(r.multiple)} = ${usd(r.implied_value_usd)}`],
      ];
      for (const [k, v] of lines) {
        const d = el('div');
        d.append(el('span', '', k), el('b', '', v));
        grid.append(d);
      }
      eq.append(grid);
      body.append(eq);

      const plan = el('section', 'detail-section');
      plan.append(el('h3', '', 'Farm plan'));
      const steps = el('ol', 'steps');
      for (const s of r.farm_steps) {
        const li = el('li');
        li.append(el('b', '', s));
        steps.append(li);
      }
      plan.append(steps, el('p', 'note planned', 'Each step is a check to do before committing capital; the order is the order to do them in.'));
      body.append(plan);
    }
    render();
    $('detail-close').focus();
  }

  function close() {
    state.selected = null;
    $('detail').hidden = true;
    render();
  }

  $('detail-close').addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('detail').hidden) close();
  });
  $('q').addEventListener('input', (e) => {
    state.q = e.target.value;
    render();
  });
  $('category').addEventListener('change', (e) => {
    state.category = e.target.value;
    render();
  });
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.addEventListener('click', () => {
      state.tab = button.dataset.tab;
      for (const other of document.querySelectorAll('[data-tab]')) other.setAttribute('aria-pressed', String(other === button));
      render();
    });
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    const key = button.dataset.sort;
    button.parentElement.addEventListener('click', () => {
      if (state.sort === key) state.dir = -state.dir;
      else {
        state.sort = key;
        state.dir = key === 'rank' || key === 'name' ? 1 : -1;
      }
      for (const th of document.querySelectorAll('table.board th')) th.removeAttribute('aria-sort');
      button.parentElement.setAttribute('aria-sort', state.dir === 1 ? 'ascending' : 'descending');
      render();
    });
  }

  // A deep link, so a view can be shared or captured: #slug=<protocol> opens its detail,
  // #tab=live|watch switches the board.
  const hash = new URLSearchParams(location.hash.slice(1));
  const tab = hash.get('tab');
  if (tab === 'live' || tab === 'watch') {
    state.tab = tab;
    for (const button of document.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
  }
  const cat = hash.get('cat');
  if (cat && $('category').querySelector(`option[value="${CSS.escape(cat)}"]`)) {
    state.category = cat;
    $('category').value = cat;
  }
  const q = hash.get('q');
  if (q) {
    state.q = q;
    $('q').value = q;
  }
  const view = hash.get('view');
  if (view === 'board' || view === 'model') document.documentElement.dataset.view = view;
  render();
  const linked = hash.get('slug');
  if (linked && (R.rows.some((r) => r.slug === linked) || R.live.some((r) => r.slug === linked))) open(linked);
})();
