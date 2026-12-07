---
title: '컨테이너 간 통신 실습: 웹 + DB'
---

# 컨테이너 간 통신 실습: 웹 + DB

<LessonMeta level="중급" :minutes="45" prev="사용자 정의 네트워크를 만들고 내장 DNS(127.0.0.11)와 별칭으로 컨테이너 이름 통신을 했으며, connect · disconnect로 네트워크를 붙이고 뗐습니다." />

## 이번에 배울 것

- 한빛 마켓 실습: 사용자 정의 네트워크 하나에 PostgreSQL과 클라이언트 컨테이너를 붙여 **이름으로 DB에 접속**하기
- DB 포트를 호스트에 열지 않고도 컨테이너끼리는 통신된다는 것 확인하기
- nginx 두 개로 **리버스 프록시**(앞 nginx → 뒤 nginx) 만들기
- 뒤쪽 컨테이너가 없을 때 프록시가 시작하지 못하는 문제 이해하기
- 컨테이너에서 **호스트**(내 PC)의 서비스로 접속하는 `host.docker.internal`
- "어디서 어디로 접속하나"에 따라 주소를 고르는 표 만들기

## 먼저 알아 둘 것

- [사용자 정의 네트워크와 내장 DNS](./03-user-defined-network)의 `docker network create`, `--network-alias`를 알고 있어야 합니다.
- 실습 폴더는 Windows `C:\docker-practice\part4`, macOS · Linux `~/docker-practice/part4`를 씁니다.
- 이 실습은 DB 컨테이너를 하나 띄웁니다. Docker 메모리를 아끼기 위해 `--memory 256m`(DB) · `--memory 64m`(nginx · 클라이언트)로 한도를 걸었습니다. 한도는 [리소스 제한](../part6-operations/02-resource-limits)에서 자세히 다룹니다.
- 앞 레슨의 `dw-d-web`(nginx, 호스트 포트 9330)이 떠 있어야 마지막 `host.docker.internal` 실습을 그대로 따라 할 수 있습니다. 없으면 `docker run -d --name dw-d-web -p 9330:80 nginx:1.27-alpine`으로 만듭니다.

## 비유로 이해하기

한빛 마켓 건물을 생각합니다.

- **창고(DB)** 는 건물 안쪽 깊은 곳에 있고, 바깥 도로로 난 문이 없습니다(포트를 열지 않음). 직원들만 사내 통로(사용자 정의 네트워크)로 "창고"라는 이름을 불러 드나듭니다.
- **안내 데스크(프록시 nginx)** 는 건물 정문(`localhost:9335`)에 있습니다. 손님의 요청을 받아 안쪽 **매장(앱 nginx)** 으로 전달하고, 받은 답을 손님에게 돌려줍니다. 손님은 매장 위치를 몰라도 됩니다.
- 직원이 **건물 밖 본사**(호스트 PC의 프로그램)에 연락할 때는 정해진 대표 번호 `host.docker.internal`을 씁니다.

## 개념 설명

### 실습 전체 그림

```mermaid
flowchart LR
  user["브라우저 · curl<br/>(Windows)"]
  subgraph shop["dw-d-shop 네트워크"]
    proxy["dw-d-proxy<br/>nginx 프록시"]
    app["dw-d-app<br/>nginx 앱 · 별칭 app"]
    db[("dw-d-db<br/>PostgreSQL · 별칭 db")]
    cli["psql 클라이언트<br/>(일회용)"]
  end
  hostsvc["호스트의 dw-d-web<br/>localhost:9330"]
  user -->|"localhost:9335"| proxy
  proxy -->|"http://app:80"| app
  cli -->|"db:5432"| db
  cli -.->|"host.docker.internal:9330"| hostsvc
```

- 바깥으로 열린 포트는 프록시의 `9335` 하나뿐입니다.
- DB와 앱은 포트를 열지 않고, 같은 네트워크 안에서 별칭 `db`, `app`으로만 불립니다.
- 컨테이너에서 호스트 쪽으로 나갈 때는 `host.docker.internal`을 씁니다.

### 1단계: 네트워크와 DB

네트워크를 만들고 PostgreSQL을 띄웁니다. **포트(`-p`)를 열지 않는 것**이 포인트입니다.

::: code-group

```bash [bash]
docker network create dw-d-shop
docker run -d --name dw-d-db --network dw-d-shop --network-alias db \
  --memory 256m \
  -e POSTGRES_PASSWORD=example-only-password \
  -e POSTGRES_DB=market \
  postgres:15-alpine
```

