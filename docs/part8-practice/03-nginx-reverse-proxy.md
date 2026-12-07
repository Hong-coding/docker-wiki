---
title: nginx 리버스 프록시 앞에 두기
---

# nginx 리버스 프록시 앞에 두기

<LessonMeta level="실전" :minutes="50" prev="Spring Boot 앱을 Maven 빌드 스테이지와 JRE 실행 이미지로 나누고, MaxRAMPercentage로 JVM 메모리를 컨테이너 한도에 맞췄습니다." />

## 이번에 배울 것

- 리버스 프록시(reverse proxy)가 무엇이고 왜 앱 앞에 두는지
- nginx 설정의 기본 구조: `upstream`, `server`, `location`, `proxy_pass`
- `proxy_pass` 주소 끝의 `/` 하나가 경로를 어떻게 바꾸는지
- 프록시 헤더(`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`)를 넘기는 이유
- Compose로 앱 두 개 + nginx를 묶고, 헬스 체크가 끝난 뒤 nginx를 띄우기
- 부하 분산(라운드 로빈)과 앱 하나가 죽었을 때의 동작 확인
- 설정 검사(`nginx -t`)와 무중단 설정 다시 읽기(`nginx -s reload`)

## 먼저 알아 둘 것

- [Node.js 앱 컨테이너화](./01-node-app)에서 만든 `dw-f-node:1.0.0` 이미지. 이 레슨에서 이 이미지로 앱 두 개를 띄웁니다. 아직 없다면 01 레슨의 빌드를 먼저 합니다.
- [사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network): Compose 서비스 이름이 그대로 호스트 이름이 됩니다.
- [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)의 `condition: service_healthy`.
- 실습 폴더: `C:\docker-practice\practice\proxy`(macOS·Linux `~/docker-practice/practice/proxy`), 그 아래 `nginx` 폴더.

### 용어

| 용어 | 뜻 |
|---|---|
| 리버스 프록시 | 클라이언트 대신 **서버 쪽 앞에** 서서 요청을 받아 뒤의 앱에 전달하는 서버 |
| 업스트림(upstream) | 프록시가 요청을 넘겨주는 뒤쪽 서버(들) |
| 부하 분산(load balancing) | 여러 업스트림에 요청을 나눠 보내는 것 |
| 라운드 로빈 | 차례대로 돌아가며 하나씩 보내는 분산 방식. nginx `upstream`의 기본값 |
| TLS 종료(termination) | HTTPS 암호화를 프록시에서 풀고, 뒤의 앱과는 HTTP로 통신하는 구성 |

## 비유로 이해하기

리버스 프록시는 **식당의 안내 데스크**입니다.

- 손님(브라우저)은 주방(앱)이 몇 개인지, 어디 있는지 모릅니다. 입구(80/443 포트) 하나만 압니다.
- 안내 데스크(nginx)는 주문서의 내용(URL 경로)을 보고 "파스타는 2번 주방, 음료는 바"처럼 알맞은 곳으로 보냅니다(`location`).
- 같은 일을 하는 주방이 두 개면 번갈아 주문을 넣습니다(라운드 로빈). 한 주방이 문을 닫으면 다른 주방으로만 보냅니다.
- 주문서를 넘길 때 "창가 3번 테이블 손님(원래 클라이언트 IP)", "포장 주문(HTTPS였음)" 같은 메모를 붙여 줍니다. 주방은 이 메모(프록시 헤더)가 없으면 모든 주문이 안내 데스크에서 온 줄 압니다.

## 개념 설명

### 전체 구성

```mermaid
flowchart LR
  user["브라우저 · curl"] -->|"localhost:9365"| proxy["proxy<br/>nginx:1.27-alpine<br/>포트 80"]
  subgraph net["Compose 기본 네트워크 dw-f-proxy_default"]
    proxy -->|"/api/ 번갈아"| a["app-a<br/>dw-f-node:1.0.0<br/>APP_NAME=cafe-a"]
    proxy -->|"/api/ 번갈아"| b["app-b<br/>dw-f-node:1.0.0<br/>APP_NAME=cafe-b"]
    proxy -->|"/a/"| a
    proxy -->|"/b/"| b
  end
```

호스트에 열린 포트는 nginx의 9365 하나뿐입니다. 앱 두 개는 포트를 호스트에 열지 않고 Compose 네트워크 안에서만 3000번으로 듣습니다. `/api/`로 온 요청은 두 앱에 번갈아, `/a/`와 `/b/`는 각각 한 앱으로만 갑니다.

