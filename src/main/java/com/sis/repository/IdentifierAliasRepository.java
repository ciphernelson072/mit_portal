package com.sis.repository;

import com.sis.entity.IdentifierAlias;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IdentifierAliasRepository extends JpaRepository<IdentifierAlias, Long> {
    Optional<IdentifierAlias> findByAliasValueIgnoreCase(String aliasValue);
}
