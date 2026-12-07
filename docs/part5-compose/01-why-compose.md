---
title: Compose가 왜 필요한가와 compose.yaml 구조
---

# Compose가 왜 필요한가와 compose.yaml 구조

<LessonMeta level="중급" :minutes="35" prev="Part 4에서 사용자 정의 네트워크를 만들고 컨테이너 이름으로 웹과 DB를 연결했습니다." />

## 이번에 배울 것

- 긴 `docker run` 명령 여러 줄이 왜 실무에서 문제가 되는지
- Docker Compose가 무엇이고, 그 문제를 어떻게 파일 하나로 해결하는지
- `compose.yaml`의 뼈대: 최상위 키 `name` · `services` · `networks` · `volumes`
- YAML 문법에서 꼭 알아야 하는 것(들여쓰기, 목록, 문자열 따옴표)
- 파일 이름 `compose.yaml`과 옛 이름 `docker-compose.yml`의 관계
- 옛 파일의 `version:` 키를 Compose v2에서 어떻게 다루는지
- Compose v1(`docker-compose`)과 v2(`docker compose`)의 차이
- `docker compose config`로 최종 설정 확인하기

## 먼저 알아 둘 것

- `docker run -d -p 9345:80 --name 이름 이미지` 형태의 명령을 쳐 본 적이 있어야 합니다([포트 매핑과 환경 변수](../part1-container/04-ports-env)).
- 볼륨([볼륨: 만들기 · 붙이기 · 살펴보기](../part3-data/02-volumes))과 사용자 정의 네트워크([사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network))가 무엇인지 알면 좋습니다.
- 이 레슨의 실습 폴더는 `C:\docker-practice\compose\01`(macOS·Linux는 `~/docker-practice/compose/01`)입니다.

## 비유로 이해하기

한빛 카페에 새 아르바이트생이 왔다고 해 봅시다. 가게 문을 여는 방법을 말로 알려 주면 이렇습니다. "먼저 에스프레소 머신 전원을 켜고, 물탱크를 채우고, 그다음 그라인더를 켜는데 분쇄도는 3번, 냉장고 온도는 4도로…". 한 번 듣고 다 기억하기는 어렵고, 사람마다 조금씩 다르게 합니다.

그래서 카페는 **오픈 체크리스트**를 벽에 붙여 둡니다. 체크리스트만 보면 누구든 같은 순서, 같은 설정으로 가게를 엽니다. 체크리스트를 고치면 다음 날부터 모두가 바뀐 방법을 따릅니다.

- 말로 전하는 오픈 방법 = 터미널에 직접 치는 `docker run` 명령 여러 줄
- 벽에 붙인 오픈 체크리스트 = `compose.yaml`
- "체크리스트대로 가게 열어" = `docker compose up -d`
- "마감해" = `docker compose down`

Compose는 체크리스트를 **읽고 그대로 실행해 주는 매니저**입니다.

## 개념 설명

### 긴 docker run 명령의 문제

Part 4에서 웹과 DB를 연결할 때 이런 명령을 쳤습니다(예시입니다).

```bash
docker network create dw-e-cafe-net
docker volume create dw-e-cafe-data
docker run -d --name dw-e-cafe-db --network dw-e-cafe-net \
  -e POSTGRES_PASSWORD=example-only-password \
  -v dw-e-cafe-data:/var/lib/postgresql/data \
  --memory 512m postgres:15-alpine
docker run -d --name dw-e-cafe-web --network dw-e-cafe-net \
  -p 9345:80 --memory 128m nginx:1.27-alpine
```

이 방식에는 문제가 여러 가지 있습니다.

