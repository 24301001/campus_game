package com.coding.platform.service;

import com.coding.platform.exception.BusinessException;
import org.springframework.stereotype.Service;

import java.util.Deque;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
public class LoginAttemptService {

    private static final int USER_IP_LIMIT = 7;
    private static final int IP_LIMIT = 30;
    private static final long USER_IP_WINDOW_MS = 15 * 60 * 1000L;
    private static final long IP_WINDOW_MS = 10 * 60 * 1000L;

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();
    private volatile long lastCleanup = System.currentTimeMillis();

    public void check(String username, String ip) {
        long now = System.currentTimeMillis();
        if (count(userKey(username, ip), USER_IP_WINDOW_MS, now) >= USER_IP_LIMIT
                || count(ipKey(ip), IP_WINDOW_MS, now) >= IP_LIMIT) {
            throw new BusinessException(429, "登录失败次数过多，请稍后再试");
        }
    }

    public void fail(String username, String ip) {
        long now = System.currentTimeMillis();
        hit(userKey(username, ip), now);
        hit(ipKey(ip), now);
        cleanup(now);
    }

    public void success(String username, String ip) {
        hits.remove(userKey(username, ip));
    }

    private String userKey(String username, String ip) {
        return "u:" + safe(username) + ":" + safe(ip);
    }

    private String ipKey(String ip) {
        return "ip:" + safe(ip);
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }

    private void hit(String key, long now) {
        Deque<Long> queue = hits.computeIfAbsent(key, k -> new ConcurrentLinkedDeque<>());
        queue.addLast(now);
    }

    private int count(String key, long windowMs, long now) {
        Deque<Long> queue = hits.get(key);
        if (queue == null) {
            return 0;
        }
        synchronized (queue) {
            while (!queue.isEmpty() && now - queue.peekFirst() > windowMs) {
                queue.pollFirst();
            }
            return queue.size();
        }
    }

    private void cleanup(long now) {
        if (now - lastCleanup < 60_000L) {
            return;
        }
        synchronized (this) {
            if (now - lastCleanup < 60_000L) {
                return;
            }
            lastCleanup = now;
            Iterator<Map.Entry<String, Deque<Long>>> it = hits.entrySet().iterator();
            while (it.hasNext()) {
                Deque<Long> queue = it.next().getValue();
                synchronized (queue) {
                    while (!queue.isEmpty() && now - queue.peekFirst() > USER_IP_WINDOW_MS) {
                        queue.pollFirst();
                    }
                    if (queue.isEmpty()) {
                        it.remove();
                    }
                }
            }
        }
    }
}
