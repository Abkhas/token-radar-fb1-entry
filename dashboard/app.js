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
  const signed = (v) => (Number.isFinite(v) ? `${v >= 0 ? '+' : '\u2212'}$${Math.abs(v).toFixed(0)}` : 'n/a');
  const rate = (v) =>
    !Number.isFinite(v) ? 'n/a' : Math.abs(v) >= 1 ? `${v >= 0 ? '+' : '\u2212'}$${Math.abs(v).toFixed(2)}/h` : `${v >= 0 ? '+' : '\u2212'}\u00a2${(Math.abs(v) * 100).toFixed(1)}/h`;
  const verdictOf = (e) => e.verdict ?? (e.net_p10_usd > 0 ? 'farm' : e.net_point_usd > 0 ? 'watch' : 'skip');
  const verdictChip = (e) => el('span', `verdict v-${verdictOf(e)}`, verdictOf(e));
  const verdictNote = { farm: 'net positive at the model multiple', watch: 'net positive only at the p90 multiple', skip: 'net negative at the model and at p90' };
  const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  // How far the calibration bins sit from the diagonal: mean |log(observed / predicted)|, n-weighted.
  const calibErr = (() => {
    const bins = R.model.calibration;
    const n = bins.reduce((a, b) => a + b.n, 0);
    return bins.reduce((a, b) => a + b.n * Math.abs(Math.log(b.observed / b.predicted)), 0) / Math.max(1, n);
  })();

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
    `${c.protocols} protocols, ${c.watchlist} on make.fun's watchlist, ${c.live} live: the ${c.pre_token} left are scored with one fitted multiple of their TVL, the live ones stay in their own view.`;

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

  const sizeOnly = R.model.variants.find((v) => v.name === 'size');
  const evidence = [
    ['The ledger', `${c.protocols} protocols \u00b7 ${c.watchlist} watchlist \u00b7 ${c.live} live \u00b7 ${c.pre_token} scored`],
    ['Fitted \u00b7 calibrated', `${R.model.fitted_on} multiples at \u03bb = ${R.model.lambda} \u00b7 ${R.model.calibration.length} bins (error ${num(calibErr)})`],
    ['Held out twice: MAE', R.model.holdout.map((h) => num(h.mae)).join(' / ')],
    ['Held out twice: med APE', R.model.holdout.map((h) => num(h.median_ape)).join(' / ')],
    ['5-fold CV MAE', sizeOnly ? `${num(R.model.cv_mae)} (size only ${num(sizeOnly.cv_mae)})` : num(R.model.cv_mae)],
    ['Calibration error', num(calibErr)],
    ['Median live multiple', mult(R.model.observed_median_multiple)],
    ['Live p10 / p90', `${mult(R.model.observed_p10_multiple)} / ${mult(R.model.observed_p90_multiple)}`],
  ];
  for (const [label, value] of evidence) {
    const li = el('li');
    li.append(el('span', '', label), el('b', '', value));
    $('cover-evidence').append(li);
  }

  // Calibration on the cover: one bin per group, predicted against observed, as bars.
  const bins = R.model.calibration;
  const binMax = Math.max(...bins.flatMap((b) => [b.predicted, b.observed]));
  for (const b of bins) {
    const cell = el('div', 'calib-bin');
    cell.title = `predicted ${mult(b.predicted)}, observed ${mult(b.observed)}, ${b.n} protocols`;
    const bars = el('div', 'calib-bars');
    const p = el('i', 'p');
    p.style.height = `${Math.max(3, (b.predicted / binMax) * 20).toFixed(0)}px`;
    const o = el('i', 'o');
    o.style.height = `${Math.max(3, (b.observed / binMax) * 20).toFixed(0)}px`;
    bars.append(p, o);
    cell.append(bars, el('span', '', `${mult(b.predicted)} \u2192 ${mult(b.observed)}`));
    $('cover-calib').append(cell);
  }

  // The net on each day of a row's hold, at the row's own capital, multiple and gas: the same
  // pro-rata arithmetic as the Farm Desk, drawn small. A day is positive once the reward passes
  // the gas charged by then; the strip is the row's whole hold, day by day, not one point.
  function daySeries(r) {
    const e = r.farm_economics;
    const days = [];
    for (let d = 1; d <= e.hold_days; d++) {
      const reward = e.capital_usd * r.multiple * (d / e.hold_days);
      const gas = e.gas_setup_usd + e.gas_weekly_usd * Math.ceil(d / 7);
      days.push({ day: d, reward, gas, net: reward - gas });
    }
    return days;
  }
  function dayStrip(r) {
    const days = daySeries(r);
    const maxAbs = Math.max(1, ...days.map((d) => Math.abs(d.net)));
    const strip = el('div', 'cover-days');
    for (const d of days) {
      const col = el('div', 'col');
      const up = el('div', 'up');
      const down = el('div', 'down');
      const bar = el('i', d.net < 0 ? 'neg' : 'pos');
      bar.style.height = `${Math.max(1, (Math.abs(d.net) / maxAbs) * 13).toFixed(1)}px`;
      bar.title = `day ${d.day}: net ${signed(d.net)} (reward $${d.reward.toFixed(2)}, gas $${d.gas.toFixed(2)})`;
      if (d.net < 0) down.append(bar);
      else up.append(bar);
      col.append(up, down);
      strip.append(col);
    }
    return strip;
  }

  // Board rows on the cover: the top three, each with its farm economics and its day-by-day net,
  // no click needed.
  $('cover-rows-note').textContent = `Top 3 of ${R.rows.length}, ranked by implied value \u00d7 farm weight. The strip is each row's net on every day of its hold. Click one for its full plan.`;
  for (const r of R.rows.slice(0, 3)) {
    const e = r.farm_economics;
    const row = el('button', 'cover-row');
    row.type = 'button';
    row.addEventListener('click', () => open(r.slug));
    const head = el('div', 'cover-row-head');
    head.append(el('span', 'rank', `#${r.rank}`), el('b', '', r.name), el('span', 'sub', [r.category, ...r.chains.slice(0, 2)].filter(Boolean).join(' \u00b7 ')));
    if (r.ghost !== 'active') head.append(el('span', `ghost ${r.ghost}`, r.ghost));
    head.append(
      el('span', 'cover-row-sub', `TVL ${usd(r.tvl_usd)} \u00d7 ${mult(r.multiple)} \u00b7 farm ${usd(e.capital_usd)} + ${usd(e.gas_total_usd)} gas`),
      verdictChip(e),
      el('span', e.net_point_usd >= 0 ? 'pos' : 'neg', `${signed(e.net_point_usd)} at the model \u00b7 ${rate(e.net_per_hour_usd)}`),
      el('span', 'sub', `p90 ${signed(e.net_p90_usd)}`),
      el('span', 'sub', `break-even ${mult(e.break_even_multiple)}`),
      el('b', 'cover-row-implied', usd(r.implied_value_usd)),
    );
    const days = daySeries(r);
    const firstPositive = days.find((d) => d.net >= 0);
    const daysCap = el('div', 'cover-days-cap');
    daysCap.append(
      el('span', '', `net by day, 1 to ${e.hold_days}`),
      el('span', '', `${signed(Math.min(...days.map((d) => d.net)))} to ${signed(Math.max(...days.map((d) => d.net)))} \u00b7 break-even ${firstPositive ? `day ${firstPositive.day}` : 'past the hold'}`),
    );
    row.append(head, dayStrip(r), daysCap);
    $('cover-rows').append(row);
  }

  // The cover's farm plan: the top row's own plan, the fork and every step, no click needed.
  const top = R.rows[0];
  if (top) {
    const pick = $('cover-pick');
    const head = el('div', 'pick-head');
    const e = top.farm_economics;
    head.append(el('span', 'pick-rank', `#${top.rank}`), el('h3', '', top.name), el('span', `ghost ${verdictOf(e)}`, `${verdictOf(e)} at the model · ${top.farm_note}`));
    const line = el('p', 'pick-line');
    line.append(
      document.createTextNode('TVL '),
      el('b', '', usd(top.tvl_usd)),
      document.createTextNode(' → implied '),
      el('b', '', usd(top.implied_value_usd)),
      document.createTextNode(` (range ${usd(top.implied_low_usd)} – ${usd(top.implied_high_usd)}) · `),
      el('b', '', `farm ${usd(e.capital_usd)} + ${usd(e.gas_total_usd)} gas over ${e.hold_days} days`),
      document.createTextNode(`: net ${signed(e.net_point_usd)} at the model, ${signed(e.net_p10_usd)} at p10, ${signed(e.net_p90_usd)} at p90; break-even ${mult(e.break_even_multiple)}.`),
      document.createTextNode(` Over ${e.hold_days} days that is ${rate(e.net_per_hour_usd)}: verdict ${verdictOf(e)}, ${verdictNote[verdictOf(e)]}.`),
    );
    const steps = el('ol', 'pick-steps');
    for (const s of top.farm_steps) steps.append(el('li', '', s));
    const toDesk = el('button', 'button', `Open #${top.rank} in the Farm Desk`);
    toDesk.type = 'button';
    toDesk.addEventListener('click', () => openDesk(top.slug));
    pick.append(head, line, steps, toDesk);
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

  // The proof line: one sentence saying what was fitted, over which ledger, how it was scored, and
  // how well it calibrates.
  $('proof').append(
    el('b', '', 'The proof: '),
    document.createTextNode(
      `the ledger of ${c.protocols} protocols (${c.watchlist} on the watchlist, ${c.live} live, ${c.pre_token} scored): ${R.model.fitted_on} live-token multiples fitted by ridge at \u03bb = ${R.model.lambda}, calibrated in ${R.model.calibration.length} bins (error ${num(calibErr)}, mean |log observed/predicted|); 5-fold CV MAE ${num(R.model.cv_mae)}; held out twice MAE ${R.model.holdout.map((h) => num(h.mae)).join(' / ')}. The same modelMultiple() prices every row.`,
    ),
  );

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
      case 'farm': return r.farm_economics.net_per_hour_usd;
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
    $('th-farm').hidden = live;
    const list = (live ? visibleLive() : visiblePre()).slice().sort((a, b) => state.dir * (valueOf(a, state.sort) > valueOf(b, state.sort) ? 1 : valueOf(a, state.sort) < valueOf(b, state.sort) ? -1 : 0));
    if (!live) {
      $('board-note').textContent = `${list.length} of ${R.rows.length} pre-token protocols shown, ranked by implied value \u00d7 farm weight. Click a row for its model terms and farm plan.`;
    } else {
      $('board-note').textContent = `${list.length} of ${R.live.length} trading protocols shown, with the market's own multiple (market cap over TVL). These are not on the board.`;
    }
    $('count').textContent = `${list.length} shown`;

    if (list.length === 0) {
      const tr = el('tr');
      const td = el('td');
      td.colSpan = 8;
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
      const econ = r.farm_economics;
      const farm = el('td', 'num farm-cell');
      if (!live) {
        farm.append(
          verdictChip(econ),
          el('span', 'farm-cap', `$${econ.capital_usd} + $${econ.gas_total_usd}`),
          el('span', econ.net_point_usd >= 0 ? 'pos' : 'neg', signed(econ.net_point_usd)),
          el('span', 'band', ` \u00b7 ${rate(econ.net_per_hour_usd)}`),
        );
      }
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

      tr.append(rank, name, tvl, m, implied, farm, ageCell, growth);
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
      facts.push(['Implied value', usd(r.implied_value_usd)], ['Range (p10–p90)', `${usd(r.implied_low_usd)} – ${usd(r.implied_high_usd)}`], ['Multiple', mult(r.multiple)], ['Age', age(r.age_days)], ['Board rank', `#${r.rank}`], ['Farm weight', `${r.farm_weight}× (${r.farm_note})`], ['Watchlist', r.watchlist ? 'yes' : 'no']);
      if (r.ghost !== 'active') facts.push(['Ghost check', r.ghost]);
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

      const econ = r.farm_economics;
      const ec = el('section', 'detail-section');
      ec.append(el('h3', '', 'Farm economics'));
      const eg = el('div', 'equation');
      const econLines = [
        ['capital', usd(econ.capital_usd)],
        ['gas', `$${econ.gas_setup_usd} setup + $${econ.gas_weekly_usd} \u00d7 ${econ.weeks} weeks = $${econ.gas_total_usd}`],
        ['hold', `${econ.hold_days} days`],
        ['net at the model multiple', signed(econ.net_point_usd)],
        ['net at p10 / p90', `${signed(econ.net_p10_usd)} / ${signed(econ.net_p90_usd)}`],
        ['net per hour', `${rate(econ.net_per_hour_usd)} (${signed(econ.net_point_usd)} over ${econ.hold_days} days)`],
        ['verdict', `${verdictOf(econ)}: ${verdictNote[verdictOf(econ)]}`],
        ['break-even multiple', `${mult(econ.break_even_multiple)} (the live median is ${mult(R.model.observed_median_multiple)})`],
        ['implied before the weight', usd(r.implied_raw_usd)],
      ];
      for (const [k, v] of econLines) {
        const d = el('div');
        d.append(el('span', '', k), el('b', '', v));
        eg.append(d);
      }
      const toDesk = el('button', 'button primary', 'Open this row in the Farm Desk');
      toDesk.type = 'button';
      toDesk.addEventListener('click', () => openDesk(r.slug));
      ec.append(eg, el('p', 'note', 'The reward is assumed pro-rata to the position\u2019s share of TVL, so it is capital times the multiple; the capital is returned and only the gas is a cost.'), toDesk);
      body.append(ec);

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

  // ---------------------------------------------------------------- the Farm Desk

  const desk = { slug: R.rows[0]?.slug ?? null, day: 1, multiple: 0.1, capital: 50 };
  const deskRow = () => R.rows.find((r) => r.slug === desk.slug) ?? R.rows[0];
  const setupFor = (capital) => (capital >= 150 ? 8 : 4);
  const signedUsd = (v) => `${v >= 0 ? '+' : '\u2212'}$${Math.abs(v).toFixed(2)}`;

  // The reward is pro-rata to your share of TVL: capital x multiple x day/hold. Gas is a setup fee
  // plus a weekly fee, charged at the start of each week the position is open.
  function deskCurve() {
    const days = deskRow().farm_economics.hold_days;
    const weekly = deskRow().farm_economics.gas_weekly_usd;
    const curve = [];
    for (let d = 1; d <= days; d++) {
      const reward = desk.capital * desk.multiple * (d / days);
      const gas = setupFor(desk.capital) + weekly * Math.ceil(d / 7);
      const net = reward - gas;
      curve.push({ day: d, reward, gas, net, rate: net / (d * 24) });
    }
    return curve;
  }

  function deskPoint() {
    const days = deskRow().farm_economics.hold_days;
    const d = Math.min(desk.day, days);
    const r = deskRow();
    const reward = desk.capital * desk.multiple * (d / days);
    const gas = setupFor(desk.capital) + r.farm_economics.gas_weekly_usd * Math.ceil(d / 7);
    const net = reward - gas;
    const spread = (m) => m / R.model.observed_median_multiple;
    const net10 = desk.capital * r.multiple * spread(R.model.observed_p10_multiple) * (d / days) - gas;
    const net90 = desk.capital * r.multiple * spread(R.model.observed_p90_multiple) * (d / days) - gas;
    return { d, days, reward, gas, net, net10, net90, rate: net / (d * 24), breakEven: (gas * days) / (desk.capital * d) };
  }

  // Keep each slider's range around what matters for this row: the break-even, the row's multiple
  // and the p10-p90 observed band.
  function syncDesk() {
    const r = deskRow();
    const e = r.farm_economics;
    $('desk-day').max = String(e.hold_days);
    $('desk-day').value = String(desk.day);
    // The multiple is heavy-tailed, so the slider is logarithmic: 0-1000 maps to mlo-mhi by exp.
    desk.mlo = Math.max(0.001, +(Math.min(e.break_even_multiple, r.multiple) * 0.4).toFixed(4));
    desk.mhi = +(Math.max(e.break_even_multiple, r.multiple, R.model.observed_median_multiple) * 2.2).toFixed(3);
    const t = (Math.log(desk.multiple) - Math.log(desk.mlo)) / (Math.log(desk.mhi) - Math.log(desk.mlo));
    $('desk-multiple').value = String(Math.round(Math.min(1, Math.max(0, t)) * 1000));
    $('desk-capital').max = String(Math.max(1000, e.capital_usd * 4));
    $('desk-capital').value = String(desk.capital);
  }

  function renderDesk() {
    const r = deskRow();
    if (!r) return;
    const e = r.farm_economics;
    const pts = deskPoint();
    const curve = deskCurve();
    const maxAbs = Math.max(1, ...curve.map((c) => Math.abs(c.net)));
    $('desk-day-v').textContent = `${pts.d} of ${pts.days} days`;
    $('desk-multiple-v').textContent = mult(desk.multiple);
    $('desk-capital-v').textContent = `$${desk.capital}`;
    // The same rule as the row's verdict, applied to this day: farm when the net is positive,
    // watch when it is not but the p90 case is, skip when neither is.
    const chip = pts.net > 0 ? 'farm' : pts.net90 > 0 ? 'watch' : 'skip';
    $('desk-chip').replaceChildren(el('span', `verdict v-${chip}`, chip));
    const stats = $('desk-stats');
    stats.replaceChildren();
    for (const [k, v] of [
      ['net on the day', signedUsd(pts.net)],
      ['per hour', rate(pts.rate)],
      ['break-even multiple', mult(pts.breakEven)],
      ['at p10 / p90', `${signedUsd(pts.net10)} / ${signedUsd(pts.net90)}`],
    ]) {
      const d = el('div');
      d.append(el('span', '', k), el('b', '', v));
      stats.append(d);
    }
    const days = $('desk-days');
    days.replaceChildren();
    for (const c of curve) {
      const col = el('div', c.day === pts.d ? 'col chosen' : 'col');
      const h = `${Math.max(2, (Math.abs(c.net) / maxAbs) * 46).toFixed(1)}px`;
      const up = el('div', 'up');
      const down = el('div', 'down');
      const bar = el('i', c.net < 0 ? 'neg' : 'pos');
      bar.style.height = h;
      bar.title = `day ${c.day}: reward $${c.reward.toFixed(2)}, gas $${c.gas.toFixed(0)}, net ${signedUsd(c.net)}, ${rate(c.rate)}`;
      if (c.net < 0) down.append(bar);
      else up.append(bar);
      col.append(up, down);
      days.append(col);
    }
    $('desk-days-cap').textContent = `day ${pts.d} selected \u00b7 bars are the net on each day, 1 to ${pts.days} \u00b7 net ${signedUsd(Math.min(...curve.map((c) => c.net)))} to ${signedUsd(Math.max(...curve.map((c) => c.net)))}`;
    $('desk-note').textContent = `#${r.rank} ${r.name}: TVL ${usd(r.tvl_usd)} \u2192 implied ${usd(r.implied_value_usd)}; the row's verdict is ${verdictOf(e)} at ${mult(r.multiple)} over ${e.hold_days} days. The reward is pro-rata to your share of TVL, so it is capital \u00d7 multiple \u00d7 day/hold; gas is $${e.gas_setup_usd} setup plus $${e.gas_weekly_usd} a week, and the capital comes back.`;
  }

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = el('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function deskCsv() {
    const r = deskRow();
    const e = r.farm_economics;
    const lines = [
      'token-radar farm desk',
      `slug,${r.slug}`,
      `name,${r.name.replace(/,/g, ' ')}`,
      `rank,${r.rank}`,
      `tvl_usd,${r.tvl_usd}`,
      `implied_value_usd,${r.implied_value_usd}`,
      `row_multiple,${r.multiple}`,
      `row_verdict,${verdictOf(e)}`,
      `hold_days,${e.hold_days}`,
      `capital_usd,${desk.capital}`,
      `multiple,${desk.multiple}`,
      `setup_usd,${setupFor(desk.capital)}`,
      `weekly_usd,${e.gas_weekly_usd}`,
      'day,reward_usd,gas_usd,net_usd,net_per_hour_usd',
    ];
    for (const c of deskCurve()) lines.push([c.day, c.reward.toFixed(2), c.gas.toFixed(2), c.net.toFixed(2), c.rate.toFixed(4)].join(','));
    return `${lines.join('\n')}\n`;
  }

  function deskJson() {
    const r = deskRow();
    const pts = deskPoint();
    return `${JSON.stringify(
      {
        desk: 'token-radar farm desk',
        row: { slug: r.slug, name: r.name, rank: r.rank, hold_days: r.farm_economics.hold_days },
        settings: { capital_usd: desk.capital, multiple: desk.multiple, day: pts.d },
        point: { reward_usd: +pts.reward.toFixed(2), gas_usd: +pts.gas.toFixed(2), net_usd: +pts.net.toFixed(2), net_per_hour_usd: +pts.rate.toFixed(4), break_even_multiple: +pts.breakEven.toFixed(4), net_p90_usd: +pts.net90.toFixed(2) },
        days: deskCurve().map((c) => ({ day: c.day, reward_usd: +c.reward.toFixed(2), gas_usd: +c.gas.toFixed(2), net_usd: +c.net.toFixed(2), net_per_hour_usd: +c.rate.toFixed(4) })),
      },
      null,
      2,
    )}\n`;
  }

  const deskReset = () => {
    const r = deskRow();
    desk.capital = r.farm_economics.capital_usd;
    desk.multiple = r.multiple;
    desk.day = r.farm_economics.hold_days;
  };

  // The detail panel hands the row to the desk, so the desk is the exposed place for the numbers,
  // not a second copy inside the panel.
  function openDesk(slug) {
    desk.slug = slug;
    if ($('desk-row').querySelector(`option[value="${CSS.escape(slug)}"]`)) $('desk-row').value = slug;
    deskReset();
    syncDesk();
    renderDesk();
    close();
    $('desk').scrollIntoView({ block: 'start' });
  }

  function initDesk() {
    if (!R.rows.length) return;
    const pick = $('desk-row');
    for (const r of R.rows) pick.append(new Option(`#${r.rank} ${r.name} \u00b7 ${verdictOf(r.farm_economics)}`, r.slug));
    const reset = deskReset;
    reset();
    pick.value = desk.slug;
    pick.addEventListener('change', (ev) => {
      desk.slug = ev.target.value;
      reset();
      syncDesk();
      renderDesk();
    });
    for (const [id, key] of [['desk-day', 'day'], ['desk-capital', 'capital']]) {
      $(id).addEventListener('input', (ev) => {
        desk[key] = +ev.target.value;
        renderDesk();
      });
    }
    $('desk-multiple').addEventListener('input', (ev) => {
      const t = +ev.target.value / 1000;
      desk.multiple = Math.exp(Math.log(desk.mlo) + t * (Math.log(desk.mhi) - Math.log(desk.mlo)));
      renderDesk();
    });
    $('desk-export-csv').addEventListener('click', () => download(`farm-desk-${desk.slug}.csv`, deskCsv(), 'text/csv'));
    $('desk-export-json').addEventListener('click', () => download(`farm-desk-${desk.slug}.json`, deskJson(), 'application/json'));
    syncDesk();
    renderDesk();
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
  if (view === 'board' || view === 'model' || view === 'desk') document.documentElement.dataset.view = view;
  render();
  initDesk();

  const linked = hash.get('slug');
  if (linked && (R.rows.some((r) => r.slug === linked) || R.live.some((r) => r.slug === linked))) open(linked);
})();
