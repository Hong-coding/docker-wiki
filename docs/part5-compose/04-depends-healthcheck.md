---
title: 'depends_on과 healthcheck: 시작 순서 제대로 맞추기'
---

# depends_on과 healthcheck: 시작 순서 제대로 맞추기

<LessonMeta level="중급" :minutes="45" prev="Compose의 기본 네트워크와 서비스 이름 DNS, 이름 있는 볼륨 · 외부 볼륨 · 바인드 마운트를 배웠습니다." />

## 이번에 배울 것

- "컨테이너가 시작됐다"와 "서비스가 준비됐다"가 왜 다른지
- `depends_on` 단순형(목록)이 보장하는 것과 보장하지 않는 것
- 실제로 재현한 시작 순서 실패: `Connection refused`
- `healthcheck`로 준비 상태를 알려 주기(PostgreSQL `pg_isready`)
- `condition: service_healthy`로 준비될 때까지 기다리기
- `condition: service_completed_successfully`로 마이그레이션(초기화) 작업이 끝난 뒤 앱 띄우기
- healthcheck의 `interval` · `timeout` · `retries` · `start_period`

## 먼저 알아 둘 것

- [Compose 명령](./02-compose-commands)과 [Compose의 네트워크와 볼륨](./03-networks-volumes)을 마쳤다고 가정합니다.
- 헬스 체크 자체(컨테이너 상태 `healthy`/`unhealthy`)는 [헬스 체크로 상태 감시하기](../part6-operations/03-healthcheck)에서 운영 관점으로 다시 다룹니다. 이 레슨은 **시작 순서**에 집중합니다.
- 실습 폴더: `C:\docker-practice\compose\04`(macOS·Linux `~/docker-practice/compose/04`)

## 비유로 이해하기

한빛 카페의 아침입니다. 매니저가 "에스프레소 머신 켜고, 그다음 바리스타 출근"이라고 정했습니다.

- **단순 depends_on**은 "머신 **전원 버튼을 누른 다음** 바리스타를 들여보내"입니다. 버튼을 누르자마자 바리스타가 들어와 커피를 내리려 하지만, 머신은 아직 물을 데우는 중이라 커피가 나오지 않습니다.
- **healthcheck**는 머신 앞의 "예열 완료" 초록 불입니다. 몇 초마다 불을 확인합니다.
- **condition: service_healthy**는 "**초록 불이 켜진 다음** 바리스타를 들여보내"입니다.
- **condition: service_completed_successfully**는 "청소 담당이 **청소를 다 끝내고 퇴근한 뒤에** 문을 열어"입니다. 청소가 실패하면 문을 열지 않습니다.

## 개념 설명

### 시작됨과 준비됨은 다릅니다

PostgreSQL 컨테이너는 시작된 뒤에도 데이터 폴더를 초기화하고, 설정을 읽고, 접속을 받을 준비를 하는 데 몇 초가 걸립니다. 처음 띄울 때(빈 볼륨)는 초기화 때문에 더 오래 걸립니다.

```mermaid
sequenceDiagram
  participant C as Compose
  participant D as db 컨테이너
  participant A as app 컨테이너
  C->>D: 시작
  Note over D: 프로세스 시작됨 (running)
  C->>A: 바로 시작
  A->>D: 접속 시도
  D-->>A: Connection refused
  Note over A: 오류로 종료
  Note over D: 몇 초 뒤 준비 완료
```

Compose는 `db`의 **프로세스가 시작되자마자** `app`을 띄웁니다. `app`이 접속을 시도하는 순간 DB는 아직 문을 열지 않았으므로 연결이 거부되고, 앱은 오류로 죽습니다. DB는 몇 초 뒤에야 준비가 끝납니다.

### 실패 재현: 단순 depends_on

앱 대신 PostgreSQL 클라이언트 `psql`로 "접속해서 쿼리 한 번 하고 끝나는" 서비스를 만들어 재현합니다. `postgres:15-alpine` 이미지에 `psql`이 들어 있으므로 같은 이미지를 클라이언트로도 씁니다.

