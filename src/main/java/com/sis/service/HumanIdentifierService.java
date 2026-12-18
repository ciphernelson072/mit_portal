package com.sis.service;

import com.sis.entity.AcademicYear;
import com.sis.entity.Program;
import com.sis.entity.Role;
import com.sis.entity.User;
import java.time.LocalDate;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HumanIdentifierService {

    private final JdbcTemplate jdbcTemplate;
    private final long defaultSeed;

    public HumanIdentifierService(
            JdbcTemplate jdbcTemplate,
            @Value("${identifiers.default-seed:1}") long defaultSeed) {
        this.jdbcTemplate = jdbcTemplate;
        this.defaultSeed = defaultSeed;
    }

    @Transactional
    public String nextUserIdentifier(int year) {
        return format("MIT-U-%04d-%06d", year, next("USER:" + year));
    }

    @Transactional
    public String nextApplicationNumber(AcademicYear academicYear) {
        int year = academicYear.getStartDate().getYear();
        return format("APP-%04d-%06d", year, next("APPLICATION:" + year));
    }

    @Transactional
    public String nextStudentRegistrationNumber(Program program, AcademicYear academicYear) {
        String programCode = normalizeCode(program.getCode(), "program");
        int year = academicYear.getStartDate().getYear();
        return String.format(Locale.ROOT, "MIT/%02d/%s/%04d", year % 100, programCode,
                next("STUDENT:" + year + ":" + programCode));
    }

    @Transactional
    public String nextEmployeeNumber(int year) {
        return format("MIT-EMP-%04d-%06d", year, next("EMPLOYEE:" + year));
    }

    @Transactional
    public String nextRoleAssignmentNumber(Role role, String unitCode, int year) {
        String roleCode = roleCode(role);
        String normalizedUnit = normalizeCode(unitCode, "organizational unit");
        String scope = "ROLE:" + role.name() + ":" + normalizedUnit + ":" + year;
        return String.format(Locale.ROOT, "%s-%s-%04d-%04d", roleCode, normalizedUnit,
                year, next(scope));
    }

    @Transactional
    public String nextDocumentNumber(String documentType, int year) {
        String type = normalizeCode(documentType, "document type");
        return format(type + "-%04d-%06d", year, next("DOCUMENT:" + type + ":" + year));
    }

    private long next(String scopeKey) {
        try {
            jdbcTemplate.update(
                    "INSERT INTO identifier_sequences (scope_key, seed_value, current_value, updated_at, version) "
                            + "VALUES (?, ?, ?, CURRENT_TIMESTAMP, 0)",
                    scopeKey, defaultSeed, defaultSeed);
            return defaultSeed;
        } catch (DuplicateKeyException alreadyInitialized) {
            Long current = jdbcTemplate.queryForObject(
                    "SELECT current_value FROM identifier_sequences WHERE scope_key = ? FOR UPDATE",
                    Long.class, scopeKey);
            if (current == null || current < 1) {
                throw new IllegalStateException("Identifier sequence is invalid for " + scopeKey);
            }
            long nextValue = Math.addExact(current, 1);
            int updated = jdbcTemplate.update(
                    "UPDATE identifier_sequences SET current_value = ?, updated_at = CURRENT_TIMESTAMP "
                            + "WHERE scope_key = ?",
                    nextValue, scopeKey);
            if (updated != 1) {
                throw new IllegalStateException("Unable to allocate identifier sequence for " + scopeKey);
            }
            return nextValue;
        }
    }

    private String format(String pattern, int year, long value) {
        return String.format(Locale.ROOT, pattern, year, value);
    }

    private String normalizeCode(String value, String label) {
        String normalized = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        if (!normalized.matches("[A-Z0-9]{1,30}")) {
            throw new IllegalArgumentException("Invalid " + label + " code for identifier generation");
        }
        return normalized;
    }

    private String roleCode(Role role) {
        return switch (role) {
            case ADMIN -> "SYS";
            case SECURITY_ADMIN -> "SEC";
            case TEACHER -> "LEC";
            case STUDENT -> "STU";
            case ACADEMIC_REGISTRAR -> "REG";
            case BURSAR -> "FIN";
            case HOD -> "HOD";
            case ADMISSIONS_OFFICER -> "ADMO";
            case EXAMINATION_OFFICER -> "EXAM";
            case APPLICANT -> "APP";
            case GUARDIAN -> "GRD";
        };
    }

    public int currentYear() {
        return LocalDate.now().getYear();
    }
}
