package com.coding.platform.controller;

import com.coding.platform.common.Result;
import com.coding.platform.dto.LoginDTO;
import com.coding.platform.dto.SendVerificationEmailDTO;
import com.coding.platform.dto.VerifyEmailDTO;
import com.coding.platform.service.EmailService;
import com.coding.platform.service.UserService;
import com.coding.platform.vo.LoginVO;
import com.coding.platform.vo.VerificationStatusVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletRequest;
import javax.validation.Valid;
import javax.validation.constraints.Email;
import javax.validation.constraints.NotBlank;

@RestController
@RequestMapping("/auth")
@Validated
public class AuthController {

    @Autowired
    private UserService userService;

    @Autowired
    private EmailService emailService;

    @PostMapping("/login")
    public Result<LoginVO> login(@Valid @RequestBody LoginDTO loginDTO, HttpServletRequest request) {
        LoginVO loginVO = userService.login(loginDTO, clientIp(request));
        return Result.success(loginVO);
    }

    @PostMapping("/send-verification-email")
    public Result<Void> sendVerificationEmail(@Valid @RequestBody SendVerificationEmailDTO dto,
                                              HttpServletRequest request) {
        emailService.sendVerificationEmail(dto, clientIp(request));
        return Result.success();
    }

    @PostMapping("/verify-email")
    public Result<Void> verifyEmail(@Valid @RequestBody VerifyEmailDTO dto) {
        emailService.verifyEmail(dto.getCode());
        return Result.success();
    }

    @GetMapping("/check-verification-status")
    public Result<VerificationStatusVO> checkVerificationStatus(
            @RequestParam
            @NotBlank(message = "邮箱不能为空")
            @Email(message = "邮箱格式不正确") String email) {
        VerificationStatusVO vo = emailService.checkVerificationStatus(email);
        return Result.success(vo);
    }

    private String clientIp(HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded == null || forwarded.trim().isEmpty()) {
            return remote;
        }
        boolean fromLocalProxy = "127.0.0.1".equals(remote)
                || "::1".equals(remote)
                || "::ffff:127.0.0.1".equals(remote);
        if (!fromLocalProxy) {
            return remote;
        }
        // nginx 用 $proxy_add_x_forwarded_for：客户端自报值在前、真实对端追加在最后；
        // 大厅网关原样转发 XFF，所以只能信任最后一段。
        String[] parts = forwarded.split(",");
        String last = parts[parts.length - 1].trim();
        return last.isEmpty() ? remote : last;
    }
}
