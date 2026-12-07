---
title: Compose의 네트워크와 볼륨
---

# Compose의 네트워크와 볼륨

<LessonMeta level="중급" :minutes="40" prev="up · down · ps · logs · exec · run · build 같은 Compose 명령과, up -d가 바뀐 것만 다시 만든다는 점을 배웠습니다." />

## 이번에 배울 것

- Compose가 자동으로 만드는 기본 네트워크 `프로젝트명_default`
- 서비스 이름이 곧 호스트 이름이 되는 내장 DNS
- 네트워크를 직접 정의해 서비스끼리 통신 범위를 나누기(front · back, `internal: true`)
- 이름 있는 볼륨(named volume)과 실제 볼륨 이름 `프로젝트명_볼륨명`
- 프로젝트 밖에서 만든 볼륨을 가져다 쓰는 외부 볼륨(`external: true`)
- 바인드 마운트(bind mount)를 상대 경로로 쓰기와 읽기 전용(`:ro`)
- `down -v`가 지우는 볼륨과 지우지 않는 볼륨

## 먼저 알아 둘 것

- 사용자 정의 네트워크에서 컨테이너 이름으로 통신한다는 것([사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network))
- 볼륨과 바인드 마운트의 차이([볼륨](../part3-data/02-volumes), [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs))
- 실습 폴더: `C:\docker-practice\compose\03`(macOS·Linux `~/docker-practice/compose/03`)

## 비유로 이해하기

한빛 마켓 건물을 떠올려 봅니다.

- **기본 네트워크**는 건물 1층 공용 복도입니다. 같은 건물(프로젝트)에 입점한 가게(서비스)는 따로 말하지 않아도 모두 이 복도로 연결됩니다.
- **서비스 이름 DNS**는 복도의 안내판입니다. "정육점"이라고 부르면 안내판이 몇 호인지(IP) 알려 줍니다. 가게가 이사해 호수가 바뀌어도 이름은 그대로입니다.
- **직접 정의한 네트워크**는 손님 복도와 직원 전용 통로를 나누는 것입니다. 손님(front)은 계산대까지만, 창고(back)는 직원 통로로만 갈 수 있습니다.
- **이름 있는 볼륨**은 건물 지하 창고입니다. 가게 인테리어를 다시 해도(컨테이너 재생성) 창고 물건은 남습니다.
- **외부 볼륨**은 건물 밖 개인 창고를 빌려 쓰는 것입니다. 건물을 철거해도(`down -v`) 개인 창고는 건드리지 않습니다.
- **바인드 마운트**는 내 집 책장을 가게에 그대로 가져다 놓은 것입니다. 집에서 책을 바꾸면 가게 책장도 바로 바뀝니다.

## 개념 설명

### 기본 네트워크: 프로젝트명_default

compose.yaml에 `networks:`를 하나도 적지 않으면 Compose는 프로젝트마다 네트워크를 **하나** 만들고 모든 서비스를 거기에 붙입니다. 이름은 `프로젝트명_default`입니다. 01 레슨에서 `dw-e-cafe_default`, 02 레슨에서 `dw-e-cmd_default`가 만들어지는 것을 봤습니다.

```mermaid
flowchart LR
  subgraph host["내 PC (Docker 엔진)"]
    subgraph net["네트워크 dw-e-cmd_default"]
      web["web<br/>dw-e-cmd-web-1"]
      api["api<br/>dw-e-cmd-api-1"]
    end
  end
  user["브라우저"] -->|"localhost:9346"| web
  web -->|"http://api:3000"| api
```

브라우저는 `ports`로 열어 둔 `web`에만 들어올 수 있고, `web`은 같은 네트워크 안에서 `api`라는 이름으로 API를 부릅니다. `api`에는 `ports`가 없으므로 내 PC에서는 직접 닿지 않습니다.