| 문제 | 실제로 생기는 일 |
|---|---|
| 기억해야 함 | 내일 다시 띄우려면 옵션을 하나도 빠짐없이 다시 쳐야 합니다 |
| 순서가 있음 | 네트워크·볼륨을 먼저 만들지 않으면 `docker run`이 실패합니다 |
| 공유가 어려움 | 팀원에게 메신저로 명령을 복사해 보내다 줄 바꿈 문자가 깨집니다 |
| 정리가 번거로움 | 컨테이너 2개 + 네트워크 + 볼륨을 이름 하나하나 지워야 합니다 |
| 셸마다 다름 | bash는 `\`, PowerShell은 백틱으로 줄을 이어야 합니다 |

### Compose로 옮기면

같은 내용을 compose.yaml로 적으면 다음과 같습니다.

```yaml [compose.yaml]
name: dw-e-cafe
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: example-only-password   # 예시 값. 실제로는 .env나 시크릿으로 넘깁니다
    volumes:
      - cafe-data:/var/lib/postgresql/data
    mem_limit: 512m
  web:
    image: nginx:1.27-alpine
    ports:
      - "9345:80"
    mem_limit: 128m
volumes:
  cafe-data:
```

그리고 명령은 이것 하나입니다.

```bash
docker compose up -d
```

네트워크는 적지 않았는데도 Compose가 알아서 하나 만들어 두 서비스를 연결합니다(03 레슨에서 자세히 봅니다). 볼륨도 `volumes:` 아래 이름만 적으면 만들어 줍니다.

```mermaid
flowchart LR
  subgraph before["docker run 방식"]
    c1["network create"] --> c2["volume create"]
    c2 --> c3["run db 옵션 5개"]
    c3 --> c4["run web 옵션 4개"]
  end
  subgraph after["Compose 방식"]
    f["compose.yaml"] -->|"docker compose up -d"| r["네트워크 + 볼륨 + 컨테이너 2개"]
  end
```

왼쪽은 사람이 명령 네 개를 순서대로 기억해서 쳐야 하는 방식이고, 오른쪽은 파일 하나를 Compose에 건네면 Compose가 필요한 자원을 알맞은 순서로 만드는 방식입니다. 파일은 git에 함께 올려 팀 전체가 같은 환경을 씁니다.

::: warning 비밀번호를 파일에 직접 쓰지 않습니다
위 예시의 `example-only-password`는 설명용입니다. 실제 프로젝트에서는 비밀번호를 compose.yaml에 하드코딩하지 말고 `.env` 파일(git에 올리지 않음)이나 시크릿으로 넘깁니다. 방법은 [환경 변수 · .env 파일 · profiles · override](./05-env-profiles)와 [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

### Compose가 하는 일과 하지 않는 일

Compose는 새로운 실행 엔진이 아닙니다. 파일을 읽어서 **Docker 엔진에 `docker run`과 같은 요청을 대신 보내는 도구**입니다.

```mermaid
flowchart LR
  y["compose.yaml"] --> cli["docker compose<br/>CLI 플러그인"]
  cli -->|"네트워크·볼륨·컨테이너 생성 요청"| eng["Docker 엔진"]
  eng --> n["네트워크<br/>dw-e-cafe_default"]
  eng --> v["볼륨<br/>dw-e-cafe_cafe-data"]
  eng --> c["컨테이너<br/>dw-e-cafe-web-1 · dw-e-cafe-db-1"]
