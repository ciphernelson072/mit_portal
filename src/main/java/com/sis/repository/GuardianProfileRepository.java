package com.sis.repository;

import com.sis.entity.GuardianProfile;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GuardianProfileRepository extends JpaRepository<GuardianProfile, Long> {
    Optional<GuardianProfile> findByUserId(Long userId);
}
