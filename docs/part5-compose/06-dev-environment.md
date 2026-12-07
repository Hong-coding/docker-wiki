---
title: '실습: 웹 + DB + 관리 도구 개발 환경 만들기'
---

# 실습: 웹 + DB + 관리 도구 개발 환경 만들기

<LessonMeta level="중급" :minutes="60" prev=".env 치환과 env_file의 차이, 우선순위, profiles와 override 파일로 설정을 나누는 법을 배웠습니다." />

## 이번에 배울 것

- Part 5에서 배운 것을 모두 합쳐 **한빛 카페 메뉴 서비스** 개발 환경을 처음부터 만들기
  - `web`: Node.js 앱(직접 빌드), PostgreSQL에서 메뉴를 읽어 JSON으로 응답
  - `db`: `postgres:15-alpine`, 이름 있는 볼륨, 초기 데이터 SQL, `pg_isready` 헬스 체크
  - `adminer`: 브라우저로 DB를 보는 관리 도구(`adminer:4`), `tools` 프로필
- 서비스마다 메모리 한도 걸기(`deploy.resources.limits`, `mem_limit`)
- `.env`로 접속 정보 빼기, 포트를 `127.0.0.1`에만 열기
- `docker compose watch`로 코드 수정을 컨테이너에 자동 반영하기(Compose 2.22 이상)
- 데이터가 남는지 확인하고 `down -v`로 깨끗이 정리하기

## 먼저 알아 둘 것

- Part 5의 01~05 레슨 전체. 특히 [depends_on과 healthcheck](./04-depends-healthcheck)와 [환경 변수 · .env 파일 · profiles · override](./05-env-profiles).
- Dockerfile의 기본(`FROM` · `COPY` · `RUN` · `CMD`)([첫 Dockerfile](../part2-dockerfile/01-first-dockerfile)).
- 이 실습은 컨테이너 3개를 동시에 띄웁니다. 메모리는 한도 합계 약 740MB이고 실제 사용량은 70MB 안팎이었습니다. 다른 무거운 컨테이너(DB, JDK)는 먼저 내려 두는 것을 권합니다.
- 실습 폴더: `C:\docker-practice\compose\06`(macOS·Linux `~/docker-practice/compose/06`)

## 비유로 이해하기

지금까지는 에스프레소 머신 따로, 원두 창고 따로, 장부 따로 연습했습니다. 이번에는 **한빛 카페 한 지점을 통째로 오픈**합니다.

- `web`은 손님에게 메뉴판을 보여 주는 **카운터**입니다.
- `db`는 메뉴와 가격을 적어 둔 **장부**이고, 장부는 **금고(볼륨)** 에 보관합니다. 카운터 직원이 바뀌어도(컨테이너 재생성) 장부는 그대로입니다.
- `adminer`는 사장님만 쓰는 **장부 열람용 돋보기**입니다. 필요할 때만 꺼냅니다(profiles).
- `.env`는 금고 비밀번호를 적은 **봉투**입니다. 매뉴얼(compose.yaml)에는 "봉투를 보시오"라고만 적습니다.
- 메모리 한도는 직원마다 정해 둔 **책상 크기**입니다. 한 사람이 매장을 다 차지하지 못하게 합니다.

## 개념 설명

### 완성할 구조

```mermaid
flowchart LR
  user["브라우저"] -->|"127.0.0.1:9351"| web
  user -->|"127.0.0.1:9352"| adm
  subgraph proj["프로젝트 dw-e-dev / 네트워크 dw-e-dev_default"]
    web["web<br/>Node.js · 128MB"]
    db["db<br/>postgres:15-alpine · 512MB"]
    adm["adminer<br/>profile tools · 96MB"]
  end
  web -->|"db:5432"| db
  adm -->|"db:5432"| db
  db --- vol[("dw-e-dev_db-data")]
  init["db/init.sql"] -.->|"처음 한 번"| db
```

