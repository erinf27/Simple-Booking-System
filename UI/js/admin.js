import { supabase } from '../../Server/supabase-client.js'
import { el, toast, ask } from './ui.js'

const $ = id => document.getElementById(id);
const label = t => t.replace('_', ' ');
const age = since => {
  const h = Math.floor((Date.now() - new Date(since)) / 3600000);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d ${h % 24}h`;
};
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });

function bars(id, rows) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  $(id).replaceChildren(...rows.sort((a, b) => b[1] - a[1]).map(([name, n]) => {
    const row = el('div', 'bar'), fill = el('i');
    fill.style.width = `${n / max * 100}%`;
    const track = el('div');
    track.append(fill);
    row.append(el('span', '', name), track, el('b', '', n));
    return row;
  }));
}

async function toggleLock(m) {
  const lock = !m.is_locked;
  let lines = ['People will be able to book it again.'];
  if (lock) {
    const { data, error } = await supabase.from('bookings').select('booked_by')
      .eq('machine_id', m.id).eq('booking_date', today()).eq('status', 'Booked');
    if (error) return toast(error.message);
    const users = new Set(data.map(b => b.booked_by)).size;
    lines = [`Today: ${data.length} booking(s) from ${users} user(s) will be cancelled. They keep their weekly booking.`];
  }
  const { choice, note } = await ask({
    title: `${lock ? 'Lock' : 'Unlock'} ${m.name}?`, lines,
    placeholder: lock ? 'Reason, e.g. waiting for a part' : undefined,
    actions: [['yes', lock ? 'Lock machine' : 'Unlock machine', lock ? 'danger' : '']]
  });
  if (choice) run('admin_set_lock', { p_machine_id: m.id, p_lock: lock, p_reason: note || null });
}

async function run(fn, args) {
  const { error } = await supabase.rpc(fn, args);
  if (error) return toast(error.message);
  toast('Saved.', 'success');
  load();
}

function card(m) {
  const state = m.is_locked ? 'Locked' : m.is_broken ? 'Broken' : 'Working';
  const urgent = m.is_broken && Date.now() - new Date(m.broken_since) > 48 * 3600000;
  const c = el('article', `card ${state.toLowerCase()} ${urgent ? 'urgent' : ''}`);
  c.append(el('h2', '', m.name), el('strong', '', state));
  if (m.is_locked) c.append(el('p', '', m.locked_reason || 'No reason given'));
  if (m.is_broken) c.append(el('p', '', `${m.broken_note || 'No details'}. Broken for ${age(m.broken_since)}, ${m.broken_report_count} report(s).`));
  const button = (text, fn) => { const b = el('button', 'action', text); b.addEventListener('click', fn); c.append(b); };
  button(m.is_locked ? 'Unlock' : 'Lock', () => toggleLock(m));
  if (m.is_broken) button('Mark fixed', () => run('report_machine', { p_machine_id: m.id, p_is_broken: false }));
  return c;
}

async function load() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [m, l] = await Promise.all([
    supabase.from('machines').select('*').order('name'),
    supabase.from('machine_status_log').select('machine_id, log_type, note, changed_at')
      .gte('changed_at', since).order('changed_at', { ascending: false })
  ]);
  if (m.error || l.error) return toast('Could not load admin data.');

  // broken first (oldest fault at the top), then locked, then working
  const rank = x => x.is_broken ? 0 : x.is_locked ? 1 : 2;
  const list = [...m.data].sort((a, b) => rank(a) - rank(b) || new Date(a.broken_since) - new Date(b.broken_since));
  $('summary').textContent = `${list.filter(x => x.is_broken).length} broken, ${list.filter(x => x.is_locked).length} locked, ${list.length} machines.`;
  $('cards').replaceChildren(...list.map(card));

  bars('ranking', m.data.map(x => [x.name, l.data.filter(r => r.machine_id === x.id && r.log_type === 'broken_reported').length]));
  bars('types', ['broken_reported', 'broken_confirmed', 'fixed_reported', 'admin_locked', 'admin_unlocked']
    .map(t => [label(t), l.data.filter(r => r.log_type === t).length]));
  $('recent').replaceChildren(...l.data.slice(0, 10).map(r => el('p', '',
    `${new Date(r.changed_at).toLocaleString()}: ${m.data.find(x => x.id === r.machine_id)?.name}, ${label(r.log_type)}. ${r.note || ''}`)));
}

const { data: auth } = await supabase.auth.getUser();
const { data: me } = auth?.user
  ? await supabase.from('users').select('role').eq('id', auth.user.id).single() : {};
if (me?.role === 'Admin') load();
else window.location.replace('booking.html');
