package com.sis.dto;

import com.sis.entity.Assignment;

import java.time.OffsetDateTime;
import java.time.ZoneId;

public record AssignmentDto(
        Long id,
        Long courseId,
        String title,
        String description,
        OffsetDateTime dueAt,
        Long teacherId,
        String timeZone) {

    public static AssignmentDto from(Assignment assignment, String timeZone) {
        ZoneId zone = ZoneId.of(timeZone);
        return new AssignmentDto(
                assignment.getId(),
                assignment.getCourseId(),
                assignment.getTitle(),
                assignment.getDescription(),
                assignment.getDueAt().atZone(zone).toOffsetDateTime(),
                assignment.getTeacherId(),
                zone.getId());
    }
}
