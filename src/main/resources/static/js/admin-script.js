// API, apiGet(), apiFetch(), requireRole(), logout(), escapeHtml() all come from
// auth.js, loaded before this file.

let currentTeachers = []; // cached for the "assign teacher" dropdown on Create Course
let pendingAdminInputResolver = null;
let adminToastTimer;
let systemStatusRefreshing = false;
let isSystemAdministrator = false;
let selectedRoleAssignmentUserId = null;
let pendingRoleAssignmentRequests = [];
const OPERATIONAL_ASSIGNMENT_ROLES = {
  ACADEMIC_REGISTRAR: 'Academic Registrar',
  BURSAR: 'Bursar / Finance Officer',
  HOD: 'Head of Department',
  ADMISSIONS_OFFICER: 'Admissions Officer',
  EXAMINATION_OFFICER: 'Examination Officer',
};
const PROVISIONABLE_ACCOUNT_ROLES = {
  ...OPERATIONAL_ASSIGNMENT_ROLES,
};
const ROLE_ASSIGNMENT_LABELS = {
  ...OPERATIONAL_ASSIGNMENT_ROLES,
  SECURITY_ADMIN: 'Security Administrator',
};

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', function() {
  if (!requireRole(['ADMIN'], 'admin-login.html')) return;
  isSystemAdministrator = String(getRole() || '').toUpperCase() === 'ADMIN';
  document.getElementById('adminRole').textContent = isSystemAdministrator
    ? 'System Administrator'
    : 'Administrator';
  setupNavigation();
  setupAdminFilters();
  setupHeaderDropdowns();
  document.getElementById('refreshSystemStatusButton')?.addEventListener('click', refreshSystemStatus);
  document.getElementById('hrStaffForm')?.addEventListener('submit', createHrStaffRecord);
  document.getElementById('adminLeaveForm')?.addEventListener('submit', submitAdminLeaveRequest);
  document.getElementById('roleAssignmentRole')?.addEventListener('change', updateRoleAssignmentScopeFields);
  document.getElementById('newOperationalRole')?.addEventListener('change', updateOperationalAccountScopeFields);
  updateOperationalAccountScopeFields();
  if (isSystemAdministrator) {
    configureSystemAdministratorDashboard();
    loadSystemAdministratorDashboard();
    loadUsers();
  } else {
    loadDashboard();
    loadAdminAttendance();
    loadAdminNotifications();
  }
});

function configureSystemAdministratorDashboard() {
  const allowedModules = new Set(['dashboard', 'review-center', 'users', 'settings']);
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    const moduleName = item.dataset.module;
    if (!moduleName || !allowedModules.has(moduleName)) item.hidden = true;
  });
  document.querySelectorAll('.module').forEach(module => {
    module.hidden = !allowedModules.has(module.id.replace(/Module$/, ''));
  });

  const dashboard = document.getElementById('dashboardModule');
  if (dashboard) {
    const heading = dashboard.querySelector('.module-header h2');
    if (heading) heading.textContent = 'System Status';
    const publishButton = dashboard.querySelector('.module-header button');
    if (publishButton) publishButton.hidden = true;
    const businessStats = dashboard.querySelector('.stats-grid');
    if (businessStats) businessStats.hidden = true;
    dashboard.querySelectorAll('.dashboard-grid > .card').forEach(card => {
      const title = card.querySelector('h3')?.textContent.trim();
      card.hidden = ![
        'System Status',
        'Email Delivery Activity',
        'Security and Configuration Events',
      ].includes(title);
    });
  }

  document.querySelectorAll('#settingsModule .settings-card').forEach(card => {
    const title = card.querySelector('h3')?.textContent.trim();
    card.hidden = title !== 'Email Configuration';
  });

  document.querySelectorAll('.sidebar-nav > a[href]:not([data-module])').forEach(item => {
    item.hidden = true;
  });
  const subtitle = document.getElementById('pageSubtitle');
  if (subtitle) subtitle.textContent = 'Infrastructure health, account provisioning, and audited system events';
}

async function loadSystemAdministratorDashboard() {
  await Promise.all([
    refreshSystemStatus(),
    loadSystemEmailDeliveries(),
    loadSystemAuditEvents(),
    loadAdminReviewCenter(),
  ]);
}

async function loadSystemEmailDeliveries() {
  try {
    renderEmailDeliveryActivity(await apiGet('/admin/system/email-deliveries'));
  } catch (error) {
    renderEmailDeliveryActivity(null);
    console.error('Failed to load system email delivery metadata', error);
  }
}

async function loadSystemAuditEvents() {
  const container = document.getElementById('systemAuditActivity');
  if (!container) return;
  try {
    const events = await apiGet('/portal/admin/audit');
    container.innerHTML = events.length ? `<ul class="task-list">${events.map(event => `
      <li class="task-item">
        <div class="task-info">
          <p class="task-title">${escapeHtml(event.action)}</p>
          <p>Actor #${Number(event.actorUserId || 0)} · ${escapeHtml(event.createdAt || '')}</p>
        </div>
      </li>`).join('')}</ul>` : '<p>No recent security or configuration events.</p>';
  } catch (error) {
    container.textContent = error.message || 'System audit events could not be loaded.';
  }
}

function showAdminToast(message, type = 'info') {
  const toast = document.getElementById('adminToast');
  if (!toast) {
    throw new Error('The admin notification region is unavailable.');
  }

  clearTimeout(adminToastTimer);
  toast.textContent = message;
  toast.dataset.type = type;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  toast.hidden = false;
  toast.classList.add('visible');
  adminToastTimer = window.setTimeout(() => {
    toast.classList.remove('visible');
    toast.hidden = true;
  }, 6000);
}

function setupHeaderDropdowns() {
  document.getElementById('notificationBtn')?.addEventListener('click', function() {
    toggleNotifications();
  });

  document.getElementById('themeBtn')?.addEventListener('click', function() {
    toggleDropdown('theme');
  });

  document.getElementById('profileBtn')?.addEventListener('click', function() {
    toggleProfile();
  });

  document.addEventListener('click', function(event) {
    if (!event.target.closest('.dropdown')) {
      document.querySelectorAll('.dropdown.active').forEach(dropdown => {
        dropdown.classList.remove('active');
      });
    }
  });
}

async function saveProgramAwardType(programId) {
  const awardType = document.getElementById(`program-award-type-${programId}`)?.value;
  if (!awardType) {
    setAdminStatus('programStatus', 'Select Bachelor or Diploma before saving the award type.', 'error');
    return;
  }
  try {
    const response = await apiFetch(`/admin/institution/programs/${programId}/award-type`, {
      method: 'PUT',
      body: JSON.stringify({ awardType }),
    });
    const program = await response.json();
    setAdminStatus('programStatus', `Award type saved for ${program.name}.`, 'success');
  } catch (err) {
    setAdminStatus('programStatus', err.message || 'Unable to save award type.', 'error');
  }
}

function toggleDropdown(type) {
  const button = document.getElementById(`${type}Btn`);
  const dropdown = button?.closest('.dropdown');
  if (!dropdown) return;

  dropdown.classList.toggle('active');
  document.querySelectorAll('.dropdown.active').forEach(other => {
    if (other !== dropdown) other.classList.remove('active');
  });
}

async function loadAdminNotifications() {
  try {
    const notifications = await apiGet('/notifications');
    const list = document.getElementById('adminNotificationList');
    if (list) list.innerHTML = notifications.length ? notifications.slice(0, 10).map(item => `<button type="button" class="admin-notification-item ${item.read ? '' : 'unread'}" data-csp-action="markAdminNotificationRead" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(item.id),{"$mitCspArg":"element"}]))}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.message)}</span></button>`).join('') : '<p>No notifications yet.</p>';
    const badge = document.getElementById('adminNotificationBadge');
    if (badge) {
      const unread = notifications.filter(item => !item.read).length;
      badge.textContent = unread;
      badge.hidden = unread === 0;
    }
  } catch (err) { console.error('Failed to load notifications', err); }
}

function toggleNotifications() {
  toggleDropdown('notification');
}

async function markAdminNotificationRead(id, element) {
  await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
  element.classList.remove('unread');
  loadAdminNotifications();
}

async function markAllAdminNotificationsRead() {
  await apiFetch('/notifications/read-all', { method: 'PATCH' });
  loadAdminNotifications();
}

// ===== LOGOUT =====
function adminLogout() {
  if (confirm('Are you sure you want to logout?')) {
    logout('admin-login.html');
  }
}

async function loadAdminAttendance() {
  const tbody = document.querySelector('#adminAttendanceTable tbody');
  if (!tbody) return;
  try {
    const records = await apiGet('/admin/attendance');
    const sortedRecords = records.slice().sort((left, right) =>
      String(right.date || '').localeCompare(String(left.date || ''))
      || Number(right.id || 0) - Number(left.id || 0));
    tbody.innerHTML = sortedRecords.length ? sortedRecords.map(record => {
      const startTime = record.classStartTime ? String(record.classStartTime).slice(0, 5) : null;
      const endTime = record.classEndTime ? String(record.classEndTime).slice(0, 5) : null;
      const time = startTime && endTime ? `${startTime} - ${endTime}` : startTime || endTime || '—';
      const status = record.late ? '⏱ Late' : record.present ? '✓ Present' : '✕ Absent';
      return `<tr><td>${escapeHtml(record.studentName || record.studentId)}</td><td>${escapeHtml(record.courseName)}</td><td>${escapeHtml(record.date)}</td><td>${escapeHtml(time)}</td><td><span class="badge ${record.present || record.late ? 'success' : 'danger'}">${status}</span></td><td>${escapeHtml(record.remarks || '—')}</td></tr>`;
    }).join('') : '<tr><td colspan="6">No approved attendance records yet.</td></tr>';
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message || 'Unable to load attendance records.')}</td></tr>`;
  }
  await loadAdminAttendanceDisputes();
}

async function loadAdminAttendanceDisputes() {
  const container = document.getElementById('adminAttendanceDisputeList');
  if (!container) return;
  try {
    const authorities = await apiGet('/auth/authorities');
    if (!authorities.some(authority =>
      ['TEACHER', 'ATTENDANCE_MANAGE', 'PERM_ATTENDANCE_MANAGE'].includes(authority))) {
      container.textContent = 'Attendance dispute review is available only to the attendance role.';
      return;
    }
  } catch (error) {
    container.textContent = error.message || 'Unable to verify attendance dispute access.';
    return;
  }
  container.textContent = 'Loading attendance disputes…';
  try {
    const disputes = await apiGet('/attendance/disputes/admin');
    container.innerHTML = disputes.length ? disputes.map(dispute => `
      <article>
        <strong>${escapeHtml(dispute.studentName)} - ${escapeHtml(dispute.courseName)}</strong>
        <p>${escapeHtml(dispute.attendanceDate)}: ${dispute.requestedPresent ? 'Request present' : 'Request absent'} - ${escapeHtml(dispute.status)}</p>
        <p>${escapeHtml(dispute.reason)}</p>
        ${['OPEN', 'ESCALATED'].includes(dispute.status) ? `
          <button class="btn-secondary" type="button" data-csp-action="reviewAdminAttendanceDispute" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(dispute.id)),('APPROVED')]))}">Approve</button>
          <button class="btn-secondary" type="button" data-csp-action="reviewAdminAttendanceDispute" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(dispute.id)),('REJECTED')]))}">Reject</button>
        ` : ''}
      </article>`).join('') : '<p>No attendance disputes found.</p>';
  } catch (err) {
    container.textContent = err.message || 'Attendance disputes could not be loaded.';
  }
}

async function reviewAdminAttendanceDispute(disputeId, status) {
  const resolution = prompt('Resolution note:');
  if (!resolution) return;
  try {
    await apiFetch(`/attendance/disputes/${disputeId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolution }),
    });
    await loadAdminAttendanceDisputes();
  } catch (error) {
    document.getElementById('adminAttendanceDisputeList')?.prepend(
      Object.assign(document.createElement('p'), { textContent: error.message || 'Unable to review the attendance dispute.' }),
    );
  }
}

function setupAdminFilters() {
  document.querySelectorAll('[data-admin-filter]').forEach(control => {
    if (control.dataset.adminFilter === 'student-search') {
      control.addEventListener('input', () => {
        clearTimeout(window._studentSearchTimer);
        window._studentSearchTimer = setTimeout(() => loadStudents(0), 250);
      });
    } else if (control.dataset.adminFilter === 'student-status') {
      control.addEventListener('change', () => loadStudents(0));
    } else {
      control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', applyAdminFilters);
    }
  });
}

function applyAdminFilters() {
  const courseSearch = document.querySelector('[data-admin-filter="course-search"]')?.value.toLowerCase() || '';
  const category = document.querySelector('[data-admin-filter="course-category"]')?.value.toLowerCase() || '';
  document.querySelectorAll('#coursesModule .course-card').forEach(card => {
    const text = card.textContent.toLowerCase();
    card.hidden = Boolean(courseSearch && !text.includes(courseSearch))
      || Boolean(category && card.dataset.category !== category);
  });

  const gradeCourse = document.querySelector('[data-admin-filter="grade-course"]')?.value || '';
  const gradeSemester = document.querySelector('[data-admin-filter="grade-semester"]')?.value || '';
  document.querySelectorAll('#gradesModule tbody tr').forEach(row => {
    const text = row.textContent.toLowerCase();
    row.hidden = Boolean(gradeCourse && !gradeCourse.startsWith('Select') && !text.includes(gradeCourse.toLowerCase().split(' - ')[0]))
      || Boolean(gradeSemester && !gradeSemester.startsWith('All') && !text.includes(gradeSemester.toLowerCase()));
  });

  const financeStatus = document.querySelector('[data-admin-filter="finance-status"]')?.value || '';
  document.querySelectorAll('#financeModule tbody tr').forEach(row => {
    row.hidden = Boolean(financeStatus && !financeStatus.startsWith('All') && !row.textContent.toLowerCase().includes(financeStatus.toLowerCase()));
  });
}

// ===== NAVIGATION =====
function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.getAttribute('href') && item.getAttribute('href') !== '#') return;
    item.addEventListener('click', function(e) {
      e.preventDefault();
    });
  });
}