이 기본 네트워크는 Part 4에서 손으로 만들던 **사용자 정의 bridge 네트워크와 똑같은 것**입니다. 그래서 내장 DNS가 동작합니다. 기본 `bridge` 네트워크(`docker run`에 `--network`를 안 줬을 때 붙는 곳)에서는 이름으로 서로를 찾지 못했다는 것을 떠올리면, Compose가 왜 굳이 네트워크를 따로 만드는지 알 수 있습니다.

### 서비스 이름 DNS

같은 네트워크의 컨테이너는 다음 이름으로 서로를 찾을 수 있습니다.

| 이름 | 예 | 권장 |
|---|---|---|
| 서비스 이름 | `api`, `db`, `cache` | **권장**. 프로젝트 이름이 바뀌어도 그대로 |
| 컨테이너 이름 | `dw-e-net-cache-1` | 되도록 쓰지 않음 |
| 네트워크 별칭(`aliases`) | 직접 정한 다른 이름 | 필요할 때만 |

실습으로 확인합니다. 이번 프로젝트는 서비스 세 개입니다.

```text
C:\docker-practice\compose\03
├─ compose.yaml
└─ html
   └─ index.html     (내용: <h1>바다 서점</h1>)
```

```yaml [compose.yaml]
name: dw-e-net
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "9347:80"
    volumes:
      - ./html:/usr/share/nginx/html:ro   # 바인드 마운트(읽기 전용)
    networks: [front]
    mem_limit: 128m
  api:
    image: busybox:1.36
    command: ["sleep", "3600"]            # 실습용으로 1시간 동안 살아 있게
    networks: [front, back]
    mem_limit: 64m
  cache:
    image: busybox:1.36
    command: ["sleep", "3600"]
    networks: [back]
    volumes:
      - shared:/data                      # 이름 있는 볼륨
      - legacy:/legacy                    # 외부 볼륨
    mem_limit: 64m
networks:
  front:
  back:
    internal: true                        # 바깥(인터넷)으로 나가는 길을 막음
volumes:
  shared:
  legacy:
    external: true
    name: dw-e-legacy-data
```

`api`와 `cache`는 진짜 서버 대신 `busybox`로 "그 자리에 서비스가 있다"는 것만 흉내 냅니다. 네트워크 구조를 보기 위한 실습입니다.

```mermaid
flowchart LR
  user["브라우저"] -->|"localhost:9347"| web
  subgraph front["dw-e-net_front"]
    web["web (nginx)"]
    api1["api"]
  end
  subgraph back["dw-e-net_back (internal)"]
    api2["api"]
    cache["cache"]
  end
  api1 -.-|"같은 컨테이너"| api2
  cache --- vol[("dw-e-net_shared")]
  cache --- ext[("dw-e-legacy-data (외부)")]
```

`api`는 두 네트워크에 동시에 붙어 다리 역할을 합니다. `web`은 front에만, `cache`는 back에만 있으므로 `web`과 `cache`는 서로 닿지 않습니다. back은 `internal: true`라 인터넷으로도 나가지 못합니다. 실제 서비스에서 "웹 서버가 해킹당해도 DB에 바로 닿지 않게" 나누는 구조와 같습니다.

### 외부 볼륨이 없으면 up이 실패합니다

이 파일로 바로 올려 봅니다.

```bash
docker compose up -d
```

```text
 Network dw-e-net_front  Creating
 Network dw-e-net_front  Created
 Network dw-e-net_back  Creating
 Network dw-e-net_back  Created
 Volume "dw-e-net_shared"  Creating
 Volume "dw-e-net_shared"  Created
external volume "dw-e-legacy-data" not found
```

- 네트워크 두 개와 이름 있는 볼륨 `dw-e-net_shared`는 Compose가 만들었습니다.
- 외부 볼륨 `dw-e-legacy-data`는 **Compose가 만들지 않습니다.** "밖에서 이미 만들어 둔 것을 빌려 쓴다"는 약속이기 때문입니다. 없으면 이렇게 멈춥니다.

먼저 볼륨을 만들고 다시 올립니다.

```bash
docker volume create dw-e-legacy-data
docker compose up -d
```