브라우저는 `127.0.0.1`의 9351번(웹)과 9352번(Adminer)으로만 들어옵니다. `db`는 내 PC에 포트를 열지 않고, 같은 네트워크의 `web`과 `adminer`만 `db:5432`로 접속합니다. 데이터는 볼륨 `dw-e-dev_db-data`에 남고, `init.sql`은 볼륨이 비어 있을 때 처음 한 번만 실행됩니다.

### 폴더 구조

```text
C:\docker-practice\compose\06
├─ .env
├─ compose.yaml
├─ db
│  └─ init.sql
└─ web
   ├─ .dockerignore
   ├─ Dockerfile
   ├─ package.json
   └─ src
      └─ server.js
```

### 1단계: 웹 앱 만들기

```json [web/package.json]
{
  "name": "hanbit-cafe-web",
  "version": "1.0.0",
  "private": true,
  "main": "src/server.js",
  "dependencies": {
    "pg": "8.13.1"
  }
}
```

`pg`는 Node.js에서 PostgreSQL에 접속하는 라이브러리입니다. 버전을 고정해 두면 언제 빌드해도 같은 라이브러리가 들어갑니다.

```js [web/src/server.js]
// 한빛 카페 메뉴 웹: DB의 menu 테이블을 읽어 JSON으로 돌려준다
const http = require('http');
const { Pool } = require('pg');

// 접속 정보는 환경 변수로 받는다(compose.yaml → .env)
const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const server = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    res.end('ok');
    return;
  }
  try {
    const { rows } = await pool.query('select name, price from menu order by id');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ shop: '한빛 카페', menu: rows }));
  } catch (err) {
    res.statusCode = 500;
    res.end(`db error: ${err.message}`);
  }
});

server.listen(3000, () => console.log('hanbit cafe web on 3000'));

// docker compose stop 때 바로 끝나도록 SIGTERM 처리
process.on('SIGTERM', () => {
  server.close(() => pool.end().then(() => process.exit(0)));
});
```

- 접속 정보를 코드에 쓰지 않고 **환경 변수**로 받습니다. 개발·운영에서 값만 바꿔 씁니다.
- `/health`는 헬스 체크용 주소입니다. DB를 거치지 않고 "프로세스가 응답하는지"만 봅니다.
- 마지막 `SIGTERM` 처리는 02 레슨에서 본 `Exited (137)`·10초 대기를 없애기 위한 것입니다.

```dockerfile [web/Dockerfile]
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
EXPOSE 3000
CMD ["node", "src/server.js"]
```

`package.json`을 먼저 복사해 `npm install`을 하고 소스는 나중에 복사합니다. 소스만 바뀌면 `npm install` 단계는 캐시를 쓰므로 빌드가 빠릅니다([레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache)).

```text [web/.dockerignore]
node_modules
```

### 2단계: DB 초기 데이터

```sql [db/init.sql]
-- 한빛 카페 메뉴 초기 데이터 (빈 볼륨으로 처음 시작할 때만 실행됨)
create table menu (
  id    serial primary key,
  name  text not null,
  price int  not null
);
insert into menu (name, price) values ('아메리카노', 4000), ('카페 라테', 4500);
```

PostgreSQL 공식 이미지는 `/docker-entrypoint-initdb.d/` 폴더의 `.sql`·`.sh` 파일을 **데이터 폴더가 비어 있을 때 한 번만** 실행합니다. 이 파일을 바인드 마운트로 넣어 줍니다.

### 3단계: .env

```ini [.env]
DB_USER=cafe
DB_PASSWORD=example-only-password
DB_NAME=cafe
WEB_PORT=9351
ADMINER_PORT=9352
```

::: warning .env는 git에 올리지 않습니다
`example-only-password`는 예시 값입니다. 실제 프로젝트에서는 `.env`를 `.gitignore`에 넣고, 값을 비운 `.env.example`만 공유합니다. 비밀번호를 compose.yaml에 직접 쓰지 않습니다.
:::

### 4단계: compose.yaml