function switchModule(moduleName, clickedElement = null) {
  const moduleEl = document.getElementById(moduleName + 'Module');
  if (!moduleEl) {
    console.error(`Admin dashboard module "${moduleName}" was not found.`);
    return;
  }

  document.querySelectorAll('.module').forEach(mod => mod.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
  moduleEl.classList.add('active');
  const activeNavigationItem = clickedElement?.closest('.nav-item')
    || Array.from(document.querySelectorAll('.sidebar-nav .nav-item[data-module]'))
      .find(item => item.dataset.module === moduleName);
  activeNavigationItem?.classList.add('active');
  window.scrollTo(0, 0);

  if (moduleName === 'students') loadStudents();
  else if (moduleName === 'courses') loadCourses();
  else if (moduleName === 'course-categories') loadCourseCategories();
  else if (moduleName === 'staff') { loadStaff(); loadHrManagement(); }
  else if (moduleName === 'requests') loadRequests();
  else if (moduleName === 'admissions') loadAdmissionApplications();
  else if (moduleName === 'dashboard') {
    if (isSystemAdministrator) loadSystemAdministratorDashboard();
    else loadDashboard();
  }
  else if (moduleName === 'review-center') loadAdminReviewCenter();
  else if (moduleName === 'finance') loadAdminFinance();
  else if (moduleName === 'grades') { loadAdminGrades(); loadAdminGradeAppeals(); }
  else if (moduleName === 'academic') setupAcademicForms();
  else if (moduleName === 'users') { loadUsers(); loadRoleAssignmentRequests(); }
}

async function loadAdminReviewCenter() {
  const itemsContainer = document.getElementById('reviewCenterItems');
  if (!itemsContainer) return;
  const status = document.getElementById('reviewCenterStatus');
  const pendingCount = document.getElementById('reviewCenterPendingCount');
  const oldestAge = document.getElementById('reviewCenterOldestAge');
  const navCount = document.getElementById('reviewCenterNavCount');

  if (!isSystemAdministrator) {
    const message = 'Review Center is available only to System Administrators.';
    if (status) status.textContent = message;
    itemsContainer.textContent = message;
    return;
  }

  if (status) status.textContent = 'Loading pending role-change requests…';
  itemsContainer.textContent = 'Loading pending requests…';
  if (pendingCount) pendingCount.textContent = '—';
  if (oldestAge) oldestAge.textContent = '—';

  try {
    const requests = await apiGet('/admin/role-assignments/requests');
    if (!Array.isArray(requests)) {
      throw new Error('The server returned an invalid role-change request list.');
    }

    const sortedRequests = requests.slice().sort((left, right) => {
      const leftTime = Date.parse(left.proposedAt);
      const rightTime = Date.parse(right.proposedAt);
      const leftSortable = Number.isFinite(leftTime) ? leftTime : Number.POSITIVE_INFINITY;
      const rightSortable = Number.isFinite(rightTime) ? rightTime : Number.POSITIVE_INFINITY;
      if (leftSortable === rightSortable) return Number(left.id || 0) - Number(right.id || 0);
      return leftSortable < rightSortable ? -1 : 1;
    });

    if (pendingCount) pendingCount.textContent = String(sortedRequests.length);
    if (navCount) navCount.textContent = String(sortedRequests.length);
    if (oldestAge) {
      oldestAge.textContent = sortedRequests.length
        ? formatReviewRequestAge(sortedRequests[0].proposedAt)
        : '—';
    }
    if (status) {
      status.textContent = sortedRequests.length
        ? `${sortedRequests.length} pending request${sortedRequests.length === 1 ? '' : 's'}; oldest first.`
        : 'No pending role-change requests.';
    }

    itemsContainer.innerHTML = sortedRequests.length
      ? `<table class="table admin-table">
          <thead><tr><th>Target account</th><th>Requested change</th><th>Scope</th><th>Proposed by</th><th>Status</th><th>Age</th></tr></thead>
          <tbody>${sortedRequests.map(request => {
            const action = request.action === 'PROVISION'
              ? 'Provision account'
              : `${request.action || 'Change'} role`;
            const role = ROLE_ASSIGNMENT_LABELS[request.role] || request.role || 'Unspecified role';
            const scope = request.scopeId
              ? `${request.scopeType || 'Scope'} #${request.scopeId}`
              : request.scopeType || 'Global';
            return `<tr>
              <td>${escapeHtml(request.username || `Account #${request.userId || '—'}`)}</td>
              <td>${escapeHtml(action)} — ${escapeHtml(role)}</td>
              <td>${escapeHtml(scope)}</td>
              <td>${escapeHtml(request.proposedBy || '—')}</td>
              <td><span class="badge pending">${escapeHtml(request.status || 'PENDING')}</span></td>
              <td>${escapeHtml(formatReviewRequestAge(request.proposedAt))}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>`
      : '<p>No pending role-change requests.</p>';
  } catch (error) {
    const message = error.message || 'Unable to load pending role-change requests.';
    if (status) status.textContent = message;
    itemsContainer.textContent = message;
    if (navCount) navCount.textContent = '!';
  }
}

function formatReviewRequestAge(proposedAt) {
  const timestamp = Date.parse(proposedAt);
  if (!Number.isFinite(timestamp)) return 'Age unavailable';
  const ageInDays = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000));
  return ageInDays === 0 ? 'Today' : `${ageInDays} day${ageInDays === 1 ? '' : 's'} ago`;
}

let academicFormsReady = false;

function setupAcademicForms() {
  if (academicFormsReady) {
    loadInstitutionSetup();
    loadAcademicOperationOptions();
    return;
  }
  academicFormsReady = true;
  document.getElementById('campusForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const response = await apiFetch('/admin/institution/campuses', { method: 'POST', body: JSON.stringify({
        code: document.getElementById('campusCode').value.trim(),
        name: document.getElementById('campusName').value.trim(),
      }) });
      const campus = await response.json();
      setAdminStatus('campusStatus', 'Campus added.', 'success');
      event.target.reset();
      await loadSetupCampuses(campus.id);
    } catch (err) { setAdminStatus('campusStatus', err.message, 'error'); }
  });
  document.getElementById('setupCampusSelect')?.addEventListener('change', event => {
    updateInstitutionSubmitButtons();
    loadSetupFaculties(event.target.value).catch(err => setAdminStatus('facultyStatus', err.message, 'error'));
  });
  document.getElementById('facultyForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const response = await apiFetch('/admin/institution/faculties', { method: 'POST', body: JSON.stringify({
        campusId: Number(document.getElementById('setupCampusSelect').value),
        code: document.getElementById('facultyCode').value.trim(),
        name: document.getElementById('facultyName').value.trim(),
      }) });
      const faculty = await response.json();
      setAdminStatus('facultyStatus', 'Faculty added.', 'success');
      event.target.reset();
      document.getElementById('setupCampusSelect').value = String(faculty.campusId);
      updateInstitutionSubmitButtons();
      await loadSetupFaculties(faculty.campusId, faculty.id);
    } catch (err) { setAdminStatus('facultyStatus', err.message, 'error'); }
  });
  document.getElementById('setupFacultySelect')?.addEventListener('change', event => {
    updateInstitutionSubmitButtons();
    loadSetupDepartments(event.target.value).catch(err => setAdminStatus('departmentStatus', err.message, 'error'));
  });
  document.getElementById('departmentForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const response = await apiFetch('/admin/institution/departments', { method: 'POST', body: JSON.stringify({
        facultyId: Number(document.getElementById('setupFacultySelect').value),
        code: document.getElementById('departmentCode').value.trim(),
        name: document.getElementById('departmentName').value.trim(),
      }) });
      const department = await response.json();
      setAdminStatus('departmentStatus', 'Department added.', 'success');
      event.target.reset();
      document.getElementById('setupFacultySelect').value = String(department.facultyId);
      updateInstitutionSubmitButtons();
      await loadSetupDepartments(department.facultyId, department.id);
    } catch (err) { setAdminStatus('departmentStatus', err.message, 'error'); }
  });
  document.getElementById('setupDepartmentSelect')?.addEventListener('change', event => {
    updateInstitutionSubmitButtons();
    loadSetupPrograms(event.target.value).catch(err => setAdminStatus('programStatus', err.message, 'error'));
  });
  document.getElementById('programForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const response = await apiFetch('/admin/institution/programs', { method: 'POST', body: JSON.stringify({
        departmentId: Number(document.getElementById('setupDepartmentSelect').value),
        code: document.getElementById('programCode').value.trim(),
        name: document.getElementById('programName').value.trim(),
        awardTitle: document.getElementById('programAwardTitle').value.trim(),
        awardType: document.getElementById('programAwardType').value,
        durationYears: Number(document.getElementById('programDurationYears').value),
      }) });
      const program = await response.json();
      setAdminStatus('programStatus', 'Programme added and made available to admissions.', 'success');
      event.target.reset();
      document.getElementById('setupDepartmentSelect').value = String(program.departmentId);
      updateInstitutionSubmitButtons();
      await loadSetupPrograms(program.departmentId);
    } catch (err) { setAdminStatus('programStatus', err.message, 'error'); }
  });
  document.getElementById('academicYearForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const start = document.getElementById('academicYearStart').value;
      const end = document.getElementById('academicYearEnd').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
        setAdminStatus('academicYearStatus', 'Academic year dates must use a valid YYYY-MM-DD format.', 'error');
        return;
      }
      if (start < '1900-01-01' || end > '2100-12-31' || end < start) {
        setAdminStatus('academicYearStatus', 'Academic year end date must be valid and on or after its start date, within 1900-2100.', 'error');
        return;
      }
      const response = await apiFetch('/admin/institution/academic-years', { method: 'POST', body: JSON.stringify({
        code: document.getElementById('academicYearCode').value.trim(),
        name: document.getElementById('academicYearName').value.trim(),
        startDate: document.getElementById('academicYearStart').value,
        endDate: document.getElementById('academicYearEnd').value,
        activate: document.getElementById('activateAcademicYear').checked,
      }) });
      const year = await response.json();
      setAdminStatus('academicYearStatus', year.active ? 'Academic year created and activated.' : 'Academic year created.', 'success');
      event.target.reset();
      await loadAdminAcademicYears();
    } catch (err) { setAdminStatus('academicYearStatus', err.message, 'error'); }
  });
  document.getElementById('academicTermYearId')?.addEventListener('change', event => {
    syncAcademicTermDateBounds(event.target.value);
    loadAcademicTerms(event.target.value).catch(err => setAdminStatus('academicTermStatus', err.message, 'error'));
  });
  document.getElementById('academicTermStart')?.addEventListener('change', event => {
    const deadline = document.getElementById('academicTermGradeDeadline');
    if (deadline) deadline.min = event.target.value || deadline.min;
  });
  document.getElementById('academicTermEnd')?.addEventListener('change', event => {
    const deadline = document.getElementById('academicTermGradeDeadline');
    if (deadline) deadline.max = event.target.value || deadline.max;
  });
  document.getElementById('academicTermForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const yearId = document.getElementById('academicTermYearId').value;
    try {
      const start = document.getElementById('academicTermStart').value;
      const end = document.getElementById('academicTermEnd').value;
      const deadline = document.getElementById('academicTermGradeDeadline').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)
          || !/^\d{4}-\d{2}-\d{2}$/.test(end)
          || (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline))) {
        setAdminStatus('academicTermStatus', 'Academic term dates must use a valid YYYY-MM-DD format.', 'error');
        return;
      }
      if (start < '1900-01-01' || end > '2100-12-31' || end < start) {
        setAdminStatus('academicTermStatus', 'Academic term end date must be valid and on or after its start date, within 1900-2100.', 'error');
        return;
      }
      if (deadline && deadline < start) {
        setAdminStatus('academicTermStatus', 'Grade submission deadline must be on or after the term start date.', 'error');
        return;
      }
      if (deadline && deadline > end) {
        setAdminStatus('academicTermStatus', 'Grade submission deadline must be on or before the term end date.', 'error');
        return;
      }
      const selectedYear = (window._adminAcademicYears || []).find(year => String(year.id) === String(yearId));
      if (selectedYear && (start < selectedYear.startDate || end > selectedYear.endDate)) {
        setAdminStatus(
          'academicTermStatus',
          `Academic term dates must be within the selected academic year (${selectedYear.startDate} to ${selectedYear.endDate}).`,
          'error',
        );
        return;
      }
      const response = await apiFetch('/admin/institution/academic-terms', { method: 'POST', body: JSON.stringify({
        code: document.getElementById('academicTermCode').value.trim(),
        name: document.getElementById('academicTermName').value.trim(),
        academicYearId: Number(yearId),
        startDate: document.getElementById('academicTermStart').value,
        endDate: document.getElementById('academicTermEnd').value,
        gradeSubmissionDeadline: document.getElementById('academicTermGradeDeadline').value || null,
        registrationOpen: document.getElementById('academicTermRegistrationOpen').checked,
      }) });
      const term = await response.json();
      setAdminStatus(
        'academicTermStatus',
        `Academic term created.${automaticAssignmentStatus(term.automaticAssignments)}`,
        term.automaticAssignments?.skipped > 0 ? 'warning' : 'success',
      );
      event.target.reset();
      document.getElementById('academicTermYearId').value = String(term.academicYearId);
      await loadAcademicTerms(yearId, term.id);
    } catch (err) { setAdminStatus('academicTermStatus', err.message, 'error'); }
  });
  document.getElementById('sectionAcademicTermId')?.addEventListener('change', event => {
    updateCourseSectionButton();
    loadCourseSections(event.target.value).catch(err => setAdminStatus('courseSectionStatus', err.message, 'error'));
  });
  document.getElementById('sectionCourseId')?.addEventListener('change', updateCourseSectionButton);
  document.getElementById('courseSectionForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const termId = document.getElementById('sectionAcademicTermId').value;
    try {
      const response = await apiFetch('/registration/sections', { method: 'POST', body: JSON.stringify({
        courseId: Number(document.getElementById('sectionCourseId').value),
        academicTermId: Number(termId),
        sectionCode: document.getElementById('sectionCode').value.trim(),
        capacity: Number(document.getElementById('sectionCapacity').value),
      }) });
      const section = await response.json();
      setAdminStatus(
        'courseSectionStatus',
        `Course section created.${automaticAssignmentStatus(section.automaticAssignments)}`,
        section.automaticAssignments?.skipped > 0 ? 'warning' : 'success',
      );
      const courseId = document.getElementById('sectionCourseId').value;
      event.target.reset();
      document.getElementById('sectionAcademicTermId').value = termId;
      document.getElementById('sectionCourseId').value = courseId;
      document.getElementById('sectionCapacity').value = '50';
      updateCourseSectionButton();
      await loadCourseSections(termId);
    } catch (err) { setAdminStatus('courseSectionStatus', err.message, 'error'); }
  });
  document.getElementById('timetableForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const form = event.target;
      const course = document.getElementById('timetableCourseId').selectedOptions[0]?.textContent.trim();
      const term = document.getElementById('timetableAcademicTermId').selectedOptions[0]?.textContent.trim();
      const day = document.getElementById('timetableDay').value;
      const startsAt = document.getElementById('timetableStartsAt').value;
      const endsAt = document.getElementById('timetableEndsAt').value;
      const venue = document.getElementById('timetableVenue').value.trim();
      await apiFetch('/academic/timetable', { method: 'POST', body: JSON.stringify({
        courseId: Number(document.getElementById('timetableCourseId').value),
        academicTermId: Number(document.getElementById('timetableAcademicTermId').value),
        dayOfWeek: day,
        startsAt,
        endsAt,
        venue,
      }) });
      setAdminStatus('timetableStatus', `Timetable entry published: ${course || 'course'} · ${term || 'academic term'} · ${day} · ${startsAt}–${endsAt} campus time · ${venue}.`, 'success');
      form.reset();
    } catch (err) { setAdminStatus('timetableStatus', err.message, 'error'); }
  });
  document.getElementById('examForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await apiFetch('/portal/admin/exams', { method: 'POST', body: JSON.stringify({
        courseId: Number(document.getElementById('examCourseId').value),
        title: document.getElementById('examTitle').value.trim(),
        startsAt: document.getElementById('examStartsAt').value,
        venue: document.getElementById('examVenue').value.trim(),
      }) });
      setAdminStatus('examStatus', 'Examination published.', 'success');
      event.target.reset();
    } catch (err) { setAdminStatus('examStatus', err.message, 'error'); }
  });
  document.getElementById('examResultForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await apiFetch('/academic/exam-results', { method: 'POST', body: JSON.stringify({
        examId: Number(document.getElementById('resultExamId').value),
        studentId: Number(document.getElementById('resultStudentId').value),
        score: Number(document.getElementById('resultScore').value),
        maxScore: Number(document.getElementById('resultMaxScore').value),
        remarks: document.getElementById('resultRemarks').value.trim(),
      }) });
      setAdminStatus('examResultStatus', 'Exam result saved.', 'success');
      event.target.reset();
      document.getElementById('resultMaxScore').value = '100';
    } catch (err) { setAdminStatus('examResultStatus', err.message, 'error'); }
  });
  loadInstitutionSetup();
  loadAcademicOperationOptions();
}

async function loadAcademicOperationOptions() {
  const statusId = 'academicReferenceStatus';
  try {
    const [courses, students, exams] = await Promise.all([
      fetchAllAdminPages('/admin/courses'),
      fetchAllAdminPages('/admin/students'),
      apiGet('/portal/admin/exams'),
    ]);
    populateAcademicOptions('timetableCourseId', courses, 'No courses configured',
      course => `${course.courseCode || 'Course'} · ${course.name} (#${course.id})`);
    populateAcademicOptions('sectionCourseId', courses, 'No courses configured',
      course => `${course.courseCode || 'Course'} · ${course.name} (#${course.id})`);
    updateCourseSectionButton();
    populateAcademicOptions('examCourseId', courses, 'No courses configured',
      course => `${course.courseCode || 'Course'} · ${course.name} (#${course.id})`);
    populateAcademicOptions('resultStudentId', students, 'No students configured',
      student => `${student.fullName} · ${student.registrationNumber || student.userIdentifier || student.username}`);
    populateAcademicOptions('resultExamId', exams, 'No examinations configured',
      exam => `${exam.title} · ${String(exam.startsAt || '').replace('T', ' ')} (#${exam.id})`);
    setAdminStatus(statusId, '', 'info');
  } catch (err) {
    setAdminStatus(statusId, err.message || 'Unable to load academic record choices.', 'error');
    ['timetableCourseId', 'sectionCourseId', 'examCourseId', 'resultStudentId', 'resultExamId'].forEach(id => {
      const select = document.getElementById(id);
      if (select) {
        select.replaceChildren(new Option('Unable to load choices; retry Academic Operations', ''));
        select.disabled = true;
      }
    });
  }
}

function populateAcademicOptions(selectId, items, emptyLabel, labelFor) {
  const select = document.getElementById(selectId);
  if (!select) return;
  select.replaceChildren(new Option(items.length ? 'Select a record' : emptyLabel, ''));
  items.forEach(item => select.add(new Option(labelFor(item), item.id)));
  select.disabled = items.length === 0;
}

async function loadInstitutionSetup() {
  await Promise.all([
    loadSetupCampuses().catch(err => setAdminStatus('campusStatus', err.message, 'error')),
    loadAdminAcademicYears(),
  ]);
}

function setupDirectorySelect(id, items, placeholder, selectedId = '') {
  const select = document.getElementById(id);
  if (!select) return;
  select.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>${items.map(item =>
    `<option value="${item.id}">${escapeHtml(item.code)} · ${escapeHtml(item.name)}</option>`).join('')}`;
  select.disabled = items.length === 0;
  select.value = selectedId ? String(selectedId) : '';
  updateInstitutionSubmitButtons();
}

function updateInstitutionSubmitButtons() {
  const dependencies = [
    ['setupCampusSelect', 'createFacultyButton'],
    ['setupFacultySelect', 'createDepartmentButton'],
    ['setupDepartmentSelect', 'createProgramButton'],
  ];
  dependencies.forEach(([selectId, buttonId]) => {
    const select = document.getElementById(selectId);
    const button = document.getElementById(buttonId);
    if (select && button) button.disabled = !select.value;
  });
}

async function loadSetupCampuses(selectedId = '') {
  try {
    const campuses = await apiGet('/admin/institution/campuses');
    setupDirectorySelect('setupCampusSelect', campuses, campuses.length ? 'Select a campus' : 'No campuses configured', selectedId);
    if (!selectedId) {
      setupDirectorySelect('setupFacultySelect', [], 'Select a campus first');
      setupDirectorySelect('setupDepartmentSelect', [], 'Select a faculty first');
      document.getElementById('programStatus').textContent = '';
    } else {
      await loadSetupFaculties(selectedId);
    }
  } catch (err) {
    setAdminStatus('campusStatus', err.message || 'Unable to load campuses.', 'error');
    throw err;
  }
}

async function loadSetupFaculties(campusId, selectedId = '') {
  setupDirectorySelect('setupFacultySelect', [], 'Select a campus first');
  setupDirectorySelect('setupDepartmentSelect', [], 'Select a faculty first');
  if (!campusId) return;
  try {
    const faculties = await apiGet(`/admin/institution/faculties?campusId=${encodeURIComponent(campusId)}`);
    setupDirectorySelect('setupFacultySelect', faculties, faculties.length ? 'Select a faculty' : 'No faculties configured', selectedId);
    if (selectedId) await loadSetupDepartments(selectedId);
  } catch (err) {
    setAdminStatus('facultyStatus', err.message || 'Unable to load faculties.', 'error');
    throw err;
  }
}

async function loadSetupDepartments(facultyId, selectedId = '') {
  setupDirectorySelect('setupDepartmentSelect', [], 'Select a faculty first');
  if (!facultyId) return;
  try {
    const departments = await apiGet(`/admin/institution/departments?facultyId=${encodeURIComponent(facultyId)}`);
    setupDirectorySelect('setupDepartmentSelect', departments, departments.length ? 'Select a department' : 'No departments configured', selectedId);
    if (selectedId) await loadSetupPrograms(selectedId);
  } catch (err) {
    setAdminStatus('departmentStatus', err.message || 'Unable to load departments.', 'error');
    throw err;
  }
}

async function loadSetupPrograms(departmentId) {
  const list = document.getElementById('institutionProgramList');
  if (!list) return;
  if (!departmentId) {
    list.innerHTML = '<p>Select a department to view its active programmes.</p>';
    return;
  }
  try {
    const programs = await apiGet(`/admin/institution/programs?departmentId=${encodeURIComponent(departmentId)}`);
    list.innerHTML = programs.length
      ? `<ul>${programs.map(program => `<li>${escapeHtml(program.code)} · ${escapeHtml(program.name)} (${escapeHtml(program.awardTitle)}) <label>Award type <select id="program-award-type-${program.id}"><option value="">Unclassified</option><option value="BACHELOR" ${program.awardType === 'BACHELOR' ? 'selected' : ''}>Bachelor's Degree</option><option value="DIPLOMA" ${program.awardType === 'DIPLOMA' ? 'selected' : ''}>Diploma</option></select></label> <button type="button" class="btn-small" data-csp-action="saveProgramAwardType" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(program.id)]))}">Save type</button></li>`).join('')}</ul>`
      : '<p>No active programmes in this department.</p>';
  } catch (err) {
    list.textContent = err.message || 'Unable to load programmes.';
  }
}

function syncAcademicTermDateBounds(yearId) {
  const year = (window._adminAcademicYears || [])
    .find(item => String(item.id) === String(yearId));
  const start = document.getElementById('academicTermStart');
  const end = document.getElementById('academicTermEnd');
  const deadline = document.getElementById('academicTermGradeDeadline');
  if (!start || !end || !deadline) return;
  if (!year) {
    start.min = '1900-01-01';
    start.max = '2100-12-31';
    end.min = '1900-01-01';
    end.max = '2100-12-31';
    deadline.min = '1900-01-01';
    deadline.max = '2100-12-31';
    return;
  }
  start.min = year.startDate;
  start.max = year.endDate;
  end.min = year.startDate;
  end.max = year.endDate;
  deadline.min = start.value || year.startDate;
  deadline.max = end.value || year.endDate;
}

async function loadAdminAcademicYears() {
  const list = document.getElementById('academicYearList');
  if (!list) return;
  try {
    const years = await apiGet('/admin/institution/academic-years');
    window._adminAcademicYears = years;
    list.innerHTML = years.length
      ? `<ul>${years.map(year => `<li><strong>${escapeHtml(year.name)} (${escapeHtml(year.code)})</strong> · ${escapeHtml(year.startDate)} to ${escapeHtml(year.endDate)} · ${year.active ? '<span class="badge success">Active</span>' : `<button class="btn-small" type="button" data-csp-action="activateAcademicYear" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(year.id)]))}">Make active</button>`}</li>`).join('')}</ul>`
      : '<p>No academic years configured yet.</p>';
    const yearSelect = document.getElementById('academicTermYearId');
    if (yearSelect) {
      const previousId = yearSelect.value;
      const selectedYear = years.find(year => String(year.id) === previousId) || years.find(year => year.active);
      yearSelect.innerHTML = `<option value="">${years.length ? 'Select an academic year' : 'No academic years configured'}</option>${years.map(year =>
        `<option value="${year.id}">${escapeHtml(year.code)} · ${escapeHtml(year.name)}${year.active ? ' (Active)' : ''}</option>`).join('')}`;
      yearSelect.disabled = years.length === 0;
      yearSelect.value = selectedYear ? String(selectedYear.id) : '';
      document.getElementById('createAcademicTermButton').disabled = !yearSelect.value;
      syncAcademicTermDateBounds(yearSelect.value);
      if (yearSelect.value) await loadAcademicTerms(yearSelect.value);
    }
  } catch (err) {
    list.textContent = err.message || 'Unable to load academic years.';
    setAdminStatus('academicTermStatus', err.message || 'Unable to load academic years.', 'error');
  }
}

async function loadAcademicTerms(academicYearId, selectedTermId = '') {
  const list = document.getElementById('academicTermList');
  const termSelect = document.getElementById('sectionAcademicTermId');
  if (!list || !termSelect) return;
  if (!academicYearId) {
    list.innerHTML = '<p>Select an academic year to view its terms.</p>';
    termSelect.replaceChildren(new Option('Select an academic year first', ''));
    termSelect.disabled = true;
    document.getElementById('createAcademicTermButton').disabled = true;
    updateCourseSectionButton();
    return;
  }
  list.textContent = 'Loading academic terms…';
  try {
    const terms = await apiGet(`/admin/institution/academic-terms?academicYearId=${encodeURIComponent(academicYearId)}`);
    list.innerHTML = terms.length
      ? `<ul>${terms.map(term => `<li><strong>${escapeHtml(term.name)} (${escapeHtml(term.code)})</strong> · ${escapeHtml(term.startDate)} to ${escapeHtml(term.endDate)} · <button class="btn-small" type="button" data-csp-action="checkAcademicTermReadiness" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(term.id)]))}">Check setup</button> · Registration ${term.registrationOpen ? '<span class="badge success">Open</span><button class="btn-small" type="button" data-csp-action="setAcademicTermRegistration" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(term.id),(false)]))}">Close window</button>' : `<span class="badge">Closed</span><button class="btn-small" type="button" data-csp-action="setAcademicTermRegistration" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(term.id),(true)]))}">Open window</button>`}</li>`).join('')}</ul>`
      : '<p>No academic terms configured for this year.</p>';
    termSelect.innerHTML = `<option value="">${terms.length ? 'Select an academic term' : 'No terms configured'}</option>${terms.map(term =>
      `<option value="${term.id}">${escapeHtml(term.code)} · ${escapeHtml(term.name)}</option>`).join('')}`;
    termSelect.disabled = terms.length === 0;
    termSelect.value = selectedTermId ? String(selectedTermId) : '';
    document.getElementById('createAcademicTermButton').disabled = false;
    const timetableTermSelect = document.getElementById('timetableAcademicTermId');
    if (timetableTermSelect) {
      const previousTimetableTermId = timetableTermSelect.value;
      timetableTermSelect.innerHTML = `<option value="">${terms.length ? 'Select an academic term' : 'No terms configured'}</option>${terms.map(term =>
        `<option value="${term.id}">${escapeHtml(term.code)} · ${escapeHtml(term.name)}</option>`).join('')}`;
      timetableTermSelect.disabled = terms.length === 0;
      timetableTermSelect.value = selectedTermId
        ? String(selectedTermId)
        : (terms.some(term => String(term.id) === previousTimetableTermId) ? previousTimetableTermId : '');
    }
    updateCourseSectionButton();
    if (termSelect.value) await loadCourseSections(termSelect.value);
    else {
      document.getElementById('courseSectionList').innerHTML = '<p>Select an academic term to view its sections.</p>';
    }
  } catch (err) {
    list.textContent = err.message || 'Unable to load academic terms.';
    termSelect.replaceChildren(new Option('Unable to load terms', ''));
    termSelect.disabled = true;
    const timetableTermSelect = document.getElementById('timetableAcademicTermId');
    if (timetableTermSelect) {
      timetableTermSelect.replaceChildren(new Option('Unable to load terms', ''));
      timetableTermSelect.disabled = true;
    }
    setAdminStatus('academicTermStatus', err.message || 'Unable to load academic terms.', 'error');
  }
}

function automaticAssignmentStatus(summary) {
  if (!summary) return '';
  const examples = Array.isArray(summary.issues)
    ? summary.issues.slice(0, 3)
      .map(issue => `${issue.courseCode || (issue.courseId ? `Course #${issue.courseId}` : 'Curriculum setup')}: ${issue.reason}`)
      .join('; ')
    : '';
  return ` ${summary.registrationsCreated || 0} required course sections assigned; `
    + `${summary.alreadyRegistered || 0} already registered; ${summary.skipped || 0} need review.`
    + (examples ? ` Examples: ${examples}.` : '');
}

async function checkAcademicTermReadiness(termId) {
  try {
    const readiness = await apiGet(`/admin/institution/academic-terms/${termId}/readiness`);
    if (readiness.activeProgramSemesters === 0) {
      setAdminStatus('academicTermStatus',
        'Setup check complete: no active student programme/semester cohorts are enrolled in this academic year.',
        'warning');
      return;
    }
    if (readiness.ready) {
      setAdminStatus('academicTermStatus',
        `Setup check passed for ${readiness.activeProgramSemesters} active programme/semester cohort(s).`,
        'success');
      return;
    }
    const examples = readiness.issues.slice(0, 4)
      .map(issue => `${issue.programName}, Semester ${issue.semesterNumber || 'unspecified'}, `
        + `${issue.courseCode || 'curriculum'}: ${issue.reason}`)
      .join('; ');
    const remaining = readiness.issues.length - Math.min(readiness.issues.length, 4);
    setAdminStatus('academicTermStatus',
      `Setup check found ${readiness.issues.length} issue(s). ${examples}`
        + (remaining > 0 ? ` Plus ${remaining} more.` : ''),
      'warning');
  } catch (error) {
    setAdminStatus('academicTermStatus',
      error.message || 'Unable to check academic term setup.', 'error');
  }
}

async function setAcademicTermRegistration(termId, registrationOpen) {
  const yearId = document.getElementById('academicTermYearId')?.value;
  if (!yearId) return;
  const action = registrationOpen ? 'open' : 'close';
  if (!confirm(`Are you sure you want to ${action} registration for this academic term?`)) return;
  try {
    const response = await apiFetch(`/admin/institution/academic-terms/${termId}/registration-window`, {
      method: 'PATCH',
      body: JSON.stringify({ registrationOpen }),
    });
    const result = await response.json();
    setAdminStatus(
      'academicTermStatus',
      `Registration window ${registrationOpen ? 'opened' : 'closed'}.${automaticAssignmentStatus(result.automaticAssignments)}`,
      result.automaticAssignments?.skipped > 0 ? 'warning' : 'success',
    );
    await loadAcademicTerms(yearId, termId);
  } catch (err) {
    setAdminStatus('academicTermStatus', err.message || 'Unable to update registration window.', 'error');
  }
}

async function loadCourseSections(termId) {
  const list = document.getElementById('courseSectionList');
  if (!list) return;
  if (!termId) {
    list.innerHTML = '<p>Select an academic term to view its sections.</p>';
    return;
  }
  list.textContent = 'Loading course sections…';
  try {
    const sections = await apiGet(`/registration/sections?termId=${encodeURIComponent(termId)}`);
    list.innerHTML = sections.length
      ? `<div class="table-scroll"><table class="table"><thead><tr><th>Course</th><th>Section</th><th>Capacity</th><th>Registered</th><th>Seats available</th></tr></thead><tbody>${sections.map(section =>
        `<tr><td>${escapeHtml(section.courseCode)} · ${escapeHtml(section.courseName)}</td><td>${escapeHtml(section.sectionCode)}</td><td>${escapeHtml(section.capacity)}</td><td>${escapeHtml(section.registeredCount)}</td><td>${escapeHtml(section.seatsAvailable)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p>No active course sections are configured for this term.</p>';
  } catch (err) {
    list.textContent = err.message || 'Unable to load course sections.';
    throw err;
  }
}

function updateCourseSectionButton() {
  const button = document.getElementById('createCourseSectionButton');
  const term = document.getElementById('sectionAcademicTermId');
  const course = document.getElementById('sectionCourseId');
  if (button && term && course) button.disabled = !term.value || !course.value;
}

async function activateAcademicYear(id) {
  try {
    await apiFetch(`/admin/institution/academic-years/${id}/activate`, { method: 'PATCH' });
    setAdminStatus('academicYearStatus', 'Academic year activated for admissions.', 'success');
    await loadAdminAcademicYears();
  } catch (err) {
    setAdminStatus('academicYearStatus', err.message, 'error');
  }
}

function setAdminStatus(id, message, kind) {
  const element = document.getElementById(id);
  if (element) { element.textContent = message; element.className = `teacher-status ${kind}`; }
}

async function loadUsers() {
  const tbody = document.querySelector('#usersModule table tbody');
  if (!tbody) return;
  try {
    const users = await apiGet('/admin/users');
    window._usersCache = users;
    setAdminStatus('userManagementStatus', '', '');
    tbody.innerHTML = users.length ? users.map(user => {
      const active = user.isActive ?? user.active;
      const isCurrentUser = user.username === localStorage.getItem('mitUsername');
      const role = String(user.role || '').toUpperCase();
      const managedRole = role === 'STUDENT' || role === 'TEACHER';
      const statusAction = managedRole
        ? '<span class="muted">Managed lifecycle</span>'
        : active
          ? (isCurrentUser ? '<span class="muted">Current account</span>' : `<button class="btn-small delete" data-csp-action="deactivateUser" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(user.id)]))}">Deactivate</button>`)
          : `<button class="btn-small" data-csp-action="restoreUser" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(user.id)]))}">Restore</button>`;
      const editAction = managedRole
        ? '<span class="muted">Use the managed workflow</span>'
        : `<button class="btn-small" data-csp-action="editUser" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(user.id)]))}">Edit</button>`;
      const emailStatus = user.email
        ? (user.emailVerified ? 'Verified' : 'Verification pending')
        : 'No email';
      const assignmentAction = role === 'ADMIN' || role === 'STUDENT'
        ? ''
        : `<button class="btn-small" data-csp-action="openRoleAssignments" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([user.id]))}">Manage roles</button>`;
      return `<tr><td>${escapeHtml(user.userIdentifier || user.username)}</td><td>${escapeHtml(user.username)}</td><td>${escapeHtml(user.role)}</td><td>${escapeHtml(user.email || '—')}<br><small>${emailStatus}</small></td><td>${active ? 'Active' : 'Deactivated'}</td><td>${editAction}${statusAction}${assignmentAction}</td></tr>`;
    }).join('') : '<tr><td colspan="6">No users found.</td></tr>';
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`;
    const message = /\b403\b/.test(err.message)
      ? 'Access denied: this session cannot list system accounts. Sign out and sign in with a System Administrator account. If the problem continues, have an administrator verify the account role and session.'
      : err.message || 'Unable to load system accounts.';
    setAdminStatus('userManagementStatus', message, 'error');
  }
}

function openUserForm(user = null) {
  if (user) {
    const role = String(user.role || '').toUpperCase();
    if (role === 'STUDENT' || role === 'TEACHER') {
      alert('Student and teacher accounts must be managed through their Student or Staff workflows.');
      return;
    }
  }
  const roleOptions = user
    ? `<option value="${escapeHtml(user.role)}" selected>${escapeHtml(user.role)}</option>`
    : '<option value="ADMIN" selected>ADMIN</option>';
  const accountNotice = user
    ? ''
    : '<p>This form creates System Administrator accounts only. Student and teacher accounts use their managed workflows; operational roles must be requested below and independently approved.</p>';
  openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span><h2>${user ? 'Edit' : 'Add System Administrator'}</h2>${accountNotice}<form id="userForm"><div class="modal-field"><label>Username</label><input name="username" value="${escapeHtml(user?.username || '')}" required ${user ? 'readonly' : ''}></div><div class="modal-field"><label>Password</label><input name="password" type="password" ${user ? '' : 'required'}></div><div class="modal-field"><label>Role</label><select name="role">${roleOptions}</select></div><div class="modal-field"><label>Account Email</label><input name="email" type="email" maxlength="254" autocomplete="email" value="${escapeHtml(user?.email || '')}"><small>Used for sign-in and password recovery. Student and teacher contact email is managed separately in their profiles.</small></div><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button class="btn-primary">Save</button></div></form>`);
  document.getElementById('userForm').addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    try { await apiFetch(user ? `/admin/users/${user.id}` : '/admin/users', { method: user ? 'PUT' : 'POST', body: JSON.stringify(data) }); closeModal(); loadUsers(); }
    catch (err) { alert(err.message); }
  });
}

