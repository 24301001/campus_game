package com.coding.platform.config;

import com.coding.platform.entity.User;
import com.coding.platform.mapper.UserMapper;
import com.coding.platform.utils.JwtUtil;
import io.jsonwebtoken.Claims;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.Objects;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private UserMapper userMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            Claims claims = jwtUtil.getClaimsFromToken(token);
            if (claims != null && claims.get("userId") != null) {
                Long userId;
                try {
                    userId = Long.valueOf(claims.get("userId").toString());
                } catch (NumberFormatException e) {
                    filterChain.doFilter(request, response);
                    return;
                }
                Integer tokenVersion = claims.get("ver", Integer.class);
                User user = userMapper.selectById(userId);
                boolean valid = user != null
                        && user.getStatus() != null && user.getStatus() != 0
                        && tokenVersion != null
                        && Objects.equals(tokenVersion,
                                user.getTokenVersion() == null ? 0 : user.getTokenVersion());
                if (valid) {
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            userId,
                            null,
                            Collections.singletonList(new SimpleGrantedAuthority("ROLE_" + user.getRole()))
                    );
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        }

        filterChain.doFilter(request, response);
    }

}
