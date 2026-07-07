FROM maven:3.9.11-eclipse-temurin-21 AS builder
WORKDIR /workspace
ARG MODULE
COPY . .
RUN mvn -B -pl "${MODULE}" -am clean package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /app
ARG MODULE
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder "/workspace/${MODULE}/target/${MODULE}-1.0.0.jar" app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