async function openRoleAssignments(userId) {
  const user = (window._usersCache || []).find(item => Number(item.id) === Number(userId));
  if (!user || ['ADMIN', 'STUDENT'].includes(String(user.role || '').toUpperCase())) {
    setRoleAssignmentStatus('Role assignments are available only for eligible staff accounts.', 'error');
    return;
  }
  selectedRoleAssignmentUserId = Number(user.id);
  const workspace = document.getElementById('roleAssignmentWorkspace');
  const form = document.getElementById('roleGrantForm');
  if (!workspace || !form) return;
  workspace.hidden = false;
  form.hidden = false;
  document.getElementById('roleAssignmentTargetTitle').textContent =
    `Role assignments for ${user.username} · Portal Account ID: ${user.userIdentifier || 'Not assigned'}`;
  setRoleAssignmentStatus('Loading active role assignments...', 'info');
  try {
    const assignments = await apiGet(`/admin/role-assignments/users/${encodeURIComponent(user.id)}`);
    const list = document.getElementById('activeRoleAssignments');
    list.innerHTML = assignments.length
      ? `<div class="table-container"><table class="table admin-table"><thead><tr><th>Role Assignment ID</th><th>Role</th><th>Scope</th><th>Action</th></tr></thead><tbody>${assignments.map(assignment => {
        const canRevoke = Object.prototype.hasOwnProperty.call(OPERATIONAL_ASSIGNMENT_ROLES, assignment.role);
        const action = canRevoke
          ? `<button class="btn-small" data-csp-action="requestRoleRevocation" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([assignment.id]))}">Request revocation</button>`
          : '<span class="muted">Managed workflow</span>';
        return `<tr><td>${escapeHtml(assignment.assignmentIdentifier || 'Not assigned')}</td><td>${escapeHtml(assignment.label || assignment.role)}</td><td>${escapeHtml(assignment.scopeType)}${assignment.scopeId ? ` #${escapeHtml(assignment.scopeId)}` : ''}</td><td>${action}</td></tr>`;
      }).join('')}</tbody></table></div>`
      : '<p>No additional active role assignments.</p>';
    setRoleAssignmentStatus('Role changes remain pending until independently approved.', 'info');
    updateRoleAssignmentScopeFields();
  } catch (err) {
    document.getElementById('activeRoleAssignments').textContent = err.message || 'Unable to load active role assignments.';
    setRoleAssignmentStatus(err.message || 'Unable to load active role assignments.', 'error');
  }
}

function updateRoleAssignmentScopeFields() {
  const role = document.getElementById('roleAssignmentRole')?.value;
  const departmentField = document.getElementById('roleDepartmentScopeField');
  const departmentId = document.getElementById('roleDepartmentScopeId');
  const summary = document.getElementById('roleAssignmentScopeSummary');
  if (!departmentField || !departmentId || !summary) return;
  const isDepartmentRole = role === 'HOD';
  departmentField.hidden = !isDepartmentRole;
  departmentId.required = isDepartmentRole;
  departmentId.disabled = !isDepartmentRole;
  summary.textContent = isDepartmentRole
    ? 'HOD requests are restricted to one active department.'
    : role === 'ADMISSIONS_OFFICER'
      ? 'Admissions Officer requests use the fixed ADMISSIONS scope.'
      : 'This role uses GLOBAL scope.';
}

function updateOperationalAccountScopeFields() {
  const role = document.getElementById('newOperationalRole')?.value;
  const departmentField = document.getElementById('newOperationalDepartmentField');
  const departmentId = document.getElementById('newOperationalDepartmentId');
  const summary = document.getElementById('newOperationalScopeSummary');
  if (!departmentField || !departmentId || !summary) return;
  const isDepartmentRole = role === 'HOD';
  departmentField.hidden = !isDepartmentRole;
  departmentId.required = isDepartmentRole;
  departmentId.disabled = !isDepartmentRole;
  summary.textContent = isDepartmentRole
    ? 'HOD accounts are restricted to one active department.'
    : role === 'ADMISSIONS_OFFICER'
      ? 'Admissions Officer accounts use the fixed ADMISSIONS scope.'
      : 'This account uses GLOBAL scope.';
}

async function submitOperationalAccountProvisioning(event) {
  event.preventDefault();
  const form = document.getElementById('operationalAccountForm');
  const formData = new FormData(form);
  const role = String(formData.get('role') || '');
  const departmentId = String(formData.get('departmentId') || '');
  const reason = String(formData.get('reason') || '').trim();
  if (!Object.prototype.hasOwnProperty.call(PROVISIONABLE_ACCOUNT_ROLES, role)) {
    setRoleAssignmentStatus('Select an approved operational role.', 'error');
    return;
  }
  if (role === 'HOD' && !/^[1-9]\d*$/.test(departmentId)) {
    setRoleAssignmentStatus('Enter a positive active department ID for the HOD account.', 'error');
    return;
  }
  if (!reason) {
    setRoleAssignmentStatus('Enter a reason for provisioning this account.', 'error');
    return;
  }
  try {
    await apiFetch('/admin/role-assignments/requests/provision', {
      method: 'POST',
      body: JSON.stringify({
        username: String(formData.get('username') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        role,
        departmentId: role === 'HOD' ? Number(departmentId) : null,
        reason,
      }),
    });
    form.reset();
    updateOperationalAccountScopeFields();
    setRoleAssignmentStatus('Account created in disabled state. The staff member must verify their email, then a different System Administrator must approve the role before access is enabled.', 'success');
    await loadRoleAssignmentRequests();
  } catch (err) {
    setRoleAssignmentStatus(err.message || 'Unable to provision the operational account.', 'error');
  }
}

async function submitRoleGrant(event) {
  event.preventDefault();
  if (!selectedRoleAssignmentUserId) return;
  const role = document.getElementById('roleAssignmentRole').value;
  const reason = document.getElementById('roleAssignmentReason').value.trim();
  if (role === 'SECURITY_ADMIN' || !Object.prototype.hasOwnProperty.call(OPERATIONAL_ASSIGNMENT_ROLES, role)) {
    setRoleAssignmentStatus('Select an approved operational role.', 'error');
    return;
  }
  if (!reason) {
    setRoleAssignmentStatus('Enter a reason for the role request.', 'error');
    return;
  }
  const departmentId = document.getElementById('roleDepartmentScopeId').value;
  if (role === 'HOD' && (!/^[1-9]\d*$/.test(departmentId))) {
    setRoleAssignmentStatus('Enter a positive active department ID for the HOD scope.', 'error');
    return;
  }
  const scopeType = role === 'HOD' ? 'DEPARTMENT' : role === 'ADMISSIONS_OFFICER' ? 'ADMISSIONS' : 'GLOBAL';
  const scopeId = role === 'HOD' ? Number(departmentId) : 0;
  try {
    await apiFetch('/admin/role-assignments/requests/grant', {
      method: 'POST',
      body: JSON.stringify({
        userId: selectedRoleAssignmentUserId,
        role,
        scopeType,
        scopeId,
        reason,
      }),
    });
    document.getElementById('roleGrantForm').reset();
    updateRoleAssignmentScopeFields();
    setRoleAssignmentStatus('Request submitted. A different System Administrator must approve it before the role becomes active.', 'success');
    await loadRoleAssignmentRequests();
  } catch (err) {
    setRoleAssignmentStatus(err.message || 'Unable to submit the role request.', 'error');
  }
}

async function requestRoleRevocation(assignmentId) {
  const reason = prompt('Reason for requesting this role revocation:');
  if (reason === null) return;
  if (!reason.trim()) {
    setRoleAssignmentStatus('A reason is required to request revocation.', 'error');
    return;
  }
  try {
    await apiFetch('/admin/role-assignments/requests/revoke', {
      method: 'POST',
      body: JSON.stringify({ assignmentId: Number(assignmentId), reason: reason.trim() }),
    });
    await openRoleAssignments(selectedRoleAssignmentUserId);
    await loadRoleAssignmentRequests();
    setRoleAssignmentStatus('Revocation request submitted for independent review.', 'success');
  } catch (err) {
    setRoleAssignmentStatus(err.message || 'Unable to submit the revocation request.', 'error');
  }
}

async function loadRoleAssignmentRequests() {
  const container = document.getElementById('pendingRoleChanges');
  if (!container) return;
  pendingRoleAssignmentRequests = [];
  container.textContent = 'Loading role-change requests...';
  try {
    const requests = await apiGet('/admin/role-assignments/requests');
    pendingRoleAssignmentRequests = requests;
    if (!requests.length) {
      container.innerHTML = '<p>No pending role-change requests.</p>';
      return;
    }
    const currentUsername = localStorage.getItem('mitUsername');
    container.innerHTML = `<div class="table-container"><table class="table admin-table"><thead><tr><th>Target</th><th>Change</th><th>Scope</th><th>Reason</th><th>Proposed by</th><th>Review</th></tr></thead><tbody>${requests.map(request => {
      const ownRequest = request.proposedBy === currentUsername;
      const newAccount = request.action === 'PROVISION';
      const emailStatus = newAccount
        ? request.emailVerified ? 'Email verified' : 'Email verification required'
        : request.email || '';
      const controls = ownRequest
        ? '<span class="muted">Awaiting another administrator</span>'
        : `${newAccount && !request.emailVerified
          ? `<button class="btn-small" type="button" disabled title="The staff member must verify their email first.">Approve #${escapeHtml(request.id)}</button>`
          : `<button class="btn-small" data-csp-action="approveRoleAssignmentChange" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([request.id]))}">Approve #${escapeHtml(request.id)}</button>`}<button class="btn-small" data-csp-action="rejectRoleAssignmentChange" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([request.id]))}">Reject #${escapeHtml(request.id)}</button>`;
      const roleLabel = ROLE_ASSIGNMENT_LABELS[request.role] || request.role;
      const changeLabel = newAccount ? `New account — ${escapeHtml(roleLabel)}` : `${escapeHtml(request.action)} ${escapeHtml(roleLabel)}`;
      const target = `${escapeHtml(request.username)} (#${escapeHtml(request.userId)})${emailStatus ? `<br><small>${escapeHtml(emailStatus)}</small>` : ''}`;
      return `<tr><td>${target}</td><td>${changeLabel}</td><td>${escapeHtml(request.scopeType)}${request.scopeId ? ` #${escapeHtml(request.scopeId)}` : ''}</td><td>${escapeHtml(request.reason)}</td><td>${escapeHtml(request.proposedBy)}</td><td>${controls}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  } catch (err) {
    container.textContent = err.message || 'Unable to load role-change requests.';
    setRoleAssignmentStatus(err.message || 'Unable to load role-change requests.', 'error');
  }
}

async function approveRoleAssignmentChange(changeId) {
  if (!confirm('Approve this role change? The server will verify that you are not its proposer.')) return;
  const isProvisioning = pendingRoleAssignmentRequests.some(request =>
    Number(request.id) === Number(changeId) && request.action === 'PROVISION');
  try {
    await apiFetch(`/admin/role-assignments/requests/${encodeURIComponent(changeId)}/approve`, { method: 'POST' });
    setRoleAssignmentStatus(isProvisioning
      ? 'New account activated and role change recorded. A password setup email was requested; if it does not arrive, the user can use Forgot Password.'
      : 'Role change approved and recorded in the audit trail.', 'success');
    await loadRoleAssignmentRequests();
    if (selectedRoleAssignmentUserId) await openRoleAssignments(selectedRoleAssignmentUserId);
    setRoleAssignmentStatus(isProvisioning
      ? 'New account activated and role change recorded. A password setup email was requested; if it does not arrive, the user can use Forgot Password.'
      : 'Role change approved and recorded in the audit trail.', 'success');
  } catch (err) {
    setRoleAssignmentStatus(err.message || 'Unable to approve the role change.', 'error');
  }
}

async function rejectRoleAssignmentChange(changeId) {
  const reason = prompt('Reason for rejecting this role change:');
  if (reason === null) return;
  if (!reason.trim()) {
    setRoleAssignmentStatus('A reason is required to reject the role change.', 'error');
    return;
  }
  try {
    await apiFetch(`/admin/role-assignments/requests/${encodeURIComponent(changeId)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim() }),
    });
    setRoleAssignmentStatus('Role change rejected and recorded in the audit trail.', 'success');
    await loadRoleAssignmentRequests();
  } catch (err) {
    setRoleAssignmentStatus(err.message || 'Unable to reject the role change.', 'error');
  }
}

function setRoleAssignmentStatus(message, kind) {
  const element = document.getElementById('roleAssignmentStatus');
  if (!element) return;
  element.textContent = message;
  element.className = kind ? `teacher-status ${kind}` : 'teacher-status';
}

function editUser(id) { const user = (window._usersCache || []).find(item => item.id === id); if (user) openUserForm(user); }
async function deactivateUser(id) { if (!confirm('Deactivate this user?')) return; try { await apiFetch(`/admin/users/${id}`, { method: 'DELETE' }); loadUsers(); } catch (err) { alert(err.message); } }
async function restoreUser(id) { try { await apiFetch(`/admin/users/${id}/restore`, { method: 'POST' }); loadUsers(); } catch (err) { alert(err.message); } }

async function publishAnnouncement() {
  const title = prompt('Announcement title:');
  if (!title) return;
  const content = prompt('Announcement content:');
  if (!content) return;
  const audience = prompt('Audience (ALL, ADMIN, TEACHER, or STUDENT):', 'ALL');
  if (audience === null) return;
  const normalizedAudience = audience.trim().toUpperCase();
  if (!['ALL', 'ADMIN', 'TEACHER', 'STUDENT'].includes(normalizedAudience)) {
    alert('Audience must be ALL, ADMIN, TEACHER, or STUDENT.');
    return;
  }
  const programText = normalizedAudience === 'STUDENT'
    ? prompt('Optional programme IDs (comma-separated), or leave blank:', '')
    : '';
  if (programText === null) return;
  const courseText = normalizedAudience === 'STUDENT'
    ? prompt('Optional course IDs (comma-separated), or leave blank:', '')
    : '';
  if (courseText === null) return;
  const parseIds = text => String(text || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
    .map(value => Number(value))
    .filter(value => Number.isInteger(value) && value > 0);
  const programIds = [...new Set(parseIds(programText))];
  const courseIds = [...new Set(parseIds(courseText))];
  try {
    const result = await apiFetch('/announcements', {
      method: 'POST',
      body: JSON.stringify({
        title,
        content,
        audience: normalizedAudience,
        programIds,
        courseIds,
      }),
    }).then(response => response.json());
    alert(`Announcement published. In-app recipients: ${result.inAppRecipientCount || 0}. ` +
      `Email: ${result.emailSuccessCount || 0} sent, ${result.emailFailureCount || 0} failed, ` +
      `${result.emailSkippedCount || 0} skipped.`);
  } catch (err) { alert(err.message || 'Announcement could not be published.'); }
}

async function loadAdminGrades() {
  const tbody = document.querySelector('#gradesModule table tbody');
  if (!tbody) return;
  try {
    const grades = await apiGet('/admin/grades');
    window._adminGrades = grades;
    window._adminReviewedAssessmentIds = new Set();
    tbody.innerHTML = grades.length ? grades.map(grade => {
      const finalized = grade.status === 'APPROVED' || grade.status === 'REJECTED';
      const actions = finalized
        ? `<span class="badge ${grade.status === 'APPROVED' ? 'success' : 'danger'}">${escapeHtml(grade.status)}</span>${grade.status === 'APPROVED' ? `${grade.retakeRequired ? `<button class="btn-small" data-csp-action="createGradeRetake" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(grade.id)]))}">Create retake</button>` : ''}<button class="btn-small" data-csp-action="authorizeGradeCorrection" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(grade.id)]))}">Authorize correction</button>` : ''}`
        : `<div class="row-actions"><button class="btn-small" data-csp-action="reviewGradeAssessments" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(grade.id)]))}">Review marks</button><button class="btn-small" data-approve-grade="${grade.id}" data-csp-action="approveGrade" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(grade.id)]))}" disabled>Approve</button><button class="btn-small danger" data-csp-action="rejectGrade" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(grade.id)]))}">Reject</button></div>`;
      return `<tr>
      <td>${escapeHtml(grade.studentUsername)}</td>
      <td>${escapeHtml(grade.studentName)}</td>
      <td>${escapeHtml(grade.courseName)}</td>
      <td><span class="grade">${escapeHtml(grade.gradeValue)}</span>${grade.retakeRequired ? ' <span class="badge danger">Retake required</span>' : ''}</td>
      <td>${grade.gpaScore == null ? '—' : Number(grade.gpaScore).toFixed(2)}</td>
      <td><span class="badge ${grade.status === 'APPROVED' ? 'success' : grade.status === 'REJECTED' ? 'danger' : 'pending'}">${escapeHtml(grade.status || 'PENDING')}</span></td>
      <td>${escapeHtml(grade.submittedBy || '—')}</td>
      <td>${escapeHtml(grade.approvedBy || '—')}</td>
      <td>${escapeHtml(grade.rejectedBy || '—')}</td>
      <td>${escapeHtml(grade.remarks || '—')}</td>
      <td>${escapeHtml(grade.rejectionReason || '—')}</td>
      <td>${actions}</td>
    </tr>`;
    }).join('') : '<tr><td colspan="12">No grades found.</td></tr>';
  } catch (err) { tbody.innerHTML = `<tr><td colspan="12">${escapeHtml(err.message)}</td></tr>`; }
}

async function loadAdminGradeAppeals() {
  const list = document.getElementById('adminGradeAppealList');
  if (!list) return;
  try {
    const appeals = await apiGet('/admin/grade-appeals');
    list.innerHTML = appeals.length ? `
      <table class="admin-table">
        <thead><tr><th>Student</th><th>Course</th><th>Request</th><th>Status</th><th>Teacher response</th><th>Decision note</th><th>Actions</th></tr></thead>
        <tbody>${appeals.map(item => {
          let actions = '—';
          if (item.status === 'OPEN') {
            actions = `<button class="btn-small" type="button" data-csp-action="requestGradeAppealConsultation" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id))]))}">Request teacher consultation</button>`;
          } else if (item.status === 'TEACHER_REVIEW') {
            actions = `<button class="btn-small" type="button" data-csp-action="confirmGradeAppealConsultation" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id))]))}">Confirm consulted; no written response</button>`;
          } else if (item.status === 'READY_FOR_DECISION') {
            actions = `<button class="btn-small" type="button" data-csp-action="decideGradeAppeal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id)),('APPROVED')]))}">Approve appeal</button>
              <button class="btn-small danger" type="button" data-csp-action="decideGradeAppeal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id)),('REJECTED')]))}">Reject appeal</button>`;
          }
          return `<tr>
            <td>${escapeHtml(item.studentName)}<br><small>${escapeHtml(item.registrationNumber || '')}</small></td>
            <td>${escapeHtml(item.courseCode)} · ${escapeHtml(item.courseName)}</td>
            <td>${escapeHtml(item.reason)}</td>
            <td>${escapeHtml(item.status)}</td>
            <td>${escapeHtml(item.teacherResponse || (item.teacherConsultedAt ? 'Consulted; no written response' : 'Not consulted'))}</td>
            <td>${escapeHtml(item.decisionNote || '—')}</td>
            <td>${actions}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : '<p>No student grade appeals have been submitted.</p>';
    setAdminStatus('gradeAppealAdminStatus', '', '');
    return true;
  } catch (error) {
    list.innerHTML = '';
    setAdminStatus('gradeAppealAdminStatus', error.message || 'Unable to load grade appeals.', 'error');
    return false;
  }
}

async function requestGradeAppealConsultation(id) {
  try {
    await apiFetch(`/admin/grade-appeals/${id}/teacher-consultation`, { method: 'POST' });
    await loadAdminGradeAppeals();
  } catch (error) {
    setAdminStatus('gradeAppealAdminStatus', error.message || 'Unable to request teacher consultation.', 'error');
  }
}

async function confirmGradeAppealConsultation(id) {
  if (!confirm('Confirm that the assigned teacher has been consulted. This records the consultation without a written teacher response. Continue?')) return;
  try {
    await apiFetch(`/admin/grade-appeals/${id}/confirm-teacher-consultation`, { method: 'POST' });
    await loadAdminGradeAppeals();
  } catch (error) {
    setAdminStatus('gradeAppealAdminStatus', error.message || 'Unable to record teacher consultation.', 'error');
  }
}

async function decideGradeAppeal(id, decision) {
  const note = prompt('Required decision note (maximum 2,000 characters):');
  if (!note || !note.trim()) return;
  if (note.trim().length > 2000) {
    setAdminStatus('gradeAppealAdminStatus', 'Decision notes must be 2,000 characters or fewer.', 'error');
    return;
  }
  try {
    await apiFetch(`/admin/grade-appeals/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note: note.trim() }),
    });
    if (await loadAdminGradeAppeals()) {
      setAdminStatus('gradeAppealAdminStatus',
        decision === 'APPROVED'
          ? 'Appeal approved for review. A grade correction still requires separate authorization.'
          : 'Appeal rejected and the student has been notified.',
        'success');
    }
  } catch (error) {
    setAdminStatus('gradeAppealAdminStatus', error.message || 'Unable to record the appeal decision.', 'error');
  }
}