```

그래서 Compose로 만든 컨테이너도 `docker ps`, `docker logs`, `docker inspect`로 똑같이 볼 수 있습니다. 차이는 컨테이너에 "어느 Compose 프로젝트의 어느 서비스"라는 라벨(label, 이름표)이 붙어 있어서, Compose가 나중에 자기 것만 골라 다룰 수 있다는 점입니다.

Compose는 **한 대의 Docker 엔진** 위에서 동작합니다. 여러 서버에 컨테이너를 나눠 띄우고, 서버가 죽으면 다른 서버로 옮기는 일은 Compose의 몫이 아닙니다. 그것은 [오케스트레이션](../part9-orchestration/01-why-orchestration)에서 다룹니다.

### compose.yaml의 뼈대

compose.yaml의 최상위(맨 왼쪽에 붙은) 키는 대부분 아래 네 개입니다.

| 최상위 키 | 뜻 | 필수 |
|---|---|---|
| `name` | 프로젝트 이름. 컨테이너·네트워크·볼륨 이름 앞에 붙습니다 | 아니요(없으면 폴더 이름) |
| `services` | 띄울 컨테이너의 정의. 서비스 하나가 컨테이너 하나(또는 여러 개)가 됩니다 | 예 |
| `networks` | 직접 정의하는 네트워크 | 아니요 |
| `volumes` | 이름 있는 볼륨 | 아니요 |

이 밖에 `configs`, `secrets`가 있고, 이름이 `x-`로 시작하는 키는 Compose가 무시하므로 공통 설정을 모아 두는 데 씁니다.

```mermaid
flowchart TD
  root["compose.yaml"] --> name["name: 프로젝트 이름"]
  root --> svc["services:"]
  root --> net["networks:"]
  root --> vol["volumes:"]
  svc --> s1["web: image · ports · environment ..."]
  svc --> s2["db: image · volumes · healthcheck ..."]
  s2 -->|"이름으로 참조"| vol
  s1 -->|"이름으로 참조"| net
```

서비스 안에서는 `docker run` 옵션과 거의 1:1로 대응하는 키를 씁니다.

| docker run 옵션 | compose.yaml 서비스 키 |
|---|---|
| 맨 끝의 이미지 이름 | `image: nginx:1.27-alpine` |
| `-p 9345:80` | `ports: ["9345:80"]` |
| `-e KEY=값` | `environment:` |
| `--env-file 파일` | `env_file:` |
| `-v 볼륨:/경로` | `volumes:` |
| `--network 이름` | `networks:` |
| `--name 이름` | `container_name:`(보통 쓰지 않음, 아래 설명) |
| `--memory 128m` | `mem_limit: 128m` 또는 `deploy.resources.limits.memory` |
| `--restart unless-stopped` | `restart: unless-stopped` |
| 이미지 뒤에 붙이는 명령 | `command:` |
| `--entrypoint` | `entrypoint:` |
| `--health-cmd` 등 | `healthcheck:` |

::: tip container_name은 되도록 쓰지 않습니다
Compose는 컨테이너 이름을 `프로젝트명-서비스명-번호`(예: `dw-e-cafe-web-1`)로 자동으로 짓습니다. `container_name:`으로 고정하면 같은 파일로 프로젝트를 두 개 띄우거나 서비스를 여러 개로 늘릴(scale) 수 없습니다. 컨테이너끼리는 서비스 이름(`web`, `db`)으로 부르면 되므로 고정 이름이 필요한 경우가 드뭅니다.
:::

### YAML 최소 문법

compose.yaml은 YAML 형식입니다. 이것만 알면 충분합니다.

```yaml [YAML 기본]
# 샵(#) 뒤는 주석입니다
key: value              # 키: 값 (콜론 뒤에 스페이스 한 칸)
parent:                 # 아래에 들여쓴 것들이 parent의 자식
  child: 1              # 들여쓰기는 스페이스 2칸
list:                   # 목록은 하이픈(-) + 스페이스
  - first
  - second
inline_list: ["a", "b"] # 한 줄 목록
port: "9345:80"         # 콜론이 들어간 값은 따옴표로 감쌉니다
```

특히 주의할 점은 세 가지입니다.

1. **탭 문자 금지.** 탭으로 들여쓰면 오류가 납니다. 편집기에서 "탭을 스페이스로" 설정을 켭니다.
2. **같은 깊이는 같은 칸 수.** 한 줄만 한 칸 어긋나도 구조가 바뀝니다.
3. **포트는 따옴표.** `ports`에 `9345:80`처럼 콜론이 든 숫자를 따옴표 없이 쓰면, 오래된 YAML 규칙에서 60진수로 해석되는 사고가 있었습니다. 포트는 항상 `"9345:80"`처럼 따옴표로 감쌉니다.

`environment:`는 두 가지 모양 모두 됩니다.

```yaml [environment 두 가지 표기]
services:
  web:
    image: nginx:1.27-alpine
    environment:          # 맵(키: 값) 형식
      SHOP_NAME: 한빛 카페
      TZ: Asia/Seoul
  web2:
    image: nginx:1.27-alpine
    environment:          # 목록(KEY=값) 형식
      - SHOP_NAME=한빛 카페
      - TZ=Asia/Seoul
