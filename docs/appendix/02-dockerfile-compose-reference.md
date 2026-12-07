---
title: Dockerfile · Compose 레퍼런스 요약
---

# Dockerfile · Compose 레퍼런스 요약

Dockerfile 명령어와 compose.yaml 키를 한 줄 설명과 짧은 예로 모았습니다. 모든 옵션을 담은 것은 아니며, 전체 목록은 공식 문서의 Dockerfile reference와 Compose file reference(참고 자료 참고)에 있습니다. 기준은 Docker Engine 25.0(BuildKit 기본) · Compose v2.24입니다.

## Dockerfile

자세히: [첫 Dockerfile](../part2-dockerfile/01-first-dockerfile), [명령어 자세히](../part2-dockerfile/02-instructions), [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)

### 빌드에서 실행까지 명령어의 자리

```mermaid
flowchart LR
  subgraph build["빌드 시점에 쓰임"]
    from["FROM · ARG"] --> run["RUN · COPY · ADD · WORKDIR"]
  end
  subgraph meta["이미지에 기록만 됨"]
    env["ENV · LABEL · EXPOSE · USER<br/>VOLUME · HEALTHCHECK · STOPSIGNAL"]
  end
  subgraph start["컨테이너 시작 시점"]
    ep["ENTRYPOINT + CMD"]
  end
  build --> meta --> start
```

`FROM`·`RUN`·`COPY`처럼 빌드할 때 실제로 일을 하는 명령, `ENV`·`EXPOSE`·`USER`처럼 이미지 설정으로 기록되는 명령, `ENTRYPOINT`·`CMD`처럼 컨테이너를 시작할 때 실행할 것을 정하는 명령으로 나뉩니다. `ENV`와 `USER`는 기록되면서 이후 빌드 단계에도 적용됩니다.

### 명령어 표

| 명령어 | 한 줄 설명 | 예 |
|---|---|---|
| `FROM` | 베이스 이미지. 멀티 스테이지면 `AS 이름`으로 단계 이름 | `FROM node:22-alpine AS build` |
| `RUN` | 빌드 중 명령 실행, 결과가 레이어가 됨 | `RUN apk add --no-cache curl` |
| `COPY` | 빌드 컨텍스트(또는 다른 단계)의 파일을 이미지로 복사 | `COPY package*.json ./` |
| `COPY --from` | 다른 스테이지·이미지에서 복사 | `COPY --from=build /app/dist ./dist` |
| `COPY --chown` / `--chmod` | 복사하며 주인·권한 지정(`--chmod`는 BuildKit) | `COPY --chown=app:app . .` |
| `ADD` | `COPY` + 원격 URL 받기·로컬 tar 자동 풀기. 특별한 이유 없으면 `COPY` | `ADD app.tar.gz /opt/` |
| `WORKDIR` | 이후 명령의 작업 폴더(없으면 만듦) | `WORKDIR /app` |
| `ENV` | 환경 변수. 빌드 이후 단계와 실행 시 모두 적용 | `ENV NODE_ENV=production` |
| `ARG` | 빌드할 때만 쓰는 변수. `--build-arg`로 덮어씀 | `ARG APP_VERSION=1.0` |
| `EXPOSE` | 앱이 쓰는 포트를 **문서로** 남김(포트를 열지 않음) | `EXPOSE 8080` |
| `USER` | 이후 명령과 실행 사용자 | `USER 10001` |
| `CMD` | 시작 명령(또는 ENTRYPOINT의 기본 인자). 마지막 하나만 유효 | `CMD ["node", "server.js"]` |
| `ENTRYPOINT` | 항상 실행할 프로그램. `docker run` 인자가 뒤에 붙음 | `ENTRYPOINT ["/entrypoint.sh"]` |
| `HEALTHCHECK` | 상태 검사 명령과 주기 | `HEALTHCHECK --interval=30s CMD wget -qO- http://localhost:8080/health \|\| exit 1` |
| `VOLUME` | 이 경로를 익명 볼륨으로 만들라는 표시 | `VOLUME /var/lib/data` |
| `LABEL` | 이미지 메타데이터(키=값) | `LABEL org.opencontainers.image.source="https://example.com/repo"` |
| `STOPSIGNAL` | `docker stop`이 보낼 시그널 | `STOPSIGNAL SIGQUIT` |
| `SHELL` | 셸 형식 명령에 쓸 셸(Windows 컨테이너에서 주로) | `SHELL ["/bin/bash", "-c"]` |
| `ONBUILD` | 이 이미지를 FROM으로 쓰는 쪽 빌드 때 실행할 명령 | `ONBUILD COPY . /app` |

