package com.sis.controller;

import com.sis.dto.AuthRequest;
import com.sis.dto.AuthResponse;
import com.sis.dto.AccountActivationRequest;
import com.sis.dto.ChangePasswordRequest;
import com.sis.dto.EmailRequest;
import com.sis.dto.EmailVerificationStatusDto;
import com.sis.dto.MfaSetupResponse;
import com.sis.dto.MfaSetupRequest;
import com.sis.dto.MfaDisableRequest;
import com.sis.dto.MfaVerifyRequest;
import com.sis.dto.ResetPasswordRequest;
import com.sis.dto.ResetTokenRequest;
import com.sis.dto.RoleAssignmentDto;
import com.sis.dto.RoleSwitchRequest;
import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.entity.UserRoleAssignment;
import com.sis.exception.EmailDeliveryException;
import com.sis.exception.MfaVerificationRequiredException;
import com.sis.security.JwtAuthenticationFilter;
import com.sis.security.MfaPolicy;
import com.sis.service.JwtService;
import com.sis.service.MfaSecretCipher;
import com.sis.service.MfaRecoveryCodeService;
import com.sis.service.MfaQrCodeService;
import com.sis.service.RefreshTokenService;
import com.sis.service.SchoolService;
import com.sis.service.AuthenticationService;
import com.sis.service.AccountActivationService;
import com.sis.service.UserRoleAssignmentService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.sis.dto.SessionDto;
import com.sis.entity.RefreshToken;
import com.sis.repository.RefreshTokenRepository;
import jakarta.annotation.PostConstruct;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Optional;
import java.util.Map;

/**
 * Authentication Controller - handles login, registration, password reset, email
 * verification, and session refresh/logout.
 * <p>
 * The filter chain permits "/api/auth/**" for login and recovery flows, so
 * account-specific routes must enforce authentication at the method level. In
 * particular, {@link #register} must never let the caller choose their own role.
 * <p>
 * Auth tokens are HttpOnly cookies, not JSON response fields - see
 * {@link #setAuthCookies} and {@link AuthResponse}'s Javadoc for why.
 */
@RestController
@RequestMapping("/api/auth")
@Validated
public class AuthController {

    private static final String REFRESH_TOKEN_COOKIE = "refresh_token";
    private static final Logger logger = LoggerFactory.getLogger(AuthController.class);

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final SchoolService schoolService;
    private final RefreshTokenRepository refreshTokenRepository;
    private final MfaPolicy mfaPolicy;
    private final UserRoleAssignmentService roleAssignments;

    @Value("${app.security.cookie-secure}")
    private boolean cookieSecure;

    @Value("${app.security.cookie-same-site:Strict}")
    private String cookieSameSite;

    @Value("${app.security.mfa.enabled:false}")
    private boolean mfaEnabled;

    @Value("${app.security.mfa.required-for-privileged:false}")
    private boolean mfaRequiredForPrivileged;

    @Value("${app.security.mfa.required-for-all:false}")
    private boolean mfaRequiredForAll;

    @Value("${app.security.mfa.issuer:MIT Portal}")
    private String mfaIssuer;

    @Autowired
    private AuthenticationService authenticationService;

    @Autowired
    private AccountActivationService accountActivationService;

    @Autowired
    private MfaSecretCipher mfaSecretCipher;

    @Autowired
    private MfaRecoveryCodeService mfaRecoveryCodes;

    @Autowired
    private MfaQrCodeService mfaQrCodeService;

    @PostConstruct
    public void validateCookiePolicy() {
        if (!"Strict".equalsIgnoreCase(cookieSameSite)) {
            throw new IllegalStateException(
                    "COOKIE_SAME_SITE must remain Strict while cookie-authenticated requests use Origin validation");
        }
        if (mfaRequiredForPrivileged && !mfaEnabled) {
            throw new IllegalStateException(
                    "MFA_REQUIRED_FOR_PRIVILEGED=true requires MFA_ENABLED=true");
        }
        if (mfaRequiredForAll && !mfaEnabled) {
            throw new IllegalStateException(
                    "MFA_REQUIRED_FOR_ALL=true requires MFA_ENABLED=true");
        }
        cookieSameSite = "Strict";
    }