```yaml [compose.yaml]
name: dw-e-order
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: example-only-password   # 예시 값. 실제로는 .env로 넘깁니다
      POSTGRES_DB: cafe
    mem_limit: 512m
  app:
    image: postgres:15-alpine
    command: ["psql", "-h", "db", "-U", "postgres", "-d", "cafe", "-c", "select 'connected' as status"]
    environment:
      PGPASSWORD: example-only-password
    depends_on:
      - db
    mem_limit: 64m
```

`depends_on: - db`는 "`db`를 먼저 시작하고 `app`을 시작해"라는 뜻입니다.

```bash
docker compose up -d
```

```text
 Network dw-e-order_default  Creating
 Network dw-e-order_default  Created
 Container dw-e-order-db-1  Creating
 Container dw-e-order-db-1  Created
 Container dw-e-order-app-1  Creating
 Container dw-e-order-app-1  Created
 Container dw-e-order-db-1  Starting
 Container dw-e-order-db-1  Started
 Container dw-e-order-app-1  Starting
 Container dw-e-order-app-1  Started
```

순서는 지켰습니다(`db` Started → `app` Starting). 하지만 결과를 보면 다릅니다.

```bash
docker compose ps -a
```

```text
NAME               IMAGE                COMMAND                   SERVICE   CREATED         STATUS                     PORTS
dw-e-order-app-1   postgres:15-alpine   "docker-entrypoint.s…"   app       6 seconds ago   Exited (2) 5 seconds ago   
dw-e-order-db-1    postgres:15-alpine   "docker-entrypoint.s…"   db        6 seconds ago   Up 5 seconds               5432/tcp
```

```bash
docker compose logs app
```

```text
app-1  | psql: error: connection to server at "db" (192.168.32.2), port 5432 failed: Connection refused
app-1  | 	Is the server running on that host and accepting TCP/IP connections?
```

- `"db" (192.168.32.2)`: 이름은 제대로 찾았습니다. 네트워크 문제가 아닙니다. IP는 PC마다 다릅니다.
- `Connection refused`: 그 주소의 5432번 포트에서 아무도 접속을 받지 않았습니다. DB가 아직 준비 중이었습니다.

PC가 빠르거나 DB 볼륨에 이미 데이터가 있으면 운 좋게 성공할 때도 있습니다. 그래서 "어제는 됐는데 오늘은 안 된다"는 식의 **가끔 나는 오류**가 됩니다. 정리하고 다음으로 넘어갑니다.

```bash
docker compose down
```

### healthcheck: 준비됐는지 알려 주기

healthcheck(헬스 체크)는 Docker가 컨테이너 안에서 **정해진 명령을 주기적으로 실행**해서, 성공(종료 코드 0)하면 `healthy`, 여러 번 실패하면 `unhealthy`로 표시하는 기능입니다.

PostgreSQL에는 "지금 접속을 받을 수 있나?"를 확인하는 `pg_isready`라는 도구가 이미지에 들어 있습니다.

```yaml
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d cafe"]
      interval: 5s
      timeout: 3s
      retries: 5
      start_period: 10s
```

| 키 | 뜻 | 기본값 |
|---|---|---|
| `test` | 실행할 명령. `CMD-SHELL`이면 셸로, `CMD`면 셸 없이 바로 실행 | (없음) |
| `interval` | 검사 간격 | 30s |
| `timeout` | 한 번의 검사가 이보다 오래 걸리면 실패로 침 | 30s |
| `retries` | 연속 몇 번 실패하면 `unhealthy`로 바꿀지 | 3 |
| `start_period` | 시작 직후 유예 시간. 이 동안의 실패는 `retries`에 세지 않음 | 0s |

기본값 `interval: 30s`를 그대로 두면 **첫 검사까지 30초를 기다리므로** 개발 환경이 느리게 뜹니다. 시작 순서를 맞추는 용도라면 5초 안팎으로 짧게 둡니다. 너무 짧게(1초 이하) 두면 검사 자체가 CPU를 씁니다.

