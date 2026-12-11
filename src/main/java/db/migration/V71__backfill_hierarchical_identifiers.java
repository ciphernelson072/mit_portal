package db.migration;

import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Year;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V71__backfill_hierarchical_identifiers extends BaseJavaMigration {

    private static final SecureRandom RANDOM = new SecureRandom();

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        int migrationYear = Year.now().getValue();
        List<StudentRow> students = loadStudents(connection);
        List<Long> unmappedStudents = students.stream()
                .filter(row -> row.programCode() == null || row.academicYear() == null)
                .map(StudentRow::id)
                .toList();
        if (!unmappedStudents.isEmpty()) {
            throw new FlywayException("Cannot assign canonical registration numbers to students without "
                    + "a programme and academic-year record. Map these student IDs to StudentProgram before "
                    + "retrying migration V71: " + unmappedStudents);
        }
        validateCodes(students);

        backfillUsers(connection, migrationYear);
        backfillApplications(connection, migrationYear);
        backfillStudents(connection, students);
        backfillStaff(connection, migrationYear);
        backfillRoleAssignments(connection, migrationYear);
        backfillInvoices(connection, migrationYear);
        backfillReceipts(connection, migrationYear);
    }

    private void backfillUsers(Connection connection, int migrationYear) throws Exception {
        try (Statement query = connection.createStatement();
             ResultSet rows = query.executeQuery("SELECT id, user_identifier FROM users ORDER BY id")) {
            while (rows.next()) {
                long id = rows.getLong("id");
                String existing = rows.getString("user_identifier");
                if (existing != null && !existing.isBlank()) {
                    continue;
                }
                long sequence = next(connection, "USER:" + migrationYear);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE users SET user_identifier = ?, identifier_issued_at = ? WHERE id = ?")) {
                    update.setString(1, String.format(Locale.ROOT, "MIT-U-%04d-%06d", migrationYear, sequence));
                    update.setTimestamp(2, Timestamp.valueOf(LocalDateTime.now()));
                    update.setLong(3, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private void backfillApplications(Connection connection, int fallbackYear) throws Exception {
        String sql = "SELECT a.id, a.application_number, a.academic_year_id, ay.start_date "
                + "FROM admission_applications a JOIN academic_years ay ON ay.id = a.academic_year_id "
                + "ORDER BY a.academic_year_id, a.id";
        try (Statement query = connection.createStatement(); ResultSet rows = query.executeQuery(sql)) {
            while (rows.next()) {
                long id = rows.getLong("id");
                long academicYearId = rows.getLong("academic_year_id");
                LocalDate startDate = rows.getDate("start_date") == null
                        ? LocalDate.of(fallbackYear, 1, 1) : rows.getDate("start_date").toLocalDate();
                int year = startDate.getYear();
                String oldNumber = rows.getString("application_number");
                if (oldNumber != null && oldNumber.toUpperCase(Locale.ROOT).startsWith("APP-")) {
                    addAlias(connection, oldNumber, "APPLICATION", id);
                    continue;
                }
                long sequence = next(connection, "APPLICATION:" + year);
                String identifier = String.format(Locale.ROOT, "APP-%04d-%06d", year, sequence);
                addAlias(connection, oldNumber, "APPLICATION", id);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE admission_applications SET application_number = ? WHERE id = ?")) {
                    update.setString(1, identifier);
                    update.setLong(2, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private List<StudentRow> loadStudents(Connection connection) throws Exception {
        String sql = "SELECT s.id, s.registration_number, p.code AS program_code, ay.start_date, "
                + "sp.academic_year_id, sp.program_id "
                + "FROM students s "
                + "LEFT JOIN student_programs sp ON sp.student_id = s.id "
                + "LEFT JOIN programs p ON p.id = sp.program_id "
                + "LEFT JOIN academic_years ay ON ay.id = sp.academic_year_id "
                + "ORDER BY s.id, ay.start_date, sp.id";
        Map<Long, StudentRow> firstEnrollment = new HashMap<>();
        try (Statement query = connection.createStatement(); ResultSet rows = query.executeQuery(sql)) {
            while (rows.next()) {
                long id = rows.getLong("id");
                if (!firstEnrollment.containsKey(id)) {
                    java.sql.Date date = rows.getDate("start_date");
                    firstEnrollment.put(id, new StudentRow(id, rows.getString("registration_number"),
                            rows.getString("program_code"),
                            date == null ? null : date.toLocalDate().getYear(),
                            rows.getLong("academic_year_id"), rows.getLong("program_id")));
                }
            }
        }
        List<StudentRow> result = new ArrayList<>(firstEnrollment.values());
        result.sort(Comparator.comparing(StudentRow::id));
        return result;
    }

    private void validateCodes(List<StudentRow> students) {
        for (StudentRow student : students) {
            if (student.programCode() == null
                    || !student.programCode().trim().toUpperCase(Locale.ROOT).matches("[A-Z0-9]{1,30}")) {
                throw new FlywayException("Invalid program code for student " + student.id()
                        + "; normalize the program code before retrying migration V71.");
            }
        }
    }

    private void backfillStudents(Connection connection, List<StudentRow> students) throws Exception {
        for (StudentRow student : students) {
            if (student.oldIdentifier() != null
                    && student.oldIdentifier().toUpperCase(Locale.ROOT).startsWith("MIT/")) {
                addAlias(connection, student.oldIdentifier(), "STUDENT", student.id());
                continue;
            }
            int year = student.academicYear();
            String programCode = student.programCode().trim().toUpperCase(Locale.ROOT);
            long sequence = next(connection, "STUDENT:" + year + ":" + programCode);
            String identifier = String.format(Locale.ROOT, "MIT/%02d/%s/%04d",
                    year % 100, programCode, sequence);
            addAlias(connection, student.oldIdentifier(), "STUDENT", student.id());
            try (PreparedStatement update = connection.prepareStatement(
                    "UPDATE students SET registration_number = ? WHERE id = ?")) {
                update.setString(1, identifier);
                update.setLong(2, student.id());
                update.executeUpdate();
            }
        }
    }

    private void backfillStaff(Connection connection, int fallbackYear) throws Exception {
        try (Statement query = connection.createStatement();
             ResultSet rows = query.executeQuery("SELECT id, employee_number, hire_date FROM staff ORDER BY id")) {
            while (rows.next()) {
                long id = rows.getLong("id");
                String existing = rows.getString("employee_number");
                if (existing != null
                        && existing.toUpperCase(Locale.ROOT).startsWith("MIT-EMP-")) {
                    addAlias(connection, existing, "STAFF", id);
                    continue;
                }
                java.sql.Date hireDate = rows.getDate("hire_date");
                int year = hireDate == null ? fallbackYear : hireDate.toLocalDate().getYear();
                long sequence = next(connection, "EMPLOYEE:" + year);
                addAlias(connection, rows.getString("employee_number"), "STAFF", id);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE staff SET employee_number = ? WHERE id = ?")) {
                    update.setString(1, String.format(Locale.ROOT, "MIT-EMP-%04d-%06d", year, sequence));
                    update.setLong(2, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private void backfillRoleAssignments(Connection connection, int fallbackYear) throws Exception {
        String sql = "SELECT a.id, a.role_code, a.scope_type, a.scope_id, a.created_at, "
                + "a.assignment_identifier, d.code AS department_code "
                + "FROM user_role_assignments a "
                + "LEFT JOIN departments d ON a.scope_type = 'DEPARTMENT' AND d.id = a.scope_id "
                + "ORDER BY a.id";
        try (Statement query = connection.createStatement(); ResultSet rows = query.executeQuery(sql)) {
            while (rows.next()) {
                long id = rows.getLong("id");
                String existing = rows.getString("assignment_identifier");
                if (existing != null && !existing.isBlank()) {
                    continue;
                }
                String role = rows.getString("role_code");
                String scopeType = rows.getString("scope_type");
                String unit = "GLOBAL".equals(scopeType) ? "HQ"
                        : "ADMISSIONS".equals(scopeType) ? "ADM" : rows.getString("department_code");
                if (unit == null || !unit.trim().toUpperCase(Locale.ROOT).matches("[A-Z0-9]{1,30}")) {
                    throw new FlywayException("Cannot resolve organizational code for role assignment " + id);
                }
                Timestamp createdAt = rows.getTimestamp("created_at");
                int year = createdAt == null ? fallbackYear : createdAt.toLocalDateTime().getYear();
                String roleCode = roleCode(role);
                String normalizedUnit = unit.trim().toUpperCase(Locale.ROOT);
                long sequence = next(connection,
                        "ROLE:" + role + ":" + normalizedUnit + ":" + year);
                String identifier = String.format(Locale.ROOT, "%s-%s-%04d-%04d",
                        roleCode, normalizedUnit, year, sequence);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE user_role_assignments SET assignment_identifier = ? WHERE id = ?")) {
                    update.setString(1, identifier);
                    update.setLong(2, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private String roleCode(String role) {
        return switch (role) {
            case "ADMIN" -> "SYS";
            case "TEACHER" -> "LEC";
            case "STUDENT" -> "STU";
            case "ACADEMIC_REGISTRAR" -> "REG";
            case "BURSAR" -> "FIN";
            case "HOD" -> "HOD";
            case "ADMISSIONS_OFFICER" -> "ADMO";
            case "EXAMINATION_OFFICER" -> "EXAM";
            case "APPLICANT" -> "APP";
            case "GUARDIAN" -> "GRD";
            default -> throw new FlywayException("Unsupported role in existing assignment: " + role);
        };
    }

    private void backfillInvoices(Connection connection, int fallbackYear) throws Exception {
        try (Statement query = connection.createStatement();
             ResultSet rows = query.executeQuery("SELECT id, due_date, invoice_number FROM fees ORDER BY id")) {
            while (rows.next()) {
                long id = rows.getLong("id");
                String existing = rows.getString("invoice_number");
                if (existing != null && !existing.isBlank()) {
                    continue;
                }
                java.sql.Date dueDate = rows.getDate("due_date");
                int year = dueDate == null ? fallbackYear : dueDate.toLocalDate().getYear();
                String number = issueDocument(connection, "INV", "FEE", id, year);
                long issuanceId = findDocumentId(connection, "INV", "FEE", id);
                addAlias(connection, "INV-" + id, "DOCUMENT", issuanceId);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE fees SET invoice_number = ? WHERE id = ?")) {
                    update.setString(1, number);
                    update.setLong(2, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private void backfillReceipts(Connection connection, int fallbackYear) throws Exception {
        try (Statement query = connection.createStatement();
             ResultSet rows = query.executeQuery("SELECT id, created_at, receipt_number FROM payment_transactions ORDER BY id")) {
            while (rows.next()) {
                long id = rows.getLong("id");
                String existing = rows.getString("receipt_number");
                if (existing != null && !existing.isBlank()) {
                    continue;
                }
                Timestamp createdAt = rows.getTimestamp("created_at");
                int year = createdAt == null ? fallbackYear : createdAt.toLocalDateTime().getYear();
                String number = issueDocument(connection, "RCT", "PAYMENT", id, year);
                long issuanceId = findDocumentId(connection, "RCT", "PAYMENT", id);
                addAlias(connection, "RCT-" + id, "DOCUMENT", issuanceId);
                try (PreparedStatement update = connection.prepareStatement(
                        "UPDATE payment_transactions SET receipt_number = ? WHERE id = ?")) {
                    update.setString(1, number);
                    update.setLong(2, id);
                    update.executeUpdate();
                }
            }
        }
    }

    private String issueDocument(Connection connection, String type, String sourceType,
                                 long sourceId, int year) throws Exception {
        try (PreparedStatement existing = connection.prepareStatement(
                "SELECT document_number FROM document_issuances "
                        + "WHERE document_type = ? AND source_type = ? AND source_id = ?")) {
            existing.setString(1, type);
            existing.setString(2, sourceType);
            existing.setLong(3, sourceId);
            try (ResultSet row = existing.executeQuery()) {
                if (row.next()) {
                    return row.getString(1);
                }
            }
        }
        long sequence = next(connection, "DOCUMENT:" + type + ":" + year);
        String number = String.format(Locale.ROOT, "%s-%04d-%06d", type, year, sequence);
        byte[] tokenBytes = new byte[32];
        RANDOM.nextBytes(tokenBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        try (PreparedStatement insert = connection.prepareStatement(
                "INSERT INTO document_issuances "
                        + "(document_type, document_number, source_type, source_id, verification_token, issued_at, status) "
                        + "VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 'ISSUED')")) {
            insert.setString(1, type);
            insert.setString(2, number);
            insert.setString(3, sourceType);
            insert.setLong(4, sourceId);
            insert.setString(5, token);
            insert.executeUpdate();
        }
        return number;
    }

    private long findDocumentId(Connection connection, String type, String sourceType, long sourceId) throws Exception {
        try (PreparedStatement query = connection.prepareStatement(
                "SELECT id FROM document_issuances WHERE document_type = ? AND source_type = ? AND source_id = ?")) {
            query.setString(1, type);
            query.setString(2, sourceType);
            query.setLong(3, sourceId);
            try (ResultSet row = query.executeQuery()) {
                if (!row.next()) {
                    throw new FlywayException("Document issuance was not persisted for " + sourceType + ":" + sourceId);
                }
                return row.getLong(1);
            }
        }
    }

    private long next(Connection connection, String scope) throws Exception {
        try (PreparedStatement select = connection.prepareStatement(
                "SELECT current_value FROM identifier_sequences WHERE scope_key = ? FOR UPDATE")) {
            select.setString(1, scope);
            try (ResultSet row = select.executeQuery()) {
                if (row.next()) {
                    long current = row.getLong(1) + 1;
                    try (PreparedStatement update = connection.prepareStatement(
                            "UPDATE identifier_sequences SET current_value = ?, updated_at = CURRENT_TIMESTAMP "
                                    + "WHERE scope_key = ?")) {
                        update.setLong(1, current);
                        update.setString(2, scope);
                        update.executeUpdate();
                    }
                    return current;
                }
            }
        }
        try (PreparedStatement insert = connection.prepareStatement(
                "INSERT INTO identifier_sequences (scope_key, seed_value, current_value, updated_at) "
                        + "VALUES (?, 1, 1, CURRENT_TIMESTAMP)")) {
            insert.setString(1, scope);
            insert.executeUpdate();
        }
        return 1;
    }

    private void addAlias(Connection connection, String value, String entityType, long entityId) throws Exception {
        if (value == null || value.isBlank()) {
            return;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        try (PreparedStatement lookup = connection.prepareStatement(
                "SELECT id FROM identifier_aliases WHERE alias_value = ?")) {
            lookup.setString(1, normalized);
            try (ResultSet row = lookup.executeQuery()) {
                if (row.next()) {
                    return;
                }
            }
        }
        try (PreparedStatement insert = connection.prepareStatement(
                "INSERT INTO identifier_aliases (alias_value, entity_type, entity_id, created_at) "
                        + "VALUES (?, ?, ?, CURRENT_TIMESTAMP)")) {
            insert.setString(1, normalized);
            insert.setString(2, entityType);
            insert.setLong(3, entityId);
            insert.executeUpdate();
        }
    }

    private record StudentRow(Long id, String oldIdentifier, String programCode,
                              Integer academicYear, Long academicYearId, Long programId) {
    }
}
