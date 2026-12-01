let teacherRosterRequestVersion = 0;
let teacherCourseUnitRosterRequestVersion = 0;
let teacherAttendanceRequestVersion = 0;
let teacherGradeRequestVersion = 0;
let teacherAssessmentRequestVersion = 0;
let teacherDisputeRequestVersion = 0;

document.addEventListener('DOMContentLoaded', async () => {
  if (!requireRole(['TEACHER', 'ADMIN'], 'admin-login.html')) return;
  setupTeacherWorkspaceNavigation();
  setupTeacherHeaderControls();
  document.getElementById('teacherTimetableDate').addEventListener('change', loadTeacherTimetable);
  getCampusTimeZone().then(timeZone => {
    const today = getCampusDateInput(timeZone);
    document.getElementById('attendanceDate').value = today;
    document.getElementById('teacherTimetableDate').value = today;
    return Promise.all([loadTeacherTimetable(), loadAttendanceRoster()]);
  }).catch(error => {
    setStatus('attendanceStatus', error.message || 'Campus time zone could not be loaded.', 'error');
    const timetable = document.getElementById('teacherTimetableList');
    if (timetable) timetable.textContent = 'Campus timetable date is unavailable.';
  });
  document.getElementById('rosterCourseSelect').addEventListener('change', () => {
    populateTeacherCourseUnitOptions();
    loadRoster();
    loadCourseUnitRoster();
  });
  document.getElementById('rosterCourseUnitSelect').addEventListener('change', () => {
    window._teacherUnitCourseMissing = false;
    loadCourseUnitRoster();
  });
  document.getElementById('gradeStudent').addEventListener('change', () => {
    document.getElementById('gradeRecordId').value = '';
  });
  document.getElementById('attendanceCourseSelect').addEventListener('change', loadAttendanceRoster);
  document.getElementById('attendanceDate').addEventListener('change', loadAttendanceRoster);
  document.getElementById('gradeForm').addEventListener('submit', submitGrade);
  document.getElementById('materialForm').addEventListener('submit', submitMaterial);
  document.getElementById('assignmentForm').addEventListener('submit', submitAssignment);
  document.getElementById('teacherRequestForm').addEventListener('submit', submitTeacherRequest);
  document.getElementById('teacherLeaveForm').addEventListener('submit', submitTeacherLeaveRequest);
  await Promise.all([loadTeacherProfile(), loadTeacherDashboard(), loadCourses()]);
  await loadTeacherTimetable();
  await loadTeacherMaterials();
  await loadTeacherAssignments();
  await loadTeacherNotifications();
  await loadTeacherRequests();
  await loadTeacherLeaveRequests();
  await loadTeacherCorrections();
  await loadTeacherPublicationStatuses();
  await loadTeacherGradeAppeals();
});

async function loadTeacherTimetable() {
  const list = document.getElementById('teacherTimetableList');
  const dateInput = document.getElementById('teacherTimetableDate');
  if (!list || !dateInput?.value) return;
  list.textContent = 'Loading timetable…';
  try {
    const [entries, timeZone] = await Promise.all([
      apiGet('/academic/teacher/timetable'),
      getCampusTimeZone(),
    ]);
    if (!Array.isArray(entries)) throw new Error('The timetable response has an invalid format.');
    const selectedDay = getCampusWeekday(dateInput.value);
    const selectedDate = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone,
    }).format(new Date(`${dateInput.value}T12:00:00Z`));
    const todaysEntries = entries
      .filter(entry => String(entry.dayOfWeek || '').toUpperCase() === selectedDay)
      .sort((left, right) => String(left.startsAt).localeCompare(String(right.startsAt)));
    list.innerHTML = todaysEntries.length ? todaysEntries.map(entry => {
      const course = window._teacherCourses?.find(item => Number(item.id) === Number(entry.courseId));
      const courseLabel = course
        ? `${course.courseCode || 'Course'}${course.name ? ` · ${course.name}` : ''}`
        : `Course #${entry.courseId}`;
      const academicPeriod = [entry.academicYearName, entry.academicTermName].filter(Boolean).join(' · ');
      return `
        <article class="teacher-request-item">
          <strong>${escapeHtml(courseLabel)}</strong>
          <span>${escapeHtml(selectedDate)} · ${escapeHtml(formatCampusTime(entry.startsAt))}–${escapeHtml(formatCampusTime(entry.endsAt))} · ${escapeHtml(entry.timeZone || timeZone)}</span>
          <p>${escapeHtml(entry.venue)}${academicPeriod ? ` · ${escapeHtml(academicPeriod)}` : ''}</p>
        </article>`;
    }).join('') : '<p>No classes scheduled for this date.</p>';
  } catch (error) {
    list.innerHTML = `<p role="alert">${escapeHtml(error.message || 'Unable to load today’s timetable.')}</p>`;
  }
}

async function loadTeacherGradeAppeals() {
  const list = document.getElementById('teacherGradeAppealList');
  if (!list) return;
  try {
    const appeals = requireResponseArray(await apiGet('/teacher/grade-appeals'), 'grade appeals');
    list.innerHTML = appeals.length ? appeals.map(item => `
      <article class="teacher-request-item">
        <strong>${escapeHtml(item.courseCode)} · ${escapeHtml(item.studentName)}</strong>
        <p>${escapeHtml(item.reason)}</p>
        <label for="gradeAppealTeacherResponse-${Number(item.id)}">Optional response to the administrator</label>
        <textarea id="gradeAppealTeacherResponse-${Number(item.id)}" maxlength="2000" rows="3"></textarea>
        <button class="btn-secondary" type="button" data-csp-action="submitTeacherGradeAppealResponse" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(item.id))]))}">Send response to administrator</button>
      </article>`).join('') : '<p>No grade appeals currently require teacher review.</p>';
  } catch (error) {
    list.innerHTML = `<p role="alert">${escapeHtml(error.message || 'Unable to load grade appeals.')}</p>`;
  }
}

async function submitTeacherGradeAppealResponse(id) {
  const response = document.getElementById(`gradeAppealTeacherResponse-${Number(id)}`)?.value.trim();
  if (!response) {
    alert('Enter a response, or contact the administrator if you have no written response.');
    return;
  }
  try {
    await apiFetch(`/teacher/grade-appeals/${id}/response`, {
      method: 'POST',
      body: JSON.stringify({ response }),
    });
    await loadTeacherGradeAppeals();
  } catch (error) {
    alert(error.message || 'Unable to submit the teacher response.');
  }
}