```yaml [compose.yaml]
name: dw-e-dev
services:
  web:
    build: ./web
    image: dw-e-dev-web:dev
    ports:
      - "127.0.0.1:${WEB_PORT:-9351}:3000"
    environment:
      DB_HOST: db
      DB_USER: ${DB_USER:?DB_USER를 .env에 넣으세요}
      DB_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD를 .env에 넣으세요}
      DB_NAME: ${DB_NAME:-cafe}
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 10s
      timeout: 3s
      retries: 3
    deploy:
      resources:
        limits:
          memory: 128m
          cpus: "0.50"
    develop:
      watch:
        - action: sync+restart
          path: ./web/src
          target: /app/src
        - action: rebuild
          path: ./web/package.json

  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME:-cafe}
    volumes:
      - db-data:/var/lib/postgresql/data
      - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 5
      start_period: 10s
    deploy:
      resources:
        limits:
          memory: 512m

  adminer:
    image: adminer:4
    ports:
      - "127.0.0.1:${ADMINER_PORT:-9352}:8080"
    environment:
      ADMINER_DEFAULT_SERVER: db
    depends_on:
      - db
    profiles: [tools]
    deploy:
      resources:
        limits:
          memory: 96m

volumes:
  db-data:
```

주요 줄을 봅니다.

| 부분 | 뜻 |
|---|---|
| `"127.0.0.1:${WEB_PORT:-9351}:3000"` | **내 PC에서만** 접속하게 합니다. `127.0.0.1:`을 빼면 같은 와이파이의 다른 PC에서도 접속할 수 있습니다 |
| `${DB_PASSWORD:?...}` | `.env`가 없으면 시작 전에 멈춥니다 |
| `depends_on.db.condition: service_healthy` | DB가 `pg_isready`에 응답한 뒤에 웹을 띄웁니다 |
| `wget -qO- http://localhost:3000/health` | 웹 헬스 체크. alpine에는 `curl`이 없고 `wget`이 있습니다 |
| `$${POSTGRES_USER}` | `$$`는 Compose 치환을 피하고 `$` 한 개로 바꿉니다. 그래서 **컨테이너 안의** 환경 변수로 채워집니다 |
| `deploy.resources.limits` | 메모리·CPU 한도 |
| `develop.watch` | `docker compose watch`가 볼 파일과 동작 |
| `profiles: [tools]` | Adminer는 필요할 때만 |
| `ADMINER_DEFAULT_SERVER: db` | Adminer 로그인 화면의 서버 칸 기본값 |

### 메모리 한도: deploy.resources.limits와 mem_limit

두 가지 쓰는 법이 있습니다.

```yaml
services:
  web:
    deploy:
      resources:
        limits:
          memory: 128m    # Compose Specification 방식
          cpus: "0.50"
  web2:
    mem_limit: 128m       # 서비스 최상위 키 방식(docker run --memory와 같음)
```

- Compose v2는 **둘 다** `docker compose up`에 적용합니다. 옛 Compose v1에서는 `deploy:`가 Swarm 전용이라 무시됐기 때문에 오래된 글에는 "deploy는 compose up에서 안 먹는다"는 설명이 남아 있습니다. v2에서는 적용됩니다(아래에서 실측).
- `deploy.resources.limits`는 Swarm의 `docker stack deploy`에서도 그대로 쓰이므로 이 실습에서는 이 방식을 썼습니다.
- 한 서비스에 둘을 같이 쓰지 않습니다. 값이 다르면 오류가 납니다.

한도를 걸지 않으면 컨테이너 하나가 Docker Desktop 전체 메모리를 다 쓸 수 있습니다. 특히 DB와 JVM은 넉넉한 메모리를 보면 그만큼 캐시로 가져가려 합니다. 개발 PC에서도 한도를 거는 습관을 들입니다([리소스 제한](../part6-operations/02-resource-limits)).

### 5단계: 올리기

```bash
docker compose --profile tools up -d --build
```

