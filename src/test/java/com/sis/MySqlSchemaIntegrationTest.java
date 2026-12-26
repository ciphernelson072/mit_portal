package com.sis;

import com.sis.entity.AcademicTerm;
import com.sis.entity.AcademicYear;
import com.sis.repository.AcademicTermRepository;
import com.sis.repository.AcademicYearRepository;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.springframework.dao.DataAccessException;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Comparator;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import com.sis.repository.UserRepository;
import com.sis.entity.User;
import com.sis.entity.Role;
import com.sis.service.HumanIdentifierService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

@Tag("mysql")
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
class MySqlSchemaIntegrationTest {

    @Container
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.0")
            .withDatabaseName("sis_db")
            .withUsername("sis_app")
            .withPassword("integration-password")
            .withCommand("--log-bin-trust-function-creators=1");

        @Autowired
        private Flyway flyway;

        @Autowired
        private AcademicTermRepository academicTerms;

        @Autowired
        private AcademicYearRepository academicYears;

        @Autowired
        private JdbcTemplate jdbcTemplate;

        @Autowired
        private UserRepository users;

        @Autowired
        private HumanIdentifierService humanIdentifiers;

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "com.mysql.cj.jdbc.Driver");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.sql.init.mode", () -> "never");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.baseline-on-migrate", () -> "false");
        registry.add("jwt.secret", () -> "IntegrationOnlySecretKeyThatIsLongEnoughForHS256");
        registry.add("file.upload.directory", () -> System.getProperty("java.io.tmpdir") + "/sis-mysql-test-uploads/");
        registry.add("app.security.cookie-secure", () -> "false");
        registry.add("app.mail.enabled", () -> "false");
        registry.add("app.frontend.url", () -> "http://localhost:8080");
        registry.add("server.port", () -> "0");
    }

    @Test
    void flywayMigrationsBuildSchemaAcceptedByHibernate() {
        assumeTrue(MYSQL.isRunning(), "Docker/Testcontainers MySQL is unavailable in this environment");
        assertTrue(MYSQL.isRunning());
        var latestMigrationVersion = Arrays.stream(flyway.info().all())
                .map(migration -> migration.getVersion())
                .filter(version -> version != null)
                .max(Comparator.naturalOrder())
                .orElseThrow(() -> new AssertionError("No versioned Flyway migrations were discovered"));
        assertEquals(latestMigrationVersion, flyway.info().current().getVersion());
    }

    @Test
    void latestAutomationAndRecoveryTablesExistAfterMySqlMigration() {
        assumeTrue(MYSQL.isRunning(), "Docker/Testcontainers MySQL is unavailable in this environment");
        assertTrue(MYSQL.isRunning());
        Integer automationColumnCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS "
                        + "WHERE TABLE_SCHEMA = DATABASE() "
                        + "AND TABLE_NAME = 'notifications' "
                        + "AND COLUMN_NAME = 'automation_key'",
                Integer.class);
        assertEquals(1, automationColumnCount);
        Integer recoveryTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
                        + "WHERE TABLE_SCHEMA = DATABASE() "
                        + "AND TABLE_NAME = 'mfa_recovery_codes'",
                Integer.class);
        assertEquals(1, recoveryTableCount);
        Integer announcementTargetCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
                        + "WHERE TABLE_SCHEMA = DATABASE() "
                        + "AND TABLE_NAME IN ('announcement_program_targets', 'announcement_course_targets')",
                Integer.class);
        assertEquals(2, announcementTargetCount);
        Integer automationLeaseCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM automation_job_locks "
                        + "WHERE job_key IN ('daily-deadline-reminders', "
                        + "'daily-attendance-risk-alerts', "
                        + "'required-course-assignment-reconciliation', "
                        + "'daily-backup-health-monitor', "
                        + "'email-notification-retries')",
                Integer.class);
        assertEquals(5, automationLeaseCount);
    }

    @Test
    void ugandaAdmissionQualificationTablesAndPoliciesExistAfterMigration() {
        assumeTrue(MYSQL.isRunning(), "Docker/Testcontainers MySQL is unavailable in this environment");
        assertTrue(MYSQL.isRunning());
        Integer qualificationTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
                        + "WHERE TABLE_SCHEMA = DATABASE() "
                        + "AND TABLE_NAME IN ('admission_qualifications', 'admission_entry_policies')",
                Integer.class);
        assertEquals(2, qualificationTableCount);

        Integer provisionalPolicyCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM admission_entry_policies "
                        + "WHERE policy_version = 'UG_ENTRY_V1_PROVISIONAL' "
                        + "AND active = TRUE "
                        + "AND approved_by IS NULL "
                        + "AND approval_reference LIKE '%Pending institutional/senate approval%'",
                Integer.class);
        assertEquals(3, provisionalPolicyCount);

        Integer evidenceRequirementCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM admission_document_requirements "
                        + "WHERE name IN ('UCE certificate/result slip', 'UACE certificate/result slip') "
                        + "AND active = TRUE",
                Integer.class);
        assertEquals(2, evidenceRequirementCount);
    }

    @Test
    void auditLogIsDatabaseAppendOnlyAfterMigration() {
        assumeTrue(MYSQL.isRunning(), "Docker/Testcontainers MySQL is unavailable in this environment");
        jdbcTemplate.update(
                "INSERT INTO audit_logs (action, details, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                "MYSQL_APPEND_ONLY_TEST", "Migration acceptance fixture");
        Long auditId = jdbcTemplate.queryForObject(
                "SELECT id FROM audit_logs "
                        + "WHERE action = 'MYSQL_APPEND_ONLY_TEST' "
                        + "ORDER BY id DESC LIMIT 1",
                Long.class);

        assertThrows(DataAccessException.class,
                () -> jdbcTemplate.update(
                        "UPDATE audit_logs SET details = ? WHERE id = ?",
                        "mutated", auditId));
        assertThrows(DataAccessException.class,
                () -> jdbcTemplate.update(
                        "DELETE FROM audit_logs WHERE id = ?",
                        auditId));

        Integer triggerCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS "
                        + "WHERE TRIGGER_SCHEMA = DATABASE() "
                        + "AND TRIGGER_NAME IN ('trg_audit_logs_block_update', "
                        + "'trg_audit_logs_block_delete')",
                Integer.class);
        assertEquals(2, triggerCount);
    }

    @Test
    void institutionalRoleTablesAndLegacyAssignmentsExistAfterMigration() {
        assumeTrue(MYSQL.isRunning(), "Docker/Testcontainers MySQL is unavailable in this environment");
        Integer roleTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
                        + "WHERE TABLE_SCHEMA = DATABASE() "
                        + "AND TABLE_NAME IN ('roles', 'user_role_assignments', 'role_assignment_changes')",
                Integer.class);
        assertEquals(3, roleTableCount);

        Integer roleCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM roles WHERE code IN "
                        + "('ADMIN', 'TEACHER', 'STUDENT', 'ACADEMIC_REGISTRAR', 'BURSAR', "
                        + "'HOD', 'ADMISSIONS_OFFICER', 'EXAMINATION_OFFICER')",
                Integer.class);
        assertEquals(8, roleCount);

        Integer usersWithoutLegacyAssignment = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users u LEFT JOIN user_role_assignments a "
                        + "ON a.user_id = u.id AND a.role_code = u.role "
                        + "AND a.scope_type = 'GLOBAL' AND a.scope_id = 0 AND a.active = 1 "
                        + "WHERE a.id IS NULL",
                Integer.class);
        assertEquals(0, usersWithoutLegacyAssignment);
    }

    @Test
    @Transactional
    void auditLogRowsRejectUpdateAndDelete() {
        String action = "APPEND_ONLY_TEST_" + UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO audit_logs (user_id, action, details, created_at) "
                        + "VALUES (NULL, ?, 'before', CURRENT_TIMESTAMP)",
                action);
        Long auditId = jdbcTemplate.queryForObject(
                "SELECT id FROM audit_logs WHERE action = ?", Long.class, action);

        assertThrows(DataAccessException.class,
                () -> jdbcTemplate.update("UPDATE audit_logs SET details = 'changed' WHERE id = ?", auditId));
        assertThrows(DataAccessException.class,
                () -> jdbcTemplate.update("DELETE FROM audit_logs WHERE id = ?", auditId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM audit_logs WHERE id = ?", Integer.class, auditId));
    }

    @Test
    @Transactional
    void locksUserWithPlainMysqlForUpdateQuery() {
        User user = new User(
                "mysql-lock-user-" + System.nanoTime(),
                "encoded-password",
                Role.STUDENT);
        user.setUserIdentifier(humanIdentifiers.nextUserIdentifier(humanIdentifiers.currentYear()));
        user.setEmail("mysql-lock-" + System.nanoTime() + "@example.test");
        user = users.saveAndFlush(user);

        assertEquals(user.getUsername(),
                users.findByIdForUpdate(user.getId()).orElseThrow().getUsername());
    }

    @Test
    @Transactional
    void locksAcademicTermWithMysqlCompatibleQuery() {
        AcademicYear year = new AcademicYear();
        year.setCode("MYSQL-LOCK-AY");
        year.setName("MySQL Lock Test Year");
        year.setStartDate(LocalDate.of(2026, 1, 1));
        year.setEndDate(LocalDate.of(2026, 12, 31));
        year = academicYears.saveAndFlush(year);

        AcademicTerm term = new AcademicTerm();
        term.setCode("MYSQL-LOCK-T1");
        term.setName("MySQL Lock Test Term");
        term.setAcademicYear(year);
        term.setStartDate(LocalDate.of(2026, 1, 1));
        term.setEndDate(LocalDate.of(2026, 6, 30));
        term = academicTerms.saveAndFlush(term);

        assertEquals("MYSQL-LOCK-T1",
                academicTerms.findByIdForUpdate(term.getId()).orElseThrow().getCode());
    }
}