리버스 프록시를 두면 다음을 얻습니다.

- **입구 하나**: 앱이 몇 개든 바깥에는 80/443 하나만 엽니다. 앱 포트를 숨겨 공격 면적이 줄어듭니다.
- **부하 분산과 장애 우회**: 같은 앱을 여러 개 띄워 나눠 받고, 하나가 죽어도 서비스가 이어집니다.
- **TLS 종료**: 인증서를 nginx 한 곳에서 관리하고, 앱은 HTTP만 다룹니다.
- **공통 처리**: 요청 크기 제한, 정적 파일, 압축, 접근 로그, 헤더 정리를 앱마다 구현하지 않고 한 곳에서 합니다.

### 1단계: compose.yaml

```yaml [compose.yaml]
name: dw-f-proxy
services:
  app-a:
    image: dw-f-node:1.0.0
    environment:
      APP_NAME: cafe-a
    mem_limit: 256m
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/healthz"]
      interval: 5s
      timeout: 3s
      retries: 3
  app-b:
    image: dw-f-node:1.0.0
    environment:
      APP_NAME: cafe-b
    mem_limit: 256m
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/healthz"]
      interval: 5s
      timeout: 3s
      retries: 3
  proxy:
    image: nginx:1.27-alpine
    ports:
      - "127.0.0.1:9365:80"
    volumes:
      - ./nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
    mem_limit: 256m
    depends_on:
      app-a:
        condition: service_healthy
      app-b:
        condition: service_healthy
```

- `app-a`, `app-b`: 같은 이미지를 `APP_NAME`만 바꿔 두 개 띄웁니다. `ports`가 없으므로 호스트에서 직접 접속할 수 없습니다.
- `healthcheck`: 이미지에 이미 `HEALTHCHECK`(30초 간격)가 있지만, 실습에서 빨리 `healthy`가 되도록 5초 간격으로 덮어썼습니다.
- `proxy`의 `volumes`: 우리가 쓴 nginx 설정 파일을 공식 이미지의 기본 설정 위치에 읽기 전용(`:ro`)으로 붙입니다. nginx 공식 이미지는 `/etc/nginx/conf.d/*.conf`를 읽습니다.
- `depends_on ... service_healthy`: 두 앱이 `healthy`가 된 뒤 nginx를 띄웁니다. 앱이 준비되기 전에 nginx가 먼저 요청을 받아 502를 내는 것을 막습니다.

### 2단계: nginx 설정

```nginx [nginx/default.conf]
# 앱 두 개를 하나의 그룹으로 묶는다(기본: 라운드 로빈)
upstream cafe_backend {
    server app-a:3000;
    server app-b:3000;
}

server {
    listen 80;
    server_name _;

    # 요청 본문 최대 크기(업로드가 있으면 늘린다)
    client_max_body_size 10m;

    # 프록시 공통 헤더: 원래 클라이언트 정보를 앱에 전달한다
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # /api/ 로 온 요청을 두 앱에 번갈아 보낸다. 끝의 / 때문에 /api/ 접두사는 떼고 전달된다
    location /api/ {
        proxy_pass http://cafe_backend/;
    }

    # 특정 앱으로만 보내는 경로
    location /a/ {
        proxy_pass http://app-a:3000/;
    }
    location /b/ {
        proxy_pass http://app-b:3000/;
    }

    # nginx 자체 상태 확인용
    location = /nginx-health {
        access_log off;
        return 200 "ok\n";
    }
}
```

| 부분 | 뜻 |
|---|---|
| `upstream cafe_backend { ... }` | 업스트림 그룹. `app-a`, `app-b`는 Compose 서비스 이름이고 내장 DNS가 컨테이너 IP로 바꿔 줌 |
| `listen 80` | 컨테이너 안의 80번 포트에서 받음. 호스트의 9365가 여기로 연결됨 |
| `server_name _` | 어떤 호스트 이름으로 와도 받는 기본 서버 |
| `client_max_body_size 10m` | 요청 본문 상한. 기본 1MB라 파일 업로드가 있으면 `413 Request Entity Too Large`가 남 |
| `proxy_set_header ...` | 앱에 넘길 헤더. 아래에서 설명 |
| `location /api/` | `/api/`로 시작하는 요청 |
| `proxy_pass http://cafe_backend/` | 업스트림 그룹으로 전달 |
| `location = /nginx-health` | `=`는 정확히 이 경로만. nginx 자신의 헬스 체크 |

