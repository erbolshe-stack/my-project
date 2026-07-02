/* ============================================================
   Прототип v0 — Бюджет и Закупки
   Статичный клиент, без бэкенда. Состояние хранится в localStorage.
   ============================================================ */

const STORAGE_KEY = 'gv_budget_procurement_prototype_v0';
const MONTH_NAMES = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatTenge(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₸';
}

function formatPct(n) {
  return (Math.round((Number(n) || 0) * 10) / 10).toString().replace('.', ',') + '%';
}

function pctTone(pct) {
  if (pct > 105) return 'red';
  if (pct > 90) return 'amber';
  return 'green';
}

/* ---------------------- default seed data ---------------------- */

function seedState() {
  const catA = uid(), catB = uid(), catC = uid();
  const subjA = uid();
  return {
    budget: {
      inflationRate: 7.5,
      categories: [
        { id: catA, name: 'Аренда офисных помещений', plan_year: 48000000 },
        { id: catB, name: 'IT-лицензии и подписки', plan_year: 32000000 },
        { id: catC, name: 'Командировочные расходы', plan_year: 9000000 },
      ],
      monthlyActuals: [
        { category_id: catA, month: 1, amount: 4000000 },
        { category_id: catA, month: 2, amount: 4000000 },
        { category_id: catA, month: 3, amount: 4200000 },
        { category_id: catB, month: 1, amount: 3100000 },
        { category_id: catB, month: 2, amount: 2900000 },
        { category_id: catB, month: 3, amount: 3500000 },
        { category_id: catC, month: 1, amount: 300000 },
        { category_id: catC, month: 2, amount: 1200000 },
      ],
    },
    procurement: {
      currentSubjectId: subjA,
      thresholds: {
        bench_overprice_pct: 15,
        integrator_margin_pct: 25,
        min_justification_chars: 120,
      },
      subjects: [
        { id: subjA, name: 'Поставка сетевого оборудования Cisco ACI', sop_amount: 185000000 },
      ],
      bomLines: [
        {
          id: uid(), subject_id: subjA, name: 'Коммутатор Cisco N9K-C93180YC-EX', qty: 4,
          unit_price: 9500000, unit_cost: 6200000, market_benchmark: 8800000,
          method: 'sole', justification_text: 'Требуется совместимость с существующим ACI-фабриком.',
        },
        {
          id: uid(), subject_id: subjA, name: 'Лицензия Cisco DNA Advantage, 3 года', qty: 10,
          unit_price: 1450000, unit_cost: null, market_benchmark: 1400000,
          method: 'tender', justification_text: 'Закупка по итогам конкурентных торгов среди трёх поставщиков, протокол №14 от 2026-05-20, сравнение условий приложено.',
        },
        {
          id: uid(), subject_id: subjA, name: 'Работы по внедрению и настройке', qty: 1,
          unit_price: 22000000, unit_cost: 9000000, market_benchmark: null,
          method: 'sole', justification_text: 'Единственный сертифицированный партнёр.',
        },
      ],
    },
  };
}

/* ---------------------- state load / save ---------------------- */

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore corrupted storage */ }
  return seedState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ============================================================
   TABS
   ============================================================ */

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

/* ============================================================
   MODULE 1 — BUDGET
   ============================================================ */

function getCategoryFact(catId) {
  return state.budget.monthlyActuals
    .filter(m => m.category_id === catId)
    .reduce((sum, m) => sum + Number(m.amount || 0), 0);
}

function renderBudgetSummary() {
  const cats = state.budget.categories;
  const totalPlan = cats.reduce((s, c) => s + Number(c.plan_year || 0), 0);
  const totalFact = cats.reduce((s, c) => s + getCategoryFact(c.id), 0);
  const pct = totalPlan > 0 ? (totalFact / totalPlan) * 100 : 0;
  const remaining = totalPlan - totalFact;
  const tone = pctTone(pct);

  const el = document.getElementById('budget-summary');
  el.innerHTML = `
    <div class="card"><div class="card-label">Годовой бюджет (портфель)</div><div class="card-value">${formatTenge(totalPlan)}</div></div>
    <div class="card"><div class="card-label">Факт YTD</div><div class="card-value">${formatTenge(totalFact)}</div></div>
    <div class="card"><div class="card-label">Остаток</div><div class="card-value">${formatTenge(remaining)}</div></div>
    <div class="card tone-${tone}"><div class="card-label">% исполнения</div><div class="card-value">${formatPct(pct)}</div></div>
  `;
}