```mermaid
stateDiagram-v2
  [*] --> starting: 컨테이너 시작
  starting --> healthy: 검사 성공
  starting --> starting: start_period 안의 실패
  starting --> unhealthy: retries번 연속 실패
  healthy --> unhealthy: retries번 연속 실패
  unhealthy --> healthy: 검사 성공
```

컨테이너는 시작하면 `starting` 상태로 시작해, 검사가 한 번 성공하면 `healthy`가 됩니다. 유예 시간이 지난 뒤 연속으로 `retries`번 실패하면 `unhealthy`가 되고, 다시 성공하면 `healthy`로 돌아옵니다.

::: tip -U와 -d를 꼭 적습니다
`pg_isready`만 쓰면 기본 사용자 이름(`root`)으로 확인하기 때문에, 상태는 맞게 나오더라도 PostgreSQL 로그에 `FATAL: role "root" does not exist`가 반복해서 쌓입니다. `-U postgres -d cafe`처럼 실제 사용자와 DB를 적습니다.
:::

### condition: service_healthy

`depends_on`을 **맵 형식**으로 쓰면 조건을 붙일 수 있습니다.

```yaml
    depends_on:
      db:
        condition: service_healthy
```

| condition | 기다리는 것 |
|---|---|
| `service_started` | 시작만 되면(단순형 목록과 같음) |
| `service_healthy` | healthcheck가 `healthy`가 될 때까지 |
| `service_completed_successfully` | 그 서비스가 **종료 코드 0으로 끝날 때까지** |

`service_healthy`를 쓰려면 상대 서비스에 반드시 `healthcheck`가 있어야 합니다(이미지에 `HEALTHCHECK`가 들어 있어도 됩니다).

### condition: service_completed_successfully

실무에서는 DB가 준비된 뒤 **테이블을 만드는 마이그레이션**을 먼저 돌리고, 그게 끝나야 앱을 띄우는 경우가 많습니다. 이때 쓰는 조건입니다. 세 서비스로 구성해 봅니다.

```yaml [compose.yaml]
name: dw-e-order
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: example-only-password
      POSTGRES_DB: cafe
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d cafe"]
      interval: 5s
      timeout: 3s
      retries: 5
      start_period: 10s
    mem_limit: 512m
  migrate:                       # 테이블을 만들고 끝나는 일회성 작업
    image: postgres:15-alpine
    command: ["psql", "-h", "db", "-U", "postgres", "-d", "cafe", "-c", "create table menu(name text); insert into menu values ('아메리카노')"]
    environment:
      PGPASSWORD: example-only-password
    depends_on:
      db:
        condition: service_healthy
    mem_limit: 64m
  app:                           # 앱 대신 메뉴를 조회하는 클라이언트
    image: postgres:15-alpine
    command: ["psql", "-h", "db", "-U", "postgres", "-d", "cafe", "-c", "select name from menu"]
    environment:
      PGPASSWORD: example-only-password
    depends_on:
      db:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
    mem_limit: 64m
```

```mermaid
flowchart LR
  db["db<br/>healthcheck: pg_isready"] -->|"service_healthy"| mig["migrate<br/>테이블 생성 후 종료"]
  db -->|"service_healthy"| app["app"]
  mig -->|"service_completed_successfully"| app
```

`migrate`는 `db`가 healthy가 된 뒤에 시작하고, `app`은 `db`가 healthy이면서 `migrate`가 **성공적으로 끝난 뒤에** 시작합니다.

```bash
docker compose up -d
```

```text
 Network dw-e-order_default  Creating
 Network dw-e-order_default  Created
 Container dw-e-order-db-1  Creating
 Container dw-e-order-db-1  Created
 Container dw-e-order-migrate-1  Creating
 Container dw-e-order-migrate-1  Created
 Container dw-e-order-app-1  Creating
 Container dw-e-order-app-1  Created
 Container dw-e-order-db-1  Starting
 Container dw-e-order-db-1  Started
 Container dw-e-order-db-1  Waiting
 Container dw-e-order-db-1  Healthy
 Container dw-e-order-migrate-1  Starting
 Container dw-e-order-migrate-1  Started
 Container dw-e-order-db-1  Waiting
 Container dw-e-order-migrate-1  Waiting
 Container dw-e-order-db-1  Healthy
 Container dw-e-order-migrate-1  Exited
 Container dw-e-order-app-1  Starting
 Container dw-e-order-app-1  Started
```

