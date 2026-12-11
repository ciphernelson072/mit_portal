package com.sis.dto;

import java.util.Set;

public class TeacherProfileDto {
    private Long id;
    private String username;
    private String userIdentifier;
    private String fullName;
    private String profileImagePath;
    private Long departmentId;
    private String departmentName;
    private Set<String> courses;

    public TeacherProfileDto() {
    }

    public TeacherProfileDto(Long id, String username, String fullName, String profileImagePath, Set<String> courses) {
        this.id = id;
        this.username = username;
        this.fullName = fullName;
        this.profileImagePath = profileImagePath;
        this.courses = courses;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getUserIdentifier() { return userIdentifier; }
    public void setUserIdentifier(String userIdentifier) { this.userIdentifier = userIdentifier; }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getProfileImagePath() {
        return profileImagePath;
    }

    public void setProfileImagePath(String profileImagePath) {
        this.profileImagePath = profileImagePath;
    }

    public Long getDepartmentId() {
        return departmentId;
    }

    public void setDepartmentId(Long departmentId) {
        this.departmentId = departmentId;
    }

    public String getDepartmentName() {
        return departmentName;
    }

    public void setDepartmentName(String departmentName) {
        this.departmentName = departmentName;
    }

    public Set<String> getCourses() {
        return courses;
    }

    public void setCourses(Set<String> courses) {
        this.courses = courses;
    }
}