```text
 Network dw-e-dev_default  Creating
 Network dw-e-dev_default  Created
 Volume "dw-e-dev_db-data"  Creating
 Volume "dw-e-dev_db-data"  Created
 Container dw-e-dev-db-1  Creating
 Container dw-e-dev-db-1  Created
 Container dw-e-dev-web-1  Creating
 Container dw-e-dev-adminer-1  Creating
 Container dw-e-dev-web-1  Created
 Container dw-e-dev-adminer-1  Created
 Container dw-e-dev-db-1  Starting
 Container dw-e-dev-db-1  Started
 Container dw-e-dev-db-1  Waiting
 Container dw-e-dev-adminer-1  Starting
 Container dw-e-dev-adminer-1  Started
 Container dw-e-dev-db-1  Healthy
 Container dw-e-dev-web-1  Starting
 Container dw-e-dev-web-1  Started
```

빌드 과정 출력(`npm install` 등)은 빼고 옮겼습니다. 읽는 순서는 이렇습니다.

- `adminer`는 단순 `depends_on`이라 `db`가 **시작되자마자** 시작했습니다.
- `web`은 `service_healthy`라 `db`가 **Healthy가 된 뒤에** 시작했습니다.

```bash
docker compose --profile tools ps
```

```text
NAME                 IMAGE                COMMAND                   SERVICE   CREATED          STATUS                    PORTS
dw-e-dev-adminer-1   adminer:4            "entrypoint.sh docke…"   adminer   25 seconds ago   Up 23 seconds             127.0.0.1:9352->8080/tcp
dw-e-dev-db-1        postgres:15-alpine   "docker-entrypoint.s…"   db        25 seconds ago   Up 24 seconds (healthy)   5432/tcp
dw-e-dev-web-1       dw-e-dev-web:dev     "docker-entrypoint.s…"   web       25 seconds ago   Up 18 seconds (healthy)   127.0.0.1:9351->3000/tcp
```

`db`와 `web` 모두 `(healthy)`이고, 포트는 `127.0.0.1`에만 열렸습니다. `db`의 PORTS는 `5432/tcp`뿐이라 내 PC에서 직접 접속할 수 없습니다.

### 6단계: 확인하기

```bash
curl -s localhost:9351
```

```text
{"shop":"한빛 카페","menu":[{"name":"아메리카노","price":4000},{"name":"카페 라테","price":4500}]}
```

`init.sql`로 넣은 두 메뉴가 나왔습니다. DB 로그에서 초기화 SQL이 실행된 것을 볼 수 있습니다.

```bash
docker compose logs db --no-log-prefix
```

```text
...
CREATE DATABASE
...
/usr/local/bin/docker-entrypoint.sh: running /docker-entrypoint-initdb.d/init.sql
CREATE TABLE
INSERT 0 2
...
```

PostgreSQL 시작 로그가 길어 관련 줄만 남겼습니다.

메모리 한도가 실제로 걸렸는지 봅니다. 서식 템플릿에 중괄호가 들어가므로 블록 그대로 칩니다.

```bash
docker stats --no-stream --format "table {{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}" dw-e-dev-web-1 dw-e-dev-db-1 dw-e-dev-adminer-1
```

```text
NAME                 MEM USAGE / LIMIT   CPU %
dw-e-dev-web-1       11.33MiB / 128MiB   1.16%
dw-e-dev-db-1        32.99MiB / 512MiB   0.05%
dw-e-dev-adminer-1   17.96MiB / 96MiB    0.01%
```

`LIMIT` 칸이 compose.yaml에 적은 128MiB · 512MiB · 96MiB입니다. `deploy.resources.limits`가 `docker compose up`에서도 적용된 것을 확인했습니다. 사용량은 시점마다 다릅니다.

### 7단계: Adminer로 DB 보기

브라우저에서 `http://localhost:9352`를 엽니다. 이 위키 환경에서는 터미널로 응답 코드만 확인했습니다.

```bash
curl -s -o /dev/null -w "%{http_code}\n" localhost:9352
```

```text
200
```

로그인 화면에 이렇게 입력합니다.

| 칸 | 값 |
|---|---|
| 시스템(System) | PostgreSQL |
| 서버(Server) | `db`(기본값으로 채워져 있음) |
| 사용자 이름 | `.env`의 `DB_USER`(`cafe`) |
| 비밀번호 | `.env`의 `DB_PASSWORD` |
| 데이터베이스 | `cafe` |