출력을 순서대로 읽으면 다음과 같습니다.

1. 세 컨테이너를 모두 **만들어(Created)** 두고,
2. `db`를 시작한 뒤 `Waiting` → `Healthy`가 될 때까지 기다렸다가,
3. `migrate`를 시작하고, `migrate`가 `Exited`(끝남)할 때까지 기다린 뒤,
4. 마지막에 `app`을 시작했습니다.

이 PC에서 전체가 약 8초 걸렸습니다. `up -d`는 이 기다림이 끝나야 터미널을 돌려줍니다.

```bash
docker compose ps -a
```

```text
NAME                   IMAGE                COMMAND                   SERVICE   CREATED         STATUS                    PORTS
dw-e-order-app-1       postgres:15-alpine   "docker-entrypoint.s…"   app       8 seconds ago   Exited (0) 1 second ago   
dw-e-order-db-1        postgres:15-alpine   "docker-entrypoint.s…"   db        8 seconds ago   Up 7 seconds (healthy)    5432/tcp
dw-e-order-migrate-1   postgres:15-alpine   "docker-entrypoint.s…"   migrate   8 seconds ago   Exited (0) 1 second ago   
```

`db`의 STATUS에 `(healthy)`가 붙었습니다. `migrate`와 `app`은 할 일을 마치고 종료 코드 0으로 끝났습니다.

```bash
docker compose logs migrate app
```

```text
app-1      |     name    
migrate-1  | CREATE TABLE
app-1      | ------------
migrate-1  | INSERT 0 1
app-1      |  아메리카노
app-1      | (1 row)
app-1      | 
```

두 서비스 로그가 시간순으로 섞여 나왔습니다. `migrate`가 테이블을 만들고 한 줄을 넣었고, `app`은 그 행을 읽었습니다. 같은 조회를 단순 depends_on으로 했다면 테이블이 없다는 오류나 연결 거부가 났을 것입니다.

헬스 체크 상태는 `docker inspect`로도 볼 수 있습니다. 템플릿에 중괄호가 들어가므로 아래 블록 그대로 칩니다.

```bash
docker inspect --format '{{.State.Health.Status}}' dw-e-order-db-1
```

```text
healthy
```

검사 명령을 직접 실행해 볼 수도 있습니다.

```bash
docker compose exec db pg_isready -U postgres -d cafe
```

```text
/var/run/postgresql:5432 - accepting connections
```

### 초기화 작업이 실패하면

같은 프로젝트에서 `up -d`를 한 번 더 치면, 멈춰 있던 `migrate`가 다시 실행되면서 이미 있는 테이블을 또 만들려다 실패합니다.

```bash
docker compose up -d
```

```text
...
 Container dw-e-order-db-1  Waiting
 Container dw-e-order-db-1  Healthy
 Container dw-e-order-migrate-1  service "migrate" didn't complete successfully: exit 1
service "migrate" didn't complete successfully: exit 1
```

```bash
docker compose logs migrate --no-log-prefix
```

```text
...
ERROR:  relation "menu" already exists
```

`migrate`가 종료 코드 1로 끝났으므로 Compose는 `app`을 시작하지 않고 멈췄습니다. 실패한 초기화 위에서 앱이 엉뚱하게 도는 것보다 이렇게 멈추는 편이 안전합니다. 실제 마이그레이션 도구(Flyway, Liquibase, Prisma 등)는 "이미 적용한 변경은 건너뛰기"를 지원하므로 여러 번 돌려도 성공합니다. SQL을 직접 쓴다면 `create table if not exists`처럼 여러 번 실행해도 안전하게 씁니다.

정리합니다. 이 실습은 이름 있는 볼륨을 쓰지 않았으므로 `down`으로 충분합니다.

```bash
docker compose down
```

### depends_on이 하지 않는 일

