const activationForm = document.getElementById('activationForm');
const activationStatus = document.getElementById('activationStatus');
const activationToken = new URLSearchParams(window.location.hash.slice(1)).get('token');

activationForm.addEventListener('submit', async event => {
  event.preventDefault();
  const password = document.getElementById('password').value;
  const confirmation = document.getElementById('confirmPassword').value;
  if (!activationToken) {
    activationStatus.textContent = 'This activation link is missing its token. Request a new link from Admissions.';
    return;
  }
  if (password !== confirmation) {
    activationStatus.textContent = 'The passwords do not match.';
    return;
  }
  try {
    const response = await fetch(`${API}/auth/activate-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: activationToken, password }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'Account activation failed.');
    activationStatus.textContent = result.message;
    activationForm.hidden = true;
    window.history.replaceState(null, '', window.location.pathname);
  } catch (error) {
    activationStatus.textContent = error.message || 'Account activation failed. Request a new link from Admissions.';
  }
});
