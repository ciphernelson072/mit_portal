package com.sis.dto;

import com.sis.entity.TimetableEntry;
import com.sis.entity.AcademicTerm;

import java.time.LocalTime;

public record TimetableEntryDto(
        Long id,
        Long courseId,
        Long academicTermId,
        String academicTermName,
        String academicYearName,
        String dayOfWeek,
        LocalTime startsAt,
        LocalTime endsAt,
        String venue,
        String timeZone) {

    public static TimetableEntryDto from(TimetableEntry entry, String timeZone, AcademicTerm academicTerm) {
        return new TimetableEntryDto(
                entry.getId(),
                entry.getCourseId(),
                entry.getAcademicTermId(),
                academicTerm == null ? null : academicTerm.getName(),
                academicTerm == null ? null : academicTerm.getAcademicYear().getName(),
                entry.getDayOfWeek(),
                entry.getStartsAt(),
                entry.getEndsAt(),
                entry.getVenue(),
                timeZone);
    }
}
