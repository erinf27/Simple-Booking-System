import { supabase } from '../../Server/supabase-client.js'
import { logout } from '../../Server/app.js'

import { el, toast, ask } from './ui.js'
import { enforceRemember } from './auth-ui.js'

const $ = id => document.getElementById(id);
const modal = $('popupDate'), dateInput = $('bookDate'), submitBtn = $('submitBtn');
let machines = [], userId = null, loadId = 0;

/* ---------- Date picker ---------- */
const formatDate = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  .map(n => String(n).padStart(2, '0')).join('-');
const daysFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return formatDate(d); };

function setDate(value) {
  if (!value) return;
  dateInput.value = value;
  $('currentDateDisplay').textContent =
    value === daysFromNow(0) ? 'Today' :
    value === daysFromNow(1) ? 'Tomorrow' :
    new Date(value + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  document.querySelectorAll('.slot.selected').forEach(b => b.classList.remove('selected'));
  return updateGrid();
}

dateInput.min = daysFromNow(0);
$('dateBtn').addEventListener('click', () => modal.showModal());
$('closeBtn').addEventListener('click', () => modal.close());
dateInput.addEventListener('change', () => setDate(dateInput.value));
document.querySelectorAll('.shortcut-btn').forEach(b =>
  b.addEventListener('click', () => setDate(daysFromNow(Number(b.dataset.offset)))));

/* ---------- Grids ---------- */
function buildTable(tableId, headId, timeslots, list) {
  const head = $(headId), tbody = document.querySelector(`#${tableId} tbody`);
  head.querySelectorAll('th:not(:first-child)').forEach(th => th.remove());
  tbody.innerHTML = '';

  list.forEach(m => {
    const th = el('th'), b = el('button', 'machine');
    b.type = 'button';
    b.dataset.machineId = m.id;
    b.addEventListener('click', () => reportMachine(m.id));
    th.append(b);
    head.append(th);
  });

  timeslots.forEach(slot => {
    const tr = el('tr');
    tr.append(el('th', 'sticky-time', slot.label.substring(0, 5)));
    list.forEach(m => {
      const td = el('td'), b = el('button', 'slot');
      b.type = 'button';
      Object.assign(b.dataset, { timeslotId: slot.id, machineId: m.id, type: m.type });
      b.setAttribute('aria-label', `${m.name} at ${slot.label}`);
      b.addEventListener('click', () => b.classList.contains('mine') ? cancelBooking() : b.classList.toggle('selected'));
      td.append(b);
      tr.append(td);
    });
    tbody.append(tr);
  });
}

const isLocked = m => m.is_locked && (!m.locked_until || new Date(m.locked_until) > new Date());

async function updateGrid() {
  const request = ++loadId;
  const [mRes, bRes] = await Promise.all([
    supabase.from('machines').select('*').order('name'),
    supabase.from('bookings').select('machine_id, slot_id, booked_by')
      .eq('booking_date', dateInput.value).eq('status', 'Booked')
  ]);
  if (request !== loadId) return; // a newer date was picked
  if (mRes.error || bRes.error) return toast('Could not load bookings. Refresh to try again.');
  machines = mRes.data;

  machines.forEach(m => {
    const head = document.querySelector(`.machine[data-machine-id="${m.id}"]`);
    if (!head) return;
    const locked = isLocked(m);
    const state = locked ? 'locked' : m.is_broken ? 'broken' : '';
    head.textContent = (m.name.match(/\d+$/)?.[0] ?? m.name) + (locked ? ' 🔒' : m.is_broken ? ' ⚠' : '');
    head.className = `machine ${state}`;
    head.title = `${m.name}: ${locked ? m.locked_reason || 'locked' : m.is_broken ? m.broken_note || 'reported broken' : 'tap to report a fault'}`;

    document.querySelectorAll(`.slot[data-machine-id="${m.id}"]`).forEach(b => {
      const booking = bRes.data.find(x => x.machine_id == m.id && x.slot_id == b.dataset.timeslotId);
      const keep = b.classList.contains('selected') && !booking && !locked;
      const mine = booking?.booked_by === userId;
      b.className = `slot ${state} ${booking ? (mine ? 'mine' : 'booked') : ''} ${keep ? 'selected' : ''}`;
      b.disabled = !mine && (Boolean(booking) || locked);
    });
  });
}

/* ---------- Fault reports ---------- */
async function reportMachine(id) {
  const m = machines.find(x => x.id === id);
  if (!m) return;
  if (isLocked(m)) return toast(`${m.name} is locked by an admin. ${m.locked_reason || ''}`, 'warn');

  const { choice, note } = await ask(m.is_broken ? {
    title: `${m.name} is reported broken`,
    lines: [m.broken_note || 'No details given.',
      `Reported ${new Date(m.broken_since).toLocaleString()}. Reports: ${m.broken_report_count}`],
    placeholder: 'Add details (optional)',
    actions: [['broken', 'Still broken', 'danger'], ['fixed', 'It works now']]
  } : {
    title: `Report ${m.name}`,
    lines: ['Everyone will see this warning.'],
    placeholder: 'What is wrong? (optional)',
    actions: [['broken', 'Report as broken', 'danger']]
  });
  if (!choice) return;

  const { error } = await supabase.rpc('report_machine', {
    p_machine_id: id, p_is_broken: choice === 'broken', p_note: note || null
  });
  if (error) return toast(error.message);
  toast(choice === 'broken' ? 'Fault reported. Thanks!' : 'Marked as working.', 'success');
  updateGrid();
}

/* ---------- Booking: once per week (Mon to Sun) ---------- */
submitBtn.addEventListener('click', async () => {
  const selected = [...document.querySelectorAll('.slot.selected')];
  if (!selected.length) return toast('Tap at least one free slot first.', 'warn');
  const faults = machines.filter(m => m.is_broken && selected.some(b => b.dataset.machineId == m.id));
  const { choice } = await ask({
    title: 'Confirm your weekly booking',
    lines: [
      ...selected.map(b => b.getAttribute('aria-label')),
      ...faults.map(m => `⚠ ${m.name}: ${m.broken_note || 'reported broken'}`),
      'This is your one booking for the week. Cancelling less than 6 hours before forfeits it.'
    ],
    actions: [['book', 'Book']]
  });
  if (choice !== 'book') return;
  const { error } = await supabase.rpc('book_slots', {
    p_date: dateInput.value,
    p_items: selected.map(b => ({ machine_id: +b.dataset.machineId, slot_id: +b.dataset.timeslotId }))
  });
  if (error) toast(error.code === '23505' ? 'Someone just took one of those slots.' : error.message);
  else toast('Booking confirmed.', 'success');
  updateGrid();
});

const myBookings = () => supabase.from('bookings')
  .select('booking_date, time_slots(start_time, end_time)')
  .eq('booked_by', userId).eq('status', 'Booked');

async function cancelBooking() {
  const date = dateInput.value;
  const { data, error } = await myBookings().eq('booking_date', date);
  if (error || !data.length) return toast('Could not load your booking.');
  const start = Math.min(...data.map(b => new Date(`${date}T${b.time_slots.start_time}`)));
  if (start <= Date.now()) return toast('This booking has already started.', 'warn');
  const late = start - Date.now() < 6 * 3600000;
  const { choice } = await ask({
    title: late ? 'Late cancellation' : 'Cancel your booking?',
    lines: [`All your machines on ${date} will be released.`,
      late ? 'It starts in under 6 hours, so you cannot book again this week.' : 'You can book again this week.'],
    actions: [['yes', late ? 'Cancel and forfeit' : 'Cancel booking', 'danger']]
  });
  if (!choice) return;
  const res = await supabase.rpc('cancel_booking', { p_date: date });
  if (res.error) return toast(res.error.message);
  toast('Booking cancelled.', 'success');
  updateGrid();
}

async function nextBooking() {
  const { data, error } = await myBookings().gte('booking_date', daysFromNow(0));
  if (error) return toast('Could not load your bookings.');
  const next = data
    .filter(b => new Date(`${b.booking_date}T${b.time_slots.end_time}`) > new Date())
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date))[0];
  if (!next) return toast('You have no upcoming bookings.', 'warn');
  await setDate(next.booking_date);
  document.querySelector('.slot.mine')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('signOutBtn').addEventListener('click', async () => {
  try { await logout(); }
  catch (err) { console.error('Logout failed:', err); }
  finally { sessionStorage.clear(); window.location.replace('login.html'); }
});

