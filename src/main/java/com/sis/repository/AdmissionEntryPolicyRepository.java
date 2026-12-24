package com.sis.repository;

import com.sis.entity.AdmissionEntryPolicy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdmissionEntryPolicyRepository extends JpaRepository<AdmissionEntryPolicy, Long> {
    List<AdmissionEntryPolicy> findByQualificationLevelAndAwardTypeAndActiveTrue(
            String qualificationLevel, String awardType);
}
