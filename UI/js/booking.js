import { supabase } from '../../Server/supabase-client.js';
import { logout } from '../../Server/app.js';

const $ = id => document.getElementById(id);

const modal     = $('popupDate');
const dateInput = $('bookDate');
const submitBtn = $('submitBtn');

const MAX = 3;

let machines = [];
let userId   = null;
let loadId   = 0;

function el(tag, className = '', text = '') {
    const e = document.createElement(tag);
    e.className = className;
    e.textContent = text;
    return e;
}

const toasts = el('div', 'toasts');
toasts.setAttribute('aria-live', 'polite');
document.body.append(toasts);

function toast(message, type = 'error') {
    const t = el('div', `toast ${type}`, message);
    toasts.append(t);
    setTimeout(() => t.remove(), 4500);
}

function ask({ title, lines = [], placeholder, actions }) {
    const d = el('dialog', 'ask');
    const form = el('form');
    form.method = 'dialog';

    form.append(el('h2', '', title));
    form.append(...lines.map(l => el('p', '', l)));

    const note = el('textarea');
    if (placeholder) {
        Object.assign(note, { placeholder, maxLength: 200, rows: 3 });
        form.append(note);
    }

    [...actions, ['', 'Close', 'quiet']].forEach(([value, label, style]) => {
        const b = el('button', `action ${style || ''}`, label);
        b.value = value;
        form.append(b);
    });

    d.append(form);
    document.body.append(d);
    d.showModal();

    return new Promise(resolve => {
        d.addEventListener('close', () => {
            resolve({ choice: d.returnValue, note: note.value.trim() });
            d.remove();
        });
    });
}

const formatDate = d =>
    [d.getFullYear(), d.getMonth() + 1, d.getDate()]
        .map(n => String(n).padStart(2, '0'))
        .join('-');

const daysFromNow = n => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return formatDate(d);
};

function setDate(value) {
    if (!value) return;
    dateInput.value = value;

    $('currentDateDisplay').textContent =
        value === daysFromNow(0) ? 'Today' :
        value === daysFromNow(1) ? 'Tomorrow' :
        new Date(value + 'T00:00:00').toLocaleDateString('en-US', {
            month: 'short', day: 'numeric'
        });

    document.querySelectorAll('.slot.selected')
        .forEach(b => b.classList.remove('selected'));

    updateGrid();
}

dateInput.min = daysFromNow(0);

$('dateBtn').addEventListener('click', () => modal.showModal());
$('closeBtn').addEventListener('click', () => modal.close());
dateInput.addEventListener('change', () => setDate(dateInput.value));

document.querySelectorAll('.shortcut-btn').forEach(b =>
    b.addEventListener('click', () =>
        setDate(daysFromNow(Number(b.dataset.offset)))));

function buildTable(tableId, headId, timeslots, list) {
    const head = $(headId);
    const tbody = document.querySelector(`#${tableId} tbody`);

    head.querySelectorAll('th:not(:first-child)').forEach(th => th.remove());
    tbody.innerHTML = '';

    list.forEach(m => {
        const th = el('th');
        const b = el('button', 'machine');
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
            const td = el('td');
            const b = el('button', 'slot');
            b.type = 'button';
            Object.assign(b.dataset, {
                timeslotId: slot.id,
                machineId:  m.id,
                type:       m.type,
            });
            b.setAttribute('aria-label', `${m.name} at ${slot.label}`);
            b.addEventListener('click', () => b.classList.toggle('selected'));
            td.append(b);
            tr.append(td);
        });

        tbody.append(tr);
    });
}

const isLocked = m =>
    m.is_locked && (!m.locked_until || new Date(m.locked_until) > new Date());

async function updateGrid() {
    const request = ++loadId;

    const [mRes, bRes] = await Promise.all([
        supabase.from('machines').select('*').order('name'),
        supabase.from('bookings')
            .select('machine_id, slot_id, booked_by')
            .eq('booking_date', dateInput.value)
            .eq('status', 'Booked'),
    ]);

    if (request !== loadId) return;

    if (mRes.error || bRes.error) {
        return toast('Could not load bookings. Refresh to try again.');
    }

    machines = mRes.data;

    machines.forEach(m => {
        const head = document.querySelector(
            `.machine[data-machine-id="${m.id}"]`);
        if (!head) return;

        const locked = isLocked(m);
        const state  = locked ? 'locked' : m.is_broken ? 'broken' : '';

        head.textContent =
            (m.name.match(/\d+$/)?.[0] ?? m.name) +
            (locked ? ' 🔒' : m.is_broken ? ' ⚠' : '');

        head.className = `machine ${state}`;
        head.title =
            `${m.name}: ` +
            (locked ? m.locked_reason || 'locked'
                    : m.is_broken ? m.broken_note || 'reported broken'
                    : 'tap to report a fault');

        document.querySelectorAll(
            `.slot[data-machine-id="${m.id}"]`
        ).forEach(b => {
            const booking = bRes.data.find(
                x => x.machine_id == m.id && x.slot_id == b.dataset.timeslotId);

            const keep = b.classList.contains('selected') && !booking && !locked;
            const mine = booking?.booked_by === userId;

            b.className = [
                'slot',
                state,
                booking ? (mine ? 'mine' : 'booked') : '',
                keep ? 'selected' : '',
            ].filter(Boolean).join(' ');

            b.disabled = Boolean(booking) || locked;
        });
    });
}

