---
title: '볼륨: 만들기 · 붙이기 · 살펴보기'
---

# 볼륨: 만들기 · 붙이기 · 살펴보기

<LessonMeta level="초급" :minutes="45" prev="컨테이너의 쓰기 가능 레이어는 docker rm과 함께 사라지므로, 남겨야 할 데이터는 바깥 저장 공간에 마운트해야 한다는 것을 배웠습니다." />

## 이번에 배울 것

- **볼륨(volume)** 이 무엇이고 왜 Docker가 권장하는 저장 방식인지
- `docker volume create` · `ls` · `inspect` · `rm`으로 볼륨 관리하기
- 컨테이너에 볼륨 붙이기: **`-v` 문법과 `--mount` 문법**, 읽기 전용 연결
- **이름 있는 볼륨과 익명 볼륨**의 차이, 익명 볼륨이 쌓이는 이유와 치우는 법
- 빈 볼륨을 붙이면 이미지의 파일이 복사되어 들어오는 동작
- PostgreSQL 15 컨테이너를 지웠다 다시 만들어도 **데이터가 남는 것** 확인하기

## 먼저 알아 둘 것

- [컨테이너 안의 데이터는 왜 사라지나](./01-container-storage): 쓰기 레이어와 세 가지 마운트 방식
- [포트 매핑과 환경 변수](../part1-container/04-ports-env): `-e 이름=값`으로 환경 변수 넘기기

이 레슨의 실습 이름은 `dw-a-cafe-data`(연습용 볼륨), `dw-a-cafe-db`(PostgreSQL 볼륨), `dw-a-pg`(PostgreSQL 컨테이너)입니다. `dw-a-cafe-db` 볼륨은 [볼륨 백업과 복원](./04-backup-restore)에서 다시 쓰므로 레슨이 끝나도 지우지 않습니다.

## 비유로 이해하기

한빛 카페의 **장부책**을 생각해 봅니다.

- 지점 직원(컨테이너)은 바뀝니다. 아르바이트생이 그만두고 새 사람이 와도 **장부책은 카운터 서랍(볼륨)에 그대로** 있습니다. 새 직원은 서랍을 열어 어제 장부를 이어 씁니다.
- 서랍 관리는 본사 관리실(Docker 엔진)이 합니다. 직원은 "장부 서랍"이라는 **이름**만 알면 되고, 서랍이 건물 어디에 있는지 몰라도 됩니다.
- 이름표를 붙이지 않은 서랍(익명 볼륨)도 만들 수 있지만, 나중에 무슨 서랍인지 몰라 쌓이기만 합니다.
- 서랍을 버리는 것(`docker volume rm`)은 장부를 버리는 것입니다. 되돌릴 수 없습니다.

## 개념 설명

### 볼륨이란

**볼륨**은 Docker 엔진이 만들고 관리하는 저장 공간입니다. 컨테이너 안의 폴더 하나를 볼륨에 연결(마운트)하면, 그 폴더에 쓴 내용은 쓰기 레이어가 아니라 볼륨에 저장됩니다.

```mermaid
flowchart LR
  subgraph engine["Docker 엔진 영역"]
    vol[("볼륨 dw-a-cafe-db")]
  end
  c1["컨테이너 dw-a-pg<br/>1번째"] -->|"/var/lib/postgresql/data"| vol
  c2["컨테이너 dw-a-pg<br/>다시 만든 2번째"] -->|"같은 경로"| vol
```

첫 번째 컨테이너가 데이터 폴더를 `dw-a-cafe-db` 볼륨에 연결해 데이터를 씁니다. 그 컨테이너를 지우고 두 번째 컨테이너를 만들 때 같은 볼륨을 같은 경로에 연결하면, 두 번째 컨테이너가 이전 데이터를 그대로 이어서 씁니다. 볼륨의 수명은 컨테이너와 **따로**입니다.

볼륨이 권장되는 이유는 이렇습니다.

| 장점 | 설명 |
|---|---|
| 컨테이너와 수명이 따로 | 컨테이너를 몇 번 지웠다 만들어도 남음 |
| Docker가 관리 | `docker volume` 명령으로 만들고 보고 지움. 호스트 경로를 몰라도 됨 |
| 성능 | 복사 후 쓰기(overlay2)를 거치지 않음. Docker Desktop에서는 VM 안의 Linux 파일 시스템이라 Windows 폴더 연결보다 빠름 |
| 이식성 | Windows · macOS · Linux에서 같은 명령 |
| 나눠 쓰기 | 여러 컨테이너가 같은 볼륨을 붙일 수 있음 |
| 백업 | 다른 컨테이너에 붙여 통째로 묶을 수 있음([백업과 복원](./04-backup-restore)) |