async function init() {
  await enforceRemember();
  const { data } = await supabase.auth.getUser();
  if (!data?.user) return window.location.replace('login.html');
  userId = data.user.id;
  const navItem = (node, after) => { const li = el('li'); li.append(node); (after.closest('li') || after).after(li); return li; };
  const mineBtn = el('button', '', 'My booking');
  mineBtn.type = 'button';
  mineBtn.addEventListener('click', nextBooking);
  let last = navItem(mineBtn, $('dateBtn'));
  const { data: me } = await supabase.from('users').select('role').eq('id', userId).single();
  if (me?.role === 'Admin') {
    const link = el('a', '', 'Admin');
    link.href = 'admin.html';
    navItem(link, last);
  }

  const [m, t] = await Promise.all([
    supabase.from('machines').select('id, name, type').order('name'),
    supabase.from('time_slots').select('id, label').eq('active', true).order('display_order')
  ]);
  if (m.error || t.error) return toast('Could not load the timetable.');

  buildTable('washing-grid', 'washing-head', t.data, m.data.filter(x => x.type === 'Washer'));
  buildTable('dryer-grid', 'dryer-head', t.data, m.data.filter(x => x.type === 'Dryer'));

  // const legend = el('div', 'legend');
  // [['', 'Free'], ['selected', 'Selected'], ['mine', 'Yours'], ['booked', 'Taken'], ['broken', 'Fault']]
  //   .forEach(([c, label]) => { const s = el('span', '', label); s.prepend(el('i', c)); legend.append(s); });
  // legend.append(el('small', '', 'Tap a machine number to report a fault. Tap your booking to cancel it.'));
  // $('washing-grid').before(legend);

  const nav = document.querySelector('.navbar, nav, header');
  const setNavH = () => nav && document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
  setNavH();
  window.addEventListener('resize', setNavH);
  setDate(daysFromNow(0));
}
init();
