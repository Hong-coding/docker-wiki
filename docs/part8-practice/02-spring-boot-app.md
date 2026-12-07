---
title: Spring Boot(Java) 앱 컨테이너화
---

# Spring Boot(Java) 앱 컨테이너화

<LessonMeta level="실전" :minutes="60" prev="Node.js 앱을 npm ci·멀티 스테이지·비루트 node 사용자로 만들고, PID 1이 SIGTERM을 받아 우아하게 종료하게 했습니다." />

## 이번에 배울 것

- PC에 JDK·Maven을 설치하지 않고 **컨테이너 안에서** Spring Boot 앱 빌드하기
- 최소 `pom.xml` 직접 쓰기
- 빌드 스테이지(`maven:3.9-eclipse-temurin-21-alpine`)와 실행 스테이지(`eclipse-temurin:21-jre-alpine`) 나누기
- BuildKit 캐시 마운트로 Maven 의존성(`~/.m2`)을 빌드 사이에 재사용하기
- 레이어드 jar(layered jar): 의존성과 앱 코드를 다른 레이어로 나누는 이유
- JVM이 컨테이너 메모리 한도를 보는 방식과 `-XX:MaxRAMPercentage`
- 비루트 실행, 헬스 체크(Actuator), 우아한 종료 확인

## 먼저 알아 둘 것

- [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage)와 [BuildKit 캐시 마운트](../part2-dockerfile/06-buildkit).
- [리소스 제한: 메모리 · CPU · OOM](../part6-operations/02-resource-limits)의 `--memory`와 OOM(종료 코드 137).
- [Node.js 앱 컨테이너화](./01-node-app)의 구조(의존성 먼저, 비루트, exec 형식). 같은 원칙을 Java에 적용합니다.
- Java·Spring을 깊이 몰라도 됩니다. 앱 코드는 클래스 하나입니다.

::: warning 메모리를 많이 씁니다
Maven 빌드와 JVM은 Node.js보다 메모리를 훨씬 많이 씁니다. 실습 전에 다른 무거운 컨테이너(DB, 다른 JVM 앱)를 내려 두고, **한 번에 하나만** 빌드·실행합니다. 이 위키 환경에서는 Maven의 JVM 힙을 `MAVEN_OPTS=-Xmx512m`으로 제한해 빌드했습니다.
:::

실습 폴더 구조는 다음과 같습니다.

```text
C:\docker-practice\practice\spring-app\
├── .dockerignore
├── Dockerfile
├── pom.xml
└── src\main\java\com\hanbit\cafe\CafeApplication.java
```

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/practice/spring-app/src/main/java/com/hanbit/cafe
cd ~/docker-practice/practice/spring-app
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\practice\spring-app\src\main\java\com\hanbit\cafe
cd C:\docker-practice\practice\spring-app
```

:::

### 용어

| 용어 | 뜻 |
|---|---|
| JDK / JRE | JDK는 컴파일러를 포함한 개발 도구 세트, JRE는 실행만 하는 런타임. 실행 이미지에는 JRE면 충분 |
| Maven | Java 빌드 도구. `pom.xml`을 읽어 의존성을 받고 컴파일·패키징 |
| `~/.m2` | Maven이 받은 라이브러리를 저장하는 로컬 저장소 폴더 |
| fat jar | 앱 코드와 모든 의존성 jar를 하나로 묶은 실행 가능한 jar. Spring Boot 기본 결과물 |
| 힙(heap) | JVM이 객체를 담는 메모리 영역. `-Xmx` 또는 `MaxRAMPercentage`로 최대 크기 지정 |
| Eclipse Temurin | Eclipse Adoptium 프로젝트가 배포하는 OpenJDK 빌드. Docker 공식 이미지로 제공 |

## 비유로 이해하기

Java 앱 이미지를 만드는 것은 **가구 공장과 가구 매장**의 관계와 같습니다.

- 공장(빌드 스테이지)에는 톱·대패·접착제(JDK, Maven, 소스, 수백 MB의 라이브러리 캐시)가 있습니다.
- 매장(실행 이미지)에는 완성된 가구(jar)와 그것을 놓을 바닥(JRE)만 있으면 됩니다. 매장에 공장 도구를 가져다 놓으면 자리만 차지하고 위험합니다.
- 가구를 **"자주 안 바뀌는 프레임(의존성)"과 "자주 바뀌는 쿠션(앱 코드)"** 으로 나눠 배송하면, 쿠션만 바뀌었을 때 프레임은 다시 보낼 필요가 없습니다. 이것이 레이어드 jar입니다.
- JVM 메모리는 **매장 면적(컨테이너 메모리 한도)에 맞춰 진열대(힙)를 배치하는 것**입니다. 면적을 모르고 진열대를 너무 크게 놓으면 통로(힙 밖 메모리)가 막혀 매장이 문을 닫습니다(OOM).

## 개념 설명

### 전체 그림

```mermaid
flowchart LR
  pom["pom.xml · src"] --> build["1단계 build<br/>maven:3.9-eclipse-temurin-21-alpine<br/>mvn package"]
  m2[("캐시 마운트<br/>/root/.m2")] -.->|"의존성 재사용"| build
  build -->|"app.jar"| ext["2단계 extract<br/>jarmode=tools extract --layers"]
  ext -->|"dependencies"| run["3단계 실행<br/>eclipse-temurin:21-jre-alpine<br/>USER 10001"]
  ext -->|"spring-boot-loader"| run
  ext -->|"application"| run
  run -->|"--memory 512m"| ctr["컨테이너<br/>힙 = 한도의 75%"]