### 볼륨 만들기: `docker volume create`

```bash
docker volume create dw-a-cafe-data
```

```text
dw-a-cafe-data
```

만든 볼륨의 이름이 출력됩니다. 이름은 영문 · 숫자 · `_` · `.` · `-`를 쓸 수 있습니다.

### 볼륨 목록: `docker volume ls`

```bash
docker volume ls --filter name=dw-a-
```

```text
DRIVER    VOLUME NAME
local     dw-a-cafe-data
```

- `--filter name=dw-a-`는 이름에 `dw-a-`가 들어간 볼륨만 보여 줍니다. 필터 없이 `docker volume ls`를 하면 다른 프로젝트의 볼륨까지 모두 나옵니다.
- `DRIVER local`은 엔진이 도는 컴퓨터(Docker Desktop이면 WSL2 VM)의 디스크에 저장한다는 뜻입니다. 네트워크 저장소용 드라이버도 있지만 이 위키에서는 `local`만 씁니다.

레이블(label, 이름표)을 붙여 두면 프로젝트별로 골라 보기 좋습니다.

```bash
docker volume create --label project=hanbit-cafe dw-a-labeled
docker volume ls --filter label=project=hanbit-cafe
```

```text
dw-a-labeled
DRIVER    VOLUME NAME
local     dw-a-labeled
```

### 볼륨 정보: `docker volume inspect`

```bash
docker volume inspect dw-a-cafe-data
```

```text
[
    {
        "CreatedAt": "2026-12-01T02:23:11Z",
        "Driver": "local",
        "Labels": null,
        "Mountpoint": "/var/lib/docker/volumes/dw-a-cafe-data/_data",
        "Name": "dw-a-cafe-data",
        "Options": null,
        "Scope": "local"
    }
]
```

| 항목 | 뜻 |
|---|---|
| `CreatedAt` | 만든 시각(UTC). 실행할 때마다 다릅니다 |
| `Driver` | 저장 방식 |
| `Labels` | 붙인 이름표. 없으면 `null` |
| `Mountpoint` | 볼륨의 실제 위치. **엔진 쪽** 경로입니다 |
| `Scope` | `local`은 이 엔진에서만 쓰는 볼륨 |

::: warning `Mountpoint` 경로를 직접 만지지 않습니다
`/var/lib/docker/volumes/.../_data`는 Docker Desktop에서는 WSL2 VM 안의 경로라 Windows 탐색기나 PowerShell에서 그대로 열리지 않습니다. Linux 서버에서는 root로 열 수는 있지만, 엔진이 관리하는 곳이므로 직접 고치지 않습니다. 볼륨 안의 파일은 **볼륨을 붙인 컨테이너를 통해** 보고 고칩니다.
:::

### 볼륨 붙이기 1: `-v` 문법

`-v`(`--volume`) 옵션은 `볼륨이름:컨테이너경로[:옵션]` 형식입니다.

```bash
docker run --rm -v dw-a-cafe-data:/data alpine:3.20 sh -c "echo '아메리카노 4500' > /data/menu.txt"
```

출력은 없습니다. 컨테이너는 `/data/menu.txt`를 쓰고 끝났고, `--rm`으로 지워졌습니다. 그래도 파일은 볼륨에 남아 있습니다. 다음 절에서 확인합니다.

```mermaid
flowchart LR
  opt["-v dw-a-cafe-data:/data:ro"] --> a["dw-a-cafe-data<br/>볼륨 이름"]
  opt --> b["/data<br/>컨테이너 안 경로"]
  opt --> c["ro<br/>선택 · 읽기 전용"]
```

