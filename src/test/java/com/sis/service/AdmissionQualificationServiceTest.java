package com.sis.service;

import com.sis.dto.AdmissionApplicationDocumentDto;
import com.sis.dto.AdmissionApplicationRequest;
import com.sis.entity.AdmissionApplication;
import com.sis.entity.AdmissionQualification;
import com.sis.entity.Program;
import com.sis.entity.ProgramAwardType;
import com.sis.repository.AdmissionEntryPolicyRepository;
import com.sis.repository.AdmissionQualificationRepository;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AdmissionQualificationServiceTest {
    private final AdmissionQualificationRepository qualifications =
            mock(AdmissionQualificationRepository.class);
    private final AdmissionEntryPolicyRepository policies =
            mock(AdmissionEntryPolicyRepository.class);
    private final AdmissionQualificationService service =
            new AdmissionQualificationService(qualifications, policies);

    @Test
    void rejectsMissingRelevantEvidence() {
        AdmissionApplication application = application(ProgramAwardType.CERTIFICATE);
        AdmissionApplicationRequest request = request("UCE", 5, null);

        assertThatThrownBy(() -> service.record(application, request, List.of()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("UCE");
    }

    @Test
    void routesUceToCertificateWhenInstitutionPolicyIsApproved() {
        AdmissionApplication application = application(ProgramAwardType.CERTIFICATE);
        AdmissionApplicationRequest request = request("UCE", 5, null);
        when(policies.findByQualificationLevelAndAwardTypeAndActiveTrue("UCE", "CERTIFICATE"))
                .thenReturn(List.of(approvedPolicy(5, null)));
        when(qualifications.save(org.mockito.ArgumentMatchers.any(AdmissionQualification.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AdmissionQualification result = service.record(application, request,
                List.of(document(44L, "UCE certificate/result slip")));

        assertThat(result.getRecommendedRoute()).isEqualTo("CERTIFICATE");
        assertThat(result.getEligible()).isTrue();
        assertThat(result.getEvidenceStatus()).isEqualTo("UPLOADED_UNVERIFIED");
    }

    @Test
    void routesUaceToDegreeWithTwoPrincipalPasses() {
        AdmissionApplication application = application(ProgramAwardType.BACHELOR);
        AdmissionApplicationRequest request = request("UACE", null, 2);
        when(policies.findByQualificationLevelAndAwardTypeAndActiveTrue("UACE", "BACHELOR"))
                .thenReturn(List.of(approvedPolicy(null, 2)));
        when(qualifications.save(org.mockito.ArgumentMatchers.any(AdmissionQualification.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AdmissionQualification result = service.record(application, request,
                List.of(document(45L, "UACE certificate/result slip")));

        assertThat(result.getRecommendedRoute()).isEqualTo("DEGREE");
        assertThat(result.getEligible()).isTrue();
    }

    @Test
    void routesUaceToDiplomaWithOnePrincipalPass() {
        AdmissionApplication application = application(ProgramAwardType.DIPLOMA);
        AdmissionApplicationRequest request = request("UACE", null, 1);
        when(policies.findByQualificationLevelAndAwardTypeAndActiveTrue("UACE", "DIPLOMA"))
                .thenReturn(List.of(approvedPolicy(null, 1)));
        when(qualifications.save(org.mockito.ArgumentMatchers.any(AdmissionQualification.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AdmissionQualification result = service.record(application, request,
                List.of(document(46L, "UACE certificate/result slip")));

        assertThat(result.getRecommendedRoute()).isEqualTo("DIPLOMA");
        assertThat(result.getEligible()).isTrue();
    }

    @Test
    void leavesRouteForManualReviewWhenPolicyIsNotApproved() {
        AdmissionApplication application = application(ProgramAwardType.BACHELOR);
        AdmissionApplicationRequest request = request("UACE", null, 2);
        when(policies.findByQualificationLevelAndAwardTypeAndActiveTrue("UACE", "BACHELOR"))
                .thenReturn(List.of(pendingPolicy()));
        when(qualifications.save(org.mockito.ArgumentMatchers.any(AdmissionQualification.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AdmissionQualification result = service.record(application, request,
                List.of(document(47L, "UACE certificate/result slip")));

        assertThat(result.getRecommendedRoute()).isEqualTo("MANUAL_REVIEW");
        assertThat(result.getEligible()).isFalse();
        assertThat(result.getRuleOutcome()).contains("institution");
    }

    private AdmissionApplication application(ProgramAwardType awardType) {
        Program program = new Program();
        program.setId(10L);
        program.setAwardType(awardType);
        AdmissionApplication application = new AdmissionApplication();
        application.setId(20L);
        application.setProgram(program);
        return application;
    }

    private AdmissionApplicationRequest request(String level, Integer passedSubjects,
                                                 Integer principalPasses) {
        AdmissionApplicationRequest request = new AdmissionApplicationRequest();
        request.setQualificationLevel(level);
        request.setQualificationIndexNumber("U" + level + "123");
        request.setQualificationYear(2024);
        request.setPassedSubjectCount(passedSubjects);
        request.setPrincipalPassCount(principalPasses);
        request.setQualificationResults("English C, Mathematics D");
        return request;
    }

    private AdmissionApplicationDocumentDto document(Long id, String name) {
        return new AdmissionApplicationDocumentDto(id, 1L, name, true, LocalDateTime.now());
    }

    private com.sis.entity.AdmissionEntryPolicy approvedPolicy(
            Integer minimumPassedSubjects, Integer minimumPrincipalPasses) {
        return policy(minimumPassedSubjects, minimumPrincipalPasses,
                "Academic Board", "MIT-SENATE-2026-01");
    }

    private com.sis.entity.AdmissionEntryPolicy pendingPolicy() {
        return policy(null, 2, null, "Pending institutional/senate approval");
    }

    private com.sis.entity.AdmissionEntryPolicy policy(
            Integer minimumPassedSubjects, Integer minimumPrincipalPasses,
            String approvedBy, String approvalReference) {
        com.sis.entity.AdmissionEntryPolicy policy =
                new com.sis.entity.AdmissionEntryPolicy();
        policy.setMinimumPassedSubjects(minimumPassedSubjects);
        policy.setMinimumPrincipalPasses(minimumPrincipalPasses);
        policy.setPolicyVersion("UG_ENTRY_V1");
        policy.setApprovedBy(approvedBy);
        policy.setApprovalReference(approvalReference);
        return policy;
    }
}