async function reviewGradeAssessments(id) {
  try {
    const marks = await apiGet(`/teacher/grades/${id}/assessment-marks`);
    const grade = (window._adminGrades || []).find(item => Number(item.id) === Number(id));
    const missing = marks.filter(mark => mark.score == null);
    const rows = marks.length ? marks.map(mark => `<tr>
      <td>${escapeHtml(mark.displayName)} (${escapeHtml(mark.componentType)})</td>
      <td>${mark.score == null ? '<span class="badge pending">MISSING</span>' : `${escapeHtml(mark.score)} / ${escapeHtml(mark.maxScore)}`}</td>
      <td>${escapeHtml(mark.weightPercentage)}%</td>
    </tr>`).join('') : '<tr><td colspan="3">No assessment structure is configured for this course.</td></tr>';
    openModal(`<button type="button" class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</button>
      <h2>Assessment review · ${escapeHtml(grade?.courseName || `Grade ${id}`)}</h2>
      <p>Calculated result: ${escapeHtml(grade?.totalMark ?? 'NOT FINALIZED')}% · ${escapeHtml(grade?.gradeValue || '—')} · ${grade?.gpaScore == null ? '—' : `${Number(grade.gpaScore).toFixed(2)} grade points`}</p>
      <div class="roster-wrap"><table class="admin-table"><thead><tr><th>Assessment component</th><th>Mark</th><th>Weight</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="teacher-status ${missing.length ? 'error' : 'success'}" role="status">${missing.length ? `${missing.length} assessment mark(s) are missing. Approval will be rejected until all required marks are entered.` : 'All configured assessment components have marks. The server will recompute and validate the weighted result during approval.'}</p>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button><button type="button" class="btn-primary" ${missing.length || !marks.length ? 'disabled' : ''} data-csp-action="acknowledgeGradeReview" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(id),(missing.length === 0 && marks.length > 0)]))}">Mark reviewed</button></div>`);
  } catch (error) {
    alert(error.message || 'Unable to load assessment details.');
  }
}

async function acknowledgeGradeReview(id, complete) {
  if (!complete) return;
  try {
    await apiFetch(`/admin/grades/${id}/review`, { method: 'POST' });
    closeModal();
    window._adminReviewedAssessmentIds = window._adminReviewedAssessmentIds || new Set();
    window._adminReviewedAssessmentIds.add(Number(id));
    const approve = document.querySelector(`[data-approve-grade="${Number(id)}"]`);
    if (approve) approve.disabled = false;
  } catch (error) {
    alert(error.message || 'Unable to record the assessment review.');
  }
}

async function approveGrade(id) {
  if (!window._adminReviewedAssessmentIds?.has(Number(id))) {
    return alert('Review the assessment marks and validation status before approving this grade.');
  }
  try {
    const response = await apiFetch(`/admin/grades/${id}/approve`, { method: 'POST' });
    const grade = await response.json();
    await loadAdminGrades();
    const summary = grade.automaticAssignments;
    showAdminToast(
      `Grade approved.${automaticAssignmentStatus(summary)}`,
      summary?.skipped > 0 ? 'warning' : 'success',
    );
  } catch (err) { alert(err.message); }
}

async function createGradeRetake(id) {
  if (!confirm('Create a separate retake attempt? The original grade and marks will remain unchanged.')) return;
  try {
    await apiFetch(`/admin/grades/${id}/retakes`, { method: 'POST' });
    await loadAdminGrades();
  } catch (err) { alert(err.message || 'Unable to create the retake attempt.'); }
}

async function rejectGrade(id) {
  const reason = prompt('Rejection reason:');
  if (!reason) return;
  if (reason.length > 1000) { alert('Rejection reasons must be 1,000 characters or fewer.'); return; }
  try {
    await apiFetch(`/admin/grades/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
    await loadAdminGrades();
  } catch (err) { alert(err.message); }
}

async function authorizeGradeCorrection(id) {
  const reason = prompt('Required reason for reopening this approved result (max 2,000 characters):');
  if (!reason || !reason.trim()) return;
  if (reason.length > 2000) { alert('Correction reasons must be 2,000 characters or fewer.'); return; }
  if (!confirm('The assigned teacher will be able to correct and resubmit this result. Student access will be locked as soon as a change begins, and the corrected result will require approval and publication again. Continue?')) return;
  try {
    await apiFetch(`/admin/grades/${id}/corrections`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim() })
    });
    alert('Correction authorized and previous result snapshot preserved.');
    await loadAdminGrades();
  } catch (err) { alert(err.message || 'Grade correction could not be authorized.'); }
}

async function loadDeletedUsers() {
  const tbody = document.querySelector('#usersModule table tbody');
  if (!tbody) return;
  try {
    const users = await apiGet('/admin/deleted-users');
    window._usersCache = users;
    tbody.innerHTML = users.length ? users.map(user => {
      const role = String(user.role || '').toUpperCase();
      const managedRole = role === 'STUDENT' || role === 'TEACHER';
      const action = managedRole
        ? '<span class="muted">Use the managed workflow</span>'
        : `<button class="btn-small" data-csp-action="restoreUser" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(user.id)]))}">Restore</button>`;
      return `<tr><td>${escapeHtml(user.userIdentifier || user.username)}</td><td>${escapeHtml(user.username)}</td><td>${escapeHtml(user.role)}</td><td>${escapeHtml(user.email || '—')}</td><td>Deactivated</td><td>${action}</td></tr>`;
    }).join('') : '<tr><td colspan="6">No deleted users found.</td></tr>';
  } catch (err) { tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`; }
}

async function loadAdminFinance() {
  try {
    const [fees, attempts, reconciliations] = await Promise.all([
      apiGet('/admin/fees'),
      apiGet('/finance/payments/attempts/pending'),
      apiGet('/finance/payments/attempts/reconciliation'),
    ]);
    const activeFees = fees.filter(fee => fee.status !== 'DRAFT');
    const total = activeFees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    const paid = activeFees.reduce((sum, fee) => sum + Number(fee.amountPaid || (fee.paid ? fee.amount : 0)), 0);
    const pending = activeFees.reduce((sum, fee) => sum + Number(fee.balance ?? (fee.paid ? 0 : fee.amount)), 0);
    const cards = document.querySelectorAll('#financeModule .finance-card .value');
    if (cards[0]) cards[0].textContent = `UGX ${paid.toLocaleString()}`;
    if (cards[1]) cards[1].textContent = `UGX ${pending.toLocaleString()}`;
    if (cards[2]) cards[2].textContent = `UGX ${fees.filter(fee => Number(fee.balance ?? (fee.paid ? 0 : fee.amount)) > 0 && fee.dueDate && fee.dueDate < new Date().toISOString().slice(0, 10)).reduce((sum, fee) => sum + Number(fee.balance ?? (fee.paid ? 0 : fee.amount)), 0).toLocaleString()}`;
    if (cards[3]) cards[3].textContent = total ? `${Math.round((paid / total) * 100)}%` : '0%';
    const tbody = document.querySelector('#financeModule table tbody');
    if (tbody) tbody.innerHTML = fees.length ? fees.map(fee => {
      const amountPaid = Number(fee.amountPaid ?? (fee.paid ? fee.amount : 0));
      const balance = Number(fee.balance ?? (fee.paid ? 0 : fee.amount));
      const settled = balance <= 0;
      const approval = fee.status === 'DRAFT'
        ? `<button class="btn-small" data-csp-action="approveDraftFee" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(fee.id))]))}">Approve</button>`
        : '<span class="badge success">Approved</span>';
      return `<tr><td>${escapeHtml(fee.studentName)} (${escapeHtml(fee.studentUsername)})</td><td>UGX ${Number(fee.amount).toLocaleString()}</td><td>UGX ${amountPaid.toLocaleString()}</td><td>UGX ${balance.toLocaleString()}</td><td>${escapeHtml(fee.dueDate || 'Not set')}</td><td><span class="badge ${settled ? 'success' : 'pending'}">${settled ? 'Settled' : amountPaid > 0 ? 'Partially paid' : 'Pending'}</span></td><td>${approval}</td></tr>`;
    }).join('') : '<tr><td colspan="6">No fee records found.</td></tr>';
    renderAdminPaymentAttempts(attempts);
    renderAdminFlutterwaveReconciliations(reconciliations);
    window._adminFees = fees;
    await loadAdminRefunds();
  } catch (err) { console.error('Failed to load finance data', err); }
}

async function loadAdminPaymentAttempts() {
  try {
    const [attempts, reconciliations] = await Promise.all([
      apiGet('/finance/payments/attempts/pending'),
      apiGet('/finance/payments/attempts/reconciliation'),
    ]);
    renderAdminPaymentAttempts(attempts);
    renderAdminFlutterwaveReconciliations(reconciliations);
  } catch (err) {
    alert(err.message || 'Unable to load payment review queues.');
  }
}

function renderAdminPaymentAttempts(attempts) {
  const tbody = document.querySelector('#paymentAttemptTable tbody');
  if (!tbody) return;
  tbody.innerHTML = attempts.length ? attempts.map(attempt => {
    const isFlutterwave = attempt.paymentChannel === 'FLUTTERWAVE';
    const checkoutExpired = attempt.checkoutExpiresAt
      && new Date(attempt.checkoutExpiresAt).getTime() <= Date.now();
    const reviewActions = isFlutterwave
      ? checkoutExpired
        ? `<span>Checkout expired</span><button class="btn-small danger" data-csp-action="rejectAdminPaymentAttempt" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(attempt.id))]))}">Close attempt</button>`
        : '<span>Awaiting verified Flutterwave result</span>'
      : `<button class="btn-small" data-csp-action="confirmAdminPaymentAttempt" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(attempt.id))]))}">Confirm verified</button>
          <button class="btn-small danger" data-csp-action="rejectAdminPaymentAttempt" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(attempt.id))]))}">Reject</button>`;
    return `
    <tr>
      <td>#${Number(attempt.id)}</td>
      <td>Student #${Number(attempt.studentId)}</td>
      <td>Fee #${Number(attempt.feeId)}</td>
      <td>${escapeHtml(attempt.paymentChannel || 'BANK_TRANSFER').replaceAll('_', ' ')}</td>
      <td>UGX ${Number(attempt.amount).toLocaleString()}</td>
      <td>${escapeHtml(attempt.providerReference)}</td>
      <td>${escapeHtml((attempt.createdAt || '').replace('T', ' ').slice(0, 16))}</td>
      <td>${reviewActions}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="8">No pending payment attempts.</td></tr>';
}

async function loadAdminFlutterwaveReconciliations() {
  const tbody = document.querySelector('#flutterwaveReconciliationTable tbody');
  if (!tbody) return;
  try {
    renderAdminFlutterwaveReconciliations(
      await apiGet('/finance/payments/attempts/reconciliation'),
    );
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8">${escapeHtml(err.message || 'Unable to load late Flutterwave payments.')}</td></tr>`;
  }
}

function renderAdminFlutterwaveReconciliations(attempts) {
  const tbody = document.querySelector('#flutterwaveReconciliationTable tbody');
  if (!tbody) return;
  tbody.innerHTML = attempts.length ? attempts.map(attempt => `
    <tr>
      <td>#${Number(attempt.id)}</td>
      <td>Student #${Number(attempt.studentId)}</td>
      <td>Fee #${Number(attempt.feeId)}</td>
      <td>UGX ${Number(attempt.amount).toLocaleString()}</td>
      <td>${escapeHtml(attempt.providerReference || '—')}</td>
      <td>${escapeHtml(attempt.providerTransactionId || '—')}</td>
      <td>${escapeHtml((attempt.createdAt || '').replace('T', ' ').slice(0, 16))}</td>
      <td><span>${escapeHtml(attempt.reviewNote || 'Finance review required')}</span>
          <button class="btn-small" data-csp-action="reconcileLateFlutterwavePayment" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(attempt.id))]))}">Re-verify &amp; confirm</button></td>
    </tr>`).join('') : '<tr><td colspan="8">No late Flutterwave payments need reconciliation.</td></tr>';
}

async function reconcileLateFlutterwavePayment(id) {
  if (!confirm('Verify this transaction with Flutterwave again and confirm it only after matching the settlement record?')) return;
  try {
    await apiFetch(`/finance/payments/attempts/${id}/reconcile`, { method: 'POST' });
    await loadAdminFinance();
  } catch (err) {
    alert(err.message || 'Unable to reconcile this Flutterwave payment.');
  }
}

async function confirmAdminPaymentAttempt(id) {
  if (!confirm('Confirm only after matching this reference against the provider transaction or settlement statement.')) return;
  try {
    await apiFetch(`/finance/payments/attempts/${id}/confirm`, { method: 'POST' });
    await loadAdminFinance();
  } catch (err) { alert(err.message || 'Unable to confirm the payment attempt.'); }
}

async function rejectAdminPaymentAttempt(id) {
  const reason = prompt('Why is this payment reference being rejected?');
  if (!reason?.trim()) return;
  try {
    await apiFetch(`/finance/payments/attempts/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
    });
    await loadAdminFinance();
  } catch (err) { alert(err.message || 'Unable to reject the payment attempt.'); }
}

async function loadAdminRefunds() {
  const tbody = document.querySelector('#refundReviewTable tbody');
  if (!tbody) return;
  try {
    const refunds = await apiGet('/finance/refunds');
    tbody.innerHTML = refunds.length ? refunds.map(refund => `
      <tr>
        <td>#${Number(refund.id)}</td>
        <td>#${Number(refund.paymentAttemptId)}</td>
        <td>#${Number(refund.feeId)}</td>
        <td>UGX ${Number(refund.amount).toLocaleString()}</td>
        <td>${escapeHtml(refund.processedBy || '—')}</td>
        <td>${escapeHtml(refund.reason || '—')}</td>
        <td>${escapeHtml(refund.refundReference || '—')}</td>
        <td><button class="btn-small" data-csp-action="completeAdminRefund" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(refund.id))]))}">Confirm external refund</button>
            <button class="btn-small danger" data-csp-action="rejectAdminRefund" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(refund.id))]))}">Reject</button></td>
      </tr>`).join('') : '<tr><td colspan="8">No pending refund requests.</td></tr>';
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8">${escapeHtml(err.message || 'Unable to load refund requests.')}</td></tr>`;
  }
}

async function completeAdminRefund(id) {
  const refundReference = prompt('Enter the verified bank or provider refund reference:');
  if (!refundReference?.trim()) return;
  try {
    await apiFetch(`/finance/refunds/${id}/complete`, {
      method: 'POST', body: JSON.stringify({ refundReference: refundReference.trim() }),
    });
    await loadAdminFinance();
  } catch (err) { alert(err.message || 'Unable to complete the refund review.'); }
}

async function rejectAdminRefund(id) {
  const reason = prompt('Why is this refund request being rejected?');
  if (!reason?.trim()) return;
  try {
    await apiFetch(`/finance/refunds/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
    });
    await loadAdminRefunds();
  } catch (err) { alert(err.message || 'Unable to reject the refund request.'); }
}

async function createAdminFee() {
  const studentId = Number(prompt('Student ID:'));
  const description = prompt('Fee description:');
  const amount = prompt('Amount:');
  const dueDate = prompt('Due date (YYYY-MM-DD):');
  if (!studentId || !description || !amount || !dueDate) return;
  try { await apiFetch('/fees', { method: 'POST', body: JSON.stringify({ studentId, description, amount: Number(amount), dueDate }) }); await loadAdminFinance(); alert('Fee saved as a draft. Finance approval is required before it appears to the student.'); }
  catch (err) { alert(err.message || 'Fee creation failed.'); }
}

async function approveDraftFee(feeId) {
  try {
    await apiFetch(`/admin/fees/${feeId}/approve`, { method: 'POST' });
    await loadAdminFinance();
  } catch (err) { alert(err.message || 'Fee approval failed.'); }
}

async function loadRequests() {
  const tbody = document.querySelector('#requestsModule table tbody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td class="csp-inline-5a2dfef236e7" colspan="7">Loading requests…</td></tr>';
  try {
    const [requests, assignees] = await Promise.all([
      apiGet('/student/requests/admin'),
      apiGet('/student/requests/admin/assignees'),
    ]);
    const status = document.getElementById('requestStatusFilter')?.value || '';
    const filtered = status ? requests.filter(request => request.status === status) : requests;
    const openCount = requests.filter(request => request.status === 'OPEN').length;
    const navCount = document.getElementById('requestNavCount');
    if (navCount) navCount.textContent = openCount;
    tbody.innerHTML = filtered.length ? filtered.map(request => `
      <tr>
        <td>#REQ-${request.id}<br><strong>${escapeHtml(request.subject)}</strong></td>
        <td>${escapeHtml(request.studentName || '—')}<br>${escapeHtml(request.studentUsername || '')}</td>
        <td>${escapeHtml(request.type)}</td>
        <td>${escapeHtml((request.createdAt || '').slice(0, 10))}</td>
        <td><select aria-label="Administrator owner for request ${request.id}"
          data-csp-action="updateRequestAssignee" data-csp-event="change" data-csp-args="${encodeURIComponent(JSON.stringify([(request.id),{"$mitCspArg":"value"}]))}">
          <option value="">Unassigned</option>
          ${assignees.map(admin => `<option value="${admin.id}" ${admin.id === request.assigneeId ? 'selected' : ''}>${escapeHtml(admin.username)}</option>`).join('')}
        </select></td>
        <td><select aria-label="Status for request ${request.id}"
          data-csp-action="updateRequestStatus" data-csp-event="change" data-csp-args="${encodeURIComponent(JSON.stringify([(request.id),{"$mitCspArg":"value"}]))}">
          ${['OPEN','IN_PROGRESS','APPROVED','REJECTED','COMPLETED'].map(option => `<option value="${option}" ${option === request.status ? 'selected' : ''}>${option.replace('_', ' ')}</option>`).join('')}
        </select></td>
        <td><button class="btn-small" data-csp-action="viewRequest" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(request.id)]))}">View</button></td>
      </tr>`).join('') : '<tr><td class="csp-inline-5a2dfef236e7" colspan="7">No requests found.</td></tr>';
  } catch (err) {
    tbody.innerHTML = `<tr><td class="csp-inline-0b92b7dfc2db" colspan="7">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function updateRequestStatus(id, status) {
  try {
    await apiFetch(`/student/requests/admin/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadRequests();
  } catch (err) {
    alert(err.message);
    loadRequests();
  }
}

async function updateRequestAssignee(id, assigneeId) {
  try {
    await apiFetch(`/student/requests/admin/${id}/assignee`, {
      method: 'PATCH',
      body: JSON.stringify({ assigneeId: assigneeId ? Number(assigneeId) : null }),
    });
    await loadRequests();
  } catch (err) {
    alert(err.message || 'Unable to update request owner.');
    await loadRequests();
  }
}

async function viewRequest(id) {
  try {
    const [request, history] = await Promise.all([
      apiGet(`/student/requests/admin/${id}`),
      apiGet(`/student/requests/admin/${id}/history`),
    ]);
    const historyDescription = event => {
      const actor = event.actorUsername ? ` by ${escapeHtml(event.actorUsername)}` : '';
      if (event.eventType === 'CREATED') {
        return `Submitted with status ${escapeHtml(event.toStatus || 'OPEN')}${actor}`;
      }
      if (event.eventType === 'STATUS_CHANGED') {
        return `Status changed from ${escapeHtml(event.fromStatus || '—')} to ${escapeHtml(event.toStatus || '—')}${actor}`;
      }
      if (event.eventType === 'ASSIGNED') {
        return `Assigned to ${escapeHtml(event.toAssigneeUsername || 'administrator')}${actor}`;
      }
      if (event.eventType === 'REASSIGNED') {
        return `Reassigned from ${escapeHtml(event.fromAssigneeUsername || 'administrator')} to ${escapeHtml(event.toAssigneeUsername || 'administrator')}${actor}`;
      }
      if (event.eventType === 'UNASSIGNED') {
        return `Unassigned from ${escapeHtml(event.fromAssigneeUsername || 'administrator')}${actor}`;
      }
      return `Request activity recorded${actor}`;
    };
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
      <h2>Request #${request.id}</h2>
      <p><strong>Student:</strong> ${escapeHtml(request.studentName)} (${escapeHtml(request.studentUsername)})</p>
      <p><strong>Type:</strong> ${escapeHtml(request.type)}</p>
      <p><strong>Subject:</strong> ${escapeHtml(request.subject)}</p>
      <p><strong>Details:</strong><br>${escapeHtml(request.details || 'No details provided.')}</p>
      <p><strong>Status:</strong> ${escapeHtml(request.status)}</p>
      <p><strong>Administrator owner:</strong> ${escapeHtml(request.assigneeUsername || 'Unassigned')}</p>
      <p><strong>Submitted:</strong> ${escapeHtml(request.createdAt || '—')}</p>
      <p><strong>Last updated:</strong> ${escapeHtml(request.updatedAt || 'Not tracked before this workflow update')}</p>
      <h3>Request history</h3>
      <ol>${history.map(event => `<li>${historyDescription(event)}<br><time>${escapeHtml(event.createdAt || 'Time unavailable')}</time></li>`).join('') || '<li>No recorded activity.</li>'}</ol>`);
  } catch (err) { alert(err.message); }
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
  document.getElementById('modalBox').innerHTML = '';
}

function openModal(html) {
  document.getElementById('modalBox').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('show');
}

function requestAdminInput(title, label, type = 'text') {
  if (pendingAdminInputResolver) return Promise.resolve(null);
  return new Promise(resolve => {
    pendingAdminInputResolver = resolve;
    openModal(`
      <button type="button" class="modal-close" data-csp-action="cancelAdminInput" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</button>
      <h2 id="adminInputTitle">${escapeHtml(title)}</h2>
      <form data-csp-action="submitAdminInput" data-csp-event="submit" data-csp-args="${encodeURIComponent(JSON.stringify([{"$mitCspArg":"event"}]))}" aria-labelledby="adminInputTitle">
        <div class="modal-field">
          <label for="adminInputValue">${escapeHtml(label)}</label>
          <input id="adminInputValue" name="value" type="${type}" ${type === 'number' ? 'min="1" step="1"' : ''} required>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-csp-action="cancelAdminInput" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
          <button type="submit" class="btn-primary">Continue</button>
        </div>
      </form>
    `);
    document.getElementById('adminInputValue').focus();
  });
}

function submitAdminInput(event) {
  event.preventDefault();
  if (!pendingAdminInputResolver) return;
  const value = new FormData(event.currentTarget).get('value');
  const resolve = pendingAdminInputResolver;
  pendingAdminInputResolver = null;
  closeModal();
  resolve(value);
}

function cancelAdminInput() {
  if (!pendingAdminInputResolver) return;
  const resolve = pendingAdminInputResolver;
  pendingAdminInputResolver = null;
  closeModal();
  resolve(null);
}

