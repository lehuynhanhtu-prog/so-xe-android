/* Màn nhập giao dịch dễ dùng: chọn loại bằng nút lớn, đánh số bước, gợi ý ODO.
   Dùng chung cho bản web (docs/) và bản Android (app/.../www/). Chạy sau app.js. */
(() => {
  'use strict';
  if (typeof document === 'undefined') return;
  const $ = selector => document.querySelector(selector);
  const form = $('#expenseForm'), select = $('#expenseType'), tiles = $('#expenseTypeTiles'), dialog = $('#expenseModal');
  if (!form || !select || !tiles || !dialog) return;

  const ICONS = { fuel: '⛽', charge: '🔌', batteryRental: '🔋', maintenance: '🛠️', parts: '⚙️', insurance: '🛡️', registration: '✅', roadFee: '🛣️', other: '🧾' };
  const EXAMPLES = {
    fuel: 'VD: Đổ xăng tại cây xăng gần nhà', charge: 'VD: Sạc tại trạm sạc công cộng', batteryRental: 'VD: Tiền thuê pin tháng này',
    maintenance: 'VD: Thay nhớt động cơ', parts: 'VD: Thay lốp trước', insurance: 'VD: Bảo hiểm bắt buộc TNDS 1 năm',
    registration: 'VD: Đăng kiểm định kỳ', roadFee: 'VD: Phí đường bộ 1 năm', other: 'VD: Rửa xe'
  };
  const km = n => `${Number(n).toLocaleString('vi-VN')} km`;
  const warnLimit = () => (typeof ODO_JUMP_WARNING_KM === 'number' ? ODO_JUMP_WARNING_KM : 1000);

  function buildTiles() {
    if (tiles.children.length) return;
    [...select.options].forEach(option => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ef-tile';
      button.dataset.type = option.value;
      button.setAttribute('role', 'radio');
      const icon = document.createElement('span'), label = document.createElement('span');
      icon.className = 'ef-ico'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = ICONS[option.value] || '🧾';
      label.className = 'ef-lbl';
      button.append(icon, label);
      tiles.appendChild(button);
    });
  }

  function syncTiles() {
    buildTiles();
    [...select.options].forEach(option => {
      const button = tiles.querySelector(`[data-type="${option.value}"]`);
      if (!button) return;
      const on = select.value === option.value && !option.disabled;
      button.querySelector('.ef-lbl').textContent = option.textContent;
      button.hidden = option.disabled;
      button.classList.toggle('on', on);
      button.setAttribute('aria-checked', String(on));
      button.tabIndex = on ? 0 : -1;
    });
    if (!tiles.querySelector('.ef-tile[tabindex="0"]')) {
      const first = tiles.querySelector('.ef-tile:not([hidden])');
      if (first) first.tabIndex = 0;
    }
  }

  function chooseType(type, focus) {
    const option = select.querySelector(`option[value="${type}"]`);
    if (!option || option.disabled) return;
    select.value = type;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    if (focus) tiles.querySelector(`[data-type="${type}"]`)?.focus();
  }

  function syncTyped() {
    const typed = $('#expenseTyped');
    if (!typed) return;
    typed.hidden = ![...typed.querySelectorAll('.field')].some(field => field.style.display !== 'none');
  }
  function renumber() {
    [...form.querySelectorAll('.ef-step')].filter(step => !step.hidden).forEach((step, index) => {
      const number = step.querySelector('.ef-n');
      if (number) number.textContent = String(index + 1);
    });
  }

  function updateOdoHint() {
    const hint = $('#expenseOdoHint');
    if (!hint || typeof data === 'undefined') return;
    const carId = $('#expenseCar').value, vehicle = typeof car === 'function' ? car(carId) : null, type = select.value;
    const iso = typeof parseDateInput === 'function' ? parseDateInput($('#expenseDate').value) : '';
    const rec = { id: $('#expenseId').value, carId, date: iso || (typeof today === 'function' ? today() : ''), type };
    const backdate = typeof isBackdateOdoType === 'function' && isBackdateOdoType(type);
    const ref = !carId ? null : backdate ? nearestOdoEntry(rec) : previousOdo(rec);
    const base = ref ? Number(ref.odo) : Number(vehicle?.odo || 0);
    if (!carId || !base) { hint.hidden = true; hint.textContent = ''; hint.classList.remove('warn'); return; }
    let text = ref ? `Lần ghi gần nhất của xe: ${km(base)} (ngày ${dateVN(ref.date)}).` : `ODO hiện tại của xe: ${km(base)}.`;
    let warn = false;
    const raw = $('#expenseOdo').value.trim(), odo = raw === '' ? NaN : window.SoXeNumbers?.read('expenseOdo');
    if (Number.isFinite(odo) && odo > 0) {
      const diff = odo - base;
      if (backdate && Math.abs(diff) > warnLimit()) {
        warn = true;
        text += ` ODO bạn nhập lệch ${km(Math.abs(diff))} so với lần đó. Vẫn lưu được, hãy kiểm tra lại cho chắc.`;
      } else if (!backdate && ref && diff < 0) {
        warn = true;
        text += ' ODO bạn nhập thấp hơn nên chưa thể lưu. Hãy kiểm tra lại số km.';
      } else if (!backdate && diff > warnLimit()) {
        warn = true;
        text += ` ODO tăng ${km(diff)}, hãy kiểm tra có nhập thừa chữ số không.`;
      }
    }
    if (select.value === 'batteryRental' && typeof batteryRentalKm === 'function' && Number.isFinite(odo) && odo > 0) {
      const r = batteryRentalKm({ ...rec, odo });
      text += r ? ` Đã đi ${km(r.km)} từ kỳ thuê pin trước (ngày ${dateVN(r.prev.date)}).` : ' Chưa có kỳ thuê pin trước để tính số km đã đi.';
    }
    hint.textContent = text;
    hint.hidden = false;
    hint.classList.toggle('warn', warn);
  }

  function syncAll(opening) {
    syncTiles();
    syncTyped();
    renumber();
    $('#expenseDesc').placeholder = EXAMPLES[select.value] || EXAMPLES.other;
    const odoLabel = document.querySelector('label[for="expenseOdo"]');
    if (odoLabel) { const t = select.value === 'batteryRental' ? 'ODO cuối kỳ thanh toán (km) *' : 'Số km trên đồng hồ (ODO) *'; odoLabel.textContent = typeof window.tr === 'function' ? window.tr(t) : t; }
    updateOdoHint();
    if (opening) {
      const more = $('#expenseMore');
      if (more) more.open = Boolean($('#expenseNote').value.trim()) || Boolean($('#existingAttachments')?.children.length);
      const body = form.querySelector('.modalbody');
      if (body) body.scrollTop = 0;
    }
  }

  tiles.addEventListener('click', event => {
    const button = event.target.closest('.ef-tile');
    if (button) chooseType(button.dataset.type, false);
  });
  tiles.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    const visible = [...tiles.querySelectorAll('.ef-tile:not([hidden])')], current = visible.findIndex(b => b.classList.contains('on'));
    const next = visible[(Math.max(0, current) + step + visible.length) % visible.length];
    if (!next) return;
    event.preventDefault();
    chooseType(next.dataset.type, true);
  });
  select.addEventListener('change', () => syncAll(false));
  $('#expenseCar').addEventListener('change', () => syncAll(false));
  form.addEventListener('input', event => { if (event.target.id === 'expenseOdo' || event.target.id === 'expenseDate') updateOdoHint(); });
  form.addEventListener('change', event => { if (event.target.id === 'expenseDate') updateOdoHint(); });
  new MutationObserver(() => { if (dialog.open) syncAll(true); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('soxe-language-change', () => syncTiles());

  document.body.classList.add('ef-ready');
  syncAll(false);
  window.SoXeExpenseForm = { syncAll, chooseType };
})();