async function reportMachine(id) {
    const m = machines.find(x => x.id === id);
    if (!m) return;

    if (isLocked(m)) {
        return toast(
            `${m.name} is locked by an admin. ${m.locked_reason || ''}`,
            'warn');
    }

    const { choice, note } = await ask(
        m.is_broken
            ? {
                title: `${m.name} is reported broken`,
                lines: [
                    m.broken_note || 'No details given.',
                    `Reported ${new Date(m.broken_since).toLocaleString()}. ` +
                    `Reports: ${m.broken_report_count}`,
                ],
                placeholder: 'Add details (optional)',
                actions: [
                    ['broken', 'Still broken', 'danger'],
                    ['fixed',  'It works now'],
                ],
            }
            : {
                title: `Report ${m.name}`,
                lines: ['Everyone will see this warning.'],
                placeholder: 'What is wrong? (optional)',
                actions: [
                    ['broken', 'Report as broken', 'danger'],
                ],
            }
    );

    if (!choice) return;

    const { error } = await supabase.rpc('report_machine', {
        p_machine_id: id,
        p_is_broken:  choice === 'broken',
        p_note:       note || null,
    });

    if (error) return toast(error.message);

    toast(
        choice === 'broken' ? 'Fault reported. Thanks!' : 'Marked as working.',
        'success');

    updateGrid();
}

submitBtn.addEventListener('click', async () => {
    const selected = [...document.querySelectorAll('.slot.selected')];
    if (!selected.length) {
        return toast('Tap at least one free slot first.', 'warn');
    }

    for (const type of ['Washer', 'Dryer']) {
        if (!selected.some(b => b.dataset.type === type)) continue;

        const all = [...document.querySelectorAll(
            `.slot.selected[data-type="${type}"], .slot.mine[data-type="${type}"]`
        )];
        const name = type.toLowerCase() + 's';

        if (all.length > MAX) {
            return toast(`You can book up to ${MAX} ${name} per day.`);
        }

        if (new Set(all.map(b => b.dataset.timeslotId)).size > 1) {
            return toast(`All your ${name} must be in the same time slot.`);
        }
    }

    submitBtn.disabled = true;
    try {
        const faulty = machines.filter(
            m => m.is_broken &&
                 selected.some(b => b.dataset.machineId == m.id));

        if (faulty.length) {
            const { choice } = await ask({
                title: 'Reported faults',
                lines: faulty.map(m =>
                    `${m.name}: ${m.broken_note || 'reported broken'}`),
                actions: [['book', 'Book anyway']],
            });
            if (choice !== 'book') return;
        }

        const { error } = await supabase.from('bookings').insert(
            selected.map(b => ({
                machine_id:   b.dataset.machineId,
                slot_id:      b.dataset.timeslotId,
                booked_by:    userId,
                booking_date: dateInput.value,
            }))
        );

        if (error) {
            toast(
                error.code === '23505'
                    ? 'Someone just took one of those slots. Pick another.'
                    : 'Booking failed. Please try again.');
        } else {
            toast('Booking confirmed.', 'success');
        }

        await updateGrid();
    } finally {
        submitBtn.disabled = false;
    }
});

$('signOutBtn').addEventListener('click', async () => {
    try {
        await logout();
    } catch (err) {
        console.error('Logout failed:', err);
    } finally {
        sessionStorage.clear();
        window.location.replace('login.html');
    }
});

async function init() {
    const { data } = await supabase.auth.getUser();
    if (!data?.user) {
        return window.location.replace('login.html');
    }
    userId = data.user.id;

    const [m, t] = await Promise.all([
        supabase.from('machines').select('id, name, type').order('name'),
        supabase.from('time_slots').select('id, label')
            .eq('active', true).order('display_order'),
    ]);

    if (m.error || t.error) {
        return toast('Could not load the timetable.');
    }

    buildTable(
        'washing-grid', 'washing-head',
        t.data, m.data.filter(x => x.type === 'Washer'));
    buildTable(
        'dryer-grid', 'dryer-head',
        t.data, m.data.filter(x => x.type === 'Dryer'));

    const legend = el('div', 'legend');
    [
        ['',         'Free'],
        ['selected', 'Selected'],
        ['mine',     'Yours'],
        ['booked',   'Taken'],
        ['broken',   'Fault'],
    ].forEach(([c, label]) => {
        const s = el('span', '', label);
        s.prepend(el('i', c));
        legend.append(s);
    });
    legend.append(el('small', '', 'Tap a machine number to report a fault.'));
    $('washing-grid').before(legend);

    const nav = document.querySelector('nav, header');
    if (nav) {
        document.documentElement.style.setProperty(
            '--nav-h', `${nav.offsetHeight}px`);
    }

    setDate(daysFromNow(0));
}

init();