### `proxy_pass` 끝의 `/`

`proxy_pass`에 **경로(맨 끝 `/` 포함)를 적으면**, `location`에 걸린 앞부분을 그 경로로 **바꿔서** 넘깁니다. 경로를 적지 않으면 원래 경로를 그대로 넘깁니다.

| 설정 | 요청 | 앱이 받는 경로 |
|---|---|---|
| `location /api/` + `proxy_pass http://cafe_backend/;` | `/api/menu` | `/menu` |
| `location /api/` + `proxy_pass http://cafe_backend;` | `/api/menu` | `/api/menu` |
| `location /a/` + `proxy_pass http://app-a:3000/;` | `/a/menu` | `/menu` |

이 예제의 앱은 `/menu`, `/healthz`처럼 접두사 없는 경로를 쓰므로 끝에 `/`를 붙여 접두사를 떼었습니다. 앱이 처음부터 `/api/menu`로 만들어져 있다면 `/`를 빼야 합니다. **404가 나면 가장 먼저 이 `/`를 의심합니다.**

### 프록시 헤더

nginx를 거치면 앱 입장에서는 모든 요청이 **nginx 컨테이너에서 온 것**으로 보입니다. 원래 정보를 헤더로 넘겨 줘야 합니다.

| 헤더 | 값 | 앱이 쓰는 곳 |
|---|---|---|
| `Host` | 클라이언트가 요청한 호스트 이름(`$host`) | 가상 호스트 구분, 리다이렉트 URL 만들기. 넘기지 않으면 `cafe_backend` 같은 업스트림 이름이 감 |
| `X-Real-IP` | 클라이언트 IP(`$remote_addr`) | 접속 로그, 차단 |
| `X-Forwarded-For` | 지금까지 거친 IP 목록에 클라이언트 IP를 덧붙인 값 | 프록시가 여러 단일 때 원래 IP 추적 |
| `X-Forwarded-Proto` | `http` 또는 `https`(`$scheme`) | 앱이 "HTTPS로 들어왔는지" 알아야 리다이렉트·쿠키 `Secure`를 올바르게 처리 |

앱 쪽도 이 헤더를 믿도록 설정해야 합니다. 예를 들어 express는 `app.set('trust proxy', 1)`, Spring Boot는 `server.forward-headers-strategy=native` 같은 설정이 있습니다. 단, **프록시를 거치지 않고 직접 들어온 요청의 헤더는 위조될 수 있으므로**, 앱 포트를 바깥에 열지 않고 신뢰하는 프록시만 앞에 두는 구성이 전제입니다.

```mermaid
sequenceDiagram
  participant C as 클라이언트
  participant N as nginx
  participant A as app-a
  C->>N: GET /api/menu (Host localhost)
  N->>N: location /api/ 선택, 접두사 제거
  N->>A: GET /menu + Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto
  A-->>N: 200 JSON
  N-->>C: 200 JSON
```

클라이언트가 `/api/menu`를 요청하면 nginx가 `location /api/`를 골라 접두사를 떼고, 원래 클라이언트 정보를 담은 헤더를 붙여 업스트림 중 하나(여기서는 app-a)에 `/menu`로 전달합니다. 응답은 같은 길로 돌아갑니다.

### 3단계: 실행

```bash
docker compose up -d
docker compose ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'
```

```text
...
 Container dw-f-proxy-app-a-1  Healthy
 Container dw-f-proxy-app-b-1  Healthy
 Container dw-f-proxy-proxy-1  Starting
 Container dw-f-proxy-proxy-1  Started
SERVICE   STATUS                   PORTS
app-a     Up 7 seconds (healthy)   3000/tcp
app-b     Up 6 seconds (healthy)   3000/tcp
proxy     Up Less than a second    127.0.0.1:9365->80/tcp
```

두 앱이 `Healthy`가 된 **뒤에** proxy가 시작되었습니다. 앱의 `PORTS`는 `3000/tcp`로만 보이고 호스트 포트가 없습니다. 바깥에서는 nginx로만 들어올 수 있습니다.

```bash
curl -s localhost:9365/a/menu
curl -s localhost:9365/b/
curl -s localhost:9365/nginx-health
```