| 상황 | depends_on이 도와주나? |
|---|---|
| 처음 `up` 할 때 시작 순서 | 예 |
| 처음 `up` 할 때 준비될 때까지 기다리기 | `service_healthy`일 때만 예 |
| 실행 중에 DB가 재시작됨 | **아니요.** 앱이 다시 연결해야 합니다 |
| 다른 서버에 있는 DB | **아니요.** 같은 Compose 프로젝트 안에서만 |
| Swarm(`docker stack deploy`) | **아니요.** 무시됩니다([Docker Swarm 맛보기](../part9-orchestration/02-swarm)) |

그래서 실무 앱은 **접속 재시도 로직**(연결이 실패하면 몇 초 뒤 다시 시도)을 함께 갖추는 것이 원칙입니다. `depends_on` + healthcheck는 개발 환경을 깔끔하게 띄우는 장치이고, 앱의 재시도는 운영에서 살아남는 장치입니다. 둘 다 필요합니다.

`restart: on-failure`를 앱 서비스에 주면 연결 실패로 죽었을 때 Docker가 다시 띄워 주므로, 재시도가 없는 앱의 임시 방편이 됩니다([재시작 정책과 자동 실행](../part1-container/05-restart-policy)).

### 다른 서비스의 헬스 체크 예

| 서비스 | test 예시 | 비고 |
|---|---|---|
| PostgreSQL | `pg_isready -U postgres -d cafe` | 이미지에 포함 |
| MySQL | `mysqladmin ping -h localhost` | 이미지에 포함 |
| Redis | `redis-cli ping` | 응답 `PONG` |
| nginx(alpine) | `wget -qO- http://localhost/ \|\| exit 1` | alpine에 `wget` 포함, `curl`은 없음 |
| Node 앱 | `node -e "require('http').get('http://localhost:3000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"` | 이미지에 curl이 없을 때 |

헬스 체크 명령은 **컨테이너 안에서** 실행되므로, 그 이미지에 있는 프로그램만 쓸 수 있습니다. slim·alpine 이미지에는 `curl`이 없는 경우가 많습니다.

## 자주 하는 실수

### 1. 단순 depends_on만 믿음

```text
psql: error: connection to server at "db" (192.168.32.2), port 5432 failed: Connection refused
```

- **원인**: `depends_on: - db`는 시작 순서만 맞출 뿐, DB가 준비될 때까지 기다리지 않습니다.
- **해결**: `db`에 `healthcheck`를 넣고 `depends_on.db.condition: service_healthy`로 바꿉니다. 앱에는 재시도 로직을 둡니다.

### 2. healthcheck 없이 service_healthy

```text
 Container dw-e-nohc-db-1  Waiting
 Container dw-e-nohc-db-1  Error
dependency failed to start: container dw-e-nohc-db-1 has no healthcheck configured
```

- **원인**: `condition: service_healthy`인데 상대 서비스에 `healthcheck`가 없습니다. 위 출력은 healthcheck가 없는 `db`(busybox)에 `service_healthy`를 걸어 재현한 것입니다.
- **해결**: 상대 서비스에 `healthcheck`를 추가합니다.

### 3. 초기화 서비스가 실패해 앱이 안 뜸

```text
service "migrate" didn't complete successfully: exit 1
```

- **원인**: `service_completed_successfully`로 기다리던 서비스가 0이 아닌 코드로 끝났습니다.
- **해결**: `docker compose logs migrate`로 원인을 봅니다. 여러 번 실행해도 안전하게(`if not exists` 등) 만듭니다.

### 4. 헬스 체크가 영원히 starting/unhealthy

`docker compose ps`에서 `(health: starting)`이 오래 가거나 `(unhealthy)`가 됩니다.

- **원인**: 검사 명령이 이미지에 없거나(`curl: not found`), 사용자·DB 이름이 틀렸거나, `interval`이 너무 깁니다.
- **해결**: 검사 명령을 `docker compose exec 서비스 명령`으로 직접 쳐서 종료 코드를 확인합니다. 마지막 검사 결과는 `docker inspect` 출력의 `State.Health.Log`에 남습니다.

