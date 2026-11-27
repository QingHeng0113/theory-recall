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

  /* ---------------- 初始化 ---------------- */
  tabs.forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('清空所有做题记录？')) return;
    state = { cloze: {}, short: {}, wrong: {} };
    save(); ci = 0; si = 0; setView('cloze');
  });
  setView('cloze');
})();
