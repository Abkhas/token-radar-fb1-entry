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

  // ---------------------------------------------------------------- the header and the cover

  $('meta').append(
    el('span', '', `Snapshot ${day(R.as_of)}`),
    el('span', '', `Floor ${usd(R.floor_usd)}`),
    el('span', '', `Model ${R.model_version}`),
  );

  const c = R.counts;
  const short = { intercept: '1', size: 'z(log10 TVL)', growth: 'g(7d)', age: 'log1p(age)' };
  const formulaText = () =>
    'multiple = exp( ' +
    R.model.terms.map((t, i) => `${i === 0 ? '' : '+ '}${num(t.coefficient, 4)}${t.key === 'intercept' ? '' : `·${short[t.key]}`}`).join(' ') +
    ' )';

  $('cover-claim').textContent =
    `${c.protocols} protocols in the snapshot, ${c.watchlist} on make.fun's watchlist, ${c.live} with a token that trades. ` +
    `Each of the ${c.pre_token} left is scored with one fitted multiple of its TVL; the ${c.live} live ones stay in their own view, so the board never mixes a guess with a price.`;

  const stats = [
    ['Scored', String(c.pre_token)],
    ['Fitted on', `${R.model.fitted_on} multiples`],
    ['5-fold CV MAE', num(R.model.cv_mae)],
    ['Held out twice', R.model.holdout.map((h) => num(h.mae)).join(' / ')],
  ];
  for (const [label, value] of stats) {
    const s = el('div', 'stat');
    s.append(el('span', '', label), el('b', '', value));
    $('cover-stats').append(s);
  }

  $('cover-formula').textContent = formulaText();

  for (const t of R.model.terms) {
    const li = el('li');
    li.append(el('span', '', t.key === 'intercept' ? 'intercept' : short[t.key]), el('b', '', `${num(t.coefficient, 4)} ± ${num(t.std_error, 4)}`));
    $('cover-coefs').append(li);
  }

  const evidence = [
    ['Median live multiple', mult(R.model.observed_median_multiple)],
    ['Live p10 / p90', `${mult(R.model.observed_p10_multiple)} / ${mult(R.model.observed_p90_multiple)}`],
    ['Multiple at $10M TVL', mult(R.model.multiple_at_10m)],
    ['Calibration bins', String(R.model.calibration.length)],
  ];
  for (const [label, value] of evidence) {
    const li = el('li');
    li.append(el('span', '', label), el('b', '', value));
    $('cover-evidence').append(li);
  }

  // The cover's farm plan: the top row's own plan, the fork and every step, no click needed.
  const top = R.rows[0];
  if (top) {
    const pick = $('cover-pick');
    const head = el('div', 'pick-head');
    head.append(el('span', 'pick-rank', `#${top.rank}`), el('h3', '', top.name), el('span', `ghost ${top.ghost}`, top.ghost === 'active' ? 'ghost: active' : `ghost: ${top.ghost}`));
    const line = el('p', 'pick-line');
    line.append(
      document.createTextNode('TVL '),
      el('b', '', usd(top.tvl_usd)),
      document.createTextNode(' → implied '),
      el('b', '', usd(top.implied_value_usd)),
      document.createTextNode(` (${usd(top.implied_low_usd)} – ${usd(top.implied_high_usd)} at the live p10–p90 multiple)`),
    );
    const fork = el('div', 'pick-fork');
    for (const [k, v] of [['steady fork', top.farm_fork.steady], ['fast fork', top.farm_fork.fast]]) {
      const d = el('div');
      d.append(el('b', '', k), document.createTextNode(v));
      fork.append(d);
    }
    const steps = el('ol', 'pick-steps');
    for (const s of top.farm_steps) steps.append(el('li', '', s));
    pick.append(head, line, fork, steps);
  }

  // ---------------------------------------------------------------- the model panel

  for (const t of R.model.terms) {
    const tr = el('tr');
    tr.append(el('td', '', t.label), el('td', 'num', num(t.coefficient, 4)), el('td', 'num', `± ${num(t.std_error, 4)}`));
    $('coef-body').append(tr);
  }
  $('coef-note').textContent = `λ = ${R.model.lambda}; TVL is standardised (mean ${num(R.model.mean_log10_tvl)} log10, sd ${num(R.model.sd_log10_tvl)}), growth is clamped, age is capped.`;

  for (const h of R.model.holdout) {
    const tr = el('tr');
    tr.append(el('td', '', h.split), el('td', 'num', `${h.n_train} / ${h.n_test}`), el('td', 'num', num(h.mae)), el('td', 'num', num(h.median_ape)));
    $('holdout-body').append(tr);
  }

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
        `   ·   held out twice: ${R.model.holdout.map((h) => num(h.mae)).join(' / ')}   ·   multiple at $10M TVL ${mult(R.model.multiple_at_10m)}   ·   at median TVL ${mult(R.model.multiple_median)}   ·   observed p10 ${mult(R.model.observed_p10_multiple)} p90 ${mult(R.model.observed_p90_multiple)}`,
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
      if (!live && r.ghost !== 'active') b.append(el('span', `ghost ${r.ghost}`, r.ghost));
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
        implied = el('td', 'implied-td');
        implied.append(box, el('span', 'band', `${usd(r.implied_low_usd)} – ${usd(r.implied_high_usd)}`));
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
      facts.push(['Implied value', usd(r.implied_value_usd)], ['Range (p10–p90)', `${usd(r.implied_low_usd)} – ${usd(r.implied_high_usd)}`], ['Multiple', mult(r.multiple)], ['Age', age(r.age_days)], ['Board rank', `#${r.rank}`], ['Ghost check', r.ghost], ['Watchlist', r.watchlist ? 'yes' : 'no']);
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
      plan.append(el('h3', '', 'Farm fork'));
      const forks = el('div', 'fork');
      for (const [k, v] of [['steady', r.farm_fork.steady], ['fast', r.farm_fork.fast]]) {
        const d = el('div');
        d.append(el('b', '', k), document.createTextNode(v));
        forks.append(d);
      }
      plan.append(forks, el('h3', 'fork-title', 'Farm plan'));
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