```

1단계에서 Maven이 jar를 만듭니다. 내려받은 라이브러리는 캐시 마운트에 두어 다음 빌드에서 재사용합니다. 2단계에서 jar를 "의존성 / 로더 / 앱 코드" 폴더로 풀고, 3단계 실행 이미지에 각각 다른 레이어로 복사합니다. 실행할 때는 컨테이너 메모리 한도를 기준으로 JVM 힙 크기가 정해집니다.

### 1단계: pom.xml

```xml [pom.xml]
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!-- Spring Boot가 의존성 버전과 플러그인 설정을 관리한다 -->
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.4.1</version>
    <relativePath/>
  </parent>

  <groupId>com.hanbit</groupId>
  <artifactId>cafe-api</artifactId>
  <version>1.0.0</version>

  <properties>
    <java.version>21</java.version>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-actuator</artifactId>
    </dependency>
  </dependencies>

  <build>
    <!-- 결과 jar 이름을 버전과 상관없이 고정해 Dockerfile을 단순하게 한다 -->
    <finalName>app</finalName>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>
```

- `spring-boot-starter-parent`: 수백 개 라이브러리의 서로 맞는 버전을 정해 둔 부모 설정입니다. 그래서 아래 `dependency`에는 버전을 적지 않습니다. 이 위키는 3.4.1로 실습했습니다. 실제 프로젝트에서는 지원 중인 최신 버전을 확인해 씁니다.
- `spring-boot-starter-web`: 내장 Tomcat 웹 서버와 REST API 기능.
- `spring-boot-starter-actuator`: `/actuator/health` 같은 운영용 엔드포인트. 헬스 체크에 씁니다.
- `<finalName>app</finalName>`: 결과물이 `target/app.jar`로 만들어집니다.
- `spring-boot-maven-plugin`: 실행 가능한 fat jar를 만들고, 레이어 정보(`layers.idx`)를 jar 안에 넣습니다.

### 2단계: 앱 코드

```java [src/main/java/com/hanbit/cafe/CafeApplication.java]
package com.hanbit.cafe;

import java.util.List;
import java.util.Map;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

// 한빛 카페 메뉴 API: 컨테이너 실습용 최소 Spring Boot 앱
@SpringBootApplication
@RestController
public class CafeApplication {

    public static void main(String[] args) {
        SpringApplication.run(CafeApplication.class, args);
    }

    @GetMapping("/menu")
    public List<Map<String, Object>> menu() {
        return List.of(
                Map.of("id", 1, "name", "아메리카노", "price", 3000),
                Map.of("id", 2, "name", "카페라테", "price", 3500));
    }

    // JVM이 컨테이너 메모리 한도를 어떻게 보는지 확인하는 용도
    @GetMapping("/jvm")
    public Map<String, Object> jvm() {
        Runtime rt = Runtime.getRuntime();
        return Map.of(
                "maxHeapMB", rt.maxMemory() / 1024 / 1024,
                "processors", rt.availableProcessors());
    }
}
```

`/jvm`은 실습용으로, JVM이 정한 최대 힙 크기와 CPU 수를 돌려줍니다. 운영 앱에는 넣지 않습니다(내부 정보 노출).

### 3단계: .dockerignore

```text [.dockerignore]
target
.git
.env
```

PC에서 IDE로 빌드한 `target` 폴더가 빌드 컨텍스트에 섞이지 않게 합니다. IDE 설정 폴더(`.idea`, `.vscode`)도 넣어 두면 좋습니다.

### 4단계: Dockerfile

```dockerfile [Dockerfile]
# syntax=docker/dockerfile:1

