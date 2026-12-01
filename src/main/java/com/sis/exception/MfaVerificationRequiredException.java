package com.sis.exception;

public class MfaVerificationRequiredException extends RuntimeException {
    public MfaVerificationRequiredException() {
        super("MFA verification is required for this role");
    }
}