서버 칸에 `localhost`가 아니라 `db`를 쓰는 이유는 03 레슨에서 본 그대로입니다. Adminer 컨테이너 입장에서 `localhost`는 자기 자신이고, DB는 `db`라는 이름의 다른 컨테이너입니다. 로그인하면 `menu` 테이블을 표로 보고 고칠 수 있습니다.

```mermaid
sequenceDiagram
  participant B as 브라우저
  participant A as adminer 컨테이너
  participant D as db 컨테이너
  B->>A: 9352번 포트로 로그인, 서버 칸은 db
  A->>D: db 서비스 5432번 포트로 접속
  D-->>A: menu 테이블
  A-->>B: 표로 보여 줌
```

브라우저는 Adminer에만 접속하고, DB에 접속하는 것은 Adminer 컨테이너입니다. 그래서 DB 포트를 내 PC에 열지 않아도 관리할 수 있습니다.

::: warning 관리 도구는 바깥에 열지 않습니다
Adminer는 DB를 통째로 다룰 수 있는 도구입니다. 포트를 `127.0.0.1`에만 열고, 다 쓰면 `--profile tools`로 내립니다. 서버에 올릴 때는 아예 넣지 않습니다.
:::

### 8단계: docker compose watch로 코드 자동 반영

코드를 고칠 때마다 `up -d --build`를 치는 것은 번거롭습니다. `docker compose watch`는 `develop.watch`에 적은 파일을 지켜보다가 바뀌면 정해진 동작을 자동으로 합니다.

| 지원 버전 | 내용 |
|---|---|
| Compose 2.22.0 | `docker compose watch` 정식 기능 |
| Compose 2.23.0 이후 | `sync+restart` 동작 추가 |
| 이 위키 | 2.24.5에서 실행 |

(버전은 Compose 릴리스 노트 기준입니다. 이보다 낮은 버전이면 `docker compose version`으로 확인하고 Docker Desktop을 업데이트합니다.)

| action | 동작 | 쓰는 곳 |
|---|---|---|
| `sync` | 바뀐 파일을 컨테이너에 복사 | 스스로 다시 읽는 앱(nodemon, Vite, Spring DevTools 등) |
| `sync+restart` | 복사 후 컨테이너 재시작 | 다시 읽지 않는 앱(이 실습의 `node`) |
| `rebuild` | 이미지를 다시 빌드하고 컨테이너 교체 | 의존성 파일(`package.json`) 변경 |

watch는 앞에 떠 있는 명령입니다. 터미널 하나를 watch 전용으로 둡니다.

```bash
docker compose watch
```

```text
 Container dw-e-dev-db-1  Running
 Container dw-e-dev-web-1  Running
 Container dw-e-dev-db-1  Waiting
 Container dw-e-dev-db-1  Healthy
Watch configuration for service "web":
  - Action sync+restart for path "C:\docker-practice\compose\06\web\src"
  - Action rebuild for path "C:\docker-practice\compose\06\web\package.json"
```

이제 다른 창에서 `web/src/server.js`의 `shop: '한빛 카페'`를 `shop: '한빛 카페 (watch 반영)'`으로 고치고 저장합니다. watch 화면에 이렇게 찍힙니다.

```text
Syncing "web" after changes were detected:
  - C:\docker-practice\compose\06\web\src\server.js
 Container dw-e-dev-web-1  Restarting
 Container dw-e-dev-web-1  Started
```

```bash
curl -s localhost:9351
```

```text
{"shop":"한빛 카페 (watch 반영)","menu":[{"name":"아메리카노","price":4000},{"name":"카페 라테","price":4500}]}
```

빌드 없이 몇 초 만에 바뀌었습니다. 편집기에 따라 임시 파일(이 실습에서는 `sedGQoE8X` 같은 이름)이 함께 감지되어 목록에 찍힐 수 있습니다. watch는 `Ctrl+C`로 멈추며, 멈춰도 컨테이너는 계속 돕니다.