# 1단계: Maven으로 jar를 만든다
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /src
# Maven JVM 힙을 제한해 빌드가 메모리를 과하게 쓰지 않게 한다
ENV MAVEN_OPTS="-Xmx512m"
COPY pom.xml .
# 의존성 받기: ~/.m2 저장소를 캐시 마운트에 두어 다음 빌드에서 재사용한다
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:resolve dependency:resolve-plugins
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package

# 2단계: jar를 레이어별 폴더로 푼다(의존성과 앱 코드를 다른 레이어로)
FROM eclipse-temurin:21-jre-alpine AS extract
WORKDIR /x
COPY --from=build /src/target/app.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --launcher --destination out

# 3단계: JRE만 있는 실행 이미지
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S -g 10001 spring && adduser -S -u 10001 -G spring spring
WORKDIR /app
# 자주 바뀌지 않는 것부터 복사해야 앱 코드만 바뀔 때 앞 레이어를 재사용한다
COPY --from=extract /x/out/dependencies/ ./
COPY --from=extract /x/out/spring-boot-loader/ ./
COPY --from=extract /x/out/snapshot-dependencies/ ./
COPY --from=extract /x/out/application/ ./
USER 10001:10001
# 힙을 컨테이너 메모리 한도의 75%로 잡고, OOM이 나면 바로 종료해 재시작되게 한다
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

빌드 스테이지부터 봅니다.

| 줄 | 이유 |
|---|---|
| `maven:3.9-eclipse-temurin-21-alpine` | Maven 3.9 + JDK 21이 들어 있는 공식 이미지. PC에 설치할 필요 없음 |
| `MAVEN_OPTS="-Xmx512m"` | Maven을 돌리는 JVM의 힙 상한. BuildKit 빌드에는 `docker run --memory` 같은 컨테이너 메모리 한도를 걸 수 없어서 JVM 쪽에서 제한함 |
| `COPY pom.xml .` 후 `dependency:resolve` | 의존성 목록이 바뀌지 않으면 이 레이어는 캐시. Node.js의 "lock 파일 먼저 복사"와 같은 원리 |
| `--mount=type=cache,target=/root/.m2` | Maven 로컬 저장소를 BuildKit 캐시에 둠. **이미지에는 포함되지 않고**, `pom.xml`이 바뀌어 다시 받을 때도 이미 받은 jar는 재사용 |
| `-B` / `-q` | 배치 모드(진행 막대 없음) / 조용한 출력 |
| `-DskipTests` | 이미지 빌드 중에는 테스트를 건너뜀. 테스트는 CI의 별도 단계에서 돌리는 것을 권함 |

::: info 레이어 캐시와 캐시 마운트는 다릅니다
`dependency:resolve` 레이어 캐시는 `pom.xml`이 **한 글자라도** 바뀌면 무효가 됩니다. 그때 캐시 마운트가 없으면 수백 개 jar를 처음부터 다시 받습니다. 캐시 마운트(`/root/.m2`)는 레이어와 상관없이 BuildKit이 따로 보관하므로, 새로 추가된 라이브러리만 받습니다. 둘을 함께 쓰는 것이 가장 빠릅니다.
:::

### 레이어드 jar

Spring Boot의 fat jar를 그대로 `COPY app.jar`하면, 앱 코드 한 줄만 바뀌어도 **수십 MB짜리 jar 전체가 새 레이어**가 됩니다. 레지스트리에 푸시할 때도, 서버에서 받을 때도 그 전체를 다시 옮깁니다.

Spring Boot는 jar 안의 파일을 "얼마나 자주 바뀌는가"에 따라 네 묶음으로 나누는 기능을 제공합니다.

| 레이어 | 내용 | 바뀌는 빈도 |
|---|---|---|
| `dependencies` | 버전이 고정된 외부 라이브러리 | 의존성 업그레이드 때만 |
| `spring-boot-loader` | jar를 실행하는 Spring Boot 로더 | Spring Boot 버전을 바꿀 때만 |
| `snapshot-dependencies` | `-SNAPSHOT` 버전 라이브러리 | 자주 |
| `application` | 내 코드와 리소스 | 매번 |

