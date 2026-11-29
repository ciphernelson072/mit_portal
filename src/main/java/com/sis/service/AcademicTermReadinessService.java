package com.sis.service;

import com.sis.dto.AcademicTermReadinessSummary;
import com.sis.entity.AcademicTerm;
import com.sis.entity.Course;
import com.sis.entity.CourseSection;
import com.sis.entity.CurriculumCourse;
import com.sis.entity.Program;
import com.sis.entity.RegistrationStatus;
import com.sis.entity.StudentLifecycleStatus;
import com.sis.entity.StudentProgram;
import com.sis.entity.Teacher;
import com.sis.exception.ResourceNotFoundException;
import com.sis.repository.AcademicTermRepository;
import com.sis.repository.CourseRegistrationRepository;
import com.sis.repository.CourseSectionRepository;
import com.sis.repository.CurriculumCourseRepository;
import com.sis.repository.SectionRegistrationCount;
import com.sis.repository.StudentProgramRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class AcademicTermReadinessService {
    private final AcademicTermRepository academicTerms;
    private final StudentProgramRepository studentPrograms;
    private final CurriculumCourseRepository curriculumCourses;
    private final CourseSectionRepository courseSections;
    private final CourseRegistrationRepository registrations;

    public AcademicTermReadinessService(
            AcademicTermRepository academicTerms,
            StudentProgramRepository studentPrograms,
            CurriculumCourseRepository curriculumCourses,
            CourseSectionRepository courseSections,
            CourseRegistrationRepository registrations) {
        this.academicTerms = academicTerms;
        this.studentPrograms = studentPrograms;
        this.curriculumCourses = curriculumCourses;
        this.courseSections = courseSections;
        this.registrations = registrations;
    }

    @Transactional(readOnly = true)
    public AcademicTermReadinessSummary assess(Long termId) {
        AcademicTerm term = academicTerms.findWithAcademicYearById(termId)
                .orElseThrow(() -> new ResourceNotFoundException("Academic term not found: " + termId));
        List<StudentProgram> enrollments = studentPrograms.findActiveForAutoAssignmentByAcademicYearId(
                term.getAcademicYear().getId(), StudentLifecycleStatus.ACTIVE);
        Map<Cohort, Program> cohorts = new LinkedHashMap<>();
        List<AcademicTermReadinessSummary.Issue> issues = new ArrayList<>();
        for (StudentProgram enrollment : enrollments) {
            Program program = enrollment.getProgram();
            if (program == null) {
                issues.add(new AcademicTermReadinessSummary.Issue(
                        null, "Unknown program", null, null,
                        "An active student enrollment has no programme assigned."));
            } else if (enrollment.getCurrentSemester() == null) {
                issues.add(issue(program, null, null,
                        "The current semester is not configured for an active student enrollment."));
            } else {
                cohorts.putIfAbsent(new Cohort(program.getId(), enrollment.getCurrentSemester()), program);
            }
        }

        List<CourseSection> sections = courseSections
                .findByAcademicTermIdAndActiveTrueOrderByCourseCourseCodeAsc(termId);
        List<Long> sectionIds = sections.stream().map(CourseSection::getId).toList();
        Map<Long, Long> registeredCounts = sectionIds.isEmpty()
                ? Map.of()
                : registrations.countRegisteredBySectionIds(sectionIds, RegistrationStatus.REGISTERED).stream()
                .collect(Collectors.toMap(SectionRegistrationCount::getSectionId,
                        SectionRegistrationCount::getRegistrationCount));
        for (Map.Entry<Cohort, Program> entry : cohorts.entrySet()) {
            Cohort cohort = entry.getKey();
            Program program = entry.getValue();
            List<CurriculumCourse> requiredCourses =
                    curriculumCourses.findByProgramIdAndSemesterNumberAndRequiredTrueOrderByCourseCourseCodeAsc(
                            cohort.programId(), cohort.semesterNumber());
            if (requiredCourses.isEmpty()) {
                issues.add(issue(program, cohort.semesterNumber(), null,
                        "No required courses are configured for this semester."));
                continue;
            }

            for (CurriculumCourse curriculumCourse : requiredCourses) {
                Course course = curriculumCourse.getCourse();
                Teacher teacher = course.getTeacher();
                if (teacher == null || teacher.getUser() == null
                        || !Boolean.TRUE.equals(teacher.getUser().getIsActive())) {
                    issues.add(issue(program, cohort.semesterNumber(), course.getCourseCode(),
                            "No active instructor is assigned."));
                }
                List<CourseSection> matchingSections = sections.stream()
                        .filter(section -> section.getCourse().getId().equals(course.getId()))
                        .toList();
                if (matchingSections.isEmpty()) {
                    issues.add(issue(program, cohort.semesterNumber(), course.getCourseCode(),
                            "No active section is configured for this term."));
                } else if (matchingSections.stream().anyMatch(section -> section.getCapacity() == null)) {
                    issues.add(issue(program, cohort.semesterNumber(), course.getCourseCode(),
                            "A course section has no capacity configured."));
                } else if (matchingSections.stream().allMatch(section ->
                        registeredCounts.getOrDefault(section.getId(), 0L) >= section.getCapacity())) {
                    issues.add(issue(program, cohort.semesterNumber(), course.getCourseCode(),
                            "All active sections are full."));
                }
            }
        }

        return new AcademicTermReadinessSummary(
                termId, term.getAcademicYear().getId(), cohorts.size(), issues.isEmpty(), issues);
    }

    private AcademicTermReadinessSummary.Issue issue(
            Program program, Integer semesterNumber, String courseCode, String reason) {
        return new AcademicTermReadinessSummary.Issue(
                program.getId(), program.getName(), semesterNumber, courseCode, reason);
    }

    private record Cohort(Long programId, Integer semesterNumber) {
    }
}
