package com.sis.service;

import com.sis.dto.AutomaticCourseAssignmentSummary;
import com.sis.entity.AcademicTerm;
import com.sis.repository.AcademicTermRepository;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RequiredCourseAssignmentReconciliationJobTest {
    private final AcademicTermRepository academicTerms = mock(AcademicTermRepository.class);
    private final AutomaticCourseAssignmentService assignments =
            mock(AutomaticCourseAssignmentService.class);
    private final AutomationJobLockService locks = mock(AutomationJobLockService.class);
    private final RequiredCourseAssignmentReconciliationJob job =
            new RequiredCourseAssignmentReconciliationJob(academicTerms, assignments, locks);

    @Test
    void reconcilesEveryOpenTermUnderTheDistributedLock() {
        AcademicTerm first = term(8L);
        AcademicTerm second = term(9L);
        when(academicTerms.findByRegistrationOpenTrueOrderByStartDateAsc())
                .thenReturn(List.of(first, second));
        when(assignments.assignActiveStudentsForTerm(8L)).thenReturn(summary());
        when(assignments.assignActiveStudentsForTerm(9L)).thenReturn(summary());
        when(locks.runIfAcquired(eq("required-course-assignment-reconciliation"), any(Runnable.class)))
                .thenAnswer(invocation -> {
                    invocation.<Runnable>getArgument(1).run();
                    return true;
                });

        job.reconcileOpenTerms();

        verify(assignments).assignActiveStudentsForTerm(8L);
        verify(assignments).assignActiveStudentsForTerm(9L);
    }

    @Test
    void doesNotQueryTermsWhenAnotherInstanceOwnsTheLock() {
        when(locks.runIfAcquired(eq("required-course-assignment-reconciliation"), any(Runnable.class)))
                .thenReturn(false);

        job.reconcileOpenTerms();

        verify(academicTerms, never()).findByRegistrationOpenTrueOrderByStartDateAsc();
    }

    @Test
    void continuesOtherTermsAndReportsFailureWhenOneTermFails() {
        when(academicTerms.findByRegistrationOpenTrueOrderByStartDateAsc())
                .thenReturn(List.of(term(8L), term(9L)));
        when(assignments.assignActiveStudentsForTerm(8L))
                .thenThrow(new IllegalStateException("temporary failure"));
        when(assignments.assignActiveStudentsForTerm(9L)).thenReturn(summary());
        when(locks.runIfAcquired(eq("required-course-assignment-reconciliation"), any(Runnable.class)))
                .thenAnswer(invocation -> {
                    invocation.<Runnable>getArgument(1).run();
                    return true;
                });

        assertThatThrownBy(job::reconcileOpenTerms)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("8");

        verify(assignments).assignActiveStudentsForTerm(9L);
    }

    private AcademicTerm term(Long id) {
        AcademicTerm term = new AcademicTerm();
        term.setId(id);
        return term;
    }

    private AutomaticCourseAssignmentSummary summary() {
        return new AutomaticCourseAssignmentSummary(0, 0, 0, 0, List.of());
    }
}