`java -Djarmode=tools -jar app.jar extract --layers --launcher`가 jar를 이 네 폴더로 풉니다. 이 `tools` 모드는 Spring Boot 3.3부터 쓰는 방식입니다. 3.2 이하에서는 `-Djarmode=layertools ... extract`를 쓰고, 로더 클래스 이름도 `org.springframework.boot.loader.JarLauncher`(3.2 미만)로 다릅니다. 쓰는 버전의 공식 문서를 확인합니다.

```mermaid
flowchart TB
  subgraph img["dw-f-spring:1.0.0 레이어(아래가 먼저)"]
    l5["application 5.88kB<br/>매번 바뀜"]
    l4["snapshot-dependencies 0B"]
    l3["spring-boot-loader 400kB"]
    l2["dependencies 23.1MB<br/>거의 안 바뀜"]
    l1["eclipse-temurin:21-jre-alpine<br/>JRE + alpine"]
  end
  l1 --- l2 --- l3 --- l4 --- l5
```

실행 이미지는 아래에서부터 JRE 베이스, 의존성(23.1MB), 로더, 스냅샷 의존성, 앱 코드(5.88kB) 순으로 쌓입니다. 앱 코드만 고쳐 다시 빌드하면 맨 위 레이어만 바뀌므로, 푸시·풀할 때 수 kB만 옮기면 됩니다. 크기는 아래 `docker history`에서 실제로 확인한 값입니다.

실행 스테이지의 나머지 줄은 다음과 같습니다.

| 줄 | 이유 |
|---|---|
| `eclipse-temurin:21-jre-alpine` | JDK가 아닌 JRE. 컴파일러·도구가 없어 작고 공격 면적이 좁음 |
| `adduser ... spring` / `USER 10001:10001` | 비루트 실행. 숫자 uid로 고정 |
| `ENV JAVA_TOOL_OPTIONS=...` | JVM이 시작할 때 자동으로 읽는 옵션. 아래에서 설명 |
| `ENTRYPOINT ["java", "...JarLauncher"]` | exec 형식으로 `java`가 PID 1. 풀린 폴더를 Spring Boot 로더로 실행 |

### 5단계: 빌드

```bash
docker build -t dw-f-spring:1.0.0 .
```

이 위키 환경에서 처음 빌드는 베이스 이미지 받기를 포함해 약 47초 걸렸습니다. 그중 의존성 받기(`dependency:resolve`)가 약 22초, `package`가 약 5.5초였습니다(`--progress=plain`의 `DONE` 시간 기준). 네트워크 속도에 따라 크게 다릅니다.

```bash
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' --filter reference='dw-f-spring'
docker history --format '{{.Size}}\t{{.CreatedBy}}' dw-f-spring:1.0.0
```

```text
dw-f-spring:1.0.0 238MB
```

```text
0B	ENTRYPOINT ["java" "org.springframework.boot…
0B	EXPOSE 8080/tcp
0B	ENV JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=7…
0B	USER 10001:10001
5.88kB	COPY /x/out/application/ ./ # buildkit
0B	COPY /x/out/snapshot-dependencies/ ./ # buil…
400kB	COPY /x/out/spring-boot-loader/ ./ # buildkit
23.1MB	COPY /x/out/dependencies/ ./ # buildkit
0B	WORKDIR /app
3.06kB	RUN /bin/sh -c addgroup -S -g 10001 spring &…
...
```

(베이스 이미지 레이어는 줄였습니다.) 전체 238MB 중 약 23.5MB가 앱과 의존성이고, 나머지는 JRE 베이스입니다. Maven, JDK, 소스, `~/.m2`(수백 MB)는 하나도 들어가지 않았습니다.

### 6단계: 실행과 확인

```bash
docker run -d --name dw-f-spring --memory 512m -p 127.0.0.1:9364:8080 dw-f-spring:1.0.0
docker logs dw-f-spring
```

```text
Picked up JAVA_TOOL_OPTIONS: -XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError
...
2026-12-01T03:00:56.194Z  INFO 1 --- [           main] com.hanbit.cafe.CafeApplication          : Starting CafeApplication v1.0.0 using Java 21.0.13.1 with PID 1 (/app/BOOT-INF/classes started by spring ...)
...
2026-12-01T03:00:59.073Z  INFO 1 --- [           main] o.s.b.w.embedded.tomcat.TomcatWebServer  : Tomcat started on port 8080 (http) with context path '/'
2026-12-01T03:00:59.088Z  INFO 1 --- [           main] com.hanbit.cafe.CafeApplication          : Started CafeApplication in 3.344 seconds (process running for 3.641)
```

