package com.sis.service;

import com.sis.entity.AcademicTerm;
import com.sis.entity.AcademicYear;
import com.sis.entity.Course;
import com.sis.entity.CourseSection;
import com.sis.entity.CurriculumCourse;
import com.sis.entity.Program;
import com.sis.entity.RegistrationStatus;
import com.sis.entity.Role;
import com.sis.entity.StudentLifecycleStatus;
import com.sis.entity.StudentProgram;
import com.sis.entity.Teacher;
import com.sis.entity.User;
import com.sis.repository.AcademicTermRepository;
import com.sis.repository.CourseRegistrationRepository;
import com.sis.repository.CourseSectionRepository;
import com.sis.repository.CurriculumCourseRepository;
import com.sis.repository.SectionRegistrationCount;
import com.sis.repository.StudentProgramRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AcademicTermReadinessServiceTest {
    private final AcademicTermRepository academicTerms = mock(AcademicTermRepository.class);
    private final StudentProgramRepository studentPrograms = mock(StudentProgramRepository.class);
    private final CurriculumCourseRepository curriculumCourses = mock(CurriculumCourseRepository.class);
    private final CourseSectionRepository courseSections = mock(CourseSectionRepository.class);
    private final CourseRegistrationRepository registrations = mock(CourseRegistrationRepository.class);
    private final AcademicTermReadinessService service = new AcademicTermReadinessService(
            academicTerms, studentPrograms, curriculumCourses, courseSections, registrations);

    @Test
    void reportsMissingRequiredCurriculumBeforeRegistrationOpens() {
        AcademicTerm term = term(11L, 2L);
        StudentProgram enrollment = enrollment(5L, "Computer Science", 1);
        when(academicTerms.findWithAcademicYearById(11L)).thenReturn(Optional.of(term));
        when(studentPrograms.findActiveForAutoAssignmentByAcademicYearId(
                2L, StudentLifecycleStatus.ACTIVE)).thenReturn(List.of(enrollment));
        when(curriculumCourses.findByProgramIdAndSemesterNumberAndRequiredTrueOrderByCourseCourseCodeAsc(5L, 1))
                .thenReturn(List.of());
        when(courseSections.findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(11L))
                .thenReturn(List.of());

        var result = service.assess(11L);

        assertThat(result.ready()).isFalse();
        assertThat(result.activeProgramSemesters()).isEqualTo(1);
        assertThat(result.issues()).singleElement()
                .satisfies(issue -> {
                    assertThat(issue.programName()).isEqualTo("Computer Science");
                    assertThat(issue.semesterNumber()).isEqualTo(1);
                    assertThat(issue.courseCode()).isNull();
                    assertThat(issue.reason()).contains("No required courses are configured");
                });
    }

    @Test
    void reportsMissingInstructorAndSectionForConfiguredRequiredCourses() {
        AcademicTerm term = term(11L, 2L);
        StudentProgram enrollment = enrollment(5L, "Computer Science", 1);
        Course course = new Course();
        course.setId(21L);
        course.setCourseCode("CS101");
        CurriculumCourse requiredCourse = new CurriculumCourse();
        requiredCourse.setCourse(course);
        when(academicTerms.findWithAcademicYearById(11L)).thenReturn(Optional.of(term));
        when(studentPrograms.findActiveForAutoAssignmentByAcademicYearId(
                2L, StudentLifecycleStatus.ACTIVE)).thenReturn(List.of(enrollment));
        when(curriculumCourses.findByProgramIdAndSemesterNumberAndRequiredTrueOrderByCourseCourseCodeAsc(5L, 1))
                .thenReturn(List.of(requiredCourse));
        when(courseSections.findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(11L))
                .thenReturn(List.of());

        var result = service.assess(11L);

        assertThat(result.ready()).isFalse();
        assertThat(result.issues()).extracting("reason")
                .containsExactlyInAnyOrder("No active instructor is assigned.",
                        "No active section is configured for this term.");
    }

    @Test
    void isReadyWhenEveryRequiredCourseHasAnActiveInstructorAndSection() {
        AcademicTerm term = term(11L, 2L);
        StudentProgram enrollment = enrollment(5L, "Computer Science", 1);
        Course course = new Course();
        course.setId(21L);
        course.setCourseCode("CS101");
        course.setTeacher(new Teacher(
                new User("teacher", "encoded", Role.TEACHER), "Instructor"));
        CurriculumCourse requiredCourse = new CurriculumCourse();
        requiredCourse.setCourse(course);
        CourseSection section = new CourseSection();
        section.setId(31L);
        section.setCapacity(50);
        section.setCourse(course);
        when(academicTerms.findWithAcademicYearById(11L)).thenReturn(Optional.of(term));
        when(studentPrograms.findActiveForAutoAssignmentByAcademicYearId(
                2L, StudentLifecycleStatus.ACTIVE)).thenReturn(List.of(enrollment));
        when(curriculumCourses.findByProgramIdAndSemesterNumberAndRequiredTrueOrderByCourseCourseCodeAsc(5L, 1))
                .thenReturn(List.of(requiredCourse));
        when(courseSections.findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(11L))
                .thenReturn(List.of(section));
        when(registrations.countRegisteredBySectionIds(List.of(31L), RegistrationStatus.REGISTERED))
                .thenReturn(List.of());

        var result = service.assess(11L);

        assertThat(result.ready()).isTrue();
        assertThat(result.issues()).isEmpty();
        verify(studentPrograms).findActiveForAutoAssignmentByAcademicYearId(
                2L, StudentLifecycleStatus.ACTIVE);
    }

    @Test
    void reportsWhenEveryRequiredCourseSectionIsFull() {
        AcademicTerm term = term(11L, 2L);
        StudentProgram enrollment = enrollment(5L, "Computer Science", 1);
        Course course = new Course();
        course.setId(21L);
        course.setCourseCode("CS101");
        course.setTeacher(new Teacher(
                new User("teacher", "encoded", Role.TEACHER), "Instructor"));
        CurriculumCourse requiredCourse = new CurriculumCourse();
        requiredCourse.setCourse(course);
        CourseSection section = new CourseSection();
        section.setId(31L);
        section.setCapacity(1);
        section.setCourse(course);
        SectionRegistrationCount registeredCount = mock(SectionRegistrationCount.class);
        when(registeredCount.getSectionId()).thenReturn(31L);
        when(registeredCount.getRegistrationCount()).thenReturn(1L);
        when(academicTerms.findWithAcademicYearById(11L)).thenReturn(Optional.of(term));
        when(studentPrograms.findActiveForAutoAssignmentByAcademicYearId(
                2L, StudentLifecycleStatus.ACTIVE)).thenReturn(List.of(enrollment));
        when(curriculumCourses.findByProgramIdAndSemesterNumberAndRequiredTrueOrderByCourseCourseCodeAsc(5L, 1))
                .thenReturn(List.of(requiredCourse));
        when(courseSections.findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(11L))
                .thenReturn(List.of(section));
        when(registrations.countRegisteredBySectionIds(List.of(31L), RegistrationStatus.REGISTERED))
                .thenReturn(List.of(registeredCount));

        var result = service.assess(11L);

        assertThat(result.ready()).isFalse();
        assertThat(result.issues()).singleElement()
                .satisfies(issue -> assertThat(issue.reason()).isEqualTo("All active sections are full."));
    }

    private AcademicTerm term(Long termId, Long yearId) {
        AcademicYear year = new AcademicYear();
        year.setId(yearId);
        AcademicTerm term = new AcademicTerm();
        term.setId(termId);
        term.setAcademicYear(year);
        return term;
    }

    private StudentProgram enrollment(Long programId, String programName, Integer semester) {
        Program program = new Program();
        program.setId(programId);
        program.setName(programName);
        StudentProgram enrollment = new StudentProgram();
        enrollment.setProgram(program);
        enrollment.setCurrentSemester(semester);
        return enrollment;
    }
}
