package com.sis.dto;

import java.util.List;

public record AcademicTermReadinessSummary(
        Long termId,
        Long academicYearId,
        int activeProgramSemesters,
        boolean ready,
        List<Issue> issues) {

    public AcademicTermReadinessSummary {
        issues = List.copyOf(issues);
    }

    public record Issue(Long programId, String programName, Integer semesterNumber,
                        String courseCode, String reason) {
    }
}
