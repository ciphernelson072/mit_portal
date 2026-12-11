package com.sis.repository;

import com.sis.entity.AccountActivationToken;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountActivationTokenRepository extends JpaRepository<AccountActivationToken, Long> {
    Optional<AccountActivationToken> findByTokenHash(String tokenHash);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query(
            "select token from AccountActivationToken token where token.tokenHash = :tokenHash")
    Optional<AccountActivationToken> findByTokenHashForUpdate(
            @org.springframework.data.repository.query.Param("tokenHash") String tokenHash);
    void deleteByUser_Id(Long userId);
}
