package com.leolxthy.blog.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 把上传的文件保存到磁盘，按 年/月/随机前缀-文件名 存放。
 */
@Service
public class FileStorageService {

    private static final int PREFIX_LENGTH = 16;
    private static final DateTimeFormatter DIRECTORY = DateTimeFormatter.ofPattern("yyyy/MM");
    // 只认自己生成的路径，因此 ../ 之类的路径无法读到上传目录以外的文件
    private static final Pattern STORED_KEY =
            Pattern.compile("\\d{4}/\\d{2}/[0-9a-f]{" + PREFIX_LENGTH + "}-[\\p{L}\\p{M}\\p{N}._-]+");

    private final Path root;

    public FileStorageService(@Value("${blog.upload-dir}") String directory) {
        this.root = Path.of(directory).toAbsolutePath().normalize();
    }

    /**
     * @return 文件相对上传目录的路径，例如 2026/01/0123456789abcdef-截图.png
     */
    public String save(MultipartFile file) throws IOException {
        String prefix = UUID.randomUUID().toString().replace("-", "").substring(0, PREFIX_LENGTH);
        String key = LocalDate.now().format(DIRECTORY) + "/" + prefix + "-" + safeName(file.getOriginalFilename());
        Path target = root.resolve(key);
        Files.createDirectories(target.getParent());
        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target);
        } catch (IOException e) {
            Files.deleteIfExists(target); // 磁盘写满等情况下不留半个文件
            throw e;
        }
        return key;
    }

    public Optional<Path> find(String key) {
        if (!STORED_KEY.matcher(key).matches()) return Optional.empty();
        return Optional.of(root.resolve(key)).filter(Files::isRegularFile);
    }

    /** 去掉随机前缀，还原下载时显示的文件名。 */
    public static String displayName(Path stored) {
        return stored.getFileName().toString().substring(PREFIX_LENGTH + 1);
    }

    /** 只保留文字、数字和 . _ -，这样文件名放进 URL 和 Markdown 都不需要转义。 */
    private static String safeName(String original) {
        String name = original == null ? "" : original.substring(Math.max(original.lastIndexOf('/'), original.lastIndexOf('\\')) + 1);
        name = Normalizer.normalize(name, Normalizer.Form.NFC).replaceAll("[^\\p{L}\\p{M}\\p{N}._-]+", "-");
        int dot = name.lastIndexOf('.');
        String base = dot < 0 ? name : name.substring(0, dot);
        String extension = dot < 0 ? "" : name.substring(dot);
        // 文件系统通常限制文件名 255 字节，中文每字占 3 字节
        base = limit(base.replaceAll("^-+|-+$", ""), 50);
        return (base.isEmpty() ? "file" : base) + limit(extension, 11);
    }

    private static String limit(String text, int maxCodePoints) {
        return text.codePointCount(0, text.length()) <= maxCodePoints
                ? text : text.substring(0, text.offsetByCodePoints(0, maxCodePoints));
    }
}
