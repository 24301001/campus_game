package com.coding.platform.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.coding.platform.dto.LoginDTO;
import com.coding.platform.dto.RegisterDTO;
import com.coding.platform.entity.Problem;
import com.coding.platform.entity.SubmitRecord;
import com.coding.platform.entity.User;
import com.coding.platform.exception.BusinessException;
import com.coding.platform.mapper.ProblemMapper;
import com.coding.platform.mapper.SubmitRecordMapper;
import com.coding.platform.mapper.UserMapper;
import com.coding.platform.service.LoginAttemptService;
import com.coding.platform.service.UserService;
import com.coding.platform.utils.JwtUtil;
import com.coding.platform.utils.PasswordPolicy;
import com.coding.platform.vo.LoginVO;
import com.coding.platform.vo.UserStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.text.SimpleDateFormat;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class UserServiceImpl extends ServiceImpl<UserMapper, User> implements UserService {

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private SubmitRecordMapper submitRecordMapper;

    @Autowired
    private ProblemMapper problemMapper;

    @Autowired
    private LoginAttemptService loginAttemptService;

    private static final String DUMMY_HASH =
            "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

    @Override
    public LoginVO login(LoginDTO loginDTO, String ip) {
        loginAttemptService.check(loginDTO.getUsername(), ip);

        LambdaQueryWrapper<User> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(User::getUsername, loginDTO.getUsername());
        User user = getOne(wrapper);

        boolean matched;
        if (user != null) {
            matched = passwordEncoder.matches(loginDTO.getPassword(), user.getPassword());
        } else {
            passwordEncoder.matches(loginDTO.getPassword(), DUMMY_HASH);
            matched = false;
        }

        if (!matched) {
            loginAttemptService.fail(loginDTO.getUsername(), ip);
            throw new BusinessException(400, "用户名或密码错误");
        }

        if (user.getStatus() == null || user.getStatus() == 0) {
            throw new BusinessException(403, "账号不可用，请联系管理员");
        }

        loginAttemptService.success(loginDTO.getUsername(), ip);
        String token = jwtUtil.generateToken(
                user.getId(), user.getUsername(), user.getRole(), user.getTokenVersion());

        return new LoginVO(token, user.getId(), user.getUsername(), user.getNickname(), user.getRole());
    }

    @Override
    public void register(RegisterDTO registerDTO) {
        PasswordPolicy.validate(registerDTO.getUsername(), registerDTO.getPassword());

        LambdaQueryWrapper<User> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(User::getUsername, registerDTO.getUsername());
        if (count(wrapper) > 0) {
            throw new BusinessException("用户名已存在");
        }
        
        User user = new User();
        user.setUsername(registerDTO.getUsername());
        user.setPassword(passwordEncoder.encode(registerDTO.getPassword()));
        user.setEmail(registerDTO.getEmail());
        user.setNickname(registerDTO.getNickname() != null ? registerDTO.getNickname() : registerDTO.getUsername());
        user.setRole("USER");
        user.setStatus(1);
        user.setTotalProblems(0);
        user.setAcceptedProblems(0);
        
        save(user);
    }

    @Override
    public User getUserById(Long id) {
        return getById(id);
    }

    @Override
    public void updateUser(User user) {
        updateById(user);
    }

    @Override
    public void updatePassword(Long userId, String oldPassword, String newPassword) {
        User user = getById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        
        if (!passwordEncoder.matches(oldPassword, user.getPassword())) {
            throw new BusinessException("原密码错误");
        }
        
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setTokenVersion((user.getTokenVersion() == null ? 0 : user.getTokenVersion()) + 1);
        updateById(user);
    }

    @Override
    public UserStatsVO getUserStats(Long userId) {
        User user = getById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }

        UserStatsVO stats = new UserStatsVO();
        stats.setTotalProblems(user.getTotalProblems() != null ? user.getTotalProblems() : 0);
        stats.setAcceptedProblems(user.getAcceptedProblems() != null ? user.getAcceptedProblems() : 0);
        
        if (user.getTotalProblems() != null && user.getTotalProblems() > 0) {
            stats.setAccuracyRate(Math.round(user.getAcceptedProblems() * 100.0 / user.getTotalProblems() * 100) / 100.0);
        } else {
            stats.setAccuracyRate(0.0);
        }

        // 获取用户的提交记录
        List<SubmitRecord> submissions = new ArrayList<>();
        try {
            LambdaQueryWrapper<SubmitRecord> submitWrapper = new LambdaQueryWrapper<>();
            submitWrapper.eq(SubmitRecord::getUserId, userId);
            submitWrapper.orderByAsc(SubmitRecord::getCreateTime);
            submissions = submitRecordMapper.selectList(submitWrapper);
        } catch (Exception e) {
            // 即使获取提交记录失败，也继续返回统计数据
        }

        return stats;
    }

}
