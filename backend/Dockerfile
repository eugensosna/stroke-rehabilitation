# Monolithic image: Vue/Vite frontend (production build) bundled into the
# Spring Boot jar as classpath:/static and served by SpaConfig.
#
# BUILD CONTEXT IS THE REPOSITORY ROOT (needs both frontend/ and backend/):
#   podman build -f backend/Dockerfile -t stroke-rehabilitation/backend .
#   podman build -f backend/Dockerfile --build-arg VITE_GOOGLE_CLIENT_ID=xxx .

# ==========================================
# Stage 1: Frontend (Vite production build)
# ==========================================
FROM docker.io/library/node:24-alpine AS frontend
WORKDIR /frontend

# Dependencies first: this layer is cached until package*.json change
COPY frontend/package.json frontend/package-lock.json ./
# Download cache survives between builds, even when package*.json change
RUN --mount=type=cache,id=stroke-npm,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund

COPY frontend/ ./

# Build-time Vite variables (baked into the JS bundle - never put secrets here).
# Empty VITE_API_BASE_URL => same-origin "/api", which is what the monolith needs.
ARG VITE_API_BASE_URL=""
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_ANALYTICS_SCRIPT_URL=""
ARG VITE_ANALYTICS_DOMAIN=""
ARG VITE_MARKETING_SCRIPT_URL=""
ARG VITE_SHOW_TEMPLATE_MENU="false"
ARG VITE_USE_MOCKS="false"
# "true" runs vue-tsc type-check before the build (npm run build)
ARG FRONTEND_TYPE_CHECK="false"

ENV NODE_ENV=production
# Unset empty VITE_* args so values from frontend/.env.production still apply
# (process env would otherwise override them with "").
RUN for v in $(env | sed -n 's/^\(VITE_[A-Z0-9_]*\)=$/\1/p'); do unset "$v"; done; \
    if [ "$FRONTEND_TYPE_CHECK" = "true" ]; then \
      npm run build -- --mode production; \
    else \
      npx vite build --mode production; \
    fi \
 && test -f dist/index.html

# ==========================================
# Stage 2: Backend (Gradle bootJar incl. frontend)
# ==========================================
FROM docker.io/library/eclipse-temurin:25-jdk AS builder
WORKDIR /app

# Gradle wrapper and build files first to leverage layer caching
COPY backend/gradlew ./
COPY backend/gradle gradle
COPY backend/build.gradle backend/settings.gradle ./
# Gradle distribution and libraries are kept in a cache mount between builds
RUN --mount=type=cache,id=stroke-gradle,target=/root/.gradle,sharing=locked \
    chmod +x gradlew && ./gradlew dependencies --no-daemon

COPY backend/src src

# Replace any stale local static/ with the fresh Vite build
RUN rm -rf src/main/resources/static
COPY --from=frontend /frontend/dist src/main/resources/static

# Build the executable JAR file without running tests
RUN --mount=type=cache,id=stroke-gradle,target=/root/.gradle,sharing=locked \
    ./gradlew bootJar --no-daemon -x test

# ==========================================
# Stage 3: Runtime Image
# ==========================================
FROM docker.io/library/eclipse-temurin:25-jre-alpine

# Run as a non-root user for security
RUN addgroup -S spring && adduser -S spring -G spring
USER spring:spring

WORKDIR /app

# Copy built JAR from the builder stage
COPY --from=builder /app/build/libs/*.jar app.jar

# Expose default Spring Boot port
EXPOSE 8080

# Environment variables for JVM tuning
ENV JAVA_OPTS="-XX:+UseG1GC -XX:MaxRAMPercentage=75.0"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
