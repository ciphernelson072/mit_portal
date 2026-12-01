package com.sis.security;

import com.sis.entity.Student;
import com.sis.repository.CourseRegistrationRepository;
import com.sis.repository.CourseRepository;
import com.sis.repository.StudentRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StudentAccessServiceTest {
    private final StudentRepository students = mock(StudentRepository.class);
    private final CourseRepository courses = mock(CourseRepository.class);
    private final CourseRegistrationRepository registrations = mock(CourseRegistrationRepository.class);
    private final StudentAccessService service = new StudentAccessService(students, courses, registrations);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void systemAdministratorDoesNotInheritStudentDataAccess() {
        authenticate("admin", "ADMIN");

        assertFalse(service.isOwnStudent(42L));
        assertFalse(service.isEnrolledInCourse(10L));
    }

    @Test
    void studentCanAccessTheirOwnAndEnrolledRecords() {
        Student student = mock(Student.class);
        when(student.getId()).thenReturn(42L);
        when(students.findByUserUsername("student")).thenReturn(Optional.of(student));
        when(courses.existsEnrolledStudent(10L, 42L)).thenReturn(true);
        authenticate("student", "STUDENT");

        assertTrue(service.isOwnStudent(42L));
        assertFalse(service.isOwnStudent(43L));
        assertTrue(service.isEnrolledInCourse(10L));
    }

    private void authenticate(String username, String authority) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a",
                        AuthorityUtils.createAuthorityList(authority)));
    }
}