```

한 파일 안에서는 한 가지 형식으로 통일하는 것이 읽기 좋습니다.

### 파일 이름: compose.yaml과 docker-compose.yml

Compose는 현재 폴더에서 다음 이름의 파일을 찾습니다.

| 파일 이름 | 상태 |
|---|---|
| `compose.yaml` | **권장**(Compose Specification 기본 이름) |
| `compose.yml` | 사용 가능 |
| `docker-compose.yaml` | 옛 이름. 호환을 위해 계속 읽음 |
| `docker-compose.yml` | 옛 이름. 호환을 위해 계속 읽음. 오래된 프로젝트에서 가장 흔함 |

새 프로젝트는 `compose.yaml`을 씁니다. 옛 이름 파일도 그대로 읽히므로 굳이 이름을 바꿀 필요는 없습니다. 단, **두 이름이 한 폴더에 같이 있으면** 경고를 내고 `compose.yaml`을 씁니다. 실제로 두 파일을 같이 두고 실행해 봤습니다.

```bash
docker compose config --services
```

```text
time="2026-11-30T09:57:48+09:00" level=warning msg="Found multiple config files with supported names: C:\\docker-practice\\compose\\01\\compose.yaml, C:\\docker-practice\\compose\\01\\docker-compose.yml"
time="2026-11-30T09:57:48+09:00" level=warning msg="Using C:\\docker-practice\\compose\\01\\compose.yaml"
web
```

`docker-compose.yml`을 고쳤는데 아무 변화가 없다면 이 경고를 의심합니다. 한 폴더에는 파일을 하나만 둡니다.

### version: 키는 이제 쓰지 않습니다

인터넷의 오래된 예제는 거의 다 첫 줄이 이렇게 시작합니다.

```yaml
version: "3.8"
services:
  ...
```

`version:`은 Compose v1 시절 "이 파일은 어느 형식 버전인가"를 알려 주던 키입니다. 지금의 Compose v2는 **Compose Specification**이라는 하나의 통합 형식을 쓰므로 이 키를 **읽지 않고 무시**합니다.

이 위키의 기준 버전(v2.24.5)에서 `version: "3.8"`을 넣은 파일로 확인해 보면, 아무 경고 없이 무시하고 `docker compose config` 결과에서도 사라집니다.

```yaml [compose.yaml]
version: "3.8"
name: dw-e-cafe
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "9345:80"
    mem_limit: 128m
```

```bash
docker compose config
```

```text
name: dw-e-cafe
services:
  web:
    image: nginx:1.27-alpine
    mem_limit: "134217728"
    networks:
      default: null
    ports:
      - mode: ingress
        target: 80
        published: "9345"
        protocol: tcp
networks:
  default:
    name: dw-e-cafe_default
