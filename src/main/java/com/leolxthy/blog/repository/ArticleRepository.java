package com.leolxthy.blog.repository;

import com.leolxthy.blog.utils.PinyinUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Repository
public class ArticleRepository {

    /** blog_article.status：已发布 */
    public static final int PUBLISHED = 1;
    private static final int TITLE_MAX_BYTES = 200; // title 列为 VARCHAR2(200 BYTE)

    private final JdbcTemplate jdbcTemplate;

    public ArticleRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public Long saveArticle(Long id,String contentMd, String contentHtml, Integer categoryId, List<Integer> tagIds) {
        // --- 1. 自动解析标题 ---
        String title = fitTitle(extractTitle(contentMd));

        // --- 2. 自动生成摘要 ---
        String summary = extractSummary(contentMd, title);
        long articleId;
        // --- 3. 自动生成 SubUrl (例如：my-first-blog-171123456) ---
        String subUrl = PinyinUtils.toSlug(title); // 转换为拼音 slug
        if(id == null || id <= 0){
            // --- 4. 执行数据库插入 ---
            String sql = "INSERT INTO blog_article (" +
                    "title, summary, sub_url, content_md, content_html, category_id, status" +
                    ") VALUES (?, ?, ?, ?, ?, ?, ?)";

            KeyHolder keyHolder = new GeneratedKeyHolder();

            jdbcTemplate.update(connection -> {
                PreparedStatement ps = connection.prepareStatement(sql, new String[]{"ID"});
                ps.setString(1, title);
                ps.setString(2, summary);
                ps.setString(3, subUrl);
                ps.setString(4, contentMd);
                ps.setString(5, contentHtml);
                ps.setObject(6, categoryId);
                ps.setInt(7, PUBLISHED); // 默认发布状态
                return ps;
            }, keyHolder);

             id = Objects.requireNonNull(keyHolder.getKey()).longValue();
        }else {

            // --- 更新逻辑 (实现复用) ---
            String updateSql = "UPDATE blog_article SET title=?, summary=?, sub_url=?, content_md=?, content_html=?, category_id=?, update_time=CURRENT_TIMESTAMP WHERE id=?";
            jdbcTemplate.update(updateSql, title, summary, subUrl, contentMd, contentHtml, categoryId, id);

            // 更新标签前先删除旧关联
            jdbcTemplate.update("DELETE FROM blog_article_tag WHERE article_id = ?", id);
        }

        // --- 统一关联标签 ---
        if (tagIds != null && !tagIds.isEmpty()) {
            String tagSql = "INSERT INTO blog_article_tag (article_id, tag_id) VALUES (?, ?)";
            final Long finalId = id;
            jdbcTemplate.batchUpdate(tagSql, tagIds.stream()
                    .map(tagId -> new Object[]{finalId, tagId}).toList());
        }
        return id;
    }

    // 正则提取标题
    private String extractTitle(String md) {
        // Ignore fenced code and accept ATX headings at every level.
        Pattern heading = Pattern.compile("^ {0,3}#{1,6}[ \t]+(.+?)\\s*$");
        Pattern fence = Pattern.compile("^ {0,3}(`{3,}|~{3,})(.*)$");
        char fenceChar = 0;
        int fenceLength = 0;
        for (String line : md.split("\\R")) {
            Matcher boundary = fence.matcher(line);
            if (boundary.matches()) {
                String marker = boundary.group(1);
                if (fenceChar == 0) {
                    fenceChar = marker.charAt(0);
                    fenceLength = marker.length();
                } else if (marker.charAt(0) == fenceChar && marker.length() >= fenceLength && boundary.group(2).isBlank()) {
                    fenceChar = 0;
                }
                continue;
            }
            if (fenceChar != 0) continue;
            Matcher match = heading.matcher(line);
            if (match.matches()) return match.group(1).replaceFirst("[ \t]+#+[ \t]*$", "").trim();
        }
        return "未命名文章_" + LocalDate.now();
    }

    // 过长的标题按字节截断，正文里仍保留完整标题
    private static String fitTitle(String title) {
        if (title.getBytes(StandardCharsets.UTF_8).length <= TITLE_MAX_BYTES) return title;
        String ellipsis = "…";
        int room = TITLE_MAX_BYTES - ellipsis.getBytes(StandardCharsets.UTF_8).length;
        CharBuffer characters = CharBuffer.wrap(title);
        StandardCharsets.UTF_8.newEncoder().encode(characters, ByteBuffer.allocate(room), true);
        return title.substring(0, characters.position()) + ellipsis;
    }

