FROM public.ecr.aws/docker/library/maven:3.9.9-eclipse-temurin-21 AS build

WORKDIR /workspace
COPY apps/control-plane/pom.xml apps/control-plane/pom.xml
COPY apps/control-plane/control-plane-common/pom.xml apps/control-plane/control-plane-common/pom.xml
COPY apps/control-plane/control-plane-agent-dialog/pom.xml apps/control-plane/control-plane-agent-dialog/pom.xml
COPY apps/control-plane/control-plane-postgres-mybatis/pom.xml apps/control-plane/control-plane-postgres-mybatis/pom.xml
COPY apps/control-plane/control-plane-sandbox-core/pom.xml apps/control-plane/control-plane-sandbox-core/pom.xml
COPY apps/control-plane/control-plane-opensandbox/pom.xml apps/control-plane/control-plane-opensandbox/pom.xml
COPY apps/control-plane/control-plane-app/pom.xml apps/control-plane/control-plane-app/pom.xml
RUN mvn -f apps/control-plane/pom.xml -pl control-plane-app -am dependency:go-offline

COPY apps/control-plane apps/control-plane
RUN mvn -f apps/control-plane/pom.xml -pl control-plane-app -am package -DskipTests

FROM public.ecr.aws/docker/library/eclipse-temurin:21-jre

WORKDIR /app
COPY --from=build /workspace/apps/control-plane/control-plane-app/target/control-plane-app-0.1.0.jar /app/control-plane-app.jar

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/control-plane-app.jar"]
