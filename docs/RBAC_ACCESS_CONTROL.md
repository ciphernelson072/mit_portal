# Role-Based Access Control

## Policy and enforcement

This document describes the implemented access policy for the application's eight existing roles. `ADMIN` is the System Administrator role; it is not an additional role. Role ordering below is organizational only: roles do not inherit permissions from roles above them, and a user receives only the authorities of the active role assignment selected for the request.

Authorization is enforced at request and controller-method boundaries. Delegated permissions are additionally restricted by `RolePermissionPolicy`; persisted grants that are outside that role's allowlist are not loaded as authorities. Department and personal-data boundaries are enforced by scoped access checks where available. Unlisted access is denied.

**CRUD notation:** `C` create, `R` read, `U` update, `D` delete/deactivate. `Own`, `course`, `department`, or `system-only` qualifies the scope. `-` means no access. Rights are not implied by the table's hierarchy.

## Ordered role hierarchy and boundaries

| Tier | Existing role | Operational responsibility | Boundary |
|---|---|---|---|
| 1 - Infrastructure and governance | **System Administrator (`ADMIN`)** | Provision and deactivate system accounts; administer approved role assignments and permission grants; configure portal/system settings; inspect minimized system/security audit and delivery metadata. | No routine access to student, staff, academic, exam, service-request, procurement, HR, or financial record payloads. Cannot hold any other active role, including `STUDENT`. No break-glass path is enabled. |
| 2 - Institution-wide academic administration | **Academic Registrar (`ACADEMIC_REGISTRAR`)** | Maintain student/teacher institutional records, course structure and registration; access academic records and reports; administer academic operations. | Institution-wide academic scope only. Does not inherit finance, admissions-review, exam decision, or system configuration rights. |
| 2 - Financial operations | **Bursar (`BURSAR`)** | Administer fees, financial holds, payment confirmation, refunds, reconciliation, waivers, and bursar-visible scholarship operations. | Financial records and finance-related reporting only; no procurement permission is currently approved. |
| 2 - Admissions operations | **Admissions Officer (`ADMISSIONS_OFFICER`)** | Review admissions applications and record admissions decisions through the admissions workflow. | Admissions records only; no general student-record administration or finance access. |
| 2 - Examination operations | **Examination Officer (`EXAMINATION_OFFICER`)** | Manage exams and permits and publish results through examination workflows. | Examination records and assigned exam workflows; no general student administration or finance access. |
| 3 - Department academic oversight | **Head of Department (`HOD`)** | Review and approve grades within the assigned department; use department-scoped academic workflows. | Assigned department only; cannot approve outside the department or perform institution-wide registrar functions. |
| 4 - Instruction and course delivery | **Teacher (`TEACHER`)** | Manage own teaching assignments, course materials, announcements, attendance, assessments and leave requests; access assigned-course and own-staff data. | Own account, assigned courses, enrolled students needed for teaching, and own leave. No institution-wide student or finance access. |
| 5 - End user | **Student (`STUDENT`)** | Use self-service academic, finance, document, course, library, accommodation, research, and support features where available. | Own profile and records, own enrolled courses, own submissions, and own requests only. No staff or peer records. |

## Dashboard access and role entry

Successful authentication routes each role to one canonical dashboard. The
student and staff login pages both use the same role-to-dashboard mapping;
the role-switcher uses that mapping after the server accepts a switch to an
existing role assignment. Changing the active assignment does not grant
permissions from another role.