`-v` 값은 콜론으로 세 부분으로 나뉩니다. 첫 부분이 볼륨 이름, 둘째가 컨테이너 안에서 연결할 경로, 셋째(생략 가능)가 `ro`(읽기 전용) 같은 옵션입니다. 첫 부분이 `/`나 `C:\`처럼 **경로 모양이면 볼륨이 아니라 바인드 마운트**로 해석됩니다([다음 레슨](./03-bind-mount-tmpfs)).

### 볼륨 붙이기 2: `--mount` 문법

`--mount`는 `키=값`을 쉼표로 이어 쓰는, 길지만 뜻이 분명한 문법입니다.

```bash
docker run --rm --mount type=volume,source=dw-a-cafe-data,target=/data alpine:3.20 cat /data/menu.txt
```

```text
아메리카노 4500
```

앞의 컨테이너가 쓴 파일을 **새 컨테이너가 읽었습니다.** 두 컨테이너는 모두 지워졌지만 데이터는 볼륨에 남아 있었습니다.

| 키 | 뜻 | 줄임 |
|---|---|---|
| `type` | `volume` · `bind` · `tmpfs` | |
| `source` | 볼륨 이름 | `src` |
| `target` | 컨테이너 안 경로 | `destination`, `dst` |
| `readonly` | 읽기 전용(값 없이 키만) | `ro` |

읽기 전용으로 붙이면 컨테이너가 볼륨을 고칠 수 없습니다.

```bash
docker run --rm --mount type=volume,source=dw-a-cafe-data,target=/data,readonly alpine:3.20 sh -c "echo x >> /data/menu.txt"
```

```text
sh: can't create /data/menu.txt: Read-only file system
```

`-v`로는 `-v dw-a-cafe-data:/data:ro`로 같은 일을 합니다.

### `-v`와 `--mount` 비교

| 항목 | `-v` | `--mount` |
|---|---|---|
| 모양 | `이름:경로:옵션` (짧음) | `type=...,source=...,target=...` (김) |
| 읽기 쉬움 | 콜론 순서를 외워야 함 | 키 이름이 뜻을 말해 줌 |
| 없는 볼륨 | 자동으로 만듦 | 자동으로 만듦 |
| 없는 호스트 경로(바인드) | **빈 폴더를 만들어** 붙임 | **오류**를 냄 |
| tmpfs 크기 같은 세부 옵션 | 일부만 | 모두 |
| 공식 문서 권장 | | 새로 쓰는 명령에 권장 |

이 위키는 짧은 예시에는 `-v`, 옵션이 많거나 실수를 막아야 할 때는 `--mount`를 씁니다. Compose 파일에서는 이 둘에 대응하는 짧은 문법과 긴 문법이 있습니다([Compose의 네트워크와 볼륨](../part5-compose/03-networks-volumes)).

### 볼륨 지우기: `docker volume rm`

```bash
docker volume rm dw-a-labeled
```

```text
dw-a-labeled
```

::: danger 볼륨을 지우면 안의 데이터가 영구히 사라집니다
`docker volume rm`에는 휴지통이 없습니다. 지우기 전에 `docker volume inspect`로 맞는 볼륨인지 확인하고, 필요하면 [백업](./04-backup-restore)을 먼저 뜹니다. `docker volume prune`(쓰지 않는 볼륨 전부 삭제)은 다른 프로젝트의 데이터까지 지울 수 있으므로 여러 프로젝트를 함께 쓰는 PC에서는 쓰지 않습니다.
:::

컨테이너가 쓰고 있는 볼륨은 지울 수 없습니다(끝난 컨테이너가 붙이고 있어도 마찬가지).

```bash
docker run -d --name dw-a-user --memory 256m -v dw-a-cafe-data:/data alpine:3.20 sleep 600
docker volume rm dw-a-cafe-data
```

```text
Error response from daemon: remove dw-a-cafe-data: volume is in use - [8616cac59f454d06985420bfe541dafe4fba9997628233e5125d04cfd1e0f6a0]
```

괄호 안은 볼륨을 쓰고 있는 컨테이너의 ID입니다. 먼저 컨테이너를 지워야 볼륨을 지울 수 있습니다. 이 안전장치 덕분에 실수로 쓰는 중인 데이터를 지우는 일은 막을 수 있습니다.

```bash
docker rm -f dw-a-user
docker volume rm dw-a-cafe-data
```

```text
dw-a-user
dw-a-cafe-data
```

### 이름 있는 볼륨과 익명 볼륨

`-v`에 **경로만** 적으면 Docker가 64자리 무작위 이름의 볼륨을 만듭니다. 이것을 **익명 볼륨(anonymous volume)** 이라 합니다.

```bash
docker run -d --name dw-a-anon --memory 256m -v /data alpine:3.20 sleep 600
docker inspect dw-a-anon --format "{{json .Mounts}}"
```

```text
[{"Type":"volume","Name":"d04418376e13f8854a520d12bd7f5c69e7376feb317f3a82d5d7d367150e1257","Source":"/var/lib/docker/volumes/d04418376e13f8854a520d12bd7f5c69e7376feb317f3a82d5d7d367150e1257/_data","Destination":"/data","Driver":"local","Mode":"","RW":true,"Propagation":""}]
```

`Name`이 무작위 64자리입니다. 실행할 때마다 다릅니다.

| 구분 | 이름 있는 볼륨 | 익명 볼륨 |
|---|---|---|
| 만드는 법 | `-v dw-a-cafe-db:/경로` | `-v /경로`, 또는 이미지의 `VOLUME` 지시어 |
| 이름 | 내가 정함 | 64자리 무작위 |
| 다시 붙이기 | 이름으로 쉽게 | 이름을 찾아 적어야 해서 사실상 어려움 |
| `docker rm -v` | 지워지지 않음 | 함께 지워짐 |
| `docker run --rm` 끝날 때 | 남음 | 함께 지워짐 |

익명 볼륨은 컨테이너를 지울 때 `-v`를 붙여야 함께 지워집니다.

```bash
docker rm -f -v dw-a-anon
```

```text
dw-a-anon
```

`-v` 없이 `docker rm`만 하면 익명 볼륨이 주인 없이 남습니다. 이런 볼륨을 **댕글링(dangling) 볼륨**이라 부르고, `docker volume ls --filter dangling=true`로 볼 수 있습니다. 이름이 무작위라 무엇이 들었는지 알기 어려워 디스크만 차지하게 됩니다.

### 이미지의 `VOLUME` 지시어와 숨은 익명 볼륨

많은 DB 이미지는 Dockerfile에 `VOLUME` 지시어로 데이터 폴더를 지정해 둡니다. postgres 이미지를 봅니다.

```bash
docker image inspect postgres:15-alpine --format "{{json .Config.Volumes}}"
```

```text
{"/var/lib/postgresql/data":{}}
```

이미지가 `/var/lib/postgresql/data`를 볼륨 자리로 정해 두었습니다. 그래서 `-v`를 주지 않고 postgres를 실행해도 **익명 볼륨이 자동으로** 만들어집니다. 아래는 비밀번호 없이 실행해 실패한 컨테이너의 마운트 정보입니다(64자리 ID는 `<ID>`로 줄였습니다).

```text
[{"Type":"volume","Name":"<ID>","Source":"/var/lib/docker/volumes/<ID>/_data","Destination":"/var/lib/postgresql/data","Driver":"local","Mode":"","RW":true,"Propagation":""}]
```

DB 컨테이너를 `-v` 없이 띄웠다 지우기를 반복하면 익명 볼륨이 하나씩 쌓입니다. **DB 컨테이너에는 처음부터 이름 있는 볼륨을 붙이는 습관**을 들입니다.

### 빈 볼륨을 붙이면 이미지 파일이 복사된다

**비어 있는** 볼륨을 이미지에 파일이 있는 경로에 붙이면, Docker가 이미지의 파일을 볼륨으로 먼저 복사해 줍니다. nginx 이미지의 웹 파일 폴더로 확인합니다.

```bash
docker run --rm -v dw-a-html:/usr/share/nginx/html nginx:1.27-alpine ls /usr/share/nginx/html
docker run --rm -v dw-a-html:/x alpine:3.20 ls /x
```

```text
50x.html
index.html
50x.html
index.html
```

- 첫 명령에서 새로 만들어진 빈 볼륨 `dw-a-html`에 nginx 이미지의 `index.html`, `50x.html`이 복사되었습니다.
- 둘째 명령은 **alpine** 컨테이너에 같은 볼륨을 붙였는데도 두 파일이 보입니다. 볼륨에 실제로 복사되었다는 증거입니다.
- 이 복사는 **볼륨이 비어 있을 때 한 번만** 일어납니다. 볼륨에 이미 파일이 있으면 이미지 파일은 가려집니다. 또 **바인드 마운트에서는 일어나지 않습니다**(내 폴더가 이미지 폴더를 그냥 덮습니다).

```bash
docker volume rm dw-a-html
```

### 실습: PostgreSQL 데이터 지키기

이제 실제 DB로 해 봅니다. 전체 흐름은 이렇습니다.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant V as 볼륨 dw-a-cafe-db
  participant P1 as 컨테이너 1
  participant P2 as 컨테이너 2
  U->>V: docker volume create
  U->>P1: docker run -v dw-a-cafe-db
  P1->>V: DB 초기화 파일 기록
  U->>P1: CREATE TABLE과 INSERT
  P1->>V: 데이터 기록
  U->>P1: docker rm -f
  Note over V: 볼륨은 그대로
  U->>P2: 같은 볼륨으로 docker run
  P2->>V: 기존 DB 발견 후 초기화 건너뜀
  U->>P2: SELECT
  P2-->>U: 이전 데이터 그대로
```

