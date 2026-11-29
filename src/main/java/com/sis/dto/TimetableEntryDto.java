package com.sis.dto;

import com.sis.entity.TimetableEntry;

import java.time.LocalTime;

public record TimetableEntryDto(
        Long id,
        Long courseId,
        String dayOfWeek,
        LocalTime startsAt,
        LocalTime endsAt,
        String venue,
        String timeZone) {

    public static TimetableEntryDto from(TimetableEntry entry, String timeZone) {
        return new TimetableEntryDto(
                entry.getId(),
                entry.getCourseId(),
                entry.getDayOfWeek(),
                entry.getStartsAt(),
                entry.getEndsAt(),
                entry.getVenue(),
                timeZone);
    }
}