function renderInflationForecast() {
  const rate = Number(document.getElementById('inflation-rate').value) || 0;
  state.budget.inflationRate = rate;
  const totalPlan = state.budget.categories.reduce((s, c) => s + Number(c.plan_year || 0), 0);
  const forecast = totalPlan * (1 + rate / 100);
  document.getElementById('inflation-forecast-total').textContent = formatTenge(forecast);
}

function renderBudgetTable() {
  const tbody = document.getElementById('budget-table-body');
  const cats = state.budget.categories;
  const rate = state.budget.inflationRate || 0;

  if (cats.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Статьи бюджета не добавлены. Нажмите «+ Добавить статью» или импортируйте CSV.</td></tr>`;
    return;
  }

  tbody.innerHTML = cats.map(cat => {
    const fact = getCategoryFact(cat.id);
    const plan = Number(cat.plan_year || 0);
    const pct = plan > 0 ? (fact / plan) * 100 : 0;
    const tone = pctTone(pct);
    const remaining = plan - fact;
    const forecast = plan * (1 + rate / 100);
    return `
      <tr data-id="${cat.id}">
        <td><input type="text" class="cat-name" value="${escapeAttr(cat.name)}"></td>
        <td><input type="number" class="cat-plan" value="${plan}" step="1"></td>
        <td>${formatTenge(fact)}</td>
        <td><span class="pct-pill tone-${tone}">${formatPct(pct)}</span></td>
        <td>${formatTenge(remaining)}</td>
        <td>${formatTenge(forecast)}</td>
        <td>
          <button class="btn-ghost btn-open-months">Ввод факта</button>
          <button class="btn-icon btn-del-cat" title="Удалить статью">✕</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.cat-name').forEach(inp => {
    inp.addEventListener('change', e => {
      const id = e.target.closest('tr').dataset.id;
      const cat = state.budget.categories.find(c => c.id === id);
      cat.name = e.target.value.trim() || 'Без названия';
      saveState();
      renderBudgetAll();
    });
  });
  tbody.querySelectorAll('.cat-plan').forEach(inp => {
    inp.addEventListener('change', e => {
      const id = e.target.closest('tr').dataset.id;
      const cat = state.budget.categories.find(c => c.id === id);
      cat.plan_year = Number(e.target.value) || 0;
      saveState();
      renderBudgetAll();
    });
  });
  tbody.querySelectorAll('.btn-del-cat').forEach(btn => {
    btn.addEventListener('click', e => {
      const id = e.target.closest('tr').dataset.id;
      const cat = state.budget.categories.find(c => c.id === id);
      if (!confirm(`Удалить статью «${cat.name}» и все введённые по ней факты?`)) return;
      state.budget.categories = state.budget.categories.filter(c => c.id !== id);
      state.budget.monthlyActuals = state.budget.monthlyActuals.filter(m => m.category_id !== id);
      saveState();
      renderBudgetAll();
    });
  });
  tbody.querySelectorAll('.btn-open-months').forEach(btn => {
    btn.addEventListener('click', e => {
      const id = e.target.closest('tr').dataset.id;
      openCategoryModal(id);
    });
  });
}

function renderPortfolioChart() {
  renderMonthlyChart(document.getElementById('budget-chart'), null);
}

function renderMonthlyChart(container, categoryId) {
  const cats = categoryId
    ? state.budget.categories.filter(c => c.id === categoryId)
    : state.budget.categories;

  const totalPlan = cats.reduce((s, c) => s + Number(c.plan_year || 0), 0);
  const planPerMonth = totalPlan / 12;

  let maxVal = planPerMonth;
  const factPerMonth = [];
  for (let m = 1; m <= 12; m++) {
    const fact = state.budget.monthlyActuals
      .filter(ma => (categoryId ? ma.category_id === categoryId : cats.some(c => c.id === ma.category_id)) && ma.month === m)
      .reduce((s, ma) => s + Number(ma.amount || 0), 0);
    factPerMonth.push(fact);
    if (fact > maxVal) maxVal = fact;
  }
  if (maxVal <= 0) maxVal = 1;

  const bars = MONTH_NAMES.map((label, idx) => {
    const month = idx + 1;
    const fact = factPerMonth[idx];
    const planH = Math.max(2, (planPerMonth / maxVal) * 100);
    const factH = Math.max(fact > 0 ? 2 : 0, (fact / maxVal) * 100);
    const cumPct = planPerMonth > 0 ? (fact / planPerMonth) * 100 : 0;
    const tone = pctTone(cumPct);
    return `
      <div class="chart-month" title="${label}: план ${formatTenge(planPerMonth)}, факт ${formatTenge(fact)}">
        <div class="chart-bars">
          <div class="chart-bar plan" style="height:${planH}%"></div>
          <div class="chart-bar fact-${tone}" style="height:${factH}%"></div>
        </div>
        <div class="chart-month-label">${label}</div>
      </div>
    `;
  }).join('');

  container.innerHTML = bars + '';
  container.insertAdjacentHTML('afterend', '');
}