async function loadTeacherPublicationStatuses() {
  const list = document.getElementById('teacherPublicationStatusList');
  if (!list) return;
  try {
    const statuses = requireResponseArray(
      await apiGet('/teacher/results/publication-status'), 'result publication statuses');
    list.innerHTML = statuses.length ? `
      <table class="roster-table">
        <thead><tr><th>Student</th><th>Assigned courses</th><th>Status</th><th>Details</th></tr></thead>
        <tbody>${statuses.map(item => {
          const status = String(item.status || 'PENDING').toUpperCase();
          const badgeClass = status === 'PUBLISHED' ? 'success'
            : ['BLOCKED', 'INVALIDATED'].includes(status) ? 'error'
              : status === 'PENDING' ? 'pending' : 'muted';
          const label = ({
            PENDING: 'Pending',
            BLOCKED: 'Blocked',
            INVALIDATED: 'Changes required',
            AWAITING_PUBLICATION: 'Awaiting publication',
            PUBLISHED: 'Published',
          })[status] || status;
          const courseCodes = Array.isArray(item.courseCodes) ? item.courseCodes.join(', ') : '';
          return `<tr>
            <td>${escapeHtml(item.studentName || 'Student')}</td>
            <td>${escapeHtml(courseCodes)}</td>
            <td><span class="status-badge ${badgeClass}">${escapeHtml(label)}</span></td>
            <td>${escapeHtml(item.message || '')}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : '<p>No result records are available for your assigned courses yet.</p>';
    setStatus('teacherPublicationStatus', '', '');
  } catch (err) {
    list.innerHTML = '';
    setStatus('teacherPublicationStatus', err.message || 'Unable to load result publication statuses.', 'error');
  }
}

async function loadTeacherCorrections() {
  const list = document.getElementById('teacherCorrectionList');
  if (!list) return;
  try {
    const corrections = requireResponseArray(await apiGet('/teacher/corrections'), 'grade corrections');
    list.innerHTML = corrections.length ? `
      <table class="roster-table">
        <thead><tr><th>Correction</th><th>Grade</th><th>Status</th><th>Reason</th><th>Authorized</th></tr></thead>
        <tbody>${corrections.map(item => `
          <tr>
            <td>#${Number(item.id)}</td>
            <td>#${Number(item.gradeId)}</td>
            <td>${escapeHtml(item.status)}</td>
            <td>${escapeHtml(item.reason)}</td>
            <td>${escapeHtml(item.authorizedAt || '—')}</td>
          </tr>`).join('')}</tbody>
      </table>` : '<p>No authorized grade corrections are pending.</p>';
  } catch (err) {
    list.innerHTML = `<p role="alert">${escapeHtml(err.message || 'Unable to load corrections.')}</p>`;
  }
}

async function loadTeacherDashboard() {
  const fields = [
    'assignedCourseCount',
    'assignedCourseUnitCount',
    'enrolledStudentCount',
    'pendingGradeCount',
    'upcomingAssignmentCount',
    'pendingAttendanceCount',
  ];
  const status = document.getElementById('teacherDashboardStatus');
  try {
    const overview = await apiGet('/teacher/dashboard');
    if (!overview || typeof overview !== 'object' || Array.isArray(overview)) {
      throw new Error('The server returned an invalid teaching summary.');
    }
    const missingFields = [];
    fields.forEach(field => {
      const value = document.querySelector(`[data-teacher-stat="${field}"]`);
      if (!value) return;
      if (typeof overview[field] === 'number' && Number.isFinite(overview[field])) {
        value.textContent = String(overview[field]);
      } else {
        value.textContent = '—';
        missingFields.push(field);
      }
    });
    if (status) {
      setStatus('teacherDashboardStatus', missingFields.length
        ? 'Some teaching summary values are unavailable. Refresh or contact the administrator.'
        : '', missingFields.length ? 'warning' : '');
    }
  } catch (err) {
    fields.forEach(field => {
      const value = document.querySelector(`[data-teacher-stat="${field}"]`);
      if (value) value.textContent = '—';
    });
    setStatus('teacherDashboardStatus', err.message || 'Unable to load teaching summary.', 'error');
  }
}

function getTeacherRequestRole() {
  return normalizeRole(getRole()) === 'ADMIN' ? 'ADMIN' : 'TEACHER';
}

function requireResponseArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`The server returned an invalid ${label} response.`);
  }
  return value;
}

async function submitTeacherRequest(event) {
  event.preventDefault();
  try {
    const payload = {
      type: document.getElementById('teacherRequestType').value,
      subject: document.getElementById('teacherRequestSubject').value.trim(),
      details: document.getElementById('teacherRequestDetails').value.trim(),
    };
    await apiFetch('/student/requests', { method: 'POST', body: JSON.stringify(payload) });
    setStatus('teacherRequestStatus', 'Request submitted successfully.', 'success');
    event.target.reset();
    await loadTeacherRequests();
  } catch (err) { setStatus('teacherRequestStatus', err.message, 'error'); }
}

async function loadTeacherRequests() {
  try {
    const requests = requireResponseArray(await apiGet('/student/requests'), 'service requests');
    const list = document.getElementById('teacherRequestList');
    if (list) {
      list.innerHTML = requests.length
        ? requests.map(request => {
            const requesterRole = normalizeRole(request.requesterRole || request.role || getTeacherRequestRole());
            const label = requesterRole === 'ADMIN' ? 'Administration' : 'Faculty';
            return `<div class="teacher-request-item"><strong>#REQ-${request.id} ${escapeHtml(request.subject)}</strong><span>${escapeHtml(label)} · ${escapeHtml(request.status || 'OPEN')} · ${escapeHtml((request.createdAt || '').slice(0, 10))}</span></div>`;
          }).join('')
        : '<p>No requests submitted yet.</p>';
    }
  } catch (err) {
    const list = document.getElementById('teacherRequestList');
    const message = err.message || 'Unable to load requests.';
    if (list) list.textContent = `Unable to load requests: ${message}`;
    else setStatus('teacherRequestStatus', message, 'error');
  }
}

async function loadTeacherLeaveRequests() {
  const list = document.getElementById('teacherLeaveList');
  if (!list) return;
  try {
    const requests = requireResponseArray(await apiGet('/hr/leave/mine'), 'leave requests');
    list.innerHTML = requests.length ? requests.map(item => `
      <div class="teacher-request-item"><strong>${escapeHtml(item.startDate)} – ${escapeHtml(item.endDate)}</strong>
      <span>${escapeHtml(item.status)} · ${escapeHtml(item.reason)}</span></div>`).join('')
      : '<p>No leave requests submitted yet.</p>';
    setStatus('teacherLeaveStatus', '', '');
  } catch (err) {
    const message = err.message || 'Unable to load leave requests.';
    list.textContent = message;
    const status = document.getElementById('teacherLeaveStatus');
    if (status && !status.textContent.trim()) setStatus('teacherLeaveStatus', message, 'error');
  }
}

