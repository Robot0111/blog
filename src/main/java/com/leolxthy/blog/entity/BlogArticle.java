package com.leolxthy.blog.entity;

import java.util.List;


public record BlogArticle(
        Long id,
        String coverImage,
        String contentMd,
        String contentHtml,
        Integer categoryId,
        Integer status,
        List<Integer> tagIds
) {
}