// ===== DASHBOARD =====
async function refreshSystemStatus() {
  if (systemStatusRefreshing) return;

  const button = document.getElementById('refreshSystemStatusButton');
  const statusList = document.getElementById('systemStatusList');
  systemStatusRefreshing = true;
  if (button) {
    button.disabled = true;
    button.textContent = 'Checking…';
  }
  if (statusList) statusList.setAttribute('aria-busy', 'true');

  try {
    const [healthResult, systemStatusResult] = await Promise.allSettled([
      apiGet('/v1/health'),
      apiGet('/admin/system/status'),
    ]);
    const health = healthResult.status === 'fulfilled' && healthResult.value
      ? healthResult.value
      : { status: 'unavailable' };
    const unavailableStatus = {
      status: 'unavailable',
      label: 'Unavailable',
      detail: 'System status could not be retrieved.',
    };
    const systemStatus = systemStatusResult.status === 'fulfilled' && systemStatusResult.value
      ? systemStatusResult.value
      : {
          database: unavailableStatus,
          email: unavailableStatus,
          backup: unavailableStatus,
          uploadBackup: unavailableStatus,
        };

    const healthStatus = document.getElementById('apiHealthStatus');
    if (healthStatus) {
      healthStatus.textContent = health.status === 'ok'
        ? '● Online'
        : '● Unavailable';
      healthStatus.classList.remove('online', 'warning', 'error');
      healthStatus.classList.add(health.status === 'ok' ? 'online' : 'error');
    }
    const healthDetail = document.getElementById('apiHealthStatusDetail');
    if (healthDetail) {
      healthDetail.textContent = health.status === 'ok'
        ? 'API health check succeeded.'
        : 'API health check did not succeed.';
    }
    renderSystemStatus('databaseHealthStatus', systemStatus.database);
    renderSystemStatus('emailHealthStatus', systemStatus.email);
    renderSystemStatus('backupHealthStatus', systemStatus.backup);
    renderSystemStatus('uploadBackupHealthStatus', systemStatus.uploadBackup);
  } catch (error) {
    console.error('Failed to refresh system status', error);
    showAdminToast('System status could not be refreshed. Check application logs.', 'error');
  } finally {
    systemStatusRefreshing = false;
    if (statusList) statusList.setAttribute('aria-busy', 'false');
    const lastChecked = document.getElementById('systemStatusLastChecked');
    if (lastChecked) lastChecked.textContent = `Last checked ${new Date().toLocaleString()}`;
    if (button) {
      button.disabled = false;
      button.textContent = 'Refresh status';
    }
  }
}

async function loadDashboard() {
  try {
    void refreshSystemStatus();
    const [statsResult, overviewResult, emailDeliveryResult] = await Promise.allSettled([
      apiGet('/admin/statistics'),
      apiGet('/admin/dashboard'),
      apiGet('/admin/system/email-deliveries'),
    ]);

    const stats = statsResult.status === 'fulfilled' ? statsResult.value : {};
    const overview = overviewResult.status === 'fulfilled' ? overviewResult.value : {};
    renderEmailDeliveryActivity(
      emailDeliveryResult.status === 'fulfilled'
        ? emailDeliveryResult.value
        : null,
    );

    const statValues = document.querySelectorAll('#dashboardModule .stat-value');
    const statChanges = document.querySelectorAll('#dashboardModule .stat-change');
    const totalStudents = overview.totalStudents ?? stats.totalStudents ?? 0;
    const totalTeachers = overview.totalTeachers ?? stats.totalTeachers ?? 0;
    let courseCount = overview.totalCourses ?? 0;
    let revenue = Number(overview.totalRevenue ?? 0);

    if (overviewResult.status !== 'fulfilled' || overview.totalCourses == null || overview.totalRevenue == null) {
      const courses = await apiGet('/admin/courses?size=1');
      const fees = await apiGet('/admin/fees');
      courseCount = Number(courses.totalElements ?? courseCount);
      revenue = fees.filter(fee => fee.paid).reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    }

    if (statValues[0]) statValues[0].textContent = totalStudents;
    const studentNavCount = document.getElementById('studentNavCount');
    const staffNavCount = document.getElementById('staffNavCount');
    if (studentNavCount) studentNavCount.textContent = totalStudents;
    if (staffNavCount) staffNavCount.textContent = totalTeachers;
    if (statValues[1]) statValues[1].textContent = courseCount;
    if (statValues[2]) statValues[2].textContent = totalTeachers;
    if (statValues[3]) statValues[3].textContent = `UGX ${revenue.toLocaleString()}`;

    const courseNavCount = document.getElementById('courseNavCount');
    if (courseNavCount) courseNavCount.textContent = courseCount;

    statChanges.forEach(el => { el.textContent = ''; });
    renderRecentStudents();
  } catch (err) {
    console.error('Failed to load dashboard', err);
  }
}

async function loadAdmissionApplications() {
  const tbody = document.querySelector('#admissionsTable tbody');
  const status = document.getElementById('admissionQueueStatus');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="11">Loading applications…</td></tr>';
  await loadAdmissionDocumentRequirements();
  setAdminStatus('admissionQueueStatus', 'Loading applications…', 'info');
  const selectedStatus = document.getElementById('admissionStatusFilter')?.value || '';
  const query = selectedStatus ? `?status=${encodeURIComponent(selectedStatus)}` : '';
  try {
    const applications = await apiGet(`/admissions/applications${query}`);
    const reviewable = applications.filter(application =>
      application.status === 'SUBMITTED' || application.status === 'UNDER_REVIEW');
    const admissionsBadge = document.getElementById('admissionsNavCount');
    if (admissionsBadge && !selectedStatus) admissionsBadge.textContent = reviewable.length;
    tbody.innerHTML = applications.length ? applications.map(application => {
      const canDecide = application.status === 'SUBMITTED' || application.status === 'UNDER_REVIEW';
      const actions = canDecide
        ? `<div class="row-actions"><button class="btn-small" type="button" data-csp-action="decideAdmission" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(application.id),('ACCEPTED')]))}">Accept</button><button class="btn-small danger" type="button" data-csp-action="decideAdmission" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(application.id),('REJECTED')]))}">Reject</button></div>`
        : application.status === 'ACCEPTED' && application.enrolled
          ? '<span class="badge success">Enrolled</span>'
          : application.status === 'ACCEPTED'
            ? `<button class="btn-small" type="button" data-csp-action="enrollAcceptedApplication" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(application.id)]))}">Enroll student</button>`
          : `<span class="muted">${escapeHtml(application.status)}</span>`;
      const route = application.recommendedRoute
        ? `${escapeHtml(application.qualificationLevel || '')} → ${escapeHtml(application.recommendedRoute)}<br><small>${escapeHtml(application.qualificationReviewStatus || 'PENDING')}</small>`
        : '<span class="muted">No UNEB result</span>';
      return `<tr><td>${escapeHtml(application.applicationNumber)}</td><td>${escapeHtml(application.applicantName)}</td><td>${escapeHtml(application.email)}${application.phone ? `<br>${escapeHtml(application.phone)}` : ''}</td><td>${escapeHtml(application.programName)}</td><td>${escapeHtml(application.academicYearName || application.academicYearId)}</td><td>${route}</td><td>${escapeHtml(String(application.submittedAt || '').slice(0, 10) || '—')}</td><td><span class="badge ${application.status === 'ACCEPTED' ? 'success' : application.status === 'REJECTED' ? 'danger' : 'pending'}">${escapeHtml(application.status)}</span></td><td>${escapeHtml(application.reviewerNotes || '—')}</td><td><button class="btn-small" type="button" data-csp-action="viewAdmissionDocuments" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(application.id)]))}">View files</button></td><td>${actions}</td></tr>`;
    }).join('') : '<tr><td colspan="11">No applications found for this status.</td></tr>';
    setAdminStatus('admissionQueueStatus', `${applications.length} application${applications.length === 1 ? '' : 's'} loaded; ${reviewable.length} awaiting decision.`, 'success');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="11">${escapeHtml(err.message || 'Unable to load applications.')}</td></tr>`;
    if (status) setAdminStatus('admissionQueueStatus', err.message || 'Unable to load applications.', 'error');
    const admissionsBadge = document.getElementById('admissionsNavCount');
    if (admissionsBadge) admissionsBadge.textContent = '!';
  }
}

async function loadAdmissionDocumentRequirements() {
  const tbody = document.querySelector('#admissionDocumentRequirementsTable tbody');
  if (!tbody) return;
  try {
    const requirements = await apiGet('/admissions/document-requirements');
    tbody.innerHTML = requirements.length ? requirements.map(requirement => `
      <tr>
        <td>${escapeHtml(requirement.name)}</td>
        <td>${escapeHtml(requirement.description || '—')}</td>
        <td>${requirement.required ? 'Required' : 'Optional'}</td>
        <td>${requirement.active ? 'Active' : 'Inactive'}</td>
        <td><button class="btn-small" type="button"
          data-csp-action="setAdmissionDocumentRequirementActive" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(requirement.id),(!requirement.active)]))}">
          ${requirement.active ? 'Deactivate' : 'Activate'}
        </button></td>
      </tr>`).join('') : '<tr><td colspan="5">No document requirements configured.</td></tr>';
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="5">${escapeHtml(error.message || 'Unable to load document requirements.')}</td></tr>`;
  }
}

document.getElementById('admissionDocumentRequirementForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  try {
    await apiFetch('/admissions/document-requirements', {
      method: 'POST',
      body: JSON.stringify({
        name: String(data.get('name') || '').trim(),
        description: String(data.get('description') || '').trim(),
        required: data.has('required'),
        sortOrder: Number(data.get('sortOrder') || 0),
      }),
    });
    form.reset();
    form.elements.sortOrder.value = '0';
    form.elements.required.checked = true;
    await loadAdmissionDocumentRequirements();
  } catch (error) {
    alert(error.message || 'Unable to add this document requirement.');
  }
});

async function setAdmissionDocumentRequirementActive(id, active) {
  try {
    await apiFetch(`/admissions/document-requirements/${id}/active?active=${active}`, { method: 'PATCH' });
    await loadAdmissionDocumentRequirements();
  } catch (error) {
    alert(error.message || 'Unable to update the document requirement.');
  }
}

async function viewAdmissionDocuments(applicationId) {
  try {
    const [documents, qualification] = await Promise.all([
      apiGet(`/admissions/applications/${applicationId}/documents`),
      apiGet(`/admissions/applications/${applicationId}/qualification`).catch(() => ({ present: false })),
    ]);
    const rows = documents.length ? documents.map(document => `
      <tr><td>${escapeHtml(document.requirementName)}</td>
        <td>${document.required ? 'Required' : 'Optional'}</td>
        <td>${escapeHtml(document.uploadedAt || '')}</td>
        <td><button class="btn-small" type="button"
        data-csp-action="downloadAdmissionDocument" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(applicationId),(document.id)]))}">
          Download</button></td></tr>`).join('')
      : '<tr><td colspan="4">No documents have been uploaded.</td></tr>';
    const qualificationPanel = qualification?.present ? `
      <section class="settings-card">
        <h3>UNEB qualification and route review</h3>
        <dl class="qualification-review-details">
          <dt>Level</dt><dd>${escapeHtml(qualification.qualificationLevel)}</dd>
          <dt>Index number</dt><dd>${escapeHtml(qualification.indexNumber)}</dd>
          <dt>Examination year</dt><dd>${escapeHtml(String(qualification.examinationYear || ''))}</dd>
          <dt>Passed subjects / principal passes</dt><dd>${escapeHtml(qualification.passedSubjectCount !== '' ? String(qualification.passedSubjectCount) : String(qualification.principalPassCount || ''))}</dd>
          <dt>Subjects and grades</dt><dd>${escapeHtml(qualification.subjectResults || 'Not provided')}</dd>
          <dt>Evidence status</dt><dd>${escapeHtml(qualification.evidenceStatus)}</dd>
          <dt>Recommended route</dt><dd>${escapeHtml(qualification.recommendedRoute)}</dd>
          <dt>Policy outcome</dt><dd>${escapeHtml(qualification.ruleOutcome || 'No rule outcome')}</dd>
          <dt>Policy version</dt><dd>${escapeHtml(qualification.policyVersion)}</dd>
          <dt>Review status</dt><dd>${escapeHtml(qualification.reviewStatus)}</dd>
        </dl>
        <div class="field-grid">
          <label>Reviewer route
            <select id="qualificationReviewRoute">
              <option value="CERTIFICATE" ${qualification.recommendedRoute === 'CERTIFICATE' ? 'selected' : ''}>Certificate</option>
              <option value="DIPLOMA" ${qualification.recommendedRoute === 'DIPLOMA' ? 'selected' : ''}>Diploma</option>
              <option value="DEGREE" ${qualification.recommendedRoute === 'DEGREE' ? 'selected' : ''}>Degree</option>
              <option value="MANUAL_REVIEW" ${qualification.recommendedRoute === 'MANUAL_REVIEW' ? 'selected' : ''}>Manual review</option>
              <option value="NOT_ELIGIBLE" ${qualification.recommendedRoute === 'NOT_ELIGIBLE' ? 'selected' : ''}>Not eligible</option>
            </select>
          </label>
          <label><input id="qualificationReviewEligible" type="checkbox" ${qualification.eligible ? 'checked' : ''}> Mark eligible for this route</label>
          <label>Review note<textarea id="qualificationReviewNote" maxlength="2000" rows="3">${escapeHtml(qualification.reviewNote || '')}</textarea></label>
        </div>
        <div class="row-actions">
          <button class="btn-small" type="button" data-csp-action="reviewAdmissionQualification" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(applicationId),('VERIFIED')]))}">Verify evidence</button>
          <button class="btn-small danger" type="button" data-csp-action="reviewAdmissionQualification" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(applicationId),('REJECTED')]))}">Reject evidence</button>
          <button class="btn-small" type="button" data-csp-action="reviewAdmissionQualification" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(applicationId),('MANUAL_REVIEW')]))}">Keep for manual review</button>
        </div>
      </section>` : '<p>No UNEB qualification record was submitted with this application.</p>';
    openModal(`<button type="button" class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</button>
      <h2>Application documents</h2>
      <p>Document completeness is for reviewer consideration and does not automatically decide the application.</p>
      ${qualificationPanel}
      <div class="roster-wrap"><table class="table admin-table">
        <thead><tr><th>Requirement</th><th>Type</th><th>Uploaded</th><th>File</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`);
  } catch (error) {
    alert(error.message || 'Unable to load application documents.');
  }
}

async function reviewAdmissionQualification(applicationId, reviewStatus) {
  try {
    const route = document.getElementById('qualificationReviewRoute')?.value || 'MANUAL_REVIEW';
    const eligible = document.getElementById('qualificationReviewEligible')?.checked === true;
    const note = document.getElementById('qualificationReviewNote')?.value.trim() || '';
    await apiFetch(`/admissions/applications/${applicationId}/qualification`, {
      method: 'PATCH',
      body: JSON.stringify({
        reviewStatus,
        recommendedRoute: route,
        eligible,
        reviewNote: note,
      }),
    });
    closeModal();
    await loadAdmissionApplications();
    setAdminStatus('admissionQueueStatus', `UNEB qualification ${reviewStatus.toLowerCase().replace('_', ' ')}.`, 'success');
  } catch (error) {
    setAdminStatus('admissionQueueStatus', error.message || 'Unable to review qualification evidence.', 'error');
  }
}

async function downloadAdmissionDocument(applicationId, documentId) {
  try {
    const response = await apiFetch(`/admissions/applications/${applicationId}/documents/${documentId}/download`);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `admission-document-${documentId}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    alert(error.message || 'Unable to download this document.');
  }
}

async function decideAdmission(id, decision) {
  const decisionLabel = decision === 'ACCEPTED' ? 'Accept application' : 'Reject application';
  const reviewerNotes = await requestAdminNotes(decisionLabel, 'Reviewer notes (optional)');
  if (reviewerNotes === null) return;
  try {
    await apiFetch(`/admissions/applications/${id}/decision`, {
      method: 'PATCH',
      body: JSON.stringify({ status: decision, reviewerNotes }),
    });
    await loadAdmissionApplications();
    setAdminStatus('admissionQueueStatus', `Application ${decision.toLowerCase()}.`, 'success');
  } catch (err) {
    setAdminStatus('admissionQueueStatus', err.message || 'Unable to decide this application.', 'error');
  }
}

function requestAdminNotes(title, label) {
  if (pendingAdminInputResolver) return Promise.resolve(null);
  return new Promise(resolve => {
    pendingAdminInputResolver = resolve;
    openModal(`
      <span class="modal-close" data-csp-action="cancelAdminInput" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
      <h2>${escapeHtml(title)}</h2>
      <form id="adminInputForm" data-csp-action="submitAdminInput" data-csp-event="submit" data-csp-args="${encodeURIComponent(JSON.stringify([{"$mitCspArg":"event"}]))}">
        <div class="modal-field">
          <label for="adminInputValue">${escapeHtml(label)}</label>
          <textarea id="adminInputValue" name="value" maxlength="2000"></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-csp-action="cancelAdminInput" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
          <button type="submit" class="btn-primary">Confirm</button>
        </div>
      </form>
    `);
    document.getElementById('adminInputValue').focus();
  });
}

async function enrollAcceptedApplication(applicationId) {
  try {
    const candidates = await apiGet(`/admissions/applications/${applicationId}/enrollment-candidates`);
    if (!candidates.length) {
      const application = (await apiGet('/admissions/applications')).find(item => item.id === applicationId);
      if (!application) throw new Error('Admission application was not found.');
      openStudentForm({
        fullName: application.applicantName,
        email: application.email,
        phone: application.phone,
        className: application.programName,
      }, async studentDetails => {
        const response = await apiFetch(`/admissions/applications/${applicationId}/enroll-new`, {
          method: 'POST',
          body: JSON.stringify(studentDetails),
        });
        const credentials = await response.json();
          await loadAdmissionApplications();
        setAdminStatus(
          'admissionQueueStatus',
          `Student account created and applicant enrolled successfully.${automaticAssignmentStatus(credentials.automaticAssignments)}`,
          credentials.automaticAssignments?.skipped > 0 ? 'warning' : 'success',
        );
        return credentials;
      });
      return;
    }
    openAdmissionEnrollmentModal(applicationId, candidates);
  } catch (err) {
    setAdminStatus('admissionQueueStatus', err.message || 'Unable to load eligible student accounts.', 'error');
  }
}

function openAdmissionEnrollmentModal(applicationId, candidates) {
  const options = candidates.map(student => {
    const details = `${student.fullName} · ${student.username}${student.email ? ` · Contact email: ${student.email}` : ''}${student.registrationNumber ? ` · ${student.registrationNumber}` : ''}${student.enrolled ? ' · Already enrolled' : ''}`;
    return `<option value="${student.id}" ${student.enrolled ? 'disabled' : ''}>${escapeHtml(details)}</option>`;
  }).join('');
  const available = candidates.some(student => !student.enrolled);
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Enroll accepted applicant</h2>
    <p>Only active student accounts whose profile contact email matches the applicant email are shown.</p>
    <form id="admissionEnrollmentForm">
      <div class="modal-field">
        <label for="admissionStudentId">Student account</label>
        <select id="admissionStudentId" name="studentId" required ${available ? '' : 'disabled'}>
          <option value="">${available ? 'Select the matching student account' : 'Matching student is already enrolled'}</option>
          ${options}
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary" ${available ? '' : 'disabled'}>Confirm enrollment</button>
      </div>
    </form>
  `);
  document.getElementById('admissionEnrollmentForm').addEventListener('submit', async event => {
    event.preventDefault();
    const studentId = Number(new FormData(event.currentTarget).get('studentId'));
    if (!studentId) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await submitAdmissionEnrollment(applicationId, studentId);
      closeModal();
    } catch (err) {
      button.disabled = false;
      const message = document.createElement('p');
      message.className = 'teacher-status error';
      message.setAttribute('role', 'alert');
      message.textContent = err.message || 'Unable to enroll this student.';
      event.currentTarget.prepend(message);
    }
  });
}

async function submitAdmissionEnrollment(applicationId, studentId) {
  const response = await apiFetch(`/admissions/applications/${applicationId}/enroll`, {
    method: 'POST',
    body: JSON.stringify({ studentId }),
  });
  const enrollment = await response.json();
  await loadAdmissionApplications();
  setAdminStatus(
    'admissionQueueStatus',
    `Accepted applicant enrolled successfully.${automaticAssignmentStatus(enrollment.automaticAssignments)}`,
    enrollment.automaticAssignments?.skipped > 0 ? 'warning' : 'success',
  );
}

function renderSystemStatus(id, component) {
  const element = document.getElementById(id);
  if (!element) return;
  const status = component?.status || 'unknown';
  const unavailableFallback = 'Status unavailable';
  const detail = document.getElementById(`${id}Detail`);
  element.textContent = component?.label || unavailableFallback;
  const detailText = component?.detail
    || 'System status could not be retrieved. Retry the dashboard or check application logs.';
  element.title = detailText;
  if (detail) detail.textContent = detailText;
  element.classList.remove('online', 'warning', 'error');
  if (status === 'online' || status === 'configured') element.classList.add('online');
  else if (status === 'disabled' || status === 'incomplete'
    || status === 'not_configured' || status === 'untested') {
    element.classList.add('warning');
  } else element.classList.add('error');
}

function renderEmailDeliveryActivity(deliveries) {
  const container = document.getElementById('emailDeliveryActivity');
  if (!container) return;
  if (!Array.isArray(deliveries)) {
    container.innerHTML = '<p class="teacher-status error">Unable to load email delivery activity.</p>';
    return;
  }
  if (!deliveries.length) {
    container.innerHTML = '<p>No notification emails have been queued yet.</p>';
    return;
  }
  container.innerHTML = `<ul class="task-list">${deliveries.map(delivery => `
    <li class="task-item">
      <div class="task-info">
        <p class="task-title">Notification delivery #${Number(delivery.id)}</p>
        <p>${escapeHtml(delivery.status)} · ${Number(delivery.attemptCount)} attempt(s)</p>
        <p>${escapeHtml(delivery.sentAt || delivery.nextAttemptAt || delivery.createdAt || '')}</p>
        ${!isSystemAdministrator && delivery.status === 'FAILED'
          ? `<button class="btn-small" type="button" data-csp-action="retryEmailDelivery" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(delivery.id))]))}">Retry now</button>`
          : ''}
      </div>
    </li>`).join('')}</ul>`;
}

async function retryEmailDelivery(id) {
  if (!confirm('Reset this exhausted notification email and queue it for another retry?')) return;
  try {
    await apiFetch(`/admin/system/email-deliveries/${id}/retry`, { method: 'POST' });
    renderEmailDeliveryActivity(await apiGet('/admin/system/email-deliveries'));
  } catch (err) {
    alert(err.message || 'Unable to retry the email delivery.');
  }
}