```mermaid
flowchart LR
  edit["server.js 저장"] --> w["docker compose watch"]
  w -->|"src 변경: sync+restart"| c["web 컨테이너<br/>/app/src 갱신 후 재시작"]
  pkg["package.json 저장"] --> w
  w -->|"rebuild"| img["이미지 다시 빌드<br/>컨테이너 교체"]
```

소스 폴더가 바뀌면 파일만 컨테이너에 복사하고 재시작하며, 의존성 파일이 바뀌면 이미지를 다시 빌드합니다.

::: warning sync는 이미지를 바꾸지 않습니다
watch의 `sync`는 **실행 중인 컨테이너 안의 파일**만 바꿉니다. 이미지는 그대로입니다. 실제로 이 실습에서 watch로 반영한 뒤 `down` → `up -d`를 하자, 응답이 다시 `"shop":"한빛 카페"`로 돌아갔습니다. 컨테이너가 옛 이미지로 새로 만들어졌기 때문입니다. 작업을 마치면 `docker compose up -d --build`로 이미지를 새로 만들어 둡니다.
:::

watch 대신 바인드 마운트(`./web/src:/app/src`)로 소스를 연결하는 방법도 많이 씁니다. 바인드 마운트는 Docker Desktop 버전과 상관없이 동작하지만, Windows 폴더에서는 파일 변경 감지가 늦거나 느릴 수 있습니다. watch는 파일을 컨테이너 안으로 복사하므로 이 문제가 적습니다.

### 9단계: 데이터가 남는지 확인

DB에 메뉴를 하나 더 넣고, 전부 내렸다가 다시 올려 봅니다.

```bash
docker compose exec db psql -U cafe -d cafe -c "insert into menu (name, price) values ('바닐라 라테', 5000)"
```

```text
INSERT 0 1
```

```bash
docker compose --profile tools down
docker compose up -d
curl -s localhost:9351
```

```text
{"shop":"한빛 카페","menu":[{"name":"아메리카노","price":4000},{"name":"카페 라테","price":4500},{"name":"바닐라 라테","price":5000}]}
```

`down`으로 컨테이너와 네트워크를 지웠지만 볼륨 `dw-e-dev_db-data`가 남아 있어 세 번째 메뉴가 그대로입니다. 이번에는 DB 로그에 `init.sql` 실행 줄이 없습니다. 데이터 폴더가 이미 차 있어 초기화를 건너뛰었기 때문입니다. (`shop` 값이 `한빛 카페`로 돌아간 것은 앞의 경고 박스에서 설명한 watch의 성질 때문입니다.)

::: tip init.sql을 고쳤는데 반영이 안 될 때
`init.sql`은 볼륨이 **비어 있을 때만** 실행됩니다. 고친 초기화 SQL을 다시 적용하려면 볼륨을 지우고(`down -v`, 데이터가 사라집니다) 다시 올려야 합니다. 실제 프로젝트에서는 초기화 SQL 대신 마이그레이션 도구를 쓰는 이유이기도 합니다.
:::

### 10단계: 깨끗이 정리

```bash
docker compose --profile tools down -v
```

```text
...
 Volume dw-e-dev_db-data  Removing
 Network dw-e-dev_default  Removing
 Volume dw-e-dev_db-data  Removed
 Network dw-e-dev_default  Removed
```

::: danger down -v는 DB 데이터를 지웁니다
이 명령은 볼륨 `dw-e-dev_db-data`를 지워 넣은 메뉴 데이터가 모두 사라집니다. 실습을 처음부터 다시 할 때만 씁니다. 평소 하루 작업을 마칠 때는 `docker compose down`(볼륨 유지)이면 충분합니다.
:::

```bash
docker ps -a --filter name=dw-e-dev
docker volume ls --filter name=dw-e-dev
```

```text
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
DRIVER    VOLUME NAME
```

