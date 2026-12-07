---
title: 볼륨 백업과 복원
---

# 볼륨 백업과 복원

<LessonMeta level="초급" :minutes="40" prev="바인드 마운트로 내 PC 폴더를 컨테이너에 연결하고, tmpfs로 메모리 임시 공간을 쓰며, 세 가지 마운트를 구분했습니다." />

## 이번에 배울 것

- 볼륨을 백업하는 기본 패턴: **임시 alpine 컨테이너 + 볼륨 + 바인드 마운트 + `tar`**
- PostgreSQL 볼륨을 `.tar.gz` 파일 하나로 백업하기
- 볼륨을 일부러 지운 뒤 **새 볼륨에 복원**하고 데이터가 돌아왔는지 확인하기
- 백업할 때 컨테이너를 멈춰야 하는 이유(일관성)
- 파일째 백업(물리 백업)과 `pg_dump`(논리 백업)의 차이와 함께 쓰는 법
- PowerShell에서 출력 리디렉션(`>`)으로 백업할 때의 인코딩 함정
- 백업 파일 관리 습관: 이름 규칙, 보관 위치, 복원 연습

## 먼저 알아 둘 것

- [볼륨](./02-volumes): `dw-a-cafe-db` 볼륨과 PostgreSQL 컨테이너 `dw-a-pg`를 만들고 `menu` 테이블에 두 줄을 넣었습니다. 이 레슨은 그 볼륨을 씁니다. 지웠다면 [볼륨](./02-volumes)의 "실습: PostgreSQL 데이터 지키기" 1~3단계를 다시 합니다.
- [바인드 마운트와 tmpfs](./03-bind-mount-tmpfs): PowerShell `${PWD}`와 bash `$(pwd)`, Git Bash의 `MSYS_NO_PATHCONV=1`

실습 폴더는 `C:\docker-practice\backup`(macOS · Linux는 `~/docker-practice/backup`)입니다. 이 폴더로 이동해서 시작합니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/backup
cd ~/docker-practice/backup
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\backup
Set-Location C:\docker-practice\backup
```

:::

## 비유로 이해하기

한빛 카페의 장부 서랍(볼륨)은 관리실이 관리하는 금고 안에 있어서, 사장님이 집에서 직접 열어 볼 수 없습니다. 장부를 복사해 두고 싶으면 이렇게 합니다.

1. 잠깐 일할 **복사 담당 직원**(임시 alpine 컨테이너)을 부릅니다.
2. 직원 한 손에는 **장부 서랍**(볼륨)을, 다른 손에는 **사장님 집 책상과 연결된 창구**(바인드 마운트)를 쥐여 줍니다.
3. 직원이 서랍의 장부를 통째로 **상자에 묶어**(`tar`) 창구로 넘깁니다. 사장님 책상에 상자(백업 파일)가 생깁니다.
4. 일이 끝난 직원은 퇴근합니다(`--rm`).

복원은 반대 방향입니다. 새 서랍과 창구를 쥐여 주고, 창구의 상자를 풀어 서랍에 넣게 합니다. 장부를 복사하는 동안에는 손님 주문을 잠시 멈춰야(컨테이너 멈춤) 앞뒤가 맞는 장부가 됩니다.

## 개념 설명

### 백업 패턴 한눈에 보기

```mermaid
flowchart LR
  subgraph tmp["임시 컨테이너 alpine:3.20 · --rm"]
    d["/data"]
    b["/backup"]
    t["tar czf"]
  end
  vol[("볼륨 dw-a-cafe-db")] -->|"-v 볼륨:/data:ro"| d
  host["C:\docker-practice\backup"] <-->|"-v 현재폴더:/backup"| b
  d --> t --> b