(필요한 줄만 남겼습니다.)

- 첫 줄: JVM이 `JAVA_TOOL_OPTIONS`를 읽었다는 표시입니다.
- `with PID 1`: `java`가 PID 1입니다. `started by spring`: 비루트 사용자로 실행 중입니다.
- 약 3.3초 만에 시작했습니다.

```bash
curl -s localhost:9364/menu
curl -s localhost:9364/actuator/health
curl -s localhost:9364/jvm
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' dw-f-spring
```

```text
[{"price":3000,"id":1,"name":"아메리카노"},{"price":3500,"id":2,"name":"카페라테"}]
{"status":"UP"}
{"maxHeapMB":371,"processors":12}
dw-f-spring 126.9MiB / 512MiB
```

- JSON 필드 순서가 코드와 다른 것은 `Map.of`가 순서를 보장하지 않기 때문이며 정상입니다.
- `/actuator/health`가 `UP`이면 헬스 체크에 쓸 수 있습니다.
- `maxHeapMB: 371`: 512MB 한도의 약 75%입니다(JVM이 일부를 다르게 계산해 정확히 384가 아님). 아래에서 자세히 봅니다.
- `processors: 12`는 이 PC의 CPU 수입니다. `--cpus`를 걸면 JVM이 그 값에 맞춰 줄여 봅니다.
- 시작 직후 메모리 사용량은 약 127MiB였습니다.

### JVM과 컨테이너 메모리

JVM은 시작할 때 "내가 쓸 수 있는 메모리"를 보고 힙 최대 크기를 정합니다. JDK 10 이후(8u191 이후 백포트 포함)의 JVM은 **컨테이너 메모리 한도(cgroup)를 인식**합니다. 옵션을 주지 않으면 기본으로 그 한도의 **25%** 를 최대 힙으로 잡습니다.

옵션을 비우고 실행해 확인합니다.

```bash
docker run --rm --memory 512m -e JAVA_TOOL_OPTIONS= --entrypoint java dw-f-spring:1.0.0 -XX:+PrintFlagsFinal -version
```

```text
...
   size_t MaxHeapSize                              = 134217728                                 {product} {ergonomic}
...
```

```bash
docker run --rm --memory 512m --entrypoint java dw-f-spring:1.0.0 -XX:+PrintFlagsFinal -version
```

```text
Picked up JAVA_TOOL_OPTIONS: -XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError
...
   size_t MaxHeapSize                              = 402653184                                 {product} {ergonomic}
...
```

(`MaxHeapSize` 줄만 남겼습니다.)

| 설정 | `--memory 512m`일 때 최대 힙 |
|---|---|
| 기본(25%) | 134217728바이트 = 128MB |
| `-XX:MaxRAMPercentage=75` | 402653184바이트 = 384MB |

기본 25%는 컨테이너 하나에 앱 하나만 도는 경우 너무 보수적이라, 메모리를 남겨 두고도 힙이 모자라 `OutOfMemoryError`가 날 수 있습니다. 반대로 100%에 가깝게 잡으면 안 됩니다.

```mermaid
flowchart LR
  subgraph lim["컨테이너 메모리 한도 512MB"]
    heap["힙 최대 384MB<br/>MaxRAMPercentage=75"]
    nonheap["힙 밖 약 128MB<br/>메타스페이스 · 스레드 스택<br/>코드 캐시 · 다이렉트 버퍼"]
  end
  heap -->|"힙 부족"| oome["OutOfMemoryError<br/>ExitOnOutOfMemoryError로 종료"]
  nonheap -->|"한도 초과"| kill["커널 OOM Killer<br/>종료 코드 137"]
```

JVM은 힙 말고도 클래스 정보(메타스페이스), 스레드마다의 스택, JIT 코드 캐시, 네트워크 버퍼 같은 **힙 밖 메모리**를 씁니다. 힙을 한도의 75% 정도로 두고 나머지를 힙 밖에 남겨 둡니다. 힙이 모자라면 JVM이 `OutOfMemoryError`를 내고, 힙과 힙 밖을 합친 사용량이 한도를 넘으면 커널이 프로세스를 강제로 죽여 종료 코드 137이 됩니다.

