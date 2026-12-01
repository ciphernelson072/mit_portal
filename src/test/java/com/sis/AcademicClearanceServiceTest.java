package com.sis;

import com.sis.entity.ExamResult;
import com.sis.entity.FinancialHold;
import com.sis.entity.Student;
import com.sis.dto.FeeDto;
import com.sis.repository.ExamResultRepository;
import com.sis.repository.FinancialHoldRepository;
import com.sis.repository.StudentRepository;
import com.sis.service.AcademicClearanceService;
import com.sis.service.FeeService;
import com.sis.service.ResultPublicationService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class AcademicClearanceServiceTest {

    @Test
    void studentsWithActiveFinancialHoldCannotViewPublishedResults() {
        FinancialHoldRepository financialHoldRepository = Mockito.mock(FinancialHoldRepository.class);
        FeeService feeService = Mockito.mock(FeeService.class);
        StudentRepository studentRepository = Mockito.mock(StudentRepository.class);

        Student student = new Student();
        student.setId(11L);

        Mockito.when(studentRepository.findById(11L)).thenReturn(Optional.of(student));
        Mockito.when(financialHoldRepository.existsByStudentIdAndActiveTrue(11L)).thenReturn(true);
        Mockito.when(feeService.getFeesForStudent(11L)).thenReturn(java.util.Collections.emptyList());

        AcademicClearanceService clearance = new AcademicClearanceService(
                financialHoldRepository, feeService, studentRepository);
        assertFalse(clearance.canStudentViewResults(11L));
        assertFalse(clearance.canStudentRegister(11L));
    }

    @Test
    void fullClearanceRequiresZeroBalanceAcrossActiveFees() {
        FinancialHoldRepository holds = Mockito.mock(FinancialHoldRepository.class);
        FeeService fees = Mockito.mock(FeeService.class);
        StudentRepository students = Mockito.mock(StudentRepository.class);
        AcademicClearanceService clearance = new AcademicClearanceService(holds, fees, students);

        FeeDto partiallyPaidFee = new FeeDto();
        partiallyPaidFee.setSettlementAmounts(new BigDecimal("75.00"), new BigDecimal("25.00"));
        Mockito.when(holds.existsByStudentIdAndActiveTrue(11L)).thenReturn(false);
        Mockito.when(fees.getFeesForStudent(11L)).thenReturn(java.util.List.of(partiallyPaidFee));

        assertFalse(clearance.canStudentRegister(11L));
        assertTrue(clearance.hasOutstandingFees(11L));

        partiallyPaidFee.setSettlementAmounts(new BigDecimal("100.00"), BigDecimal.ZERO);
        assertTrue(clearance.canStudentRegister(11L));
        assertFalse(clearance.hasOutstandingFees(11L));
    }

    @Test
    void unknownFeeBalanceFailsClosed() {
        FinancialHoldRepository holds = Mockito.mock(FinancialHoldRepository.class);
        FeeService fees = Mockito.mock(FeeService.class);
        StudentRepository students = Mockito.mock(StudentRepository.class);
        AcademicClearanceService clearance = new AcademicClearanceService(holds, fees, students);
        Mockito.when(holds.existsByStudentIdAndActiveTrue(11L)).thenReturn(false);
        Mockito.when(fees.getFeesForStudent(11L)).thenReturn(java.util.List.of(new FeeDto()));

        assertFalse(clearance.canStudentRegister(11L));
    }

    @Test
    void resultPublicationRequiresClearanceAndApprovedExamResult() {
        ExamResultRepository examResultRepository = Mockito.mock(ExamResultRepository.class);
        AcademicClearanceService clearance = Mockito.mock(AcademicClearanceService.class);

        ExamResult result = new ExamResult();
        result.setExamId(10L);
        result.setStudentId(11L);
        result.setPublished(Boolean.FALSE);
        result.setScore(BigDecimal.valueOf(78.5));

        Mockito.when(examResultRepository.findById(22L)).thenReturn(Optional.of(result));
        Mockito.when(examResultRepository.save(Mockito.any(ExamResult.class))).thenAnswer(invocation -> {
            ExamResult examResult = invocation.getArgument(0);
            examResult.setPublished(Boolean.TRUE);
            examResult.setPublishedAt(java.time.LocalDateTime.now());
            return examResult;
        });
        Mockito.when(clearance.hasActiveFinancialHold(11L)).thenReturn(false);
        Mockito.when(clearance.hasOutstandingFees(11L)).thenReturn(false);

        ResultPublicationService service = new ResultPublicationService(examResultRepository, clearance);
        ExamResult published = service.publishResult(22L, "admin");

        assertTrue(published.getPublished());
        assertNotNull(published.getPublishedAt());
    }
}
