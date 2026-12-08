package com.sis.controller;

import com.sis.dto.AdminGradeDto;
import com.sis.dto.AutomaticCourseAssignmentSummary;
import com.sis.dto.GradeDto;
import com.sis.dto.RejectionRequest;
import com.sis.entity.Course;
import com.sis.entity.Grade;
import com.sis.entity.GradeStatus;
import com.sis.entity.Student;
import com.sis.exception.ResourceNotFoundException;
import com.sis.repository.GradeRepository;
import com.sis.service.GradeApprovalService;
import com.sis.service.AutomaticCourseAssignmentService;
import com.sis.service.SchoolService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class GradeApprovalController {

    private final GradeApprovalService gradeApprovalService;
    private final SchoolService schoolService;
    private final GradeRepository gradeRepository;
    private final AutomaticCourseAssignmentService automaticCourseAssignments;

    public GradeApprovalController(GradeApprovalService gradeApprovalService, SchoolService schoolService,
                                   GradeRepository gradeRepository,
                                   AutomaticCourseAssignmentService automaticCourseAssignments) {
        this.gradeApprovalService = gradeApprovalService;
        this.schoolService = schoolService;
        this.gradeRepository = gradeRepository;
        this.automaticCourseAssignments = automaticCourseAssignments;
    }

    @PostMapping("/teacher/grades/{gradeId}/submit")
    @PreAuthorize("hasAuthority('TEACHER')")
    public ResponseEntity<GradeDto> submitForApproval(@PathVariable Long gradeId) {
        Grade grade = schoolService.getGradeById(gradeId)
                .orElseThrow(() -> new ResourceNotFoundException("Grade not found: " + gradeId));
        String teacher = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!schoolService.teacherOwnsCourse(teacher, grade.getCourse())) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN).build();
        }
        Grade saved = gradeApprovalService.submitForApproval(grade, teacher);
        return ResponseEntity.ok(schoolService.toGradeDto(saved));
    }

    @PostMapping("/admin/grades/{gradeId}/approve")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    @Transactional
    public ResponseEntity<GradeDto> approve(@PathVariable Long gradeId) {
        requireDepartmentScope(gradeId);
        String admin = SecurityContextHolder.getContext().getAuthentication().getName();
        Grade approved = gradeApprovalService.approve(gradeId, admin);
        GradeDto response = schoolService.toGradeDto(approved);
        AutomaticCourseAssignmentSummary assignments =
                automaticCourseAssignments.assignStudentForOpenTerms(approved.getStudent().getId());
        response.setAutomaticAssignments(assignments);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/admin/grades/{gradeId}/review")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    @Transactional
    public ResponseEntity<Void> acknowledgeAssessmentReview(@PathVariable Long gradeId) {
        requireDepartmentScope(gradeId);
        String admin = SecurityContextHolder.getContext().getAuthentication().getName();
        gradeApprovalService.acknowledgeAssessmentReview(gradeId, admin);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/admin/grades/{gradeId}/reject")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    @Transactional
    public ResponseEntity<GradeDto> reject(@PathVariable Long gradeId, @Valid @RequestBody RejectionRequest body) {
        requireDepartmentScope(gradeId);
        String admin = SecurityContextHolder.getContext().getAuthentication().getName();
        Grade rejected = gradeApprovalService.reject(gradeId, admin, body.getReason());
        return ResponseEntity.ok(schoolService.toGradeDto(rejected));
    }

    @GetMapping("/admin/grades/pending")
    @PreAuthorize("@permissionSecurity.canReviewGradeApprovals()")
    public ResponseEntity<List<AdminGradeDto>> pendingGrades() {
        Long departmentId = activeHodDepartmentId();
        List<Grade> grades = gradeRepository.findPendingWithStudentUserAndCourseInDepartment(
                GradeStatus.PENDING, departmentId);
        List<AdminGradeDto> pending = grades.stream()
                .map(this::toAdminGradeDto)
                .collect(Collectors.toList());
        return ResponseEntity.ok(pending);
    }

    private void requireDepartmentScope(Long gradeId) {
        Long departmentId = activeHodDepartmentId();
        if (!gradeRepository.existsInTeacherDepartment(gradeId, departmentId)) {
            throw new AccessDeniedException("The grade is outside the active department assignment.");
        }
    }

    private Long activeHodDepartmentId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication.getAuthorities().stream()
                .noneMatch(authority -> "HOD".equals(authority.getAuthority()))) {
            throw new AccessDeniedException("Only the active HOD role can review grades.");
        }
        String scopeType = authentication.getAuthorities().stream()
                .map(org.springframework.security.core.GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("SCOPE_TYPE_"))
                .map(authority -> authority.substring("SCOPE_TYPE_".length()))
                .findFirst().orElse("");
        String scopeId = authentication.getAuthorities().stream()
                .map(org.springframework.security.core.GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("SCOPE_ID_"))
                .map(authority -> authority.substring("SCOPE_ID_".length()))
                .findFirst().orElse("");
        if (!"DEPARTMENT".equals(scopeType)) {
            throw new AccessDeniedException("The active HOD role has no department scope.");
        }
        try {
            long departmentId = Long.parseLong(scopeId);
            if (departmentId <= 0) {
                throw new AccessDeniedException("The active HOD department scope is invalid.");
            }
            return departmentId;
        } catch (NumberFormatException exception) {
            throw new AccessDeniedException("The active HOD department scope is invalid.");
        }
    }

    private AdminGradeDto toAdminGradeDto(Grade grade) {
        Student student = grade.getStudent();
        Course course = grade.getCourse();
        return new AdminGradeDto(
                grade.getId(),
                student != null ? student.getId() : null,
                student != null ? student.getFullName() : null,
                student != null && student.getUser() != null ? student.getUser().getUsername() : null,
                course != null ? course.getId() : null,
                course != null ? course.getName() : null,
                grade.getGradeValue(),
                grade.getGpaScore(),
                grade.getRemarks(),
                grade.getStatus() != null ? grade.getStatus().name() : "PENDING",
                grade.getSubmittedBy(),
                grade.getApprovedBy(),
                grade.getRejectedBy(),
                grade.getRejectionReason(),
                grade.getTotalMark(),
                grade.getRetakeRequired(),
                grade.getGradingPolicyVersion()
        );
    }
}