- `-XX:MaxRAMPercentage=75`: 일반적인 출발점입니다. 스레드를 많이 쓰거나 다이렉트 버퍼를 많이 쓰는 앱은 낮추고, 메모리 사용량을 보며 조정합니다.
- `-XX:+ExitOnOutOfMemoryError`: 힙 OOM이 나면 어정쩡하게 살아 있지 말고 즉시 종료합니다. 재시작 정책(`restart: unless-stopped` 등)이 새로 띄웁니다.
- `-Xmx384m`처럼 고정 값을 써도 되지만, 그러면 컨테이너 한도를 바꿀 때 두 곳을 함께 고쳐야 합니다. 비율로 두면 한도만 바꾸면 됩니다.
- `JAVA_TOOL_OPTIONS`는 이미지에 기본값으로 두고, 실행할 때 `-e JAVA_TOOL_OPTIONS=...`로 덮어쓸 수 있습니다.

### 우아한 종료

```bash
docker stop dw-f-spring
docker logs dw-f-spring
docker rm dw-f-spring
```

```text
dw-f-spring
...
2026-12-01T03:01:12.995Z  INFO 1 --- [ionShutdownHook] o.s.b.w.e.tomcat.GracefulShutdown        : Commencing graceful shutdown. Waiting for active requests to complete
2026-12-01T03:01:12.999Z  INFO 1 --- [tomcat-shutdown] o.s.b.w.e.tomcat.GracefulShutdown        : Graceful shutdown complete
```

`docker stop`이 약 0.8초 만에 끝났고, Tomcat이 처리 중인 요청을 기다린 뒤 종료했습니다. `java`가 exec 형식으로 PID 1이어서 SIGTERM을 직접 받았고, Spring Boot 3.4는 우아한 종료(graceful shutdown)가 기본으로 켜져 있습니다(Spring Boot 2.3에서 도입되어 `server.shutdown=graceful`로 켜던 기능이 3.4부터 기본값). 오래 걸리는 요청이 있다면 `spring.lifecycle.timeout-per-shutdown-phase`와 `docker stop -t`(또는 Compose `stop_grace_period`)를 함께 늘립니다.

### Compose로 실행할 때

```yaml [compose.yaml]
name: dw-f-spring
services:
  api:
    image: dw-f-spring:1.0.0
    ports:
      - "127.0.0.1:9364:8080"
    mem_limit: 512m
    environment:
      JAVA_TOOL_OPTIONS: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
      SPRING_PROFILES_ACTIVE: prod
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:8080/actuator/health"]
      interval: 15s
      timeout: 3s
      start_period: 30s
      retries: 3
    restart: unless-stopped
```

- `start_period: 30s`: JVM은 시작이 느리므로 그동안의 실패는 셈하지 않습니다.
- `wget`: `eclipse-temurin:21-jre-alpine`은 alpine 기반이라 busybox `wget`이 있습니다. 데비안 기반(`-jammy` 등) 이미지에는 `wget`·`curl`이 없을 수 있어 다른 방법이 필요합니다.
- DB 비밀번호 같은 설정은 [시크릿 관리](../part7-security/03-secrets)처럼 `secrets`나 `.env`로 넘기고 이 파일에 쓰지 않습니다.

## 자주 하는 실수

### 1. 런타임 이미지에 JDK·Maven을 그대로 씀

```dockerfile
FROM maven:3.9-eclipse-temurin-21-alpine
COPY . .
RUN mvn package
CMD ["java", "-jar", "target/app.jar"]
```

- **원인**: 빌드 도구와 소스, `~/.m2` 캐시가 모두 실행 이미지에 남습니다. 크고, 공격자가 쓸 도구(컴파일러)도 들어 있습니다.
- **해결**: 멀티 스테이지로 나누고 실행 스테이지는 `-jre` 이미지를 씁니다.

### 2. 소스만 고쳤는데 의존성을 매번 다시 받음

- **원인**: `COPY . .` 다음에 `mvn package`를 해서 소스가 바뀔 때마다 의존성 받기부터 다시 하고, 캐시 마운트도 없습니다.
- **해결**: `pom.xml`만 먼저 복사해 `dependency:resolve`를 하고, `--mount=type=cache,target=/root/.m2`를 붙입니다.

### 3. 컨테이너가 종료 코드 137로 죽음

```text
137
```

