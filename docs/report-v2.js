/* Báo cáo tổng quan theo từng xe: chi phí sử dụng, mức tiêu hao và màn chi tiết.
   Dùng chung cho bản web (docs/) và bản Android (app/.../www/). Chạy sau app.js. */
(() => {
  'use strict';
  if (typeof window === 'undefined') return;

  const T = s => (typeof window.tr === 'function' ? window.tr(s) : s);
  const loc = () => window.SoXeI18n?.locale?.() || 'vi-VN';
  const nf = (n, d = 0) => new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n) || 0);
  const state = { period: 'month', offset: 0, carId: '', opener: null, open: false };
  const PERIODS = [['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm'], ['all', 'Tất cả']];
  const GROUPS = {
    energy: { label: 'Nhiên liệu / sạc', color: '#12372a' },
    service: { label: 'Bảo dưỡng', color: '#3f8f6b' },
    fees: { label: 'Phí & bảo hiểm', color: '#9fd0b8' },
    other: { label: 'Khác', color: '#c3cec8' }
  };
  const CATS = [
    { key: 'fuel', types: ['fuel'], label: 'Nhiên liệu', group: 'energy' },
    { key: 'charge', types: ['charge'], label: 'Sạc xe', group: 'energy' },
    { key: 'rental', types: ['batteryRental'], label: 'Thuê pin', group: 'energy' },
    { key: 'service', types: ['maintenance', 'parts'], label: 'Bảo dưỡng & phụ tùng', group: 'service' },
    { key: 'fees', types: ['insurance', 'registration', 'roadFee'], label: 'Phí & bảo hiểm', group: 'fees' },
    { key: 'other', types: ['other'], label: 'Khác', group: 'other' }
  ];
  const catOf = type => CATS.find(c => c.types.includes(type)) || CATS[CATS.length - 1];
  const hasOdo = x => x.odo !== null && x.odo !== undefined && x.odo !== '' && Number.isFinite(Number(x.odo));
  const iso = d => d.toISOString().slice(0, 10);

  function periodRange(period, offset = 0, ref) {
    const t = ref || today();
    const y = +t.slice(0, 4), m = +t.slice(5, 7) - 1;
    if (period === 'all') return { period, from: '', to: '', label: T('Toàn thời gian') };
    if (period === 'year') {
      const yy = y + offset;
      return { period, from: iso(new Date(Date.UTC(yy, 0, 1))), to: iso(new Date(Date.UTC(yy + 1, 0, 0))), label: `${T('Năm')} ${yy}` };
    }
    if (period === 'quarter') {
      const qi = Math.floor(m / 3) + offset, yy = y + Math.floor(qi / 4), q = ((qi % 4) + 4) % 4;
      return { period, from: iso(new Date(Date.UTC(yy, q * 3, 1))), to: iso(new Date(Date.UTC(yy, q * 3 + 3, 0))), label: `${T('Quý')} ${q + 1}/${yy}` };
    }
    const total = m + offset, yy = y + Math.floor(total / 12), mm = ((total % 12) + 12) % 12;
    return { period: 'month', from: iso(new Date(Date.UTC(yy, mm, 1))), to: iso(new Date(Date.UTC(yy, mm + 1, 0))), label: `${T('Tháng')} ${mm + 1}/${yy}` };
  }

  const inRange = (range, date) => Boolean(date) && (!range.from || date >= range.from) && (!range.to || date <= range.to);
  const makeCtx = () => ({ fuel: fuelIntervals(), elec: electricCostIntervals() });

  function carStats(car, range, ctx) {
    const list = data.expenses.filter(x => x.carId === car.id);
    const byGroup = { energy: 0, service: 0, fees: 0, other: 0 }, byCat = {};
    let total = 0;
    list.filter(x => inRange(range, x.date)).forEach(x => {
      const amount = Number(x.amount) || 0, cat = catOf(x.type);
      byGroup[cat.group] += amount;
      byCat[cat.key] = (byCat[cat.key] || 0) + amount;
      total += amount;
    });
    const withOdo = list.filter(hasOdo), inOdo = withOdo.filter(x => inRange(range, x.date));
    let distance = 0;
    if (inOdo.length) {
      const before = range.from ? withOdo.filter(x => x.date < range.from) : [];
      const base = before.length ? Math.max(...before.map(x => Number(x.odo))) : Math.min(...inOdo.map(x => Number(x.odo)));
      distance = Math.max(0, Math.max(...inOdo.map(x => Number(x.odo))) - base);
    }
    const fuelItems = ctx.fuel.filter(x => x.car.id === car.id && inRange(range, x.current.date));
    const fuelDistance = fuelItems.reduce((s, x) => s + x.distance, 0), liters = fuelItems.reduce((s, x) => s + x.liters, 0);
    const evItems = ctx.elec.filter(x => x.car.id === car.id && x.type === 'charge' && x.distance > 0 && inRange(range, x.current.date));
    const evValid = evItems.filter(x => x.usedPercent);
    const evDistance = evValid.reduce((s, x) => s + x.distance, 0), evUsed = evValid.reduce((s, x) => s + x.usedPercent, 0);
    return {
      total, byGroup, byCat, distance,
      costPerKm: distance > 0 ? total / distance : null,
      fuel: { items: fuelItems, liters, distance: fuelDistance, rate: fuelDistance > 0 ? liters / fuelDistance * 100 : null },
      ev: { items: evItems, distance: evDistance, used: evUsed, kmPerPercent: evUsed > 0 ? evDistance / evUsed : null, pctPer100: evDistance > 0 ? evUsed / evDistance * 100 : null }
    };
  }

  const chip = (cls, text) => `<span class="rv-chip ${cls}">${text}</span>`;
  function costDelta(cur, prev) {
    if (!prev || prev <= 0) return '';
    const p = (cur - prev) / prev * 100;
    return Math.abs(p) < 0.05 ? '' : chip(p > 0 ? 'rv-bad' : 'rv-good', `${p > 0 ? '▲' : '▼'} ${nf(Math.abs(p), 1)}% ${T('so với kỳ trước')}`);
  }
  function rateDelta(cur, prev, lowerIsBetter) {
    if (cur === null || cur === undefined || prev === null || prev === undefined) return '';
    const d = cur - prev;
    if (Math.abs(d) < 0.05) return '';
    const better = lowerIsBetter ? d < 0 : d > 0;
    return chip(better ? 'rv-good' : 'rv-bad', `${d > 0 ? '▲' : '▼'} ${nf(Math.abs(d), 1)} · ${T(better ? 'tốt hơn' : 'kém hơn')}`);
  }
  const stat = (label, value) => `<div class="rv-stat"><div class="rv-label">${esc(T(label))}</div><div class="rv-value">${value}</div></div>`;
  const ICON_DROP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3z"/></svg>';
  const ICON_BOLT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg>';
  const ICON_NEXT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const ICON_PREV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
  const ICON_BACK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>';

  function typeChip(car) {
    const cls = isElectric(car) ? 'rv-ev' : isHybrid(car) ? 'rv-hybrid' : 'rv-fuel';
    return `<span class="rv-type ${cls}">${esc(T(powerTypeText(car)))}</span>`;
  }
  function stackedBar(stats) {
    const parts = Object.keys(GROUPS).filter(k => stats.byGroup[k] > 0);
    if (!parts.length) return '<div class="rv-stack rv-stack-empty" aria-hidden="true"></div>';
    const aria = parts.map(k => `${T(GROUPS[k].label)} ${Math.round(stats.byGroup[k] / stats.total * 100)}%`).join(', ');
    return `<div class="rv-stack" role="img" aria-label="${esc(aria)}">${parts.map(k => `<div style="flex:${stats.byGroup[k]};background:${GROUPS[k].color}"></div>`).join('')}</div>`;
  }
  function consumptionBlocks(car, cur, prev) {
    const out = [];
    if (supportsFuel(car)) {
      const v = cur.fuel.rate === null ? '—' : `${nf(cur.fuel.rate, 1)} L/100 km`;
      out.push(`<div class="rv-consume"><span class="rv-icon rv-icon-fuel">${ICON_DROP}</span><div class="rv-grow"><div class="rv-label">${esc(T('Tiêu hao nhiên liệu'))}</div><div class="rv-value">${v}</div></div>${rateDelta(cur.fuel.rate, prev.fuel.rate, true)}</div>`);
    }
    if (supportsElectric(car)) {
      const v = cur.ev.kmPerPercent === null ? '—' : `${nf(cur.ev.kmPerPercent, 1)} km/1% pin`;
      out.push(`<div class="rv-consume"><span class="rv-icon rv-icon-ev">${ICON_BOLT}</span><div class="rv-grow"><div class="rv-label">${esc(T('Hiệu suất pin'))}</div><div class="rv-value">${v}</div></div>${rateDelta(cur.ev.kmPerPercent, prev.ev.kmPerPercent, false)}</div>`);
    }
    return out.join('');
  }

  function overviewHtml() {
    const range = periodRange(state.period, state.offset), prevRange = range.period === 'all' ? null : periodRange(state.period, state.offset - 1);
    const ctx = makeCtx();
    const cars = [...data.cars].sort((a, b) => (a.plate || '').localeCompare(b.plate || '', 'vi', { numeric: true }));
    const rows = cars.map(car => ({ car, cur: carStats(car, range, ctx), prev: carStats(car, prevRange || { from: '1', to: '0' }, ctx) }));
    const total = rows.reduce((s, r) => s + r.cur.total, 0), prevTotal = rows.reduce((s, r) => s + r.prev.total, 0);
    const distance = rows.reduce((s, r) => s + r.cur.distance, 0);
    const seg = PERIODS.map(([key, label]) => `<button type="button" data-rv-period="${key}" aria-pressed="${state.period === key}" class="${state.period === key ? 'on' : ''}">${esc(T(label))}</button>`).join('');
    const nav = range.period === 'all' ? '' : `<div class="rv-nav"><button type="button" data-rv-nav="-1" aria-label="${esc(T('Xem kỳ trước'))}">${ICON_PREV}</button><button type="button" data-rv-nav="1" aria-label="${esc(T('Xem kỳ sau'))}" ${state.offset >= 0 ? 'disabled' : ''}>${ICON_NEXT}</button></div>`;
    const legend = Object.keys(GROUPS).map(k => `<span><i style="background:${GROUPS[k].color}"></i>${esc(T(GROUPS[k].label))}</span>`).join('');
    const cards = rows.map(({ car, cur, prev }) => `
      <a class="rv-card" href="#bao-cao-xe" data-rv-car="${esc(car.id)}">
        <div class="rv-card-head"><div class="rv-grow"><div class="rv-name">${esc(car.name || 'Ô tô')}</div><div class="rv-plate">${esc(car.plate || '')}</div></div>${typeChip(car)}</div>
        <div class="rv-pair">${stat('Tổng chi phí', money(cur.total))}${stat('Chi phí / km', cur.costPerKm === null ? '—' : money(Math.round(cur.costPerKm)))}</div>
        ${consumptionBlocks(car, cur, prev)}
        ${stackedBar(cur)}
        <div class="rv-more"><span>${esc(T('Xem chi tiết'))}</span>${ICON_NEXT}</div>
      </a>`).join('');
    return `
      <div class="rv-seg" role="group" aria-label="${esc(T('Kỳ báo cáo'))}">${seg}</div>
      <section class="rv-summary">
        <div class="rv-summary-head"><div class="rv-label">${esc(T('Tổng chi phí'))} · ${esc(range.label)}</div>${nav}</div>
        <div class="rv-total-row"><div class="rv-total">${money(total)}</div>${prevRange ? costDelta(total, prevTotal) : ''}</div>
        <div class="rv-pair rv-pair-line">${stat('Quãng đường', `${nf(distance)} km`)}${stat('Chi phí bình quân', distance > 0 ? `${money(Math.round(total / distance))}/km` : '—')}</div>
      </section>
      <div class="rv-section-head"><h2>${esc(T('Theo từng xe'))}</h2><span class="rv-count">${rows.length}</span></div>
      <div class="rv-legend">${legend}</div>
      ${rows.length ? `<div class="rv-cards">${cards}</div>` : `<p class="rv-empty">${esc(T('Chưa có xe nào. Hãy thêm xe ở mục Xe.'))}</p>`}`;
  }

  function monthSeries(car, endKey) {
    const y = +endKey.slice(0, 4), m = +endKey.slice(5, 7) - 1, out = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - i, 1));
      out.push({ key: d.toISOString().slice(0, 7), month: d.getUTCMonth() + 1, total: 0 });
    }
    data.expenses.forEach(x => {
      if (x.carId !== car.id) return;
      const item = out.find(s => s.key === (x.date || '').slice(0, 7));
      if (item) item.total += Number(x.amount) || 0;
    });
    return out;
  }
  const shortDate = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)}`;
  const section = (title, body, note) => `<section class="rv-panel"><h2>${esc(T(title))}</h2>${note ? `<p class="rv-note">${esc(T(note))}</p>` : ''}${body}</section>`;

  function detailHtml(car) {
    const range = periodRange(state.period, state.offset), prevRange = range.period === 'all' ? null : periodRange(state.period, state.offset - 1);
    const ctx = makeCtx(), cur = carStats(car, range, ctx), prev = carStats(car, prevRange || { from: '1', to: '0' }, ctx);
    const boxes = [stat('Quãng đường', `${nf(cur.distance)} km`), stat('Chi phí / km', cur.costPerKm === null ? '—' : money(Math.round(cur.costPerKm)))];
    if (supportsFuel(car)) boxes.push(stat('Tiêu hao', cur.fuel.rate === null ? '—' : `${nf(cur.fuel.rate, 1)} L/100 km`), stat('Nhiên liệu đã đổ', `${nf(cur.fuel.liters, 1)} L`));
    if (supportsElectric(car)) boxes.push(stat('Hiệu suất pin', cur.ev.kmPerPercent === null ? '—' : `${nf(cur.ev.kmPerPercent, 1)} km/1%`), stat('Mức tiêu hao', cur.ev.pctPer100 === null ? '—' : `${nf(cur.ev.pctPer100, 1)}% /100 km`));
    const hero = `<section class="rv-panel rv-hero"><div class="rv-label">${esc(T('Tổng chi phí'))} · ${esc(range.label)}</div><div class="rv-total-row"><div class="rv-total">${money(cur.total)}</div>${prevRange ? costDelta(cur.total, prevTotalOf(car, prevRange, ctx)) : ''}</div><div class="rv-boxes">${boxes.join('')}</div></section>`;

    const catRows = CATS.filter(c => cur.byCat[c.key] > 0).sort((a, b) => cur.byCat[b.key] - cur.byCat[a.key]).map(c => {
      const pct = cur.total > 0 ? cur.byCat[c.key] / cur.total * 100 : 0;
      return `<div class="rv-bar-row"><div class="rv-bar-line"><span>${esc(T(c.label))}</span><span>${money(cur.byCat[c.key])} · ${Math.round(pct)}%</span></div><div class="rv-track"><div style="width:${Math.max(2, pct)}%;background:${GROUPS[c.group].color}"></div></div></div>`;
    }).join('');
    const breakdown = section('Chi phí theo hạng mục', catRows ? `<div class="rv-bars">${catRows}</div>` : `<p class="rv-empty">${esc(T('Chưa có dữ liệu trong kỳ này'))}</p>`);

    const endKey = (range.to || today()).slice(0, 7), series = monthSeries(car, endKey), max = Math.max(...series.map(s => s.total), 1);
    const prefix = window.SoXeI18n?.getLanguage?.() === 'en' ? 'M' : 'T';
    const trend = section('6 tháng gần nhất', `<div class="rv-chart-unit">${esc(T('nghìn ₫'))}</div><div class="rv-chart">${series.map((s, i) => `<div class="rv-col"><span class="rv-col-val${i === 5 ? ' on' : ''}">${nf(Math.round(s.total / 1000))}</span><div class="rv-col-bar${i === 5 ? ' on' : ''}" style="height:${s.total > 0 ? Math.max(4, Math.round(s.total / max * 96)) : 0}px"></div><span class="rv-col-lbl${i === 5 ? ' on' : ''}">${prefix}${s.month}</span></div>`).join('')}</div>`);

    let fuelList = '';
    if (supportsFuel(car)) {
      const items = [...cur.fuel.items].sort((a, b) => b.current.date.localeCompare(a.current.date) || Number(b.current.odo) - Number(a.current.odo)).slice(0, 12);
      const avg = cur.fuel.rate;
      const cards = items.map(x => {
        const flag = avg === null || Math.abs(x.rate - avg) < 0.005 ? '' : x.rate < avg ? chip('rv-good', `▼ ${esc(T('dưới trung bình'))}`) : chip('rv-bad', `▲ ${esc(T('trên trung bình'))}`);
        return `<article class="rv-item"><div class="rv-grow"><div class="rv-item-title">${shortDate(x.previous.date)} → ${shortDate(x.current.date)}</div><div class="rv-item-sub">${nf(x.distance)} km · ${nf(x.liters, 1)} L · ${money(x.amount)}</div></div><div class="rv-item-side"><div class="rv-item-num">${nf(x.rate, 2)}</div><div class="rv-item-unit">L/100 km</div>${flag}</div></article>`;
      }).join('');
      fuelList = `<div class="rv-list-head"><h2>${esc(T('Các lần đổ xăng'))}</h2>${avg === null ? '' : `<p class="rv-note">${esc(T('Trung bình kỳ này'))}: ${nf(avg, 1)} L/100 km</p>`}</div>${cards || `<p class="rv-empty">${esc(T('Cần ít nhất hai lần đổ xăng có ODO và số lít trong kỳ này.'))}</p>`}`;
    }

    let evList = '';
    if (supportsElectric(car)) {
      const items = [...cur.ev.items].sort((a, b) => b.current.date.localeCompare(a.current.date) || Number(b.current.odo) - Number(a.current.odo)).slice(0, 12);
      const cards = items.map((x, i) => {
        const remaining = Number(x.current.batteryFrom), usedP = x.usedPercent;
        const chargeText = previousChargeLabel(x);
        const cf = x.current.batteryFrom !== null && x.current.batteryFrom !== undefined && x.current.batteryFrom !== '' && Number.isFinite(remaining) ? `, ${esc(T('sạc lại khi còn'))} ${nf(remaining)}%` : '';
        const gauge = usedP === null ? '' : `<div class="rv-gauge" role="img" aria-label="${esc(`${T('Còn lại')} ${nf(remaining)}%, ${T('Đã dùng')} ${nf(usedP)}%, ${T('Sau sạc')} ${nf(Number(x.previous.batteryTo))}%`)}"><div style="width:${remaining}%" class="rv-g-left"></div><div style="width:${usedP}%" class="rv-g-used"></div></div><div class="rv-gauge-lbl"><span>${esc(T('Còn lại'))} ${nf(remaining)}%</span><span>${esc(T('Đã dùng'))} ${nf(usedP)}%</span><span>${esc(T('Sau sạc'))} ${nf(Number(x.previous.batteryTo))}%</span></div>`;
        return `<article class="rv-item rv-item-col"><div class="rv-item-top"><div class="rv-item-title">${shortDate(x.previous.date)} → ${shortDate(x.current.date)}</div>${i === 0 ? chip('rv-latest', esc(T('Kỳ gần nhất'))) : ''}</div><div class="rv-item-sub">${esc(T('Sạc'))} ${chargeText}${cf}</div>${gauge}<div class="rv-pair3">${stat('Đi được', `${nf(x.distance)} km`)}${stat('Pin đã dùng', usedP === null ? '—' : `${nf(usedP)}%`)}${stat('Hiệu suất', x.kmPerPercent === null ? '—' : `${nf(x.kmPerPercent, 1)} km/1%`)}</div></article>`;
      }).join('');
      evList = `<div class="rv-list-head"><h2>${esc(T('Các kỳ sạc gần đây'))}</h2><p class="rv-note">${esc(T('Mỗi kỳ tính từ lần sạc đến lần sạc kế tiếp: sạc lên bao nhiêu %, đi được bao nhiêu km.'))}</p></div>${cards || `<p class="rv-empty">${esc(T('Cần ít nhất hai lần sạc có ODO trong kỳ này.'))}</p>`}`;
    }

    const odo = Number(car.odo || 0);
    return `<div class="rv-detail-inner">
      <header class="rv-detail-head"><button type="button" class="rv-back" data-rv-back aria-label="${esc(T('Quay lại'))}">${ICON_BACK}</button><div class="rv-grow"><h1 id="rvDetailTitle">${esc(car.name || 'Ô tô')}</h1><div class="rv-plate">${esc(car.plate || '')} · ODO ${nf(odo)} km</div></div>${typeChip(car)}</header>
      ${hero}${breakdown}${trend}${fuelList}${evList}
    </div>`;
  }
  function prevTotalOf(car, prevRange, ctx) { return carStats(car, prevRange, ctx).total; }

  function paintDetail() {
    const el = document.getElementById('reportDetail');
    const car = data.cars.find(c => c.id === state.carId);
    if (!el || !car) { if (state.open) closeDetail(); return; }
    el.innerHTML = detailHtml(car);
  }
  function ensureOverlay() {
    let el = document.getElementById('reportDetail');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'reportDetail';
    el.className = 'rv-detail';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'rvDetailTitle');
    el.addEventListener('click', e => { if (e.target.closest('[data-rv-back]')) closeDetail(); });
    document.body.appendChild(el);
    return el;
  }
  function openDetail(carId, opener) {
    state.carId = carId;
    state.opener = opener || null;
    const el = ensureOverlay();
    paintDetail();
    el.hidden = false;
    el.scrollTop = 0;
    state.open = true;
    document.body.classList.add('rv-lock');
    try { history.pushState({ rvDetail: 1 }, ''); } catch (error) { /* bỏ qua */ }
    el.querySelector('[data-rv-back]')?.focus();
  }
  function closeDetail(fromPop) {
    const el = document.getElementById('reportDetail');
    if (!el || !state.open) return;
    if (!fromPop && history.state && history.state.rvDetail) { history.back(); return; }
    el.hidden = true;
    state.open = false;
    document.body.classList.remove('rv-lock');
    state.opener?.focus?.();
  }

  function renderReportOverview() {
    if (typeof data === 'undefined') return;
    const host = document.getElementById('reportOverview');
    if (!host) return;
    host.innerHTML = overviewHtml();
    if (state.open) paintDetail();
  }

  function bind() {
    const host = document.getElementById('reportOverview');
    if (!host || host.dataset.rvBound) return;
    host.dataset.rvBound = '1';
    host.addEventListener('click', e => {
      const period = e.target.closest('[data-rv-period]'), nav = e.target.closest('[data-rv-nav]'), card = e.target.closest('[data-rv-car]');
      if (period) { state.period = period.dataset.rvPeriod; state.offset = 0; renderReportOverview(); host.querySelector(`[data-rv-period="${state.period}"]`)?.focus(); }
      else if (nav) { if (nav.disabled) return; state.offset = Math.min(0, state.offset + Number(nav.dataset.rvNav)); renderReportOverview(); host.querySelector(`[data-rv-nav="${nav.dataset.rvNav}"]`)?.focus(); }
      else if (card) { e.preventDefault(); openDetail(card.dataset.rvCar, card); }
    });
  }

  window.addEventListener('popstate', () => { if (state.open) closeDetail(true); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.open) closeDetail(); });
  window.addEventListener('soxe-language-change', () => renderReportOverview());

  const original = window.renderReportsByPowerType;
  if (typeof original === 'function') {
    window.renderReportsByPowerType = function () {
      const result = original.apply(this, arguments);
      try { bind(); renderReportOverview(); } catch (error) { console.error('Báo cáo tổng quan', error); }
      return result;
    };
  }
  try { bind(); renderReportOverview(); } catch (error) { console.error('Báo cáo tổng quan', error); }

  window.SoXeReport = { periodRange, carStats, costDelta, rateDelta, monthSeries, catOf, overviewHtml, detailHtml };
})();
