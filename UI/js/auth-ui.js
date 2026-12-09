import { supabase } from '../../Server/supabase-client.js'

const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/></svg>';

export const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function showAlert(type, text) {
  const box = document.getElementById('message');
  const a = document.createElement('div');
  a.className = `alert ${type}`;
  a.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const icon = document.createElement('b');
  icon.textContent = { error: '!', success: '✓', info: 'i' }[type];
  const msg = document.createElement('span');
  msg.textContent = text; // never HTML
  a.append(icon, msg);
  box.replaceChildren(a);
  a.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
export const clearAlert = () => document.getElementById('message').replaceChildren();

export function setBusy(btn, busy) {
  btn.disabled = busy;
  btn.dataset.label ??= btn.textContent.trim();
  btn.textContent = busy ? 'please wait…' : btn.dataset.label;
}

export function friendly(error) {
  const m = (error.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox.';
  if (m.includes('already registered') || m.includes('database error saving'))
    return 'That email or username is already taken.';
  if (m.includes('rate limit') || error.status === 429) return 'Too many attempts. Please wait a few minutes.';
  if (m.includes('fetch') || m.includes('network')) return 'Network problem. Check your connection and try again.';
  return error.message || 'Something went wrong. Please try again.';
}

export function passwordProblem(pw) {
  if (!pw) return 'Password is required';
  if (pw.length <= 8) return 'Password must be longer than 8 characters';
  if (!/[A-Z]/.test(pw)) return 'Password must contain an uppercase letter';
  if (!/[a-z]/.test(pw)) return 'Password must contain a lowercase letter';
  if (!/[0-9]/.test(pw)) return 'Password must contain at least one digit';
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(pw)) return 'Password must contain at least one symbol';
  return '';
}

// Wraps every password input and adds a show/hide eye button
export function initPasswordToggles() {
  document.querySelectorAll('input[type="password"]').forEach(input => {
    const wrap = document.createElement('div');
    wrap.className = 'password-wrap';
    input.before(wrap);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'eye';
    btn.innerHTML = EYE;
    btn.setAttribute('aria-label', 'Show password');
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = show ? EYE_OFF : EYE;
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    wrap.append(input, btn);
  });
}

// Remember me: Supabase keeps the session in localStorage, so users stay signed in until they log out.
// If "remember me" is off, the session ends when the browser closes.
export function setRemember(on) {
  if (on) localStorage.removeItem('rememberMe');
  else { localStorage.setItem('rememberMe', '0'); sessionStorage.setItem('session-alive', '1'); }
}
export async function enforceRemember() {
  if (localStorage.getItem('rememberMe') === '0' && !sessionStorage.getItem('session-alive')) {
    await supabase.auth.signOut();
    localStorage.removeItem('rememberMe');
  }
}
export async function redirectIfSignedIn() {
  await enforceRemember();
  const { data } = await supabase.auth.getSession();
  if (data.session) window.location.replace('booking.html');
}
