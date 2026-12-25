package com.leolxthy.blog.controller;

import com.leolxthy.blog.repository.ArticleRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@Controller
public class IndexController {

    private final ArticleRepository articleRepository;

    public IndexController(ArticleRepository articleRepository) {
        this.articleRepository = articleRepository;
    }

    @GetMapping("/")
    public String index(Model model, @RequestParam(defaultValue = "1") int page) {
        int pageSize = 5; // 每页显示条数
        // 获取分页数据，访客只能看到已发布的文章
        Map<String, Object> result = articleRepository.findPage(page, pageSize, null, true);

        model.addAttribute("articles", result.get("list"));
        model.addAttribute("currentPage", page);
        model.addAttribute("totalPages", (int) Math.ceil(((Number) result.get("total")).doubleValue() / pageSize));

        return "index/home";
    }
    @GetMapping("/index/{id}")
    public String articleDetail(@PathVariable Long id, Model model) {
        // 复用你之前写的 findById 方法
        Map<String, Object> article = articleRepository.findById(id);

        // 不存在或已下线：返回 404，页面为 templates/error/404.html
        if (article == null || ((Number) article.get("STATUS")).intValue() != ArticleRepository.PUBLISHED) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }

        // 增加阅读量记录（可选）
       // articleRepository.incrementViews(id);

        model.addAttribute("article", article);
        model.addAttribute("tagNames", articleRepository.findTagNames(id));
        return "index/detail"; // 对应新的 HTML 模板
    }
}