```

출력에 `version`이 없습니다. Compose가 버린 것입니다. 그리고 `mem_limit: 128m`이 바이트 단위 `"134217728"`(128 × 1024 × 1024)로 바뀌고, 적지 않은 `networks.default`가 생겼습니다. `config`는 이렇게 **Compose가 실제로 쓰는 최종 모양**을 보여 줍니다.

Compose **v2.25.0부터는** 같은 파일에 대해 다음과 같은 경고를 출력하도록 바뀌었습니다(이 위키 환경 v2.24.5에서는 나오지 않아 직접 재현하지 못했습니다. 문구는 Compose 릴리스 기준이며 버전에 따라 조금 다를 수 있습니다).

```text
WARN[0000] C:\docker-practice\compose\01\compose.yaml: the attribute `version` is obsolete, it will be ignored, please remove it to avoid potential confusion
```

경고일 뿐 실행은 되지만, 새로 쓰는 파일에는 `version:`을 넣지 않고, 옛 파일을 만지게 되면 그 줄을 지웁니다.

### Compose v1과 v2

| 구분 | Compose v1 | Compose v2 |
|---|---|---|
| 명령 | `docker-compose`(하이픈) | `docker compose`(띄어쓰기) |
| 만든 언어 | Python | Go |
| 설치 형태 | 별도 프로그램 | Docker CLI 플러그인 |
| 지원 | **2023년 7월 업데이트 종료** | 현재 표준 |
| 컨테이너 이름 구분자 | `프로젝트_서비스_1`(밑줄) | `프로젝트-서비스-1`(하이픈) |

v1은 더 이상 업데이트되지 않습니다. 이 위키는 모두 `docker compose`(v2)로 씁니다.

Docker Desktop은 옛 스크립트를 위해 `docker-compose`라는 이름도 남겨 두는데, 실제로 실행되는 것은 v2입니다.

```bash
docker-compose version
```

```text
Docker Compose version v2.24.5-desktop.1
```

하이픈으로 쳐도 v2가 응답했습니다. Linux 서버에 Docker Engine만 설치한 경우에는 `docker-compose` 명령이 없을 수 있으니, 스크립트와 문서는 `docker compose`로 고쳐 두는 것이 안전합니다.

```bash
docker compose version
```

```text
Docker Compose version v2.24.5-desktop.1
```

### 첫 실행: up, ps, down

위의 `dw-e-cafe` 파일로 실제로 올려 봅니다.

```bash
docker compose up -d
```

```text
 Network dw-e-cafe_default  Creating
 Network dw-e-cafe_default  Created
 Container dw-e-cafe-web-1  Creating
 Container dw-e-cafe-web-1  Created
 Container dw-e-cafe-web-1  Starting
 Container dw-e-cafe-web-1  Started
```

- 네트워크 `dw-e-cafe_default`를 먼저 만들고(이름 = 프로젝트명 + `_default`)
- 컨테이너 `dw-e-cafe-web-1`을 만들고 시작했습니다(이름 = 프로젝트명 - 서비스명 - 번호).
- `-d`(detached)는 백그라운드로 띄우고 터미널을 돌려준다는 뜻입니다. 없으면 로그가 화면을 차지합니다.

```bash
docker compose ps
```

```text
NAME              IMAGE               COMMAND                   SERVICE   CREATED          STATUS          PORTS
dw-e-cafe-web-1   nginx:1.27-alpine   "/docker-entrypoint.…"   web       25 seconds ago   Up 13 seconds   0.0.0.0:9345->80/tcp
```

`docker ps`와 비슷하지만 **이 프로젝트의 컨테이너만** 보여 주고 `SERVICE` 칸이 있습니다. 브라우저에서 `http://localhost:9345`를 열면 nginx 환영 페이지가 나옵니다. 터미널에서 확인하려면 다음처럼 합니다.

```bash
curl -s -o /dev/null -w "%{http_code}\n" localhost:9345
```

```text
200
```

PowerShell 5.1에서는 `curl`이 `Invoke-WebRequest`의 별칭이라 옵션이 다릅니다. `curl.exe`로 부르거나 `(Invoke-WebRequest http://localhost:9345 -UseBasicParsing).StatusCode`를 씁니다.

정리는 `down`입니다.

```bash
docker compose down
```

```text
 Container dw-e-cafe-web-1  Stopping
 Container dw-e-cafe-web-1  Stopped
 Container dw-e-cafe-web-1  Removing
 Container dw-e-cafe-web-1  Removed
 Network dw-e-cafe_default  Removing
 Network dw-e-cafe_default  Removed
```

컨테이너를 멈추고 지운 뒤 네트워크까지 지웠습니다. 이름 있는 볼륨은 `down`만으로는 지워지지 않습니다(02 레슨).

### 프로젝트 이름이 정해지는 순서