| Existing role | Login entry | Landing and direct dashboard route | Dashboard modules and operational scope |
|---|---|---|---|
| **System Administrator (`ADMIN`)** | `/admin-login.html` or `/portal-login.html` | `/admin-dashboard.html` | System Status, Users (system-account provisioning), and Settings (approved system configuration). The page hides business modules and exposes sanitized system/security metadata only; business action queues are available only in the authorized operational roles' workspace. |
| **Academic Registrar (`ACADEMIC_REGISTRAR`)** | `/admin-login.html` or `/portal-login.html` | `/operations.html` | Shared Operations shell; Curriculum, Registration, Institution Directory, and Academic Records workflows that the active role and server policy authorize. Institutional academic scope; no finance, admissions-review, exam decision, or system configuration modules. |
| **Bursar (`BURSAR`)** | `/admin-login.html` or `/portal-login.html` | `/operations.html` | Shared Operations shell; Finance Extensions and Scholarships, plus the shared section/directory lookups explicitly exposed by the workflow registry. Finance-only data and operation-specific permissions. |
| **Head of Department (`HOD`)** | `/admin-login.html` or `/portal-login.html` | `/operations.html` | Shared Operations shell; Grade Approvals, shared section browsing, and Institution Directory workflows. Grade review requires the active HOD role and an assigned department scope; delegated grade permissions alone do not authorize review. |
| **Admissions Officer (`ADMISSIONS_OFFICER`)** | `/admin-login.html` or `/portal-login.html` | `/operations.html` | Shared Operations shell; Admissions, shared section browsing, and Institution Directory workflows. Admissions applications and authorized enrollment decisions only. |
| **Examination Officer (`EXAMINATION_OFFICER`)** | `/admin-login.html` or `/portal-login.html` | `/operations.html` | Shared Operations shell; Exam Permits, shared section browsing, and Institution Directory workflows. Examination and permit scope only. |
| **Teacher (`TEACHER`)** | `/admin-login.html` or `/portal-login.html` | `/teacher-dashboard.html` | Class Roster, Result Status, Gradebook, Attendance, Course Materials, Assignments, Registrar Requests, HR Leave, Messages, and Account Security. Teaching and student context is limited to assigned courses/classes; leave and staff data are self-scoped. |
| **Student (`STUDENT`)** | `/index.html` or `/portal-login.html` | `/dashboard.html` | Dashboard, Academics, Timetable, Assignments, Attendance, own Finance, Course Catalogue, Scholarships, Hostel, Library, Announcements, Campus Life, Documents, Support, Messages, Notifications, Profile, and Account Security. Own account and records only. No Operations workspace link. |

The Operations page is a shared shell, not a shared permission set. Its
workflow registry filters actions using server-issued authorities, and each
workflow API must still enforce its own role, permission, and record scope.
Its action queue follows the same active-role boundary: admissions applications
are shown only to Admissions Officers, department grades only to HODs, finance
reviews only to Bursars, and exam permits only to Examination Officers. Failed
sources are reported alongside successfully loaded items; workflows without an
approved operator role are not queried or included.
Only `ACADEMIC_REGISTRAR`, `BURSAR`, `HOD`, `ADMISSIONS_OFFICER`, and
`EXAMINATION_OFFICER` may load `/operations.html`. `ADMIN`, `TEACHER`, and
`STUDENT` are denied that route and do not receive an Operations link from
their dashboards.

`SecurityConfig` is authoritative for direct page requests: the student,
teacher, and System Administrator dashboard routes require their exact role;
the Operations route requires one of its five operational roles. Client-side
redirects and menu filtering are usability controls only. APIs continue to
authorize independently, including when a user types a URL or alters browser
storage. The active-role switch endpoint validates the assignment, then the
shared landing map sends the user to the selected role's canonical dashboard.

## Granular data access control matrix

The matrix lists the effective operational rights provided by the currently implemented roles. Any grant shown is still constrained by endpoint-specific ownership, course, department, and workflow checks. A role with `-` cannot gain the right by a dynamic grant unless the role is explicitly allowlisted in `RolePermissionPolicy`.