function renderBudgetAll() {
  renderBudgetSummary();
  renderInflationForecast();
  renderBudgetTable();
  renderPortfolioChart();
}

document.getElementById('inflation-rate').addEventListener('input', () => {
  renderInflationForecast();
  saveState();
});

document.getElementById('btn-add-category').addEventListener('click', () => {
  state.budget.categories.push({ id: uid(), name: 'Новая статья', plan_year: 0 });
  saveState();
  renderBudgetAll();
});

document.getElementById('import-budget-csv').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    const rows = parseCSV(evt.target.result);
    let added = 0;
    rows.forEach(cols => {
      if (cols.length < 2) return;
      const name = cols[0].trim();
      const plan = Number(String(cols[1]).replace(/\s/g, '').replace(',', '.'));
      if (!name || isNaN(plan)) return;
      state.budget.categories.push({ id: uid(), name, plan_year: plan });
      added++;
    });
    saveState();
    renderBudgetAll();
    alert(`Импортировано статей: ${added}`);
    e.target.value = '';
  };
  reader.readAsText(file, 'UTF-8');
});

/* ---- monthly actuals modal ---- */

let activeModalCategoryId = null;

function openCategoryModal(catId) {
  activeModalCategoryId = catId;
  const cat = state.budget.categories.find(c => c.id === catId);
  document.getElementById('category-modal-title').textContent = `Ввод факта: ${cat.name}`;
  renderCategoryMonthInputs();
  renderMonthlyChart(document.getElementById('category-mini-chart'), catId);
  document.getElementById('category-modal').classList.remove('hidden');
}

