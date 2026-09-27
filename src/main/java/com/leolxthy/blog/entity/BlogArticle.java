package com.leolxthy.blog.entity;

import java.util.List;
import java.util.Objects;


public class BlogArticle {
    private Long id;
    private String coverImage;
    private String contentMd;
    private String contentHtml;
    private Integer categoryId;
    private Integer status;
    private List<Integer> tagIds; // 用于多对多关联

    public BlogArticle() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getCoverImage() {
        return coverImage;
    }

    public void setCoverImage(String coverImage) {
        this.coverImage = coverImage;
    }

    public String getContentMd() {
        return contentMd;
    }

    public void setContentMd(String contentMd) {
        this.contentMd = contentMd;
    }

    public String getContentHtml() {
        return contentHtml;
    }

    public void setContentHtml(String contentHtml) {
        this.contentHtml = contentHtml;
    }

    public Integer getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(Integer categoryId) {
        this.categoryId = categoryId;
    }

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public List<Integer> getTagIds() {
        return tagIds;
    }

    public void setTagIds(List<Integer> tagIds) {
        this.tagIds = tagIds;
    }

    @Override
    public boolean equals(Object o) {
        if (!(o instanceof BlogArticle that)) return false;
        return Objects.equals(id, that.id) && Objects.equals(coverImage, that.coverImage) && Objects.equals(contentMd, that.contentMd) && Objects.equals(contentHtml, that.contentHtml) && Objects.equals(categoryId, that.categoryId) && Objects.equals(status, that.status) && Objects.equals(tagIds, that.tagIds);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id, coverImage, contentMd, contentHtml, categoryId, status, tagIds);
    }

    @Override
    public String toString() {
        return "BlogArticle{" +
                "id=" + id +
                ", coverImage='" + coverImage + '\'' +
                ", contentMd='" + contentMd + '\'' +
                ", contentHtml='" + contentHtml + '\'' +
                ", categoryId=" + categoryId +
                ", status=" + status +
                ", tagIds=" + tagIds +
                '}';
    }
}