async function submitTeacherLeaveRequest(event) {
  event.preventDefault();
  try {
    await apiFetch('/hr/leave', { method: 'POST', body: JSON.stringify({
      startDate: document.getElementById('teacherLeaveStart').value,
      endDate: document.getElementById('teacherLeaveEnd').value,
      reason: document.getElementById('teacherLeaveReason').value.trim(),
    }) });
    event.target.reset();
    setStatus('teacherLeaveStatus', 'Leave request submitted.', 'success');
    await loadTeacherLeaveRequests();
  } catch (err) {
    setStatus('teacherLeaveStatus', err.message || 'Unable to submit leave request.', 'error');
  }
}

async function loadTeacherNotifications() {
  try {
    const notifications = requireResponseArray(await apiGet('/notifications'), 'notifications');
    const list = document.getElementById('teacherNotificationList');
    const badge = document.getElementById('teacherNotificationBadge');
    if (list) list.innerHTML = notifications.length ? notifications.slice(0, 8).map(item => `<button type="button" class="teacher-notification-item ${item.read ? '' : 'unread'}" data-csp-action="markTeacherNotificationRead" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(item.id),{"$mitCspArg":"element"}]))}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.message)}</span></button>`).join('') : '<p>No notifications yet.</p>';
    const unread = notifications.filter(item => !item.read).length;
    if (badge) { badge.textContent = unread; badge.hidden = unread === 0; }
  } catch (err) { setStatus('teacherWelcome', err.message, 'error'); }
}

function toggleTeacherNotifications() {
  const list = document.getElementById('teacherNotificationList');
  if (list) list.hidden = !list.hidden;
}

async function markTeacherNotificationRead(id, element) {
  await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
  element.classList.remove('unread');
  loadTeacherNotifications();
}

async function loadTeacherProfile() {
  try {
    const profile = await apiGet('/teacher/me');
    document.getElementById('teacherWelcome').textContent = `Welcome, ${profile.fullName}. Manage your assigned classes here.`;
    updateTeacherPhoto(profile.profileImagePath, profile.fullName);
  } catch (err) {
    setStatus('teacherWelcome', err.message, 'error');
  }
}

function updateTeacherPhoto(profileImagePath, fullName = 'Teacher') {
  const image = document.getElementById('teacherProfileImage');
  if (!image || !profileImagePath) return;
  image.src = `${API}/files/download?filePath=${encodeURIComponent(profileImagePath)}`;
  image.dataset.photoCaption = `${fullName} profile photo`;
  image.alt = `${fullName} profile photo; activate to view full screen`;
}

function setupTeacherWorkspaceNavigation() {
  const links = Array.from(document.querySelectorAll('.teacher-dashboard .sidebar-nav a[href^="#"]'));
  links.forEach(link => link.addEventListener('click', () => {
    links.forEach(item => item.classList.toggle('active', item === link));
  }));
}

