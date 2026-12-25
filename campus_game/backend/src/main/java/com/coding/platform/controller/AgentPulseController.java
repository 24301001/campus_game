package com.coding.platform.controller;

import com.coding.platform.common.Result;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 全校动态 · 算法哥的刷题滚榜。
 * <p>
 * 只读公开数字：谁通过了多少题、最近谁又过了一题。不带代码、不带判题详情。
 * 大厅的 GET /api/mp/pulse 会来取这一份，前端不直接打这里。
 */
@RestController
@RequestMapping("/agent/public")
public class AgentPulseController {

    @Autowired
    private JdbcTemplate jdbc;

    @GetMapping("/pulse")
    public Result<Map<String, Object>> pulse() {
        Timestamp since = Timestamp.valueOf(LocalDateTime.now().minusDays(7));
        List<Map<String, Object>> leaders = jdbc.queryForList(
                "SELECT u.nickname AS name, COUNT(DISTINCT s.problem_id) AS solved "
                        + "FROM submit_record s JOIN `user` u ON u.id = s.user_id "
                        + "WHERE s.status = 'ACCEPTED' AND s.create_time >= ? "
                        + "GROUP BY s.user_id, u.nickname ORDER BY solved DESC LIMIT 10", since);
        List<Map<String, Object>> recent = jdbc.queryForList(
                "SELECT u.nickname AS name, p.title AS problem, s.create_time AS at "
                        + "FROM submit_record s JOIN `user` u ON u.id = s.user_id "
                        + "LEFT JOIN problem p ON p.id = s.problem_id "
                        + "WHERE s.status = 'ACCEPTED' ORDER BY s.id DESC LIMIT 10");
        Map<String, Object> data = new HashMap<>();
        data.put("leaders", leaders);
        data.put("recent", recent);
        return Result.success(data);
    }
}
