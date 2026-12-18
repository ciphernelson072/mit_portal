package com.sis.security;

import com.sis.entity.Role;
import com.sis.entity.RolePermission;
import com.sis.entity.User;
import com.sis.repository.RolePermissionRepository;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

import java.util.Collection;

@Component
public class MfaPolicy {

    private final RolePermissionRepository rolePermissionRepository;

    public MfaPolicy(RolePermissionRepository rolePermissionRepository) {
        this.rolePermissionRepository = rolePermissionRepository;
    }

    public boolean isPrivileged(User user) {
        return isPrivilegedRole(user.getRole()) || user.isMfaReenrollmentRequired();
    }

    public boolean isPrivilegedRole(Role role) {
        if (role == Role.ADMIN || role == Role.SECURITY_ADMIN
                || role == Role.BURSAR || role == Role.ACADEMIC_REGISTRAR
                || role == Role.ADMISSIONS_OFFICER || role == Role.EXAMINATION_OFFICER
                || role == Role.HOD) {
            return true;
        }
        return rolePermissionRepository.findByRole(role).stream()
                .map(RolePermission::getPermission)
                .filter(permission -> Boolean.TRUE.equals(permission.getActive()))
                .anyMatch(permission -> isFinancePermission(permission.getCode()));
    }

    public static boolean hasPrivilegedAuthority(Collection<? extends GrantedAuthority> authorities) {
        return authorities.stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(authority -> "ADMIN".equals(authority)
                        || "SECURITY_ADMIN".equals(authority)
                        || "MFA_REENROLLMENT_REQUIRED".equals(authority)
                        || "BURSAR".equals(authority)
                        || "ACADEMIC_REGISTRAR".equals(authority)
                        || "ADMISSIONS_OFFICER".equals(authority)
                        || "EXAMINATION_OFFICER".equals(authority)
                        || "HOD".equals(authority)
                        || authority.startsWith("PERM_FINANCE_"));
    }

    private static boolean isFinancePermission(String permissionCode) {
        return permissionCode != null && permissionCode.startsWith("FINANCE_");
    }
}
