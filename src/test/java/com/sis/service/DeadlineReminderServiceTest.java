package com.sis.service;

import com.sis.entity.AcademicTerm;
import com.sis.entity.Assignment;
import com.sis.entity.Course;
import com.sis.entity.CourseSection;
import com.sis.entity.GradeStatus;
import com.sis.entity.NotificationCategory;
import com.sis.entity.RegistrationStatus;
import com.sis.entity.Role;
import com.sis.entity.Student;
import com.sis.entity.Teacher;
import com.sis.entity.User;
import com.sis.repository.AcademicTermRepository;
import com.sis.repository.AssignmentRepository;
import com.sis.repository.AssignmentSubmissionRepository;
import com.sis.repository.CourseRegistrationRepository;
import com.sis.repository.CourseSectionRepository;
import com.sis.repository.StudentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DeadlineReminderServiceTest {
    private final FeeService fees = mock(FeeService.class);
    private final AcademicTermRepository academicTerms = mock(AcademicTermRepository.class);
    private final CourseSectionRepository sections = mock(CourseSectionRepository.class);
    private final CourseRegistrationRepository registrations = mock(CourseRegistrationRepository.class);
    private final AssignmentRepository assignments = mock(AssignmentRepository.class);
    private final AssignmentSubmissionRepository submissions = mock(AssignmentSubmissionRepository.class);
    private final StudentRepository students = mock(StudentRepository.class);
    private final NotificationService notifications = mock(NotificationService.class);
    private final DeadlineReminderService service = new DeadlineReminderService(
            fees, academicTerms, sections, registrations, assignments, submissions, students,
            notifications, "Africa/Nairobi");

    @Test
    void createsIdempotentFeeReminderSevenDaysBeforeDueDate() {
        LocalDate today = LocalDate.now(ZoneId.of("Africa/Nairobi"));
        LocalDate dueDate = today.plusDays(7);
        when(fees.feeReminderCandidates(today.plusDays(7))).thenReturn(List.of(
                new FeeService.FeeReminderCandidate(
                        55L, 19L, 8L, "Tuition", dueDate, new BigDecimal("250000"))));
        when(academicTerms
                .findByGradeSubmissionDeadlineIsNotNullAndGradeSubmissionDeadlineLessThanEqualOrderByGradeSubmissionDeadlineAsc(
                        today.plusDays(7))).thenReturn(List.of());
        when(assignments.findByDueAtGreaterThanEqualAndDueAtLessThanOrderByDueAtAsc(
                today.atStartOfDay(), today.plusDays(8).atStartOfDay())).thenReturn(List.of());

        service.sendDailyReminders();

        verify(notifications).createAutomated(
                "fee:55:" + dueDate + ":before-7",
                8L,
                "Fee deadline reminder",
                "The fee \"Tuition\" has an outstanding balance of 250000 and is due on " + dueDate + ".",
                NotificationCategory.PAYMENT);
    }

    @Test
    void remindsOnlyTeachersWithOutstandingApprovedGradesForTheConfiguredTermDeadline() {
        LocalDate today = LocalDate.now(ZoneId.of("Africa/Nairobi"));
        LocalDate deadline = today.plusDays(3);
        AcademicTerm term = new AcademicTerm();
        term.setId(11L);
        term.setName("Semester One");
        term.setGradeSubmissionDeadline(deadline);
        when(fees.feeReminderCandidates(today.plusDays(7))).thenReturn(List.of());
        when(academicTerms
                .findByGradeSubmissionDeadlineIsNotNullAndGradeSubmissionDeadlineLessThanEqualOrderByGradeSubmissionDeadlineAsc(
                        today.plusDays(7))).thenReturn(List.of(term));
        when(assignments.findByDueAtGreaterThanEqualAndDueAtLessThanOrderByDueAtAsc(
                today.atStartOfDay(), today.plusDays(8).atStartOfDay())).thenReturn(List.of());
        when(registrations.findCourseIdsWithMissingApprovedGradesByTerm(
                11L, RegistrationStatus.REGISTERED, GradeStatus.APPROVED)).thenReturn(List.of(50L));
        User user = new User("teacher", "encoded", Role.TEACHER);
        user.setId(8L);
        user.setIsActive(true);
        Course course = new Course();
        course.setId(50L);
        course.setCourseCode("CSC101");
        course.setName("Programming");
        course.setTeacher(new Teacher(user, "Instructor"));
        CourseSection section = new CourseSection();
        section.setCourse(course);
        when(sections.findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(11L))
                .thenReturn(List.of(section));

        service.sendDailyReminders();

        verify(notifications).createAutomated(
                "grade:11:50:8:" + deadline + ":before-3",
                8L,
                "Grade submission deadline reminder",
                "Approved grades are still missing for CSC101 in Semester One. The submission deadline is "
                        + deadline + ".",
                NotificationCategory.GRADE);
    }

    @Test
    void remindsActiveUnsubmittedStudentsThreeDaysBeforeAssignmentDeadline() {
        LocalDate today = LocalDate.now(ZoneId.of("Africa/Nairobi"));
        LocalDateTime dueAt = today.plusDays(3).atTime(17, 30);
        Assignment assignment = new Assignment();
        ReflectionTestUtils.setField(assignment, "id", 44L);
        assignment.setCourseId(50L);
        assignment.setTitle("Research methods");
        assignment.setDueAt(dueAt);
        Student student = new Student();
        student.setId(19L);
        User user = new User("student", "encoded", Role.STUDENT);
        user.setId(8L);
        user.setIsActive(true);
        student.setUser(user);
        when(fees.feeReminderCandidates(today.plusDays(7))).thenReturn(List.of());
        when(academicTerms
                .findByGradeSubmissionDeadlineIsNotNullAndGradeSubmissionDeadlineLessThanEqualOrderByGradeSubmissionDeadlineAsc(
                        today.plusDays(7))).thenReturn(List.of());
        when(assignments.findByDueAtGreaterThanEqualAndDueAtLessThanOrderByDueAtAsc(
                today.atStartOfDay(), today.plusDays(8).atStartOfDay()))
                .thenReturn(List.of(assignment));
        when(students.findByCourseIdIncludingRegistrations(50L)).thenReturn(List.of(student));
        when(submissions.existsByAssignmentIdAndStudentId(44L, 19L)).thenReturn(false);

        service.sendDailyReminders();

        verify(notifications).createAutomated(
                "assignment:44:19:" + dueAt + ":before-3",
                8L,
                "Assignment deadline reminder",
                "The assignment \"Research methods\" is due on " + dueAt + " (Africa/Nairobi time). "
                        + "Submit it before the deadline.",
                NotificationCategory.ASSIGNMENT);
    }

    @Test
    void doesNotRemindStudentsWhoAlreadySubmittedAssignment() {
        LocalDate today = LocalDate.now(ZoneId.of("Africa/Nairobi"));
        LocalDateTime dueAt = today.plusDays(1).atTime(17, 30);
        Assignment assignment = new Assignment();
        ReflectionTestUtils.setField(assignment, "id", 44L);
        assignment.setCourseId(50L);
        assignment.setTitle("Research methods");
        assignment.setDueAt(dueAt);
        Student student = new Student();
        student.setId(19L);
        User user = new User("student", "encoded", Role.STUDENT);
        user.setId(8L);
        user.setIsActive(true);
        student.setUser(user);
        when(fees.feeReminderCandidates(today.plusDays(7))).thenReturn(List.of());
        when(academicTerms
                .findByGradeSubmissionDeadlineIsNotNullAndGradeSubmissionDeadlineLessThanEqualOrderByGradeSubmissionDeadlineAsc(
                        today.plusDays(7))).thenReturn(List.of());
        when(assignments.findByDueAtGreaterThanEqualAndDueAtLessThanOrderByDueAtAsc(
                today.atStartOfDay(), today.plusDays(8).atStartOfDay()))
                .thenReturn(List.of(assignment));
        when(students.findByCourseIdIncludingRegistrations(50L)).thenReturn(List.of(student));
        when(submissions.existsByAssignmentIdAndStudentId(44L, 19L)).thenReturn(true);

        service.sendDailyReminders();

        verify(notifications, org.mockito.Mockito.never()).createAutomated(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any());
    }
}