| Module / data domain | System Administrator | Academic Registrar | Bursar | Admissions Officer | Examination Officer | HOD | Teacher | Student |
|---|---|---|---|---|---|---|---|---|
| System account identity and provisioning | `C/R/U/D` system accounts; minimized identity fields | `-` | `-` | `-` | `-` | `-` | `-` | `-` |
| Role assignments and permission grants | `C/R/U/D` assignments through controlled workflow; grants limited to approved role allowlists | `-` | `-` | `-` | `-` | `-` | `-` | `-` |
| Portal/system configuration | `R/U` system configuration | `-` | `-` | `-` | `-` | `-` | `-` | `-` |
| System/security audit and email-delivery metadata | `R` filtered metadata; no event details or notification retry | `-` | `-` | `-` | `-` | `-` | `-` | `-` |
| Student identity and institutional record | `-` | `R/U/D` institutional student records; restore deactivated records | `R` only when needed by finance workflows | `R/U` application review; `C` student enrollment after acceptance | `R` only when required by exam workflows | `R` department/course-bound student context | `R` assigned-course students | `R/U` own self-service profile; no peer records |
| Teacher/staff institutional record | `-` | `C/R/U/D` managed teacher records | `-` | `-` | `-` | `R` department context | `R/U` own staff profile and own leave request | `-` |
| Admissions applications and decisions | `-` | `R` admitted student data only | `-` | `R/U` application review and decision; no general deletion | `-` | `-` | `-` | `C/R/U` own application where self-service is enabled |
| Academic institution structure, curriculum and registration | `-` | `C/R/U` course categories, courses, course units and registration; delete only where an explicit delete action exists | `-` | `-` | `R` exam-related course context | `R` department context; owned-course operations only where independently authorized | `R` assigned teaching operations | `R` eligible/enrolled course information; `C` own registration requests |
| Academic records and reports | `-` | `R/U` registrar report and academic-record workflows | `-` for academic payloads | `-` | `R/U` exam-result and permit workflows | `C/R/U` grade import/review/approval within assigned department; review requires active HOD role and department scope | `C/R/U` grade submissions for owned courses; no approval | `R` own verified/published records only |
| Assignments, submissions and course materials | `-` | `R` where required for academic administration | `-` | `-` | `R` only when required for exams | `R` assigned-course context | `C/R` assignments and materials for courses the teacher owns; review assigned submissions | `R` enrolled course content; `C` own assignment submissions |
| Attendance | `-` | `R` for approved academic reporting | `-` | `-` | `-` | `R` department oversight where available | `C/R/U` assigned classes and attendance disputes; no general delete | `R` own attendance; `C/R` own attendance disputes |
| Exams and exam permits | `-` | `R` academic administration context | `-` | `-` | `C/R/U` exam and permit workflows; publish results only through examination workflow | `R` department context only | `R` assigned course/exam context | `C/R` own permit and published exam information |
| Fees, holds, payments, refunds, waivers and reconciliation | `-` | `-` | `C/R/U` finance operations, each behind its operation-specific permission; no generic financial-record deletion | `-` | `-` | `-` | `-` | `R` own financial records; `C` own payment initiation where supported |
| Scholarships | `-` | `-` | `C/R/U` bursar scholarship administration | `-` | `-` | `-` | `-` | `R/C` own scholarship application/status |
| Procurement, suppliers and assets | `-` | `-` | `-` | `-` | `-` | `-` | `-` | `-` |
| HR staff records and leave administration | `-` | `-` | `-` | `-` | `-` | `-` | `C/R` own leave requests; `R` own staff profile only | `-` |
| Service requests and request history | `-` | `-` | `-` | `-` | `-` | `-` | `C/R` own requests only | `C/R` own requests only |
| Student/teacher files and documents | `-` | `R` managed student/teacher documents as required by registrar duties | `-` | `R` application documents in admissions workflow | `R` exam documents only where required | `R` department/course attachments where authorized | `C/R/U` own or authorized course files | `C/R/U` own files and student documents |
| Research/thesis records | `-` | `-` | `-` | `-` | `-` | `-` | `-` unless separately authorized as a student supervisor | `C/R` own project and thesis submissions; no update or reviewer decision rights |
| Quality/accreditation records | `-` | `R` published/visible program summaries | `R` published/visible program summaries | `R` published/visible program summaries | `R` published/visible program summaries | `R` published/visible program summaries | `R` published/visible program summaries | `R` published/visible program summaries |
| Library circulation and catalog administration | `-` | `R` catalog only | `R` catalog only | `R` catalog only | `R` catalog only | `R` catalog only | `R` catalog only | `R` catalog and own loans; no borrower or catalog administration |
| Accommodation/hostel records | `-` | `-` | `-` | `-` | `-` | `-` | `-` | `R` room list and own allocations; no allocation administration |
| Announcements and notifications | `-` | `R` audience-visible notices | `R` audience-visible notices | `R` audience-visible notices | `R` audience-visible notices | `R` audience-visible notices | `C` announcements; `R` audience-visible notices | `R` audience-visible notices |
| Bulk email campaigns and recipient data | `-` | `-` | `-` | `-` | `-` | `-` | `-` | `-` |

### Matrix interpretation and implementation boundaries

- CRUD is a maximum operation set, not permission to access every row. Ownership, assignment, department, and workflow checks narrow it further.
- Some modules expose self-service features even though no administrative role currently exists to operate the module. For example, students can use their own library, accommodation, research, and support functions, but no current role can administer those domains.
- Where a module's endpoint is protected by a permission not assigned to any approved role, the effective access for all current roles is denied. This includes procurement, HR administration, request triage, library administration, accommodation administration, quality review, research review, and bulk email campaigns.
- Data access via aggregated dashboard routes is also subject to this policy. The System Administrator dashboard loads only system status and minimized account/audit/email metadata; business summaries and operational payloads are not part of that dashboard.

