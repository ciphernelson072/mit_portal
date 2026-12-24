package com.sis.service;

import com.sis.dto.AdmissionApplicationRequest;
import com.sis.entity.AdmissionApplication;
import com.sis.entity.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@Service
public class PublicAdmissionSubmissionService {
    private final AdmissionService admissions;
    private final AdmissionDocumentService documents;
    private final AdmissionQualificationService qualifications;

    public PublicAdmissionSubmissionService(
            AdmissionService admissions, AdmissionDocumentService documents) {
        this(admissions, documents, null);
    }

    @Autowired
    public PublicAdmissionSubmissionService(
            AdmissionService admissions,
            AdmissionDocumentService documents,
            AdmissionQualificationService qualifications) {
        this.admissions = admissions;
        this.documents = documents;
        this.qualifications = qualifications;
    }

    @Transactional(rollbackFor = Exception.class)
    public AdmissionApplication submit(
            AdmissionApplicationRequest request, Map<String, MultipartFile> suppliedFiles) {
        return submit(request, suppliedFiles, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public AdmissionApplication submit(
            AdmissionApplicationRequest request, Map<String, MultipartFile> suppliedFiles,
            User authenticatedUser) {
        AdmissionApplication application = admissions.submit(request, authenticatedUser);
        var storedDocuments = documents.storeForApplication(application, suppliedFiles);
        try {
            if (qualifications != null
                    && request.getQualificationLevel() != null
                    && !request.getQualificationLevel().trim().isEmpty()) {
                qualifications.record(application, request, storedDocuments);
            }
        } catch (RuntimeException exception) {
            documents.removeAllForApplication(application);
            throw exception;
        }
        return application;
    }
}