```

볼륨은 Docker가 관리하는 곳이라 내 PC에서 바로 열 수 없습니다. 그래서 **볼륨과 내 PC 폴더를 동시에 붙인 임시 컨테이너**를 띄워, 그 안에서 `tar`로 볼륨 내용을 묶어 내 PC 폴더 쪽에 파일로 씁니다. 볼륨은 읽기만 하므로 `:ro`로 붙입니다. 컨테이너는 `--rm`으로 일이 끝나면 사라지고, 백업 파일만 내 PC에 남습니다.

이 패턴은 볼륨 종류와 상관없이 쓸 수 있고, 필요한 것은 `tar`가 든 작은 이미지(`alpine`, `busybox`)뿐입니다. Docker 공식 문서도 같은 방식을 안내합니다.

### `tar` 짧게 알기

`tar`는 여러 파일과 폴더를 파일 하나로 묶고 푸는 Linux 도구입니다.

| 옵션 | 뜻 |
|---|---|
| `c` | 묶기(create) |
| `x` | 풀기(extract) |
| `t` | 목록 보기(list) |
| `z` | gzip으로 압축 · 해제 |
| `f 파일` | 묶음 파일 이름 |
| `-C 폴더` | 이 폴더로 이동해서 작업 |

`tar czf 묶음.tar.gz -C /data .`는 "`/data`로 가서 현재 폴더(`.`) 전체를 gzip 압축해 `묶음.tar.gz`로 묶어라"는 뜻입니다. `-C /data .`로 쓰면 묶음 안의 경로가 `./base/...`처럼 **상대 경로**가 되어, 풀 때 원하는 폴더에 바로 풀 수 있습니다.

### 1단계: 컨테이너 멈추기

```bash
docker stop dw-a-pg
docker ps -a --filter name=dw-a-
```

```text
dw-a-pg
CONTAINER ID   IMAGE                ...   STATUS                     ...   NAMES
...            postgres:15-alpine   ...   Exited (0) 7 minutes ago   ...   dw-a-pg
```

(출력의 일부 열은 줄였습니다.)

**DB가 돌고 있는 동안 파일을 복사하면 안 됩니다.** PostgreSQL은 데이터 파일과 기록 파일(WAL)을 계속 고치므로, 복사하는 도중에 바뀐 파일과 안 바뀐 파일이 섞여 **앞뒤가 맞지 않는(일관성 없는) 백업**이 됩니다. 이런 백업은 복원해도 DB가 시작하지 못하거나 데이터가 깨질 수 있습니다. 파일째 백업할 때는 컨테이너를 멈추는 것이 가장 단순하고 안전합니다. 멈출 수 없는 운영 DB는 아래의 `pg_dump` 같은 DB 전용 도구를 씁니다.

### 2단계: 볼륨을 파일로 백업

백업 파일 이름에는 **무엇을, 언제** 백업했는지 넣습니다.

::: code-group

```bash [bash]
docker run --rm --memory 256m \
  -v dw-a-cafe-db:/data:ro \
  -v "$(pwd)":/backup \
  alpine:3.20 \
  tar czf /backup/dw-a-cafe-db-2026-12-01.tar.gz -C /data .
```

```powershell [PowerShell]
docker run --rm --memory 256m `
  -v dw-a-cafe-db:/data:ro `
  -v "${PWD}:/backup" `
  alpine:3.20 `
  tar czf /backup/dw-a-cafe-db-2026-12-01.tar.gz -C /data .
```

:::

출력은 없습니다. 이 위키 환경에서 약 2.6초 걸렸습니다. Git Bash에서는 `MSYS_NO_PATHCONV=1`을 켠 상태에서 실행합니다(켜지 않으면 `/backup/...` 경로가 바뀌어 실패합니다).

| 부분 | 뜻 |
|---|---|
| `--rm` | 일이 끝나면 임시 컨테이너 삭제 |
| `-v dw-a-cafe-db:/data:ro` | 백업할 볼륨을 `/data`에 **읽기 전용**으로. 실수로 볼륨을 고치는 일을 막음 |
| `-v "$(pwd)":/backup` | 현재 폴더(백업 파일을 둘 곳)를 `/backup`에 |
| `tar czf /backup/...tar.gz -C /data .` | `/data` 전체를 압축해 `/backup`에 파일로 |

백업 파일을 확인합니다.

::: code-group

```bash [bash]
ls -l
```

```powershell [PowerShell]
Get-ChildItem
```

:::

```text
-rw-r--r-- 1 user 197121 4608973 Dec  1 11:32 dw-a-cafe-db-2026-12-01.tar.gz
```

약 4.6MB입니다(사용자 이름 열은 `user`로 바꿨습니다). 볼륨 안의 실제 크기와 비교해 봅니다.

```bash
docker run --rm -v dw-a-cafe-db:/data:ro alpine:3.20 du -sh /data
```

```text
38.4M	/data
```

38.4MB가 gzip 압축으로 4.6MB가 되었습니다. 빈 DB의 초기 파일은 같은 내용이 많아 잘 압축됩니다. 데이터가 많아지면 비율은 달라집니다.

### 3단계: 백업 파일 안 들여다보기

백업이 제대로 되었는지 묶음 안의 목록을 봅니다. 내 PC에 `tar`가 없어도 alpine 컨테이너로 볼 수 있습니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/backup alpine:3.20 sh -c "tar tzf /backup/dw-a-cafe-db-2026-12-01.tar.gz | head -8; tar tzf /backup/dw-a-cafe-db-2026-12-01.tar.gz | wc -l"
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/backup" alpine:3.20 sh -c "tar tzf /backup/dw-a-cafe-db-2026-12-01.tar.gz | head -8; tar tzf /backup/dw-a-cafe-db-2026-12-01.tar.gz | wc -l"
```