```text
dw-e-legacy-data
 Container dw-e-net-cache-1  Creating
 Container dw-e-net-web-1  Creating
 Container dw-e-net-api-1  Creating
 ...
 Container dw-e-net-api-1  Started
```

가운데 줄은 줄였습니다. 만들어진 네트워크와 볼륨을 봅니다.

```bash
docker network ls --filter name=dw-e-
docker volume ls --filter name=dw-e-
```

```text
NETWORK ID     NAME             DRIVER    SCOPE
b11f7e541638   dw-e-net_back    bridge    local
31db3c638900   dw-e-net_front   bridge    local
DRIVER    VOLUME NAME
local     dw-e-legacy-data
local     dw-e-net_shared
```

- 직접 정의한 네트워크도 이름 앞에 `프로젝트명_`이 붙습니다(`front` → `dw-e-net_front`). `networks:`를 정의했으므로 이번에는 `_default`가 만들어지지 않았습니다.
- 이름 있는 볼륨 `shared`는 `dw-e-net_shared`가 되었습니다.
- 외부 볼륨은 `name:`에 적은 이름 그대로(`dw-e-legacy-data`) 씁니다.

네트워크 ID는 실행할 때마다 다릅니다.

### 이름으로 찾기와 막힌 길 확인

`api`에서 `cache`를 이름으로 찾아봅니다.

```bash
docker compose exec api nslookup cache
```

```text
...
Name:	cache
Address: 192.168.0.3
```

앞의 DNS 서버 정보는 줄였습니다. `cache`라는 이름이 IP로 바뀌었습니다. 이 주소는 Docker가 빈 대역에서 골라 주므로 PC마다 다르고(`172.x.x.x`나 `192.168.x.x`), 컨테이너를 다시 만들면 바뀔 수 있습니다. **그래서 IP가 아니라 이름으로 부릅니다.**

`web`에서 `cache`를 찾으면 어떻게 될까요?

```bash
docker compose exec web ping -c1 -W1 cache
```

```text
ping: bad address 'cache'
```

`web`은 back 네트워크에 없으므로 `cache`라는 이름조차 모릅니다. 반대로 `api`는 front에도 있으므로 `web`을 찾습니다.

```bash
docker compose exec api ping -c1 -W1 web
```

```text
PING web (172.31.0.2): 56 data bytes
64 bytes from 172.31.0.2: seq=0 ttl=64 time=0.281 ms
```

`internal: true`인 back에만 붙은 `cache`는 바깥으로 나갈 수 없습니다.

```bash
docker compose exec cache ping -c1 -W1 8.8.8.8
```

```text
ping: sendto: Network is unreachable
```

DB나 캐시처럼 바깥과 통신할 필요가 없는 서비스를 이렇게 가두면, 컨테이너 안에 악성 코드가 들어오더라도 밖으로 데이터를 내보내기 어렵습니다. 단, internal 네트워크에만 붙은 서비스에는 `ports`로 내 PC 포트를 연결해도 닿지 않으니 주의합니다.

### 네트워크 정의에서 자주 쓰는 키

```yaml [networks 예시]
services:
  api:
    image: busybox:1.36
    networks:
      back:
        aliases: [orders]      # back 네트워크에서 orders라는 이름으로도 찾게 함
networks:
  back:
    internal: true             # 바깥으로 못 나감
  shared-net:
    external: true             # 다른 프로젝트가 만든 네트워크를 빌려 씀
    name: dw-e-shared-net
```

| 키 | 뜻 |
|---|---|
| `internal: true` | 바깥(인터넷·내 PC 포트)과 통하지 않는 네트워크 |
| `external: true` + `name:` | 이미 있는 네트워크를 그대로 씀. Compose가 만들거나 지우지 않음 |
| `aliases` | 서비스에 다른 DNS 이름을 더 붙임 |
| `driver` | 기본 `bridge`. Swarm에서는 `overlay`([Docker Swarm 맛보기](../part9-orchestration/02-swarm)) |