async function renderRecentStudents() {
  const tbody = document.querySelector('#dashboardModule .card .table tbody');
  if (!tbody) return;
  try {
    const page = await apiGet('/admin/students?size=5&sort=id,desc');
    const students = page.content || [];
    if (!students.length) {
      tbody.innerHTML = `<tr><td class="csp-inline-6361c1afdccd" colspan="4">No students yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = students.map(s => `
      <tr>
        <td>${escapeHtml(s.fullName)}</td>
        <td>${escapeHtml(s.registrationNumber || s.userIdentifier || s.username)}</td>
        <td>${escapeHtml(s.className || '—')}</td>
        <td><span class="badge ${s.active ? 'active' : 'inactive'}">${s.active ? 'Active' : 'Deactivated'}</span></td>
      </tr>`).join('');
  } catch (err) {
    console.error('Failed to load recent students', err);
  }
}

// ===== STUDENTS =====
async function loadStudents(page = 0) {
  const tbody = document.querySelector('#studentsModule table tbody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td class="csp-inline-5a2dfef236e7" colspan="7">Loading…</td></tr>`;

  try {
    const query = document.querySelector('[data-admin-filter="student-search"]')?.value.trim() || '';
    const active = document.querySelector('[data-admin-filter="student-status"]')?.value || '';
    const params = new URLSearchParams({ page: String(page), size: '20', sort: 'id' });
    if (query) params.set('q', query);
    if (active) params.set('active', active);
    const data = await apiGet(`/admin/students?${params.toString()}`);
    const students = data.content || [];

    tbody.innerHTML = students.length ? students.map(s => `
      <tr>
        <td>${escapeHtml(s.registrationNumber || '—')}</td>
        <td>${escapeHtml(s.fullName)}</td>
        <td>${escapeHtml(s.className || '—')}</td>
        <td>${escapeHtml(s.cgpa != null ? Number(s.cgpa).toFixed(2) : '—')}</td>
        <td>${escapeHtml(s.email || '—')}</td>
        <td><span class="badge ${s.active ? 'active' : 'inactive'}">${s.active ? 'Active' : 'Deactivated'}</span></td>
        <td>
          <button class="btn-small edit" data-csp-action="openEditStudentModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Edit</button>
          <button class="btn-small" data-csp-action="viewStudentCgpa" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">CGPA</button>
          <button class="btn-small" data-csp-action="openStudentGraduationAudit" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Grad audit</button>
          <button class="btn-small" data-csp-action="openStudentLifecycleModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Lifecycle</button>
          <button class="btn-small" data-csp-action="openStudentTransferModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Transfer</button>
          <button class="btn-small" data-csp-action="recalculateStudentCgpa" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Recalculate</button>
          ${s.active ? `<button class="btn-small delete" data-csp-action="confirmDeactivateStudent" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id),('${escapeHtml(s.fullName)}')]))}">Deactivate</button>` : `<button class="btn-small" data-csp-action="restoreStudent" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(s.id)]))}">Restore</button>`}
        </td>
      </tr>`).join('') : `<tr><td class="csp-inline-6361c1afdccd" colspan="7">No students admitted yet.</td></tr>`;

    renderPagination('studentsModule', data, loadStudents);
    window._studentsCache = students;
  } catch (err) {
    tbody.innerHTML = `<tr><td class="csp-inline-0b92b7dfc2db" colspan="7">${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderPagination(moduleId, page, reloadFn) {
  const moduleEl = document.getElementById(moduleId);
  let container = moduleEl.querySelector('.pagination-controls');
  if (!container) {
    container = document.createElement('div');
    container.className = 'pagination-controls';
    moduleEl.appendChild(container);
  }
  const current = page.number ?? 0;
  const total = page.totalPages ?? 1;
  container.innerHTML = `
    <button ${current <= 0 ? 'disabled' : ''} id="pgPrev">← Prev</button>
    <span>Page ${current + 1} of ${Math.max(total, 1)} (${page.totalElements ?? 0} total)</span>
    <button ${current + 1 >= total ? 'disabled' : ''} id="pgNext">Next →</button>
  `;
  container.querySelector('#pgPrev')?.addEventListener('click', () => reloadFn(current - 1));
  container.querySelector('#pgNext')?.addEventListener('click', () => reloadFn(current + 1));
}

function openStudentForm(prefill = {}, onCreated = null) {
  const admissionEnrollment = Boolean(onCreated);
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Admit New Student</h2>
    <form id="admitStudentForm">
      <div class="modal-field"><label>Full Name *</label><input name="fullName" value="${escapeHtml(prefill.fullName || '')}" required></div>
      <div class="modal-field"><label>Username *</label><input name="username" required minlength="3"></div>
      ${admissionEnrollment
        ? '<p class="muted">A secure temporary password will be generated. If email delivery is configured, it will be sent to the student; otherwise, it will be shown once for private handoff. The student must change it before accessing student services.</p>'
        : '<div class="modal-field"><label>Password *</label><input name="password" type="password" required minlength="6"></div>'}
      <div class="modal-row">
        <div class="modal-field"><label>Account Email *</label><input name="email" type="email" maxlength="254" autocomplete="email" value="${escapeHtml(prefill.email || '')}" required><small>Used for sign-in and password recovery; it also initializes the profile contact email. These can be updated separately later.</small></div>
        <div class="modal-field"><label>Phone</label><input name="phone" value="${escapeHtml(prefill.phone || '')}"></div>
      </div>
      <div class="modal-field"><label>Class / Program</label><input name="className" value="${escapeHtml(prefill.className || '')}" placeholder="e.g. B.IT Year 2"></div>
      ${admissionEnrollment ? '' : `
        <div class="modal-field"><label for="admitProgram">Programme *</label><select id="admitProgram" name="programId" required><option value="">Loading programmes…</option></select></div>
        <div class="modal-field"><label for="admitAcademicYear">Academic year *</label><select id="admitAcademicYear" name="academicYearId" required><option value="">Loading academic year…</option></select></div>
      `}
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary">${onCreated ? 'Create account and enroll' : 'Admit Student'}</button>
      </div>
    </form>
  `);
  if (!admissionEnrollment) {
    Promise.all([
      apiGet('/public/admissions/programs'),
      apiGet('/public/admissions/academic-year'),
    ]).then(([programs, year]) => {
      const programSelect = document.getElementById('admitProgram');
      const yearSelect = document.getElementById('admitAcademicYear');
      if (!programSelect || !yearSelect) return;
      programSelect.replaceChildren(new Option('Select a programme', ''));
      programs.forEach(program => programSelect.add(new Option(`${program.code} · ${program.name}`, program.id)));
      yearSelect.replaceChildren(new Option(year.name || 'No active academic year', year.id || ''));
      if (!year.id) yearSelect.setCustomValidity('An active academic year must be configured before admission.');
    }).catch(error => {
      const form = document.getElementById('admitStudentForm');
      if (form) {
        const status = document.createElement('p');
        status.className = 'error';
        status.textContent = `Admission choices could not be loaded: ${error.message}`;
        form.prepend(status);
      }
    });
  }
  document.getElementById('admitStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const studentDetails = {
        fullName: fd.get('fullName'), username: fd.get('username'),
        ...(admissionEnrollment ? {} : { password: fd.get('password') }),
        ...(admissionEnrollment ? {} : { className: fd.get('className') }),
        ...(admissionEnrollment ? {} : {
          programId: Number(fd.get('programId')),
          academicYearId: Number(fd.get('academicYearId')),
        }),
        email: fd.get('email'), phone: fd.get('phone'),
      };
      if (onCreated) {
        const credentials = await onCreated(studentDetails);
        closeModal();
        await loadStudents();
        showAdmissionCredentials(credentials);
        return;
      }
      await apiFetch('/admin/students/admit', {
        method: 'POST',
        body: JSON.stringify(studentDetails),
      });
      closeModal();
      await loadStudents();
    } catch (err) { alert(err.message); }
  });
}

function showAdmissionCredentials(credentials) {
  const loginUrl = `${window.location.origin}/index.html`;
  const emailSent = credentials.emailSent === true;
  const deliveryMessage = credentials.emailDeliveryMessage
    || (emailSent
      ? 'One-time sign-in details were emailed to the applicant.'
      : 'Email is unavailable. Share the temporary password privately with the student.');
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Student account ready</h2>
    <p>${escapeHtml(deliveryMessage)}</p>
    <div class="modal-field"><label for="admissionLoginUrl">Student sign-in page</label><input id="admissionLoginUrl" value="${escapeHtml(loginUrl)}" readonly></div>
    <div class="modal-field"><label for="admissionUsername">Username</label><input id="admissionUsername" value="${escapeHtml(credentials.username)}" readonly></div>
    ${emailSent
      ? '<p>The student must sign in with the emailed temporary password and choose a new password before accessing student services.</p>'
      : `<div class="modal-field"><label for="admissionTemporaryPassword">Temporary password (one-time display)</label><input id="admissionTemporaryPassword" value="${escapeHtml(credentials.temporaryPassword || '')}" readonly></div>`}
    <p id="admissionCredentialCopyStatus" role="status" aria-live="polite"></p>
    <div class="modal-actions">
      ${emailSent ? '' : '<button type="button" class="btn-secondary" id="copyAdmissionCredentials">Copy sign-in details</button>'}
      <button type="button" class="btn-primary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Done</button>
    </div>
  `);
  const copyButton = document.getElementById('copyAdmissionCredentials');
  if (copyButton) copyButton.addEventListener('click', async () => {
    const details = `Student sign-in: ${loginUrl}\nUsername: ${credentials.username}\nTemporary password: ${credentials.temporaryPassword}`;
    const status = document.getElementById('admissionCredentialCopyStatus');
    try {
      await navigator.clipboard.writeText(details);
      status.textContent = 'Sign-in details copied. Share them privately and do not store the temporary password.';
    } catch {
      status.textContent = 'Could not access clipboard. Copy the fields individually and share them privately.';
    }
  });
}

function openEditStudentModal(id) {
  const student = (window._studentsCache || []).find(s => s.id === id);
  if (!student) return;
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Edit Student</h2>
    <form id="editStudentForm">
      <div class="modal-field"><label>Full Name *</label><input name="fullName" value="${escapeHtml(student.fullName)}" required></div>
      <div class="modal-field"><label>Class / Program</label><input name="className" value="${escapeHtml(student.className || '')}"></div>
      <p class="muted">Contact email is separate from the account email used for sign-in and password recovery.</p>
      <div class="modal-row">
        <div class="modal-field"><label>Contact Email</label><input name="email" type="email" value="${escapeHtml(student.email || '')}"></div>
        <div class="modal-field"><label>Phone</label><input name="phone" value="${escapeHtml(student.phone || '')}"></div>
      </div>
      <div class="modal-field"><label>Address</label><textarea name="address" rows="2">${escapeHtml(student.address || '')}</textarea></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary">Save Changes</button>
      </div>
    </form>
  `);
  document.getElementById('editStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiFetch(`/admin/students/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fd.get('fullName'), className: fd.get('className'),
          email: fd.get('email'), phone: fd.get('phone'), address: fd.get('address'),
        }),
      });
      closeModal();
      loadStudents();
    } catch (err) { alert(err.message); }
  });
}

const studentLifecycleTransitions = {
  ACTIVE: ['DEFERRED', 'SUSPENDED', 'WITHDRAWN', 'GRADUATED'],
  DEFERRED: ['ACTIVE', 'SUSPENDED', 'WITHDRAWN'],
  SUSPENDED: ['ACTIVE', 'WITHDRAWN'],
  GRADUATED: ['ALUMNI'],
  WITHDRAWN: [],
  ALUMNI: [],
};

async function openStudentGraduationAudit(studentId) {
  try {
    const enrollments = (await apiGet(`/admin/students/${studentId}/programs`))
      .filter(enrollment => enrollment.status === 'ACTIVE');
    if (!enrollments.length) {
      alert('A graduation audit requires an active programme enrollment.');
      return;
    }
    const audits = await Promise.all(enrollments.map(async enrollment => ({
      enrollment,
      audit: await apiGet(`/academic-records/${studentId}/degree-audit?programId=${encodeURIComponent(enrollment.programId)}&academicYearId=${encodeURIComponent(enrollment.academicYearId)}`),
    })));
    const renderAudit = ({ enrollment, audit }, index) => {
      const blockers = [];
      if (!audit.academicRequirementsMet) blockers.push(`${audit.completedRequiredCourses}/${audit.requiredCourses} required courses complete`);
      if (!audit.directoryActive) blockers.push('programme directory is inactive');
      if (audit.activeFinancialHold) blockers.push('active financial hold');
      if (audit.outstandingFees) blockers.push('outstanding fees');
      if (!audit.requiredCourses) blockers.push('programme curriculum has no required courses');
      const eligible = audit.eligibleForGraduation === true;
      return `
        <section class="lifecycle-audit-card">
          <h3>${escapeHtml(enrollment.programName)} · ${escapeHtml(enrollment.academicYearName)}</h3>
          <p><strong>Academic requirements:</strong> ${audit.academicRequirementsMet ? 'Complete' : 'Incomplete'}</p>
          <p><strong>Financial clearance:</strong> ${audit.financialClearanceGranted ? 'Clear' : 'Not clear'}</p>
          <p><strong>Directory:</strong> ${audit.directoryActive ? 'Active' : 'Inactive'}</p>
          ${blockers.length ? `<p><strong>Blockers:</strong> ${escapeHtml(blockers.join('; '))}</p>` : ''}
          ${audit.missingRequiredCourses.length
            ? `<ul>${audit.missingRequiredCourses.map(course => `<li>${escapeHtml(course.courseCode)} — ${escapeHtml(course.courseName)}</li>`).join('')}</ul>`
            : ''}
          <button type="button" class="btn-primary" data-graduate-enrollment="${index}" ${eligible ? '' : 'disabled'}>
            ${eligible ? 'Approve graduation' : 'Not eligible'}
          </button>
        </section>`;
    };

    openModal(`
      <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
      <h2>Graduation Clearance</h2>
      <p>Graduation is available only when all required approved courses are complete, the programme directory is active, and financial clearance is granted.</p>
      ${audits.map(renderAudit).join('')}
    `);
    document.querySelectorAll('[data-graduate-enrollment]').forEach(button => {
      button.addEventListener('click', async () => {
        const index = Number(button.dataset.graduateEnrollment);
        const { enrollment } = audits[index];
        if (!confirm(`Approve graduation for ${enrollment.programName} (${enrollment.academicYearName})?`)) return;
        try {
          await apiFetch(`/admin/students/${studentId}/status`, {
            method: 'POST',
            body: JSON.stringify({
              programId: enrollment.programId,
              academicYearId: enrollment.academicYearId,
              status: 'GRADUATED',
              reason: 'Graduation approved after successful academic and financial clearance audit.',
            }),
          });
          closeModal();
          await loadStudents();
        } catch (err) {
          alert(err.message || 'Unable to approve graduation.');
        }
      });
    });
  } catch (err) {
    alert(err.message || 'Unable to load graduation clearance.');
  }
}

async function openStudentLifecycleModal(studentId) {
  try {
    const [enrollments, history] = await Promise.all([
      apiGet(`/admin/students/${studentId}/programs`),
      apiGet(`/admin/students/${studentId}/status-history`),
    ]);
    if (!enrollments.length) {
      openModal(`
        <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
        <h2>Student Status History</h2>
        <p>This student has no programme enrollments available for a status change.</p>
        ${renderStudentStatusHistory(history)}
      `);
      return;
    }

    openModal(`
      <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
      <h2>Student Programme Status</h2>
      <form id="studentLifecycleForm">
        <div class="modal-field">
          <label for="lifecycleEnrollment">Programme enrollment *</label>
          <select id="lifecycleEnrollment" required>
            ${enrollments.map((enrollment, index) => `
              <option value="${index}">
                ${escapeHtml(enrollment.programName)} — ${escapeHtml(enrollment.academicYearName)}
                (${escapeHtml(enrollment.status)})
              </option>`).join('')}
          </select>
        </div>
        <div class="modal-field">
          <label for="lifecycleStatus">New status *</label>
          <select id="lifecycleStatus" required></select>
        </div>
        <div class="modal-field">
          <label for="lifecycleReason">Reason for decision *</label>
          <textarea id="lifecycleReason" rows="3" maxlength="2000" required></textarea>
        </div>
        <p id="lifecycleMessage" class="muted" role="status"></p>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
          <button type="submit" class="btn-primary">Update Status</button>
        </div>
      </form>
      <section class="lifecycle-audit-card">
        <h3>Academic progression</h3>
        <p>New admissions start in semester 1. Update a student’s current semester after reviewing academic progression; required courses are assigned when an open-term assignment runs.</p>
        ${enrollments.some(enrollment => enrollment.status === 'ACTIVE') ? `
          <form id="studentProgramSemesterForm">
            <div class="modal-field">
              <label for="semesterEnrollment">Active programme enrollment *</label>
              <select id="semesterEnrollment" required>
                ${enrollments.map((enrollment, index) => `
                  <option value="${index}" ${enrollment.status !== 'ACTIVE' ? 'disabled' : ''}>
                    ${escapeHtml(enrollment.programName)} — ${escapeHtml(enrollment.academicYearName)}
                    (${escapeHtml(enrollment.status)}, semester ${escapeHtml(enrollment.currentSemester ?? 1)})
                  </option>`).join('')}
              </select>
            </div>
            <div class="modal-field">
              <label for="currentSemester">Current semester *</label>
              <input id="currentSemester" type="number" min="1" step="1" value="1" required>
            </div>
            <p id="studentProgramSemesterMessage" class="muted" role="status"></p>
            <div class="modal-actions">
              <button type="button" class="btn-secondary" id="checkProgressionRecommendation">Check progression eligibility</button>
              <button type="submit" class="btn-primary">Save semester and assign courses</button>
            </div>
          </form>
        ` : '<p>No active programme enrollment is available for semester assignment.</p>'}
      </section>
      ${renderStudentStatusHistory(history)}
    `);

    const enrollmentSelect = document.getElementById('lifecycleEnrollment');
    const statusSelect = document.getElementById('lifecycleStatus');
    const message = document.getElementById('lifecycleMessage');
    const semesterEnrollmentSelect = document.getElementById('semesterEnrollment');
    const semesterInput = document.getElementById('currentSemester');
    const semesterMessage = document.getElementById('studentProgramSemesterMessage');
    const updateSemesterInput = () => {
      if (!semesterEnrollmentSelect || !semesterInput) return;
      const selected = enrollments[Number(semesterEnrollmentSelect.value)];
      semesterInput.value = String(selected?.currentSemester || 1);
    };
    semesterEnrollmentSelect?.addEventListener('change', updateSemesterInput);
    updateSemesterInput();

    document.getElementById('checkProgressionRecommendation')?.addEventListener('click', async () => {
      const selected = enrollments[Number(semesterEnrollmentSelect.value)];
      if (!selected || selected.status !== 'ACTIVE') return;
      const button = document.getElementById('checkProgressionRecommendation');
      button.disabled = true;
      try {
        const recommendation = await apiGet(
          `/admin/students/${studentId}/programs/${selected.id}/progression-recommendation`,
        );
        const nextStep = recommendation.eligible
          ? ` Registrar approval is still required; set the semester above to ${recommendation.recommendedSemester} and save to approve.`
          : '';
        const missing = recommendation.incompleteRequiredCourses?.length
          ? ` Incomplete required courses: ${recommendation.incompleteRequiredCourses.join(', ')}.`
          : '';
        semesterMessage.textContent = `${recommendation.message}${missing}${nextStep}`;
        semesterMessage.className = recommendation.eligible
          ? 'teacher-status success'
          : 'teacher-status warning';
      } catch (err) {
        semesterMessage.textContent = err.message || 'Unable to check progression eligibility.';
        semesterMessage.className = 'teacher-status error';
        semesterMessage.setAttribute('role', 'alert');
      } finally {
        button.disabled = false;
      }
    });

    document.getElementById('studentProgramSemesterForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const selected = enrollments[Number(semesterEnrollmentSelect.value)];
      if (!selected || selected.status !== 'ACTIVE') return;
      try {
        const response = await apiFetch(
          `/admin/students/${studentId}/programs/${selected.id}/semester`,
          {
            method: 'PATCH',
            body: JSON.stringify({ currentSemester: Number(semesterInput.value) }),
          },
        );
        const result = await response.json();
        const summary = result.automaticAssignments || {};
        selected.currentSemester = result.enrollment?.currentSemester ?? Number(semesterInput.value);
        semesterMessage.textContent = `Semester saved.${automaticAssignmentStatus(summary)}`;
        semesterMessage.className = summary.skipped > 0 ? 'teacher-status warning' : 'teacher-status success';
      } catch (err) {
        semesterMessage.textContent = err.message || 'Unable to update the student’s current semester.';
        semesterMessage.className = 'teacher-status error';
        semesterMessage.setAttribute('role', 'alert');
      }
    });

    const updateAvailableStatuses = () => {
      const selected = enrollments[Number(enrollmentSelect.value)];
      const allowed = studentLifecycleTransitions[selected.status] || [];
      statusSelect.innerHTML = allowed.length
        ? allowed.map(status => `<option value="${status}">${status}</option>`).join('')
        : '<option value="">No status changes allowed</option>';
      statusSelect.disabled = allowed.length === 0;
      message.textContent = allowed.length
        ? `Current status: ${selected.status}`
        : `${selected.status} is a final status; no further status changes are available.`;
      document.querySelector('#studentLifecycleForm button[type="submit"]').disabled = allowed.length === 0;
    };
    enrollmentSelect.addEventListener('change', updateAvailableStatuses);
    updateAvailableStatuses();

    document.getElementById('studentLifecycleForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const selected = enrollments[Number(enrollmentSelect.value)];
      try {
        const response = await apiFetch(`/admin/students/${studentId}/status`, {
          method: 'POST',
          body: JSON.stringify({
            programId: selected.programId,
            academicYearId: selected.academicYearId,
            status: statusSelect.value,
            reason: document.getElementById('lifecycleReason').value,
          }),
        });
        const result = await response.json();
        closeModal();
        await loadStudents();
        const summary = result.automaticAssignments;
        showAdminToast(
          `${result.message || 'Student status updated successfully.'}${automaticAssignmentStatus(summary)}`,
          summary?.skipped > 0 ? 'warning' : 'success',
        );
      } catch (err) {
        alert(err.message || 'Unable to update student status.');
      }
    });
  } catch (err) {
    alert(err.message || 'Unable to load student programme enrollments.');
  }
}

function renderStudentStatusHistory(history) {
  return `
    <h3>Status history</h3>
    <div class="roster-wrap">
      <table class="admin-table">
        <thead><tr><th>Changed</th><th>Status</th><th>Programme / Year</th><th>Changed by</th><th>Reason</th></tr></thead>
        <tbody>
          ${history.length ? history.map(item => `
            <tr>
              <td>${escapeHtml(item.changedAt || '—')}</td>
              <td>${escapeHtml(item.status)}</td>
              <td>${item.programName
                ? `${escapeHtml(item.programName)} / ${escapeHtml(item.academicYearName || '—')}`
                : 'Student-wide / legacy record'}</td>
              <td>${escapeHtml(item.changedBy || '—')}</td>
              <td>${escapeHtml(item.reason || '—')}</td>
            </tr>`).join('')
            : '<tr><td colspan="5">No status history is recorded.</td></tr>'}
        </tbody>
      </table>
    </div>
    <p class="muted">Showing the latest ${history.length} status changes (up to 100).</p>`;
}

async function openStudentTransferModal(studentId) {
  try {
    const [enrollments, options] = await Promise.all([
      apiGet(`/admin/students/${studentId}/programs`),
      apiGet(`/admin/students/${studentId}/transfer-options`),
    ]);
    const activeEnrollments = enrollments.filter(enrollment => enrollment.status === 'ACTIVE');
    if (!activeEnrollments.length) {
      alert('Only a student with an active programme enrollment can be transferred.');
      return;
    }
    if (!options.programs.length || !options.academicYears.length) {
      alert('Configure an active destination programme and academic year before transferring a student.');
      return;
    }

    openModal(`
      <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
      <h2>Transfer Student Programme</h2>
      <form id="studentTransferForm">
        <div class="modal-field">
          <label for="transferSourceEnrollment">Current enrollment *</label>
          <select id="transferSourceEnrollment" required>
            ${activeEnrollments.map((enrollment, index) => `
              <option value="${index}">
                ${escapeHtml(enrollment.programName)} — ${escapeHtml(enrollment.academicYearName)}
              </option>`).join('')}
          </select>
        </div>
        <div class="modal-field">
          <label for="transferDestinationProgram">Destination programme *</label>
          <select id="transferDestinationProgram" required></select>
        </div>
        <div class="modal-field">
          <label for="transferDestinationYear">Destination academic year *</label>
          <select id="transferDestinationYear" required>
            ${options.academicYears.map(year => `
              <option value="${year.id}">
                ${escapeHtml(year.name)} (${escapeHtml(year.startDate)} – ${escapeHtml(year.endDate)})
              </option>`).join('')}
          </select>
        </div>
        <div class="modal-field">
          <label for="transferReason">Transfer reason *</label>
          <textarea id="transferReason" rows="3" maxlength="1800" required></textarea>
        </div>
        <p class="muted">This closes the source enrollment as TRANSFERRED and creates an ACTIVE enrollment in the selected destination.</p>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
          <button type="submit" class="btn-primary">Complete Transfer</button>
        </div>
      </form>
    `);

    const sourceSelect = document.getElementById('transferSourceEnrollment');
    const destinationSelect = document.getElementById('transferDestinationProgram');
    const updateDestinationPrograms = () => {
      const source = activeEnrollments[Number(sourceSelect.value)];
      const destinations = options.programs.filter(program => program.id !== source.programId);
      destinationSelect.innerHTML = destinations.length
        ? destinations.map(program => `
          <option value="${program.id}">
            ${escapeHtml(program.code)} · ${escapeHtml(program.name)} — ${escapeHtml(program.departmentName)}
          </option>`).join('')
        : '<option value="">No other active programmes available</option>';
      destinationSelect.disabled = destinations.length === 0;
      document.querySelector('#studentTransferForm button[type="submit"]').disabled = destinations.length === 0;
    };
    sourceSelect.addEventListener('change', updateDestinationPrograms);
    updateDestinationPrograms();

    document.getElementById('studentTransferForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const source = activeEnrollments[Number(sourceSelect.value)];
      try {
        const response = await apiFetch(`/admin/students/${studentId}/transfer`, {
          method: 'POST',
          body: JSON.stringify({
            sourceProgramId: source.programId,
            sourceAcademicYearId: source.academicYearId,
            destinationProgramId: Number(destinationSelect.value),
            destinationAcademicYearId: Number(document.getElementById('transferDestinationYear').value),
            reason: document.getElementById('transferReason').value.trim(),
          }),
        });
        const result = await response.json();
        closeModal();
        await loadStudents();
        const summary = result.automaticAssignments;
        showAdminToast(
          `${result.message || 'Student programme transfer completed.'}${automaticAssignmentStatus(summary)}`,
          summary?.skipped > 0 ? 'warning' : 'success',
        );
      } catch (err) {
        alert(err.message || 'Unable to transfer student programme.');
      }
    });
  } catch (err) {
    alert(err.message || 'Unable to load student transfer options.');
  }
}