```text
[{"id":1,"name":"아메리카노","price":3000},{"id":2,"name":"카페라테","price":3500}]
{"app":"cafe-b","env":"production","pid":1}
ok
```

`/a/menu`는 app-a의 `/menu`로, `/b/`는 app-b의 `/`로 갔습니다.

### 부하 분산 확인

`/api/`로 20번 요청하고 어느 앱이 응답했는지 셉니다.

::: code-group

```bash [bash]
for i in $(seq 1 20); do curl -s localhost:9365/api/ | cut -d'"' -f4; done | sort | uniq -c
```

```powershell [PowerShell]
1..20 | ForEach-Object { (Invoke-RestMethod http://localhost:9365/api/).app } | Group-Object | Select-Object Count, Name
```

:::

```text
     12 cafe-a
      8 cafe-b
```

두 앱이 나눠 받았습니다. 정확히 10:10이 아닌 이유는 nginx가 **워커 프로세스마다** 라운드 로빈 순서를 따로 가지기 때문입니다. 공식 이미지는 `worker_processes auto`로 CPU 수만큼 워커를 띄우는데(이 위키 환경에서 워커 14개를 확인), `curl`을 실행할 때마다 새 연결이 서로 다른 워커에 붙으면 각 워커가 "첫 번째 차례"인 app-a를 고르는 일이 생깁니다. 실제로 처음 4번만 보냈을 때는 4번 모두 cafe-a였습니다. 요청이 많아지면 고르게 퍼집니다. 워커끼리 상태를 나누려면 `upstream`에 `zone` 설정을 추가합니다.

| 분산 방식 | 설정 | 설명 |
|---|---|---|
| 라운드 로빈 | (기본) | 차례대로 |
| 가중치 | `server app-a:3000 weight=3;` | app-a에 3배 더 |
| 최소 연결 | `least_conn;` | 처리 중인 연결이 적은 쪽으로 |
| IP 해시 | `ip_hash;` | 같은 클라이언트 IP는 같은 앱으로(세션 고정) |

### 앱 하나가 죽으면

app-b를 멈추고 다시 요청합니다.

```bash
docker compose stop app-b
for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w '%{http_code} ' localhost:9365/api/; done; echo
curl -s -o /dev/null -w '%{http_code}\n' localhost:9365/b/
docker compose logs proxy
```

```text
200 200 200 200 200 200 
502
...
proxy-1  | 2026/12/01 03:04:42 [error] 23#23: *55 connect() failed (113: Host is unreachable) while connecting to upstream, client: 192.168.208.1, server: _, request: "GET /api/ HTTP/1.1", upstream: "http://192.168.208.3:3000/", host: "localhost:9365"
proxy-1  | 2026/12/01 03:04:47 [error] 23#23: *68 connect() failed (113: Host is unreachable) while connecting to upstream, client: 192.168.208.1, server: _, request: "GET /b/ HTTP/1.1", ...
```

(로그는 일부만 남겼습니다. IP 주소는 Compose가 만든 네트워크 대역이며 실행할 때마다 다를 수 있습니다.)

- `/api/`는 6번 모두 `200`입니다. nginx가 app-b 연결에 실패하면 **같은 요청을 app-a로 다시 보냅니다**(`proxy_next_upstream` 기본 동작). 사용자는 오류를 보지 않습니다.
- `/b/`는 app-b 하나만 가리키므로 `502 Bad Gateway`입니다.
- 로그에 실패한 업스트림 연결이 기록됩니다. 502가 나면 nginx 로그의 `upstream:` 부분으로 어느 앱이 문제인지 찾습니다.

```bash
docker compose start app-b
```

nginx는 기본적으로 실패한 업스트림을 잠시(10초, `fail_timeout`) 빼 두었다가 다시 시도하므로, app-b가 돌아오면 자동으로 다시 분산됩니다.

```mermaid
stateDiagram-v2
  state "정상" as up
  state "실패 표시" as down
  state "재시도" as retry
  [*] --> up
  up --> down: 연결 실패 max_fails
  down --> retry: fail_timeout 경과
  retry --> up: 연결 성공
  retry --> down: 다시 실패
```