- **원인**: 힙을 한도에 가깝게 잡았거나(`-Xmx`를 한도와 같게), 힙 밖 메모리가 커서 컨테이너 한도를 넘었습니다. 커널이 프로세스를 죽입니다. `docker inspect`의 `State.OOMKilled`가 `true`인지 봅니다.
- **해결**: `-XX:MaxRAMPercentage=75` 정도로 힙에 여유를 두고, 그래도 모자라면 컨테이너 한도를 올립니다. [리소스 제한](../part6-operations/02-resource-limits)을 참고합니다.

### 4. 빌드 중 Docker Desktop이 느려지거나 멈춤

- **원인**: Maven(JVM)이 기본 설정으로 메모리를 많이 잡고, 다른 무거운 컨테이너와 동시에 돌았습니다. BuildKit 빌드에는 `--memory` 같은 컨테이너 한도를 직접 걸 수 없습니다.
- **해결**: `MAVEN_OPTS=-Xmx512m`처럼 빌드 JVM 힙을 제한하고, 다른 무거운 컨테이너를 내린 뒤 빌드합니다. 그래도 부족하면 Docker Desktop의 메모리 설정을 검토합니다(설정 변경은 PC의 다른 작업에도 영향을 주므로 주의합니다).

### 5. 레이어드 jar 추출 명령 오류

```text
Error: Could not find or load main class org.springframework.boot.loader.launch.JarLauncher
```

(형태 예시입니다. Spring Boot 3.2 미만 jar를 3.2 이상용 로더 이름으로 실행할 때 나는 오류입니다.)

- **원인**: Spring Boot 버전에 따라 `jarmode` 이름(`layertools`/`tools`)과 로더 클래스 이름이 다릅니다.
- **해결**: `pom.xml`의 Spring Boot 버전을 확인하고 그 버전 문서의 "Container Images" 장에 있는 명령을 씁니다.

## 직접 해 보기

### 문제 1 ⭐ 메모리 한도 바꾸기

`dw-f-spring:1.0.0`을 `--memory 768m`으로 띄우고 `/jvm`의 `maxHeapMB`를 확인해 보세요. 예상 값은 얼마인가요?

::: details 정답 보기

```bash
docker run -d --name dw-f-spring --memory 768m -p 127.0.0.1:9364:8080 dw-f-spring:1.0.0
curl -s localhost:9364/jvm
docker rm -f dw-f-spring
```

768MB의 75%인 576MB 근처(JVM 계산 방식에 따라 조금 작게)가 나옵니다. 이미지를 다시 빌드하지 않고 한도만 바꿔도 힙이 따라 바뀝니다.
:::

### 문제 2 ⭐ 비루트 확인

실행 중인 `dw-f-spring` 컨테이너의 사용자와 PID 1 프로세스를 확인해 보세요.

::: details 정답 보기

```bash
docker exec dw-f-spring id
docker exec dw-f-spring ps -o user,pid,args
```

```text
uid=10001(spring) gid=10001(spring) groups=10001(spring)
```

PID 1은 `java org.springframework.boot.loader.launch.JarLauncher`입니다.
:::

### 문제 3 ⭐⭐ 힙 비율 덮어쓰기

이미지를 다시 빌드하지 않고 힙을 한도의 50%로 바꿔 `--memory 512m`에서 실행해 보세요. `MaxHeapSize`가 어떻게 바뀌나요?

::: details 정답 보기

```bash
docker run --rm --memory 512m -e JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50" --entrypoint java dw-f-spring:1.0.0 -XX:+PrintFlagsFinal -version
```

`MaxHeapSize`가 약 256MB(268435456바이트 근처)로 나옵니다. 환경 변수가 이미지의 `ENV` 값을 덮어씁니다.
:::

### 문제 4 ⭐⭐ 어느 레이어가 바뀌나

`CafeApplication.java`의 메뉴 가격만 바꿔 `dw-f-spring:1.0.1`로 다시 빌드한다면, 실행 이미지의 어느 레이어가 새로 만들어지고 어느 레이어는 캐시를 쓸까요? (Maven 빌드가 무거우므로 실제로 다시 빌드하지 않아도 됩니다.)

::: details 정답 보기

