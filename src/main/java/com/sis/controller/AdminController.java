package com.sis.controller;

import com.sis.dto.*;
import com.sis.entity.*;
import com.sis.exception.ResourceNotFoundException;
import com.sis.repository.AuditLogRepository;
import com.sis.repository.StudentRepository;
import com.sis.repository.TeacherRepository;
import com.sis.service.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.logging.Logger;

/**
 * Admin Controller - Handles all administrative operations.
 * Administrative operations. Most endpoints require ADMIN; academic and admissions
 * decisions are explicitly assigned to their institutional roles.
 * <p>
 * Every request/response here is a DTO - entities (User/Student/Teacher) never cross
 * this boundary. That matters even for admin-only endpoints: entities carry internal
 * JPA/Hibernate proxy state and, in User's case, a password field that's merely
 * write-only-annotated for Jackson rather than structurally absent from the type.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private static final Logger logger = Logger.getLogger(AdminController.class.getName());

    @Autowired
    private AdminService adminService;

    @Autowired
    private StudentService studentService;

    @Autowired
    private SchoolService schoolService;

    @Autowired
    private AttendanceService attendanceService;

    @Autowired
    private EmailService emailService;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private TeacherRepository teacherRepository;

    @Autowired
    private GradeImportService gradeImportService;

    @Autowired
    private AutomaticCourseAssignmentService automaticCourseAssignments;

    @Autowired
    private AcademicProgressionService academicProgressionService;

    // ===== USER MANAGEMENT ENDPOINTS =====

    @GetMapping("/users")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<List<SystemAccountDto>> getAllUsers() {
        return ResponseEntity.ok(adminService.getAllActiveUsers().stream()
                .map(AdminController::toSystemAccountDto).toList());
    }

    @GetMapping("/users/{id}")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<SystemAccountDto> getUserById(@PathVariable Long id) {
        return ResponseEntity.ok(toSystemAccountDto(adminService.getUserById(id)));
    }

    @PostMapping("/users")
    @Transactional
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<SystemAccountDto> createUser(@Valid @RequestBody CreateUserRequest request) {
        UserDto created = adminService.createUser(request);
        auditAdminAccountChange("ADMIN_USER_CREATED", created.getId(),
                "Created account with role " + created.getRole());
        return ResponseEntity.status(HttpStatus.CREATED).body(toSystemAccountDto(created));
    }

    @PutMapping("/users/{id}")
    @Transactional
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<SystemAccountDto> updateUser(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request) {
        if (id.equals(currentAdminId())) {
            throw new IllegalArgumentException("Administrators cannot change their own account role here");
        }
        UserDto before = adminService.getUserById(id);
        rejectManagedAccountRoute("updated", before.getRole());
        UserDto updated = adminService.updateUser(id, request);
        List<String> changedFields = new ArrayList<>();
        if (!Objects.equals(before.getRole(), updated.getRole())) {
            changedFields.add("role " + before.getRole() + " -> " + updated.getRole());
        }
        if (!Objects.equals(before.getEmail(), updated.getEmail())) changedFields.add("email");
        if (request.getPassword() != null && !request.getPassword().isBlank()) changedFields.add("password");
        if (!changedFields.isEmpty()) {
            auditAdminAccountChange("ADMIN_USER_UPDATED", id,
                    "Updated account fields: " + String.join(", ", changedFields));
        }
        return ResponseEntity.ok(toSystemAccountDto(updated));
    }

    private Long currentAdminId() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username)
            .map(user -> user.getId())
            .orElseThrow(() -> new IllegalStateException("Authenticated administrator account not found"));
    }

    private void auditAdminAccountChange(String action, Long targetUserId, String details) {
        auditLogRepository.save(new AuditLog(currentAdminId(), action,
                "Target account #" + targetUserId + ": " + details));
    }

    /** Soft delete user (deactivate account). */
    @DeleteMapping("/users/{id}")
    @Transactional
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<String> removeUser(@PathVariable Long id) {
        if (id.equals(currentAdminId())) {
            throw new IllegalArgumentException("Administrators cannot deactivate their own account");
        }
        UserDto target = adminService.getUserById(id);
        rejectManagedAccountRoute("deactivated", target.getRole());
        adminService.removeUser(id);
        auditAdminAccountChange("ADMIN_USER_DEACTIVATED", id,
                "Deactivated account with role " + target.getRole());
        return ResponseEntity.ok("User account deactivated successfully");
    }

    @PostMapping("/users/{id}/restore")
    @Transactional
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<String> restoreUser(@PathVariable Long id) {
        UserDto target = adminService.getUserById(id);
        rejectManagedAccountRoute("restored", target.getRole());
        adminService.restoreUser(id);
        auditAdminAccountChange("ADMIN_USER_RESTORED", id,
                "Restored account with role " + target.getRole());
        return ResponseEntity.ok("User account restored successfully");
    }

    private void rejectManagedAccountRoute(String action, String role) {
        if (Role.STUDENT.name().equals(role) || Role.TEACHER.name().equals(role)) {
            throw new AccessDeniedException(
                    "Student and teacher accounts must be " + action
                            + " through their registrar-controlled managed routes.");
        }
    }

    @GetMapping("/deleted-users")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<List<SystemAccountDto>> getDeletedUsers() {
        return ResponseEntity.ok(adminService.getSoftDeletedUsers().stream()
                .map(AdminController::toSystemAccountDto).toList());
    }

    private static SystemAccountDto toSystemAccountDto(UserDto user) {
        return new SystemAccountDto(user.getId(), user.getUserIdentifier(), user.getUsername(), user.getEmail(),
                user.isEmailVerified(), user.getRole(), user.isActive());
    }

    // ===== STUDENT MANAGEMENT ENDPOINTS =====

    @GetMapping("/students")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<org.springframework.data.domain.Page<AdminStudentDto>> getAllStudents(
            @org.springframework.data.web.PageableDefault(size = 25, sort = "id") org.springframework.data.domain.Pageable pageable,
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(required = false) Boolean active) {
        return ResponseEntity.ok(adminService.searchStudents(q, active, pageable));
    }

    @GetMapping("/students/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminStudentDto> getStudentById(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.getStudentById(id));
    }

    @GetMapping("/students/{id}/programs")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<com.sis.dto.StudentProgramLifecycleDto>> getStudentProgramLifecycles(
            @PathVariable Long id) {
        return ResponseEntity.ok(adminService.getStudentProgramLifecycles(id));
    }

    @GetMapping("/students/{studentId}/programs/{programEnrollmentId}/progression-recommendation")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<ProgressionRecommendationDto> getProgressionRecommendation(
            @PathVariable Long studentId,
            @PathVariable Long programEnrollmentId) {
        return ResponseEntity.ok(
                academicProgressionService.recommendation(studentId, programEnrollmentId));
    }

    @PatchMapping("/students/{studentId}/programs/{programEnrollmentId}/semester")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<java.util.Map<String, Object>> updateStudentProgramSemester(
            @PathVariable Long studentId,
            @PathVariable Long programEnrollmentId,
            @Valid @RequestBody UpdateStudentProgramSemesterRequest request) {
        StudentProgramLifecycleDto enrollment = adminService.updateStudentProgramSemester(
                studentId, programEnrollmentId, request.getCurrentSemester());
        AutomaticCourseAssignmentSummary assignments = automaticCourseAssignments.assignStudentForOpenTerms(
                studentId, enrollment.getProgramId(), enrollment.getAcademicYearId());
        auditLogRepository.save(new AuditLog(currentAdminId(), "STUDENT_PROGRAM_SEMESTER_UPDATED",
                "Updated programme enrollment #" + programEnrollmentId + " to semester "
                        + enrollment.getCurrentSemester()));
        return ResponseEntity.ok(java.util.Map.of(
                "enrollment", enrollment,
                "automaticAssignments", assignments));
    }

    @GetMapping("/students/{id}/status-history")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<com.sis.dto.StudentStatusHistoryDto>> getStudentStatusHistory(
            @PathVariable Long id) {
        return ResponseEntity.ok(adminService.getStudentStatusHistory(id));
    }

    @GetMapping("/students/{id}/transfer-options")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<com.sis.dto.StudentTransferOptionsDto> getStudentTransferOptions(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.getStudentTransferOptions(id));
    }

    @PostMapping("/students/{id}/transfer")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<java.util.Map<String, Object>> transferStudentProgram(
            @PathVariable Long id,
            @Valid @RequestBody com.sis.dto.CreateStudentProgramTransferRequest request) {
        String changedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        adminService.transferStudentProgram(id, request.getSourceProgramId(), request.getSourceAcademicYearId(),
                request.getDestinationProgramId(), request.getDestinationAcademicYearId(),
                request.getReason(), changedBy);
        AutomaticCourseAssignmentSummary assignments = automaticCourseAssignments.assignStudentForOpenTerms(
                id, request.getDestinationProgramId(), request.getDestinationAcademicYearId());
        return ResponseEntity.ok(java.util.Map.of(
                "message", "Student programme transfer completed successfully",
                "automaticAssignments", assignments));
    }

    /** Admit (create) a new student - creates both the student and its user account. */
    @PostMapping("/students/admit")
    @PreAuthorize("@permissionSecurity.canReviewAdmissions()")
    public ResponseEntity<AdminStudentDto> admitStudent(@Valid @RequestBody CreateStudentRequest request) {
        AdminStudentDto admitted = adminService.admitStudent(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(admitted);
    }

    @PutMapping("/students/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminStudentDto> updateStudent(@PathVariable Long id,
                                                           @Valid @RequestBody UpdateStudentRequest request) {
        return ResponseEntity.ok(adminService.updateStudent(id, request));
    }

    /** Soft delete (remove) student - marks the student's account as inactive. */
    @DeleteMapping("/students/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<String> removeStudent(@PathVariable Long id) {
        adminService.removeStudent(id);
        return ResponseEntity.ok("Student removed successfully");
    }

    @PostMapping("/students/{id}/restore")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<java.util.Map<String, Object>> restoreStudent(@PathVariable Long id) {
        adminService.restoreStudent(id);
        AutomaticCourseAssignmentSummary assignments = automaticCourseAssignments.assignStudentForOpenTerms(id);
        return ResponseEntity.ok(java.util.Map.of(
                "message", "Student account restored successfully",
                "automaticAssignments", assignments));
    }

    @GetMapping("/students/{id}/cgpa")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<StudentCGPADto> getStudentCGPA(@PathVariable Long id) {
        AdminStudentDto student = adminService.getStudentById(id);
        StudentCGPADto dto = new StudentCGPADto();
        dto.setId(student.getId());
        dto.setFullName(student.getFullName());
        dto.setCgpa(student.getCgpa());
        return ResponseEntity.ok(dto);
    }

    @PostMapping("/students/{id}/calculate-cgpa")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<String> recalculateCGPA(@PathVariable Long id) {
        studentService.calculateCGPA(id);
        return ResponseEntity.ok("CGPA recalculated successfully");
    }

    @PostMapping("/students/{id}/status")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<java.util.Map<String, Object>> changeStudentStatus(
            @PathVariable Long id, @Valid @RequestBody com.sis.dto.ChangeStudentStatusRequest request) {
        String changedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        adminService.changeStudentLifecycleStatus(id, request.getProgramId(), request.getAcademicYearId(),
                request.getStatus(), request.getReason(), changedBy);
        java.util.Map<String, Object> response = new java.util.LinkedHashMap<>();
        response.put("message", "Student status updated successfully");
        if (request.getStatus() == StudentLifecycleStatus.ACTIVE) {
            response.put("automaticAssignments", automaticCourseAssignments.assignStudentForOpenTerms(
                    id, request.getProgramId(), request.getAcademicYearId()));
        }
        return ResponseEntity.ok(response);
    }

    // ===== TEACHER MANAGEMENT ENDPOINTS =====

    @GetMapping("/teachers")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<org.springframework.data.domain.Page<AdminTeacherDto>> getAllTeachers(
            @org.springframework.data.web.PageableDefault(size = 25, sort = "id") org.springframework.data.domain.Pageable pageable) {
        return ResponseEntity.ok(adminService.getAllTeachers(pageable));
    }

    @GetMapping("/teachers/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminTeacherDto> getTeacherById(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.getTeacherById(id));
    }

    /** Hire (create) a new teacher - creates both the teacher and its user account. */
    @PostMapping("/teachers/hire")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminTeacherDto> hireTeacher(@Valid @RequestBody CreateTeacherRequest request) {
        AdminTeacherDto hired = adminService.hireTeacher(request);
        String accountEmail = hired.getEmail();
        if (accountEmail == null || accountEmail.isBlank()) {
            hired.setEmailSent(false);
            hired.setEmailDeliveryMessage(
                    "Teacher account created, but no email address was provided. Arrange sign-in details using the approved secure handoff.");
        } else if (!emailService.isDeliveryConfigured()) {
            hired.setEmailSent(false);
            hired.setEmailDeliveryMessage(
                    "Teacher account created, but email delivery is not configured. Arrange sign-in details using the approved secure handoff.");
        } else {
            try {
                emailService.sendHiringNotification(accountEmail, request.getFullName(),
                        hired.getUsername(), request.getPassword());
                hired.setEmailSent(true);
                hired.setEmailDeliveryMessage("One-time sign-in details sent to the teacher's email.");
            } catch (IllegalStateException exception) {
                logger.warning("Hiring sign-in email could not be delivered for " + request.getUsername());
                hired.setEmailSent(false);
                hired.setEmailDeliveryMessage(
                        "Teacher account created, but email delivery failed. Arrange sign-in details using the approved secure handoff; do not submit the hire request again.");
            }
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(hired);
    }

    @PutMapping("/teachers/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminTeacherDto> updateTeacher(@PathVariable Long id,
                                                           @Valid @RequestBody UpdateTeacherRequest request) {
        return ResponseEntity.ok(adminService.updateTeacher(id, request));
    }

    /** Soft delete (remove) teacher - marks the teacher's account as inactive. */
    @DeleteMapping("/teachers/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<String> removeTeacher(@PathVariable Long id) {
        adminService.removeTeacher(id);
        return ResponseEntity.ok("Teacher removed successfully");
    }

    @PostMapping("/teachers/{id}/restore")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<java.util.Map<String, Object>> restoreTeacher(@PathVariable Long id) {
        adminService.restoreTeacher(id);
        return ResponseEntity.ok(java.util.Map.of(
                "message", "Teacher account restored successfully",
                "automaticAssignments", automaticCourseAssignments.assignActiveStudentsForTeacher(id)));
    }

    // ===== STATISTICS AND REPORTING ENDPOINTS =====

    @GetMapping("/statistics")
    @PreAuthorize("denyAll()")
    public ResponseEntity<AdminStatisticsDto> getStatistics() {
        return ResponseEntity.ok(adminService.getStatistics());
    }

    @GetMapping("/dashboard")
    @PreAuthorize("denyAll()")
    public ResponseEntity<AdminDashboardOverviewDto> getDashboardOverview() {
        AdminStatisticsDto stats = adminService.getStatistics();
        List<AdminFeeDto> fees = schoolService.getAllFees();
        long totalCourses = schoolService.listCourseDtos().size();

        BigDecimal totalRevenue = fees.stream()
                .map(AdminFeeDto::getAmountPaid)
                .filter(amount -> amount != null)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        AdminDashboardOverviewDto overview = new AdminDashboardOverviewDto(
                stats.getTotalStudents(),
                stats.getTotalTeachers(),
                stats.getTotalUsers(),
                totalCourses,
                (long) fees.size(),
                fees.stream().filter(fee -> fee.getBalance() != null && fee.getBalance().signum() == 0).count(),
                fees.stream().filter(fee -> fee.getBalance() == null || fee.getBalance().signum() > 0).count(),
                totalRevenue);

        return ResponseEntity.ok(overview);
    }

    @GetMapping("/attendance")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<AttendanceDto>> getAttendanceRecords() {
        return ResponseEntity.ok(attendanceService.getAllAttendance().stream()
                .map(schoolService::toAttendanceDto)
                .toList());
    }

    @GetMapping("/fees")
    @PreAuthorize("@permissionSecurity.canManageStudentFees()")
    public ResponseEntity<List<AdminFeeDto>> getFees() {
        return ResponseEntity.ok(schoolService.getAllFees());
    }

    @PostMapping("/fees/{feeId}/approve")
    @PreAuthorize("@permissionSecurity.canManageStudentFees()")
    public ResponseEntity<Void> approveDraftFee(@PathVariable Long feeId) {
        schoolService.approveDraftFee(feeId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/grades")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<AdminGradeDto>> getGrades() {
        return ResponseEntity.ok(schoolService.getAllGradeDtos());
    }

    @PostMapping("/grades/import")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    public ResponseEntity<AdminGradeDto> importGrade(@Valid @RequestBody AdminGradeImportRequest request) {
        String importedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gradeImportService.importGrade(request, importedBy));
    }

    @PostMapping("/grades/import-file")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    public ResponseEntity<List<AdminGradeDto>> importGradesFile(@RequestParam("file") MultipartFile file) {
        String importedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        List<AdminGradeDto> imported = gradeImportService.importGrades(file, importedBy);
        return ResponseEntity.status(HttpStatus.CREATED).body(imported);
    }

    @PostMapping("/email/test")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<Void> testEmail(@Valid @RequestBody TestEmailRequest request) {
        emailService.sendTestEmail(request.getRecipient());
        return ResponseEntity.ok().build();
    }

    // ===== COURSE MANAGEMENT ENDPOINTS =====

    @GetMapping("/course-categories")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<CourseCategoryDto>> getCourseCategories() {
        return ResponseEntity.ok(schoolService.listCourseCategories());
    }

    @PostMapping("/course-categories")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseCategoryDto> createCourseCategory(@Valid @RequestBody CreateCourseCategoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schoolService.createCourseCategory(request));
    }

    @PostMapping("/course-categories/{id}/active")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseCategoryDto> setCourseCategoryActive(@PathVariable Long id, @RequestParam boolean active) {
        return ResponseEntity.ok(schoolService.setCourseCategoryActive(id, active));
    }

    @PutMapping("/course-categories/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseCategoryDto> updateCourseCategory(@PathVariable Long id,
                                                                    @Valid @RequestBody CreateCourseCategoryRequest request) {
        return ResponseEntity.ok(schoolService.updateCourseCategory(id, request));
    }

    @DeleteMapping("/course-categories/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<Void> deleteCourseCategory(@PathVariable Long id) {
        schoolService.deleteCourseCategory(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/courses")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<org.springframework.data.domain.Page<AdminCourseDto>> getAllCourses(
            @org.springframework.data.web.PageableDefault(size = 25, sort = "id") org.springframework.data.domain.Pageable pageable) {
        return ResponseEntity.ok(schoolService.listCourseDtos(pageable));
    }

    @PostMapping("/courses")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminCourseDto> createCourse(@Valid @RequestBody CreateCourseRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schoolService.createCourseDto(request));
    }

    @PutMapping("/courses/{id}")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<AdminCourseDto> updateCourse(@PathVariable Long id,
                                                        @Valid @RequestBody UpdateCourseRequest request) {
        boolean instructorChanged = !schoolService.isCourseAssignedToTeacher(id, request.getTeacherId());
        AdminCourseDto course = schoolService.updateCourseDto(id, request);
        if (instructorChanged) {
            course.setAutomaticAssignments(automaticCourseAssignments.assignActiveStudentsForCourse(id));
        }
        return ResponseEntity.ok(course);
    }

    @GetMapping("/course-units")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<List<CourseUnitDto>> getCourseUnits() {
        return ResponseEntity.ok(schoolService.listCourseUnits());
    }

    @PostMapping("/course-units")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseUnitDto> createCourseUnit(@Valid @RequestBody CreateCourseUnitRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schoolService.createCourseUnit(request));
    }

    @PutMapping("/course-units/{id}/teacher")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseUnitDto> assignCourseUnitTeacher(@PathVariable Long id,
                                                                   @RequestParam Long teacherId) {
        return ResponseEntity.ok(schoolService.assignCourseUnitTeacher(id, teacherId));
    }

    @PutMapping("/course-units/{id}/students")
    @PreAuthorize("hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<CourseUnitDto> enrollCourseUnitStudents(@PathVariable Long id,
                                                                   @RequestBody List<Long> studentIds) {
        if (studentIds != null && studentIds.stream().anyMatch(idValue -> idValue == null || idValue <= 0)) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(schoolService.enrollStudentsInCourseUnit(id, studentIds));
    }
}
