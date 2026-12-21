if (requireRole('GUARDIAN')) {
  document.getElementById('logoutButton').addEventListener('click', () => logout());
  loadGuardianPortal().catch(error => {
    document.getElementById('guardianStatus').textContent = error.message || 'Guardian relationships could not be loaded.';
  });
}

async function loadGuardianPortal() {
  const guardian = await apiGet('/guardian/me');
  document.getElementById('guardianIdentifier').textContent =
    `${guardian.fullName} · Portal Account ID: ${guardian.userIdentifier}`;
  const container = document.getElementById('relationships');
  container.replaceChildren();
  if (!guardian.relationships.length) {
    document.getElementById('guardianStatus').textContent = 'No student relationships have been provisioned.';
    return;
  }
  document.getElementById('guardianStatus').textContent = 'Relationship status';
  guardian.relationships.forEach(relationship => {
    const row = document.createElement('p');
    row.className = 'relationship-row';
    row.textContent = `${relationship.relationshipType} · ${relationship.status}`;
    container.append(row);
  });
}