:::

```text
./
./pg_logical/
./pg_logical/snapshots/
./pg_logical/mappings/
./pg_logical/replorigin_checkpoint
./global/
./global/4177
./global/2697
1000
```

경로가 `./`로 시작하는 상대 경로이고, 파일과 폴더가 모두 1,000개 들어 있습니다. PostgreSQL 데이터 폴더의 구성(`global`, `base`, `pg_wal` 등)이 그대로 담겼습니다. 목록이 비어 있거나 `tar: invalid magic` 같은 오류가 나면 백업 파일이 깨진 것입니다.

### 4단계: 사고 재현 — 볼륨 지우기

복원을 연습하기 위해 컨테이너와 볼륨을 일부러 지웁니다.

::: danger 실습 볼륨이라서 지웁니다
아래 명령은 `dw-a-cafe-db` 볼륨의 데이터를 영구히 지웁니다. 3단계에서 백업 파일의 목록을 확인했기 때문에 진행합니다. 실제 업무 데이터로 이 연습을 하지 않습니다. 복원 연습은 항상 **복사본이나 새 볼륨**으로 합니다.
:::

```bash
docker rm dw-a-pg
docker volume rm dw-a-cafe-db
docker volume ls --filter name=dw-a-
```

```text
dw-a-pg
dw-a-cafe-db
DRIVER    VOLUME NAME
```

볼륨 목록이 비었습니다. 이제 데이터는 백업 파일에만 있습니다.

### 5단계: 새 볼륨에 복원

복원할 새 볼륨을 만들고, 백업 파일을 풀어 넣습니다. 원래 이름(`dw-a-cafe-db`)으로 복원해도 되지만, 여기서는 구분하기 쉽게 `dw-a-cafe-db-restored`로 만듭니다.

::: code-group

```bash [bash]
docker volume create dw-a-cafe-db-restored
docker run --rm --memory 256m \
  -v dw-a-cafe-db-restored:/data \
  -v "$(pwd)":/backup:ro \
  alpine:3.20 \
  sh -c "tar xzf /backup/dw-a-cafe-db-2026-12-01.tar.gz -C /data && ls -ln /data | head -4"
```

```powershell [PowerShell]
docker volume create dw-a-cafe-db-restored
docker run --rm --memory 256m `
  -v dw-a-cafe-db-restored:/data `
  -v "${PWD}:/backup:ro" `
  alpine:3.20 `
  sh -c "tar xzf /backup/dw-a-cafe-db-2026-12-01.tar.gz -C /data && ls -ln /data | head -4"
```

:::

```text
dw-a-cafe-db-restored
total 124
-rw-------    1 70       70               3 Dec  1 02:23 PG_VERSION
drwx------    5 70       70            4096 Dec  1 02:32 base
drwx------    2 70       70            4096 Dec  1 02:32 global
```

- 이번에는 방향이 반대입니다. 볼륨은 쓰기 가능으로, 백업 폴더는 `:ro`로 붙였습니다.
- `ls -ln`의 `70 70`은 파일 주인의 사용자 · 그룹 번호입니다. alpine 기반 postgres 이미지의 `postgres` 사용자가 70번입니다. **`tar`는 root로 실행하면 파일 주인과 권한을 그대로 되살립니다.** 권한이 맞아야 PostgreSQL이 데이터 폴더를 열 수 있습니다(`drwx------`처럼 주인만 읽을 수 있어야 PostgreSQL이 시작합니다).

```mermaid
sequenceDiagram
  participant U as 사용자
  participant B as 백업 파일
  participant T as 임시 alpine
  participant V as 새 볼륨
  participant P as postgres 컨테이너
  U->>V: docker volume create
  U->>T: 새 볼륨과 백업 폴더를 붙여 실행
  T->>B: tar.gz 읽기
  T->>V: 풀어서 파일과 권한 기록
  T-->>U: 끝나면 --rm으로 사라짐
  U->>P: 새 볼륨을 데이터 폴더에 붙여 실행
  P->>V: 기존 DB 발견 후 초기화 건너뜀
  P-->>U: SELECT 결과 2줄
```

