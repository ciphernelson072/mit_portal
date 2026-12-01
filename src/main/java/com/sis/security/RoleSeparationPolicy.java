package com.sis.security;

import com.sis.entity.Role;

import java.util.Collection;

public final class RoleSeparationPolicy {

    private RoleSeparationPolicy() {
    }

    public static boolean conflictsWithAdmin(Role primaryRole, Collection<Role> activeRoles) {
        boolean hasAdminRole = primaryRole == Role.ADMIN || activeRoles.contains(Role.ADMIN);
        boolean hasDecisionRole = isDecisionRole(primaryRole)
                || activeRoles.stream().anyMatch(RoleSeparationPolicy::isDecisionRole);
        return hasAdminRole && hasDecisionRole;
    }

    private static boolean isDecisionRole(Role role) {
        return role != null && role != Role.ADMIN && role != Role.STUDENT;
    }
}
