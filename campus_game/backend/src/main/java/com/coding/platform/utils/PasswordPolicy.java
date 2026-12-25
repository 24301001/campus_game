package com.coding.platform.utils;

import com.coding.platform.exception.BusinessException;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

public final class PasswordPolicy {

    private static final Pattern LOWER = Pattern.compile("[a-z]");
    private static final Pattern UPPER = Pattern.compile("[A-Z]");
    private static final Pattern DIGIT = Pattern.compile("\\d");
    private static final Pattern SYMBOL = Pattern.compile("[^A-Za-z0-9]");
    private static final Set<String> COMMON = new HashSet<>(Arrays.asList(
            "12345678", "123456789", "password", "password1",
            "qwerty123", "abc12345", "admin123", "11111111"));

    private PasswordPolicy() {
    }

    public static void validate(String username, String password) {
        if (password == null || password.length() < 8 || password.length() > 64) {
            throw new BusinessException(400, "密码长度须为 8-64 位");
        }
        int classes = 0;
        if (LOWER.matcher(password).find()) {
            classes++;
        }
        if (UPPER.matcher(password).find()) {
            classes++;
        }
        if (DIGIT.matcher(password).find()) {
            classes++;
        }
        if (SYMBOL.matcher(password).find()) {
            classes++;
        }
        if (classes < 3) {
            throw new BusinessException(400, "密码须包含大写字母、小写字母、数字、符号中的至少三类");
        }
        if (username != null && !username.isEmpty()
                && password.toLowerCase().contains(username.toLowerCase())) {
            throw new BusinessException(400, "密码不能包含用户名");
        }
        if (COMMON.contains(password.toLowerCase())) {
            throw new BusinessException(400, "密码过于常见，请更换");
        }
    }
}
