
// import { supabase } from '../../Server/supabase-client.js'

// document.getElementById('signup').addEventListener('submit', function(event) 
// {
//     event.preventDefault();  // Stop form from submitting normally
    
//     // Clear previous errors
//     clearErrors();
    
//     // Get form values
//     let name = document.getElementById('username').value.trim();
//     // let surname = document.getElementById('surname').value.trim();
//     let email = document.getElementById('email').value.trim();
//     let password = document.getElementById('password').value;
//     // let type = document.getElementById('type').value;
    
//     let isValid = true;
    
//     // Validate name
//     if(name === '') {
//         showError('nameError', 'Name is required');
//         isValid = false;
//     }
    
//     // Validate email
//     let emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//     if(email === '') {
//         showError('emailError', 'Email is required');
//         isValid = false;
//     } else if(!emailRegex.test(email)) {
//         showError('emailError', 'Please enter a valid email address');
//         isValid = false;
//     }
    
//     let hasUpper = /[A-Z]/.test(password);
//     let hasLower = /[a-z]/.test(password);
//     let hasDigit = /[0-9]/.test(password);
//     let hasSymbol = /[!@#$%^&*(),.?":{}|<>]/.test(password);
//     let isLongEnough = password.length > 8;
    
//     if(password === '') {
//         showError('passwordError', 'Password is required');
//         isValid = false;
//     } else if(!isLongEnough) {
//         showError('passwordError', 'Password must be longer than 8 characters');
//         isValid = false;
//     } else if(!hasUpper) {
//         showError('passwordError', 'Password must contain an uppercase letter');
//         isValid = false;
//     } else if(!hasLower) {
//         showError('passwordError', 'Password must contain a lowercase letter');
//         isValid = false;
//     } else if(!hasDigit) {
//         showError('passwordError', 'Password must contain at least one digit');
//         isValid = false;
//     } else if(!hasSymbol) {
//         showError('passwordError', 'Password must contain at least one symbol');
//         isValid = false;
//     }
    
//     if(isValid) {
//         submitToAPI(name, email, password);
//     }
// });

// function clearErrors() {
//     let errors = document.querySelectorAll('.error');
//     errors.forEach(error => error.innerHTML = '');
// }

// function showError(elementId, message) {
//     document.getElementById(elementId).innerHTML = message;
// }

// async function submitToAPI(username, email, password) 
// {
//     const {data, error} = await supabase.auth.signUp({
//         email: email,
//         password: password, 
//         options: {
//             data: {
//                 username: username
//             }
//         }
//     });

//     if (error) {
//     console.error('Signup failed:', error.message, error.status, error.code);
//     // Show the actual message to the user
//     alert(error.message);
//     return;
//   }

//   console.log('Signup succeeded:', data);
  
// }



import { supabase } from '../../Server/supabase-client.js'
import { emailRe, showAlert, clearAlert, setBusy, friendly, passwordProblem, initPasswordToggles, redirectIfSignedIn, setRemember } from './auth-ui.js'

const $ = id => document.getElementById(id);
const form = $('signup'), btn = form.querySelector('.submit-btn');
initPasswordToggles();
redirectIfSignedIn();

form.addEventListener('submit', async e => {
  e.preventDefault();
  document.querySelectorAll('.error').forEach(x => x.textContent = '');
  clearAlert();
  const username = $('username').value.trim(), email = $('email').value.trim(), password = $('password').value;
  const problems = {
    usernameError: username ? '' : 'Username is required',
    emailError: !email ? 'Email is required' : emailRe.test(email) ? '' : 'Please enter a valid email address',
    passwordError: passwordProblem(password)
  };
  Object.entries(problems).forEach(([id, msg]) => $(id).textContent = msg);
  if (Object.values(problems).some(Boolean)) return;

  setBusy(btn, true);
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { username } } });
  if (error) { setBusy(btn, false); return showAlert('error', friendly(error)); }
  if (data.user?.identities?.length === 0) { setBusy(btn, false); return showAlert('error', 'That email is already registered. Try logging in.'); }

  if (data.session) { // email confirmation is off: already signed in
    setRemember(true);
    sessionStorage.setItem('username', username);
    showAlert('success', 'Account created. Taking you to bookings…');
    window.location.replace('booking.html');
  } else {
    setBusy(btn, false);
    showAlert('info', 'Account created. Check your email to confirm it, then log in.');
  }
});