`external` 네트워크는 **서로 다른 Compose 프로젝트끼리** 통신해야 할 때 씁니다. 예를 들어 리버스 프록시 프로젝트와 앱 프로젝트를 따로 관리하면서 둘을 하나의 네트워크로 잇는 경우입니다.

### 이름 있는 볼륨

```yaml
services:
  cache:
    volumes:
      - shared:/data      # 왼쪽: 볼륨 이름, 오른쪽: 컨테이너 안 경로
volumes:
  shared:                 # 최상위에 이름을 선언해야 합니다
```

서비스 아래에 `shared:/data`를 썼는데 최상위 `volumes:`에 `shared:`를 선언하지 않으면 오류가 납니다. 선언과 사용을 둘 다 해야 합니다.

| 항목 | 값 |
|---|---|
| 실제 볼륨 이름 | `프로젝트명_볼륨명`(예: `dw-e-net_shared`) |
| 만드는 시점 | 처음 `up` 할 때 |
| `down` | 남음 |
| `down -v` | **지워짐** |
| 데이터 위치 | Docker가 관리하는 영역(Docker Desktop은 WSL2 가상 디스크 안) |

### 외부 볼륨

```yaml
volumes:
  legacy:
    external: true
    name: dw-e-legacy-data
```

외부 볼륨은 **Compose가 만들지도, 지우지도 않습니다.** `down -v`로 확인해 봅니다.

```bash
docker compose down -v
```

```text
...
 Volume dw-e-net_shared  Removing
 Volume dw-e-net_shared  Removed
```

```bash
docker volume ls --filter name=dw-e-
```

```text
DRIVER    VOLUME NAME
local     dw-e-legacy-data
```

`dw-e-net_shared`는 지워졌지만 외부 볼륨 `dw-e-legacy-data`는 남았습니다. 그래서 "실수로 `down -v`를 쳐도 지켜야 하는 데이터"(예: 오래 쌓은 개발용 DB 데이터)를 외부 볼륨으로 두기도 합니다. 다 쓴 외부 볼륨은 직접 지웁니다.

::: danger 볼륨 삭제는 되돌릴 수 없습니다
`docker volume rm dw-e-legacy-data`와 `docker compose down -v`는 볼륨 안의 데이터를 영구히 지웁니다. 지우기 전에 이름을 다시 확인하고, 필요하면 [볼륨 백업과 복원](../part3-data/04-backup-restore)으로 먼저 백업합니다.
:::

```bash
docker volume rm dw-e-legacy-data
```

### 바인드 마운트

```yaml
services:
  web:
    volumes:
      - ./html:/usr/share/nginx/html:ro
```

- 왼쪽이 `./`나 `/`, `C:\`처럼 **경로**로 시작하면 바인드 마운트, 이름이면 볼륨입니다.
- `./html`은 **compose.yaml이 있는 폴더 기준** 상대 경로입니다. 명령을 어느 폴더에서 쳤는지와 상관없습니다. 그래서 compose.yaml에서는 PowerShell의 `${PWD}`나 bash의 `$(pwd)`를 쓸 필요가 없고, 셸마다 다르게 쓸 필요도 없습니다.
- `:ro`(read-only)는 컨테이너 안에서 읽기만 가능하게 합니다. 설정 파일·정적 파일처럼 컨테이너가 고칠 일이 없는 것에는 붙이는 습관을 들입니다.

```bash
curl -s localhost:9347
```

```text
<h1>바다 서점</h1>
```

내 PC의 `html\index.html`을 고치고 다시 요청하면 컨테이너를 다시 만들지 않아도 바로 바뀐 내용이 나옵니다. 개발 중 코드를 컨테이너에 바로 반영할 때 이 방법을 씁니다(06 레슨).

짧은 표기 대신 긴 표기도 있습니다. 뜻이 더 분명해서 복잡한 설정에서 씁니다.

```yaml [긴 표기]
services:
  web:
    image: nginx:1.27-alpine
    volumes:
      - type: bind
        source: ./html
        target: /usr/share/nginx/html
        read_only: true
      - type: volume
        source: web-logs
        target: /var/log/nginx