새 볼륨을 만들고, 그 볼륨과 백업 폴더를 붙인 임시 alpine 컨테이너가 백업 파일을 풀어 파일과 권한을 그대로 기록합니다. 그다음 새 볼륨을 붙인 postgres 컨테이너는 기존 DB를 발견해 초기화를 건너뛰고, 백업 시점의 데이터를 보여 줍니다.

### 6단계: 복원된 볼륨으로 DB 띄우기

::: code-group

```bash [bash]
docker run -d --name dw-a-pg --memory 768m \
  -e POSTGRES_PASSWORD=example-only-password \
  -v dw-a-cafe-db-restored:/var/lib/postgresql/data \
  postgres:15-alpine
docker logs dw-a-pg
```

```powershell [PowerShell]
docker run -d --name dw-a-pg --memory 768m `
  -e POSTGRES_PASSWORD=example-only-password `
  -v dw-a-cafe-db-restored:/var/lib/postgresql/data `
  postgres:15-alpine
docker logs dw-a-pg
```

:::

```text

PostgreSQL Database directory appears to contain a database; Skipping initialization
...
```

초기화를 건너뛰었습니다. 복원된 볼륨에 DB가 있다는 뜻입니다. `pg_isready`가 `accepting connections`를 보일 때까지 기다린 뒤 데이터를 확인합니다.

```bash
docker exec dw-a-pg psql -U postgres -c "SELECT * FROM menu;"
```

```text
 id |    name    | price
----+------------+-------
  1 | 아메리카노 |  4500
  2 | 한빛 라떼  |  5000
(2 rows)
```

볼륨을 지웠던 데이터가 백업 파일에서 돌아왔습니다.

::: warning 같은 이미지 버전으로 복원합니다
파일째 백업은 PostgreSQL의 **데이터 파일 형식 그대로**입니다. 15에서 뜬 백업은 15 이미지(`postgres:15-alpine`)로 복원해야 합니다. 17 같은 다른 주 버전에는 아래의 `pg_dump` 논리 백업을 씁니다. 백업 파일 이름이나 옆의 메모에 이미지 태그를 함께 적어 두면 좋습니다.
:::

### 논리 백업: `pg_dump`

지금까지의 방식은 볼륨의 **파일을 통째로** 묶는 **물리 백업**입니다. DB에는 데이터를 SQL 문장으로 뽑아내는 **논리 백업** 도구가 따로 있습니다. PostgreSQL은 `pg_dump`입니다.

```bash
docker exec dw-a-pg pg_dump -U postgres -t menu > menu-2026-12-01.sql
```

```text
(출력 없음. 현재 폴더에 menu-2026-12-01.sql이 생김)
```

만든 파일에서 데이터 부분을 보면 이렇습니다(bash에서 `grep -A3 'COPY public.menu' menu-2026-12-01.sql`).

```text
COPY public.menu (id, name, price) FROM stdin;
1	아메리카노	4500
2	한빛 라떼	5000
\.
```

- `-t menu`는 `menu` 테이블만 뽑습니다. 빼면 DB 전체를 뽑습니다.
- 결과는 SQL과 데이터가 든 **글 파일**(이 경우 1,973바이트)입니다.

논리 백업은 다른 DB에 다시 넣을 수 있습니다. 새 DB `cafe_copy`를 만들고 넣어 봅니다. `docker exec -i`의 `-i`는 내 PC의 입력(`<` 파일)을 컨테이너로 넘기라는 뜻입니다.

```bash
docker exec dw-a-pg createdb -U postgres cafe_copy
docker exec -i dw-a-pg psql -U postgres -d cafe_copy < menu-2026-12-01.sql
docker exec dw-a-pg psql -U postgres -d cafe_copy -c "SELECT count(*) FROM menu;"
```

```text
...
ALTER TABLE
 count
-------
     2