function confirmDeactivateStudent(id, name) {
  if (!confirm(`Deactivate ${name}? Their account will no longer be able to sign in.`)) return;
  apiFetch(`/admin/students/${id}`, { method: 'DELETE' })
    .then(() => loadStudents())
    .catch(err => alert(err.message));
}

async function restoreStudent(id) {
  try {
    const response = await apiFetch(`/admin/students/${id}/restore`, { method: 'POST' });
    const result = await response.json();
    await loadStudents();
    const summary = result.automaticAssignments;
    showAdminToast(
      `${result.message || 'Student account restored successfully.'}${automaticAssignmentStatus(summary)}`,
      summary?.skipped > 0 ? 'warning' : 'success',
    );
  }
  catch (err) { alert(err.message || 'Unable to restore student.'); }
}

async function viewStudentCgpa(id) {
  try {
    const result = await apiGet(`/admin/students/${id}/cgpa`);
    alert(`${result.fullName}\nCGPA: ${result.cgpa == null ? 'Not calculated' : Number(result.cgpa).toFixed(2)}`);
  } catch (err) { alert(err.message || 'Unable to load CGPA.'); }
}

async function recalculateStudentCgpa(id) {
  if (!confirm(`Recalculate CGPA for student #${id}?`)) return;
  try {
    await apiFetch(`/admin/students/${id}/calculate-cgpa`, { method: 'POST' });
    await viewStudentCgpa(id);
    loadStudents();
  } catch (err) { alert(err.message || 'Unable to recalculate CGPA.'); }
}

// ===== COURSES =====
async function loadCourses(page = 0) {
  const grid = document.querySelector('#coursesModule .courses-grid');
  if (!grid) return;
  grid.innerHTML = `<p class="csp-inline-b98d394f4bb4">Loading…</p>`;

  try {
    const [coursesPage, teachersPage, categories, courseUnits] = await Promise.all([
      apiGet(`/admin/courses?page=${page}&size=12&sort=id`),
      apiGet('/admin/teachers?size=200'),
      apiGet('/admin/course-categories'),
      apiGet('/admin/course-units'),
    ]);
    currentTeachers = teachersPage.content || [];
    window._courseCategories = categories.filter(category => category.active);
    const categoryFilter = document.querySelector('[data-admin-filter="course-category"]');
    if (categoryFilter) {
      const selectedCategory = categoryFilter.value;
      categoryFilter.innerHTML = '<option value="">All Categories</option>'
        + window._courseCategories.map(category =>
          `<option value="${escapeHtml(category.name.toLowerCase())}">${escapeHtml(category.name)}</option>`
        ).join('');
      categoryFilter.value = selectedCategory;
    }
    const courses = coursesPage.content || [];

    grid.innerHTML = courses.length ? courses.map(c => `
      <div class="course-card" data-category="${escapeHtml((c.category || 'OTHER').toLowerCase())}">
        <div class="course-header">
          <h3>${escapeHtml(c.courseCode || '—')} · ${escapeHtml(c.name)}</h3>
        </div>
        <div class="course-body">
          <p><strong>Category:</strong> ${escapeHtml(c.category || 'OTHER')}</p>
          <p><strong>Instructor:</strong> ${escapeHtml(c.teacherFullName || 'Unassigned')}</p>
          <p><strong>Course Units:</strong> ${c.credits ?? '—'}</p>
          <p><strong>Requirement:</strong> ${c.core ? 'Core course' : 'Elective / not designated core'}</p>
          <p><strong>Status:</strong> <span class="badge active">Active</span></p>
        </div>
        <div class="course-actions"><button class="btn-small edit" data-csp-action="editCourse" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(c.id)]))}">Edit</button><button class="btn-small" data-csp-action="viewCourseGrades" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(c.id)]))}">Grades</button><button class="btn-small" data-csp-action="configureCourseAssessments" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(c.id)]))}">Assessment structure</button></div>
      </div>`).join('') : `<p class="csp-inline-b98d394f4bb4">No courses created yet.</p>`;
    window._coursesCache = courses;
    window._courseUnitsCache = courseUnits;
    renderCourseUnits(courseUnits);
    // Credits and enrolled-student-count from the original static cards are omitted -
    // neither is tracked/exposed anywhere in the backend for course listings.

    renderPagination('coursesModule', coursesPage, loadCourses);
  } catch (err) {
    grid.innerHTML = `<p class="csp-inline-24287da44c73">${escapeHtml(err.message)}</p>`;
  }
}

function assessmentComponentRow(component = {}) {
  const types = ['COURSEWORK', 'FINAL_PAPER', 'OTHER'];
  return `<div class="assessment-component-row csp-inline-d4224d2a589f">
    <label>Code<input name="componentCode" maxlength="40" value="${escapeHtml(component.componentCode || '')}" required></label>
    <label>Name<input name="displayName" maxlength="120" value="${escapeHtml(component.displayName || '')}" required></label>
    <label>Type<select name="componentType">${types.map(type => `<option value="${type}" ${component.componentType === type ? 'selected' : ''}>${type.replace('_', ' ')}</option>`).join('')}</select></label>
    <label>Weight (%)<input name="weightPercentage" type="number" min="0.01" max="100" step="0.01" value="${escapeHtml(component.weightPercentage ?? '')}" required></label>
    <label>Maximum score<input name="maxScore" type="number" min="0.01" step="0.01" value="${escapeHtml(component.maxScore ?? '100')}" required></label>
    <button class="btn-secondary" type="button" data-remove-assessment-component>Remove</button>
  </div>`;
}

async function configureCourseAssessments(courseId) {
  let components;
  try {
    components = await apiGet(`/teacher/courses/${courseId}/assessment-components`);
  } catch (error) {
    alert(error.message || 'Unable to load the course assessment structure.');
    return;
  }
  openModal(`<button type="button" class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</button>
    <h2>Course assessment structure</h2>
    <p>Define course-specific components. Weights must total exactly 100%. Once any marks are submitted, the structure is locked to preserve result history.</p>
    <form id="courseAssessmentStructureForm">
      <div id="assessmentComponentRows">${(components.length ? components : [{}]).map(assessmentComponentRow).join('')}</div>
      <button id="addAssessmentComponentRow" type="button" class="btn-secondary">Add component</button>
      <p id="assessmentStructureStatus" role="status" aria-live="polite"></p>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button type="submit" class="btn-primary">Save assessment structure</button></div>
    </form>`);
  const form = document.getElementById('courseAssessmentStructureForm');
  document.getElementById('addAssessmentComponentRow').addEventListener('click', () => {
    document.getElementById('assessmentComponentRows').insertAdjacentHTML('beforeend', assessmentComponentRow());
  });
  form.addEventListener('click', event => {
    if (event.target.matches('[data-remove-assessment-component]')) {
      const rows = form.querySelectorAll('.assessment-component-row');
      if (rows.length === 1) return;
      event.target.closest('.assessment-component-row').remove();
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const status = document.getElementById('assessmentStructureStatus');
    const rows = [...form.querySelectorAll('.assessment-component-row')];
    const payload = rows.map(row => ({
      componentCode: row.querySelector('[name="componentCode"]').value.trim(),
      displayName: row.querySelector('[name="displayName"]').value.trim(),
      componentType: row.querySelector('[name="componentType"]').value,
      weightPercentage: Number(row.querySelector('[name="weightPercentage"]').value),
      maxScore: Number(row.querySelector('[name="maxScore"]').value),
    }));
    const weightTotal = payload.reduce((sum, component) => sum + component.weightPercentage, 0);
    if (Math.abs(weightTotal - 100) > 0.000001) {
      status.textContent = `Assessment component weights total ${weightTotal}%. They must total exactly 100%.`;
      status.className = 'teacher-status error';
      return;
    }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await apiFetch(`/admin/courses/${courseId}/assessment-components`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      status.textContent = 'Assessment structure saved.';
      status.className = 'teacher-status success';
      await new Promise(resolve => setTimeout(resolve, 500));
      closeModal();
    } catch (error) {
      status.textContent = error.message || 'Unable to save the assessment structure.';
      status.className = 'teacher-status error';
      button.disabled = false;
    }
  });
}

function renderCourseUnits(units) {
  const tbody = document.querySelector('#courseUnitsTable tbody');
  if (!tbody) return;
  tbody.innerHTML = units.length ? units.map(unit => `<tr>
    <td>${escapeHtml(unit.unitCode)} · ${escapeHtml(unit.name)}</td>
    <td>${escapeHtml(unit.courseCode)} · ${escapeHtml(unit.courseName)}</td>
    <td>${escapeHtml(unit.category)}</td>
    <td>${escapeHtml(unit.teacherName)}</td>
  </tr>`).join('') : '<tr><td colspan="4">No course units configured.</td></tr>';
}

async function loadCourseManagementOptions() {
  const [courses, teachers] = await Promise.all([
    fetchAllAdminPages('/admin/courses'),
    fetchAllAdminPages('/admin/teachers'),
  ]);
  currentTeachers = teachers;
  window._coursesCache = courses;
  return { courses, teachers };
}

async function loadActiveCourseCategories() {
  const categories = await apiGet('/admin/course-categories');
  window._courseCategories = categories.filter(category => category.active);
  return window._courseCategories;
}

async function openCourseUnitForm() {
  openModal('<h2>Add Course Unit</h2><p role="status">Loading courses and instructors…</p>');
  let courses;
  let teachers;
  try {
    ({ courses, teachers } = await loadCourseManagementOptions());
  } catch (error) {
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>Course units unavailable</h2><p role="alert">${escapeHtml(error.message || 'Could not load courses and instructors. Please try again.')}</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button><button type="button" class="btn-primary" data-csp-action="openCourseUnitForm" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Try again</button></div>`);
    return;
  }

  if (!courses.length) {
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>No courses to assign</h2><p>Create a course before adding its units. Once created, it will be available to all portal users in the course catalogue.</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button type="button" class="btn-primary" id="createCourseBeforeUnit">Create a course</button></div>`);
    document.getElementById('createCourseBeforeUnit').addEventListener('click', () => {
      openCourseForm();
    });
    return;
  }

  if (!teachers.length) {
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>No instructors available</h2><p>Add an instructor in Staff before creating a course unit.</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button type="button" class="btn-primary" id="openStaffFromCourseUnit">Open Staff</button></div>`);
    document.getElementById('openStaffFromCourseUnit').addEventListener('click', () => {
      closeModal();
      switchModule('staff');
    });
    return;
  }

  openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>Add Course Unit</h2>
    <form id="courseUnitForm">
      <div class="modal-field"><label for="courseUnitCode">Unit code *</label><input id="courseUnitCode" name="unitCode" maxlength="30" required></div>
      <div class="modal-field"><label for="courseUnitName">Unit name *</label><input id="courseUnitName" name="name" required></div>
      <div class="modal-field"><label for="courseUnitCourse">Course *</label><select id="courseUnitCourse" name="courseId" required><option value="">Choose a course…</option>${courses.map(course => `<option value="${course.id}">${escapeHtml(course.courseCode || '—')} · ${escapeHtml(course.name)}</option>`).join('')}</select></div>
      <div class="modal-field"><label for="courseUnitTeacher">Instructor *</label><select id="courseUnitTeacher" name="teacherId" required><option value="">Choose an instructor…</option>${teachers.map(teacher => `<option value="${teacher.id}">${escapeHtml(teacher.fullName)}</option>`).join('')}</select></div>
      <p id="courseUnitFormMessage" role="alert" hidden></p>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button class="btn-primary" type="submit">Create Unit</button></div>
    </form>`);
  document.getElementById('courseUnitForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const message = document.getElementById('courseUnitFormMessage');
    const submitButton = form.querySelector('[type="submit"]');
    if (!data.courseId || !data.teacherId) {
      message.textContent = 'Choose both a course and an instructor.';
      message.hidden = false;
      return;
    }
    submitButton.disabled = true;
    try {
      await apiFetch('/admin/course-units', { method: 'POST', body: JSON.stringify({
        unitCode: data.unitCode, name: data.name, courseId: Number(data.courseId), teacherId: Number(data.teacherId),
      }) });
      closeModal();
      await loadCourses();
    } catch (err) {
      message.textContent = err.message || 'Unable to create course unit. Please check the details and try again.';
      message.hidden = false;
      submitButton.disabled = false;
    }
  });
}

async function openCourseForm() {
  openModal('<h2>Add New Course</h2><p role="status">Loading instructors and categories…</p>');
  try {
    await Promise.all([loadCourseManagementOptions(), loadActiveCourseCategories()]);
  } catch (error) {
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>Course setup unavailable</h2><p role="alert">${escapeHtml(error.message || 'Could not load instructors and categories. Please try again.')}</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button><button type="button" class="btn-primary" data-csp-action="openCourseForm" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Try again</button></div>`);
    return;
  }

  if (!currentTeachers.length || !window._courseCategories.length) {
    const missing = [
      !currentTeachers.length ? 'instructor' : '',
      !window._courseCategories.length ? 'active course category' : '',
    ].filter(Boolean);
    const setupActions = [
      !currentTeachers.length ? '<button type="button" class="btn-primary" id="openCourseStaff">Open Staff</button>' : '',
      !window._courseCategories.length ? '<button type="button" class="btn-primary" id="openCourseCategories">Open Course Categories</button>' : '',
    ].filter(Boolean).join('');
    openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</span><h2>Course setup needs more information</h2><p>Add an ${escapeHtml(missing.join(' and '))} before creating a course.</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>${setupActions}</div>`);
    document.getElementById('openCourseStaff')?.addEventListener('click', () => {
      closeModal();
      switchModule('staff');
    });
    document.getElementById('openCourseCategories')?.addEventListener('click', () => {
      closeModal();
      switchModule('course-categories');
    });
    return;
  }

  const teacherOptions = currentTeachers.map(t => `<option value="${t.id}">${escapeHtml(t.fullName)}</option>`).join('');
  const categoryOptions = (window._courseCategories || []).map(category => `<option value="${category.id}">${escapeHtml(category.name)}</option>`).join('');
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Add New Course</h2>
    <form id="createCourseForm">
      <div class="modal-field"><label>Course Name *</label><input name="name" required></div>
      <div class="modal-row"><div class="modal-field"><label>Course Code *</label><input name="courseCode" placeholder="CSC201" required></div><div class="modal-field"><label>Category *</label><select name="categoryId" required><option value="">Choose a category…</option>${categoryOptions}</select></div></div>
      <div class="modal-row"><div class="modal-field"><label>Semester</label><input name="semester"></div><div class="modal-field"><label>Course Units</label><input name="credits" type="number" min="1" max="30" value="3" required></div></div>
      <div class="modal-field"><label><input name="core" type="checkbox" value="true"> Core course unit</label></div>
      <div class="modal-field">
        <label>Instructor *</label>
        <select name="teacherId" required>
          <option value="">Choose a teacher…</option>
          ${teacherOptions}
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary">Create Course</button>
      </div>
    </form>
  `);
  document.getElementById('createCourseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (!fd.get('teacherId') || !fd.get('categoryId')) { alert('Choose both an instructor and a course category.'); return; }
    try {
      await apiFetch('/admin/courses', {
        method: 'POST',
        body: JSON.stringify({ name: fd.get('name'), courseCode: fd.get('courseCode'), categoryId: Number(fd.get('categoryId')), teacherId: Number(fd.get('teacherId')), semester: fd.get('semester'), credits: Number(fd.get('credits') || 3), core: fd.get('core') === 'true' }),
      });
      closeModal();
      loadCourses();
    } catch (err) { alert(err.message); }
  });
}

async function loadCourseCategories() {
  const tbody = document.querySelector('#course-categoriesModule table tbody');
  if (!tbody) return;
  try {
    const categories = await apiGet('/admin/course-categories');
    window._allCourseCategories = categories;
    window._courseCategories = categories.filter(category => category.active);
    tbody.innerHTML = categories.length ? categories.map(category => `<tr>
      <td>${escapeHtml(category.code)}</td><td>${escapeHtml(category.name)}</td>
      <td><span class="badge ${category.active ? 'active' : 'inactive'}">${category.active ? 'Active' : 'Inactive'}</span></td>
      <td><button class="btn-small edit" data-csp-action="openEditCourseCategoryForm" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(category.id)]))}">Edit</button><button class="btn-small" data-csp-action="toggleCourseCategory" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(category.id),(!category.active)]))}">${category.active ? 'Deactivate' : 'Activate'}</button><button class="btn-small delete" data-csp-action="deleteCourseCategory" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(category.id)]))}">Delete</button></td>
    </tr>`).join('') : '<tr><td colspan="4">No categories configured.</td></tr>';
  } catch (err) { tbody.innerHTML = `<tr><td colspan="4">${escapeHtml(err.message)}</td></tr>`; }
}

function openCourseCategoryForm() {
  openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span><h2>Add Course Category</h2>
    <form id="courseCategoryForm"><div class="modal-field"><label>Code *</label><input name="code" placeholder="SCIENCES" required maxlength="30"></div>
    <div class="modal-field"><label>Name *</label><input name="name" placeholder="Sciences" required maxlength="100"></div>
    <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button class="btn-primary">Create Category</button></div></form>`);
  document.getElementById('courseCategoryForm').addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    try { await apiFetch('/admin/course-categories', { method: 'POST', body: JSON.stringify(data) }); closeModal(); await loadCourseCategories(); }
    catch (err) { alert(err.message); }
  });
}