nginx는 업스트림 서버마다 상태를 둡니다. 연결이 실패하면 그 서버를 잠시 실패로 표시해 요청을 보내지 않고, `fail_timeout`이 지나면 다시 시도해 성공하면 정상으로 돌립니다. 이것은 "요청이 실패했을 때" 반응하는 수동적인 방식입니다. 주기적으로 상태를 검사하는 능동적 헬스 체크는 nginx 오픈 소스 버전에 없고, 상용 버전이나 다른 프록시(Traefik, HAProxy 등)의 기능입니다.

### 설정 검사와 다시 읽기

설정 파일을 고친 뒤 컨테이너를 재시작하지 않고 반영할 수 있습니다. 먼저 문법을 검사합니다.

```bash
docker compose exec proxy nginx -t
```

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

```bash
docker compose exec proxy nginx -s reload
```

```text
2026/12/01 03:04:57 [notice] 47#47: signal process started
```

`reload`는 새 설정으로 새 워커를 띄우고, 기존 워커는 처리 중인 요청을 끝낸 뒤 내려갑니다. 연결이 끊기지 않습니다. 검사(`-t`)에 실패한 설정으로 `reload`하면 nginx는 옛 설정을 유지하고 오류를 로그에 남깁니다.

::: warning 바인드 마운트한 단일 파일을 고칠 때
편집기에 따라 파일을 "새 파일로 저장 후 바꿔치기"하는 경우가 있습니다. 그러면 컨테이너에 붙은 것은 옛 파일이라 `reload`해도 반영되지 않습니다. 파일 대신 **폴더**(`./nginx:/etc/nginx/conf.d:ro`)를 마운트하면 이 문제가 없습니다. 반영이 안 되면 `docker compose exec proxy cat /etc/nginx/conf.d/default.conf`로 컨테이너 안의 내용을 확인합니다.
:::

### 응답 헤더 정리

```bash
curl -sI localhost:9365/api/
```

```text
...
Server: nginx/1.27.5
Content-Type: application/json; charset=utf-8
X-Powered-By: Express
...
```

(필요한 줄만 남겼습니다.) 응답에 nginx 버전과 "Express로 만든 앱"이라는 정보가 그대로 나갑니다. 공격자에게 어떤 취약점을 시도할지 알려 주는 셈이므로 숨깁니다.

```nginx
server {
    # nginx 버전 숨기기
    server_tokens off;
    # 앱이 붙인 기술 정보 헤더 지우기
    proxy_hide_header X-Powered-By;
    ...
}
```

express 쪽에서 `app.disable('x-powered-by')`로 끄는 방법도 있습니다. 두 곳 모두에서 처리해 두면 안전합니다.

### HTTPS는 어디서?

운영에서는 nginx에 TLS 인증서를 두고 443에서 받습니다(`listen 443 ssl;`, `ssl_certificate`, `ssl_certificate_key`). 인증서와 개인 키 파일은 이미지에 넣지 않고 볼륨이나 시크릿으로 붙입니다([시크릿 관리](../part7-security/03-secrets)). 이 위키 환경에서는 인증서 발급과 HTTPS 설정을 실습하지 않았습니다. Let's Encrypt 같은 무료 인증서 발급 자동화나, 클라우드 로드 밸런서에서 TLS를 종료하는 구성도 많이 씁니다.

### 정리하기

```bash
docker compose down
```

```text
...
 Network dw-f-proxy_default  Removing
 Network dw-f-proxy_default  Removed
```

`docker compose down`은 컨테이너와 Compose가 만든 네트워크를 지웁니다. 이미지(`dw-f-node:1.0.0`)는 다음 레슨에서 쓰므로 남겨 둡니다.

## 자주 하는 실수

### 1. 404 Not Found: `proxy_pass` 끝의 `/`

```text
proxy-1  | ... "GET /api/menu HTTP/1.1" 404 ...
```

(형태 예시입니다.)

- **원인**: `proxy_pass http://cafe_backend;`(끝 `/` 없음)라서 앱에 `/api/menu`가 그대로 갔는데, 앱에는 `/menu`만 있습니다. 또는 그 반대입니다.
- **해결**: 앱의 실제 경로와 맞게 `/`를 붙이거나 뺍니다. 표의 예를 다시 봅니다.

### 2. 502 Bad Gateway

```text
connect() failed (113: Host is unreachable) while connecting to upstream
```

- **원인**: 업스트림 앱이 꺼졌거나, 아직 시작 중이거나, 포트가 다르거나(`app-a:8080`으로 썼는데 앱은 3000), 앱이 `127.0.0.1`에서만 듣고 있습니다.
- **해결**: `docker compose ps`로 앱 상태를, nginx 로그의 `upstream:` 주소를 확인합니다. 시작 순서는 `depends_on ... service_healthy`로 맞춥니다.

