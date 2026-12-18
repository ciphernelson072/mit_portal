package com.sis.security;

import com.sis.entity.Role;

import java.util.Collection;

public final class RoleSeparationPolicy {

    private RoleSeparationPolicy() {
    }

    public static boolean conflictsWithAdmin(Role primaryRole, Collection<Role> activeRoles) {
        boolean hasAdminRole = hasRole(primaryRole, activeRoles, Role.ADMIN);
        boolean hasSecurityAdminRole = hasRole(primaryRole, activeRoles, Role.SECURITY_ADMIN);
        boolean hasOperationalRole = isOperationalRole(primaryRole)
                || activeRoles.stream().anyMatch(RoleSeparationPolicy::isOperationalRole);
        return hasOperationalRole && (hasAdminRole || hasSecurityAdminRole)
                || hasAdminRole && hasSecurityAdminRole;
    }

    private static boolean hasRole(Role primaryRole, Collection<Role> activeRoles, Role role) {
        return primaryRole == role || activeRoles.contains(role);
    }

    private static boolean isOperationalRole(Role role) {
        return role != null && role != Role.ADMIN && role != Role.SECURITY_ADMIN;
    }
}
