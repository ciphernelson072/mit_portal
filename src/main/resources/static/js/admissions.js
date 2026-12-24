const admissionsApi = '/api/public/admissions';
let admissionOptionsReady = false;
let securityConfigReady = false;
let turnstileEnabled = false;
let turnstileLoadError = null;
const turnstileTokens = { admission: '', status: '' };
const turnstileWidgets = { admission: null, status: null };

async function admissionsRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${admissionsApi}${path}`, {
    credentials: 'same-origin',
    headers,
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
  return body;
}

function setAdmissionStatus(message, error = false) {
  const status = document.getElementById('admissionStatus');
  status.textContent = message;
  status.classList.toggle('error', error);
}

const applicationStatusGuidance = {
  SUBMITTED: 'Your application has been received. Keep your application number to check for updates.',
  UNDER_REVIEW: 'Your application is being reviewed. Contact admissions support if you need help.',
  ACCEPTED: 'Your application was accepted. A portal account is created after an administrator enrolls you; login details are provided after enrollment.',
  REJECTED: 'Your application was not accepted. Contact admissions support if you need clarification.',
  WITHDRAWN: 'This application is marked as withdrawn. Contact admissions support if you believe this is incorrect.',
};

const confirmation = document.getElementById('applicationConfirmation');
const copyApplicationNumberButton = document.getElementById('copyApplicationNumber');
const admissionForm = document.getElementById('admissionForm');
let submittedApplicationNumber = '';
let selectedProgrammeAwardType = '';

admissionForm.addEventListener('input', updateAdmissionSubmitButton);
admissionForm.addEventListener('change', updateAdmissionSubmitButton);

const qualificationLevel = document.getElementById('qualificationLevel');
if (qualificationLevel) {
  qualificationLevel.addEventListener('change', updateQualificationFields);
}
['qualificationIndexNumber', 'qualificationYear', 'passedSubjectCount', 'principalPassCount']
  .forEach(id => {
    const field = document.getElementById(id);
    if (field) field.addEventListener('input', updateQualificationFields);
  });

if (copyApplicationNumberButton && confirmation) {
  copyApplicationNumberButton.addEventListener('click', async () => {
    if (!submittedApplicationNumber) return;
    try {
      await navigator.clipboard.writeText(submittedApplicationNumber);
      copyApplicationNumberButton.textContent = 'Copied';
    } catch (error) {
      copyApplicationNumberButton.textContent = 'Copy unavailable — select the number to copy';
    }
  });
}

async function loadAdmissionOptions() {
  try {
    const [programs, year, documentRequirements] = await Promise.all([
      admissionsRequest('/programs'),
      admissionsRequest('/academic-year'),
      admissionsRequest('/document-requirements'),
    ]);
    renderAdmissionDocumentRequirements(documentRequirements);
    const programSelect = document.getElementById('programId');
    programSelect.replaceChildren(new Option('Choose a programme', ''));
    programs.forEach(program => programSelect.add(new Option(`${program.code} - ${program.name}`, program.id)));
    programSelect.dataset.awards = JSON.stringify(programs.reduce((awards, program) => {
      awards[String(program.id)] = program.awardType || '';
      return awards;
    }, {}));
    programSelect.addEventListener('change', () => {
      const awards = JSON.parse(programSelect.dataset.awards || '{}');
      selectedProgrammeAwardType = awards[programSelect.value] || '';
      updateQualificationFields();
    });
    programSelect.disabled = programs.length === 0;
    const yearSelect = document.getElementById('academicYearId');
    yearSelect.replaceChildren(new Option(year.name || 'No active academic year configured', year.id || ''));
    yearSelect.disabled = !year.id;
    const ready = programs.length > 0 && Boolean(year.id);
    admissionOptionsReady = ready;
    updateAdmissionSubmitButton();
    if (!ready) {
      const missing = [];
      if (!programs.length) missing.push('active programmes');
      if (!year.id) missing.push('an active academic year');
      setAdmissionStatus(`Applications cannot be submitted yet: the institution must configure ${missing.join(' and ')}.`, true);
    } else {
      setAdmissionStatus('');
    }
  } catch (error) {
    document.getElementById('programId').disabled = true;
    document.getElementById('academicYearId').disabled = true;
    document.getElementById('submitAdmissionButton').disabled = true;
    setAdmissionStatus(error.message, true);
  }
}

function relevantEvidencePresent(level) {
  if (!level) return true;
  const needle = level === 'UCE' ? 'UCE' : 'UACE';
  return Array.from(document.querySelectorAll('#admissionDocumentChecklist input[type="file"]'))
    .some(input => input.files?.[0]
      && input.closest('label')?.textContent?.toUpperCase().includes(needle));
}

function qualificationComplete() {
  const level = document.getElementById('qualificationLevel')?.value || '';
  if (!level) return true;
  const indexNumber = document.getElementById('qualificationIndexNumber')?.value.trim();
  const year = Number(document.getElementById('qualificationYear')?.value || 0);
  if (!indexNumber || year < 1900 || year > 2100) return false;
  if (!relevantEvidencePresent(level)) return false;
  if (level === 'UCE') {
    const passed = Number(document.getElementById('passedSubjectCount')?.value || -1);
    return passed >= 0;
  }
  const principals = Number(document.getElementById('principalPassCount')?.value || -1);
  return principals >= 0;
}

function updateQualificationFields() {
  const level = document.getElementById('qualificationLevel')?.value || '';
  const passedLabel = document.getElementById('passedSubjectCountLabel');
  const principalLabel = document.getElementById('principalPassCountLabel');
  if (passedLabel) passedLabel.hidden = level !== 'UCE';
  if (principalLabel) principalLabel.hidden = level !== 'UACE';

  const hint = document.getElementById('qualificationRouteHint');
  if (!hint) return;
  if (!level) {
    hint.textContent = '';
  } else if (level === 'UCE') {
    const passed = Number(document.getElementById('passedSubjectCount')?.value || 0);
    hint.textContent = selectedProgrammeAwardType === 'CERTIFICATE'
      ? (passed >= 5
        ? 'Provisional route: Certificate. A provisionally eligible UCE applicant still requires admissions verification.'
        : 'Provisional route: Manual review. UCE passed subjects are below the provisional Certificate threshold.')
      : 'UCE is routed toward Certificate awards. The selected programme must be configured as Certificate for direct eligibility.';
  } else {
    const principals = Number(document.getElementById('principalPassCount')?.value || 0);
    if (selectedProgrammeAwardType === 'BACHELOR') {
      hint.textContent = principals >= 2
        ? 'Provisional route: Degree. Admissions must verify subjects and programme-specific requirements.'
        : 'Provisional route: Manual review. Degree entry commonly requires sufficient UACE principal passes.';
    } else if (selectedProgrammeAwardType === 'DIPLOMA') {
      hint.textContent = principals >= 1
        ? 'Provisional route: Diploma. Admissions must verify subjects and programme-specific requirements.'
        : 'Provisional route: Manual review. Diploma entry requires approved UACE evidence.';
    } else {
      hint.textContent = 'Manual review: the selected programme award type is not configured.';
    }
  }
  updateAdmissionSubmitButton();
}

function updateAdmissionSubmitButton() {
  const submitButton = document.getElementById('submitAdmissionButton');
  if (submitButton) {
    submitButton.disabled = !admissionOptionsReady
      || !securityConfigReady
      || !admissionForm.checkValidity()
      || !qualificationComplete()
      || Boolean(turnstileLoadError)
      || (turnstileEnabled && !turnstileTokens.admission);
  }
  const statusButton = document.getElementById('checkApplicationStatusButton');
  if (statusButton) {
    statusButton.disabled = !securityConfigReady
      || Boolean(turnstileLoadError)
      || (turnstileEnabled && !turnstileTokens.status);
  }
}

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Human verification could not load.'));
    document.head.append(script);
  });
}

function renderTurnstileWidgets(siteKey) {
  return new Promise((resolve, reject) => {
    window.turnstile.ready(() => {
      try {
        [
          { key: 'admission', element: 'admissionTurnstile', action: 'admission_submit' },
          { key: 'status', element: 'statusTurnstile', action: 'application_status' },
        ].forEach(widget => {
          const container = document.getElementById(widget.element);
          if (!container) return;
          container.hidden = false;
          turnstileWidgets[widget.key] = window.turnstile.render(container, {
            sitekey: siteKey,
            action: widget.action,
            callback: token => {
              turnstileTokens[widget.key] = token;
              updateAdmissionSubmitButton();
            },
            'expired-callback': () => {
              turnstileTokens[widget.key] = '';
              updateAdmissionSubmitButton();
            },
            'error-callback': () => {
              turnstileTokens[widget.key] = '';
              updateAdmissionSubmitButton();
              setAdmissionStatus('Human verification failed to load. Please refresh and try again.', true);
            },
          });
        });
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function loadAdmissionSecurityConfig() {
  try {
    const config = await admissionsRequest('/security-config');
    turnstileEnabled = config.turnstileEnabled === true;
    if (turnstileEnabled) {
      if (typeof config.turnstileSiteKey !== 'string' || !config.turnstileSiteKey.trim()) {
        throw new Error('Human verification is enabled but is not configured correctly.');
      }
      await loadTurnstileScript();
      await renderTurnstileWidgets(config.turnstileSiteKey);
    }
    securityConfigReady = true;
    updateAdmissionSubmitButton();
  } catch (error) {
    turnstileLoadError = error;
    updateAdmissionSubmitButton();
    setAdmissionStatus(error.message, true);
    const statusResult = document.getElementById('statusResult');
    if (statusResult) statusResult.textContent = 'Human verification is unavailable. Please try again later.';
  }
}

function resetTurnstileWidget(key) {
  turnstileTokens[key] = '';
  if (turnstileEnabled && turnstileWidgets[key] !== null) {
    window.turnstile.reset(turnstileWidgets[key]);
  }
  updateAdmissionSubmitButton();
}

function renderAdmissionDocumentRequirements(requirements) {
  const container = document.getElementById('admissionDocumentChecklist');
  if (!container) return;
  if (!Array.isArray(requirements)) throw new Error('Admission document requirements are unavailable.');
  if (!requirements.length) {
    container.textContent = 'No additional documents are currently required.';
    return;
  }
  container.innerHTML = requirements.map(requirement => `
    <label class="admission-document-item">
      <span>${escapeAdmissionText(requirement.name)}${requirement.required ? ' (required)' : ' (optional)'}</span>
      ${requirement.description ? `<small>${escapeAdmissionText(requirement.description)}</small>` : ''}
      <input type="file" id="admissionDocument_${Number(requirement.id)}"
        name="document_${Number(requirement.id)}"
        accept="application/pdf,image/png,image/jpeg,image/gif" ${requirement.required ? 'required' : ''}>
    </label>`).join('');
}

function escapeAdmissionText(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

admissionForm.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = document.getElementById('submitAdmissionButton');
  submitButton.disabled = true;
  try {
    const formData = new FormData();
    formData.append('applicantName', document.getElementById('applicantName').value.trim());
    formData.append('email', document.getElementById('email').value.trim());
    formData.append('phone', document.getElementById('phone').value.trim());
    formData.append('programId', document.getElementById('programId').value);
    formData.append('academicYearId', document.getElementById('academicYearId').value);
    const qualificationLevelValue = document.getElementById('qualificationLevel').value;
    if (qualificationLevelValue) {
      formData.append('qualificationLevel', qualificationLevelValue);
      formData.append('qualificationIndexNumber',
        document.getElementById('qualificationIndexNumber').value.trim());
      formData.append('qualificationYear', document.getElementById('qualificationYear').value);
      formData.append('qualificationResults',
        document.getElementById('qualificationResults').value.trim());
      if (qualificationLevelValue === 'UCE') {
        formData.append('passedSubjectCount',
          document.getElementById('passedSubjectCount').value);
      } else {
        formData.append('principalPassCount',
          document.getElementById('principalPassCount').value);
      }
    }
    if (turnstileEnabled) formData.append('turnstileToken', turnstileTokens.admission);
    document.querySelectorAll('#admissionDocumentChecklist input[type="file"]').forEach(input => {
      if (input.files?.[0]) {
        formData.append(input.name, input.files[0]);
      }
    });
    const result = await admissionsRequest('/applications', {
      method: 'POST',
      body: formData,
    });
    form.reset();
    await loadAdmissionOptions();
    submittedApplicationNumber = result.applicationNumber;
    document.getElementById('submittedApplicationNumber').textContent = submittedApplicationNumber;
    confirmation.hidden = false;
    const emailMessage = result.emailMessage || (result.emailSent
      ? 'A confirmation email has been sent; check your inbox and spam folder.'
      : 'Email confirmation could not be sent.');
    const routeMessage = result.qualificationRoute
      ? ` Provisional qualification route: ${result.qualificationRoute}. Admissions must verify the submitted evidence and approve the final route.`
      : '';
    setAdmissionStatus(`Application submitted. Your application number is ${submittedApplicationNumber}. Save it; you will need it with the email address used to apply to check your status.${routeMessage} ${emailMessage} This is not a portal login: after acceptance and enrollment, you will receive your username and a one-time temporary password separately.`);
  } catch (error) {
    setAdmissionStatus(error.message, true);
  } finally {
    resetTurnstileWidget('admission');
  }
});

document.getElementById('statusForm').addEventListener('submit', async event => {
  event.preventDefault();
  const result = document.getElementById('statusResult');
  try {
    const application = await admissionsRequest('/applications/status', {
      method: 'POST',
      body: JSON.stringify({
        applicationNumber: document.getElementById('applicationNumber').value.trim(),
        email: document.getElementById('statusEmail').value.trim(),
        ...(turnstileEnabled ? { turnstileToken: turnstileTokens.status } : {}),
      }),
    });
    const statusCode = String(application.status || '').toUpperCase();
    const statusLabel = statusCode.split('_').join(' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
    result.textContent = [
      `Application: ${application.applicationNumber}`,
      `Programme: ${application.program}`,
      `Academic year: ${application.academicYear}`,
      `Status: ${statusLabel}`,
      application.qualificationRoute
        ? `Qualification route: ${application.qualificationRoute}`
        : '',
      application.qualificationReviewStatus
        ? `Qualification review: ${application.qualificationReviewStatus}`
        : '',
      applicationStatusGuidance[statusCode] || 'For help interpreting this status, contact admissions support.',
    ].filter(Boolean).join('\n');
  } catch (error) {
    result.textContent = error.message;
  } finally {
    resetTurnstileWidget('status');
  }
});

updateQualificationFields();
loadAdmissionSecurityConfig();
loadAdmissionOptions();
