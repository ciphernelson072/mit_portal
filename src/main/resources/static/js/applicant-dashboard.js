if (requireRole('APPLICANT')) {
  document.getElementById('logoutButton').addEventListener('click', () => logout());
  loadApplicantPortal().catch(error => {
    document.getElementById('applicationsStatus').textContent = error.message || 'Applications could not be loaded.';
  });
}

async function loadApplicantPortal() {
  const [account, applications] = await Promise.all([
    apiGet('/my/account'),
    apiGet('/my/applications'),
  ]);
  document.getElementById('accountIdentifier').textContent = `Portal Account ID: ${account.userIdentifier}`;
  const container = document.getElementById('applications');
  container.replaceChildren();
  if (!applications.length) {
    document.getElementById('applicationsStatus').textContent = 'No applications are linked to this account yet.';
    return;
  }
  document.getElementById('applicationsStatus').textContent = `${applications.length} application(s)`;
  applications.forEach(application => {
    const row = document.createElement('article');
    row.className = 'application-row';
    const title = document.createElement('h3');
    title.textContent = application.applicationNumber;
    const details = document.createElement('p');
    details.textContent = `${application.program} · ${application.academicYear} · ${application.status}`;
    row.append(title, details);
    container.append(row);
  });
}
