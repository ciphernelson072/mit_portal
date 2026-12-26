package com.sis.repository;

import com.sis.entity.AdmissionQualification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AdmissionQualificationRepository extends JpaRepository<AdmissionQualification, Long> {
    Optional<AdmissionQualification> findByApplicationId(Long applicationId);
}