### 3. nginx가 바로 꺼짐: 업스트림 이름을 찾지 못함

```text
nginx: [emerg] host not found in upstream "app-c:3000" in /etc/nginx/conf.d/default.conf:4
```

(형태 예시입니다.)

- **원인**: nginx는 **시작할 때** `upstream`의 이름을 DNS로 풉니다. 서비스 이름 오타이거나, 그 서비스가 다른 네트워크에 있거나, 아직 만들어지지 않았습니다.
- **해결**: 서비스 이름과 네트워크를 확인하고, `depends_on`으로 앱을 먼저 띄웁니다. 업스트림 컨테이너를 새로 만들어 IP가 바뀌었을 때도 nginx는 시작할 때 푼 IP를 계속 쓰므로, 앱을 다시 만든 뒤에는 `nginx -s reload`를 합니다.

### 4. 앱이 모든 요청을 nginx IP에서 온 것으로 기록

- **원인**: `X-Real-IP`·`X-Forwarded-For`를 넘기지 않았거나, 앱이 그 헤더를 신뢰하도록 설정하지 않았습니다.
- **해결**: nginx에서 헤더를 넘기고, 앱의 프록시 신뢰 설정(express `trust proxy`, Spring `forward-headers-strategy`)을 켭니다. 앱 포트는 바깥에 열지 않습니다.

### 5. 413 Request Entity Too Large

```text
413 Request Entity Too Large
```

- **원인**: 요청 본문이 `client_max_body_size`(기본 1MB)보다 큽니다. 파일 업로드에서 흔합니다.
- **해결**: 필요한 만큼만 `client_max_body_size`를 늘립니다. 무제한(`0`)은 피합니다.

## 직접 해 보기

### 문제 1 ⭐ 경로 추가

`/menu`로 온 요청을 두 앱에 번갈아 보내되, 앱에는 `/menu` 그대로 전달하는 `location`을 추가해 보세요.

::: details 정답 보기

```nginx
    location /menu {
        proxy_pass http://cafe_backend;
    }
```

경로(끝 `/`)를 적지 않았으므로 `/menu`가 그대로 전달됩니다. 설정을 저장한 뒤 `docker compose exec proxy nginx -t`와 `nginx -s reload`로 반영하고 `curl -s localhost:9365/menu`로 확인합니다.
:::

### 문제 2 ⭐ 가중치

app-a가 app-b보다 성능이 두 배 좋다고 합니다. app-a로 두 배 더 보내도록 `upstream`을 고쳐 보세요.

::: details 정답 보기

```nginx
upstream cafe_backend {
    server app-a:3000 weight=2;
    server app-b:3000;
}
```

요청이 충분히 많으면 약 2:1로 나뉩니다. 앞에서 본 워커별 순서 때문에 적은 요청에서는 비율이 정확하지 않을 수 있습니다.
:::

### 문제 3 ⭐⭐ 정보 헤더 숨기기

`server_tokens off`와 `proxy_hide_header X-Powered-By`를 적용하고, `curl -sI`로 `Server` 헤더에 버전이 사라지고 `X-Powered-By`가 없어졌는지 확인해 보세요.

::: details 정답 보기

`server` 블록 안에 두 줄을 추가하고 다시 읽습니다.

```bash
docker compose exec proxy nginx -t
docker compose exec proxy nginx -s reload
curl -sI localhost:9365/api/
```

`Server: nginx`(버전 없음)만 보이고 `X-Powered-By` 줄이 사라져야 합니다. 반영이 안 되면 위 경고 박스(단일 파일 바인드 마운트)를 확인합니다.
:::

### 문제 4 ⭐⭐ Spring Boot 앱 붙이기

[Spring Boot 앱 컨테이너화](./02-spring-boot-app)의 `dw-f-spring:1.0.0`을 `java-api` 서비스로 추가하고, `/java/`로 오는 요청을 그 앱의 루트로 보내도록 compose.yaml과 nginx 설정을 고쳐 보세요. 메모리 규칙을 생각해 실행할 때는 app-b를 빼고 띄웁니다.

::: details 정답 보기

