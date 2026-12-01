ALTER TABLE grades
    ADD CONSTRAINT uk_grade_student_course_attempt
    UNIQUE (student_id, course_id, attempt_number);
