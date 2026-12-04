package com.coding.platform.controller;

import com.coding.platform.common.Result;
import com.coding.platform.dto.RegisterDTO;
import com.coding.platform.entity.User;
import com.coding.platform.mapper.UserMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.ResponseEntity;
import javax.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;

@RestController
@RequestMapping("/auth")
public class InternalAgentRegistrationController {
    private static final String KEY_FILE = System.getProperty("campus.agent.register.key", "/opt/campus_portal/mp/.agent-register-key");
    @Autowired private UserMapper users;
    @Autowired private PasswordEncoder encoder;

    @PostMapping("/internal-agent-register")
    public ResponseEntity<Result<Void>> register(@RequestHeader(value = "X-Internal-Agent-Key", required = false) String key,
                                 @RequestBody RegisterDTO dto, HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        if (!("127.0.0.1".equals(remote) || "::1".equals(remote) || "0:0:0:0:0:0:0:1".equals(remote))) {
            return ResponseEntity.status(403).build();
        }
        try {
            byte[] expected = Files.readAllBytes(Paths.get(KEY_FILE));
            byte[] supplied = key == null ? new byte[0] : key.getBytes(StandardCharsets.US_ASCII);
            if (expected.length != 64 || !MessageDigest.isEqual(expected, supplied)) {
                return ResponseEntity.status(403).build();
            }
        } catch (java.io.IOException e) {
            return ResponseEntity.status(503).build();
        }
        String username = dto.getUsername();
        String password = dto.getPassword();
        String nickname = dto.getNickname();
        if (username == null || !username.matches("mp[1-9][0-9]*_[0-9a-f]{4}") ||
            password == null || !password.matches("[0-9a-f]{64}") ||
            dto.getEmail() == null || !dto.getEmail().equals(username + "@local.invalid") ||
            (nickname != null && nickname.length() > 32)) {
            return ResponseEntity.status(400).build();
        }
        User user = new User();
        user.setUsername(username);
        user.setPassword(encoder.encode(password));
        user.setEmail(dto.getEmail());
        user.setNickname(nickname == null || nickname.isEmpty() ? username : nickname);
        user.setRole("USER");
        user.setStatus(1);
        user.setTotalProblems(0);
        user.setAcceptedProblems(0);
        users.insert(user);
        return ResponseEntity.ok(Result.success());
    }
}