```yaml
  java-api:
    image: dw-f-spring:1.0.0
    mem_limit: 512m
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:8080/actuator/health"]
      interval: 10s
      timeout: 3s
      start_period: 30s
      retries: 3
```

`proxy`의 `depends_on`에 `java-api: condition: service_healthy`를 추가하고, nginx에는 다음을 추가합니다.

```nginx
    location /java/ {
        proxy_pass http://java-api:8080/;
    }
```

`curl -s localhost:9365/java/menu`로 Spring Boot 앱의 메뉴가 나오면 성공입니다. 언어가 다른 앱도 같은 입구 뒤에 둘 수 있습니다.
:::

### 문제 5 ⭐⭐⭐ 무중단 교체 흐름 설계

app-a와 app-b를 새 이미지(`dw-f-node:1.1.0`)로 바꾸되, 사용자가 오류를 보지 않게 하려면 어떤 순서로 해야 할까요? nginx의 재시도 동작을 이용해 설명해 보세요.

::: details 정답 보기

1. compose.yaml에서 app-b의 이미지만 `1.1.0`으로 바꾸고 `docker compose up -d app-b`를 합니다. app-b가 내려가는 동안 nginx는 실패한 요청을 app-a로 재시도합니다.
2. app-b가 `healthy`가 되면 `docker compose exec proxy nginx -s reload`로 새 IP를 반영합니다(컨테이너를 새로 만들면 IP가 바뀔 수 있음).
3. 같은 방법으로 app-a를 바꾸고 다시 `reload`합니다.

이 방식은 "한 번에 하나씩 교체(rolling update)"를 손으로 한 것입니다. 앱이 SIGTERM에서 처리 중인 요청을 마무리하도록 만들어 두어야(01 레슨) 교체 순간의 요청도 끊기지 않습니다. 이 과정을 자동으로 해 주는 것이 [오케스트레이션](../part9-orchestration/01-why-orchestration)입니다.
:::

## 확인 퀴즈

1. 앱 컨테이너에 `ports`를 쓰지 않은 이유는?
2. `location /api/`에서 `proxy_pass http://cafe_backend/;`와 `proxy_pass http://cafe_backend;`의 차이는?
3. `X-Forwarded-Proto` 헤더가 없으면 앱에 어떤 문제가 생길 수 있나요?
4. app-b를 멈춰도 `/api/` 요청이 모두 200이었던 이유는?
5. 설정을 바꾼 뒤 컨테이너를 재시작하지 않고 반영하는 명령 두 개는?

::: details 정답 보기

1. 바깥에서는 nginx를 통해서만 들어오게 해 앱 포트를 숨기고, 프록시 헤더 위조 같은 우회를 막기 위해서입니다.
2. 앞은 `/api/` 접두사를 떼고 `/menu`로, 뒤는 `/api/menu` 그대로 앱에 전달합니다.
3. 앱이 HTTPS로 들어온 요청을 HTTP로 착각해, 리다이렉트를 `http://`로 만들거나 `Secure` 쿠키를 잘못 다루는 문제가 생깁니다.
4. nginx가 연결에 실패한 업스트림 요청을 다음 업스트림(app-a)으로 자동으로 다시 보냈기 때문입니다(`proxy_next_upstream`).
5. `nginx -t`(문법 검사)와 `nginx -s reload`(무중단 다시 읽기)입니다. Compose에서는 `docker compose exec proxy`를 앞에 붙입니다.
:::

## 정리

- 리버스 프록시는 바깥 입구를 하나로 모으고, 경로별 전달·부하 분산·TLS 종료·공통 헤더 처리를 맡습니다.
- `upstream`으로 앱을 묶고 `location` + `proxy_pass`로 전달합니다. `proxy_pass` 끝의 `/`가 접두사를 뗄지 결정합니다.
- `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`를 넘기고, 앱 포트는 바깥에 열지 않습니다.
- Compose에서 `depends_on ... service_healthy`로 앱이 준비된 뒤 nginx를 띄우고, 앱 하나가 죽어도 nginx가 다른 앱으로 재시도하는 것을 확인했습니다.
- 설정은 `nginx -t` → `nginx -s reload`로 무중단 반영하고, `server_tokens off`·`proxy_hide_header`로 정보 노출을 줄입니다.

## 다음 단계

[GitHub Actions로 이미지 빌드 · 푸시](./04-github-actions)에서 지금까지 손으로 한 빌드를 CI가 자동으로 하게 만듭니다.
