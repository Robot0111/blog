package com.leolxthy.blog.entity;

/**
 * 上传结果：url 可直接写进 Markdown，image 表示浏览器能以图片方式显示。
 */
public record UploadedFile(
        String url,
        boolean image
) {
}
