package com.leolxthy.blog.controller;

import com.leolxthy.blog.entity.UploadedFile;
import com.leolxthy.blog.service.FileStorageService;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;

@RestController
public class FileController {

    private static final Map<String, MediaType> IMAGE_TYPES = Map.of(
            "png", MediaType.IMAGE_PNG,
            "jpg", MediaType.IMAGE_JPEG,
            "jpeg", MediaType.IMAGE_JPEG,
            "gif", MediaType.IMAGE_GIF,
            "bmp", MediaType.parseMediaType("image/bmp"),
            "webp", MediaType.parseMediaType("image/webp"),
            "avif", MediaType.parseMediaType("image/avif"),
            "svg", MediaType.parseMediaType("image/svg+xml")
    );

    private final FileStorageService storage;

    public FileController(FileStorageService storage) {
        this.storage = storage;
    }

    // 上传（需登录）。项目关闭了 CSRF，而跨站表单可以直接提交 multipart，
    // 所以要求一个自定义请求头：浏览器不允许其他网站的页面擅自带上它。
    @PostMapping(value = "/api/files", headers = "X-Requested-With")
    public ResponseEntity<?> upload(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body("文件不能为空");
        }
        String key = storage.save(file);
        return ResponseEntity.ok(new UploadedFile("/upload/" + key, imageType(key) != null));
    }

    // 读取（公开），文章里的图片和附件链接都指向这里
    @GetMapping("/upload/{year}/{month}/{name}")
    public ResponseEntity<Resource> download(@PathVariable String year, @PathVariable String month, @PathVariable String name) {
        Path file = storage.find(year + "/" + month + "/" + name).orElse(null);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        MediaType imageType = imageType(name);
        // SVG 里可以带脚本，直接打开时按下载处理；<img> 引用不受影响
        boolean inline = imageType != null && !imageType.getSubtype().startsWith("svg");
        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(FileStorageService.displayName(file), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .contentType(imageType != null ? imageType : MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                // 每次上传都会生成新地址，内容不会再变，可以长期缓存
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .body(new FileSystemResource(file));
    }

    private static MediaType imageType(String filename) {
        String extension = StringUtils.getFilenameExtension(filename);
        return extension == null ? null : IMAGE_TYPES.get(extension.toLowerCase(Locale.ROOT));
    }
}
