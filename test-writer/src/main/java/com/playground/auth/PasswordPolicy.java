package com.playground.auth;

import java.util.ArrayList;
import java.util.List;

public class PasswordPolicy {

    private final int minLength;

    public PasswordPolicy(int minLength) {
        if (minLength < 1) {
            throw new IllegalArgumentException("min length must be at least 1");
        }
        this.minLength = minLength;
    }

    public List<String> violations(String password) {
        List<String> violations = new ArrayList<>();
        if (password == null || password.length() < minLength) {
            violations.add("too short");
            return violations;
        }
        if (password.chars().noneMatch(Character::isUpperCase)) {
            violations.add("missing uppercase letter");
        }
        if (password.chars().noneMatch(Character::isDigit)) {
            violations.add("missing digit");
        }
        if (password.chars().allMatch(Character::isLetterOrDigit)) {
            violations.add("missing symbol");
        }
        return violations;
    }

    public boolean isValid(String password) {
        return violations(password).isEmpty();
    }
}