남은 것이 없습니다. 직접 빌드한 이미지 `dw-e-dev-web:dev`는 남아 있으므로, 필요 없으면 `docker image rm dw-e-dev-web:dev`로 지웁니다.

### 이 compose.yaml에 쓴 기술 정리

| 기술 | 배운 레슨 |
|---|---|
| `name:`으로 프로젝트 이름 고정 | [01](./01-why-compose) |
| `build:` + `image:`, `up -d --build` | [02](./02-compose-commands) |
| 기본 네트워크와 서비스 이름 `db` | [03](./03-networks-volumes) |
| 이름 있는 볼륨 + 바인드 마운트(`:ro`) | [03](./03-networks-volumes) |
| `pg_isready` 헬스 체크 + `service_healthy` | [04](./04-depends-healthcheck) |
| `.env` 치환, `${VAR:?}`, `$$` | [05](./05-env-profiles) |
| `profiles: [tools]` | [05](./05-env-profiles) |
| 메모리 한도, `127.0.0.1` 포트, watch | 이번 레슨 |

## 자주 하는 실수

### 1. .env 없이 실행

```text
error while interpolating services.web.environment.DB_USER: required variable DB_USER is missing a value: DB_USER를 .env에 넣으세요
```

- **원인**: `.env`가 없거나 다른 폴더에서 명령을 쳤습니다.
- **해결**: compose.yaml과 같은 폴더에 `.env`를 만듭니다. `.env.example`이 있으면 복사해 채웁니다.

### 2. 웹이 `db error`를 돌려줌

`curl`에 `db error: relation "menu" does not exist` 같은 응답이 옵니다.

- **원인**: 볼륨이 이미 있는 상태에서 `init.sql`을 추가·수정해 초기화가 실행되지 않았습니다.
- **해결**: 데이터가 필요 없으면 `docker compose down -v` 후 다시 올립니다. 데이터가 필요하면 Adminer나 `psql`로 테이블을 직접 만듭니다.

### 3. 헬스 체크에서 $ 변수가 비어 있음

`pg_isready -U ${POSTGRES_USER}`처럼 `$`를 하나만 쓰면, Compose가 내 PC 쪽에서 치환하려다 값이 없어 경고가 납니다.

```text
level=warning msg="The \"POSTGRES_USER\" variable is not set. Defaulting to a blank string."
```

- **원인**: `${...}`는 Compose 치환 문법입니다. `POSTGRES_USER`는 셸이나 `.env`에 없습니다.
- **해결**: 컨테이너 안의 변수를 쓰려면 `$${POSTGRES_USER}`처럼 `$`를 두 번 씁니다.

### 4. watch가 시작되지 않음

```text
none of the selected services is configured for watch, consider setting an 'develop' section
```

- **원인**: `develop.watch` 설정이 없거나 들여쓰기가 틀렸습니다. (develop 설정이 없는 서비스로 watch를 실행해 재현한 메시지입니다.)
- **해결**: `docker compose config`에서 `web` 아래에 `develop:`가 보이는지 확인합니다. Compose가 2.22보다 낮으면 업데이트합니다.

## 직접 해 보기

### 문제 1 ⭐

Adminer 없이(프로필 없이) 올렸다가, 나중에 Adminer만 추가로 올리는 명령을 쓰세요.

::: details 정답 보기

```bash
docker compose up -d
docker compose --profile tools up -d
```

두 번째 명령은 이미 떠 있는 `web`·`db`는 그대로 두고 `adminer`만 새로 만듭니다.
:::

### 문제 2 ⭐

`web`의 메모리 한도를 `mem_limit` 방식으로 바꿔 쓰세요. 적용됐는지 확인하는 명령도 쓰세요.

::: details 정답 보기
`deploy:` 블록을 지우고 `mem_limit: 128m`를 넣은 뒤 `docker compose up -d`, 확인은 `docker stats --no-stream dw-e-dev-web-1`의 LIMIT 칸입니다. 한 서비스에 두 방식을 함께 쓰지 않습니다.
:::

### 문제 3 ⭐⭐

