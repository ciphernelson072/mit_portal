package com.sis.service;

import com.sis.entity.ExamResult;
import com.sis.repository.ExamResultRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@Transactional
public class ResultPublicationService {

    private final ExamResultRepository examResultRepository;
    private final AcademicClearanceService academicClearance;

    public ResultPublicationService(ExamResultRepository examResultRepository,
                                   AcademicClearanceService academicClearance) {
        this.examResultRepository = examResultRepository;
        this.academicClearance = academicClearance;
    }

    public ExamResult publishResult(Long resultId, String publishedBy) {
        ExamResult result = examResultRepository.findById(resultId)
                .orElseThrow(() -> new IllegalArgumentException("Exam result not found"));

        if (academicClearance.hasActiveFinancialHold(result.getStudentId())) {
            throw new IllegalStateException("Result publication blocked by active financial hold");
        }

        if (academicClearance.hasOutstandingFees(result.getStudentId())) {
            throw new IllegalStateException("Result publication blocked by outstanding fees");
        }

        result.setPublished(true);
        result.setPublishedAt(LocalDateTime.now());
        return examResultRepository.save(result);
    }
}