### 셸 형식과 exec 형식

| 형식 | 예 | 특징 |
|---|---|---|
| exec 형식(권장) | `CMD ["node", "server.js"]` | 앱이 PID 1, 시그널을 직접 받음. 변수 치환 없음 |
| 셸 형식 | `CMD node server.js` | `/bin/sh -c`로 실행. 변수 치환 되지만 시그널이 앱에 전달되지 않을 수 있음 |

exec 형식은 반드시 **큰따옴표** JSON 배열이어야 합니다. 작은따옴표를 쓰면 셸 형식으로 해석됩니다.

### CMD와 ENTRYPOINT 조합

| ENTRYPOINT | CMD | `docker run 이미지` 실행 결과 | `docker run 이미지 -v` 실행 결과 |
|---|---|---|---|
| 없음 | `["nginx", "-g", "daemon off;"]` | `nginx -g daemon off;` | `-v`(CMD가 통째로 바뀜) |
| `["python3", "app.py"]` | 없음 | `python3 app.py` | `python3 app.py -v` |
| `["python3", "app.py"]` | `["--port", "8080"]` | `python3 app.py --port 8080` | `python3 app.py -v` |

### BuildKit 전용 문법(자주 쓰는 것)

자세히: [BuildKit과 buildx](../part2-dockerfile/06-buildkit)

| 문법 | 한 줄 설명 | 예 |
|---|---|---|
| `# syntax=docker/dockerfile:1` | 파일 맨 위. 최신 Dockerfile 문법 사용 선언 | 첫 줄에 적음 |
| `RUN --mount=type=cache` | 패키지 캐시 폴더를 빌드 사이에 재사용 | `RUN --mount=type=cache,target=/root/.m2 mvn package` |
| `RUN --mount=type=secret` | 비밀 파일을 이미지에 남기지 않고 빌드 중에만 사용 | `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci` |
| `RUN --mount=type=bind` | 컨텍스트 파일을 복사 없이 잠깐 붙임 | `RUN --mount=type=bind,source=go.mod,target=go.mod go mod download` |
| `TARGETPLATFORM` 등 | 멀티 플랫폼 빌드용 자동 빌드 인자 | `ARG TARGETARCH` |

### 짧은 예: 멀티 스테이지