function openEditCourseCategoryForm(id) {
  const category = (window._allCourseCategories || []).find(item => item.id === id);
  if (!category) return;
  openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span><h2>Edit Course Category</h2>
    <form id="editCourseCategoryForm"><div class="modal-field"><label>Code *</label><input name="code" value="${escapeHtml(category.code)}" required maxlength="30"></div>
    <div class="modal-field"><label>Name *</label><input name="name" value="${escapeHtml(category.name)}" required maxlength="100"></div>
    <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button class="btn-primary">Save Changes</button></div></form>`);
  document.getElementById('editCourseCategoryForm').addEventListener('submit', async event => {
    event.preventDefault();
    try { await apiFetch(`/admin/course-categories/${id}`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(event.target))) }); closeModal(); await loadCourseCategories(); }
    catch (err) { alert(err.message); }
  });
}

async function deleteCourseCategory(id) {
  if (!confirm('Delete this course category?')) return;
  try { await apiFetch(`/admin/course-categories/${id}`, { method: 'DELETE' }); await loadCourseCategories(); }
  catch (err) { alert(err.message || 'Category cannot be deleted.'); }
}

async function toggleCourseCategory(id, active) {
  try { await apiFetch(`/admin/course-categories/${id}/active?active=${active}`, { method: 'POST' }); await loadCourseCategories(); }
  catch (err) { alert(err.message); }
}

async function editCourse(courseId) {
  const course = (window._coursesCache || []).find(item => item.id === courseId);
  if (!course) return;
  const teacherOptions = currentTeachers.map(t => `<option value="${t.id}" ${t.fullName === course.teacherFullName ? 'selected' : ''}>${escapeHtml(t.fullName)}</option>`).join('');
  const categoryOptions = (window._courseCategories || []).map(category => `<option value="${category.id}" ${category.name === course.category ? 'selected' : ''}>${escapeHtml(category.name)}</option>`).join('');
  openModal(`<span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Edit Course</h2>
    <form id="editCourseForm">
      <div class="modal-field"><label>Course Name *</label><input name="name" value="${escapeHtml(course.name)}" required></div>
      <div class="modal-row"><div class="modal-field"><label>Course Code *</label><input name="courseCode" value="${escapeHtml(course.courseCode || '')}" required></div><div class="modal-field"><label>Category *</label><select name="categoryId" required>${categoryOptions}</select></div></div>
      <div class="modal-row"><div class="modal-field"><label>Semester</label><input name="semester" value="${escapeHtml(course.semester || '')}"></div><div class="modal-field"><label>Course Units</label><input name="credits" type="number" min="1" max="30" value="${course.credits ?? 3}" required></div></div>
      <div class="modal-field"><label><input name="core" type="checkbox" value="true" ${course.core ? 'checked' : ''}> Core course unit</label></div>
      <div class="modal-field"><label>Instructor *</label><select name="teacherId" required>${teacherOptions}</select></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button><button type="submit" class="btn-primary">Save Changes</button></div>
    </form>`);
  document.getElementById('editCourseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const response = await apiFetch(`/admin/courses/${courseId}`, { method: 'PUT', body: JSON.stringify({ name: fd.get('name'), courseCode: fd.get('courseCode'), categoryId: Number(fd.get('categoryId')), teacherId: Number(fd.get('teacherId')), semester: fd.get('semester'), credits: Number(fd.get('credits') || 3), core: fd.get('core') === 'true' }) });
      const course = await response.json();
      closeModal();
      loadCourses();
      const summary = course.automaticAssignments;
      if (summary) {
        showAdminToast(
          `Course instructor updated.${automaticAssignmentStatus(summary)}`,
          summary.skipped > 0 ? 'warning' : 'success',
        );
      }
    } catch (err) { alert(err.message); }
  });
}

async function viewCourseGrades(courseName) {
  try {
    const grades = await apiGet('/admin/grades');
    const matching = grades.filter(grade => grade.courseName === courseName || grade.courseId === Number(courseName));
    downloadCsv(`grades-${courseName}.csv`, matching);
  } catch (err) { alert(err.message || 'Unable to load course grades.'); }
}

// ===== STAFF (TEACHERS) =====
async function loadStaff(page = 0) {
  const tbody = document.querySelector('#staffModule table tbody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td class="csp-inline-5a2dfef236e7" colspan="7">Loading…</td></tr>`;

  try {
    const data = await apiGet(`/admin/teachers?page=${page}&size=20&sort=id`);
    const teachers = data.content || [];
    window._teachersCache = teachers;

    tbody.innerHTML = teachers.length ? teachers.map(t => `
      <tr>
        <td>#${t.id}</td>
        <td>${escapeHtml(t.fullName)}</td>
        <td>${escapeHtml(t.qualification || '—')}</td>
        <td>${escapeHtml(t.departmentName || (t.department ? `${t.department} · needs assignment` : 'Needs assignment'))}</td>
        <td>${escapeHtml(t.email || '—')}</td>
        <td><span class="badge ${t.active ? 'active' : 'inactive'}">${t.active ? 'Active' : 'Deactivated'}</span></td>
        <td>
          <button class="btn-small edit" data-csp-action="openEditStaffModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(t.id)]))}">Edit</button>
          ${t.active ? `<button class="btn-small delete" data-csp-action="confirmDeactivateStaff" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(t.id),('${escapeHtml(t.fullName)}')]))}">Deactivate</button>` : `<button class="btn-small" data-csp-action="restoreTeacher" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(t.id)]))}">Restore</button>`}
        </td>
      </tr>`).join('') : `<tr><td class="csp-inline-6361c1afdccd" colspan="7">No staff hired yet.</td></tr>`;

    renderPagination('staffModule', data, loadStaff);
  } catch (err) {
    tbody.innerHTML = `<tr><td class="csp-inline-0b92b7dfc2db" colspan="7">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function loadHrManagement() {
  const staffBody = document.querySelector('#hrStaffTable tbody');
  const leaveBody = document.querySelector('#hrPendingLeaveTable tbody');
  if (!staffBody || !leaveBody) return;
  staffBody.innerHTML = '<tr><td colspan="7">Loading HR staff records…</td></tr>';
  leaveBody.innerHTML = '<tr><td colspan="4">Loading pending leave requests…</td></tr>';

  try {
    const [staff, pendingLeaves, users] = await Promise.all([
      apiGet('/hr/staff'),
      apiGet('/hr/leave/pending'),
      apiGet('/admin/users'),
    ]);
    const assignedUserIds = new Set(staff.map(item => Number(item.user?.id)).filter(Number.isFinite));
    const eligibleUsers = users.filter(user => {
      const active = user.isActive ?? user.active;
      return active && ['ADMIN', 'TEACHER'].includes(String(user.role).toUpperCase())
        && !assignedUserIds.has(Number(user.id));
    });
    const accountSelect = document.getElementById('hrStaffUser');
    if (accountSelect) {
      accountSelect.innerHTML = '<option value="">Select an active admin/teacher account</option>'
        + eligibleUsers.map(user => `<option value="${Number(user.id)}">${escapeHtml(user.username)} · ${escapeHtml(user.role)} · Account email: ${escapeHtml(user.email || 'none')}</option>`).join('');
    }

    staffBody.innerHTML = staff.length ? staff.map(item => `
      <tr><td>${escapeHtml(item.employeeNumber)}</td><td>${escapeHtml(item.fullName)}</td>
      <td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.user?.username || '—')}</td>
      <td>${escapeHtml(item.departmentId ?? '—')}</td><td>${escapeHtml(item.hireDate || '—')}</td>
      <td>${item.active ? 'Active' : 'Inactive'}</td></tr>`).join('')
      : '<tr><td colspan="7">No HR staff records are configured.</td></tr>';

    leaveBody.innerHTML = pendingLeaves.length ? pendingLeaves.map(item => `
      <tr><td>${escapeHtml(item.staff?.fullName || item.staff?.user?.username || '—')}</td>
      <td>${escapeHtml(item.startDate)} – ${escapeHtml(item.endDate)}</td>
      <td>${escapeHtml(item.reason)}</td><td>
      <button class="btn-small edit" type="button" data-csp-action="reviewHrLeave" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id)),('APPROVED')]))}">Approve</button>
      <button class="btn-small delete" type="button" data-csp-action="reviewHrLeave" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id)),('REJECTED')]))}">Reject</button>
      </td></tr>`).join('')
      : '<tr><td colspan="4">No pending leave requests.</td></tr>';
    setAdminStatus('hrStaffStatus', '', '');
    setAdminStatus('hrLeaveStatus', '', '');
    await loadAdminLeaveRequests();
  } catch (err) {
    staffBody.innerHTML = `<tr><td colspan="7">${escapeHtml(err.message || 'Unable to load HR staff records.')}</td></tr>`;
    leaveBody.innerHTML = `<tr><td colspan="4">${escapeHtml(err.message || 'Unable to load pending leave requests.')}</td></tr>`;
    setAdminStatus('hrStaffStatus', err.message || 'Unable to load HR management data.', 'error');
  }
}

async function createHrStaffRecord(event) {
  event.preventDefault();
  const departmentValue = document.getElementById('hrStaffDepartment').value.trim();
  try {
    await apiFetch('/hr/staff', { method: 'POST', body: JSON.stringify({
      userId: Number(document.getElementById('hrStaffUser').value),
      employeeNumber: document.getElementById('hrStaffNumber').value.trim(),
      fullName: document.getElementById('hrStaffName').value.trim(),
      title: document.getElementById('hrStaffTitle').value.trim(),
      departmentId: departmentValue ? Number(departmentValue) : null,
      hireDate: document.getElementById('hrStaffHireDate').value,
    }) });
    event.target.reset();
    setAdminStatus('hrStaffStatus', 'HR staff profile created. The employee can now use staff leave services.', 'success');
    await loadHrManagement();
  } catch (err) {
    setAdminStatus('hrStaffStatus', err.message || 'Unable to create the HR staff profile.', 'error');
  }
}

async function loadAdminLeaveRequests() {
  const list = document.getElementById('adminLeaveList');
  if (!list) return;
  try {
    const requests = await apiGet('/hr/leave/mine');
    list.innerHTML = requests.length ? requests.map(item => `
      <div class="teacher-request-item"><strong>${escapeHtml(item.startDate)} – ${escapeHtml(item.endDate)}</strong>
      <span>${escapeHtml(item.status)} · ${escapeHtml(item.reason)}</span></div>`).join('')
      : '<p>No leave requests submitted yet.</p>';
  } catch (err) {
    list.textContent = err.message || 'Unable to load your leave requests.';
  }
}

async function submitAdminLeaveRequest(event) {
  event.preventDefault();
  try {
    await apiFetch('/hr/leave', { method: 'POST', body: JSON.stringify({
      startDate: document.getElementById('adminLeaveStart').value,
      endDate: document.getElementById('adminLeaveEnd').value,
      reason: document.getElementById('adminLeaveReason').value.trim(),
    }) });
    event.target.reset();
    setAdminStatus('adminLeaveStatus', 'Leave request submitted.', 'success');
    await Promise.all([loadAdminLeaveRequests(), loadHrManagement()]);
  } catch (err) {
    setAdminStatus('adminLeaveStatus', err.message || 'Unable to submit your leave request.', 'error');
  }
}

async function reviewHrLeave(id, status) {
  try {
    await apiFetch(`/hr/leave/${id}/review`, { method: 'POST', body: JSON.stringify({ status }) });
    setAdminStatus('hrLeaveStatus', `Leave request ${status.toLowerCase()}.`, 'success');
    await loadHrManagement();
  } catch (err) {
    setAdminStatus('hrLeaveStatus', err.message || 'Unable to review leave request.', 'error');
  }
}

function teacherDepartmentOptions(departments, selectedId = '') {
  return `<option value="">Select a home department</option>${departments.map(department => {
    const location = [department.campusName, department.facultyName, department.name].filter(Boolean).join(' · ');
    const label = department.inactive ? `${location} (inactive; choose an active department)` : location;
    return `<option value="${department.id}" ${String(department.id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }).join('')}`;
}

async function openStaffForm() {
  openModal('<h2>Add Staff Member</h2><p role="status">Loading active departments…</p>');
  let departments;
  try {
    departments = await apiGet('/admin/institution/departments/active');
  } catch (err) {
    openModal(`<h2>Departments unavailable</h2><p role="alert">${escapeHtml(err.message || 'Unable to load active departments.')}</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button></div>`);
    return;
  }
  if (!departments.length) {
    openModal('<h2>No active departments</h2><p>Configure an active campus, faculty, and department in Academic Operations before hiring a teacher.</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button></div>');
    return;
  }
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Add Staff Member</h2>
    <form id="hireStaffForm">
      <div class="modal-field"><label>Full Name *</label><input name="fullName" required></div>
      <div class="modal-row">
        <div class="modal-field"><label>Username *</label><input name="username" required minlength="3"></div>
        <div class="modal-field"><label>Password *</label><input name="password" type="password" required minlength="6"></div>
      </div>
      <div class="modal-row">
        <div class="modal-field"><label>Home Department *</label><select name="departmentId" required>${teacherDepartmentOptions(departments)}</select></div>
        <div class="modal-field"><label>Years of Experience</label><input name="yearsOfExperience" type="number" min="0" value="0"></div>
      </div>
      <div class="modal-field"><label>Subject Specialization</label><input name="department" maxlength="255"></div>
      <div class="modal-field"><label>Qualification</label><textarea name="qualification" rows="2"></textarea></div>
      <div class="modal-row">
        <div class="modal-field"><label>Account Email</label><input name="email" type="email" maxlength="254" autocomplete="email"><small>Used for sign-in and password recovery; it also initializes the profile contact email. These can be updated separately later.</small></div>
        <div class="modal-field"><label>Phone</label><input name="phone"></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary">Hire Staff</button>
      </div>
    </form>
  `);
  document.getElementById('hireStaffForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const hiredTeacherResponse = await apiFetch('/admin/teachers/hire', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fd.get('fullName'), username: fd.get('username'), password: fd.get('password'),
          departmentId: Number(fd.get('departmentId')), department: fd.get('department'),
          qualification: fd.get('qualification'),
          yearsOfExperience: Number(fd.get('yearsOfExperience') || 0),
          email: fd.get('email'), phone: fd.get('phone'),
        }),
      });
      const hiredTeacher = await hiredTeacherResponse.json();
      closeModal();
      loadStaff();
      const emailSent = hiredTeacher?.emailSent === true;
      setAdminStatus(
        'staffStatus',
        hiredTeacher?.emailDeliveryMessage
          || (emailSent
            ? 'Teacher account created and sign-in details emailed.'
            : 'Teacher account created, but email delivery was not confirmed. Arrange sign-in details using the approved secure handoff.'),
        emailSent ? 'success' : 'error',
      );
    } catch (err) { alert(err.message); }
  });
}

async function openEditStaffModal(id) {
  const teacher = (window._teachersCache || []).find(t => t.id === id);
  if (!teacher) return;
  openModal('<h2>Edit Staff Member</h2><p role="status">Loading active departments…</p>');
  let departments;
  try {
    departments = await apiGet('/admin/institution/departments/active');
  } catch (err) {
    openModal(`<h2>Departments unavailable</h2><p role="alert">${escapeHtml(err.message || 'Unable to load active departments.')}</p><div class="modal-actions"><button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Close</button></div>`);
    return;
  }
  if (teacher.departmentId && !departments.some(department => String(department.id) === String(teacher.departmentId))) {
    departments.push({
      id: teacher.departmentId,
      name: teacher.departmentName || 'Current inactive department',
      facultyName: '',
      campusName: '',
      inactive: true,
    });
  }
  openModal(`
    <span class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">&times;</span>
    <h2>Edit Staff Member</h2>
    <form id="editStaffForm">
      <div class="modal-field"><label>Full Name *</label><input name="fullName" value="${escapeHtml(teacher.fullName)}" required></div>
      <div class="modal-row">
        <div class="modal-field"><label>Home Department *</label><select name="departmentId" required>${teacherDepartmentOptions(departments, teacher.departmentId)}</select></div>
        <div class="modal-field"><label>Years of Experience</label><input name="yearsOfExperience" type="number" min="0" value="${teacher.yearsOfExperience ?? 0}"></div>
      </div>
      <div class="modal-field"><label>Subject Specialization</label><input name="department" maxlength="255" value="${escapeHtml(teacher.department || '')}"></div>
      <div class="modal-field"><label>Qualification</label><textarea name="qualification" rows="2">${escapeHtml(teacher.qualification || '')}</textarea></div>
      <div class="modal-row">
        <div class="modal-field"><label>Contact Email</label><input name="email" type="email" value="${escapeHtml(teacher.email || '')}"></div>
        <div class="modal-field"><label>Phone</label><input name="phone" value="${escapeHtml(teacher.phone || '')}"></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button type="submit" class="btn-primary">Save Changes</button>
      </div>
    </form>
  `);
  document.getElementById('editStaffForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiFetch(`/admin/teachers/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fd.get('fullName'), departmentId: Number(fd.get('departmentId')),
          department: fd.get('department'),
          qualification: fd.get('qualification'), yearsOfExperience: Number(fd.get('yearsOfExperience') || 0),
          email: fd.get('email'), phone: fd.get('phone'),
        }),
      });
      closeModal();
      loadStaff();
    } catch (err) { alert(err.message); }
  });
}

function confirmDeactivateStaff(id, name) {
  if (!confirm(`Deactivate ${name}? Their account will no longer be able to sign in.`)) return;
  apiFetch(`/admin/teachers/${id}`, { method: 'DELETE' })
    .then(() => loadStaff())
    .catch(err => alert(err.message));
}

async function restoreTeacher(id) {
  try {
    const response = await apiFetch(`/admin/teachers/${id}/restore`, { method: 'POST' });
    const result = await response.json();
    await loadStaff();
    const summary = result.automaticAssignments;
    showAdminToast(
      `${result.message || 'Teacher account restored successfully.'}${automaticAssignmentStatus(summary)}`,
      summary?.skipped > 0 ? 'warning' : 'success',
    );
  }
  catch (err) { alert(err.message || 'Unable to restore teacher.'); }
}

// ===== GRADES, REPORTS, FINANCE, AND SETTINGS =====
function exportGrades() {
  downloadCsv('grades-export.csv', window._adminGrades || []);
}

async function generateReport(type) {
  try {
    let report;
    if (type === 'enrollment') {
      report = await fetchAllAdminPages('/admin/students');
    } else if (type === 'academic') {
      const page = await apiGet('/admin/students?size=1');
      if (!page.content?.length) throw new Error('No students are available for an academic report.');
      await downloadPdf(`/reports/academic/${page.content[0].id}/download`, `academic-report-${page.content[0].id}.pdf`, 'Academic report is not available.');
      return;
    } else if (type === 'attendance') {
      const studentId = Number(await requestAdminInput('Attendance report', 'Student ID', 'number'));
      if (!studentId) return;
      report = await apiGet(`/attendance/student/${studentId}`);
    } else if (type === 'finance') {
      report = await apiGet('/admin/fees');
    } else if (type === 'faculty') {
      const teacherId = Number(await requestAdminInput('Faculty report', 'Teacher ID', 'number'));
      if (!teacherId) return;
      report = await apiGet(`/reports/teacher/${teacherId}`);
    } else if (type === 'audit') {
      report = await apiGet('/portal/admin/audit');
    } else if (type === 'class') {
      const className = await requestAdminInput('Class statistics', 'Class or programme name');
      if (!className) return;
      report = await apiGet(`/reports/class/${encodeURIComponent(className)}`);
    } else if (type === 'top-students') {
      const className = await requestAdminInput('Top students', 'Class or programme name');
      if (!className) return;
      report = await apiGet(`/reports/top-students?className=${encodeURIComponent(className)}&limit=10`);
    } else if (type === 'compare') {
      const first = Number(await requestAdminInput('Compare students', 'First student ID', 'number'));
      if (!first) return;
      const second = Number(await requestAdminInput('Compare students', 'Second student ID', 'number'));
      if (!first || !second) return;
      report = await apiGet(`/reports/compare?studentId1=${first}&studentId2=${second}`);
    } else {
      report = await apiGet('/admin/statistics');
    }
    downloadReportData(`admin-${type}-report`, report);
  } catch (err) { alert(err.message || 'Report generation failed.'); }
}

async function generateStudentReport() {
  const studentId = Number(await requestAdminInput('Student academic report', 'Student ID', 'number'));
  if (!studentId) return;
  try {
    const report = await apiGet(`/reports/academic/${studentId}`);
    if (report?.published) {
      await downloadPdf(`/reports/academic/${studentId}/official/download`, `official-academic-report-${studentId}.pdf`, 'Official academic report is not available.');
    } else {
      alert(`Results are ${report?.publicationStatus || 'not finalized'}. The official PDF is available only after an administrator publishes the approved version.`);
    }
  } catch (err) { alert(err.message || 'Academic report failed.'); }
}

async function refreshStudentReportApprovalStatus(studentId) {
  const badge = document.getElementById('studentReportApprovalStatus');
  if (!badge || !studentId) return;
  try {
    const report = await apiGet(`/reports/academic/${studentId}/status`);
    badge.hidden = false;
    badge.className = report?.published ? 'status-badge success'
      : report?.approved ? 'status-badge warning' : 'status-badge muted';
    badge.textContent = report?.published
      ? `Published: Student ${studentId} · version ${report.resultsVersion} · ${report.publishedBy || 'ADMIN'} (${report.publishedAt || 'recent'})`
      : report?.approved
        ? `Approved, not published: Student ${studentId} · version ${report.resultsVersion}`
        : report?.publicationStatus === 'CHANGES_REQUIRED'
          ? `Changes require reapproval for Student ${studentId}`
          : `Pending approval for Student ${studentId}`;
  } catch (err) {
    badge.hidden = false;
    badge.className = 'status-badge muted';
    badge.textContent = `Approval status unavailable for Student ${studentId}`;
  }
}

async function approveStudentReport() {
  openModal(`
    <button type="button" class="modal-close" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" aria-label="Close">&times;</button>
    <h2 id="approveStudentReportTitle">Approve student report</h2>
    <form id="approveStudentReportForm" data-csp-action="submitStudentReportApproval" data-csp-event="submit" data-csp-args="${encodeURIComponent(JSON.stringify([{"$mitCspArg":"event"}]))}" aria-labelledby="approveStudentReportTitle">
      <div class="modal-field">
        <label for="approveStudentReportId">Student ID</label>
        <input id="approveStudentReportId" name="studentId" type="number" min="1" step="1" required>
      </div>
      <p id="approveStudentReportMessage" class="status-badge muted" role="status" aria-live="polite"></p>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-csp-action="closeModal" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}">Cancel</button>
        <button id="approveStudentReportSubmit" type="submit" class="btn-primary">Approve current version</button>
        <button id="publishStudentReportButton" type="button" class="btn-primary" data-csp-action="publishStudentReport" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([]))}" hidden>Publish approved version</button>
      </div>
    </form>
  `);
  document.getElementById('approveStudentReportId').focus();
}

async function submitStudentReportApproval(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const studentId = Number(new FormData(form).get('studentId'));
  if (!Number.isSafeInteger(studentId) || studentId <= 0) return;
  const submitButton = form.querySelector('button[type="submit"]');
  const message = document.getElementById('approveStudentReportMessage');
  submitButton.disabled = true;
  try {
    const report = await apiFetch(`/reports/academic/${studentId}/approve`, { method: 'POST' });
    const approved = await report.json();
    const badge = document.getElementById('studentReportApprovalStatus');
    if (badge) {
      badge.hidden = false;
      badge.className = 'status-badge warning';
      badge.textContent = `Approved, not published: Student ${studentId} · version ${approved.resultsVersion}`;
    }
    form.dataset.resultsVersion = approved.resultsVersion;
    message.className = 'status-badge warning';
    message.textContent = `Version ${approved.resultsVersion} approved. Students cannot see it until you publish this exact version.`;
    submitButton.hidden = true;
    document.getElementById('publishStudentReportButton').hidden = false;
  } catch (err) {
    message.className = 'status-badge error';
    message.textContent = err.message || 'Unable to approve academic report.';
    submitButton.disabled = false;
  }
}

async function publishStudentReport() {
  const form = document.getElementById('approveStudentReportForm');
  const studentId = Number(new FormData(form).get('studentId'));
  const resultsVersion = form.dataset.resultsVersion;
  const button = document.getElementById('publishStudentReportButton');
  const message = document.getElementById('approveStudentReportMessage');
  if (!Number.isSafeInteger(studentId) || studentId <= 0 || !resultsVersion) return;
  if (!confirm(`Publish result version ${resultsVersion} for student ${studentId}?`)) return;
  button.disabled = true;
  try {
    const response = await apiFetch(`/reports/academic/${studentId}/publish`, {
      method: 'POST',
      body: JSON.stringify({ resultsVersion }),
    });
    const published = await response.json();
    const badge = document.getElementById('studentReportApprovalStatus');
    if (badge) {
      badge.hidden = false;
      badge.className = 'status-badge success';
      badge.textContent = `Published: Student ${studentId} · version ${published.resultsVersion} · ${published.publishedAt || 'now'}`;
    }
    message.className = 'status-badge success';
    message.textContent = `Version ${published.resultsVersion} is now published to the student.`;
    button.hidden = true;
  } catch (err) {
    message.className = 'status-badge error';
    message.textContent = err.message || 'Unable to publish academic results.';
    button.disabled = false;
  }
}

async function generateFinanceReport() {
  try { downloadReportData('finance-report', await apiGet('/admin/fees')); }
  catch (err) { alert(err.message || 'Finance report failed.'); }
}

function downloadReportData(filename, report) {
  if (typeof report === 'string') {
    triggerBlobDownload(new Blob([report], { type: 'text/plain;charset=utf-8' }), `${filename}.txt`);
    return;
  }
  if (Array.isArray(report)) {
    downloadCsv(`${filename}.csv`, report);
    return;
  }
  if (report && Array.isArray(report.content)) {
    downloadCsv(`${filename}.csv`, report.content);
    return;
  }
  if (report && typeof report === 'object') {
    downloadCsv(`${filename}.csv`, Object.entries(report).map(([metric, value]) => ({ metric, value })));
    return;
  }
  throw new Error('The report returned no exportable data.');
}

async function fetchAllAdminPages(path, pageSize = 250) {
  const first = await apiGet(`${path}?page=0&size=${pageSize}&sort=id`);
  if (!Array.isArray(first.content)) throw new Error('The server returned an invalid paginated report.');
  const content = [...first.content];
  const totalPages = Number(first.totalPages || 1);
  for (let page = 1; page < totalPages; page += 1) {
    const next = await apiGet(`${path}?page=${page}&size=${pageSize}&sort=id`);
    if (!Array.isArray(next.content)) throw new Error('The server returned an invalid paginated report.');
    content.push(...next.content);
  }
  return content;
}

function downloadJson(name, value) {
  const response = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  triggerBlobDownload(response, name.replace(/\.json$/i, '.json'));
}

function downloadAdminCsv(dataset) {
  const data = window._adminExportData?.[dataset];
  if (dataset === 'statistics' && data && typeof data === 'object' && !Array.isArray(data)) {
    downloadCsv('portal-statistics.csv', Object.entries(data).map(([metric, value]) => ({ metric, value })));
    return;
  }
  const records = Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : null;
  if (!records) throw new Error(`The ${dataset} export did not contain a record list.`);
  downloadCsv(`portal-${dataset}.csv`, records);
}

async function downloadPdf(path, filename, fallbackMessage) {
  try {
    const response = await apiFetch(path);
    await downloadResponse(response, filename);
  } catch (err) {
    alert(err.message || fallbackMessage);
  }
}
async function exportAdminData() {
  try {
    const [statistics, users, students, teachers, courses, grades, fees, audit] = await Promise.all([
      apiGet('/admin/statistics'), apiGet('/admin/users'), fetchAllAdminPages('/admin/students'),
      fetchAllAdminPages('/admin/teachers'), fetchAllAdminPages('/admin/courses'),
      apiGet('/admin/grades'), apiGet('/admin/fees'), apiGet('/portal/admin/audit'),
    ]);
    window._adminExportData = { statistics, users, students, teachers, courses, grades, fees, audit };
    downloadJson('portal-admin-data-export.json', { exportedAt: new Date().toISOString(), ...window._adminExportData });
    document.getElementById('adminCsvExports').hidden = false;
  }
  catch (err) { alert(err.message || 'Admin data export failed.'); }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-admin-csv]').forEach(button => {
    button.addEventListener('click', () => {
      try { downloadAdminCsv(button.dataset.adminCsv); }
      catch (err) { alert(err.message || 'CSV export failed.'); }
    });
  });
});
async function testEmail() {
  const recipient = prompt('Send a test email to:');
  if (!recipient) return;
  try {
    await apiFetch('/admin/email/test', { method: 'POST', body: JSON.stringify({ recipient }) });
    showAdminToast(
      'The provider accepted the test message. Check the recipient inbox and spam folder to confirm delivery.',
      'success',
    );
  } catch (err) {
    const message = String(err.message || '');
    const status = message.match(/\bHTTP\s+(\d{3})\b/i)?.[1];
    if (status === '401') {
      showAdminToast('Resend rejected the API key. Update the private Render MAIL_API_KEY setting and try again.', 'error');
    } else if (status === '403') {
      showAdminToast('Resend rejected the sender. Verify the sender domain in Resend and match it to MAIL_FROM_EMAIL.', 'error');
    } else if (status === '422') {
      showAdminToast('Resend rejected the message. Check the sender and recipient addresses, then try again.', 'error');
    } else {
      showAdminToast('The test email was not accepted. Check the Resend send log and private Render mail settings, then try again.', 'error');
    }
  }
}
function viewTask() { switchModule('requests'); }

function toggleProfile() {
  toggleDropdown('profile');
}

function setTheme(theme) {
  if (window.setSharedTheme) {
    window.setSharedTheme(theme);
    return;
  }

  const resolved = theme === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = resolved;
  document.body.classList.toggle('dark-mode', resolved === 'dark');
  const button = document.querySelector('[data-theme-toggle]');
  if (button) {
    button.textContent = resolved === 'dark' ? '☀️' : '🌙';
  }
  if (theme !== 'system') localStorage.setItem('theme', theme);
}