    public AuthController(AuthenticationManager authenticationManager, JwtService jwtService,
                           RefreshTokenService refreshTokenService, SchoolService schoolService,
                           RefreshTokenRepository refreshTokenRepository, MfaPolicy mfaPolicy,
                           UserRoleAssignmentService roleAssignments) {
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.schoolService = schoolService;
        this.refreshTokenRepository = refreshTokenRepository;
        this.mfaPolicy = mfaPolicy;
        this.roleAssignments = roleAssignments;
    }

    /**
     * User login endpoint. Sets an HttpOnly access-token cookie (short-lived) and an
     * HttpOnly refresh-token cookie (long-lived, revocable server-side); the response
     * body carries only role/username for the UI to key off, never the token itself.
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody AuthRequest request) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword())
            );
            User user = schoolService.getUserByUsername(authentication.getName())
                    .orElseThrow(() -> new IllegalStateException("Authenticated user vanished mid-login"));
            String role = user.getRole().name();
            boolean privilegedMfaRequired = mfaRequiredForPrivileged && mfaPolicy.isPrivileged(user);
            boolean mfaRequired = mfaRequiredForAll
                    || privilegedMfaRequired
                    || Boolean.TRUE.equals(user.getMfaEnabled())
                    || user.isMfaReenrollmentRequired();
            if (mfaRequired && !Boolean.TRUE.equals(user.getMfaEnabled())) {
                int credentialVersion = refreshTokenService.revokeAllSessions(user.getId());
                String enrollmentToken = jwtService.generateMfaEnrollmentToken(
                        user.getUsername(), role, credentialVersion);
                HttpHeaders headers = new HttpHeaders();
                headers.add(HttpHeaders.SET_COOKIE, buildAccessCookie(enrollmentToken).toString());
                headers.add(HttpHeaders.SET_COOKIE,
                        expireCookie(REFRESH_TOKEN_COOKIE, "/api/auth").toString());
                return ResponseEntity.status(HttpStatus.FORBIDDEN).headers(headers).body(Map.of(
                        "message", "MFA enrollment is required before accessing the portal",
                        "mfaEnrollmentRequired", true,
                        "role", role,
                        "username", user.getUsername(),
                        "passwordChangeRequired", user.isPasswordChangeRequired()));
            }

            boolean mfaVerified = false;
            if (Boolean.TRUE.equals(user.getMfaEnabled()) && !mfaEnabled) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body(Map.of("message", "MFA is unavailable; contact support before signing in"));
            }
            if (mfaEnabled && Boolean.TRUE.equals(user.getMfaEnabled())) {
                if (request.getOtp() == null || request.getOtp().isBlank()) {
                    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                            .body(Map.of("message", "MFA verification required", "mfaRequired", true));
                }
                String storedSecret = user.getMfaSecret();
                String secret = mfaSecretCipher.decrypt(storedSecret);
                boolean recoveryCodeAccepted = mfaRecoveryCodes.consume(user, request.getOtp())
                        && !request.getOtp().trim().replace("-", "").matches("\\d{6}");
                if (!verifyTotp(secret, request.getOtp()) && !recoveryCodeAccepted) {
                    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                            .body(Map.of("message", "Invalid MFA code", "mfaRequired", true));
                }
                mfaVerified = true;
                encryptLegacyMfaSecret(user, storedSecret, secret);
            }
            RefreshTokenService.IssuedSession session =
                    refreshTokenService.startSingleSession(user.getId(), mfaVerified);
            role = session.getActiveRoleAssignment().getRole().name();
            String accessToken = jwtService.generateToken(
                    user.getUsername(), role, session.getCredentialVersion(),
                    mfaRequired, mfaVerified, session.getActiveRoleAssignmentId());

            HttpHeaders headers = new HttpHeaders();
            headers.add(HttpHeaders.SET_COOKIE, buildAccessCookie(accessToken).toString());
            headers.add(HttpHeaders.SET_COOKIE, buildRefreshCookie(session.getRefreshToken()).toString());

            return ResponseEntity.ok().headers(headers).body(new AuthResponse(
                    role, user.getUsername(), user.getUserIdentifier(), user.isPasswordChangeRequired(),
                    session.getActiveRoleAssignmentId()));
        } catch (AuthenticationException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }

    /**
     * Exchanges a valid refresh-token cookie for a new access-token cookie, without
     * requiring the user to re-enter credentials. This is what makes a 1-hour access
     * token tolerable UX-wise instead of forcing a re-login every hour.
     */
    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(HttpServletRequest request) {
        String rawRefreshToken = extractCookie(request, REFRESH_TOKEN_COOKIE);
        Optional<RefreshTokenService.Rotation> rotationOpt = refreshTokenService.rotate(rawRefreshToken);
        if (rotationOpt.isEmpty()) {
            return unauthorizedRefresh();
        }

        RefreshTokenService.Rotation rotation = rotationOpt.get();
        User user = rotation.getUser();
        Role activeRole = rotation.getActiveRoleAssignment().getRole();
        boolean privilegedMfaRequired = mfaRequiredForPrivileged && mfaPolicy.isPrivilegedRole(activeRole);
        boolean userMfaRequired = mfaRequiredForAll
                || privilegedMfaRequired
                || Boolean.TRUE.equals(user.getMfaEnabled())
                || user.isMfaReenrollmentRequired();
        if (userMfaRequired && (!Boolean.TRUE.equals(user.getMfaEnabled())
                || !rotation.isMfaVerified())) {
            refreshTokenService.revokeAllForUser(user.getId());
            return unauthorizedRefresh();
        }
        String accessToken = jwtService.generateToken(
                user.getUsername(), activeRole.name(), user.getCredentialVersion(),
                mfaRequiredForAll || privilegedMfaRequired
                        || Boolean.TRUE.equals(user.getMfaEnabled())
                        || user.isMfaReenrollmentRequired(),
                rotation.isMfaVerified(), rotation.getActiveRoleAssignmentId());

        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE, buildAccessCookie(accessToken).toString());
        headers.add(HttpHeaders.SET_COOKIE, buildRefreshCookie(rotation.getRefreshToken()).toString());