```dockerfile [Dockerfile]
# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

### .dockerignore 문법

| 패턴 | 뜻 |
|---|---|
| `node_modules` | 그 이름의 파일·폴더(컨텍스트 루트 기준) |
| `**/*.log` | 모든 하위 폴더의 `.log` |
| `*.md` | 루트의 `.md` |
| `!README.md` | 앞에서 뺀 것 중 다시 포함 |
| `# 주석` | 주석 |

## Compose 파일(compose.yaml)

자세히: [Compose가 왜 필요한가와 compose.yaml 구조](../part5-compose/01-why-compose), [Compose의 네트워크와 볼륨](../part5-compose/03-networks-volumes), [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)

파일 이름은 `compose.yaml`을 권장합니다(`compose.yml`, `docker-compose.yaml`, `docker-compose.yml`도 찾음). 들여쓰기는 스페이스만 씁니다.

### 구조

```mermaid
flowchart TD
  root["compose.yaml"] --> name["name<br/>프로젝트 이름"]
  root --> svc["services<br/>컨테이너 정의"]
  root --> vol["volumes<br/>이름 있는 볼륨"]
  root --> net["networks<br/>네트워크"]
  root --> sec["secrets · configs"]
  svc --> s1["web"]
  svc --> s2["db"]
  s1 --> k["image · build · ports · environment<br/>volumes · depends_on · healthcheck ..."]
```

최상위에는 프로젝트 이름, 서비스, 볼륨, 네트워크, 시크릿·설정이 오고, 각 서비스 아래에 이미지·포트·환경 변수 같은 키가 옵니다.

### 최상위 키

| 키 | 한 줄 설명 | 예 |
|---|---|---|
| `name` | 프로젝트 이름(컨테이너·네트워크 이름 앞에 붙음) | `name: dw-shop` |
| `services` | 서비스(컨테이너) 정의 | `services:` 아래 서비스 이름들 |
| `volumes` | 이름 있는 볼륨 선언. 서비스에서 쓰려면 여기 선언 필수 | `volumes:` 아래 `dbdata:` |
| `networks` | 네트워크 선언. 없으면 `프로젝트_default` 하나 자동 생성 | `networks:` 아래 `backend:` |
| `secrets` | 시크릿 파일 선언 | `secrets:` 아래 `db_password: { file: ./db_password.txt }` |
| `configs` | 설정 파일 선언 | `configs:` 아래 `nginx_conf: { file: ./nginx.conf }` |
| `include` | 다른 compose 파일 포함(Compose v2.20 이후) | `include:` 아래 `- ./db/compose.yaml` |
| `version` | **쓰지 않음.** Compose v2는 무시하며 새 버전은 경고를 냄 | 지웁니다 |
| `x-이름` | 확장 필드. YAML 앵커로 공통 설정 재사용 | `x-common: &common` |

### 서비스 주요 키

| 키 | 한 줄 설명 | 예 |
|---|---|---|
| `image` | 쓸 이미지(build와 함께 쓰면 빌드 결과의 이름) | `image: nginx:1.27-alpine` |
| `build` | 빌드 컨텍스트·Dockerfile·인자 | `build: { context: ., dockerfile: Dockerfile, args: { VER: "1.0" } }` |
| `container_name` | 컨테이너 이름 고정(확장·충돌 주의) | `container_name: dw-web` |
| `command` | CMD 덮어쓰기 | `command: ["npm", "run", "dev"]` |
| `entrypoint` | ENTRYPOINT 덮어쓰기 | `entrypoint: ["/entrypoint.sh"]` |
| `ports` | 호스트:컨테이너 포트 | `- "8080:80"` |
| `expose` | 다른 서비스에만 알리는 포트(문서용) | `- "3000"` |
| `environment` | 환경 변수(목록 또는 맵) | `NODE_ENV: production` |
| `env_file` | 환경 변수 파일 | `env_file: .env.web` |
| `volumes` | 볼륨·바인드 마운트 | `- dbdata:/var/lib/postgresql/data`, `- ./src:/app/src` |
| `networks` | 붙을 네트워크 | `- backend` |
| `depends_on` | 시작 순서와 조건 | `db: { condition: service_healthy }` |
| `healthcheck` | 상태 검사 | `test: ["CMD-SHELL", "pg_isready -U postgres"]` |
| `restart` | 재시작 정책 | `restart: unless-stopped` |
| `profiles` | 프로필을 켰을 때만 실행 | `profiles: ["tools"]` |
| `user` | 실행 사용자 | `user: "10001"` |
| `working_dir` | 작업 폴더 | `working_dir: /app` |
| `mem_limit` / `cpus` | 메모리·CPU 한도 | `mem_limit: 256m`, `cpus: 0.5` |
| `deploy.resources.limits` | 한도(Swarm 방식 표기, Compose v2도 적용) | `memory: 256M` |
| `deploy.replicas` | 복제 수 | `replicas: 2` |
| `logging` | 로그 드라이버·옵션 | `options: { max-size: "10m", max-file: "3" }` |
| `secrets` | 서비스에 시크릿 붙이기(`/run/secrets/이름`) | `- db_password` |
| `read_only` | 루트 파일 시스템 읽기 전용 | `read_only: true` |
| `tmpfs` | 메모리 임시 폴더 | `- /tmp` |
| `init` | init 프로세스 사용 | `init: true` |
| `stop_grace_period` | 종료 유예 시간 | `stop_grace_period: 30s` |
| `extra_hosts` | `/etc/hosts` 항목 추가 | `- "host.docker.internal:host-gateway"` |

### depends_on 조건

| 조건 | 뜻 |
|---|---|
| `service_started` | 시작만 되면(기본값) |
| `service_healthy` | 헬스 체크가 healthy가 되면 |
| `service_completed_successfully` | 그 서비스가 종료 코드 0으로 끝나면(DB 마이그레이션 같은 일회성 작업) |

### 짧은 예

```yaml [compose.yaml]
name: dw-shop
services:
  web:
    build: .
    image: dw-shop-web:1.0
    ports:
      - "8080:8080"
    environment:
      DB_HOST: db
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
  db:
    image: postgres:15-alpine
    environment:
      # 예시 값입니다. 실제 비밀번호는 .env나 시크릿으로 넘기고 이 파일에 적지 않습니다.
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - dbdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  dbdata:
```

### 변수 치환 문법

| 문법 | 뜻 |
|---|---|
| `${VAR}` | 값 치환(`.env` 또는 셸 환경 변수) |
| `${VAR:-기본값}` | 비었거나 없으면 기본값 |
| `${VAR-기본값}` | 없을 때만 기본값 |
| `${VAR:?오류 문장}` | 비었거나 없으면 오류로 중단 |
| `$$` | 문자 `$` 그대로 |

치환 결과는 `docker compose config`로 확인합니다.
