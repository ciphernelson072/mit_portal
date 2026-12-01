package com.sis.repository;

import com.sis.entity.AcademicTerm;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AcademicTermRepository extends JpaRepository<AcademicTerm, Long> {
    @EntityGraph(attributePaths = "academicYear")
    List<AcademicTerm> findByAcademicYearIdOrderByStartDateAsc(Long academicYearId);
    @EntityGraph(attributePaths = "academicYear")
    List<AcademicTerm> findByAcademicYearIdAndRegistrationOpenTrueOrderByStartDateAsc(Long academicYearId);
    List<AcademicTerm> findByRegistrationOpenTrueOrderByStartDateAsc();
    @EntityGraph(attributePaths = "academicYear")
    List<AcademicTerm> findByGradeSubmissionDeadlineIsNotNullAndGradeSubmissionDeadlineLessThanEqualOrderByGradeSubmissionDeadlineAsc(
            LocalDate latestDeadline);
    boolean existsByCodeIgnoreCase(String code);
    @Query("select term from AcademicTerm term join fetch term.academicYear where term.id = :id")
    Optional<AcademicTerm> findWithAcademicYearById(@Param("id") Long id);
    @Query("select term from AcademicTerm term join fetch term.academicYear where term.id in :ids")
    List<AcademicTerm> findAllWithAcademicYearByIdIn(@Param("ids") List<Long> ids);
    @Query(value = "select * from academic_terms where id = :id for update", nativeQuery = true)
    Optional<AcademicTerm> findByIdForUpdate(@Param("id") Long id);
}