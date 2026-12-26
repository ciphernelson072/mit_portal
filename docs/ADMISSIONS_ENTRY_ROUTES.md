# Uganda Admissions Entry Routes

## Purpose

This feature supports preliminary academic-entry routing for public admission
applications. It uses UNEB UCE and UACE evidence, recommends a programme level,
and requires human admissions verification. It does not grant admission or
create a student account.

## Qualification levels

### UCE / Senior Four

Applicants enter UCE index, examination year, subject results, and passed
subject count. The relevant UCE certificate or result slip must be uploaded.

The system can recommend a Certificate route when the selected programme is
classified as `CERTIFICATE` and an active institution-approved policy is met.

UCE applications for Diploma or Degree programmes remain manual review routes
rather than automatic cross-level qualification.

### UACE / Senior Six

Applicants enter UACE index, examination year, subject results, and principal
pass count. The relevant UACE certificate or result slip must be uploaded.

The system can recommend:

- `DIPLOMA` when the selected programme is `DIPLOMA` and the approved policy
  principal-pass minimum is met.
- `DEGREE` when the selected programme is `BACHELOR` and the approved policy
  principal-pass minimum is met.
- `MANUAL_REVIEW` when evidence, subject requirements, policy approval, or
  award classification is incomplete.

## Policy approval

The recommended policy must be institution-approved before automatic eligibility
becomes active. Database records in `admission_entry_policies` require:

- qualification level;
- award type;
- minimum passed subjects or principal passes;
- policy version;
- approving authority;
- approval reference.

The seeded `UG_ENTRY_V1_PROVISIONAL` thresholds are not institution approval:

- UCE to Certificate: 5 passed subjects;
- UACE to Diploma: 1 principal pass;
- UACE to Degree: 2 principal passes.

MIT admissions officials must replace or approve these thresholds for actual
programme rules, relevant subjects, aggregate rules, and special entry.

## Evidence

The public form requires:

- UCE certificate/result slip for UCE applications;
- UACE certificate/result slip for UACE applications.

Evidence is initially `UPLOADED_UNVERIFIED`. An admissions reviewer must verify
or reject it and may override the route with a recorded reason.

## Reviewer workflow

Authorized admissions staff can:

- view the qualification level, index, year, counts, subject text, evidence,
  recommended route, rule outcome, and policy version;
- download the uploaded UCE/UACE evidence;
- mark the evidence verified, rejected, or manual review;
- override the recommended route;
- record an eligible/non-eligible override and review note.

Acceptance or rejection remains an admissions decision. Qualification routing
does not replace application review or create student accounts.