function setupTeacherHeaderControls() {
  document.getElementById('teacherNotificationBtn')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const dropdown = button.closest('.dropdown');
    const opening = !dropdown.classList.contains('active');
    document.querySelectorAll('.header-actions .dropdown.active').forEach(item => {
      item.classList.remove('active');
      item.querySelector('button')?.setAttribute('aria-expanded', 'false');
    });
    dropdown.classList.toggle('active', opening);
    document.getElementById('teacherNotificationList').hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
  });
  document.addEventListener('click', event => {
    if (event.target.closest('.header-actions .dropdown')) return;
    document.querySelectorAll('.header-actions .dropdown.active').forEach(dropdown => {
      dropdown.classList.remove('active');
      dropdown.querySelector('button')?.setAttribute('aria-expanded', 'false');
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll('.header-actions .dropdown.active').forEach(dropdown => {
      dropdown.classList.remove('active');
      dropdown.querySelector('button')?.setAttribute('aria-expanded', 'false');
    });
  });
}

async function uploadTeacherPhoto() {
  const input = document.getElementById('teacherPhotoInput');
  let file = input?.files[0];
  if (!file) return;
  try {
    file = validateUploadFile(file, ['jpg', 'jpeg', 'png', 'gif']);
    const profile = await apiGet('/teacher/me');
    const form = new FormData();
    form.append('file', file);
    await apiFetch(`/files/teacher/${profile.id}/profile-image`, { method: 'POST', body: form });
    const updatedProfile = await apiGet('/teacher/me');
    updateTeacherPhoto(updatedProfile.profileImagePath, updatedProfile.fullName);
    setStatus('teacherWelcome', 'Profile photo updated.', 'success');
  } catch (err) { setStatus('teacherWelcome', err.message, 'error'); }
  input.value = '';
}

async function loadCourses() {
  window._teacherCourses = [];
  window._teacherCourseUnits = [];
  window._teacherRosterPrefetch = null;
  window._teacherUnitRosterPrefetch = null;
  window._teacherUnitCourseMissing = false;
  const [courseResult, unitResult] = await Promise.allSettled([
    apiGet('/teacher/my-courses').then(result => requireResponseArray(result, 'assigned courses')),
    apiGet('/teacher/course-units').then(result => requireResponseArray(result, 'assigned course units')),
  ]);
  const courseSelect = document.getElementById('rosterCourseSelect');
  const attendanceSelect = document.getElementById('attendanceCourseSelect');
  const unitSelect = document.getElementById('rosterCourseUnitSelect');
  let courses = [];
  let courseUnits = [];

  if (courseResult.status === 'fulfilled') {
    courses = courseResult.value;
    window._teacherCourses = courses;
    const options = courses.length
      ? courses.map(course => `<option value="${course.id}">${escapeHtml(course.courseCode || '—')} · ${escapeHtml(course.name)}</option>`).join('')
      : '<option value="">No assigned courses</option>';
    courseSelect.innerHTML = options;
    attendanceSelect.innerHTML = options;
    if (!courses.length) {
      renderTeacherRoster([]);
      resetTeacherGradeWorkspace('No assigned course is available');
      setStatus('rosterStatus', 'No courses are currently assigned to your account.', 'warning');
      setStatus('attendanceStatus', 'No assigned courses are available for attendance.', 'warning');
    }
  } else {
    const message = courseResult.reason?.message || 'Unable to load assigned courses.';
    courseSelect.innerHTML = '<option value="">Unable to load courses</option>';
    attendanceSelect.innerHTML = '<option value="">Unable to load courses</option>';
    renderTeacherRoster([]);
    resetTeacherGradeWorkspace('Courses could not be loaded');
    setStatus('rosterStatus', message, 'error');
    setStatus('attendanceStatus', message, 'error');
  }

  if (unitResult.status === 'fulfilled') {
    courseUnits = unitResult.value;
    window._teacherCourseUnits = courseUnits;
    if (!courseUnits.length) {
      unitSelect.innerHTML = '<option value="">No assigned course units</option>';
      window._teacherUnitCourseMissing = false;
      setStatus('courseUnitRosterStatus', 'No course units are currently assigned to your account.', 'warning');
    }
  } else {
    unitSelect.innerHTML = '<option value="">Unable to load course units</option>';
    renderTeacherCourseUnitRoster([]);
    setStatus('courseUnitRosterStatus',
      unitResult.reason?.message || 'Unable to load assigned course units.', 'error');
  }

  if (courseResult.status === 'fulfilled' && courses.length) {
    const defaultCourse = await findFirstPopulatedRoster(
      courses, course => `/teacher/courses/${course.id}/students`, 'course');
    courseSelect.value = String(defaultCourse.item.id);
    attendanceSelect.value = String(defaultCourse.item.id);
    window._teacherRosterSelectionWarning = defaultCourse.warning;
    if (defaultCourse.students) {
      window._teacherRosterPrefetch = {
        courseId: String(defaultCourse.item.id),
        students: defaultCourse.students,
      };
    }

    if (unitResult.status === 'fulfilled') {
      const matchingUnits = populateTeacherCourseUnitOptions();
      if (matchingUnits.length) {
        const defaultUnit = await findFirstPopulatedRoster(
          matchingUnits, unit => `/teacher/course-units/${unit.id}/students`, 'course-unit');
        unitSelect.value = String(defaultUnit.item.id);
        window._teacherUnitRosterSelectionWarning = defaultUnit.warning;
        if (defaultUnit.students) {
          window._teacherUnitRosterPrefetch = {
            unitId: String(defaultUnit.item.id),
            students: defaultUnit.students,
          };
        }
      }
    }

    const rosterLoads = [loadRoster(), loadAttendanceRoster()];
    if (unitResult.status === 'fulfilled') rosterLoads.push(loadCourseUnitRoster());
    await Promise.all(rosterLoads);
  } else if (unitResult.status === 'fulfilled' && courseUnits.length) {
    unitSelect.innerHTML = `<option value="">Select a course unit</option>${courseUnits.map(unit =>
      `<option value="${unit.id}">${escapeHtml(unit.unitCode || '—')} · ${escapeHtml(unit.name)} (${escapeHtml(unit.courseCode || unit.courseName || 'Course')})</option>`
    ).join('')}`;
    window._teacherUnitCourseMissing = false;
    const defaultUnit = await findFirstPopulatedRoster(
      courseUnits, unit => `/teacher/course-units/${unit.id}/students`, 'course-unit');
    unitSelect.value = String(defaultUnit.item.id);
    window._teacherUnitRosterSelectionWarning = defaultUnit.warning;
    if (defaultUnit.students) {
      window._teacherUnitRosterPrefetch = {
        unitId: String(defaultUnit.item.id),
        students: defaultUnit.students,
      };
    }
    await loadCourseUnitRoster();
  }
}

async function findFirstPopulatedRoster(items, pathForItem, rosterType) {
  const fallback = items[0];
  for (const item of items) {
    try {
      const students = requireResponseArray(await apiGet(pathForItem(item)), `${rosterType} roster`);
      if (students.length) return { item, students, warning: '' };
    } catch (error) {
      return {
        item: fallback,
        students: null,
        warning: `Could not check every assigned ${rosterType} roster while choosing a default. ${error.message}`,
      };
    }
  }
  return { item: fallback, students: null, warning: '' };
}

function populateTeacherCourseUnitOptions() {
  const courseId = document.getElementById('rosterCourseSelect').value;
  const unitSelect = document.getElementById('rosterCourseUnitSelect');
  const matchingUnits = (window._teacherCourseUnits || [])
    .filter(unit => String(unit.courseId) === String(courseId));
  unitSelect.innerHTML = matchingUnits.length
    ? `<option value="">Select a course unit</option>${matchingUnits.map(unit =>
      `<option value="${unit.id}">${escapeHtml(unit.unitCode || '—')} · ${escapeHtml(unit.name)} (${escapeHtml(unit.courseCode || unit.courseName || 'Course')})</option>`
    ).join('')}`
    : '<option value="">No course units assigned to this course</option>';
  window._teacherUnitCourseMissing = matchingUnits.length === 0;
  window._teacherUnitRosterPrefetch = null;
  window._teacherUnitRosterSelectionWarning = '';
  return matchingUnits;
}

function selectedTeacherCourse(selectId = 'rosterCourseSelect') {
  const id = Number(document.getElementById(selectId)?.value);
  return (window._teacherCourses || []).find(course => course.id === id);
}

function renderTeacherRoster(students) {
  const table = document.getElementById('rosterTable');
  table.hidden = !students.length;
  table.querySelector('tbody').innerHTML = students.map(student => {
    const name = escapeHtml(student.fullName);
    const photo = student.profileImagePath
      ? `<img class="teacher-roster-photo" src="${API}/files/download?filePath=${encodeURIComponent(student.profileImagePath)}" alt="Profile photo of ${name}; activate to view full screen" data-photo-viewer tabindex="0" role="button"> `
      : '';
    return `<tr><td>${photo}${name}</td><td>${escapeHtml(student.registrationNumber || '—')}</td></tr>`;
  }).join('');
}

function renderTeacherCourseUnitRoster(students) {
  const table = document.getElementById('teacherCourseUnitRosterTable');
  table.hidden = !students.length;
  table.querySelector('tbody').innerHTML = students.map(student =>
    `<tr><td>${escapeHtml(student.fullName)}</td><td>${escapeHtml(student.registrationNumber || '—')}</td></tr>`
  ).join('');
}

function resetTeacherGradeWorkspace(message = 'Select a course to load grades.') {
  document.getElementById('gradeRecordId').value = '';
  document.getElementById('gradeStudent').innerHTML = `<option value="">${escapeHtml(message)}</option>`;
  document.getElementById('assessmentMarksFields').innerHTML =
    '<p>Select an assigned course to load its assessment structure.</p>';
  document.getElementById('teacherGradeList').innerHTML = '<p>Select an assigned course to load grades.</p>';
  document.getElementById('exportTeacherGrades').disabled = true;
  document.querySelector('#gradeForm [type="submit"]').disabled = true;
  window._teacherGrades = [];
  window._teacherAssessmentComponents = [];
}

async function loadRoster() {
  const courseId = document.getElementById('rosterCourseSelect').value;
  const status = document.getElementById('rosterStatus');
  const prefetched = window._teacherRosterPrefetch;
  window._teacherRosterPrefetch = null;
  const selectionWarning = window._teacherRosterSelectionWarning || '';
  window._teacherRosterSelectionWarning = '';
  const requestVersion = ++teacherRosterRequestVersion;
  teacherGradeRequestVersion++;
  teacherAssessmentRequestVersion++;
  resetTeacherGradeWorkspace('Loading course roster...');
  window._teacherRoster = [];
  renderTeacherRoster([]);
  status.textContent = '';
  status.className = 'teacher-status';
  document.getElementById('exportTeacherRoster').disabled = true;
  if (!courseId) return;
  try {
    const students = requireResponseArray(
      prefetched?.courseId === courseId
        ? prefetched.students
        : await apiGet(`/teacher/courses/${courseId}/students`),
      'course roster');
    if (requestVersion !== teacherRosterRequestVersion
        || document.getElementById('rosterCourseSelect').value !== courseId) return;
    window._teacherRoster = students;
    document.getElementById('exportTeacherRoster').disabled = students.length === 0;
    const options = students.map(student => `<option value="${student.id}">${escapeHtml(student.fullName)} (${escapeHtml(student.registrationNumber || '—')})</option>`).join('');
    document.getElementById('gradeStudent').innerHTML = options || '<option value="">No enrolled students</option>';
    renderTeacherRoster(students);
    status.textContent = `${students.length} enrolled student${students.length === 1 ? '' : 's'}.`
      + (selectionWarning ? ` ${selectionWarning}` : '');
    status.className = selectionWarning ? 'teacher-status warning' : 'teacher-status success';
    await Promise.all([loadTeacherGrades(), loadAssessmentComponents(courseId)]);
  } catch (err) {
    if (requestVersion !== teacherRosterRequestVersion) return;
    setStatus('rosterStatus', [err.message, selectionWarning].filter(Boolean).join(' '), 'error');
  }
}

async function loadCourseUnitRoster() {
  const unitId = document.getElementById('rosterCourseUnitSelect').value;
  const status = document.getElementById('courseUnitRosterStatus');
  const prefetched = window._teacherUnitRosterPrefetch;
  window._teacherUnitRosterPrefetch = null;
  const selectionWarning = window._teacherUnitRosterSelectionWarning || '';
  window._teacherUnitRosterSelectionWarning = '';
  const requestVersion = ++teacherCourseUnitRosterRequestVersion;
  renderTeacherCourseUnitRoster([]);
  status.textContent = '';
  status.className = 'teacher-status';
  if (!unitId) {
    status.textContent = window._teacherUnitCourseMissing
      ? 'No course units are assigned to the selected course.'
      : 'Select an assigned course unit to view its students.';
    status.className = 'teacher-status warning';
    return;
  }
  status.textContent = 'Loading students for the selected course unit…';
  status.className = 'teacher-status';
  try {
    const students = requireResponseArray(
      prefetched?.unitId === unitId
        ? prefetched.students
        : await apiGet(`/teacher/course-units/${unitId}/students`),
      'course-unit roster');
    if (requestVersion !== teacherCourseUnitRosterRequestVersion
        || document.getElementById('rosterCourseUnitSelect').value !== unitId) return;
    window._teacherUnitRoster = students;
    renderTeacherCourseUnitRoster(students);
    status.textContent = (students.length
      ? `${students.length} enrolled student${students.length === 1 ? '' : 's'} in this course unit.`
      : 'No students are currently registered in this course unit.')
      + (selectionWarning ? ` ${selectionWarning}` : '');
    status.className = selectionWarning ? 'teacher-status warning' : 'teacher-status success';
  } catch (err) {
    if (requestVersion !== teacherCourseUnitRosterRequestVersion) return;
    setStatus('courseUnitRosterStatus',
      [err.message || 'Unable to load the course-unit roster.', selectionWarning].filter(Boolean).join(' '),
      'error');
  }
}

function exportTeacherRoster() {
  const course = selectedTeacherCourse();
  if (!course || !window._teacherRoster?.length) {
    return setStatus('rosterStatus', 'Load a course roster before exporting.', 'error');
  }
  downloadCsv(`teacher-roster-${course.courseCode || course.id}.csv`, window._teacherRoster.map(student => ({
    studentId: student.id,
    fullName: student.fullName,
    registrationNumber: student.registrationNumber,
  })));
}

function exportTeacherGrades() {
  const course = selectedTeacherCourse();
  if (!course || !window._teacherGrades?.length) {
    return setStatus('gradeStatus', 'Load course grades before exporting.', 'error');
  }
  downloadCsv(`teacher-grades-${course.courseCode || course.id}.csv`, window._teacherGrades.map(grade => ({
    gradeId: grade.id,
    studentId: grade.studentId,
    studentName: grade.studentName,
    courseId: course.id,
    gradeValue: grade.gradeValue,
    status: grade.status,
    remarks: grade.remarks,
    rejectionReason: grade.rejectionReason,
  })));
}

async function submitGrade(event) {
  event.preventDefault();
  const courseId = Number(selectedTeacherCourse()?.id);
  const studentId = Number(document.getElementById('gradeStudent').value);
  const fields = document.getElementById('assessmentMarksFields');
  const submitButton = event.currentTarget.querySelector('[type="submit"]');
  if (!courseId || !studentId || !window._teacherAssessmentComponents?.length) {
    return setStatus('gradeStatus', 'Select a course with an administrator-configured assessment structure and an enrolled student.', 'error');
  }
  submitButton.disabled = true;
  try {
    let gradeId = Number(document.getElementById('gradeRecordId').value);
    if (!gradeId) {
      const response = await apiFetch(`/teacher/courses/${courseId}/students/${studentId}/grade`, { method: 'POST' });
      const draft = await response.json();
      gradeId = Number(draft.id);
      document.getElementById('gradeRecordId').value = String(gradeId);
    }
    const marks = window._teacherAssessmentComponents.map(component => {
      const input = fields.querySelector(`[data-component-score="${component.id}"]`);
      const rawScore = input?.value.trim() || '';
      return { componentId: component.id, score: rawScore === '' ? null : Number(rawScore) };
    });
    const response = await apiFetch(`/teacher/grades/${gradeId}/assessment-marks`, {
      method: 'PUT',
      body: JSON.stringify({ marks, remarks: document.getElementById('gradeRemarks').value.trim() }),
    });
    const result = await response.json();
    setStatus('gradeStatus', result.complete
      ? `Marks saved. Calculated total: ${Number(result.totalMark).toFixed(2)}%. Grade and grade points are ready for submission.`
      : 'Marks saved. One or more components are still missing; complete them before submitting for approval.',
    result.complete ? 'success' : 'info');
    await loadTeacherGrades();
  } catch (err) {
    setStatus('gradeStatus', err.message, 'error');
  } finally {
    submitButton.disabled = false;
  }
}

async function loadAssessmentComponents(courseId) {
  const container = document.getElementById('assessmentMarksFields');
  const submitButton = document.querySelector('#gradeForm [type="submit"]');
  const requestVersion = ++teacherAssessmentRequestVersion;
  if (!container) return;
  container.innerHTML = '<p>Loading course assessment structure…</p>';
  submitButton.disabled = true;
  try {
    const components = requireResponseArray(
      await apiGet(`/teacher/courses/${courseId}/assessment-components`), 'assessment components');
    if (requestVersion !== teacherAssessmentRequestVersion
        || Number(selectedTeacherCourse()?.id) !== Number(courseId)) return;
    window._teacherAssessmentComponents = components;
    if (!components.length) {
      container.innerHTML = '<p role="alert">No assessment structure is configured. Ask an administrator to configure this course before recording marks.</p>';
      return;
    }
    container.innerHTML = components.map(component => `
      <label class="teacher-field" for="assessmentScore-${component.id}">
        ${escapeHtml(component.displayName)} · ${escapeHtml(component.componentType.replace('_', ' '))}
        <small>${escapeHtml(component.weightPercentage)}% weight · maximum ${escapeHtml(component.maxScore)}</small>
        <input id="assessmentScore-${component.id}" data-component-score="${component.id}" type="number" min="0" max="${escapeHtml(component.maxScore)}" step="0.01" placeholder="Leave blank if mark is not available">
      </label>`).join('');
    submitButton.disabled = false;
  } catch (err) {
    if (requestVersion !== teacherAssessmentRequestVersion) return;
    window._teacherAssessmentComponents = [];
    container.innerHTML = `<p role="alert">${escapeHtml(err.message || 'Unable to load the course assessment structure.')}</p>`;
    setStatus('gradeStatus', err.message, 'error');
  }
}

async function loadAssessmentMarks(gradeId) {
  const marks = await apiGet(`/teacher/grades/${gradeId}/assessment-marks`);
  const fields = document.getElementById('assessmentMarksFields');
  marks.forEach(mark => {
    const input = fields.querySelector(`[data-component-score="${mark.componentId}"]`);
    if (input) input.value = mark.score ?? '';
  });
}

async function deleteGradeRecord(gradeId = null) {
  const id = Number(gradeId || document.getElementById('gradeRecordId').value);
  if (!id || !confirm(`Delete grade #${id}?`)) return;
  try {
    await apiFetch(`/teacher/grades/${id}`, { method: 'DELETE' });
    setStatus('gradeStatus', 'Grade deleted.', 'success');
    await loadTeacherGrades();
  } catch (err) { setStatus('gradeStatus', err.message, 'error'); }
}

async function submitGradeForApproval(gradeId = null) {
  const id = Number(gradeId || document.getElementById('gradeRecordId').value);
  if (!id) return setStatus('gradeStatus', 'Enter an existing grade ID.', 'error');
  try {
    await apiFetch(`/teacher/grades/${id}/submit`, { method: 'POST' });
    setStatus('gradeStatus', 'Grade submitted for administrator approval.', 'success');
    await loadTeacherGrades();
  } catch (err) { setStatus('gradeStatus', err.message, 'error'); }
}

function editTeacherGrade(gradeId, studentId) {
  const grade = (window._teacherGrades || []).find(item => item.id === Number(gradeId));
  if (!grade) return;
  document.getElementById('gradeRecordId').value = grade.id;
  document.getElementById('gradeStudent').value = studentId;
  document.getElementById('gradeRemarks').value = grade.remarks || '';
  const fields = document.getElementById('assessmentMarksFields');
  const submitButton = document.querySelector('#gradeForm [type="submit"]');
  fields.querySelectorAll('[data-component-score]').forEach(input => { input.disabled = true; });
  submitButton.disabled = true;
  setStatus('gradeStatus', 'Loading saved assessment marks…', 'info');
  loadAssessmentMarks(grade.id)
    .then(() => {
      fields.querySelectorAll('[data-component-score]').forEach(input => { input.disabled = false; });
      submitButton.disabled = false;
      setStatus('gradeStatus', `Editing assessment marks for ${grade.studentName}. The final grade is calculated automatically.`, 'info');
    })
    .catch(err => setStatus('gradeStatus', err.message || 'Unable to load assessment marks.', 'error'));
}

async function loadTeacherGrades() {
  const list = document.getElementById('teacherGradeList');
  const courseId = Number(selectedTeacherCourse()?.id);
  const requestVersion = ++teacherGradeRequestVersion;
  if (!list) return;
  if (!courseId) {
    list.innerHTML = '<p>Select a course to load grades.</p>';
    document.getElementById('exportTeacherGrades').disabled = true;
    return;
  }
  try {
    const grades = requireResponseArray(
      await apiGet(`/teacher/courses/${courseId}/grades`), 'course grades');
    if (requestVersion !== teacherGradeRequestVersion
        || Number(selectedTeacherCourse()?.id) !== courseId) return;
    window._teacherGrades = grades;
    document.getElementById('exportTeacherGrades').disabled = grades.length === 0;
    list.innerHTML = grades.length ? `
      <table class="roster-table">
        <thead><tr><th>Student</th><th>Total</th><th>Grade</th><th>Status</th><th>Remarks</th><th>Actions</th></tr></thead>
        <tbody>${grades.map(grade => `
          <tr>
            <td>${escapeHtml(grade.studentName)}</td>
            <td>${grade.totalMark == null ? 'NOT FINALIZED' : `${Number(grade.totalMark).toFixed(2)}%`}</td>
            <td>${escapeHtml(grade.gradeValue)}${grade.retakeRequired ? ' <span class="status-badge warning">Retake required</span>' : ''}${grade.attemptType === 'RETAKE_SUBMITTED' ? ` <span class="status-badge warning">Retake submitted · attempt ${escapeHtml(grade.attemptNumber)}</span>` : ' <span class="status-badge muted">Original attempt</span>'}</td>
            <td>${escapeHtml(grade.status)}</td>
            <td>${escapeHtml(grade.remarks || '—')}${grade.rejectionReason ? `<br>${escapeHtml(grade.rejectionReason)}` : ''}</td>
            <td class="teacher-actions">
              <button class="btn-secondary small" type="button" data-edit-grade="${escapeHtml(grade.id)}" data-student-id="${escapeHtml(grade.studentId)}">Enter/update marks</button>
              ${grade.status !== 'APPROVED' ? `<button class="btn-secondary small" type="button" data-submit-grade="${escapeHtml(grade.id)}">Submit for approval</button>` : ''}
              ${grade.status !== 'APPROVED' ? `<button class="btn-small delete" type="button" data-delete-grade="${escapeHtml(grade.id)}">Delete</button>` : ''}
            </td>
          </tr>`).join('')}</tbody>
      </table>` : '<p>No grades recorded for this course yet.</p>';
    list.querySelectorAll('[data-edit-grade]').forEach(button => button.addEventListener('click', () => editTeacherGrade(button.dataset.editGrade, button.dataset.studentId)));
    list.querySelectorAll('[data-submit-grade]').forEach(button => button.addEventListener('click', () => submitGradeForApproval(button.dataset.submitGrade)));
    list.querySelectorAll('[data-delete-grade]').forEach(button => button.addEventListener('click', () => deleteGradeRecord(button.dataset.deleteGrade)));
  } catch (err) {
    if (requestVersion !== teacherGradeRequestVersion) return;
    list.textContent = 'Unable to load course grades.';
    document.getElementById('exportTeacherGrades').disabled = true;
    setStatus('gradeStatus', err.message, 'error');
  }
}

async function submitMaterial(event) {
  event.preventDefault();
  const courseId = Number(selectedTeacherCourse()?.id);
  if (!courseId) return setStatus('materialStatus', 'Select an assigned course first.', 'error');
  let file = document.getElementById('materialFile').files[0];
  try {
    file = validateUploadFile(file, ['pdf', 'jpg', 'jpeg', 'png', 'gif']);
  } catch (err) {
    return setStatus('materialStatus', err.message, 'error');
  }
  try {
    const form = new FormData();
    form.append('courseId', courseId);
    form.append('title', document.getElementById('materialTitle').value.trim());
    form.append('description', document.getElementById('materialDescription').value.trim());
    form.append('file', file);
    await apiFetch('/materials', { method: 'POST', body: form });
    event.target.reset();
    const refreshed = await loadTeacherMaterials();
    if (refreshed) {
      setStatus('materialStatus', 'Material published successfully.', 'success');
    } else {
      const refreshMessage = document.getElementById('materialStatus').textContent.trim();
      setStatus('materialStatus',
        `Material published successfully. ${refreshMessage || 'The materials list could not be refreshed.'}`,
        'warning');
    }
  } catch (err) { setStatus('materialStatus', err.message, 'error'); }
}

async function loadTeacherMaterials() {
  const list = document.getElementById('teacherMaterialList');
  if (!list) return false;
  const courses = window._teacherCourses || [];
  if (!courses.length) {
    list.innerHTML = '<p>No assigned courses available.</p>';
    return false;
  }
  const results = await Promise.allSettled(courses.map(async course => ({
    course,
    materials: requireResponseArray(
      await apiGet(`/materials/course/${course.id}`), 'course materials'),
  })));
  const failedCourses = results.filter(result => result.status === 'rejected');
  const materials = results.filter(result => result.status === 'fulfilled')
    .flatMap(result => {
      const { course, materials: courseMaterials } = result.value;
      return courseMaterials.map(material => ({
      ...material,
      courseCode: course.courseCode,
      courseName: course.name,
      }));
    });
  list.innerHTML = materials.length ? materials.map(material => `
      <article class="teacher-request-item">
        <strong>${escapeHtml(material.title)}</strong>
        <span>${escapeHtml(material.courseCode || material.courseName || 'Assigned course')} · Uploaded ${escapeHtml((material.uploadedAt || '').replace('T', ' ') || 'date unavailable')}</span>
        ${material.description ? `<p>${escapeHtml(material.description)}</p>` : ''}
        <a class="btn-secondary" href="${API}/materials/${encodeURIComponent(material.id)}/download" target="_blank" rel="noopener">Download</a>
      </article>`).join('') : '<p>No materials published to your courses yet.</p>';
  if (failedCourses.length === courses.length) {
    list.textContent = 'Unable to load published course materials.';
    const firstFailure = failedCourses[0].reason;
    setStatus('materialStatus', firstFailure?.message || 'Unable to load published course materials.', 'error');
    return false;
  } else if (failedCourses.length) {
    setStatus('materialStatus',
      `Materials loaded for ${courses.length - failedCourses.length} of ${courses.length} courses; some course responses failed.`,
      'warning');
    return false;
  } else {
    setStatus('materialStatus', '', '');
    return true;
  }
}

async function loadAttendanceRoster() {
  const courseId = Number(document.getElementById('attendanceCourseSelect').value);
  const requestVersion = ++teacherAttendanceRequestVersion;
  const table = document.getElementById('courseAttendanceTable');
  const date = document.getElementById('attendanceDate').value;
  const tbody = table.querySelector('tbody');
  tbody.replaceChildren();
  table.hidden = true;
  if (!courseId || !date) {
    setStatus('attendanceStatus', 'Choose a course and class date to load the roster.', 'error');
    return;
  }
  setStatus('attendanceStatus', 'Loading attendance roster...', 'info');
  try {
    await loadAttendanceDisputes(courseId);
    const [students, records] = await Promise.all([
      apiGet(`/teacher/courses/${courseId}/students`)
        .then(result => requireResponseArray(result, 'attendance roster')),
      apiGet(`/teacher/courses/${courseId}/attendance?date=${encodeURIComponent(date)}`)
        .then(result => requireResponseArray(result, 'attendance records')),
    ]);
    if (requestVersion !== teacherAttendanceRequestVersion
        || Number(document.getElementById('attendanceCourseSelect').value) !== courseId
        || document.getElementById('attendanceDate').value !== date) return;
    const existing = new Map(records.map(record => [record.studentId, record]));
    tbody.innerHTML = students.map(student => {
      const existingRecord = existing.get(student.id);
      const status = existingRecord?.late ? 'late' : existingRecord ? existingRecord.present ? 'present' : 'absent' : '';
      return `<tr data-student-id="${student.id}"><td>${escapeHtml(student.fullName)}</td><td>${escapeHtml(student.registrationNumber || '—')}</td><td><label><input type="radio" name="attendance-${student.id}" value="present" ${status === 'present' ? 'checked' : ''} aria-label="Present for ${escapeHtml(student.fullName)}"> ✓</label></td><td><label><input type="radio" name="attendance-${student.id}" value="late" ${status === 'late' ? 'checked' : ''} aria-label="Late for ${escapeHtml(student.fullName)}"> ⏱</label></td><td><label><input type="radio" name="attendance-${student.id}" value="absent" ${status === 'absent' ? 'checked' : ''} aria-label="Absent for ${escapeHtml(student.fullName)}"> ✕</label></td></tr>`;
    }).join('');
    table.hidden = !students.length;
    setStatus('attendanceStatus', `${students.length} enrolled student${students.length === 1 ? '' : 's'} ready for approval.`, 'success');
  } catch (err) {
    if (requestVersion !== teacherAttendanceRequestVersion) return;
    setStatus('attendanceStatus', err.message, 'error');
  }
}

async function loadAttendanceDisputes(courseId) {
  const list = document.getElementById('attendanceDisputeList');
  if (!courseId || !list) return;
  const requestVersion = ++teacherDisputeRequestVersion;
  list.innerHTML = '<p>Loading disputes…</p>';
  try {
    const disputes = requireResponseArray(
      await apiGet(`/teacher/courses/${courseId}/attendance/disputes`), 'attendance disputes');
    if (requestVersion !== teacherDisputeRequestVersion) return;
    list.innerHTML = disputes.length ? disputes.map(dispute => `
      <article class="teacher-card compact">
        <strong>${escapeHtml(dispute.studentName)}</strong>
        <span>${escapeHtml(dispute.attendanceDate)} - ${dispute.requestedPresent ? 'Request present' : 'Request absent'}</span>
        <p>${escapeHtml(dispute.reason)}</p>
        <small>Status: ${escapeHtml(dispute.status)}</small>
        ${['OPEN', 'ESCALATED'].includes(dispute.status) ? `
          <button class="btn-secondary" type="button" data-csp-action="reviewAttendanceDispute" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(dispute.id)),('APPROVED'),(Number(courseId))]))}">Approve</button>
          <button class="btn-secondary" type="button" data-csp-action="reviewAttendanceDispute" data-csp-event="click" data-csp-args="${encodeURIComponent(JSON.stringify([(Number(dispute.id)),('REJECTED'),(Number(courseId))]))}">Reject</button>
        ` : ''}
      </article>`).join('') : '<p>No attendance disputes for this course.</p>';
  } catch (err) {
    if (requestVersion !== teacherDisputeRequestVersion) return;
    list.innerHTML = `<p>Unable to load attendance disputes: ${escapeHtml(err.message)}</p>`;
  }
}