(1 row)
```

(복원 출력의 앞부분 `SET`, `CREATE TABLE` 같은 줄은 줄였습니다.) PowerShell 5.1은 `<` 입력 리디렉션을 지원하지 않으므로, PowerShell에서는 `Get-Content menu-2026-12-01.sql -Raw -Encoding UTF8 | docker exec -i dw-a-pg psql -U postgres -d cafe_copy`처럼 파이프로 넘기거나 Git Bash에서 실행합니다.

| 항목 | 물리 백업(볼륨 `tar`) | 논리 백업(`pg_dump`) |
|---|---|---|
| 담는 것 | 데이터 폴더의 파일 전체 | SQL 문장과 데이터 |
| DB를 멈춰야 하나 | 예(일관성) | 아니요(실행 중에도 일관된 스냅숏) |
| 다른 주 버전으로 복원 | 불가 | 가능 |
| 일부 테이블만 | 불가 | 가능 |
| 쓰는 도구 | 어떤 볼륨에나 같은 `tar` 패턴 | DB마다 다름(MySQL은 `mysqldump` 등) |
| 크기 · 속도 | 큰 DB에서 빠름 | 큰 DB에서는 느릴 수 있음 |

실무에서는 **DB는 DB 전용 도구(논리 백업)를 기본**으로 쓰고, DB가 아닌 볼륨(업로드 파일, 설정 등)이나 DB를 멈출 수 있는 경우에 볼륨 `tar` 백업을 씁니다. 둘을 함께 두기도 합니다.

### PowerShell의 `>` 리디렉션 함정

`docker exec ... pg_dump > 파일`처럼 **셸의 리디렉션**으로 백업 파일을 만들 때, Windows PowerShell 5.1은 출력을 자기 방식으로 다시 인코딩해 저장합니다. Microsoft 문서 기준으로 5.1의 `>`(`Out-File`) 기본 인코딩은 UTF-16(LE)이고, 줄바꿈도 CRLF로 바뀔 수 있습니다. 그러면 `psql`이 파일을 제대로 읽지 못하거나 한글이 깨질 수 있습니다. (이 위키 환경의 PowerShell은 기본 인코딩을 UTF-8(BOM 포함)로 바꿔 둔 상태라 같은 명령의 결과 파일이 BOM 3바이트와 줄바꿈 차이로 100바이트 커졌고, UTF-16 저장은 재현하지 않았습니다.)

가장 안전한 방법은 **셸 리디렉션을 쓰지 않고** 컨테이너 안에서 파일로 쓴 뒤 꺼내는 것입니다.

```bash
docker exec dw-a-pg pg_dump -U postgres -t menu -f /tmp/menu.sql
docker cp dw-a-pg:/tmp/menu.sql ./menu-2026-12-01.sql
```

`-f`로 컨테이너 안에 파일을 쓰고 `docker cp`로 꺼내면 바이트가 그대로 옮겨집니다. 이 위키 환경에서 1,973바이트로 bash 리디렉션 결과와 크기가 같았습니다(파일 안에 실행마다 바뀌는 줄이 있어 내용이 한 글자도 다르지 않은 것은 아닙니다). 또는 볼륨 백업처럼 임시 컨테이너에 백업 폴더를 바인드 마운트해 그 안에 바로 쓰게 해도 됩니다.

### 여러 볼륨 · 다른 PC로 옮기기

같은 패턴으로 할 수 있는 일들입니다.

- **볼륨 복제**: 한 컨테이너에 원본 볼륨(`:ro`)과 새 볼륨을 함께 붙이고 `cp -a /from/. /to/`로 복사합니다. 백업 파일 없이 볼륨을 복제합니다.
- **다른 PC로 이사**: 백업 파일을 다른 PC로 옮겨 5단계로 복원합니다. 이미지 태그(같은 PostgreSQL 주 버전)를 맞춥니다.
- **컨테이너의 볼륨을 한꺼번에**: `docker run --rm --volumes-from dw-a-pg -v "$(pwd)":/backup alpine:3.20 tar czf ...`처럼 `--volumes-from`을 쓰면 그 컨테이너에 붙은 볼륨이 같은 경로로 모두 붙습니다. 익명 볼륨을 백업할 때 편합니다.

### 백업 습관

```mermaid
flowchart LR
  a["백업<br/>이름에 대상 · 날짜"] --> b["확인<br/>tar tzf 목록"]
  b --> c["보관<br/>다른 디스크 · 다른 장소"]
  c --> d["복원 연습<br/>새 볼륨에 정기적으로"]
  d --> a
