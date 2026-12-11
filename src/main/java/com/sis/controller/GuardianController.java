package com.sis.controller;

import com.sis.entity.User;
import com.sis.repository.GuardianProfileRepository;
import com.sis.repository.GuardianStudentLinkRepository;
import com.sis.repository.UserRepository;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/guardian")
@PreAuthorize("hasAuthority('GUARDIAN')")
public class GuardianController {

    private final UserRepository users;
    private final GuardianProfileRepository guardians;
    private final GuardianStudentLinkRepository links;

    public GuardianController(UserRepository users, GuardianProfileRepository guardians,
                              GuardianStudentLinkRepository links) {
        this.users = users;
        this.guardians = guardians;
        this.links = links;
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        User user = currentUser();
        var profile = guardians.findByUserId(user.getId())
                .orElseThrow(() -> new IllegalStateException("Guardian profile was not found"));
        List<Map<String, Object>> relationships = links.findByGuardian_IdOrderByCreatedAtDesc(profile.getId())
                .stream()
                .map(link -> Map.<String, Object>of(
                        "status", link.getStatus(),
                        "relationshipType", link.getRelationshipType(),
                        "createdAt", link.getCreatedAt()))
                .toList();
        return Map.of(
                "userIdentifier", user.getUserIdentifier(),
                "username", user.getUsername(),
                "fullName", profile.getFullName(),
                "relationships", relationships,
                "academicAndFinancialAccessEnabled", false);
    }

    private User currentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated guardian account was not found"));
    }
}
