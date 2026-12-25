# ===========================
# Stage 1 - Build
# ===========================
# Compile Java bytecode on the builder's native architecture.
FROM --platform=$BUILDPLATFORM maven:3.9.9-eclipse-temurin-21 AS builder

WORKDIR /build

COPY pom.xml .

RUN --mount=type=cache,target=/root/.m2 mvn -B -e dependency:go-offline

COPY src src

RUN --mount=type=cache,target=/root/.m2 mvn -B -e clean package -DskipTests

# Prepare directories here so the target image needs no emulated RUN commands.
RUN mkdir -p /runtime/app/config /runtime/app/logs /runtime/app/backup /runtime/fourT/blog

# ===========================
# Stage 2 - Runtime
# ===========================
FROM eclipse-temurin:21-jre-jammy

ENV TZ=Asia/ShangHai \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

WORKDIR /app

COPY --from=builder /build/target/*.jar app.jar

# 创建需要映射的目录；/fourT/blog 存放上传的图片和附件，启动时加 -v /fourT/blog:/fourT/blog
COPY --from=builder /runtime/ /

EXPOSE 8080
ENTRYPOINT ["java","-XX:+UseContainerSupport","-XX:MaxRAMPercentage=75","-Dfile.encoding=UTF-8","-Dspring.config.additional-location=file:/app/config/","-jar","/app/app.jar"]
