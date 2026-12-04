(() => {
  const host = document.getElementById('roleSwitcher');
  if (!host) return;

  const roleLabels = {
    ADMIN: 'System Administrator',
    TEACHER: 'Lecturer',
    STUDENT: 'Student',
    ACADEMIC_REGISTRAR: 'Academic Registrar',
    BURSAR: 'Bursar / Finance Officer',
    HOD: 'Head of Department',
    ADMISSIONS_OFFICER: 'Admissions Officer',
    EXAMINATION_OFFICER: 'Examination Officer',
  };
  const rolePages = {
    ADMIN: '/admin-dashboard.html',
    TEACHER: '/teacher-dashboard.html',
    STUDENT: '/dashboard.html',
    ACADEMIC_REGISTRAR: '/operations.html',
    BURSAR: '/operations.html',
    HOD: '/operations.html',
    ADMISSIONS_OFFICER: '/operations.html',
    EXAMINATION_OFFICER: '/operations.html',
  };
  const assignmentKey = 'mitActiveRoleAssignmentId';
  const status = document.createElement('span');
  status.className = 'role-switcher-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  function assignmentLabel(assignment) {
    const role = roleLabels[assignment.role] || assignment.label || assignment.role;
    if (assignment.scopeType === 'GLOBAL') return `${role} (Global)`;
    return assignment.scopeType && assignment.scopeId
      ? `${role} (${assignment.scopeType.toLowerCase()} ${assignment.scopeId})`
      : role;
  }

  function render(assignments, authorities) {
    const activeId = localStorage.getItem(assignmentKey);
    const scopeType = authorities.find(value => value.startsWith('SCOPE_TYPE_'))?.slice(11);
    const scopeId = authorities.find(value => value.startsWith('SCOPE_ID_'))?.slice(9);
    const activeAssignment = assignments.find(item => String(item.id) === activeId)
      || assignments.find(item => item.role === getRole()
        && item.scopeType === scopeType
        && String(item.scopeId) === scopeId);
    if (activeAssignment && activeId !== String(activeAssignment.id)) {
      localStorage.setItem(assignmentKey, String(activeAssignment.id));
    } else if (!activeAssignment && assignments.length === 1) {
      localStorage.setItem(assignmentKey, String(assignments[0].id));
    }

    host.replaceChildren();
    status.textContent = '';
    if (assignments.length < 2) {
      host.hidden = true;
      return;
    }

    const label = document.createElement('label');
    label.className = 'role-switcher-label';
    label.htmlFor = 'activeRoleAssignment';
    label.textContent = 'Working as';
    const select = document.createElement('select');
    select.id = 'activeRoleAssignment';
    select.setAttribute('aria-label', 'Switch active role assignment');
    assignments.forEach(assignment => {
      const option = document.createElement('option');
      option.value = String(assignment.id);
      option.textContent = assignmentLabel(assignment);
      option.selected = activeAssignment
        ? String(activeAssignment.id) === option.value
        : assignment.role === getRole();
      select.append(option);
    });
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'role-switcher-button';
    button.textContent = 'Switch';
    button.addEventListener('click', async () => {
      if (button.disabled || select.value === localStorage.getItem(assignmentKey)) return;
      button.disabled = true;
      status.textContent = 'Switching role…';
      try {
        const response = await apiFetch('/auth/switch-role', {
          method: 'POST',
          body: JSON.stringify({ roleAssignmentId: Number(select.value) }),
        });
        const session = await response.json();
        if (!rolePages[session.role] || !session.activeRoleAssignmentId) {
          throw new Error('The server returned an invalid active role.');
        }
        setSession(session.role, session.username, session.passwordChangeRequired,
          session.activeRoleAssignmentId);
        window.location.assign(session.passwordChangeRequired
          ? '/force-password-change.html'
          : rolePages[session.role]);
      } catch (error) {
        status.textContent = error.message.includes('MFA')
          ? 'Role switching requires a fresh sign-in to verify MFA.'
          : `Role switch failed: ${error.message}`;
        button.disabled = false;
        select.value = localStorage.getItem(assignmentKey) || select.value;
      }
    });
    host.append(label, select, button, status);
    host.hidden = false;
  }

  Promise.all([apiGet('/auth/role-assignments'), apiGet('/auth/authorities')])
    .then(([assignments, authorities]) => {
      if (!Array.isArray(assignments) || !Array.isArray(authorities)
          || assignments.some(item => !item || item.id == null || typeof item.role !== 'string')) {
        throw new Error('The server returned invalid role-assignment data.');
      }
      render(assignments, authorities);
    })
    .catch(error => {
      host.hidden = false;
      status.textContent = `Role assignments could not be loaded: ${error.message}`;
      host.append(status);
    });
})();