function renderCategoryMonthInputs() {
  const cat = state.budget.categories.find(c => c.id === activeModalCategoryId);
  const planPerMonth = Number(cat.plan_year || 0) / 12;
  const grid = document.getElementById('category-month-inputs');
  grid.innerHTML = MONTH_NAMES.map((label, idx) => {
    const month = idx + 1;
    const entry = state.budget.monthlyActuals.find(m => m.category_id === cat.id && m.month === month);
    const val = entry ? entry.amount : 0;
    return `
      <div class="month-cell">
        <label>${label}</label>
        <input type="number" class="month-input" data-month="${month}" value="${val}" step="1">
        <div class="plan-ref">план: ${formatTenge(planPerMonth)}</div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.month-input').forEach(inp => {
    inp.addEventListener('change', e => {
      const month = Number(e.target.dataset.month);
      const amount = Number(e.target.value) || 0;
      let entry = state.budget.monthlyActuals.find(m => m.category_id === cat.id && m.month === month);
      if (!entry) {
        entry = { category_id: cat.id, month, amount };
        state.budget.monthlyActuals.push(entry);
      } else {
        entry.amount = amount;
      }
      saveState();
      renderMonthlyChart(document.getElementById('category-mini-chart'), cat.id);
      renderBudgetSummary();
      renderBudgetTable();
      renderPortfolioChart();
    });
  });
}

document.getElementById('category-modal-close').addEventListener('click', () => {
  document.getElementById('category-modal').classList.add('hidden');
  activeModalCategoryId = null;
});
document.getElementById('category-modal').addEventListener('click', e => {
  if (e.target.id === 'category-modal') {
    document.getElementById('category-modal').classList.add('hidden');
    activeModalCategoryId = null;
  }
});

/* ============================================================
   MODULE 2 — PROCUREMENT
   ============================================================ */

function currentSubject() {
  return state.procurement.subjects.find(s => s.id === state.procurement.currentSubjectId) || null;
}

function subjectBomLines(subjectId) {
  return state.procurement.bomLines.filter(l => l.subject_id === subjectId);
}

function lineSum(line) {
  return Number(line.qty || 0) * Number(line.unit_price || 0);
}

function evaluateFlags(line) {
  const th = state.procurement.thresholds;
  const flags = [];

  if (line.market_benchmark != null && line.market_benchmark !== '' && Number(line.market_benchmark) > 0) {
    const overpricePct = ((Number(line.unit_price) - Number(line.market_benchmark)) / Number(line.market_benchmark)) * 100;
    if (overpricePct > Number(th.bench_overprice_pct)) {
      flags.push(`Цена выше бенчмарка на ${formatPct(overpricePct)} (порог ${th.bench_overprice_pct}%)`);
    }
  }

  if (line.method === 'sole' && (line.market_benchmark == null || line.market_benchmark === '')) {
    flags.push('Закупка из одного источника без указанного рыночного бенчмарка');
  }

  if (line.unit_cost != null && line.unit_cost !== '' && Number(line.unit_price) > 0) {
    const marginPct = ((Number(line.unit_price) - Number(line.unit_cost)) / Number(line.unit_price)) * 100;
    if (marginPct > Number(th.integrator_margin_pct)) {
      flags.push(`Маржа интегратора ${formatPct(marginPct)} выше порога ${th.integrator_margin_pct}%`);
    }
  }

  const justLen = (line.justification_text || '').trim().length;
  if (justLen < Number(th.min_justification_chars)) {
    flags.push(`Текст обоснования слишком короткий (${justLen} симв., минимум ${th.min_justification_chars})`);
  }

  return flags;
}

function renderSubjectSelect() {
  const sel = document.getElementById('subject-select');
  const subjects = state.procurement.subjects;
  sel.innerHTML = subjects.map(s => `<option value="${s.id}">${escapeHtml(s.name || 'Без названия')}</option>`).join('');
  if (state.procurement.currentSubjectId) sel.value = state.procurement.currentSubjectId;
}

function renderSubjectFields() {
  const subj = currentSubject();
  const nameInput = document.getElementById('subject-name');
  const sopInput = document.getElementById('subject-sop');
  if (!subj) {
    nameInput.value = '';
    sopInput.value = '';
    nameInput.disabled = true;
    sopInput.disabled = true;
    return;
  }
  nameInput.disabled = false;
  sopInput.disabled = false;
  nameInput.value = subj.name;
  sopInput.value = subj.sop_amount;
}

function renderProcurementSummary() {
  const subj = currentSubject();
  const el = document.getElementById('procurement-summary');
  if (!subj) {
    el.innerHTML = `<div class="empty-state">Нет активного предмета закупки. Создайте новый.</div>`;
    return;
  }
  const lines = subjectBomLines(subj.id);
  const specSum = lines.reduce((s, l) => s + lineSum(l), 0);
  const flaggedLines = lines.filter(l => evaluateFlags(l).length > 0);
  const flagsCount = flaggedLines.length;
  const flaggedSum = flaggedLines.reduce((s, l) => s + lineSum(l), 0);

  const sop = Number(subj.sop_amount || 0);
  const economySop = sop - specSum;
  const economySopPct = sop > 0 ? (economySop / sop) * 100 : 0;

  const economyBenchmark = lines.reduce((s, l) => {
    if (l.market_benchmark != null && l.market_benchmark !== '' && Number(l.unit_price) > Number(l.market_benchmark)) {
      return s + (Number(l.unit_price) - Number(l.market_benchmark)) * Number(l.qty || 0);
    }
    return s;
  }, 0);

  el.innerHTML = `
    <div class="card"><div class="card-label">Сумма спецификации (торги)</div><div class="card-value">${formatTenge(specSum)}</div></div>
    <div class="card"><div class="card-label">Экономия по СОП</div><div class="card-value">${formatTenge(economySop)}</div><div class="card-label">${formatPct(economySopPct)} от СОП</div></div>
    <div class="card ${flagsCount > 0 ? 'tone-red' : 'tone-green'}"><div class="card-label">Кол-во флагов</div><div class="card-value">${flagsCount} из ${lines.length}</div></div>
    <div class="card tone-amber"><div class="card-label">Сумма под флагом</div><div class="card-value">${formatTenge(flaggedSum)}</div></div>
    <div class="card"><div class="card-label">Экономия к бенчмарку (диагностика)</div><div class="card-value">${formatTenge(economyBenchmark)}</div></div>
  `;
}

function renderBomTable() {
  const subj = currentSubject();
  const tbody = document.getElementById('bom-table-body');
  if (!subj) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty-state">Создайте предмет закупки, чтобы добавить строки BOM.</td></tr>`;
    return;
  }
  const lines = subjectBomLines(subj.id);
  if (lines.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty-state">Строки не добавлены. Нажмите «+ Добавить строку» или импортируйте CSV.</td></tr>`;
    return;
  }

  tbody.innerHTML = lines.map(line => {
    const sum = lineSum(line);
    const flags = evaluateFlags(line);
    const flagsHtml = flags.length > 0
      ? `<span class="flag-badge" title="${escapeAttr(flags.join(' • '))}">⚑ ${flags.length}</span>`
      : `<span class="flag-ok">✓ ок</span>`;
    return `
      <tr data-id="${line.id}">
        <td><input type="text" class="ln-name" value="${escapeAttr(line.name)}"></td>
        <td><input type="number" class="ln-qty" value="${line.qty}" step="1" style="width:70px"></td>
        <td><input type="number" class="ln-price" value="${line.unit_price}" step="1" style="width:110px"></td>
        <td>${formatTenge(sum)}</td>
        <td><input type="number" class="ln-cost" value="${line.unit_cost ?? ''}" step="1" style="width:110px" placeholder="—"></td>
        <td><input type="number" class="ln-bench" value="${line.market_benchmark ?? ''}" step="1" style="width:110px" placeholder="—"></td>
        <td>
          <select class="ln-method method-select">
            <option value="tender" ${line.method === 'tender' ? 'selected' : ''}>торги</option>
            <option value="sole" ${line.method === 'sole' ? 'selected' : ''}>sole-source</option>
            <option value="direct" ${line.method === 'direct' ? 'selected' : ''}>прямая</option>
          </select>
        </td>
        <td class="wrap"><input type="text" class="ln-just" value="${escapeAttr(line.justification_text)}" style="min-width:220px"></td>
        <td>${flagsHtml}</td>
        <td><button class="btn-icon btn-del-line" title="Удалить строку">✕</button></td>
      </tr>
    `;
  }).join('');

  bindBomRowEvents(tbody);
}

function bindBomRowEvents(tbody) {
  const commit = (id, field, value) => {
    const line = state.procurement.bomLines.find(l => l.id === id);
    line[field] = value;
    saveState();
    renderProcurementSummary();
    renderBomTable();
  };

  tbody.querySelectorAll('.ln-name').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'name', e.target.value.trim() || 'Без названия')));
  tbody.querySelectorAll('.ln-qty').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'qty', Number(e.target.value) || 0)));
  tbody.querySelectorAll('.ln-price').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'unit_price', Number(e.target.value) || 0)));
  tbody.querySelectorAll('.ln-cost').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'unit_cost', e.target.value === '' ? null : Number(e.target.value))));
  tbody.querySelectorAll('.ln-bench').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'market_benchmark', e.target.value === '' ? null : Number(e.target.value))));
  tbody.querySelectorAll('.ln-method').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'method', e.target.value)));
  tbody.querySelectorAll('.ln-just').forEach(inp => inp.addEventListener('change', e => commit(e.target.closest('tr').dataset.id, 'justification_text', e.target.value)));
  tbody.querySelectorAll('.btn-del-line').forEach(btn => btn.addEventListener('click', e => {
    const id = e.target.closest('tr').dataset.id;
    if (!confirm('Удалить строку BOM?')) return;
    state.procurement.bomLines = state.procurement.bomLines.filter(l => l.id !== id);
    saveState();
    renderProcurementAll();
  }));
}