프로젝트 이름은 Compose가 "내 것"을 구분하는 기준입니다. 다음 순서로 정해집니다(위가 우선).

1. 명령의 `-p 이름` 옵션
2. 환경 변수 `COMPOSE_PROJECT_NAME`
3. compose.yaml의 최상위 `name:`
4. compose.yaml이 있는 **폴더 이름**

이름을 적지 않으면 폴더 이름이 프로젝트 이름이 되므로, 서로 다른 프로젝트가 우연히 같은 폴더 이름(`app`, `docker` 등)을 쓰면 서로의 컨테이너를 덮어쓸 수 있습니다. 이 위키는 항상 `name: dw-e-...`를 적습니다.

## 자주 하는 실수

### 1. compose 파일이 없는 폴더에서 실행

```text
no configuration file provided: not found
```

- **원인**: 현재 폴더(와 그 위 폴더들)에서 compose.yaml을 찾지 못했습니다.
- **해결**: `cd C:\docker-practice\compose\01`처럼 파일이 있는 폴더로 옮기거나, `docker compose -f C:\docker-practice\compose\01\compose.yaml up -d`처럼 경로를 줍니다. 메모장이 `compose.yaml.txt`로 저장하지 않았는지 `dir`(또는 `ls`)로 확인합니다.

### 2. 탭으로 들여쓰기

```text
yaml: line 3: found a tab character that violates indentation
```

- **원인**: 3번째 줄 들여쓰기에 탭 문자가 들어 있습니다.
- **해결**: 탭을 스페이스 2칸으로 바꿉니다. VS Code 오른쪽 아래 "Spaces: 2"를 확인합니다.

### 3. 키 이름 오타

`ports`를 `port`로 잘못 쓰면 이렇게 나옵니다.

```text
validating C:\docker-practice\compose\01\bad.yaml: services.web Additional property port is not allowed
```

- **원인**: Compose가 모르는 키입니다. "Additional property X is not allowed"는 거의 항상 오타나 들여쓰기 위치 실수입니다.
- **해결**: 오류 메시지의 경로(`services.web`)로 가서 키 이름을 고칩니다. 들여쓰기가 한 단계 틀려서 다른 키 아래로 들어간 경우도 같은 메시지가 나옵니다.

### 4. 옛 이름과 새 이름 파일을 함께 둠

```text
level=warning msg="Found multiple config files with supported names: ...compose.yaml, ...docker-compose.yml"
```

- **원인**: 한 폴더에 두 파일이 있어 `compose.yaml`만 읽습니다.
- **해결**: 하나만 남깁니다.

## 직접 해 보기

### 문제 1 ⭐

아래 `docker run` 명령을 compose.yaml로 옮기세요. 프로젝트 이름은 `dw-e-q1`입니다.

```bash
docker run -d -p 9347:80 --memory 128m -e TZ=Asia/Seoul nginx:1.27-alpine
```

::: details 정답 보기

```yaml [compose.yaml]
name: dw-e-q1
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "9347:80"
    environment:
      TZ: Asia/Seoul
    mem_limit: 128m
```

`docker compose up -d`로 올리고 `docker compose down`으로 정리합니다.
:::

### 문제 2 ⭐

문제 1의 파일에 `version: "3.8"`을 첫 줄에 넣고 `docker compose config`를 실행하면 출력에 `version`이 보일까요? 확인한 뒤 어떻게 해야 하는지 답하세요.

::: details 정답 보기
보이지 않습니다. Compose v2는 `version:`을 무시하고 버립니다(v2.25 이후는 경고도 냅니다). 그 줄을 지우면 됩니다.
:::

### 문제 3 ⭐⭐

`name:` 줄을 지우고 `C:\docker-practice\compose\01` 폴더에서 `docker compose up -d`를 하면 네트워크 이름은 무엇이 될까요? 그리고 다른 이름을 쓰려면 명령에 무엇을 붙이면 될까요?

