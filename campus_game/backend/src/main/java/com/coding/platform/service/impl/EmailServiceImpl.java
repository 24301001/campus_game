package com.coding.platform.service.impl;

import cn.hutool.core.util.IdUtil;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.coding.platform.dto.SendVerificationEmailDTO;
import com.coding.platform.entity.EmailVerification;
import com.coding.platform.entity.User;
import com.coding.platform.exception.BusinessException;
import com.coding.platform.mapper.EmailVerificationMapper;
import com.coding.platform.service.EmailService;
import com.coding.platform.service.UserService;
import com.coding.platform.utils.PasswordPolicy;
import com.coding.platform.vo.VerificationStatusVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.annotation.PostConstruct;
import java.time.LocalDateTime;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Slf4j
@Service
public class EmailServiceImpl implements EmailService {

    private static final long EMAIL_MINUTE_WINDOW_MS = 60 * 1000L;
    private static final long EMAIL_HOUR_WINDOW_MS = 60 * 60 * 1000L;
    private static final int EMAIL_HOUR_LIMIT = 5;
    private static final int IP_HOUR_LIMIT = 10;

    @Autowired
    private JavaMailSender mailSender;

    @Autowired
    private EmailVerificationMapper emailVerificationMapper;

    @Autowired
    private UserService userService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Value("${spring.mail.username}")
    private String fromEmail;

    @Value("${email.verification.expiration-minutes:10}")
    private Integer expirationMinutes;

    @Value("${email.verification.frontend-url}")
    private String frontendUrl;

    private final Map<String, Deque<Long>> ipHits = new ConcurrentHashMap<>();
    private volatile long lastCleanup = System.currentTimeMillis();

    @PostConstruct
    public void validateFrontendUrl() {
        if (frontendUrl == null || !frontendUrl.startsWith("https://")) {
            throw new IllegalStateException("VERIFY_FRONTEND_URL 必须为 https 地址");
        }
    }

    @Override
    public void sendVerificationEmail(SendVerificationEmailDTO dto, String ip) {
        String email = dto.getEmail();
        if (email == null || email.lastIndexOf('@') < 0) {
            throw new BusinessException(400, "邮箱格式不正确");
        }

        // 检查邮箱域名 - 只允许北京交通大学邮箱
        String domain = email.substring(email.lastIndexOf("@") + 1);
        if (!"bjtu.edu.cn".equalsIgnoreCase(domain)) {
            throw new BusinessException(400, "仅允许北京交通大学邮箱注册（@bjtu.edu.cn）");
        }

        PasswordPolicy.validate(dto.getUsername(), dto.getPassword());

        // 检查用户名是否已存在
        LambdaQueryWrapper<User> userWrapper = new LambdaQueryWrapper<>();
        userWrapper.eq(User::getUsername, dto.getUsername());
        if (userService.count(userWrapper) > 0) {
            throw new BusinessException("用户名已存在");
        }

        // 检查邮箱是否已被注册
        LambdaQueryWrapper<User> emailWrapper = new LambdaQueryWrapper<>();
        emailWrapper.eq(User::getEmail, email);
        if (userService.count(emailWrapper) > 0) {
            throw new BusinessException("该邮箱已被注册");
        }

        checkRateLimit(email, ip);

        // 作废该邮箱旧的未使用验证码，避免多个 code 同时有效
        emailVerificationMapper.update(null,
                new LambdaUpdateWrapper<EmailVerification>()
                        .eq(EmailVerification::getEmail, email)
                        .eq(EmailVerification::getStatus, 0)
                        .set(EmailVerification::getStatus, 2)
                        .set(EmailVerification::getUpdateTime, LocalDateTime.now()));

        // 生成验证链接
        String verificationCode = IdUtil.fastSimpleUUID();

        // 保存验证记录：口令只保存 BCrypt 哈希，绝不落明文
        EmailVerification verification = new EmailVerification();
        verification.setEmail(email);
        verification.setVerificationCode(verificationCode);
        verification.setUsername(dto.getUsername());
        verification.setPassword(passwordEncoder.encode(dto.getPassword()));
        verification.setNickname(dto.getNickname() != null ? dto.getNickname() : dto.getUsername());
        verification.setStatus(0);
        verification.setExpireTime(LocalDateTime.now().plusMinutes(expirationMinutes));
        verification.setCreateTime(LocalDateTime.now());
        emailVerificationMapper.insert(verification);

        // 发送邮件
        String subject = "在线编程平台 - 邮箱验证";
        String content = "尊敬的用户：\n\n" +
                "请点击以下链接完成邮箱验证：\n" +
                frontendUrl + "?code=" + verificationCode + "\n\n" +
                "链接有效期为" + expirationMinutes + "分钟，请尽快完成验证。\n\n" +
                "如果这不是您本人的操作，请忽略此邮件。\n\n" +
                "此致\n" +
                "在线编程平台";

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromEmail);
        message.setTo(email);
        message.setSubject(subject);
        message.setText(content);

