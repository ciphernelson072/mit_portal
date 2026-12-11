package com.sis.service;

import com.sis.entity.AccountActivationToken;
import com.sis.entity.User;
import com.sis.exception.EmailDeliveryException;
import com.sis.exception.ResourceNotFoundException;
import com.sis.repository.AccountActivationTokenRepository;
import com.sis.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountActivationService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final AccountActivationTokenRepository tokens;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokens;
    private final EmailService emailService;
    private final int expiryHours;

    public AccountActivationService(AccountActivationTokenRepository tokens, UserRepository users,
                                    PasswordEncoder passwordEncoder, RefreshTokenService refreshTokens,
                                    EmailService emailService,
                                    @Value("${app.account-activation-expiry-hours:24}") int expiryHours) {
        this.tokens = tokens;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokens = refreshTokens;
        this.emailService = emailService;
        this.expiryHours = expiryHours;
    }

    @Transactional(noRollbackFor = EmailDeliveryException.class)
    public boolean sendActivation(User user, String accountLabel) {
        if (user == null || user.getId() == null || user.getEmail() == null || user.getEmail().isBlank()) {
            throw new IllegalArgumentException("A persisted account with an email address is required");
        }
        if (expiryHours < 1 || expiryHours > 168) {
            throw new IllegalStateException("Account activation expiry must be between 1 and 168 hours");
        }
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        tokens.deleteByUser_Id(user.getId());
        tokens.save(new AccountActivationToken(user, hash(token),
                LocalDateTime.now().plusHours(expiryHours)));
        emailService.sendAccountActivation(user.getEmail(), user.getUsername(), user.getUserIdentifier(), accountLabel,
                token, expiryHours);
        return true;
    }

    @Transactional
    public void activate(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank() || newPassword == null || newPassword.length() < 12) {
            throw new IllegalArgumentException("A valid activation token and password of at least 12 characters are required");
        }
        AccountActivationToken token = tokens.findByTokenHashForUpdate(hash(rawToken))
                .orElseThrow(() -> new ResourceNotFoundException("Invalid or expired activation link"));
        LocalDateTime now = LocalDateTime.now();
        if (!token.isValid(now)) {
            throw new ResourceNotFoundException("Invalid or expired activation link");
        }
        User user = users.findByIdForUpdate(token.getUser().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found for activation"));
        if (Boolean.TRUE.equals(user.getIsActive()) && user.isEmailVerified()) {
            throw new IllegalStateException("Account is already active");
        }
        token.consume(now);
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setEmailVerified(true);
        user.setIsActive(true);
        user.setPasswordChangeRequired(false);
        user.setCredentialVersion(user.getCredentialVersion() + 1);
        users.save(user);
        tokens.save(token);
        refreshTokens.revokeAllForUser(user.getId());
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (java.security.NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