## System Administrator isolation and audit controls

1. `ADMIN` is confined to system account provisioning, role/permission administration, system configuration, health/status information, and filtered system/security audit and email-delivery metadata.
2. Requests to other `/api/**` business surfaces are denied for `ADMIN`; dashboard initialization does not request academic, exam, student, teacher, attendance, procurement, or finance payloads.
3. Account responses are minimized to system-account identity fields. System audit responses omit event details and are filtered to system/security event categories. Email delivery responses expose minimized operational metadata; `ADMIN` cannot retry user notifications.
4. `ADMIN` receives no delegated permission. The role assignment policy rejects any additional active role on a System Administrator account, including `STUDENT`. No role inheritance or legacy grant bypass is allowed.
5. Break-glass access is **not implemented**. No routine administrator access to business payloads is permitted. If emergency access is approved later, it must be time-bound, reason-coded, independently approved, narrowly scoped, logged with protected audit evidence, and reviewed after use.

## User and role administration workflow

The Admin dashboard's direct account form creates System Administrator accounts only. Student and teacher accounts must be created or changed through their managed student/staff workflows. For operational staff who do not yet have portal accounts, a System Administrator can provision a named account with a work email and role request. The account stays disabled until the staff member verifies the email and a different System Administrator approves the request. Approval activates the account and sends a password-setup link to the verified address; the initial credential is randomly generated and never displayed. Rejected or unverified provisioning requests do not create login access. HOD provisioning requires an active department scope, Admissions Officer provisioning uses the fixed `ADMISSIONS` scope, and other operational roles use `GLOBAL`. Existing operational role grants and revocations are also audited requests with a reason, and the proposer cannot approve their own request. The server validates each scope and enforces independent review.

The Admin user list and role-assignment APIs remain restricted to `ADMIN`. A 403 indicates that the current authenticated request did not satisfy that authorization rule; the dashboard directs the operator to reauthenticate and verify the account role rather than weakening the endpoint policy.

## Recommended New Roles (Pending Approval)

These are recommendations only. They are not existing roles, are not included in the active matrix, and have no permissions assigned or implemented.

| Recommended role | Technical justification |
|---|---|
| Procurement Officer | Procurement and asset endpoints currently have no approved role allowlisted for `PROCUREMENT_MANAGE`; leaving the module inaccessible is safer than granting finance or administrator access to procurement data. |
| HR Officer | Staff records and leave-review endpoints require `HR_MANAGE`, which is intentionally not assigned to the existing roles. HR records and employment decisions need a dedicated operational boundary. |
| Service Desk Officer | Student/staff request triage, assignment, and history require `SERVICE_REQUEST_MANAGE`; neither System Administrator nor requesters should have operator access to all request payloads. |
| Library Administrator | Catalog and circulation administration requires `LIBRARY_MANAGE`; student self-service does not justify broad catalog or borrower-data administration. |
| Accommodation Coordinator | Room inventory and allocation administration requires `ACCOMMODATION_MANAGE`; student self-service must remain separated from institution-wide housing records. |
| Research Reviewer | Review and decision actions require `RESEARCH_REVIEW`; student submission rights should not confer reviewer access or decision authority. |
| Quality Assurance Officer | Accreditation and program-outcome administration requires `QUALITY_REVIEW`, which is not assignable to any current role. |
| Communications Officer | Bulk campaigns expose recipient selection and messaging capabilities through `EMAIL_CAMPAIGN_MANAGE`; those actions should not be granted to System Administrators or unrelated operational roles. |
| Independent Access Governance Approver | Role-assignment and permission administration are currently held by System Administrator. An independent approval role could provide maker-checker separation for privileged changes without granting it business-data access. |
| Break-glass Approver | If emergency access is approved, an independent approver is needed to prevent the System Administrator from authorizing their own exceptional access. Break-glass remains disabled pending explicit approval and a separately designed audited workflow. |

## Source of truth

The executable policy is maintained in `RolePermissionPolicy`, `PermissionService`, `CustomUserDetailsService`, `RoleSeparationPolicy`, `SecurityConfig`, and controller-level authorization checks. Update this document alongside changes to those policies or to role-scoped endpoint behavior.