        return ResponseEntity.ok().headers(headers).body(new AuthResponse(
                activeRole.name(), user.getUsername(), user.getUserIdentifier(), user.isPasswordChangeRequired(),
                rotation.getActiveRoleAssignmentId()));
    }

    /**
     * Logs out: revokes the refresh token server-side (so it can't be replayed even
     * if it leaked) and clears both cookies by setting them to expire immediately.
     */
    @PostMapping("/activate-account")
    public ResponseEntity<Map<String, String>> activateAccount(
            @Valid @RequestBody AccountActivationRequest request) {
        accountActivationService.activate(request.token(), request.password());
        return ResponseEntity.ok(Map.of("message", "Account activated. You can now sign in."));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String rawRefreshToken = extractCookie(request, REFRESH_TOKEN_COOKIE);
        refreshTokenService.revoke(rawRefreshToken);

        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE, expireCookie(JwtAuthenticationFilter.ACCESS_TOKEN_COOKIE, "/").toString());
        headers.add(HttpHeaders.SET_COOKIE, expireCookie(REFRESH_TOKEN_COOKIE, "/api/auth").toString());

        return ResponseEntity.ok().headers(headers).build();
    }

    @PostMapping("/change-password")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return authenticationService.changePassword(username, request.getCurrentPassword(), request.getNewPassword())
                ? ResponseEntity.ok().build()
                : ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
    }

    @GetMapping("/authorities")
    @PreAuthorize("isAuthenticated()")
    public List<String> authorities() {
        return SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .map(org.springframework.security.core.GrantedAuthority::getAuthority)
                .sorted()
                .toList();
    }

    @GetMapping("/role-assignments")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<RoleAssignmentDto>> roleAssignments() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username)
                .map(user -> ResponseEntity.ok(roleAssignments.activeAssignments(user.getId()).stream()
                        .map(RoleAssignmentDto::from)
                        .toList()))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/switch-role")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> switchRole(@Valid @RequestBody RoleSwitchRequest request,
                                        HttpServletRequest servletRequest) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = schoolService.getUserByUsername(username).orElse(null);
        if (user == null) {
            return ResponseEntity.notFound().build();
        }
        UserRoleAssignment assignment;
        try {
            assignment = roleAssignments.requireActiveAssignment(user.getId(), request.roleAssignmentId());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "The selected role assignment is not available"));
        }

        Role activeRole = assignment.getRole();
        boolean privilegedMfaRequired = mfaRequiredForPrivileged && mfaPolicy.isPrivilegedRole(activeRole);
        boolean mfaRequired = mfaRequiredForAll || privilegedMfaRequired
                || Boolean.TRUE.equals(user.getMfaEnabled())
                || user.isMfaReenrollmentRequired();
        if (Boolean.TRUE.equals(user.getMfaEnabled()) && !mfaEnabled) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", "MFA is unavailable; contact support before switching roles"));
        }
        if (mfaRequired && !Boolean.TRUE.equals(user.getMfaEnabled())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "message", "MFA enrollment is required before switching to this role",
                    "mfaEnrollmentRequired", true));
        }

        String rawRefreshToken = extractCookie(servletRequest, REFRESH_TOKEN_COOKIE);
        RefreshTokenService.IssuedSession session;
        try {
            session = refreshTokenService.switchActiveRole(
                    user.getId(), assignment.getId(), rawRefreshToken, mfaRequired);
        } catch (MfaVerificationRequiredException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "message", ex.getMessage(),
                    "mfaVerificationRequired", true));
        } catch (IllegalArgumentException ex) {
            return unauthorizedRefresh();
        }

        String accessToken = jwtService.generateToken(
                user.getUsername(), activeRole.name(), session.getCredentialVersion(),
                mfaRequired, Boolean.TRUE.equals(user.getMfaEnabled()),
                session.getActiveRoleAssignmentId());
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE, buildAccessCookie(accessToken).toString());
        headers.add(HttpHeaders.SET_COOKIE, buildRefreshCookie(session.getRefreshToken()).toString());
        return ResponseEntity.ok().headers(headers).body(new AuthResponse(
                activeRole.name(), user.getUsername(), user.getUserIdentifier(), user.isPasswordChangeRequired(),
                session.getActiveRoleAssignmentId()));
    }

    @GetMapping("/mfa/status")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Boolean> mfaStatus() {
        if (!mfaEnabled) return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username).map(user -> ResponseEntity.ok(Boolean.TRUE.equals(user.getMfaEnabled())))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/mfa/setup")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<MfaSetupResponse> setupMfa(@Valid @RequestBody MfaSetupRequest request) {
        if (!mfaEnabled) return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!verifyCurrentPassword(username, request.getCurrentPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return schoolService.getUserByUsername(username).map(user -> {
            if (Boolean.TRUE.equals(user.getMfaEnabled())) {
                return ResponseEntity.status(HttpStatus.CONFLICT).<MfaSetupResponse>build();
            }
            String secret = generateTotpSecret();
            String otpUri = buildOtpauthUri(username, secret);
            String qrCodeDataUri = mfaQrCodeService.generateDataUri(otpUri);
            user.setMfaSecret(mfaSecretCipher.encrypt(secret));
            schoolService.saveUser(user);
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.noStore())
                    .body(new MfaSetupResponse(secret, otpUri, qrCodeDataUri));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/mfa/verify")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> verifyMfa(@Valid @RequestBody MfaVerifyRequest request) {
        if (!mfaEnabled) return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!verifyCurrentPassword(username, request.getCurrentPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return schoolService.getUserByUsername(username).map(user -> {
            String storedSecret = user.getMfaSecret();
            if (storedSecret == null || storedSecret.isBlank()) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("message", "Set up an authenticator before verifying a code."));
            }
            String secret = mfaSecretCipher.decrypt(storedSecret);
            if (!verifyTotp(secret, request.getOtp())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).<MfaSetupResponse>build();
            }
            encryptLegacyMfaSecret(user, storedSecret, secret);
            user.setMfaEnabled(true);
            user.setMfaReenrollmentRequired(false);
            List<String> recoveryCodes = mfaRecoveryCodes.replaceCodes(user);
            revokeSessionsAfterMfaChange(user);
            schoolService.saveUser(user);
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.noStore())
                    .body(new MfaSetupResponse(secret, buildOtpauthUri(username, secret), recoveryCodes));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/mfa/disable")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> disableMfa(@Valid @RequestBody MfaDisableRequest request) {
        if (!mfaEnabled) return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!verifyCurrentPassword(username, request.getCurrentPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return schoolService.getUserByUsername(username).map(user -> {
            if (mfaRequiredForAll
                    || (mfaRequiredForPrivileged && mfaPolicy.isPrivileged(user))
                    || user.isMfaReenrollmentRequired()) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).<Void>build();
            }
            if (Boolean.TRUE.equals(user.getMfaEnabled())
                    && !verifyTotp(mfaSecretCipher.decrypt(user.getMfaSecret()), request.getOtp())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).<Void>build();
            }
            user.setMfaEnabled(false);
            user.setMfaSecret(null);
            user.setMfaReenrollmentRequired(false);
            mfaRecoveryCodes.revokeCodes(user);
            revokeSessionsAfterMfaChange(user);
            schoolService.saveUser(user);
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/sessions/revoke-all")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> revokeAllSessions() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username).map(user -> {
            refreshTokenService.revokeAllSessions(user.getId());
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/sessions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<SessionDto>> sessions() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username)
                .map(user -> ResponseEntity.ok(refreshTokenRepository.findByUserIdOrderByExpiryDateDesc(user.getId()).stream()
                        .filter(RefreshToken::isValid)
                        .map(token -> new SessionDto(token.getId(), token.getExpiryDate(), true))
                        .toList()))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/sessions/{sessionId}/revoke")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> revokeSession(@PathVariable Long sessionId) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return schoolService.getUserByUsername(username)
                .flatMap(user -> refreshTokenRepository.findById(sessionId)
                        .filter(token -> token.getUser().getId().equals(user.getId()))
                        .map(token -> {
                            refreshTokenService.revokeSession(user.getId(), token.getId());
                            return ResponseEntity.ok().<Void>build();
                        }))
                .orElse(ResponseEntity.notFound().build());
    }

    private ResponseCookie buildAccessCookie(String token) {
        return ResponseCookie.from(JwtAuthenticationFilter.ACCESS_TOKEN_COOKIE, token)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/")
                .maxAge(java.time.Duration.ofHours(1))
                .build();
    }

    private ResponseCookie buildRefreshCookie(String token) {
        return ResponseCookie.from(REFRESH_TOKEN_COOKIE, token)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                // Scoped to the refresh endpoint only - this cookie never needs to be
                // sent on ordinary API calls, only when actually refreshing.
                .path("/api/auth")
                .maxAge(java.time.Duration.ofDays(7))
                .build();
    }

    private ResponseCookie expireCookie(String name, String path) {
        return ResponseCookie.from(name, "")
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path(path)
                .maxAge(0)
                .build();
    }

    private ResponseEntity<AuthResponse> unauthorizedRefresh() {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE,
                expireCookie(JwtAuthenticationFilter.ACCESS_TOKEN_COOKIE, "/").toString());
        headers.add(HttpHeaders.SET_COOKIE, expireCookie(REFRESH_TOKEN_COOKIE, "/api/auth").toString());
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).headers(headers).build();
    }

    private String extractCookie(HttpServletRequest request, String name) {
        if (request.getCookies() == null) return null;
        for (var cookie : request.getCookies()) {
            if (name.equals(cookie.getName())) return cookie.getValue();
        }
        return null;
    }

    private boolean verifyTotp(String secret, String otp) {
        if (secret == null || secret.isBlank() || otp == null || otp.isBlank()) {
            return false;
        }
        String candidate = otp.replace(" ", "");
        if (!candidate.matches("[0-9]{6}")) {
            return false;
        }
        long timeStep = Instant.now().getEpochSecond() / 30L;
        for (long offset = -1; offset <= 1; offset++) {
            String expected;
            try {
                expected = generateTotp(secret, timeStep + offset);
            } catch (IllegalArgumentException ex) {
                return false;
            }
            if (java.security.MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.US_ASCII),
                    candidate.getBytes(StandardCharsets.US_ASCII))) {
                return true;
            }
        }
        return false;
    }

    private String generateTotpSecret() {
        byte[] bytes = new byte[20];
        new SecureRandom().nextBytes(bytes);
        return encodeBase32(bytes);
    }

    private String encodeBase32(byte[] bytes) {
        final String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        StringBuilder encoded = new StringBuilder((bytes.length * 8 + 4) / 5);
        int bitBuffer = 0;
        int bitCount = 0;
        for (byte value : bytes) {
            bitBuffer = (bitBuffer << 8) | (value & 0xFF);
            bitCount += 8;
            while (bitCount >= 5) {
                bitCount -= 5;
                encoded.append(alphabet.charAt((bitBuffer >> bitCount) & 0x1F));
            }
        }
        if (bitCount > 0) {
            encoded.append(alphabet.charAt((bitBuffer << (5 - bitCount)) & 0x1F));
        }
        return encoded.toString();
    }

    private void encryptLegacyMfaSecret(User user, String storedSecret, String plaintextSecret) {
        if (storedSecret != null && !mfaSecretCipher.isEncrypted(storedSecret)) {
            user.setMfaSecret(mfaSecretCipher.encrypt(plaintextSecret));
            schoolService.saveUser(user);
        }
    }

    private boolean verifyCurrentPassword(String username, String password) {
        if (password == null || password.isBlank()) {
            return false;
        }
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(username, password));
            return true;
        } catch (AuthenticationException ex) {
            return false;
        }
    }

    private void revokeSessionsAfterMfaChange(User user) {
        user.setCredentialVersion(refreshTokenService.revokeAllSessions(user.getId()));
    }

    private String buildOtpauthUri(String username, String secret) {
        String label = java.net.URLEncoder.encode(username, StandardCharsets.UTF_8);
        String issuer = java.net.URLEncoder.encode(mfaIssuer, StandardCharsets.UTF_8);
        return "otpauth://totp/" + issuer + ":" + label + "?secret=" + secret + "&issuer=" + issuer;
    }

    private String generateTotp(String secret, long timeStep) {
        byte[] key = decodeBase32(secret);
        byte[] counter = new byte[8];
        long value = timeStep;
        for (int i = 7; i >= 0; i--) {
            counter[i] = (byte) (value & 0xFFL);
            value >>= 8;
        }

        try {
            javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA1");
            mac.init(new javax.crypto.spec.SecretKeySpec(key, "HmacSHA1"));
            byte[] hash = mac.doFinal(counter);
            int offset = hash[hash.length - 1] & 0x0F;
            int binary = ((hash[offset] & 0x7F) << 24)
                    | ((hash[offset + 1] & 0xFF) << 16)
                    | ((hash[offset + 2] & 0xFF) << 8)
                    | (hash[offset + 3] & 0xFF);
            int otp = binary % 1_000_000;
            return String.format("%06d", otp);
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("Unable to generate TOTP code", e);
        }
    }

    private byte[] decodeBase32(String input) {
        String normalized = input.replace(" ", "").replace("-", "").toUpperCase();
        int bitCount = 0;
        int bitBuffer = 0;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        for (char ch : normalized.toCharArray()) {
            int value = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch);
            if (value < 0) {
                throw new IllegalArgumentException("Invalid base32 secret");
            }
            bitBuffer = (bitBuffer << 5) | value;
            bitCount += 5;
            while (bitCount >= 8) {
                bitCount -= 8;
                out.write((bitBuffer >> bitCount) & 0xFF);
            }
        }
        return out.toByteArray();
    }

    /**
     * Public self-registration endpoint. Always creates a STUDENT account.
     * <p>
     * SECURITY: this used to accept a {@code Role} as a request parameter chosen by the
     * caller, with no restriction at all - since /api/auth/** is public, any anonymous
     * client could POST {@code /api/auth/register?role=ADMIN} and hand themselves
     * administrator access. ADMIN and TEACHER accounts must only ever be created by an
     * authenticated admin via {@code POST /api/admin/users}, which is protected by
     * {@code @PreAuthorize("hasAuthority('ADMIN')")}.
     */
    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody AuthRequest request) {
        if (schoolService.createUser(request.getUsername(), request.getPassword(), Role.STUDENT).isEmpty()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body("Username already exists");
        }
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<String> requestPasswordReset(@Valid @RequestBody EmailRequest request) {
        attemptRecoveryEmail(() -> authenticationService.requestPasswordReset(request.getEmail()),
                "password reset");
        return ResponseEntity.ok("If the email is registered, password reset instructions will be sent.");
    }

    @PostMapping("/validate-reset-token")
    public ResponseEntity<Boolean> validateResetToken(@Valid @RequestBody ResetTokenRequest request) {
        boolean isValid = authenticationService.validatePasswordResetToken(request.getToken());
        return ResponseEntity.ok(isValid);
    }

    @PostMapping("/reset-password")
    public ResponseEntity<String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authenticationService.resetPassword(request.getToken(), request.getNewPassword());
        return ResponseEntity.ok("Password reset successful. Please log in with your new password.");
    }

    @PostMapping("/verify-email")
    public ResponseEntity<String> verifyEmail(@Valid @RequestBody ResetTokenRequest request) {
        authenticationService.confirmEmail(request.getToken());
        return ResponseEntity.ok("Email verified successfully");
    }

    @GetMapping("/email-status")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<EmailVerificationStatusDto> emailVerificationStatus() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = schoolService.getUserByUsername(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated account could not be loaded"));
        return ResponseEntity.ok(authenticationService.getEmailVerificationStatus(user));
    }

    @PostMapping("/validate-email-token")
    public ResponseEntity<Boolean> validateEmailToken(@Valid @RequestBody ResetTokenRequest request) {
        boolean isValid = authenticationService.validateEmailVerificationToken(request.getToken());
        return ResponseEntity.ok(isValid);
    }

    @PostMapping("/resend-password-reset")
    public ResponseEntity<String> resendPasswordReset(@Valid @RequestBody EmailRequest request) {
        attemptRecoveryEmail(() -> authenticationService.resendPasswordResetEmail(request.getEmail()),
                "password reset resend");
        return ResponseEntity.ok("If the email is registered, password reset instructions will be sent.");
    }

    @PostMapping("/resend-email-verification")
    public ResponseEntity<String> resendEmailVerification(@Valid @RequestBody EmailRequest request) {
        attemptRecoveryEmail(() -> authenticationService.resendEmailVerification(request.getEmail()),
                "email verification resend");
        return ResponseEntity.ok("If the account exists, a verification email has been sent.");
    }

    private void attemptRecoveryEmail(Runnable request, String operation) {
        try {
            request.run();
        } catch (EmailDeliveryException ignored) {
            // A provider failure must not make registered accounts distinguishable.
            logger.warn("{} email delivery failed; returning the generic recovery response", operation);
        }
    }
}