async function reviewAttendanceDispute(disputeId, status, courseId) {
  const resolution = prompt('Resolution note:', status === 'APPROVED'
    ? 'Attendance correction approved.'
    : 'Attendance dispute rejected.');
  if (!resolution) return;
  try {
    await apiFetch(`/teacher/attendance/disputes/${disputeId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolution }),
    });
    await loadAttendanceDisputes(courseId);
  } catch (err) {
    alert(err.message || 'Attendance dispute could not be reviewed.');
  }
}

async function approveClassAttendance() {
  const courseId = Number(document.getElementById('attendanceCourseSelect').value);
  const date = document.getElementById('attendanceDate').value;
  const rows = [...document.querySelectorAll('#courseAttendanceTable tbody tr[data-student-id]')];
  if (!courseId || !date || !rows.length) return setStatus('attendanceStatus', 'Choose a course with enrolled students first.', 'error');
  if (rows.some(row => !row.querySelector('input:checked'))) {
    return setStatus('attendanceStatus', 'Select Present, Late, or Absent for every student before approval.', 'error');
  }
  if (!confirm(`Review and approve ${rows.length} attendance record${rows.length === 1 ? '' : 's'} for ${date}? You can correct them later, and changes will be audited.`)) {
    return;
  }
  try {
    const response = await apiFetch('/teacher/attendance/approve', {
      method: 'POST',
      body: JSON.stringify({ courseId, date, records: rows.map(row => {
        const status = row.querySelector('input:checked').value;
        return {
          studentId: Number(row.dataset.studentId),
          present: status !== 'absent',
          late: status === 'late',
          remarks: status === 'late'
            ? 'Marked late by teacher'
            : status === 'present'
              ? 'Marked present by teacher'
              : 'Marked absent by teacher',
        };
      }) }),
    });
    const saved = await response.json();
    setStatus('attendanceStatus', `Approved ${saved.length} attendance record${saved.length === 1 ? '' : 's'} for ${date}.`, 'success');
  } catch (err) { setStatus('attendanceStatus', err.message, 'error'); }
}

async function submitAssignment(event) {
  event.preventDefault();
  const courseId = Number(selectedTeacherCourse()?.id);
  if (!courseId) return setStatus('assignmentStatus', 'Select an assigned course first.', 'error');
  try {
    await apiFetch('/portal/teacher/assignments', { method: 'POST', body: JSON.stringify({
      courseId,
      title: document.getElementById('assignmentTitle').value.trim(),
      description: document.getElementById('assignmentDescription').value.trim(),
      dueAt: document.getElementById('assignmentDueAt').value,
    }) });
    setStatus('assignmentStatus', 'Assignment published successfully.', 'success');
    event.target.reset();
    await loadTeacherAssignments();
  } catch (err) { setStatus('assignmentStatus', err.message, 'error'); }
}

async function loadTeacherAssignments() {
  const list = document.getElementById('teacherAssignmentList');
  if (!list) return;
  try {
    const assignments = requireResponseArray(await apiGet('/portal/teacher/assignments'), 'published assignments');
    list.innerHTML = assignments.length ? assignments.map(assignment => `
      <article class="teacher-request-item">
        <strong>${escapeHtml(assignment.title)}</strong>
        <span>Course #${escapeHtml(assignment.courseId)} · Due ${escapeHtml(formatCampusDateTime(assignment.dueAt, assignment.timeZone))}</span>
        ${assignment.description ? `<p>${escapeHtml(assignment.description)}</p>` : ''}
        <button type="button" class="btn-secondary" data-assignment-submissions="${Number(assignment.id)}">View submissions</button>
      </article>`).join('') : '<p>No assignments published yet.</p>';
    list.querySelectorAll('[data-assignment-submissions]').forEach(button => {
      button.addEventListener('click', () => loadAssignmentSubmissions(
        Number(button.dataset.assignmentSubmissions), button));
    });
  } catch (err) {
    list.textContent = 'Unable to load published assignments.';
    setStatus('assignmentStatus', err.message, 'error');
  }
}

async function loadAssignmentSubmissions(assignmentId, button) {
  const output = document.getElementById('teacherAssignmentSubmissions');
  if (!output || !Number.isInteger(assignmentId) || assignmentId <= 0) return;
  button.disabled = true;
  output.textContent = 'Loading submissions...';
  try {
    const submissions = await apiGet(`/portal/teacher/assignments/${assignmentId}/submissions`);
    if (!Array.isArray(submissions)) {
      throw new Error('The assignment submissions response has an invalid format.');
    }
    output.innerHTML = submissions.length ? submissions.map(submission => `
      <article class="teacher-request-item">
        <strong>${escapeHtml(submission.studentName || `Student #${submission.studentId}`)}</strong>
        <span>Submitted ${escapeHtml((submission.submittedAt || '').replace('T', ' '))}</span>
        <p>${escapeHtml(submission.content || '')}</p>
      </article>`).join('') : '<p>No submissions have been received.</p>';
  } catch (err) {
    console.error('Failed to load assignment submissions', err);
    output.textContent = err.message || 'Unable to load assignment submissions.';
  } finally {
    button.disabled = false;
  }
}

function teacherLogout() { logout('admin-login.html'); }
function setStatus(id, message, kind) { const el = document.getElementById(id); if (el) { el.textContent = message; el.className = `teacher-status ${kind}`; } }
