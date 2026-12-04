package com.sis.security;

import com.sis.service.CustomUserDetailsService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.builders.AuthenticationManagerBuilder;
import org.springframework.http.HttpMethod;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.Cookie;
import java.util.Arrays;
import java.util.Set;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Central security configuration: authentication (JWT, stateless), password hashing
 * (BCrypt), CORS, and request-level access controls for the application's role assignments.
 * <p>
 * Coarse, path-based role rules live here as defense-in-depth; the authoritative,
 * fine-grained checks are the {@code @PreAuthorize} annotations on each controller
 * (e.g. self-service ownership checks via {@link StudentAccessService} /
 * {@link TeacherAccessService}). If a controller's annotations are ever accidentally
 * loosened or removed, these path rules still stop a STUDENT token from reaching
 * {@code /api/admin/**}.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private static final RequestMatcher COOKIE_AUTH_CSRF_MATCHER = request -> {
        String method = request.getMethod();
        if ("GET".equalsIgnoreCase(method) || "HEAD".equalsIgnoreCase(method)
                || "TRACE".equalsIgnoreCase(method) || "OPTIONS".equalsIgnoreCase(method)) {
            return false;
        }
        Cookie[] cookies = request.getCookies();
        boolean hasAuthCookie = cookies != null && Arrays.stream(cookies).anyMatch(cookie ->
                JwtAuthenticationFilter.ACCESS_TOKEN_COOKIE.equals(cookie.getName())
                        || "refresh_token".equals(cookie.getName()));
        String authorization = request.getHeader("Authorization");
        boolean bearerOnly = authorization != null
                && authorization.regionMatches(true, 0, "Bearer ", 0, "Bearer ".length())
                && !hasAuthCookie;
        return !bearerOnly;
    };

    private final CustomUserDetailsService userDetailsService;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitFilter rateLimitFilter;
    private final OriginValidationFilter originValidationFilter;

    public SecurityConfig(CustomUserDetailsService userDetailsService, JwtAuthenticationFilter jwtAuthenticationFilter,
                           RateLimitFilter rateLimitFilter,
                           @Value("${cors.allowed-origins}") String[] allowedOrigins) {
        this.userDetailsService = userDetailsService;
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.rateLimitFilter = rateLimitFilter;
        this.originValidationFilter = new OriginValidationFilter(Set.copyOf(Arrays.asList(allowedOrigins)));
    }

        private static AuthorizationManager<RequestAuthorizationContext> hasExactAuthority(String authority) {
            return (authentication, context) -> {
                Authentication current = authentication.get();
                return new AuthorizationDecision(current != null && current.isAuthenticated()
                        && current.getAuthorities().stream()
                                .anyMatch(granted -> authority.equals(granted.getAuthority())));
            };
        }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        CookieCsrfTokenRepository csrfTokenRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfTokenRepository.setCookiePath("/");
        http
                // Browser requests authenticated by ambient JWT cookies must prove
                // possession of a same-origin CSRF token. Bearer-only API clients
                // remain stateless and do not need a CSRF token.
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokenRepository)
                        .requireCsrfProtectionMatcher(COOKIE_AUTH_CSRF_MATCHER))
                .cors(cors -> {}) // delegates to config.WebConfig's CorsConfigurationSource
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> headers
                        // Inline scripts, event handlers, and styles are externalized so the
                        // policy can reject all inline code and style injection.
                        .contentSecurityPolicy(csp -> csp.policyDirectives(
                                "default-src 'self'; "
                                        + "script-src 'self' https://challenges.cloudflare.com; "
                                        + "script-src-elem 'self' https://challenges.cloudflare.com; "
                                        + "script-src-attr 'none'; "
                                        + "style-src 'self'; "
                                        + "style-src-elem 'self'; "
                                        + "style-src-attr 'none'; "
                                        + "img-src 'self' data:; "
                                        + "font-src 'self'; "
                                        + "connect-src 'self' https://challenges.cloudflare.com; "
                                        + "frame-src 'self' https://challenges.cloudflare.com; "
                                        + "frame-ancestors 'none'; "
                                        + "base-uri 'self'; "
                                        + "form-action 'self'; "
                                        + "object-src 'none'"
                        ))
                        .frameOptions(frame -> frame.deny())
                )
                .authorizeHttpRequests(auth -> auth
                        // Public pages and APIs only. Dashboard shells are intentionally not
                        // globally open, so the server enforces the role gate before the UI
                        // renders. Active role assignments are independent; no hierarchy
                        // grants one institutional role another role's authorities.
                        .requestMatchers(
                                "/api/auth/**",
                                "/api/public/**",
                                "/error",
                                "/api/v1/health",
                                "/api/v1/openapi",
                                "/actuator/health", "/actuator/health/**",
                                "/", "/home.html", "/index.html", "/portal-login.html", "/admissions.html",
                                "/admin-login.html", "/course-catalog.html",
                                "/force-password-change.html",
                                "/terms.html", "/privacy.html", "/support.html",
                                "/reset-password.html", "/verify-email.html",
                                "/unauthorized.html",
                                "/robots.txt", "/sitemap.xml",
                                "/public/**",
                                "/manifest.json", "/service-worker.js",
                                "/css/**", "/js/**", "/icons/**", "/favicon.ico"
                        ).permitAll()
                        // Coarse role gates, kept in sync with (not a replacement for) each
                        // controller's own @PreAuthorize.
                        .requestMatchers("/api/admin/exam-permits/**")
                        .hasAnyAuthority("EXAMINATION_OFFICER", "PERM_EXAM_PERMIT_MANAGE")
                        .requestMatchers("/api/admin/grades/**")
                        .hasAnyAuthority("HOD", "PERM_GRADE_APPROVAL", "PERM_GRADE_APPROVAL_MANAGE")
                        .requestMatchers("/api/admin/email/**")
                        .hasAnyAuthority("ADMIN", "PERM_EMAIL_CAMPAIGN_MANAGE")
                        .requestMatchers("/api/admin/users", "/api/admin/users/**")
                        .hasAuthority("ADMIN")
                        .requestMatchers("/api/admin/fees", "/api/admin/fees/**")
                        .hasAnyAuthority("BURSAR", "PERM_FINANCE_FEE_MANAGE")
                        .requestMatchers("/api/admin/institution/**")
                        .hasAnyAuthority("ACADEMIC_REGISTRAR", "HOD", "PERM_ACADEMIC_OPS_MANAGE",
                                "PERM_REGISTRATION_MANAGE")
                        .requestMatchers("/api/admin/admissions/**")
                        .hasAnyAuthority("ADMISSIONS_OFFICER", "PERM_ADMISSIONS_REVIEW")
                        .requestMatchers(HttpMethod.POST, "/api/admin/students/admit")
                        .hasAnyAuthority("ADMISSIONS_OFFICER", "PERM_ADMISSIONS_REVIEW")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/admin/students/*/programs/*/semester")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.POST,
                                "/api/admin/students/*/transfer",
                                "/api/admin/students/*/status",
                                "/api/admin/students/*/calculate-cgpa")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.PUT, "/api/admin/students/*")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.DELETE, "/api/admin/students/*")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.POST, "/api/admin/students/*/restore")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.POST, "/api/admin/teachers/hire")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.PUT, "/api/admin/teachers/*")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.DELETE, "/api/admin/teachers/*")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.POST, "/api/admin/teachers/*/restore")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.GET,
                                "/api/admin/students", "/api/admin/students/**",
                                "/api/admin/teachers", "/api/admin/teachers/**")
                        .hasAnyAuthority("ADMIN", "ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.POST,
                                "/api/admin/course-categories", "/api/admin/course-categories/**",
                                "/api/admin/courses", "/api/admin/courses/**",
                                "/api/admin/course-units", "/api/admin/course-units/**")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.PUT,
                                "/api/admin/course-categories/**",
                                "/api/admin/courses/**",
                                "/api/admin/course-units/**")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers(HttpMethod.DELETE, "/api/admin/course-categories/**")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers("/api/admin/scholarships/**")
                        .hasAuthority("BURSAR")
                        .requestMatchers("/api/admin/courses/*/assessment-components")
                        .hasAuthority("ACADEMIC_REGISTRAR")
                        .requestMatchers("/api/admin/system/**")
                        .hasAnyAuthority("ADMIN", "PERM_PORTAL_SETTINGS_MANAGE")
                        .requestMatchers("/api/admin/**").hasAuthority("ADMIN")
                        .requestMatchers("/api/teacher/**")
                        .hasAnyAuthority("TEACHER", "HOD", "PERM_ACADEMIC_OPS_MANAGE")
                        .requestMatchers("/api/student/requests/admin/**")
                        .hasAnyAuthority("ADMIN", "PERM_SERVICE_REQUEST_MANAGE")
                        .requestMatchers("/api/student/requests/**").hasAnyAuthority("STUDENT", "TEACHER")
                        .requestMatchers("/api/student/**").hasAuthority("STUDENT")
                        .requestMatchers("/api/files/admin/list", "/api/files/delete")
                        .hasAnyAuthority("ADMIN", "PERM_PORTAL_SETTINGS_MANAGE")
                        .requestMatchers("/api/files/**").hasAnyAuthority("ADMIN", "STUDENT", "TEACHER", "PERM_PORTAL_SETTINGS_MANAGE")
                        .requestMatchers("/account-security.html").hasAnyAuthority(
                                "ADMIN", "TEACHER", "STUDENT", "ACADEMIC_REGISTRAR", "BURSAR", "HOD",
                                "ADMISSIONS_OFFICER", "EXAMINATION_OFFICER",
                                "MFA_ENROLLMENT", "PASSWORD_CHANGE_REQUIRED")
                        .requestMatchers("/dashboard.html").access(hasExactAuthority("STUDENT"))
                        .requestMatchers("/academics.html", "/attendance.html", "/finance.html", "/campus-support.html", "/profile.html")
                        .access(hasExactAuthority("STUDENT"))
                        .requestMatchers(
                                "/announcements.html", "/documents.html", "/hostel.html", "/library.html",
                                "/notifications.html", "/research.html", "/scholarships.html",
                                "/support-tickets.html")
                        .access(hasExactAuthority("STUDENT"))
                        .requestMatchers("/admin-dashboard.html").hasAuthority("ADMIN")
                        .requestMatchers("/teacher-dashboard.html").hasAuthority("TEACHER")
                        .requestMatchers("/operations.html").hasAnyAuthority(
                                "ADMIN", "TEACHER", "STUDENT", "ACADEMIC_REGISTRAR", "BURSAR", "HOD",
                                "ADMISSIONS_OFFICER", "EXAMINATION_OFFICER")
                        .requestMatchers("/file-management.html").hasAnyAuthority("ADMIN", "PERM_PORTAL_SETTINGS_MANAGE")
                        .anyRequest().authenticated()
                )
                .exceptionHandling(ex -> ex
                                                .authenticationEntryPoint((request, response, authException) -> {
                                                        if (request.getRequestURI().endsWith(".html")) {
                                                                response.sendRedirect("/unauthorized.html?reason=login");
                                                        } else {
                                                                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Authentication required");
                                                        }
                                                })
                                                .accessDeniedHandler((request, response, accessDeniedException) -> {
                                                        if (request.getRequestURI().endsWith(".html")) {
                                                                response.sendRedirect("/unauthorized.html?reason=role");
                                                        } else {
                                                                response.sendError(HttpServletResponse.SC_FORBIDDEN, "Access denied");
                                                        }
                                                })
                )
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(originValidationFilter, RateLimitFilter.class)
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(HttpSecurity http) throws Exception {
        AuthenticationManagerBuilder authenticationManagerBuilder =
                http.getSharedObject(AuthenticationManagerBuilder.class);
        authenticationManagerBuilder.userDetailsService(userDetailsService)
                .passwordEncoder(passwordEncoder());
        return authenticationManagerBuilder.build();
    }
}