메뉴를 가격 높은 순으로 보여 주도록 `server.js`를 고치고, watch를 쓰는 방법과 쓰지 않는 방법 각각으로 반영하세요.

::: details 정답 보기
SQL을 `order by price desc`로 고칩니다. watch를 켜 두었다면 저장만 하면 `sync+restart`로 반영됩니다. watch가 없으면 `docker compose up -d --build`입니다. 어느 쪽이든 마지막에는 `--build`로 이미지를 갱신해 둡니다.
:::

### 문제 4 ⭐⭐

`init.sql`에 `('콜드브루', 5500)`을 추가했는데 반영되지 않습니다. 이유와, 데이터를 버려도 될 때의 해결 명령을 쓰세요.

::: details 정답 보기
`init.sql`은 볼륨이 비어 있을 때만 실행되기 때문입니다. 데이터를 버려도 되면 `docker compose --profile tools down -v` 후 `docker compose up -d`입니다(`down -v`는 데이터를 영구히 지웁니다).
:::

### 문제 5 ⭐⭐⭐

Redis(`redis:7-alpine`)를 캐시로 추가하세요. 조건: 메모리 한도 64MB, `redis-cli ping` 헬스 체크, `web`은 Redis도 healthy가 된 뒤 시작, 데이터는 남기지 않아도 됨(볼륨 없음), 내 PC에 포트를 열지 않음.

::: details 정답 보기

```yaml
  cache:
    image: redis:7-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5
    deploy:
      resources:
        limits:
          memory: 64m
```

`web`의 `depends_on`에 다음을 추가합니다.

```yaml
      cache:
        condition: service_healthy
```

앱에서는 `cache:6379`로 접속합니다.
:::

## 확인 퀴즈

1. `db`에 `ports`를 쓰지 않았는데 `web`과 `adminer`는 어떻게 DB에 접속하나요?
2. Adminer 로그인 화면의 서버 칸에 `localhost`가 아닌 `db`를 쓰는 이유는?
3. `$${POSTGRES_USER}`에서 `$`를 두 번 쓰는 이유는?
4. `docker compose watch`의 `sync`로 바꾼 코드는 `down` 후 `up -d`를 하면 어떻게 되나요?
5. 하루 작업을 마칠 때 `down`과 `down -v` 중 무엇을 쓰나요?

::: details 정답 보기
1. 같은 Compose 기본 네트워크에 있어 서비스 이름 `db`와 컨테이너 포트 5432로 접속합니다. `ports`는 내 PC에서 들어올 때만 필요합니다.
2. Adminer 컨테이너에게 `localhost`는 자기 자신이고, DB는 `db`라는 다른 컨테이너이기 때문입니다.
3. Compose 치환을 피하고 컨테이너 안의 환경 변수로 채우기 위해서입니다.
4. 옛 이미지로 컨테이너를 새로 만들어 변경이 사라집니다. `--build`로 이미지를 갱신해야 합니다.
5. `down`입니다. 볼륨(DB 데이터)이 남습니다. `down -v`는 데이터를 지웁니다.
:::

## 정리

- 웹 + DB + 관리 도구 개발 환경을 compose.yaml 하나로 만들었습니다: 빌드, 이름 있는 볼륨, 초기화 SQL, 헬스 체크, 프로필, `.env`.
- 서비스마다 메모리 한도를 겁니다. Compose v2는 `deploy.resources.limits`와 `mem_limit` 둘 다 `up`에 적용합니다.
- 포트는 `127.0.0.1:`에만 열고, DB는 포트를 열지 않고 서비스 이름으로만 접속합니다.
- `docker compose watch`(2.22 이상)로 소스 변경을 자동 반영합니다. sync는 이미지를 바꾸지 않으니 마무리는 `--build`.
- 평소에는 `down`, 처음부터 다시 할 때만 `down -v`.

## 다음 단계

Part 5를 마쳤습니다. 이제 띄운 컨테이너를 오래, 안정적으로 돌리는 법을 배웁니다. [Part 6 운영](../part6-operations/01-logging)의 로그 드라이버와 로그 회전부터 시작합니다.