- 빌드 스테이지: `COPY pom.xml`과 `dependency:resolve`는 캐시, `COPY src` 이후 `mvn package`는 다시 실행(캐시 마운트로 의존성은 재사용).
- 추출 스테이지: jar가 바뀌었으므로 다시 실행.
- 실행 이미지: `dependencies`(23.1MB), `spring-boot-loader`, `snapshot-dependencies` 레이어는 내용이 같으므로 **같은 레이어**로 재사용되고, `application` 레이어(수 kB)만 새로 만들어집니다.

레지스트리에 푸시할 때도 바뀐 수 kB 레이어만 올라갑니다.
:::

### 문제 5 ⭐⭐⭐ OOM 관찰

`dw-f-spring:1.0.0`을 `--memory 160m`으로 띄우면 어떻게 될지 예상하고, 실제로 실행해 `docker inspect`로 상태를 확인해 보세요(작은 한도라 다른 작업에 영향을 주지 않습니다).

::: details 정답 보기

```bash
docker run -d --name dw-f-oom --memory 160m dw-f-spring:1.0.0
docker logs dw-f-oom
docker inspect --format '{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}}' dw-f-oom
docker rm -f dw-f-oom
```

힙은 한도의 75%(약 120MB)로 잡히지만, Spring Boot와 Tomcat이 시작하며 쓰는 힙 밖 메모리까지 합치면 한도에 가까워집니다. 결과는 앱과 JVM 버전에 따라 "느리지만 뜬다", "힙 OOM으로 `ExitOnOutOfMemoryError` 종료", "커널 OOM으로 137 종료" 중 하나로 나올 수 있습니다. 어떤 경우인지 로그와 `OOMKilled` 값으로 구분하는 것이 이 문제의 목표입니다. 이 위키 환경에서는 이 문제를 실행하지 않았으므로 결과를 직접 확인합니다.
:::

## 확인 퀴즈

1. 실행 이미지에 JDK 대신 JRE를 쓰는 이유는?
2. `--mount=type=cache,target=/root/.m2`가 이미지 크기에 영향을 주지 않는 이유는?
3. 레이어드 jar에서 `application` 레이어를 맨 마지막에 복사하는 이유는?
4. 옵션 없이 `--memory 512m`으로 실행한 JVM의 최대 힙은 대략 얼마이고, 왜 그런가요?
5. `MaxRAMPercentage`를 100에 가깝게 잡으면 안 되는 이유는?

::: details 정답 보기

1. 실행에는 컴파일러·개발 도구가 필요 없으므로, 이미지가 작아지고 공격 면적이 줄어듭니다.
2. 캐시 마운트는 그 `RUN` 동안만 붙는 BuildKit의 별도 저장 공간이라 레이어에 기록되지 않기 때문입니다.
3. 가장 자주 바뀌는 것을 마지막에 두어야 그 위 레이어만 바뀌고, 앞의 큰 의존성 레이어를 캐시·재사용할 수 있기 때문입니다.
4. 약 128MB입니다. 컨테이너 한도를 인식하는 JVM은 기본으로 한도의 25%를 최대 힙으로 잡습니다.
5. JVM은 힙 밖 메모리(메타스페이스, 스레드 스택, 코드 캐시, 버퍼)도 쓰므로, 힙을 한도 가까이 잡으면 합계가 한도를 넘어 커널 OOM(137)으로 죽기 때문입니다.
:::

## 정리

- Maven 빌드 스테이지(`maven:3.9-eclipse-temurin-21-alpine`) → 실행 스테이지(`eclipse-temurin:21-jre-alpine`)로 나눠 도구와 캐시를 실행 이미지에서 뺍니다.
- `pom.xml`을 먼저 복사해 의존성을 받고, `~/.m2` 캐시 마운트로 빌드 사이에 재사용합니다. 빌드 JVM은 `MAVEN_OPTS`로 제한합니다.
- 레이어드 jar(`-Djarmode=tools extract --layers`, Spring Boot 3.3+)로 의존성과 앱 코드를 다른 레이어에 둬 업데이트를 수 kB로 줄입니다.
- JVM은 컨테이너 한도를 인식하고 기본 25%를 힙으로 씁니다. `-XX:MaxRAMPercentage=75`와 `ExitOnOutOfMemoryError`가 일반적인 출발점입니다.
- 비루트 숫자 uid, exec 형식 `ENTRYPOINT`, Actuator 헬스 체크로 운영 준비를 마칩니다.

## 다음 단계

[nginx 리버스 프록시 앞에 두기](./03-nginx-reverse-proxy)에서 앱 두 개 앞에 nginx를 세우고 Compose로 묶습니다.
