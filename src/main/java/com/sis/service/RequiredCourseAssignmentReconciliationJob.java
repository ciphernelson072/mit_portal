package com.sis.service;

import com.sis.entity.AcademicTerm;
import com.sis.repository.AcademicTermRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Component
public class RequiredCourseAssignmentReconciliationJob {
    private static final Logger logger =
            LoggerFactory.getLogger(RequiredCourseAssignmentReconciliationJob.class);

    private final AcademicTermRepository academicTerms;
    private final AutomaticCourseAssignmentService automaticCourseAssignments;
    private final AutomationJobLockService jobLocks;

    public RequiredCourseAssignmentReconciliationJob(
            AcademicTermRepository academicTerms,
            AutomaticCourseAssignmentService automaticCourseAssignments,
            AutomationJobLockService jobLocks) {
        this.academicTerms = academicTerms;
        this.automaticCourseAssignments = automaticCourseAssignments;
        this.jobLocks = jobLocks;
    }

    @Scheduled(fixedDelayString = "${app.automation.course-assignment-reconcile-ms:1800000}")
    public void reconcileOpenTerms() {
        jobLocks.runIfAcquired("required-course-assignment-reconciliation", this::reconcile);
    }

    private void reconcile() {
        List<AcademicTerm> openTerms = academicTerms.findByRegistrationOpenTrueOrderByStartDateAsc();
        List<Long> failedTermIds = new ArrayList<>();
        for (AcademicTerm term : openTerms) {
            Long termId = term.getId();
            try {
                var summary = automaticCourseAssignments.assignActiveStudentsForTerm(termId);
                if (summary.registrationsCreated() > 0) {
                    logger.info("Required-course reconciliation created {} registration(s) for term {}",
                            summary.registrationsCreated(), termId);
                }
                if (summary.skipped() > 0) {
                    String examples = summary.issues().stream()
                            .map(issue -> issue.courseCode() == null
                                    ? issue.reason()
                                    : issue.courseCode() + ": " + issue.reason())
                            .distinct()
                            .limit(3)
                            .collect(Collectors.joining("; "));
                    logger.warn("Required-course reconciliation skipped {} assignment(s) for term {}: {}",
                            summary.skipped(), termId, examples);
                }
            } catch (RuntimeException exception) {
                logger.error("Required-course reconciliation failed for term {}", termId, exception);
                failedTermIds.add(termId);
            }
        }
        if (!failedTermIds.isEmpty()) {
            throw new IllegalStateException(
                    "Required-course reconciliation failed for term(s) " + failedTermIds);
        }
    }
}