```powershell [PowerShell]
docker network create dw-d-shop
docker run -d --name dw-d-db --network dw-d-shop --network-alias db `
  --memory 256m `
  -e POSTGRES_PASSWORD=example-only-password `
  -e POSTGRES_DB=market `
  postgres:15-alpine
```

:::

- `--network-alias db`: 앱 설정에는 컨테이너 이름 대신 역할 이름 `db`를 적기 위해서입니다.
- `POSTGRES_DB=market`: 처음 시작할 때 `market` 데이터베이스를 만들어 둡니다.
- `POSTGRES_PASSWORD`: 관리자(`postgres`) 비밀번호입니다.

::: warning 비밀번호를 명령이나 파일에 하드코딩하지 않습니다
`example-only-password`는 실습용 예시 값입니다. 실제 환경에서는 명령 줄 · Dockerfile · compose.yaml에 비밀번호를 그대로 적지 말고, git에 올리지 않는 환경 변수 파일(`--env-file`)이나 시크릿으로 넘깁니다. 명령 줄에 적은 값은 셸 기록과 `docker inspect`에 남습니다. 자세한 방법은 [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

DB가 준비되었는지 같은 네트워크에서 확인합니다. `pg_isready`는 PostgreSQL 이미지에 들어 있는 "접속 받을 준비가 되었나" 검사 도구입니다.

```bash
docker run --rm --network dw-d-shop postgres:15-alpine pg_isready -h db
```

```text
db:5432 - accepting connections
```

DB를 막 띄운 직후에는 초기화 중이라 `no response`가 나올 수 있습니다. 몇 초 뒤 다시 실행합니다.

### 2단계: 클라이언트 컨테이너로 이름 접속

클라이언트 프로그램 `psql`도 PostgreSQL 이미지에 들어 있으므로, 같은 이미지를 **일회용 클라이언트 컨테이너**로 씁니다. `-h db`가 "별칭 `db`인 호스트에 접속"이라는 뜻입니다.

::: code-group

```bash [bash]
docker run --rm --network dw-d-shop -e PGPASSWORD=example-only-password \
  postgres:15-alpine psql -h db -U postgres -d market \
  -c "CREATE TABLE product(id serial primary key, name text, price int);
      INSERT INTO product(name,price) VALUES ('아메리카노',4500),('카페라테',5000);
      SELECT * FROM product;"
```

```powershell [PowerShell]
docker run --rm --network dw-d-shop -e PGPASSWORD=example-only-password `
  postgres:15-alpine psql -h db -U postgres -d market `
  -c "CREATE TABLE product(id serial primary key, name text, price int); INSERT INTO product(name,price) VALUES ('아메리카노',4500),('카페라테',5000); SELECT * FROM product;"
```

:::

```text
CREATE TABLE
INSERT 0 2
 id |    name    | price
----+------------+-------
  1 | 아메리카노 |  4500
  2 | 카페라테   |  5000
(2 rows)
```

- `PGPASSWORD`는 `psql`이 읽는 비밀번호 환경 변수입니다. 실습이라 명령에 적었지만, 실제로는 `.pgpass` 파일이나 시크릿을 씁니다.
- 클라이언트 컨테이너는 `--rm`이라 끝나자마자 사라지고, 데이터는 `dw-d-db`에 남습니다.
- Windows 콘솔에서 한글이 깨져 보이면 콘솔 인코딩 문제입니다. Windows Terminal을 쓰거나 PowerShell에서 `chcp 65001`을 먼저 실행합니다.

```mermaid
sequenceDiagram
  participant P as psql 클라이언트
  participant D as 내장 DNS 127.0.0.11
  participant DB as dw-d-db 5432
  P->>D: db 의 주소는?
  D-->>P: 172.29.0.2
  P->>DB: 5432 로 접속 후 로그인
  DB-->>P: 인증 성공
  P->>DB: CREATE INSERT SELECT
  DB-->>P: 결과 2 rows
```

클라이언트는 내장 DNS에 `db`를 물어 IP를 받은 뒤 5432번으로 접속했습니다. 호스트의 포트는 한 번도 거치지 않았습니다.

### DB 포트를 열지 않아도 되는 이유

```bash
docker port dw-d-db
```

아무것도 출력되지 않습니다. `dw-d-db`는 호스트에 열린 포트가 없지만 같은 네트워크의 컨테이너는 접속했습니다.

| 누가 접속하나 | 필요한 것 |
|---|---|
| 같은 네트워크의 다른 컨테이너 | 네트워크만 같으면 됨. `-p` 필요 없음 |
| 호스트(내 PC)의 DB 도구(DBeaver 등) | `-p 127.0.0.1:9336:5432`처럼 포트를 열어야 함 |

DB 포트는 꼭 필요할 때만, 그리고 `127.0.0.1:`에 묶어 엽니다. 운영 서버에서 DB 포트를 `0.0.0.0`에 열어 두면 인터넷 전체에서 비밀번호 대입 공격을 받습니다.

다른 네트워크(기본 bridge)의 컨테이너는 `dw-d-db`를 찾지 못합니다.

```bash
docker run --rm postgres:15-alpine pg_isready -h dw-d-db
```

```text
dw-d-db:5432 - no response
```

### 3단계: nginx 두 개로 리버스 프록시

**리버스 프록시**(reverse proxy)는 손님 앞에 서서 요청을 받아 뒤쪽 서버에 대신 전달하는 서버입니다. 뒤쪽 서버를 숨기고, 여러 서버로 나누고, HTTPS를 한곳에서 처리할 때 씁니다(자세한 운영은 [nginx 리버스 프록시 앞에 두기](../part8-practice/03-nginx-reverse-proxy)).

실습 폴더에 파일 두 개를 만듭니다.

```text
C:\docker-practice\part4\
├─ app\index.html
└─ proxy\default.conf
```

```html [app/index.html]
<h1>Hanbit Market app</h1>
```

```nginx [proxy/default.conf]
server {
    listen 80;
    location / {
        # 별칭 app 으로 뒤쪽 nginx 에 전달합니다
        proxy_pass http://app:80;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

- `proxy_pass http://app:80;`: 들어온 요청을 `app`이라는 이름의 서버 80번으로 넘깁니다. 이 `app`은 Docker 내장 DNS가 풀어 줍니다.
- `proxy_set_header`: 뒤쪽 서버가 원래 손님의 호스트 이름과 IP를 알 수 있도록 머리글을 붙입니다.

앱 nginx와 프록시 nginx를 띄웁니다. 앱은 포트를 열지 않고, 프록시만 9335번을 엽니다.

::: code-group

```bash [bash]
cd ~/docker-practice/part4
docker run -d --name dw-d-app --network dw-d-shop --network-alias app \
  --memory 64m -v "$(pwd)/app:/usr/share/nginx/html:ro" nginx:1.27-alpine
docker run -d --name dw-d-proxy --network dw-d-shop --memory 64m -p 9335:80 \
  -v "$(pwd)/proxy/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
```

```powershell [PowerShell]
cd C:\docker-practice\part4
docker run -d --name dw-d-app --network dw-d-shop --network-alias app `
  --memory 64m -v "${PWD}/app:/usr/share/nginx/html:ro" nginx:1.27-alpine
docker run -d --name dw-d-proxy --network dw-d-shop --memory 64m -p 9335:80 `
  -v "${PWD}/proxy/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
```

:::

- `:ro`는 읽기 전용(read-only) 마운트입니다. 컨테이너가 설정 파일을 고치지 못하게 합니다.
- **앱을 먼저** 띄웁니다. 이유는 아래 "자주 하는 실수 2"에 있습니다.

접속해 봅니다.

```bash
curl -s http://localhost:9335
```

```text
<h1>Hanbit Market app</h1>
```

PowerShell에서는 `curl.exe -s http://localhost:9335`라고 씁니다. 앱 nginx의 접속 기록을 보면 요청이 누구에게서 왔는지 알 수 있습니다.

```bash
docker logs dw-d-app
```

```text
...
172.29.0.4 - - [01/Dec/2026:02:40:31 +0000] "GET / HTTP/1.0" 200 27 "-" "curl/8.2.1" "-"
```

- 요청을 보낸 쪽이 Windows가 아니라 `172.29.0.4`, 곧 **프록시 컨테이너**입니다. 앱은 손님을 직접 만나지 않습니다.
- 앞쪽 시작 로그는 `...`로 줄였습니다. 시각과 IP는 실행할 때마다 다릅니다.
- `HTTP/1.0`은 nginx 프록시가 뒤쪽에 기본으로 쓰는 버전입니다. 원래 손님 IP는 앞에서 붙인 `X-Real-IP` 머리글로 전달됩니다.

```mermaid
sequenceDiagram
  participant U as curl (Windows)
  participant P as dw-d-proxy
  participant A as dw-d-app
  U->>P: GET / (localhost 9335)
  P->>A: GET / (http app 80)
  A-->>P: 200 Hanbit Market app
  P-->>U: 200 Hanbit Market app
```

### 4단계: 컨테이너에서 호스트로 — host.docker.internal

컨테이너 안에서 `localhost`는 컨테이너 자신이므로, 호스트(내 PC)에서 돌고 있는 서비스에 닿지 않습니다.

```bash
docker run --rm alpine:3.20 wget -T 3 -qO- http://localhost:9330
```

```text
wget: can't connect to remote host (127.0.0.1): Connection refused
```

Docker Desktop은 호스트를 가리키는 특별한 이름 **`host.docker.internal`** 을 컨테이너에 제공합니다.

```bash
docker run --rm --network dw-d-shop alpine:3.20 sh -c 'getent hosts host.docker.internal; wget -qO- http://host.docker.internal:9330 | grep title; wget -qO- http://host.docker.internal:9335'
```

```text
192.168.65.254    host.docker.internal  host.docker.internal
<title>Welcome to nginx!</title>
<h1>Hanbit Market app</h1>
```

- `host.docker.internal`이 `192.168.65.254`(Docker Desktop 내부의 호스트 주소)로 풀렸습니다. 주소 값은 Desktop 버전에 따라 다를 수 있습니다.
- 호스트의 9330번(`dw-d-web`이 `-p`로 연 포트)과 9335번(프록시)에 닿았습니다. 실무에서는 **내 PC에서 IDE로 실행 중인 API 서버나 DB**에 컨테이너가 접속해야 할 때 이 이름을 씁니다.

::: info Linux에서 host.docker.internal
Linux의 Docker Engine은 이 이름을 자동으로 만들어 주지 않습니다. Engine 20.10부터 `--add-host=host.docker.internal:host-gateway`를 주면 `/etc/hosts`에 호스트 게이트웨이 주소로 등록됩니다(공식 문서 기준, 이 위키 환경에서는 Linux에서 확인하지 않았습니다). 이때 호스트의 서비스가 `127.0.0.1`에만 묶여 있으면 컨테이너에서 닿지 않을 수 있으니, 듣는 주소도 확인합니다.

```bash
docker run --rm --add-host=host.docker.internal:host-gateway alpine:3.20 cat /etc/hosts
```
:::

### 어디서 어디로: 주소 고르기 표

| 출발 → 도착 | 쓸 주소 | 조건 |
|---|---|---|
| 호스트 → 컨테이너 | `localhost:호스트포트` | `-p`로 포트를 열어야 함 |
| 컨테이너 → 같은 네트워크 컨테이너 | `컨테이너이름:컨테이너포트` 또는 `별칭:포트` | 사용자 정의 네트워크 |
| 컨테이너 → 다른 네트워크 컨테이너 | 바로는 안 됨 | `docker network connect`로 같은 네트워크에 붙이기 |
| 컨테이너 → 호스트의 프로그램 | `host.docker.internal:포트` | Docker Desktop은 자동, Linux는 `--add-host` |
| 컨테이너 → 인터넷 | 도메인 그대로 | NAT(마스커레이드)로 나감 |
| 다른 PC → 컨테이너 | `내PC_IP:호스트포트` | `-p`가 `0.0.0.0`에 열려 있고 방화벽 허용 |

### 정리하기

```bash
docker rm -f dw-d-proxy dw-d-app dw-d-db
docker network rm dw-d-shop
```

::: danger DB 컨테이너 삭제
`dw-d-db`는 볼륨을 붙이지 않았으므로, 지우면 `product` 테이블과 데이터가 함께 사라집니다. 데이터를 남기려면 [볼륨](../part3-data/02-volumes)을 붙여 실행합니다.
:::

`dw-d-web`도 더 쓰지 않으면 `docker rm -f dw-d-web`으로 지웁니다.

## 자주 하는 실수

### 1. 비밀번호가 틀렸다

```text
psql: error: connection to server at "db" (172.29.0.2), port 5432 failed: FATAL:  password authentication failed for user "postgres"
```

- **원인**: `PGPASSWORD`가 DB를 처음 만들 때 준 `POSTGRES_PASSWORD`와 다릅니다. 주의할 점: 메시지에 `db`가 `172.29.0.2`로 풀렸다고 나오므로 **네트워크 · 이름은 정상**입니다. 이름 문제와 인증 문제를 오류 문장으로 구분합니다.
- **해결**: 같은 값을 씁니다. `POSTGRES_PASSWORD`는 데이터 폴더가 비었을 때 **처음 한 번만** 적용되므로, 볼륨이 있는 DB는 환경 변수를 바꿔도 비밀번호가 바뀌지 않습니다.

### 2. 뒤쪽 컨테이너 없이 프록시가 시작하지 못한다

`dw-d-app`을 멈춘 뒤 프록시를 다시 시작하면 프록시가 곧 꺼집니다.

```bash
docker stop dw-d-app
docker restart dw-d-proxy
docker ps -a --filter name=dw-d-proxy --format "{{.Status}}"
docker logs dw-d-proxy
```

```text
Exited (1) 3 seconds ago
...
nginx: [emerg] host not found in upstream "app" in /etc/nginx/conf.d/default.conf:4
```

- **원인**: nginx는 **시작할 때** `proxy_pass`의 이름(`app`)을 DNS로 풀어 둡니다. 그 순간 `app`이 네트워크에 없으면 시작을 거부합니다(`emerg`는 가장 심각한 오류 등급).
- **해결**: 뒤쪽 컨테이너를 먼저 띄웁니다. 순서를 자동으로 맞추려면 Compose의 `depends_on`과 헬스 체크를 씁니다([depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)). 실행 중에 IP가 바뀌는 상황까지 다루려면 nginx의 `resolver 127.0.0.11` 설정과 변수 방식 `proxy_pass`를 씁니다(nginx 공식 문서 참고).

### 3. 다른 네트워크의 DB를 찾는다

```text
dw-d-db:5432 - no response
```

- **원인**: 클라이언트가 기본 bridge에 있어 `dw-d-db`라는 이름을 풀지 못했습니다(`pg_isready`는 이름 오류도 `no response`로 뭉뚱그려 보여 줍니다).
- **해결**: `--network dw-d-shop`을 붙입니다. "같은 네트워크인가"를 가장 먼저 확인합니다.

### 4. 컨테이너에서 localhost로 호스트 서비스를 부른다

```text
wget: can't connect to remote host (127.0.0.1): Connection refused
```

- **원인**: 컨테이너의 `localhost`는 컨테이너 자신입니다.
- **해결**: Docker Desktop은 `host.docker.internal`, Linux는 `--add-host=host.docker.internal:host-gateway`를 씁니다. 다른 컨테이너라면 컨테이너 이름을 씁니다.

## 직접 해 보기

### 문제 1 ⭐ DB 준비 확인

`dw-d-shop` 네트워크와 `dw-d-db`를 만들고 `pg_isready`로 `accepting connections`를 확인하세요.

::: details 정답 보기

본문 1단계의 명령 그대로입니다. `no response`가 나오면 몇 초 기다렸다 다시 실행합니다. DB 초기화가 끝나야 접속을 받습니다.
:::

### 문제 2 ⭐ 데이터 다시 읽기

다른 일회용 클라이언트 컨테이너로 `SELECT name FROM product WHERE price >= 5000;`을 실행해 보세요.

::: details 정답 보기

```bash
docker run --rm --network dw-d-shop -e PGPASSWORD=example-only-password postgres:15-alpine psql -h db -U postgres -d market -c "SELECT name FROM product WHERE price >= 5000;"
```

`카페라테` 한 줄이 나옵니다. 클라이언트는 매번 새로 만들어져도 데이터는 DB 컨테이너에 남아 있습니다.
:::

### 문제 3 ⭐⭐ 호스트 도구용 포트

내 PC의 DB 도구에서 접속할 수 있도록, 같은 PostgreSQL을 `9336` 포트로 **이 PC에서만** 열려면 `dw-d-db` 실행 명령에서 무엇을 바꿔야 하나요?

::: details 정답 보기

`-p 127.0.0.1:9336:5432`를 추가합니다. 이미 실행 중인 컨테이너에는 포트를 나중에 붙일 수 없으므로 컨테이너를 다시 만들어야 합니다(데이터를 남기려면 볼륨을 붙여 둡니다). DB 도구에서는 `localhost:9336`으로 접속합니다.
:::

### 문제 4 ⭐⭐ 프록시 시작 순서 재현

`dw-d-app`을 멈추고 `dw-d-proxy`를 재시작해 `host not found in upstream` 오류를 직접 보고, 원래대로 되돌리세요.

::: details 정답 보기

```bash
docker stop dw-d-app
docker restart dw-d-proxy
docker logs dw-d-proxy 2>&1 | grep emerg
docker start dw-d-app
docker start dw-d-proxy
curl -s http://localhost:9335
```

앱을 먼저 켠 뒤 프록시를 켜면 다시 `Hanbit Market app`이 나옵니다.
:::

### 문제 5 ⭐⭐⭐ 앞단 · 뒷단 분리

프록시는 `dw-d-front`, DB는 `dw-d-back`에만 두고, 앱만 두 네트워크에 붙이는 구성을 명령으로 만들어 보세요. 프록시 컨테이너에서 `db`가 풀리지 않는 것을 확인하세요.

::: details 정답 보기

```bash
docker network create dw-d-front
docker network create dw-d-back
docker run -d --name dw-d-db2 --network dw-d-back --network-alias db --memory 256m -e POSTGRES_PASSWORD=example-only-password postgres:15-alpine
docker run -d --name dw-d-app2 --network dw-d-back --network-alias app --memory 64m nginx:1.27-alpine
docker network connect --alias app dw-d-front dw-d-app2
docker run -d --name dw-d-proxy2 --network dw-d-front --memory 64m nginx:1.27-alpine
docker exec dw-d-proxy2 ping -c 1 -W 2 db
docker exec dw-d-proxy2 ping -c 1 -W 2 app
docker rm -f dw-d-proxy2 dw-d-app2 dw-d-db2
docker network rm dw-d-front dw-d-back
```

프록시에서 `db`는 `bad address`, `app`은 응답이 옵니다. 앱만 두 네트워크에 걸쳐 있으므로 프록시는 DB에 직접 닿지 못합니다. `connect --alias`로 front 네트워크에서도 별칭 `app`을 붙였습니다.
:::

## 확인 퀴즈

1. 같은 사용자 정의 네트워크의 컨테이너가 DB에 접속할 때 DB에 `-p`가 필요한가요?
2. 앱 nginx의 접속 기록에 손님(Windows) IP 대신 다른 IP가 찍힌 이유는?
3. nginx 프록시가 `host not found in upstream`으로 시작하지 못하는 이유는?
4. Docker Desktop에서 컨테이너가 호스트의 9330번 서비스에 접속할 때 쓰는 주소는?
5. `password authentication failed` 오류가 났을 때 네트워크 문제가 아니라고 판단할 수 있는 단서는?

::: details 정답 보기

1. 필요 없습니다. `-p`는 호스트 바깥에서 들어올 때만 필요합니다.
2. 요청을 실제로 보낸 것이 프록시 컨테이너이기 때문입니다. 원래 손님 IP는 `X-Real-IP` 같은 머리글로 전달합니다.
3. nginx가 시작할 때 `proxy_pass`의 이름을 DNS로 풀어 두는데, 그때 `app` 컨테이너가 네트워크에 없었기 때문입니다.
4. `host.docker.internal:9330`입니다.
5. 오류 메시지에 `db`가 IP(`172.29.0.2`)로 풀렸고 5432번에 접속해 서버가 인증 거부를 답했기 때문입니다. 이름 풀이와 연결은 성공한 것입니다.
:::

## 정리

- 웹 · DB 같은 여러 컨테이너는 **사용자 정의 네트워크 하나**에 넣고, 별칭(`db`, `app`)으로 부릅니다.
- DB 포트는 호스트에 열지 않아도 컨테이너끼리 통신됩니다. 열어야 하면 `127.0.0.1:`에 묶습니다.
- 리버스 프록시는 바깥 포트 하나만 열고 뒤쪽 서버를 숨깁니다. nginx는 시작할 때 upstream 이름을 풀므로 뒤쪽을 먼저 띄웁니다.
- 컨테이너에서 호스트로 나갈 때는 `host.docker.internal`(Linux는 `--add-host ... host-gateway`)을 씁니다.
- 오류가 나면 "같은 네트워크인가 → 이름이 풀리나 → 포트가 맞나 → 인증이 맞나" 순서로 봅니다.

## 다음 단계

Part 4를 마쳤습니다. 이 레슨에서 명령 여러 줄로 만든 네트워크 · DB · 프록시 구성을 파일 하나로 적고 한 번에 올리는 방법을 Part 5의 첫 레슨 [Compose가 왜 필요한가와 compose.yaml 구조](../part5-compose/01-why-compose)에서 배웁니다.
