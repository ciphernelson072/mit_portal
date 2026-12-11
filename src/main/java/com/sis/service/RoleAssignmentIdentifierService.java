package com.sis.service;

import com.sis.entity.UserRoleAssignment;
import com.sis.repository.DepartmentRepository;
import java.util.Locale;
import org.springframework.stereotype.Service;

@Service
public class RoleAssignmentIdentifierService {

    private final HumanIdentifierService identifiers;
    private final DepartmentRepository departments;

    public RoleAssignmentIdentifierService(HumanIdentifierService identifiers,
                                           DepartmentRepository departments) {
        this.identifiers = identifiers;
        this.departments = departments;
    }

    public void assign(UserRoleAssignment assignment) {
        if (assignment.getAssignmentIdentifier() != null
                && !assignment.getAssignmentIdentifier().isBlank()) {
            return;
        }
        String scope = assignment.getScopeType() == null
                ? "" : assignment.getScopeType().trim().toUpperCase(Locale.ROOT);
        String unitCode = switch (scope) {
            case "GLOBAL" -> "HQ";
            case "ADMISSIONS" -> "ADM";
            case "DEPARTMENT" -> departments.findById(assignment.getScopeId())
                    .orElseThrow(() -> new IllegalArgumentException("Role assignment department not found"))
                    .getCode();
            default -> throw new IllegalArgumentException(
                    "Unsupported role assignment scope for identifier generation: " + scope);
        };
        assignment.setAssignmentIdentifier(identifiers.nextRoleAssignmentNumber(
                assignment.getRole(), unitCode, identifiers.currentYear()));
    }
}
