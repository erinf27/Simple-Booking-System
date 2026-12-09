export function el(tag, className = '', text = '') {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
}
let toasts;
export function toast(message, type = 'error') {
  if (!toasts) { toasts = el('div', 'toasts'); toasts.setAttribute('aria-live', 'polite'); document.body.append(toasts); }
  const t = el('div', `toast ${type}`, message);
  toasts.append(t);
  setTimeout(() => t.remove(), 4500);
}
export function ask({ title, lines = [], placeholder, actions }) {
  const d = el('dialog', 'ask'), form = el('form'), note = el('textarea');
  form.method = 'dialog';
  form.append(el('h2', '', title), ...lines.map(l => el('p', '', l)));
  if (placeholder) { Object.assign(note, { placeholder, maxLength: 200, rows: 3 }); form.append(note); }
  [...actions, ['', 'Go back', 'quiet']].forEach(([value, label, style]) => {
    const b = el('button', `action ${style || ''}`, label);
    b.value = value;
    form.append(b);
  });
  d.append(form);
  document.body.append(d);
  d.showModal();
  return new Promise(done => d.addEventListener('close', () => {
    done({ choice: d.returnValue, note: note.value.trim() });
    d.remove();
  }));
}