volumes:
  web-logs:
```

### 세 가지 저장 방식 비교

| | 이름 있는 볼륨 | 외부 볼륨 | 바인드 마운트 |
|---|---|---|---|
| compose 표기 | `data:/경로` + 최상위 선언 | 최상위에 `external: true` | `./폴더:/경로` |
| 누가 만드나 | Compose | 사람(미리 `docker volume create`) | 내 PC 폴더 |
| `down -v` | 지워짐 | 남음 | 남음(내 PC 파일) |
| 주 용도 | DB 데이터, 캐시 | 프로젝트보다 오래 사는 데이터 | 소스 코드, 설정 파일 |
| Windows 성능 | 빠름 | 빠름 | Windows 폴더면 느릴 수 있음 |

::: tip Windows에서 바인드 마운트가 느릴 때
Docker Desktop(WSL2)에서 `C:\` 아래 폴더를 바인드 마운트하면 파일이 Windows와 Linux 가상 머신 사이를 오가므로 느립니다. 파일이 많은 `node_modules` 같은 폴더는 이름 있는 볼륨으로 따로 빼거나, 프로젝트를 WSL 안의 폴더(`\\wsl$\...`)에 두면 빨라집니다. 자세한 내용은 [Windows · WSL2와 빌드 문제 해결](../part10-master/02-wsl2-build-issues)에 있습니다.
:::

## 자주 하는 실수

### 1. 외부 볼륨을 만들지 않고 up

```text
external volume "dw-e-legacy-data" not found
```

- **원인**: `external: true`는 "이미 있다"는 약속입니다. Compose는 만들어 주지 않습니다.
- **해결**: `docker volume create dw-e-legacy-data`로 먼저 만듭니다. 팀 README에 이 단계를 적어 둡니다.

### 2. 네트워크가 다른 서비스를 이름으로 부름

```text
ping: bad address 'cache'
```

- **원인**: 두 서비스가 같은 네트워크에 없습니다. 직접 `networks:`를 정의하면 서비스마다 붙일 네트워크를 적어야 하고, 안 적은 서비스는 `default`에만 붙습니다.
- **해결**: `docker compose config`로 각 서비스의 `networks`를 확인하고, 통신해야 하는 두 서비스가 적어도 하나의 네트워크를 공유하게 합니다.

### 3. 꺼진 서비스에 exec

```text
service "cache" is not running
```

- **원인**: `stop`했거나 컨테이너가 죽었습니다.
- **해결**: `docker compose up -d cache`로 다시 올리고, 죽은 이유는 `docker compose logs cache`로 확인합니다.

### 4. localhost로 다른 서비스를 부름

앱 설정에 `DB_HOST=localhost`를 넣으면 연결 거부(`ECONNREFUSED 127.0.0.1:5432` 같은 메시지)가 납니다.

- **원인**: 컨테이너 안의 `localhost`는 **그 컨테이너 자신**입니다. DB는 다른 컨테이너에 있습니다.
- **해결**: 서비스 이름을 씁니다. `DB_HOST=db`.

## 직접 해 보기

### 문제 1 ⭐

`networks:`를 적지 않은 `name: dw-e-q1` 프로젝트를 올리면 만들어지는 네트워크 이름은 무엇인가요? `docker network ls --filter name=dw-e-`로 확인합니다.

::: details 정답 보기
`dw-e-q1_default`입니다.
:::

### 문제 2 ⭐

`volumes: - data:/var/lib/postgresql/data`처럼 서비스에서만 쓰고 최상위 `volumes:` 선언을 빼먹었습니다. `docker compose config -q`를 실행하면 어떻게 되나요? 고친 파일을 쓰세요.

::: details 정답 보기
선언되지 않은 볼륨이라는 오류가 납니다(메시지에 `undefined volume data`가 들어 있습니다). 최상위에 다음을 추가합니다.

```yaml
volumes:
  data:
