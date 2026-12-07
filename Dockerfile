FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY . .
RUN chmod +x ./mvnw \
    && for attempt in 1 2 3; do \
        if MVNW_VERBOSE=true ./mvnw -version; then break; fi; \
        if [ "$attempt" -eq 3 ]; then exit 1; fi; \
        sleep $((attempt * 15)); \
    done \
    && MVNW_VERBOSE=true ./mvnw -B verify

FROM eclipse-temurin:25-jre-noble@sha256:a98128a57de944a72bd31fbc79b898edd5a5864d3652071d5bbd2160ab7d7dce
WORKDIR /app
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /build/target/sis-0.0.1-SNAPSHOT.jar app.jar
RUN groupadd --system spring \
    && useradd --system --gid spring --home-dir /app --shell /usr/sbin/nologin spring \
    && install -d -o spring -g spring /app/uploads
USER spring:spring
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]