function renderThresholdInputs() {
  const th = state.procurement.thresholds;
  document.getElementById('th-bench').value = th.bench_overprice_pct;
  document.getElementById('th-margin').value = th.integrator_margin_pct;
  document.getElementById('th-just').value = th.min_justification_chars;
}

function renderProcurementAll() {
  renderSubjectSelect();
  renderSubjectFields();
  renderThresholdInputs();
  renderProcurementSummary();
  renderBomTable();
}

document.getElementById('subject-select').addEventListener('change', e => {
  state.procurement.currentSubjectId = e.target.value;
  saveState();
  renderProcurementAll();
});

document.getElementById('btn-add-subject').addEventListener('click', () => {
  const id = uid();
  state.procurement.subjects.push({ id, name: 'Новый предмет закупки', sop_amount: 0 });
  state.procurement.currentSubjectId = id;
  saveState();
  renderProcurementAll();
});

document.getElementById('btn-delete-subject').addEventListener('click', () => {
  const subj = currentSubject();
  if (!subj) return;
  if (!confirm(`Удалить предмет закупки «${subj.name}» и все строки BOM по нему?`)) return;
  state.procurement.subjects = state.procurement.subjects.filter(s => s.id !== subj.id);
  state.procurement.bomLines = state.procurement.bomLines.filter(l => l.subject_id !== subj.id);
  state.procurement.currentSubjectId = state.procurement.subjects.length ? state.procurement.subjects[0].id : null;
  saveState();
  renderProcurementAll();
});