```

백업은 만들고(이름에 대상과 날짜), 목록으로 확인하고, PC가 아닌 다른 곳에 보관하고, 정기적으로 새 볼륨에 복원해 보는 것까지가 한 바퀴입니다. **복원해 보지 않은 백업은 백업이 아닙니다.**

- 백업 파일은 같은 PC의 같은 디스크에만 두지 않습니다. 디스크가 고장 나면 원본과 백업이 함께 사라집니다.
- DB 백업 파일에는 고객 정보 같은 **민감한 데이터**가 그대로 들어 있습니다. 공유 폴더, 메신저, git 저장소에 올리지 않고, 회사의 보관 · 암호화 규정을 따릅니다.
- 실제 운영 데이터의 백업 주기 · 보관 기간 · 보관 장소는 팀과 회사 정책으로 정합니다.

### 실습 정리

이 파트에서 만든 자원을 지웁니다. `dw-a-` 이름만 골라 지웁니다.

::: danger 볼륨과 백업 파일을 지우면 되돌릴 수 없습니다
아래 명령은 이 파트의 실습 볼륨을 지웁니다. 다른 이름의 볼륨은 지우지 않도록 이름을 정확히 적습니다.
:::

```bash
docker rm -f dw-a-pg
docker volume rm dw-a-cafe-db-restored
docker ps -a --filter name=dw-a-
docker volume ls --filter name=dw-a-
```

```text
dw-a-pg
dw-a-cafe-db-restored
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
DRIVER    VOLUME NAME
```

목록이 비었으면 정리가 끝난 것입니다. 실습 폴더의 백업 파일(`C:\docker-practice\backup`)은 필요 없으면 탐색기나 `Remove-Item`/`rm`으로 지웁니다.

## 자주 하는 실수

### 1. Git Bash에서 백업 경로가 바뀌어 실패한다

```text
tar: can't open 'C:/Program Files/Git/backup/dw-a-cafe-db-2026-12-01.tar.gz': No such file or directory
```

- **원인**: Git Bash가 `/backup/...` 인자를 Windows 경로로 바꿨습니다. ([바인드 마운트와 tmpfs](./03-bind-mount-tmpfs)에서 같은 변환을 실제로 재현했고, 이 메시지는 그 변환이 `tar`에 일어났을 때의 형태입니다.)
- **해결**: `export MSYS_NO_PATHCONV=1`을 먼저 실행하거나 PowerShell에서 실행합니다.

### 2. DB를 켠 채로 파일째 백업했다

```text
LOG:  database system was not properly shut down; automatic recovery in progress
```

- **원인**: 실행 중인 DB의 파일을 복사하면 일관성이 없는 백업이 됩니다. 복원하면 PostgreSQL이 "제대로 종료되지 않았다"며 복구를 시도하고, 운이 나쁘면 데이터가 어긋나거나 시작하지 못합니다. (이 메시지는 PostgreSQL의 복구 로그 형태를 옮긴 것이며 이 위키 환경에서는 재현하지 않았습니다.)
- **해결**: 파일째 백업 전에는 `docker stop`으로 멈춥니다. 멈출 수 없다면 `pg_dump` 같은 DB 전용 도구를 씁니다.

### 3. 복원한 볼륨으로 PostgreSQL이 시작하지 않는다(권한)

```text
FATAL:  data directory "/var/lib/postgresql/data" has wrong ownership
```

- **원인**: 백업 · 복원 중 파일 주인이 바뀌었습니다. 예를 들어 백업을 Windows 폴더에서 풀었다 다시 묶었거나, root가 아닌 사용자로 `tar`를 풀었습니다. (이 위키 환경에서는 alpine 컨테이너의 root로 풀어 주인 `70`이 그대로 유지되어 이 오류가 나지 않았습니다. 메시지는 PostgreSQL이 내는 형태를 옮긴 것입니다.)
- **해결**: 이 레슨처럼 컨테이너 안에서 root로 `tar`를 풀어 주인과 권한을 보존합니다. 이미 틀어졌다면 `docker run --rm -v 볼륨:/data alpine:3.20 chown -R 70:70 /data`로 postgres(alpine 이미지 기준 70번)에게 돌려줍니다. Debian 기반 `postgres:15` 이미지는 사용자 번호가 다르므로(999) 이미지에 맞춰야 합니다.

### 4. 복원할 볼륨에 이미 데이터가 있었다

```text
PostgreSQL Database directory appears to contain a database; Skipping initialization
```

(그런데 `SELECT` 결과가 백업과 다르다)

- **원인**: 빈 볼륨이 아니라 기존 데이터가 든 볼륨에 백업을 풀었습니다. `tar`는 같은 이름의 파일만 덮어쓰고 나머지는 그대로 두므로, 옛 파일과 새 파일이 섞입니다.
- **해결**: 복원은 항상 **새로 만든 빈 볼륨**에 합니다. `docker volume create` 직후의 볼륨을 쓰고, 확인한 뒤 컨테이너가 그 볼륨을 쓰게 바꿉니다.

### 5. `.tar.gz`가 아닌데 `z` 옵션으로 풀었다

```text
tar: invalid magic
tar: short read
```

```text
tar: unexpected end of file
tar: short read
```

- **원인**: 첫 번째는 압축하지 않고(`z` 없이) 만든 `.tar`를 `tar xzf`로 풀었을 때, 두 번째는 `.tar.gz` 파일이 중간에 잘렸을 때 alpine(BusyBox) `tar`가 낸 실제 메시지입니다. 다른 이미지의 GNU `tar`는 문구가 다릅니다.
- **해결**: 만들 때와 같은 옵션으로 풉니다. `tar tzf`로 목록이 보이는지 먼저 확인하고, 파일 크기가 백업 직후와 같은지 비교합니다.

## 직접 해 보기

모든 문제는 `C:\docker-practice\backup`에서 실행하고, Git Bash는 `MSYS_NO_PATHCONV=1`을 켭니다.

### 문제 1 ⭐ 연습 볼륨 백업

`dw-a-notes` 볼륨에 `/data/memo.txt`("바다 서점 주문 3건")를 만들고, `dw-a-notes-2026-12-01.tar.gz`로 백업한 뒤 목록을 확인해 보세요.

::: details 정답 보기
```bash
docker run --rm -v dw-a-notes:/data alpine:3.20 sh -c "echo '바다 서점 주문 3건' > /data/memo.txt"
docker run --rm -v dw-a-notes:/data:ro -v "$(pwd)":/backup alpine:3.20 tar czf /backup/dw-a-notes-2026-12-01.tar.gz -C /data .
docker run --rm -v "$(pwd)":/backup alpine:3.20 tar tzf /backup/dw-a-notes-2026-12-01.tar.gz
```

목록에 `./`와 `./memo.txt`가 나옵니다. PowerShell에서는 `"$(pwd)":/backup`을 `"${PWD}:/backup"`으로 바꿉니다.
:::

### 문제 2 ⭐ 다른 이름으로 복원

문제 1의 백업을 `dw-a-notes-copy` 볼륨에 복원하고 `memo.txt` 내용을 확인해 보세요.

::: details 정답 보기
```bash
docker volume create dw-a-notes-copy
docker run --rm -v dw-a-notes-copy:/data -v "$(pwd)":/backup:ro alpine:3.20 tar xzf /backup/dw-a-notes-2026-12-01.tar.gz -C /data
docker run --rm -v dw-a-notes-copy:/data alpine:3.20 cat /data/memo.txt
```

`바다 서점 주문 3건`이 나오면 성공입니다.
:::

### 문제 3 ⭐⭐ 백업 없이 볼륨 복제

백업 파일을 만들지 않고 `dw-a-notes`를 `dw-a-notes-clone`으로 복제해 보세요.

::: details 정답 보기
```bash
docker run --rm -v dw-a-notes:/from:ro -v dw-a-notes-clone:/to alpine:3.20 cp -a /from/. /to/
docker run --rm -v dw-a-notes-clone:/data alpine:3.20 cat /data/memo.txt
```

`cp -a`는 주인 · 권한 · 시각을 보존해 복사합니다. `/from/.`처럼 끝에 `/.`을 붙이면 폴더 안의 숨김 파일까지 모두 복사합니다.
:::

### 문제 4 ⭐⭐ 백업 파일 크기 비교

문제 1의 볼륨을 압축하지 않고(`tar cf`, 이름은 `.tar`) 백업해, `.tar.gz`와 크기를 비교해 보세요. 작은 파일 하나인데 왜 `.tar`가 훨씬 클까요?

::: details 정답 보기
```bash
docker run --rm -v dw-a-notes:/data:ro -v "$(pwd)":/backup alpine:3.20 tar cf /backup/dw-a-notes-2026-12-01.tar -C /data .
```

이 위키 환경에서는 `.tar`가 2,560바이트, `.tar.gz`가 161바이트였습니다. 내용은 30바이트도 안 되는데 `.tar`가 큰 이유는, `tar` 형식이 파일 · 폴더마다 512바이트 머리를 붙이고 내용도 512바이트 단위로 채우며, 묶음 끝에 빈 블록을 덧붙이기 때문입니다. 채운 부분은 모두 0이라 gzip이 아주 잘 줄입니다.
:::

### 문제 5 ⭐⭐⭐ 논리 백업으로 버전 넘기기

`postgres:15-alpine` 컨테이너의 `menu` 테이블을 `pg_dump`로 뽑아, `postgres:17-alpine` 컨테이너에 복원해 보세요. 두 DB를 동시에 띄우지 않도록 순서를 정합니다.

::: details 정답 보기
```bash
# 1) 15에서 뽑기 (dw-a-pg가 15로 떠 있다고 가정)
docker exec dw-a-pg pg_dump -U postgres -t menu -f /tmp/menu.sql
docker cp dw-a-pg:/tmp/menu.sql ./menu-15.sql
docker stop dw-a-pg

