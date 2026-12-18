document.addEventListener('DOMContentLoaded', () => {
  if (!requireRole(['SECURITY_ADMIN'], 'admin-login.html')) return;

  const form = document.getElementById('recoveryRequestForm');
  const requestsBody = document.getElementById('recoveryRequestsBody');
  const status = document.getElementById('recoveryStatus');

  document.getElementById('logoutButton').addEventListener('click', () => logout('admin-login.html'));
  document.getElementById('refreshRecoveryRequestsButton')
    .addEventListener('click', loadRecoveryRequests);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const formData = new FormData(form);
    const targetUserId = String(formData.get('targetUserId') || '').trim();
    const reason = String(formData.get('reason') || '').trim();
    const ticketReference = String(formData.get('ticketReference') || '').trim();
    if (!/^[1-9]\d*$/.test(targetUserId) || reason.length < 20 || !ticketReference) {
      setStatus('Enter a valid user ID, ticket reference, and reason of at least 20 characters.', 'error');
      return;
    }

    try {
      await apiFetch('/security/mfa-recovery/requests', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: Number(targetUserId), ticketReference, reason }),
      });
      form.reset();
      setStatus('Recovery request recorded. A different Security Administrator must verify the ticket and approve it.', 'success');
      await loadRecoveryRequests();
    } catch (error) {
      setStatus(error.message || 'Unable to submit the recovery request.', 'error');
    }
  });

  requestsBody.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const requestId = button.dataset.requestId;
    const action = button.dataset.action;
    const notePrompt = action === 'approve'
      ? 'Confirm the independent identity check and ticket review. Enter at least 20 characters; do not include passwords, TOTP seeds, or recovery codes:'
      : 'Reason for rejecting this request (at least 20 characters):';
    const reviewNote = prompt(notePrompt);
    if (reviewNote === null) return;
    if (reviewNote.trim().length < 20) {
      setStatus('A review note of at least 20 characters is required.', 'error');
      return;
    }
    if (action === 'approve' && !confirm('Approve MFA reset? The target will be signed out everywhere and must enroll MFA again.')) {
      return;
    }

    try {
      await apiFetch(`/security/mfa-recovery/requests/${encodeURIComponent(requestId)}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote: reviewNote.trim() }),
      });
      setStatus(action === 'approve'
        ? 'MFA recovery approved, audited, and all target sessions revoked.'
        : 'MFA recovery request rejected and audited.', 'success');
      await loadRecoveryRequests();
    } catch (error) {
      setStatus(error.message || 'Unable to resolve the recovery request.', 'error');
    }
  });

  function setStatus(message, kind) {
    status.textContent = message;
    status.className = kind ? `teacher-status ${kind}` : 'teacher-status';
  }

  async function loadRecoveryRequests() {
    requestsBody.innerHTML = '<tr><td colspan="5">Loading recovery requests...</td></tr>';
    try {
      const requests = await apiGet('/security/mfa-recovery/requests');
      if (!Array.isArray(requests)) throw new Error('The server returned invalid recovery request data.');
      if (!requests.length) {
        requestsBody.innerHTML = '<tr><td colspan="5">No recovery requests recorded.</td></tr>';
        return;
      }

      const currentUsername = String(getUsername() || '').toLocaleLowerCase();
      requestsBody.innerHTML = requests.map(request => {
        const identity = `${escapeHtml(request.targetUsername)} (#${escapeHtml(request.targetUserId)})`;
        const reason = `${escapeHtml(request.ticketReference)}<br><small>${escapeHtml(request.reason)}</small>`;
        const review = request.reviewNote
          ? `${escapeHtml(request.status)}<br><small>${escapeHtml(request.reviewNote)}</small>`
          : escapeHtml(request.status);
        const ownRequest = String(request.proposedBy || '').toLocaleLowerCase() === currentUsername;
        const controls = request.status !== 'PENDING'
          ? '<span class="muted">Resolved</span>'
          : ownRequest
            ? '<span class="muted">Awaiting another Security Administrator</span>'
            : `<button class="btn-small" type="button" data-action="approve" data-request-id="${escapeHtml(request.id)}">Approve</button> <button class="btn-small" type="button" data-action="reject" data-request-id="${escapeHtml(request.id)}">Reject</button>`;
        return `<tr><td>${identity}<br><small>${escapeHtml(request.targetRole)}</small></td><td>${reason}</td><td>${escapeHtml(request.proposedBy)}<br><small>${escapeHtml(request.proposedAt || '')}</small></td><td>${review}</td><td>${controls}</td></tr>`;
      }).join('');
    } catch (error) {
      requestsBody.innerHTML = `<tr><td colspan="5">${escapeHtml(error.message || 'Unable to load recovery requests.')}</td></tr>`;
    }
  }

  loadRecoveryRequests();
});
