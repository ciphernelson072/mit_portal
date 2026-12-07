package com.sis.security;

import com.sis.entity.Role;

import java.util.Collection;

public final class RoleSeparationPolicy {

    private RoleSeparationPolicy() {
    }

    public static boolean conflictsWithAdmin(Role primaryRole, Collection<Role> activeRoles) {
        boolean hasAdminRole = primaryRole == Role.ADMIN || activeRoles.contains(Role.ADMIN);
        boolean hasOtherRole = isOtherRole(primaryRole)
                || activeRoles.stream().anyMatch(RoleSeparationPolicy::isOtherRole);
        return hasAdminRole && hasOtherRole;
    }

    private static boolean isOtherRole(Role role) {
        return role != null && role != Role.ADMIN;
    }
}
