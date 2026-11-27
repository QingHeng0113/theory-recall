/* 发展对象考试 · 填空 / 简答 */
(function () {
  'use strict';
  const DATA = window.EXAM_DATA;
  const KEY = 'exam_v1_state';
  const $ = (s, r) => (r || document).querySelector(s);

  let state = { cloze: {}, short: {}, wrong: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) {}
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  };

  const FK = 'exam_fsrs_v1';
  let fsrsState = { cards: {}, days: {}, settings: { scope: '全部', size: 20, preferWeak: true } };
  try {
    const raw = localStorage.getItem(FK);
    if (raw) fsrsState = Object.assign(fsrsState, JSON.parse(raw));
  } catch (e) {}
  fsrsState.settings = Object.assign({ scope: '全部', size: 20, preferWeak: true }, fsrsState.settings || {});
  fsrsState.supSelected = Array.isArray(fsrsState.supSelected) ? fsrsState.supSelected : [];
  const saveFsrs = () => {
    try { localStorage.setItem(FK, JSON.stringify(fsrsState)); } catch (e) {}
  };
  const engine = window.FSRS ? window.FSRS.fsrs({
    enable_short_term: false, enable_fuzz: true, maximum_interval: 3650, request_retention: 0.9
  }) : null;
  let randomState = null;

  let view = 'cloze';
  let filter = '全部';
  let ci = 0;
  let si = 0;
  let answered = false;
  let values = [];
  let shortRevealed = false;

  const viewEl = $('#examView');
  const tabs = document.querySelectorAll('.exam-tab');

  const cats = ['全部'].concat(Array.from(new Set(DATA.cloze.map(x => x.cat))));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function filtered() {
    return filter === '全部' ? DATA.cloze : DATA.cloze.filter(x => x.cat === filter);
  }
  function doneCloze() { return Object.keys(state.cloze).filter(k => state.cloze[k] && state.cloze[k].ok).length; }
  function doneShort() { return Object.keys(state.short).filter(k => state.short[k] && state.short[k].ok).length; }
  function wrongIds() { return Object.keys(state.wrong).filter(k => state.wrong[k]); }

  function updateCounts() {
    $('#clozeCount').textContent = doneCloze() + '/' + DATA.cloze.length;
    $('#shortCount').textContent = doneShort() + '/' + DATA.short.length;
    const w = wrongIds().length;
    $('#wrongCount').textContent = w ? String(w) : '';
    const rc = $('#randomCount');
    if (rc) {
      const t = todayStats();
      rc.textContent = t.total ? String(t.total) : '';
    }
    const sc = $('#supCount');
    if (sc) sc.textContent = String(supItems().length);
  }

  function setView(v) {
    view = v;
    answered = false;
    shortRevealed = false;
    tabs.forEach(t => t.classList.toggle('active', t.dataset.view === v));
    render();
  }

  function render() {
    updateCounts();
    if (view === 'cloze') renderCloze();
    else if (view === 'short') renderShort();
    else if (view === 'random') renderRandom();
    else if (view === 'sup') renderSup();
    else renderWrong();
  }

  /* ---------------- 填空 ---------------- */
  function renderCloze() {
    const list = filtered();
    if (!list.length) { viewEl.innerHTML = '<div class="wrong-empty">这个分类还没有题目。</div>'; return; }
    if (ci >= list.length) ci = 0;
    const item = list[ci];
    const st = state.cloze[item.id];
    const need = item.blanks.length;
    values = st && st.last ? st.last.slice() : new Array(need).fill('');

    let html = `<div class="filter-row">${cats.map(c =>
      `<button type="button" class="filter-chip ${c === filter ? 'active' : ''}" data-filter="${esc(c)}">${esc(c)}</button>`
    ).join('')}</div>`;

    html += `<div class="progress-wrap"><div class="progress-bar"><i style="width:${Math.round(doneCloze() / DATA.cloze.length * 100)}%"></i></div>
      <div class="progress-text"><span>已掌握 ${doneCloze()} / ${DATA.cloze.length}</span><span>第 ${ci + 1} / ${list.length} 题</span></div></div>`;

    html += `<section class="qcard">
      <div class="qmeta"><span class="qcat">${esc(item.cat)}</span><span class="qnum">${item.id.toUpperCase()} · ${need} 个空</span></div>
      ${item.prefix ? `<div class="qprefix">${esc(item.prefix)}</div>` : ''}
      <div class="qtext" id="qtext"></div>
      ${item.hint ? `<div class="qhint">提示：${esc(item.hint)}</div>` : ''}
      <div class="qactions">
        <button type="button" class="btn-main" id="submitBtn">提交判分</button>
        <button type="button" class="btn-line" id="revealBtn">看答案</button>
        <button type="button" class="btn-line" id="nextBtn">下一题</button>
      </div>
      <div id="resultBox"></div>
    </section>`;

    if (st && st.ok) {
      html += `<div class="result ok"><div class="result-title">✓ 已掌握</div><div class="result-line muted">上次已全部填对，可再默写一遍巩固。</div></div>`;
    }
    viewEl.innerHTML = html;

    // 渲染题干与输入框
    const qtext = $('#qtext');
    const parts = item.q.split('{{}}');
    let idx = 0;
    parts.forEach((p, i) => {
      qtext.appendChild(document.createTextNode(p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')));
      if (i < parts.length - 1) {
        const ans = item.blanks[idx];
        const j = idx;
        const inp = document.createElement('input');
        inp.className = 'blank';
        inp.type = 'text';
        inp.autocomplete = 'off';
        inp.spellcheck = false;
        inp.dataset.i = String(j);
        inp.style.width = Math.min(24, Math.max(5, ans.length + 3)) + 'em';
        inp.value = values[j] || '';
        inp.addEventListener('input', () => { values[j] = inp.value; });
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitCloze(item); });
        qtext.appendChild(inp);
        idx++;
      }
    });

    $('#submitBtn').addEventListener('click', () => submitCloze(item));
    $('#revealBtn').addEventListener('click', () => showAnswer(item, false));
    $('#nextBtn').addEventListener('click', () => { ci = (ci + 1) % list.length; answered = false; render(); });
    viewEl.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
      filter = b.dataset.filter; ci = 0; answered = false; render();
    }));
  }

  function submitCloze(item) {
    const inputs = viewEl.querySelectorAll('.blank');
    const vals = Array.from(inputs).map(i => i.value.trim());
    let ok = 0;
    inputs.forEach((inp, i) => {
      const good = vals[i] === item.blanks[i];
      inp.classList.toggle('ok', good);
      inp.classList.toggle('bad', !good);
      if (good) ok++;
    });
    const allOk = ok === item.blanks.length;
    state.cloze[item.id] = { ok: allOk, last: vals, ts: Date.now() };
    if (allOk) delete state.wrong[item.id];
    else state.wrong[item.id] = true;
    save();
    answered = true;
    showResult(item, vals, ok);
    updateCounts();
    const pt = viewEl.querySelector('.progress-text span');
    if (pt) pt.textContent = '已掌握 ' + doneCloze() + ' / ' + DATA.cloze.length;
    const bar = viewEl.querySelector('.progress-bar i');
    if (bar) bar.style.width = Math.round(doneCloze() / DATA.cloze.length * 100) + '%';
  }

  function showResult(item, vals, ok) {
    const box = $('#resultBox');
    const allOk = ok === item.blanks.length;
    let rows = '';
    item.blanks.forEach((ans, i) => {
      if (vals[i] === ans) return;
      const d = firstDiff(vals[i] || '', ans);
      const yours = esc(vals[i] || '（空）').slice(0, 0) + esc((vals[i] || '（空）').slice(0, d)) +
        '<span class="diff-bad">' + esc((vals[i] || '').slice(d) || ' ') + '</span>';
      const right = esc(ans.slice(0, d)) + '<span class="diff-good">' + esc(ans.slice(d)) + '</span>';
      rows += `<div class="result-line">第 ${i + 1} 空：你的 <b>${yours}</b><br>正确：<b>${right}</b></div>`;
    });
    box.innerHTML = `<div class="result ${allOk ? 'ok' : 'bad'}">
      <div class="result-title">${allOk ? '✓ 全部正确' : '✗ ' + ok + ' / ' + item.blanks.length + ' 个空正确'}</div>
      ${allOk ? '<div class="result-line muted">下一题继续。</div>' : rows}
    </div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function showAnswer(item, isReveal) {
    const box = $('#resultBox');
    box.innerHTML = `<div class="result">
      <div class="result-title">参考答案</div>
      <div class="result-line" style="font-family:var(--serif);line-height:2">${esc(item.full)}</div>
      ${item.blanks.map((b, i) => `<div class="result-line muted small">第 ${i + 1} 空：<b style="color:var(--red)">${esc(b)}</b></div>`).join('')}
    </div>`;
  }

  function firstDiff(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i;
  }

  /* ---------------- 简答 ---------------- */
  function renderShort() {
    const item = DATA.short[si];
    const st = state.short[item.id];
    let html = `<div class="progress-wrap"><div class="progress-bar"><i style="width:${Math.round(doneShort() / DATA.short.length * 100)}%"></i></div>
      <div class="progress-text"><span>已掌握 ${doneShort()} / ${DATA.short.length}</span><span>第 ${si + 1} / ${DATA.short.length} 题</span></div></div>
      <section class="qcard">
        <div class="qmeta"><span class="qcat">${esc(item.cat)}</span><span class="qnum">${item.id.toUpperCase()}</span></div>
        <div class="short-q">${esc(item.q)}</div>
        <textarea class="short-input" id="shortInput" placeholder="先自己写要点，再对照参考答案。">${st && st.draft ? esc(st.draft) : ''}</textarea>
        <div class="qactions">
          <button type="button" class="btn-main" id="checkBtn">对照参考答案</button>
          <button type="button" class="btn-line" id="shortNext">下一题</button>
        </div>
        <div id="shortAnswer"></div>
      </section>`;
    viewEl.innerHTML = html;

    const input = $('#shortInput');
    input.addEventListener('input', () => {
      state.short[item.id] = Object.assign({}, state.short[item.id], { draft: input.value });
      save();
    });
    $('#checkBtn').addEventListener('click', () => revealShort(item, input.value));
    $('#shortNext').addEventListener('click', () => { si = (si + 1) % DATA.short.length; shortRevealed = false; render(); });

    if (shortRevealed) revealShort(item, input.value);
  }

  function revealShort(item, draft) {
    shortRevealed = true;
    const box = $('#shortAnswer');
    const text = (draft || '').replace(/\s+/g, '');
    const hits = item.points.map(p => text.includes(p.replace(/\s+/g, '').replace(/[“”"']/g, '')));
    box.innerHTML = `<div class="answer-box">
      <h4>参考答案</h4>
      <div class="answer-text">${esc(item.answer)}</div>
      <h4 style="margin-top:12px">得分点自查（勾选你写到的）</h4>
      <div class="points" id="pointList">${item.points.map((p, i) =>
        `<label class="point ${hits[i] ? 'hit' : 'miss'}"><input type="checkbox" data-i="${i}" ${hits[i] ? 'checked' : ''}><span>${esc(p)}</span></label>`
      ).join('')}</div>
      <div class="qactions">
        <button type="button" class="btn-main" id="markOk">标记掌握</button>
        <button type="button" class="btn-line" id="markNo">仍需复习</button>
      </div>
      <div class="muted small" style="margin-top:6px">来源：${esc(item.source)}</div>
    </div>`;
    box.querySelectorAll('.point input').forEach(cb => cb.addEventListener('change', () => {
      cb.closest('.point').classList.toggle('hit', cb.checked);
      cb.closest('.point').classList.toggle('miss', !cb.checked);
    }));
    $('#markOk').addEventListener('click', () => {
      const checked = Array.from(box.querySelectorAll('.point input')).filter(c => c.checked).length;
      state.short[item.id] = Object.assign({}, state.short[item.id], { ok: true, hits: checked, total: item.points.length, ts: Date.now() });
      delete state.wrong[item.id];
      save(); updateCounts(); render();
    });
    $('#markNo').addEventListener('click', () => {
      const checked = Array.from(box.querySelectorAll('.point input')).filter(c => c.checked).length;
      state.short[item.id] = Object.assign({}, state.short[item.id], { ok: false, hits: checked, total: item.points.length, ts: Date.now() });
      state.wrong[item.id] = true;
      save(); updateCounts(); render();
    });
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------------- 错题本 ---------------- */
  function renderWrong() {
    const ids = wrongIds();
    if (!ids.length) {
      viewEl.innerHTML = `<div class="wrong-empty">错题本是空的。<br>填空做错或简答标记“仍需复习”后会出现在这里。</div>`;
      return;
    }
    const rows = ids.map(id => {
      const c = DATA.cloze.find(x => x.id === id);
      if (c) return `<div class="wrong-item"><b>填空</b><span>${esc(c.full.slice(0, 60))}…</span><button data-retry="${id}" data-kind="cloze">重做</button></div>`;
      const s = DATA.short.find(x => x.id === id);
      if (s) return `<div class="wrong-item"><b>简答</b><span>${esc(s.q)}</span><button data-retry="${id}" data-kind="short">重做</button></div>`;
      return '';
    }).join('');
    viewEl.innerHTML = `<section class="qcard"><div class="qmeta"><span class="qcat">错题本</span><span class="qnum">${ids.length} 项</span></div>${rows}</section>
      <button type="button" class="btn-line" id="clearWrong" style="align-self:flex-start">清空错题记录</button>`;
    viewEl.querySelectorAll('[data-retry]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.kind === 'cloze') {
        filter = '全部';
        const idx = DATA.cloze.findIndex(x => x.id === b.dataset.retry);
        ci = idx >= 0 ? idx : 0;
        setView('cloze');
      } else {
        const idx = DATA.short.findIndex(x => x.id === b.dataset.retry);
        si = idx >= 0 ? idx : 0;
        setView('short');
      }
    }));
    $('#clearWrong').addEventListener('click', () => {
      state.wrong = {};
      save(); updateCounts(); renderWrong();
    });
  }

  /* ---------------- 乱序刷题（FSRS） ---------------- */
  const RATE = { 1: '忘记', 2: '模糊', 3: '记得', 4: '太简单' };

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayStats() {
    const k = todayKey();
    if (!fsrsState.days[k]) fsrsState.days[k] = { total: 0, again: 0, ok: 0, ms: 0 };
    return fsrsState.days[k];
  }
  function allItems() {
    return DATA.cloze.map(x => ({ type: 'cloze', id: x.id, item: x }))
      .concat(DATA.short.map(x => ({ type: 'short', id: x.id, item: x })));
  }
  function cardOf(id) { return fsrsState.cards[id] || null; }
  function cardObj(id) {
    const c = cardOf(id);
    if (!c) return null;
    return {
      due: new Date(c.due), stability: c.stability, difficulty: c.difficulty,
      elapsed_days: c.elapsed_days, scheduled_days: c.scheduled_days,
      reps: c.reps, lapses: c.lapses, state: c.state,
      last_review: c.last_review ? new Date(c.last_review) : undefined
    };
  }
  function serializeCard(c) {
    return {
      due: c.due instanceof Date ? c.due.toISOString() : c.due,
      stability: c.stability, difficulty: c.difficulty,
      elapsed_days: c.elapsed_days, scheduled_days: c.scheduled_days,
      reps: c.reps, lapses: c.lapses, state: c.state,
      last_review: c.last_review instanceof Date ? c.last_review.toISOString() : (c.last_review || undefined)
    };
  }
  function isNewCard(id) { const c = cardOf(id); return !c || c.state === 0; }
  function isDueCard(id) {
    const c = cardOf(id);
    return !!c && c.state !== 0 && new Date(c.due).getTime() <= Date.now();
  }
  function weakScore(id) {
    let s = 0;
    const c = cardOf(id);
    if (c) { s += (c.lapses || 0) * 2; if (c.state === 3) s += 2; }
    if (state.wrong[id]) s += 3;
    return s;
  }
  function dueCount() { return allItems().filter(x => isDueCard(x.id)).length; }
  function unmasteredCount() {
    return allItems().filter(x => isNewCard(x.id) || weakScore(x.id) > 0).length;
  }
  function shuffle(a) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }
  function weightedShuffle(arr, weightFn) {
    return arr.map(x => ({ x, k: Math.pow(Math.random(), 1 / Math.max(0.01, weightFn(x))) }))
      .sort((a, b) => b.k - a.k).map(o => o.x);
  }
  function scopePool(scope) {
    const all = allItems();
    if (scope === '只填空') return all.filter(x => x.type === 'cloze');
    if (scope === '只简答') return all.filter(x => x.type === 'short');
    if (scope === '错题') return all.filter(x => state.wrong[x.id]);
    if (scope === '未掌握') return all.filter(x => isNewCard(x.id) || weakScore(x.id) > 0);
    if (scope === '补充') return all.filter(x => x.item.sup);
    return all;
  }
  function buildQueue() {
    const s = fsrsState.settings;
    const pool = scopePool(s.scope);
    const prefer = s.preferWeak !== false;
    const weight = x => {
      if (!prefer) return 1;
      let w = 1;
      if (isDueCard(x.id)) w += 5;
      const ws = weakScore(x.id);
      if (ws > 0) w += Math.min(4, ws * 0.5);
      if (isNewCard(x.id)) w += 1;
      return w;
    };
    let q = weightedShuffle(pool, weight);
    if (s.size !== '全部' && q.length > Number(s.size)) q = q.slice(0, Number(s.size));
    return q;
  }

  function renderRandom() {
    if (randomState && randomState.active) renderRandomSession();
    else renderRandomSetup();
  }

  function renderRandomSetup() {
    const s = fsrsState.settings;
    const t = todayStats();
    const total = allItems().length;
    viewEl.innerHTML = `
      <div class="rm-head"><h1>乱序刷题</h1><p>填空和简答混合出题，按 FSRS 安排下次复习；忘记的题本轮稍后再出现。</p></div>
      <div class="rm-stats">
        <div><b>${t.total}</b><span>今日已刷</span></div>
        <div><b>${dueCount()}</b><span>到期复习</span></div>
        <div><b>${unmasteredCount()}</b><span>未掌握</span></div>
      </div>
      <div class="rm-group"><h4>范围</h4><div class="filter-row">
        ${['全部', '只填空', '只简答', '错题', '未掌握', '补充'].map(x => `<button type="button" class="filter-chip ${s.scope === x ? 'active' : ''}" data-rm-scope="${x}">${x}</button>`).join('')}
      </div></div>
      <div class="rm-group"><h4>本轮题量</h4><div class="filter-row">
        ${[20, 40, '全部'].map(x => `<button type="button" class="filter-chip ${String(s.size) === String(x) ? 'active' : ''}" data-rm-size="${x}">${x === '全部' ? `全部 ${total} 题` : x + ' 题'}</button>`).join('')}
      </div></div>
      <label class="rm-toggle"><input type="checkbox" id="rmPrefer" ${s.preferWeak !== false ? 'checked' : ''}> 优先到期和薄弱题（关掉则完全随机）</label>
      <button type="button" class="btn-main" id="rmStart">开始乱序刷题</button>
      <div class="rm-foot">题库 ${total} 题：填空 ${DATA.cloze.length} · 简答 ${DATA.short.length}。评级会更新下次复习时间，记录只存本机。</div>`;
    viewEl.querySelectorAll('[data-rm-scope]').forEach(b => b.addEventListener('click', () => {
      fsrsState.settings.scope = b.dataset.rmScope; saveFsrs(); renderRandomSetup();
    }));
    viewEl.querySelectorAll('[data-rm-size]').forEach(b => b.addEventListener('click', () => {
      fsrsState.settings.size = b.dataset.rmSize === '全部' ? '全部' : Number(b.dataset.rmSize);
      saveFsrs(); renderRandomSetup();
    }));
    $('#rmPrefer').addEventListener('change', e => {
      fsrsState.settings.preferWeak = e.target.checked; saveFsrs();
    });
    $('#rmStart').addEventListener('click', () => startRandom());
  }

  function startRandom(items) {
    const q = items ? shuffle(items) : buildQueue();
    if (!q.length) { alert('这个范围暂时没有题目。'); return; }
    randomState = {
      active: true, queue: q, idx: 0, rated: 0, correct: 0, again: 0,
      forgot: new Set(), reinsert: {}, values: [], draft: '',
      phase: 'answer', start: Date.now(), itemStart: Date.now()
    };
    renderRandomSession();
  }

  function renderRandomSession() {
    const R = randomState;
    if (!R || !R.active) { renderRandomSetup(); return; }
    if (R.idx >= R.queue.length) { renderRandomSummary(); return; }
    const cur = R.queue[R.idx];
    const item = cur.item;
    const total = R.queue.length;
    const pct = total ? Math.round(R.idx / total * 100) : 0;
    let html = `<div class="rm-session-bar"><span class="rm-session-label">乱序刷题 · ${cur.type === 'cloze' ? '填空' : '简答'}</span><button type="button" class="rm-exit" id="rmExit">结束本轮</button></div>
      <div class="progress-wrap"><div class="progress-bar"><i style="width:${pct}%"></i></div>
      <div class="progress-text"><span>第 ${R.idx + 1} / ${total} 题 · 记得 ${R.correct}</span><span>${cur.type === 'cloze' ? '填空' : '简答'}</span></div></div>`;
    if (cur.type === 'cloze') {
      html += `<section class="qcard">
        <div class="qmeta"><span class="qcat">${esc(item.cat)}</span><span class="qnum">${item.id.toUpperCase()} · ${item.blanks.length} 个空</span></div>
        ${item.prefix ? `<div class="qprefix">${esc(item.prefix)}</div>` : ''}
        <div class="qtext" id="rqtext"></div>
        ${item.hint ? `<div class="qhint">提示：${esc(item.hint)}</div>` : ''}
        <div class="qactions"><button type="button" class="btn-main" id="rSubmit">提交判分</button><button type="button" class="btn-line" id="rReveal">看答案</button></div>
        <div id="rResult"></div>
      </section>`;
    } else {
      html += `<section class="qcard">
        <div class="qmeta"><span class="qcat">${esc(item.cat)}</span><span class="qnum">${item.id.toUpperCase()}</span></div>
        <div class="short-q">${esc(item.q)}</div>
        <textarea class="short-input" id="rShortInput" placeholder="先自己写要点，再对照参考答案。">${R.draft ? esc(R.draft) : ''}</textarea>
        <div class="qactions"><button type="button" class="btn-main" id="rCheck">对照参考答案</button></div>
        <div id="rShortAnswer"></div>
      </section>`;
    }
    viewEl.innerHTML = html;
    $('#rmExit').addEventListener('click', () => {
      if (!confirm('结束本轮？已评级的记录会保留。')) return;
      randomState = null;
      renderRandomSetup();
    });
    if (cur.type === 'cloze') {
      paintRandomBlanks(item);
      $('#rSubmit').addEventListener('click', submitRandomCloze);
      $('#rReveal').addEventListener('click', () => {
        if (R.phase === 'rate') return;
        R.phase = 'rate';
        $('#rResult').innerHTML = `<div class="result"><div class="result-title">参考答案</div><div class="result-line" style="font-family:var(--serif);line-height:2">${esc(item.full)}</div></div>`;
        showRatingPanel(0);
      });
    } else {
      const ta = $('#rShortInput');
      ta.addEventListener('input', () => { R.draft = ta.value; });
      $('#rCheck').addEventListener('click', revealRandomShort);
    }
  }

  function paintRandomBlanks(item) {
    const R = randomState;
    const qtext = $('#rqtext');
    if (!qtext) return;
    if (!R.values || R.values.length !== item.blanks.length) R.values = new Array(item.blanks.length).fill('');
    const parts = item.q.split('{{}}');
    let idx = 0;
    parts.forEach((p, i) => {
      qtext.appendChild(document.createTextNode(p));
      if (i < parts.length - 1) {
        const ans = item.blanks[idx];
        const j = idx;
        const inp = document.createElement('input');
        inp.className = 'blank';
        inp.type = 'text';
        inp.autocomplete = 'off';
        inp.spellcheck = false;
        inp.style.width = Math.min(24, Math.max(5, ans.length + 3)) + 'em';
        inp.value = R.values[j] || '';
        inp.addEventListener('input', () => { R.values[j] = inp.value; });
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitRandomCloze(); } });
        qtext.appendChild(inp);
        idx++;
      }
    });
  }

  function submitRandomCloze() {
    const R = randomState;
    if (!R || R.phase === 'rate') return;
    const cur = R.queue[R.idx];
    const item = cur.item;
    const inputs = viewEl.querySelectorAll('.blank');
    const vals = Array.from(inputs).map(i => i.value.trim());
    let ok = 0;
    inputs.forEach((inp, i) => {
      const good = vals[i] === item.blanks[i];
      inp.classList.toggle('ok', good);
      inp.classList.toggle('bad', !good);
      if (good) ok++;
    });
    const allOk = ok === item.blanks.length;
    R.values = vals;
    R.phase = 'rate';
    let rows = '';
    item.blanks.forEach((ans, i) => {
      if (vals[i] !== ans) rows += `<div class="result-line">第 ${i + 1} 空：你的 <b>${esc(vals[i] || '（空）')}</b><br>正确：<b>${esc(ans)}</b></div>`;
    });
    $('#rResult').innerHTML = `<div class="result ${allOk ? 'ok' : 'bad'}"><div class="result-title">${allOk ? '✓ 全部正确' : '✗ ' + ok + ' / ' + item.blanks.length + ' 个空正确'}</div>${allOk ? '<div class="result-line muted">按“记得”继续，或按实际感觉评级。</div>' : rows}</div>`;
    showRatingPanel(allOk ? 3 : 1);
  }

  function revealRandomShort() {
    const R = randomState;
    if (!R || R.phase === 'rate') return;
    const cur = R.queue[R.idx];
    const item = cur.item;
    const draft = $('#rShortInput').value;
    R.draft = draft;
    const text = (draft || '').replace(/\s+/g, '');
    const hits = item.points.map(p => text.includes(p.replace(/\s+/g, '').replace(/[“”"']/g, '')));
    const allHit = hits.every(Boolean);
    R.phase = 'rate';
    $('#rShortAnswer').innerHTML = `<div class="answer-box">
      <h4>参考答案</h4><div class="answer-text">${esc(item.answer)}</div>
      <h4 style="margin-top:12px">得分点自查</h4>
      <div class="points">${item.points.map((p, i) => `<label class="point ${hits[i] ? 'hit' : 'miss'}"><input type="checkbox" ${hits[i] ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div>
      <div class="muted small" style="margin-top:6px">来源：${esc(item.source)}</div>
    </div>`;
    showRatingPanel(allHit ? 3 : 1);
  }

  function intervalText(opt) {
    if (!opt || !opt.card) return '';
    const d = opt.card.scheduled_days || 0;
    if (d <= 0) return '今天';
    if (d === 1) return '1天';
    if (d < 30) return d + '天';
    if (d < 365) return (d / 30).toFixed(1) + '月';
    return (d / 365).toFixed(1) + '年';
  }

  function showRatingPanel(suggest) {
    const R = randomState;
    const cur = R.queue[R.idx];
    const base = cardObj(cur.id) || window.FSRS.createEmptyCard(new Date());
    let rep = {};
    try { rep = engine.repeat(base, new Date()); } catch (e) {}
    const box = $('#rResult') || $('#rShortAnswer');
    const panel = document.createElement('div');
    panel.className = 'rate-panel';
    panel.innerHTML = `<div class="rate-title">这道题感觉如何？</div><div class="rate-grid">
      ${[1, 2, 3, 4].map(r => `<button type="button" class="rate-btn r${r} ${suggest === r ? 'suggest' : ''}" data-rate="${r}"><b>${RATE[r]}</b><span>${intervalText(rep[r])}</span></button>`).join('')}
    </div><div class="rate-hint">可按 1—4 快捷键 · 评级会决定下次复习时间</div>`;
    box.appendChild(panel);
    panel.querySelectorAll('[data-rate]').forEach(b => b.addEventListener('click', () => rateRandom(Number(b.dataset.rate))));
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function rateRandom(rating) {
    const R = randomState;
    if (!R || R.phase !== 'rate') return;
    const cur = R.queue[R.idx];
    const base = cardObj(cur.id) || window.FSRS.createEmptyCard(new Date());
    let next = base;
    try { next = engine.next(base, new Date(), rating).card; } catch (e) {}
    const old = cardOf(cur.id);
    fsrsState.cards[cur.id] = Object.assign(serializeCard(next), {
      lastRating: rating, seen: (old && old.seen || 0) + 1
    });
    const t = todayStats();
    t.total++;
    t.ms += Date.now() - R.itemStart;
    if (rating === 1) t.again++;
    if (rating >= 3) t.ok++;
    saveFsrs();
    R.rated++;
    if (rating === 1) {
      state.wrong[cur.id] = true;
      R.again++;
      R.forgot.add(cur.id);
      R.reinsert[cur.id] = (R.reinsert[cur.id] || 0) + 1;
      if (R.reinsert[cur.id] <= 2) {
        const pos = Math.min(R.queue.length, R.idx + 4);
        R.queue.splice(pos, 0, cur);
      }
    } else if (rating >= 3) {
      delete state.wrong[cur.id];
      R.correct++;
    }
    save();
    R.idx++;
    R.values = [];
    R.draft = '';
    R.phase = 'answer';
    R.itemStart = Date.now();
    updateCounts();
    if (R.idx >= R.queue.length) renderRandomSummary(); else renderRandomSession();
  }

  function renderRandomSummary() {
    const R = randomState;
    const mins = Math.max(1, Math.round((Date.now() - R.start) / 60000));
    const forgot = [...R.forgot].map(id => allItems().find(x => x.id === id)).filter(Boolean);
    viewEl.innerHTML = `<section class="qcard rm-summary">
      <div class="qmeta"><span class="qcat">本轮完成</span><span class="qnum">${R.rated} 题</span></div>
      <h2>刷完一轮</h2>
      <div class="rm-stats">
        <div><b>${R.correct}</b><span>记得/太简单</span></div>
        <div><b>${R.again}</b><span>忘记</span></div>
        <div><b>${mins}</b><span>用时（分）</span></div>
      </div>
      ${forgot.length ? `<div class="rm-group"><h4>本轮忘记的题</h4><div class="rm-list">${forgot.map(x => `<div class="rm-list-item">${esc(x.type === 'cloze' ? x.item.full.slice(0, 48) + '…' : x.item.q)}</div>`).join('')}</div></div>` : '<div class="result ok"><div class="result-title">✓ 本轮没有忘记的题</div></div>'}
      <div class="qactions">
        <button type="button" class="btn-main" id="rmAgain">再来一轮</button>
        ${forgot.length ? '<button type="button" class="btn-line" id="rmForgot">只刷忘记的</button>' : ''}
        <button type="button" class="btn-line" id="rmBack">返回设置</button>
      </div>
    </section>`;
    $('#rmAgain').addEventListener('click', () => startRandom());
    $('#rmBack').addEventListener('click', () => { randomState = null; renderRandomSetup(); });
    if (forgot.length) $('#rmForgot').addEventListener('click', () => startRandom(forgot));
  }

  document.addEventListener('keydown', e => {
    if (view !== 'random' || !randomState || randomState.phase !== 'rate') return;
    if (['1', '2', '3', '4'].includes(e.key) && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      rateRandom(Number(e.key));
    }
  });

  /* ---------------- 补充考点模块 ---------------- */
  function supItems() {
    return allItems().filter(x => x.item.sup);
  }
  function supGroups() {
    const order = ['党员与纪律', '党的宗旨', '指导思想', '党的纲领', '战略布局', '战略目标', '党的建设', '政治建设', '时政', '入党实务'];
    const map = {};
    supItems().forEach(x => {
      const g = x.item.supGroup || '其他';
      (map[g] = map[g] || []).push(x);
    });
    return order.filter(g => map[g]).map(g => ({ name: g, items: map[g] }));
  }
  function supLabel(x) {
    if (x.type === 'short') return x.item.q;
    return (x.item.prefix || '') + (x.item.hint || x.item.full.slice(0, 36));
  }
  function renderSup() {
    const all = supItems();
    const groups = supGroups();
    const selected = new Set(fsrsState.supSelected || []);
    viewEl.innerHTML = `
      <div class="rm-head"><h1>补充考点</h1><p>上次考试笔记补充的党员权利、指导思想、宗旨、纲领、时政与实务题。勾选后可直接加入乱序。</p></div>
      <div class="sup-bar">
        <span>共 ${all.length} 题 · 已选 <b id="supSelN">${selected.size}</b> 题</span>
        <span><button type="button" id="supAll">全选</button><button type="button" id="supNone">清空</button></span>
      </div>
      ${groups.map(g => `<div class="sup-group"><h4>${esc(g.name)} <em>${g.items.length}</em></h4>
        ${g.items.map(x => `<label class="sup-item"><input type="checkbox" data-sup="${x.id}" ${selected.has(x.id) ? 'checked' : ''}><span class="sup-type ${x.type === 'short' ? 'short' : ''}">${x.type === 'short' ? '简' : '填'}</span><span class="sup-text">${esc(supLabel(x))}</span></label>`).join('')}
      </div>`).join('')}
      <div class="qactions">
        <button type="button" class="btn-main" id="supStart">加入乱序刷题（已选 <span id="supStartN">${selected.size}</span> 题）</button>
        <button type="button" class="btn-line" id="supStartAll">全部补充题乱序</button>
      </div>
      <div class="rm-foot">勾选题目后点“加入乱序刷题”，会按乱序 + FSRS 开始；“全部补充题乱序”直接用本模块全部 ${all.length} 题。</div>`;

    const sync = () => {
      const n = (fsrsState.supSelected || []).length;
      const n1 = $('#supSelN'), n2 = $('#supStartN');
      if (n1) n1.textContent = String(n);
      if (n2) n2.textContent = String(n);
    };
    viewEl.querySelectorAll('[data-sup]').forEach(cb => cb.addEventListener('change', () => {
      const ids = new Set(fsrsState.supSelected || []);
      if (cb.checked) ids.add(cb.dataset.sup); else ids.delete(cb.dataset.sup);
      fsrsState.supSelected = [...ids];
      saveFsrs(); sync();
    }));
    $('#supAll').addEventListener('click', () => {
      fsrsState.supSelected = all.map(x => x.id); saveFsrs(); renderSup();
    });
    $('#supNone').addEventListener('click', () => {
      fsrsState.supSelected = []; saveFsrs(); renderSup();
    });
    $('#supStart').addEventListener('click', () => {
      const ids = new Set(fsrsState.supSelected || []);
      const items = all.filter(x => ids.has(x.id));
      if (!items.length) { alert('先勾选题目，或点“全部补充题乱序”。'); return; }
      startSupRandom(items);
    });
    $('#supStartAll').addEventListener('click', () => startSupRandom(all));
  }
  function startSupRandom(items) {
    view = 'random';
    tabs.forEach(t => t.classList.toggle('active', t.dataset.view === 'random'));
    startRandom(items);
  }

  /* ---------------- 初始化 ---------------- */
  tabs.forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('清空所有做题记录？')) return;
    state = { cloze: {}, short: {}, wrong: {} };
    fsrsState = { cards: {}, days: {}, settings: { scope: '全部', size: 20, preferWeak: true } };
    randomState = null;
    save();
    try { localStorage.removeItem(FK); } catch (e) {}
    ci = 0; si = 0; setView('cloze');
  });
  setView('cloze');
})();