## 직접 해 보기

### 문제 1 ⭐

단순 depends_on 예제를 직접 올려 `app`이 `Connection refused`로 죽는지 확인하세요. 한 번에 재현되지 않으면 무엇 때문일까요?

::: details 정답 보기
PC가 빠르거나 DB가 이미 초기화된 상태면 운 좋게 준비가 먼저 끝날 수 있습니다. `docker compose down`으로 지운 뒤 다시 올려 보면 대부분 재현됩니다. 이것이 "가끔 나는 오류"가 되는 이유입니다.
:::

### 문제 2 ⭐

`db`의 `interval`을 지우면(기본 30s) `up -d`가 끝나기까지 시간이 어떻게 바뀌나요?

::: details 정답 보기
첫 검사가 30초 뒤에 실행되므로 `db`가 healthy가 되기까지 약 30초가 걸리고, `up -d`도 그만큼 늦게 끝납니다.
:::

### 문제 3 ⭐⭐

Redis(`redis:7-alpine`)를 `cache` 서비스로 추가하고, `app`이 `cache`도 healthy가 된 뒤에 시작하도록 고치세요.

::: details 정답 보기

```yaml
  cache:
    image: redis:7-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5
    mem_limit: 64m
  app:
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
```
:::

### 문제 4 ⭐⭐

`migrate`를 여러 번 실행해도 실패하지 않도록 SQL을 고치세요.

::: details 정답 보기
`create table if not exists menu(name text); insert into menu select '아메리카노' where not exists (select 1 from menu where name = '아메리카노')`처럼 씁니다. 실무에서는 Flyway 같은 마이그레이션 도구를 씁니다.
:::

### 문제 5 ⭐⭐⭐

`depends_on`과 healthcheck를 모두 갖췄는데도, 운영 중 DB 컨테이너가 재시작되자 앱이 계속 오류를 냅니다. 이유와 대책 두 가지를 쓰세요.

::: details 정답 보기
`depends_on`은 처음 시작할 때만 순서를 맞춥니다. 실행 중 끊긴 연결은 앱이 스스로 다시 맺어야 합니다. 대책: (1) 앱에 연결 재시도·커넥션 풀 검증 설정을 넣는다, (2) 앱 서비스에 `restart: on-failure` 등 재시작 정책을 둔다.
:::

## 확인 퀴즈

1. 단순형 `depends_on: - db`가 보장하는 것은 무엇인가요?
2. `service_healthy`를 쓰려면 상대 서비스에 무엇이 있어야 하나요?
3. `start_period`는 무엇을 위한 설정인가요?
4. 마이그레이션처럼 "끝나야 하는" 서비스를 기다리는 조건은 무엇인가요?

::: details 정답 보기
1. 시작 순서뿐입니다. 준비될 때까지 기다리지는 않습니다.
2. `healthcheck`(또는 이미지의 `HEALTHCHECK`)입니다.
3. 시작 직후 준비 시간 동안의 검사 실패를 `retries`에 세지 않는 유예 시간입니다.
4. `condition: service_completed_successfully`입니다.
:::

## 정리

- "컨테이너 시작됨"과 "서비스 준비됨"은 다릅니다. 단순 depends_on은 앞의 것만 맞춥니다.
- `healthcheck`로 준비 상태를 알리고, `condition: service_healthy`로 기다립니다. PostgreSQL은 `pg_isready -U 사용자 -d DB`.
- 개발 환경에서는 `interval`을 5초 안팎으로 짧게 둡니다.
- 마이그레이션 같은 일회성 작업은 `service_completed_successfully`로 성공을 기다립니다. 실패하면 앱을 띄우지 않습니다.
- depends_on은 처음 시작할 때만 동작합니다. 앱에는 재시도 로직을 둡니다.

## 다음 단계

비밀번호를 compose.yaml에 그대로 적은 것이 계속 마음에 걸립니다. [환경 변수 · .env 파일 · profiles · override](./05-env-profiles)에서 설정을 파일 밖으로 빼는 법을 배웁니다.
