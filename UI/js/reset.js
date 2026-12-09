import { supabase } from '../../Server/supabase-client.js'
import { showAlert, clearAlert, setBusy, friendly, passwordProblem, initPasswordToggles } from './auth-ui.js'

const form = document.getElementById('reset'), btn = form.querySelector('.submit-btn');
initPasswordToggles();
const { data } = await supabase.auth.getSession();
if (!data.session) { form.hidden = true; showAlert('error', 'This reset link is invalid or has expired. Request a new one from the login page.'); }

form.addEventListener('submit', async e => {
  e.preventDefault();
  clearAlert();
  const pw = document.getElementById('password').value, problem = passwordProblem(pw);
  document.getElementById('passwordError').textContent = problem;
  if (problem) return;
  setBusy(btn, true);
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) { setBusy(btn, false); return showAlert('error', friendly(error)); }
  showAlert('success', 'Password updated. Taking you to bookings…');
  setTimeout(() => window.location.replace('booking.html'), 1200);
});