document.getElementById('subject-name').addEventListener('change', e => {
  const subj = currentSubject();
  if (!subj) return;
  subj.name = e.target.value.trim() || 'Без названия';
  saveState();
  renderProcurementAll();
});
document.getElementById('subject-sop').addEventListener('change', e => {
  const subj = currentSubject();
  if (!subj) return;
  subj.sop_amount = Number(e.target.value) || 0;
  saveState();
  renderProcurementSummary();
});

['th-bench', 'th-margin', 'th-just'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    const th = state.procurement.thresholds;
    th.bench_overprice_pct = Number(document.getElementById('th-bench').value) || 0;
    th.integrator_margin_pct = Number(document.getElementById('th-margin').value) || 0;
    th.min_justification_chars = Number(document.getElementById('th-just').value) || 0;
    saveState();
    renderProcurementSummary();
    renderBomTable();
  });
});

document.getElementById('btn-add-bom-line').addEventListener('click', () => {
  const subj = currentSubject();
  if (!subj) { alert('Сначала создайте предмет закупки.'); return; }
  state.procurement.bomLines.push({
    id: uid(), subject_id: subj.id, name: 'Новая позиция', qty: 1, unit_price: 0,
    unit_cost: null, market_benchmark: null, method: 'tender', justification_text: '',
  });
  saveState();
  renderProcurementAll();
});

document.getElementById('import-bom-csv').addEventListener('change', e => {
  const subj = currentSubject();
  if (!subj) { alert('Сначала создайте предмет закупки.'); e.target.value = ''; return; }
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    const rows = parseCSV(evt.target.result);
    let added = 0;
    rows.forEach(cols => {
      if (cols.length < 3) return;
      const [name, qty, price, cost, bench, method, justification] = cols;
      const qtyNum = Number(String(qty).replace(',', '.'));
      const priceNum = Number(String(price).replace(/\s/g, '').replace(',', '.'));
      if (!name || isNaN(qtyNum) || isNaN(priceNum)) return;
      state.procurement.bomLines.push({
        id: uid(),
        subject_id: subj.id,
        name: name.trim(),
        qty: qtyNum,
        unit_price: priceNum,
        unit_cost: cost && cost.trim() !== '' ? Number(cost) : null,
        market_benchmark: bench && bench.trim() !== '' ? Number(bench) : null,
        method: ['tender', 'sole', 'direct'].includes((method || '').trim()) ? method.trim() : 'tender',
        justification_text: (justification || '').trim(),
      });
      added++;
    });
    saveState();
    renderProcurementAll();
    alert(`Импортировано строк: ${added}`);
    e.target.value = '';
  };
  reader.readAsText(file, 'UTF-8');
});

/* ============================================================
   UTILITIES
   ============================================================ */

function parseCSV(text) {
  const lines = text.split(/\r\n|\n|\r/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];
  const rows = lines.map(line => line.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
  // Drop header row if first column of first row looks non-numeric on a numeric-first dataset heuristic:
  // treat as header if second cell of first row is not parseable as a number.
  const firstDataCell = rows[0][1];
  const looksLikeHeader = firstDataCell !== undefined && isNaN(Number(String(firstDataCell).replace(/\s/g, '').replace(',', '.')));
  return looksLikeHeader ? rows.slice(1) : rows;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str);
}

/* ============================================================
   INIT
   ============================================================ */

if (!state.procurement.currentSubjectId && state.procurement.subjects.length) {
  state.procurement.currentSubjectId = state.procurement.subjects[0].id;
}
document.getElementById('inflation-rate').value = state.budget.inflationRate ?? 7.5;

renderBudgetAll();
renderProcurementAll();
