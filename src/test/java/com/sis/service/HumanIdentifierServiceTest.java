package com.sis.service;

import com.sis.entity.AcademicYear;
import com.sis.entity.Program;
import com.sis.entity.Role;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class HumanIdentifierServiceTest {

    @Test
    void allocatesOneAtomicDatabaseSequenceValueAndFormatsAnAccountIdentifier() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        mockExistingSequence(jdbc, 13L);
        HumanIdentifierService identifiers = new HumanIdentifierService(jdbc, 1);

        assertThat(identifiers.nextUserIdentifier(2026)).isEqualTo("MIT-U-2026-000014");

        org.mockito.ArgumentCaptor<String> query = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc, org.mockito.Mockito.times(2)).update(query.capture(), any(Object[].class));
        assertThat(query.getAllValues().get(0)).startsWith("INSERT INTO identifier_sequences");
        assertThat(query.getAllValues().get(1)).startsWith("UPDATE identifier_sequences");
        verify(jdbc).queryForObject(
                "SELECT current_value FROM identifier_sequences WHERE scope_key = ? FOR UPDATE",
                Long.class, "USER:2026");
    }

    @Test
    void initializesANewSequenceAtItsConfiguredSeed() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.update(anyString(), any(Object[].class))).thenReturn(1);
        HumanIdentifierService identifiers = new HumanIdentifierService(jdbc, 27);

        assertThat(identifiers.nextUserIdentifier(2026)).isEqualTo("MIT-U-2026-000027");
        verify(jdbc).update(
                "INSERT INTO identifier_sequences (scope_key, seed_value, current_value, updated_at, version) "
                        + "VALUES (?, ?, ?, CURRENT_TIMESTAMP, 0)",
                "USER:2026", 27L, 27L);
    }

    @Test
    void formatsIdentifiersFromNormalizedProgramAndRoleUnitCodes() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        mockExistingSequence(jdbc, 8L);
        HumanIdentifierService identifiers = new HumanIdentifierService(jdbc, 1);

        Program program = new Program();
        program.setId(3L);
        program.setCode(" bcs ");
        AcademicYear year = new AcademicYear();
        year.setId(8L);
        year.setStartDate(java.time.LocalDate.of(2026, 1, 1));

        assertThat(identifiers.nextStudentRegistrationNumber(program, year))
                .isEqualTo("MIT/26/BCS/0009");
        assertThat(identifiers.nextRoleAssignmentNumber(Role.ACADEMIC_REGISTRAR, " cs ", 2026))
                .isEqualTo("REG-CS-2026-0009");
    }

    @Test
    void rejectsInvalidProgramCodesBeforeAllocatingASequence() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        HumanIdentifierService identifiers = new HumanIdentifierService(jdbc, 1);
        Program program = new Program();
        program.setCode("BSC/CS");
        AcademicYear year = new AcademicYear();
        year.setStartDate(java.time.LocalDate.of(2026, 1, 1));

        assertThatThrownBy(() -> identifiers.nextStudentRegistrationNumber(program, year))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid program code");
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    private void mockExistingSequence(JdbcTemplate jdbc, long currentValue) {
        when(jdbc.update(startsWith("INSERT INTO identifier_sequences"), any(Object[].class)))
                .thenThrow(new DuplicateKeyException("sequence already exists"));
        when(jdbc.update(startsWith("UPDATE identifier_sequences"), any(Object[].class)))
                .thenReturn(1);
        when(jdbc.queryForObject(anyString(), eq(Long.class), anyString())).thenReturn(currentValue);
    }
}