```
:::

### 문제 3 ⭐⭐

실습 파일에서 `web`이 `cache`에 닿도록 하려면 어떻게 고쳐야 하나요? 보안 관점에서 이것이 좋은 생각인지도 답하세요.

::: details 정답 보기
`web`의 `networks`에 `back`을 추가하면(`networks: [front, back]`) 닿습니다. 하지만 바깥에 노출된 웹 서버가 내부 저장소에 바로 닿게 되어 분리의 의미가 사라집니다. 보통은 `api`처럼 중간 서비스를 거치게 둡니다.
:::

### 문제 4 ⭐⭐

`html/index.html` 내용을 `<h1>바다 서점 - 오늘의 책</h1>`로 바꾸고, 컨테이너를 다시 만들지 않고 반영되는지 확인하세요. 왜 그런가요?

::: details 정답 보기
`curl -s localhost:9347`로 바로 바뀐 내용이 나옵니다. 바인드 마운트는 내 PC 폴더를 컨테이너에 그대로 연결하므로, 파일을 고치면 컨테이너 안에서도 즉시 바뀝니다.
:::

### 문제 5 ⭐⭐⭐

`down -v`를 해도 지워지면 안 되는 DB 볼륨을 만들려고 합니다. 볼륨 이름은 `dw-e-q5-db`입니다. 필요한 명령과 compose.yaml 일부를 쓰고, 다 쓴 뒤 정리하는 명령도 쓰세요.

::: details 정답 보기

```bash
docker volume create dw-e-q5-db
```

```yaml
services:
  db:
    image: postgres:15-alpine
    volumes:
      - dbdata:/var/lib/postgresql/data
volumes:
  dbdata:
    external: true
    name: dw-e-q5-db
```

정리는 `docker compose down` 후 `docker volume rm dw-e-q5-db`입니다(데이터가 영구히 지워집니다).
:::

## 확인 퀴즈

1. `networks:`를 적지 않았을 때 서비스들은 어느 네트워크에 붙나요?
2. 컨테이너끼리 부를 때 IP 대신 서비스 이름을 쓰는 이유는 무엇인가요?
3. `internal: true` 네트워크의 특징은 무엇인가요?
4. `down -v`로 지워지지 않는 볼륨 두 종류는 무엇인가요?
5. compose.yaml의 `./html`은 무엇을 기준으로 한 경로인가요?

::: details 정답 보기
1. Compose가 만든 `프로젝트명_default` 네트워크입니다.
2. IP는 컨테이너를 다시 만들 때 바뀔 수 있지만 서비스 이름은 그대로이고, 내장 DNS가 이름을 IP로 바꿔 줍니다.
3. 바깥(인터넷, 내 PC 포트)과 통하지 않고 같은 네트워크의 컨테이너끼리만 통신합니다.
4. 외부 볼륨(`external: true`)과 바인드 마운트(내 PC 폴더)입니다.
5. compose.yaml이 있는 폴더입니다.
:::

## 정리

- Compose는 프로젝트마다 `프로젝트명_default` 네트워크를 만들고, 서비스 이름으로 서로를 찾게 해 줍니다.
- 네트워크를 직접 정의하면 front · back처럼 통신 범위를 나눌 수 있고, `internal: true`로 바깥길을 막습니다.
- 이름 있는 볼륨은 `프로젝트명_볼륨명`으로 만들어지고 `down -v`로 지워집니다.
- 외부 볼륨·네트워크는 미리 만들어 두어야 하며 Compose가 지우지 않습니다.
- 바인드 마운트는 compose.yaml 기준 상대 경로로 쓰고, 고칠 일이 없으면 `:ro`를 붙입니다.

## 다음 단계

네트워크로 연결은 됐지만, DB가 준비되기 전에 앱이 먼저 붙으려 하면 여전히 실패합니다. [depends_on과 healthcheck: 시작 순서 제대로 맞추기](./04-depends-healthcheck)에서 해결합니다.