볼륨을 만들고 첫 번째 컨테이너로 DB를 초기화해 메뉴 데이터를 넣습니다. 컨테이너를 지워도 볼륨은 남고, 같은 볼륨을 붙인 두 번째 컨테이너는 기존 DB를 발견해 초기화를 건너뛰므로 이전 데이터를 그대로 읽습니다.

**1단계: 볼륨 만들기**

```bash
docker volume create dw-a-cafe-db
```

```text
dw-a-cafe-db
```

**2단계: PostgreSQL 컨테이너 띄우기**

DB는 메모리를 많이 쓰므로 `--memory 768m`으로 한도를 겁니다.

::: code-group

```bash [bash]
docker run -d --name dw-a-pg --memory 768m \
  -e POSTGRES_PASSWORD=example-only-password \
  -v dw-a-cafe-db:/var/lib/postgresql/data \
  postgres:15-alpine
```

```powershell [PowerShell]
docker run -d --name dw-a-pg --memory 768m `
  -e POSTGRES_PASSWORD=example-only-password `
  -v dw-a-cafe-db:/var/lib/postgresql/data `
  postgres:15-alpine
```

:::

```text
b2e765589212eb683cc600d5d2724da6d4eb91d501d3f8f7b8b881974295646d
```

- `-e POSTGRES_PASSWORD=...`: postgres 이미지는 처음 초기화할 때 관리자(`postgres` 사용자) 비밀번호를 요구합니다.
- `-v dw-a-cafe-db:/var/lib/postgresql/data`: PostgreSQL이 데이터를 쓰는 폴더를 볼륨에 연결합니다. 이 경로는 이미지마다 다르므로 이미지 문서(Docker Hub 페이지)에서 확인합니다.
- 줄 끝의 `\`(bash)와 `` ` ``(PowerShell 백틱)은 "다음 줄에 이어서"라는 뜻입니다. 한 줄로 써도 됩니다.