    // 提取第一段作为摘要
    private String extractSummary(String md, String title) {
        // 跳过代码块、标题、分隔线和图片，链接只留文字，再移除转义符和 **, > 等 Markdown 符号
        String plain = md.replaceAll("(?ms)^ {0,3}(`{3,}|~{3,}).*?(?:^ {0,3}\\1[`~]*[ \t]*$|\\z)", "")
                .replaceAll("(?m)^ {0,3}#{1,6}[ \t].*$", "")
                .replaceAll("(?m)^[ \t]*[-*_][-*_ \t]{2,}$", "")
                .replaceAll("!\\[.*?]\\([^)]*\\)", "")
                .replaceAll("\\[([^\\[\\]\\\\]*(?:\\\\.[^\\[\\]\\\\]*)*)]\\([^)]*\\)", "$1")
                .replaceAll("\\\\(?=\\p{Punct})", "")
                .replaceAll("[\\*`>]", "").trim();
        // summary 列非空，而 Oracle 把空字符串当作 NULL，没有文字段落的文章用标题代替
        if (plain.isEmpty()) return title;
        String firstLine = plain.split("\\n")[0];
        return firstLine.length() > 150 ? firstLine.substring(0, 150) : firstLine;
    }

    // 1. 分页查询（关联分类表获取名称）
    public Map<String, Object> findPage(int page, int size, String keyword, boolean publishedOnly) {
        int offset = (page - 1) * size;
        // 搜索逻辑：匹配标题或摘要
        String baseSql = "FROM blog_article a LEFT JOIN blog_category c ON a.category_id = c.id " +
                "WHERE a.is_deleted = 0 AND (a.title LIKE ? OR a.summary LIKE ?)" +
                (publishedOnly ? " AND a.status = " + PUBLISHED : "");
        String searchKey = "%" + (keyword == null ? "" : keyword) + "%";

        // 查总数
        Long total = jdbcTemplate.queryForObject("SELECT COUNT(*) " + baseSql, Long.class, searchKey, searchKey);

        // 查列表数据：注意 c.name AS category_name
        String dataSql = "SELECT a.id, a.title, a.summary, a.status, a.views, a.create_time, c.name as category_name " +
                baseSql + " ORDER BY a.id DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY";

        List<Map<String, Object>> list = jdbcTemplate.queryForList(dataSql, searchKey, searchKey, offset, size);

        Map<String, Object> result = new HashMap<>();
        result.put("list", list);
        result.put("total", total);
        return result;
    }

    // 2. 逻辑删除（不物理删除，保护数据）
    public int delete(Long id) {
        return jdbcTemplate.update("UPDATE blog_article SET is_deleted = 1 WHERE id = ?", id);
    }

    // 3. 更新状态（发布/下线）
    public int updateStatus(Long id, int status) {
        return jdbcTemplate.update("UPDATE blog_article SET status = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?", status, id);
    }
    public Map<String, Object> findById(Long id) {
        // 1. 查询文章主表信息
        String sql = "SELECT * FROM blog_article WHERE id = ? AND is_deleted = 0";
        List<Map<String, Object>> list = jdbcTemplate.queryForList(sql, id);

        if (list.isEmpty()) return null;

        Map<String, Object> article = list.getFirst();

        // 2. 查询该文章关联的所有标签 ID
        String tagSql = "SELECT tag_id FROM blog_article_tag WHERE article_id = ?";
        List<Integer> tagIds = jdbcTemplate.queryForList(tagSql, Integer.class, id);

        // 3. 将标签 ID 列表放入结果 Map 中
        article.put("tagIds", tagIds);

        return article;
    }

    // 文章页展示用的标签名称
    public List<String> findTagNames(Long articleId) {
        return jdbcTemplate.queryForList("SELECT t.name FROM blog_article_tag r JOIN blog_tag t ON t.id = r.tag_id " +
                "WHERE r.article_id = ? ORDER BY t.id", String.class, articleId);
    }
}

//public List<Map<String, Object>> searchArticles(String keyword) {
//    // CONTAINS 是 Oracle 全文检索专有语法
//    String sql = "SELECT id, title, summary FROM blog_article " +
//            "WHERE CONTAINS(content_md, ?) > 0 AND is_deleted = 0";
//    return jdbcTemplate.queryForList(sql, keyword);
//}