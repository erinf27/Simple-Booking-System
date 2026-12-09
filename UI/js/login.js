
// import { supabase } from '../../Server/supabase-client.js'

// document.getElementById('login').addEventListener('submit', function(event) 
// {
//     event.preventDefault();  // Stop form from submitting normally
    
//     // Clear previous errors
//     clearErrors();
    
//     // Get form values
//     let email = document.getElementById('email').value.trim();
//     let password = document.getElementById('password').value;

//     let isValid = true;
    
//     // Validate email
//     let emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//     if(email === '') {
//         showError('emailError', 'Email is required');
//         isValid = false;
//     } else if(!emailRegex.test(email)) {
//         showError('emailError', 'Please enter a valid email address');
//         isValid = false;
//     }
    
//     if(password === '') {
//         showError('passwordError', 'Password is required');
//         isValid = false;
//     } 
    
//     if(isValid) {
//         submitToAPI(email, password);
//     }
// });

// function clearErrors() {
//     let errors = document.querySelectorAll('.error');
//     errors.forEach(error => error.innerHTML = '');
// }

// function showError(elementId, message) {
//     document.getElementById(elementId).innerHTML = message;
// }

// async function submitToAPI(email, password) {
//     const { data, error } = await supabase.auth.signInWithPassword
//     ({
//         email: email,
//         password: password
//     });


//     if (error) {
//         errorElement.textContent = error.message;
//     } else {
//     const { data: dataU, error: errorU } = await supabase
//         .from('users')
//         .select('*')
//         .eq('id', data.user.id);

//         console.log('Fetched user row:', dataU);

//     if (errorU || !dataU || dataU.length === 0) {
//         console.error('Could not read user row:', errorU?.message);
//         return;
//     }

//     sessionStorage.setItem("username", dataU[0].username);
//     window.location.href = "booking.html";
//         // if (errorU) {
//         // console.error('Error fetching user:', errorU.message);
//         // } else if (!dataU) {
//         // console.log('User not found');
//         // }
//         // sessionStorage.setItem("username", dataU[0].username);
//         // // const savedValue = sessionStorage.getItem("username");
//         // // console.log(savedValue);
//         // window.location.href = "booking.html";
//     }
// }

import { supabase } from '../../Server/supabase-client.js'
import { emailRe, showAlert, clearAlert, setBusy, friendly, initPasswordToggles, redirectIfSignedIn, setRemember } from './auth-ui.js'

const $ = id => document.getElementById(id);
const form = $('login'), btn = form.querySelector('.submit-btn');
initPasswordToggles();
redirectIfSignedIn();

const clear = () => { document.querySelectorAll('.error').forEach(e => e.textContent = ''); clearAlert(); };

form.addEventListener('submit', async e => {
  e.preventDefault();
  clear();
  const email = $('email').value.trim(), password = $('password').value;
  let ok = true;
  if (!emailRe.test(email)) { $('emailError').textContent = email ? 'Please enter a valid email address' : 'Email is required'; ok = false; }
  if (!password) { $('passwordError').textContent = 'Password is required'; ok = false; }
  if (!ok) return;

  setBusy(btn, true);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) { setBusy(btn, false); return showAlert('error', friendly(error)); }

  setRemember(form.elements.remember.checked);
  const { data: row } = await supabase.from('users').select('username').eq('id', data.user.id).maybeSingle();
  if (row) sessionStorage.setItem('username', row.username);
  showAlert('success', 'Signed in. Redirecting…');
  window.location.replace('booking.html');
});

document.querySelector('.forgot-link').addEventListener('click', async e => {
  e.preventDefault();
  clear();
  const email = $('email').value.trim();
  if (!emailRe.test(email)) { $('emailError').textContent = 'Enter your email here first'; return $('email').focus(); }
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL('reset.html', location.href).href });
  if (error) showAlert('error', friendly(error));
  else showAlert('success', `If an account exists for ${email}, a reset link is on its way.`);
});