::: warning 비밀번호를 명령 · 파일에 박아 두지 않습니다
`example-only-password`는 이 위키의 학습용 예시 값입니다. 실제 비밀번호를 명령에 직접 쓰면 셸 기록과 `docker inspect` 출력에 남습니다. 실무에서는 `--env-file`로 git에 올리지 않는 파일에서 읽거나, 시크릿 기능을 씁니다. [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

준비되었는지 확인합니다. `pg_isready`는 PostgreSQL이 연결을 받을 준비가 되었는지 알려 주는 도구입니다. 처음 초기화에는 몇 초 걸리므로 바로 실행하면 `no response`가 나올 수 있습니다. 잠시 뒤 다시 실행합니다.

```bash
docker exec dw-a-pg pg_isready -U postgres
```

```text
/var/run/postgresql:5432 - accepting connections
```

**3단계: 데이터 넣기**

`psql`은 PostgreSQL의 명령줄 클라이언트입니다. `-c`로 SQL을 하나씩 넘깁니다.

```bash
docker exec dw-a-pg psql -U postgres -c "CREATE TABLE menu(id serial PRIMARY KEY, name text, price int);" -c "INSERT INTO menu(name,price) VALUES ('아메리카노',4500),('한빛 라떼',5000);" -c "SELECT * FROM menu;"
```

```text
CREATE TABLE
INSERT 0 2
 id |    name    | price
----+------------+-------
  1 | 아메리카노 |  4500
  2 | 한빛 라떼  |  5000
(2 rows)
```

::: tip PowerShell에서 한글이 깨지면
PowerShell 5.1에서 한글 SQL을 넘길 때 글자가 깨지면 먼저 `[Console]::OutputEncoding = [Text.Encoding]::UTF8`을 실행하고 다시 시도하거나, Git Bash에서 실행합니다.
:::

**4단계: 컨테이너 지우기**

```bash
docker rm -f dw-a-pg
docker volume ls --filter name=dw-a-
```

```text
dw-a-pg
DRIVER    VOLUME NAME
local     dw-a-cafe-db
```

컨테이너는 사라졌지만 볼륨은 남아 있습니다.

**5단계: 새 컨테이너에 같은 볼륨 붙이기**

2단계와 똑같은 명령으로 새 컨테이너를 만듭니다.

::: code-group

```bash [bash]
docker run -d --name dw-a-pg --memory 768m \
  -e POSTGRES_PASSWORD=example-only-password \
  -v dw-a-cafe-db:/var/lib/postgresql/data \
  postgres:15-alpine
docker logs dw-a-pg
```

```powershell [PowerShell]
docker run -d --name dw-a-pg --memory 768m `
  -e POSTGRES_PASSWORD=example-only-password `
  -v dw-a-cafe-db:/var/lib/postgresql/data `
  postgres:15-alpine
docker logs dw-a-pg
```

:::

```text

PostgreSQL Database directory appears to contain a database; Skipping initialization

...
```

로그 첫 줄이 핵심입니다. **"데이터 폴더에 이미 DB가 있으니 초기화를 건너뛴다"** 고 합니다. 볼륨에 이전 DB가 그대로 있다는 뜻입니다(로그 뒷부분은 줄였습니다).

**6단계: 데이터 확인**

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

컨테이너를 지웠다 다시 만들었는데 데이터가 그대로입니다. 이미지를 `postgres:15-alpine`의 새 패치 버전으로 바꿀 때도 같은 방법으로 데이터를 지킵니다(단, 15 → 17 같은 **주 버전 변경**은 데이터 파일 형식이 달라 그대로 붙이면 시작하지 못합니다. `pg_dump`/`pg_upgrade` 같은 별도 절차가 필요합니다).

::: tip 초기 비밀번호는 처음 한 번만 쓰입니다
5단계에서 `POSTGRES_PASSWORD`를 다른 값으로 바꿔도 비밀번호는 바뀌지 않습니다. 초기화를 건너뛰었기 때문입니다. "비밀번호를 바꿨는데 접속이 안 돼요"의 흔한 원인입니다.
:::

### 볼륨이 어떻게 붙었는지 확인

```bash
docker inspect dw-a-pg --format "{{json .Mounts}}"
```

```text
[{"Type":"volume","Name":"dw-a-cafe-db","Source":"/var/lib/docker/volumes/dw-a-cafe-db/_data","Destination":"/var/lib/postgresql/data","Driver":"local","Mode":"z","RW":true,"Propagation":""}]
```

- `Type: volume`, `Name: dw-a-cafe-db`: 이름 있는 볼륨이 붙었습니다.
- `Destination`: 컨테이너 안 경로.
- `RW: true`: 읽기 · 쓰기 가능.

볼륨이 디스크를 얼마나 쓰는지는 `docker system df -v`의 볼륨 부분에서 봅니다. 아래는 이 레슨의 볼륨 줄만 골라 옮긴 것입니다.

```text
VOLUME NAME                                                        LINKS     SIZE
dw-a-cafe-db                                                       1         40.13MB
```

`LINKS 1`은 이 볼륨을 붙인 컨테이너가 하나라는 뜻이고, 빈 DB도 초기 파일만으로 약 40MB를 씁니다.

### 실습 정리

PostgreSQL 컨테이너는 멈춰 둡니다. `dw-a-cafe-db` 볼륨과 `dw-a-pg` 컨테이너는 [볼륨 백업과 복원](./04-backup-restore)에서 다시 씁니다.

```bash
docker stop dw-a-pg
```

이 레슨만 하고 끝낼 거라면 컨테이너와 볼륨을 모두 지웁니다.

```bash
docker rm -f dw-a-pg
docker volume rm dw-a-cafe-db
```

## 자주 하는 실수

### 1. 볼륨 이름 오타로 빈 볼륨이 새로 생겼다

```bash
docker run --rm -v dw-a-cafe-dta:/data alpine:3.20 ls -la /data
docker volume ls --filter name=dw-a-
```

```text
total 8
drwxr-xr-x    2 root     root          4096 Dec  1 02:25 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:25 ..
DRIVER    VOLUME NAME
local     dw-a-cafe-db
local     dw-a-cafe-dta
local     dw-a-html
```

- **원인**: `dw-a-cafe-data`를 `dw-a-cafe-dta`로 잘못 적었습니다. `-v`와 `--mount` 모두 **없는 볼륨은 오류 없이 새로 만듭니다.** DB라면 "새 빈 DB로 초기화"까지 되어 "데이터가 다 사라졌다"고 착각하게 됩니다.
- **해결**: `docker volume ls`로 오타 볼륨이 생겼는지 확인하고, 맞는 이름으로 다시 붙입니다. 오타 볼륨은 내용을 확인한 뒤 `docker volume rm dw-a-cafe-dta`로 지웁니다. 중요한 볼륨은 미리 `docker volume create`로 만들어 두고, Compose 파일처럼 이름을 한곳에 적어 두면 오타가 줄어듭니다.

### 2. 쓰는 중인 볼륨을 지우려 했다

```text
Error response from daemon: remove dw-a-cafe-data: volume is in use - [8616cac59f454d06985420bfe541dafe4fba9997628233e5125d04cfd1e0f6a0]
```

- **원인**: 그 볼륨을 붙인 컨테이너(멈춘 것 포함)가 있습니다.
- **해결**: `docker ps -a --filter volume=dw-a-cafe-data`로 컨테이너를 찾아, 정말 지워도 되는지 확인한 뒤 컨테이너를 먼저 지웁니다.

### 3. `--mount` 쉼표 뒤에 공백을 넣었다

```bash
docker run --rm --mount type=volume, source=dw-a-x,target=/data alpine:3.20 true
```

```text
invalid argument "type=volume," for "--mount" flag: invalid field '' must be a key=value pair
See 'docker run --help'.
```

- **원인**: 셸은 공백에서 인자를 나눕니다. `type=volume,`까지만 `--mount` 값이 되고, 쉼표 뒤가 빈 항목이 되었습니다.
- **해결**: `--mount` 값 안에는 공백을 넣지 않습니다. 키 이름을 틀려도(`foo=1`) `unexpected key 'foo' in 'foo=1'` 오류가 나므로 키 이름도 확인합니다.

### 4. postgres를 비밀번호 없이 실행했다

```text
Error: Database is uninitialized and superuser password is not specified.
       You must specify POSTGRES_PASSWORD to a non-empty value for the
       superuser. For example, "-e POSTGRES_PASSWORD=password" on "docker run".
```

- **원인**: 처음 초기화할 때 관리자 비밀번호가 필요합니다. 컨테이너는 곧바로 `Exited (1)`이 되고, 이미지의 `VOLUME` 때문에 **익명 볼륨이 하나 남습니다.**
- **해결**: `-e POSTGRES_PASSWORD=...`를 주고 다시 실행합니다. 실패한 컨테이너는 `docker rm -v 컨테이너이름`으로 익명 볼륨까지 함께 지웁니다.

### 5. DB 주 버전을 바꿨더니 시작하지 못한다

```text
FATAL:  database files are incompatible with server
DETAIL:  The data directory was initialized by PostgreSQL version 15, which is not compatible with this version 17.
```

- **원인**: PostgreSQL은 주 버전마다 데이터 파일 형식이 다릅니다. 15에서 만든 볼륨을 17 이미지에 붙였습니다. (이 위키 환경에서는 실행하지 않았습니다. 메시지는 PostgreSQL이 내는 형태를 옮긴 것이며, 버전 숫자와 세부 문구는 다를 수 있습니다.)
- **해결**: 원래 이미지(15)로 되돌려 실행한 뒤, `pg_dump`로 논리 백업을 떠서 17 컨테이너에 복원합니다. 볼륨을 통째로 다른 버전에 붙이지 않습니다. 업그레이드 전에는 [볼륨 백업](./04-backup-restore)을 먼저 뜹니다.

## 직접 해 보기

### 문제 1 ⭐ 볼륨 한 바퀴

`dw-a-quiz` 볼륨을 만들고, `ls`와 `inspect`로 확인한 뒤 지워 보세요.

::: details 정답 보기
```bash
docker volume create dw-a-quiz
docker volume ls --filter name=dw-a-quiz
docker volume inspect dw-a-quiz
docker volume rm dw-a-quiz
```

`inspect`의 `Mountpoint`가 `/var/lib/docker/volumes/dw-a-quiz/_data`로 나옵니다.
:::

### 문제 2 ⭐ 두 컨테이너가 나눠 쓰기

`dw-a-quiz` 볼륨을 `/shared`에 붙인 컨테이너 하나로 `/shared/order.txt`에 "한빛 라떼 2잔"을 쓰고, **다른** 컨테이너로 읽어 보세요. 둘 다 `--rm`으로 실행합니다.

::: details 정답 보기
```bash
docker run --rm -v dw-a-quiz:/shared alpine:3.20 sh -c "echo '한빛 라떼 2잔' > /shared/order.txt"
docker run --rm -v dw-a-quiz:/shared alpine:3.20 cat /shared/order.txt
docker volume rm dw-a-quiz
```

두 번째 컨테이너가 `한빛 라떼 2잔`을 출력합니다. `-v`가 없는 볼륨을 자동으로 만들어 주므로 `docker volume create` 없이도 됩니다.
:::

### 문제 3 ⭐⭐ `-v`를 `--mount`로 바꾸기

다음 명령을 `--mount` 문법으로 바꿔 보세요.

```bash
docker run --rm -v dw-a-quiz:/data:ro alpine:3.20 ls /data
```

::: details 정답 보기
```bash
docker run --rm --mount type=volume,source=dw-a-quiz,target=/data,readonly alpine:3.20 ls /data
```

`source`는 `src`로, `target`은 `dst`나 `destination`으로, `readonly`는 `ro`로 줄여 써도 됩니다. 실행 후 `docker volume rm dw-a-quiz`로 정리합니다.
:::

### 문제 4 ⭐⭐ 익명 볼륨 남기지 않기

`postgres:15-alpine`을 `-v` 없이, `--rm` **없이**, 비밀번호 없이 `dw-a-pg-test`라는 이름으로 실행해 실패시킨 뒤, 남은 익명 볼륨까지 깨끗이 지워 보세요.

::: details 정답 보기
```bash
docker run --name dw-a-pg-test --memory 768m postgres:15-alpine
docker inspect dw-a-pg-test --format "{{json .Mounts}}"
docker rm -v dw-a-pg-test
```

첫 명령은 비밀번호 오류로 끝납니다. `inspect`로 64자리 이름의 익명 볼륨이 붙어 있는 것을 확인하고, `docker rm -v`로 컨테이너와 익명 볼륨을 함께 지웁니다. `-v` 없이 지웠다면 볼륨 이름을 메모해 두었다가 `docker volume rm 볼륨이름`으로 지웁니다.
:::

### 문제 5 ⭐⭐⭐ 메뉴 추가 후 컨테이너 교체

이 레슨의 PostgreSQL 실습에 이어서, "바다 콜드브루 5500"을 추가하고 컨테이너를 지웠다 새로 만든 뒤 세 메뉴가 모두 있는지 확인해 보세요.

::: details 정답 보기
```bash
docker start dw-a-pg
docker exec dw-a-pg psql -U postgres -c "INSERT INTO menu(name,price) VALUES ('바다 콜드브루',5500);"
docker rm -f dw-a-pg
docker run -d --name dw-a-pg --memory 768m -e POSTGRES_PASSWORD=example-only-password -v dw-a-cafe-db:/var/lib/postgresql/data postgres:15-alpine
docker exec dw-a-pg psql -U postgres -c "SELECT * FROM menu;"
```

컨테이너를 시작한 직후에는 `psql`이 연결을 못 할 수 있으므로 `docker exec dw-a-pg pg_isready -U postgres`가 `accepting connections`를 보일 때까지 기다린 뒤 실행합니다. 결과에 세 줄이 나오면 성공입니다. 끝나면 `docker stop dw-a-pg`로 멈춰 둡니다.
:::

## 확인 퀴즈

1. 볼륨과 컨테이너 쓰기 레이어의 가장 큰 차이는 무엇인가요?
2. `-v dw-a-cafe-db:/var/lib/postgresql/data`에서 콜론 앞과 뒤는 각각 무엇인가요?
3. `-v`와 `--mount`는 없는 볼륨 이름을 받으면 어떻게 하나요?
4. 익명 볼륨이 쌓이는 대표적인 경우 두 가지는 무엇인가요?
5. 같은 볼륨으로 postgres 컨테이너를 다시 만들 때 `POSTGRES_PASSWORD`를 바꾸면 비밀번호가 바뀌나요?

::: details 정답 보기
1. 볼륨은 컨테이너와 수명이 따로라서 컨테이너를 지워도 남습니다. 쓰기 레이어는 컨테이너와 함께 사라집니다.
2. 앞은 볼륨 이름, 뒤는 컨테이너 안에서 연결할 경로입니다.
3. 둘 다 오류 없이 새 볼륨을 만듭니다. 그래서 오타에 주의해야 합니다.
4. `-v /경로`처럼 이름 없이 붙인 경우와, 이미지에 `VOLUME` 지시어가 있는데 `-v`를 주지 않고 실행한 경우입니다. 이런 컨테이너를 `docker rm`(`-v` 없이)으로 지우면 익명 볼륨이 남습니다.
5. 바뀌지 않습니다. 볼륨에 이미 DB가 있으면 초기화를 건너뛰므로 처음 설정한 비밀번호가 유지됩니다.
:::

## 정리

- 볼륨은 **Docker가 관리하고 컨테이너와 수명이 따로인** 저장 공간입니다. DB 데이터는 볼륨에 둡니다.
- 관리 명령: `docker volume create` · `ls` · `inspect` · `rm`. 쓰는 중인 볼륨은 지워지지 않습니다.
- 붙이기: `-v 이름:경로[:ro]` 또는 `--mount type=volume,source=이름,target=경로[,readonly]`.
- 이름 없이 붙이면 **익명 볼륨**이 생기고, 이미지의 `VOLUME` 때문에 몰래 생기기도 합니다. `docker rm -v`로 함께 지웁니다.
- 빈 볼륨을 붙이면 이미지의 파일이 한 번 복사되어 들어옵니다.
- postgres 컨테이너를 지웠다 만들어도 같은 볼륨을 붙이면 데이터가 남습니다.

## 다음 단계

[바인드 마운트와 tmpfs](./03-bind-mount-tmpfs)에서 내 PC의 폴더를 컨테이너에 그대로 연결하는 방법과, 메모리에만 두는 임시 저장 공간을 배웁니다.