# 2) 17 띄우고 넣기 (새 볼륨)
docker run -d --name dw-a-pg17 --memory 768m -e POSTGRES_PASSWORD=example-only-password -v dw-a-cafe-db17:/var/lib/postgresql/data postgres:17-alpine
docker exec dw-a-pg17 pg_isready -U postgres
docker exec -i dw-a-pg17 psql -U postgres < menu-15.sql
docker exec dw-a-pg17 psql -U postgres -c "SELECT * FROM menu;"

# 3) 정리
docker rm -f dw-a-pg17
docker volume rm dw-a-cafe-db17
```

`pg_isready`가 `accepting connections`를 보일 때까지 기다린 뒤 넣습니다. 논리 백업은 SQL이라 주 버전이 달라도 들어갑니다. 반대로 15의 볼륨을 17에 그대로 붙이면 데이터 파일 형식이 달라 시작하지 못합니다. PowerShell에서는 `<` 대신 `Get-Content menu-15.sql -Raw -Encoding UTF8 | docker exec -i dw-a-pg17 psql -U postgres`를 씁니다. 이 문제의 17 복원 과정은 이 위키 환경에서 실행하지 않았습니다.
:::

연습이 끝나면 `docker volume rm dw-a-notes dw-a-notes-copy dw-a-notes-clone`으로 정리합니다.

## 확인 퀴즈

1. 볼륨을 백업할 때 임시 컨테이너에 붙이는 두 가지는 무엇이고, 각각 어떤 모드로 붙이나요?
2. `tar czf 파일.tar.gz -C /data .`에서 `-C /data .`를 쓰는 이유는 무엇인가요?
3. PostgreSQL 볼륨을 파일째 백업하기 전에 컨테이너를 멈추는 이유는 무엇인가요?
4. 물리 백업과 논리 백업 중, 다른 주 버전으로 옮길 때 쓸 수 있는 것은 무엇인가요?
5. 복원을 기존 볼륨이 아니라 새 볼륨에 하는 이유는 무엇인가요?

::: details 정답 보기
1. 백업할 볼륨(읽기 전용 `:ro`)과 백업 파일을 둘 내 PC 폴더(바인드 마운트, 쓰기 가능)입니다. 복원할 때는 반대로 새 볼륨을 쓰기 가능, 백업 폴더를 `:ro`로 붙입니다.
2. 묶음 안의 경로를 `./...` 상대 경로로 만들어, 풀 때 원하는 폴더(`-C /data`)에 바로 풀 수 있게 하기 위해서입니다.
3. 실행 중인 DB는 파일을 계속 고치므로, 복사 도중의 파일이 섞여 일관성 없는 백업이 되기 때문입니다.
4. 논리 백업(`pg_dump`)입니다. 물리 백업은 데이터 파일 형식 그대로라 같은 주 버전에만 복원할 수 있습니다.
5. 기존 데이터와 백업 데이터가 섞이지 않게 하고, 복원이 실패해도 원래 볼륨이 남아 있게 하기 위해서입니다.
:::

## 정리

- 볼륨 백업 패턴: `docker run --rm -v 볼륨:/data:ro -v 현재폴더:/backup alpine tar czf /backup/이름-날짜.tar.gz -C /data .`
- 복원은 **새 빈 볼륨**에: `-v 새볼륨:/data -v 현재폴더:/backup:ro ... tar xzf ... -C /data`. root로 풀면 주인 · 권한이 유지됩니다.
- 파일째 백업 전에는 **DB 컨테이너를 멈춥니다.** 멈출 수 없으면 `pg_dump` 같은 논리 백업을 씁니다.
- 논리 백업은 다른 주 버전 · 일부 테이블 복원이 가능합니다. PowerShell `>` 대신 `-f`와 `docker cp`로 꺼내면 인코딩 문제가 없습니다.
- 백업은 확인 · 다른 곳 보관 · **복원 연습**까지 해야 완성입니다. DB 백업 파일은 민감한 데이터로 다룹니다.

## 다음 단계

Part 3을 마쳤습니다. [컨테이너 네트워크 기초: IP · 포트 · NAT](../part4-network/01-network-basics)에서 컨테이너끼리, 그리고 내 PC와 컨테이너가 어떻게 통신하는지 배웁니다.