        try {
            mailSender.send(message);
        } catch (MailException e) {
            try {
                emailVerificationMapper.deleteById(verification.getId());
            } catch (Exception cleanupError) {
                log.warn("cleanup verification record failed, id={}", verification.getId(), cleanupError);
            }
            log.error("send verification mail failed, email={}", email, e);
            throw new BusinessException("邮件发送失败，请稍后重试");
        }

        recordIpHit(ip);
    }

    @Override
    @Transactional
    public void verifyEmail(String code) {
        // 查询验证记录
        LambdaQueryWrapper<EmailVerification> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EmailVerification::getVerificationCode, code);
        EmailVerification verification = emailVerificationMapper.selectOne(wrapper);

        if (verification == null) {
            throw new BusinessException("验证链接无效");
        }

        if (verification.getStatus() == 1) {
            throw new BusinessException("该邮箱已完成验证");
        }

        if (verification.getStatus() == 2) {
            throw new BusinessException(410, "验证链接已失效，请重新发送验证邮件");
        }

        if (LocalDateTime.now().isAfter(verification.getExpireTime())) {
            throw new BusinessException("验证链接已过期，请重新发送验证邮件");
        }

        // 原子占用验证码，保证并发下同一 code 只有一个请求能继续
        int claimed = emailVerificationMapper.update(null,
                new LambdaUpdateWrapper<EmailVerification>()
                        .eq(EmailVerification::getId, verification.getId())
                        .eq(EmailVerification::getStatus, 0)
                        .set(EmailVerification::getStatus, 1)
                        .set(EmailVerification::getUpdateTime, LocalDateTime.now()));
        if (claimed != 1) {
            throw new BusinessException("验证链接已使用");
        }

        // 创建用户前复核唯一性（数据库唯一索引兜底）
        if (userService.count(new LambdaQueryWrapper<User>()
                .eq(User::getUsername, verification.getUsername())) > 0) {
            throw new BusinessException("用户名已存在");
        }
        if (userService.count(new LambdaQueryWrapper<User>()
                .eq(User::getEmail, verification.getEmail())) > 0) {
            throw new BusinessException("该邮箱已被注册");
        }

        User user = new User();
        user.setUsername(verification.getUsername());
        // 新记录只存 BCrypt 哈希；极少数旧记录可能是明文，验证时兜底编码一次
        String storedPassword = verification.getPassword();
        if (storedPassword == null || storedPassword.isEmpty()) {
            throw new BusinessException("验证记录无效，请重新发送验证邮件");
        }
        if (!storedPassword.startsWith("$2")) {
            storedPassword = passwordEncoder.encode(storedPassword);
        }
        user.setPassword(storedPassword);
        user.setEmail(verification.getEmail());
        user.setNickname(verification.getNickname());
        user.setRole("USER");
        user.setStatus(1);
        user.setTokenVersion(0);
        user.setTotalProblems(0);
        user.setAcceptedProblems(0);

        try {
            userService.save(user);
        } catch (DuplicateKeyException e) {
            throw new BusinessException("用户名或邮箱已被注册");
        }

        // 注册完成即删除验证记录，避免哈希长期留存
        emailVerificationMapper.deleteById(verification.getId());
    }

    @Override
    public VerificationStatusVO checkVerificationStatus(String email) {
        VerificationStatusVO vo = new VerificationStatusVO();

        // 先检查用户是否已创建
        LambdaQueryWrapper<User> userWrapper = new LambdaQueryWrapper<>();
        userWrapper.eq(User::getEmail, email);
        if (userService.count(userWrapper) > 0) {
            vo.setVerified(true);
            vo.setMessage("验证成功");
            return vo;
        }

        // 检查验证记录
        LambdaQueryWrapper<EmailVerification> verificationWrapper = new LambdaQueryWrapper<>();
        verificationWrapper.eq(EmailVerification::getEmail, email);
        verificationWrapper.orderByDesc(EmailVerification::getCreateTime);
        verificationWrapper.last("LIMIT 1");
        EmailVerification verification = emailVerificationMapper.selectOne(verificationWrapper);

        if (verification == null) {
            vo.setVerified(false);
            vo.setMessage("未找到验证记录");
            return vo;
        }

        if (verification.getStatus() == 1) {
            vo.setVerified(true);
            vo.setMessage("验证成功");
            return vo;
        }

        if (verification.getStatus() == 2) {
            vo.setVerified(false);
            vo.setMessage("验证链接已失效，请重新发送");
            return vo;
        }

        if (LocalDateTime.now().isAfter(verification.getExpireTime())) {
            vo.setVerified(false);
            vo.setMessage("验证链接已过期，请重新发送");
            return vo;
        }

        vo.setVerified(false);
        vo.setMessage("等待验证");
        return vo;
    }

    private void checkRateLimit(String email, String ip) {
        LocalDateTime now = LocalDateTime.now();
        Long lastMinute = emailVerificationMapper.selectCount(
                new LambdaQueryWrapper<EmailVerification>()
                        .eq(EmailVerification::getEmail, email)
                        .gt(EmailVerification::getCreateTime, now.minusSeconds(60)));
        if (lastMinute != null && lastMinute > 0) {
            throw new BusinessException(429, "发送太频繁，请 1 分钟后再试");
        }

        Long lastHour = emailVerificationMapper.selectCount(
                new LambdaQueryWrapper<EmailVerification>()
                        .eq(EmailVerification::getEmail, email)
                        .gt(EmailVerification::getCreateTime, now.minusHours(1)));
        if (lastHour != null && lastHour >= EMAIL_HOUR_LIMIT) {
            throw new BusinessException(429, "发送次数过多，请稍后再试");
        }

        if (ip == null || ip.isEmpty()) {
            return;
        }
        Deque<Long> queue = ipHits.get(ip);
        if (queue == null) {
            return;
        }
        long nowMs = System.currentTimeMillis();
        synchronized (queue) {
            while (!queue.isEmpty() && nowMs - queue.peekFirst() > EMAIL_HOUR_WINDOW_MS) {
                queue.pollFirst();
            }
            if (queue.size() >= IP_HOUR_LIMIT) {
                throw new BusinessException(429, "发送次数过多，请稍后再试");
            }
        }
    }

    private void recordIpHit(String ip) {
        if (ip == null || ip.isEmpty()) {
            return;
        }
        long now = System.currentTimeMillis();
        ipHits.computeIfAbsent(ip, k -> new ConcurrentLinkedDeque<>()).addLast(now);
        cleanupIpHits(now);
    }

    private void cleanupIpHits(long now) {
        if (now - lastCleanup < EMAIL_MINUTE_WINDOW_MS) {
            return;
        }
        synchronized (this) {
            if (now - lastCleanup < EMAIL_MINUTE_WINDOW_MS) {
                return;
            }
            lastCleanup = now;
            ipHits.entrySet().removeIf(entry -> {
                Deque<Long> queue = entry.getValue();
                synchronized (queue) {
                    while (!queue.isEmpty() && now - queue.peekFirst() > EMAIL_HOUR_WINDOW_MS) {
                        queue.pollFirst();
                    }
                    return queue.isEmpty();
                }
            });
        }
    }
}