::: details 정답 보기
폴더 이름 `01`이 프로젝트 이름이 되어 네트워크는 `01_default`가 됩니다. `docker compose -p dw-e-q3 up -d`처럼 `-p`를 붙이면 `dw-e-q3_default`가 됩니다. 정리할 때도 같은 `-p`를 붙여 `docker compose -p dw-e-q3 down`으로 지웁니다.
:::

### 문제 4 ⭐⭐

다음 파일에는 실수가 두 개 있습니다. 찾아 고치세요.

```yaml
services:
  web:
    image: nginx:1.27-alpine
    port:
    - 9347:80
```

::: details 정답 보기
`port`는 `ports`여야 하고, 포트 값은 `"9347:80"`처럼 따옴표로 감싸는 것이 안전합니다. (목록의 하이픈을 `port:`와 같은 깊이에 쓰는 것은 YAML에서 허용되지만, 한 단계 들여 쓰는 편이 읽기 좋습니다.)
:::

### 문제 5 ⭐⭐⭐

아래 명령 세 줄을 compose.yaml 하나로 옮기세요. 프로젝트 이름은 `dw-e-q5`, 네트워크는 Compose 기본 네트워크를 쓰고, 볼륨은 `shop-data`로 합니다.

```bash
docker volume create shop-data
docker run -d --name db -e POSTGRES_PASSWORD=example-only-password -v shop-data:/var/lib/postgresql/data --memory 512m postgres:15-alpine
docker run -d --name web -p 9348:80 --memory 128m nginx:1.27-alpine
```

::: details 정답 보기

```yaml [compose.yaml]
name: dw-e-q5
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: example-only-password   # 예시 값
    volumes:
      - shop-data:/var/lib/postgresql/data
    mem_limit: 512m
  web:
    image: nginx:1.27-alpine
    ports:
      - "9348:80"
    mem_limit: 128m
volumes:
  shop-data:
```

`--name`은 옮기지 않았습니다. 서비스 이름 `db`, `web`이 같은 역할을 합니다. 실제 볼륨 이름은 `dw-e-q5_shop-data`가 됩니다. 실습 후 볼륨까지 지우려면 `docker compose down -v`를 씁니다(데이터가 사라집니다).
:::

## 확인 퀴즈

1. compose.yaml의 최상위 키 중 반드시 있어야 하는 것은 무엇인가요?
2. Compose v2에서 `version: "3.8"` 줄은 어떻게 처리되나요?
3. `name:`도, `-p`도 없으면 프로젝트 이름은 무엇이 되나요?
4. `docker compose config`는 무엇을 보여 주나요?

::: details 정답 보기
1. `services`입니다.
2. 무시됩니다. v2.25 이후는 "obsolete" 경고도 냅니다. 지우는 것이 맞습니다.
3. compose.yaml이 있는 폴더 이름입니다.
4. 파일·환경 변수·override를 모두 합쳐 Compose가 실제로 쓸 최종 설정을 보여 줍니다.
:::

## 정리

- Compose는 여러 `docker run` 명령을 `compose.yaml` 하나로 옮겨 적고, `up -d` / `down` 한 줄로 다루게 해 줍니다.
- 최상위 키는 `name` · `services` · `networks` · `volumes`이고, 서비스 키는 `docker run` 옵션과 거의 1:1입니다.
- 새 파일 이름은 `compose.yaml`, 옛 `docker-compose.yml`도 읽힙니다. 한 폴더에 하나만 둡니다.
- `version:` 키는 Compose v2에서 무시됩니다. 쓰지 않습니다.
- 명령은 v2의 `docker compose`를 씁니다. v1 `docker-compose`는 2023년 업데이트가 끝났습니다.
- 헷갈리면 `docker compose config`로 최종 설정을 봅니다.

## 다음 단계

파일 구조를 익혔으니 이제 그 파일을 다루는 명령을 손에 익힐 차례입니다. [Compose 명령: up · down · ps · logs · exec · build](./02-compose-commands)로 갑니다.
