---
title: '정리와 디스크 관리: df · prune'
---

# 정리와 디스크 관리: df · prune

<LessonMeta level="고급" :minutes="40" prev="--health-cmd와 HEALTHCHECK로 starting · healthy · unhealthy 상태를 관찰하고 State.Health 기록을 읽었습니다." />

## 이번에 배울 것

- Docker가 디스크를 쓰는 네 가지: 이미지 · 컨테이너 · 볼륨 · 빌드 캐시
- `docker system df`(읽기 전용)로 사용량과 "되찾을 수 있는 양" 읽기, `-v`로 자세히 보기
- `docker builder du`로 빌드 캐시 보기
- 각 `prune` 명령이 **정확히 무엇을 지우는지** 표로 비교하기
- `--filter label=` · `--filter until=`로 prune 범위를 좁히는 법
- 여러 프로젝트가 섞인 PC에서 **이름 · 라벨로 내 것만** 안전하게 지우는 법
- 댕글링(dangling) 이미지란 무엇인가
- Windows · WSL2에서 지워도 가상 디스크(`.vhdx`)가 줄지 않는 이유(설명만)

## 먼저 알아 둘 것

- 볼륨이 무엇이고 지우면 데이터가 사라진다는 것을 알아야 합니다([볼륨](../part3-data/02-volumes)).
- 빌드 캐시가 무엇인지 알면 좋습니다([레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache)).

::: danger 이 레슨의 prune 명령은 실행하지 않고 읽기만 합니다
`docker system prune`, `docker volume prune`, `docker image prune -a` 같은 **전체 정리 명령**은 이 실습과 상관없는 다른 프로젝트의 컨테이너 · 이미지 · **DB 데이터(볼륨)** 까지 지울 수 있고 되돌릴 수 없습니다. 이 위키 환경도 여러 프로젝트가 함께 쓰는 PC라서 prune을 실행하지 않았습니다. 아래 prune 출력은 공식 문서 형식을 기준으로 한 **예시**이며, 실제로 실행한 출력이 아닙니다. 실습은 읽기 전용 명령(`df`, `du`, `ls`)과 **이름으로 고른 내 자원 삭제**만 합니다.
:::

## 비유로 이해하기

Docker의 디스크는 **공유 창고**입니다.

- **이미지**는 진열장의 상품 견본, **컨테이너**는 견본으로 꺼내 쓰는 작업대, **볼륨**은 고객 서류를 넣어 둔 금고, **빌드 캐시**는 다음 작업을 빨리하려고 쌓아 둔 반제품입니다.
- `docker system df`는 창고 관리자의 **재고 현황판**입니다. 무엇이 얼마나 있고, 그중 얼마가 아무도 안 쓰는 것인지 보여 줍니다. 보기만 하므로 안전합니다.
- `prune`은 "**지금 아무도 안 쓰는 것은 전부 버려라**"는 지시입니다. 창고를 여러 팀이 함께 쓰면, 옆 팀이 잠깐 내려놓은 금고(멈춘 컨테이너의 볼륨)까지 버려질 수 있습니다.
- 안전한 정리는 **우리 팀 이름표가 붙은 것만** 골라 버리는 것입니다.

## 개념 설명

### docker system df: 재고 현황판

```bash
docker system df
```

```text
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          65        20        11.49GB   4.764GB (41%)
Containers      35        5         128.6MB   23.82MB (18%)
Local Volumes   24        14        7.012GB   3.842GB (54%)
Build Cache     339       0         2.817GB   2.817GB
```

이 위키 환경은 여러 프로젝트가 함께 쓰는 PC라 숫자가 큽니다. 자기 PC의 숫자는 다릅니다.

| 칸 | 뜻 |
|---|---|
| `TOTAL` | 전체 개수 |
| `ACTIVE` | 지금 쓰이는 것(이미지: 컨테이너가 쓰는 것, 볼륨: 컨테이너가 붙어 있는 것) |
| `SIZE` | 차지하는 크기. 이미지끼리 공유하는 레이어는 한 번만 셉니다 |
| `RECLAIMABLE` | prune 하면 **되찾을 수 있는** 크기(추정) |

`RECLAIMABLE`이 크다고 바로 지워도 된다는 뜻은 아닙니다. 예를 들어 `Local Volumes`의 3.842GB는 "지금 컨테이너가 붙어 있지 않은 볼륨"인데, 그 안에는 **잠시 내려 둔 다른 프로젝트의 DB 데이터**가 들어 있을 수 있습니다.

```mermaid
flowchart TB
  subgraph disk["Docker가 쓰는 디스크"]
    img["이미지<br/>레이어 묶음"]
    ctr["컨테이너<br/>쓰기 레이어"]
    vol[("볼륨<br/>앱 데이터")]
    bc["빌드 캐시<br/>BuildKit"]
    log["컨테이너 로그<br/>json-file"]
  end
  img -->|"docker run"| ctr
  ctr --- vol
  ctr --- log
  bc -.->|"docker build"| img
```

Docker가 쓰는 디스크는 이미지, 컨테이너의 쓰기 레이어, 볼륨, 빌드 캐시로 나뉘고, 컨테이너 로그도 컨테이너 폴더 안에 쌓입니다([로그 드라이버와 로그 회전](./01-logging)). `docker system df`의 `Containers` 크기에는 로그 파일이 포함되지 않는 점에 주의합니다.

### -v로 자세히 보기

`docker system df -v`는 이미지 · 컨테이너 · 볼륨 · 빌드 캐시를 하나하나 나열합니다. 다른 프로젝트 이름이 많이 나오므로 여기서는 내 실습(`dw-d-`)과 머리글 줄만 골라 옮깁니다.

```bash
docker system df -v
```

```text
REPOSITORY                           TAG                 IMAGE ID       CREATED          SIZE      SHARED SIZE   UNIQUE SIZE   CONTAINERS
...
dw-d-hc-web                          1.0                 1d843e1ad367   19 months ago    48.2MB    48.24MB       0B            0
...
CONTAINER ID   IMAGE                       COMMAND                    LOCAL VOLUMES   SIZE      CREATED         STATUS                       NAMES
cb6bdcce23f3   nginx:1.27-alpine           "/docker-entrypoint.…"    0               1.09kB    26 hours ago    Up 26 hours                  dw-d-web
...
Build cache usage: 2.817GB
...
```

- `dw-d-hc-web:1.0`(앞 레슨에서 만든 이미지)은 `SHARED SIZE` 48.24MB, `UNIQUE SIZE` 0B입니다. `nginx:1.27-alpine`과 레이어를 **모두 공유**해서, 이 이미지를 지워도 되찾는 공간이 거의 없습니다(HEALTHCHECK는 레이어가 아니라 설정만 바꿈).
- `CREATED`가 `19 months ago`인 것은 이미지 생성 시각이 베이스 이미지 레이어 기준으로 표시되었기 때문입니다.
- 컨테이너의 `SIZE`는 이미지 위에 컨테이너가 **새로 쓴 양**(쓰기 레이어)입니다.

### docker builder du: 빌드 캐시

```bash
docker builder du
```

```text
...
Private:	2.817GB
Reclaimable:	7.482GB
Total:		7.482GB
```

캐시 항목 목록은 길어서 줄이고 마지막 합계만 옮겼습니다. 빌드 캐시는 빌드를 빠르게 해 주지만, 이미지를 자주 빌드하는 PC에서는 수 GB씩 쌓입니다. `docker system df`의 `Build Cache`와 숫자가 조금 다른 것은 집계 방식(공유 항목을 세는 방법)이 달라서입니다.

### 각 prune이 지우는 것

| 명령 | 지우는 것 | 지우지 않는 것 |
|---|---|---|
| `docker container prune` | **멈춘(Exited · Created) 컨테이너 전부** | 실행 중 컨테이너 |
| `docker image prune` | 댕글링 이미지(이름 · 태그 없는 `<none>` 이미지) | 태그 있는 이미지, 컨테이너가 쓰는 이미지 |
| `docker image prune -a` | 컨테이너가 쓰지 않는 **모든 이미지**(태그 있어도) | 컨테이너(멈춘 것 포함)가 쓰는 이미지 |
| `docker volume prune` | 컨테이너가 붙지 않은 **익명 볼륨**(Engine 23.0부터 기본) | 이름 있는 볼륨(`-a`를 주면 이름 있는 볼륨도 지움) |
| `docker network prune` | 컨테이너가 붙지 않은 사용자 정의 네트워크 | `bridge` · `host` · `none`, 사용 중 네트워크 |
| `docker builder prune` | 댕글링 빌드 캐시 | (`-a`를 주면 모든 빌드 캐시) |
| `docker system prune` | 멈춘 컨테이너 + 안 쓰는 네트워크 + 댕글링 이미지 + 빌드 캐시 | 볼륨(`--volumes`를 주면 볼륨도) |
| `docker system prune -a --volumes` | 위 전부 + 안 쓰는 모든 이미지 + 안 쓰는 볼륨 | 실행 중인 것과 그것이 쓰는 것 |

::: warning 버전에 따라 다른 동작
`docker volume prune`은 Engine 23.0(API 1.42)부터 **익명 볼륨만** 지우는 것이 기본이 되었고, 이름 있는 볼륨까지 지우려면 `-a`(`--all`)를 줘야 합니다. 그 이전 버전은 이름 있는 볼륨도 지웠습니다(공식 문서 기준). 서버의 Engine 버전을 `docker version`으로 먼저 확인합니다.
:::

```mermaid
flowchart LR
  sp["docker system prune"] --> cp["멈춘 컨테이너"]
  sp --> np["안 쓰는 네트워크"]
  sp --> ip["댕글링 이미지"]
  sp --> bp["빌드 캐시"]
  sp -.->|"-a"| ia["안 쓰는 모든 이미지"]
  sp -.->|"--volumes"| vp["안 쓰는 볼륨<br/>(데이터 손실 위험)"]
```

`docker system prune`은 네 가지 prune을 한꺼번에 하는 명령이고, `-a`와 `--volumes`를 붙일수록 범위가 넓어집니다. 점선 쪽이 특히 위험합니다. 이미지는 다시 받으면 되지만, 볼륨은 **다시 받을 곳이 없습니다.**

실행하면 다음처럼 확인을 묻습니다(공식 문서 형식 기준 예시이며 이 위키 환경에서는 실행하지 않았습니다).

```text
WARNING! This will remove:
  - all stopped containers
  - all networks not used by at least one container
  - all dangling images
  - unused build cache

Are you sure you want to continue? [y/N]
```

`-f`(`--force`)를 붙이면 이 질문도 없이 바로 지웁니다. 스크립트에 `prune -f`를 넣을 때는 특히 조심합니다.

### 댕글링 이미지란

같은 태그(`dw-d-app:1.0`)로 이미지를 다시 빌드하면, 태그는 새 이미지로 옮겨 가고 예전 이미지는 **이름 없는 이미지**(`<none>:<none>`)로 남습니다. 이것을 **댕글링(dangling, 매달린) 이미지**라고 합니다.

```bash
docker images --filter dangling=true
```

이 목록은 읽기 전용이라 안전하게 볼 수 있습니다. 댕글링 이미지는 보통 지워도 되지만, 이것 역시 다른 사람이 빌드한 것일 수 있으니 공용 PC에서는 아래의 이름 · 라벨 방식을 씁니다.

### 필터로 prune 범위 좁히기 (설명만)

prune 명령은 `--filter`로 대상을 좁힐 수 있습니다.

| 필터 | 뜻 | 쓸 수 있는 명령 |
|---|---|---|
| `until=24h` | 24시간보다 **오래전에** 만들어진 것만 | container · image · network · builder · system prune |
| `until=2026-11-01T00:00:00` | 그 시각 이전에 만들어진 것만 | 같음 |
| `label=project=dw-d-cafe` | 이 라벨이 붙은 것만 | container · image · volume · network · system prune |
| `label!=keep` | `keep` 라벨이 **없는** 것만 | 같음 |

예(실행하지 않은 설명용 명령):

```bash
# dw-d-cafe 라벨이 붙은 멈춘 컨테이너만
docker container prune --filter label=project=dw-d-cafe

# 일주일(168시간)보다 오래된, 안 쓰는 이미지만
docker image prune -a --filter until=168h

# keep 라벨이 없는 빌드 캐시 중 3일보다 오래된 것만
docker builder prune --filter until=72h
```

::: danger 필터를 써도 범위는 넓을 수 있습니다
`--filter until=168h`는 "오래된 것 **전부**"이지 "내 것"이 아닙니다. 다른 프로젝트의 오래된 이미지도 모두 대상입니다. 공용 PC · 서버에서는 **라벨 필터**를 쓰거나, 아래의 이름 기반 정리를 씁니다. 실행 전에 같은 필터로 `ls`(목록)를 먼저 봐서 대상이 맞는지 확인합니다.
:::

### 이름 · 라벨로 내 것만 지우기 (실행함)

이 위키의 이름 규칙(`dw-`로 시작)이 여기서 힘을 발휘합니다. **목록을 먼저 보고, 같은 조건으로 지웁니다.**

실습용으로 라벨을 붙인 컨테이너 두 개와 볼륨 하나를 만듭니다.

```bash
docker run --name dw-d-old1 --label project=dw-d-cafe alpine:3.20 true
docker run --name dw-d-old2 --label project=dw-d-cafe alpine:3.20 true
docker volume create --label project=dw-d-cafe dw-d-cafe-data
```

1단계: 지울 대상을 **목록으로 확인**합니다.

```bash
docker ps -a --filter label=project=dw-d-cafe --format "table {{.Names}}\t{{.Status}}\t{{.Labels}}"
docker volume ls --filter label=project=dw-d-cafe
```

```text
NAMES       STATUS                     LABELS
dw-d-old2   Exited (0) 2 seconds ago   project=dw-d-cafe
dw-d-old1   Exited (0) 3 seconds ago   project=dw-d-cafe
DRIVER    VOLUME NAME
local     dw-d-cafe-data
```

2단계: **같은 조건**으로 ID만 뽑아 지웁니다. 멈춘 것(`status=exited`)만 골랐습니다.

::: code-group

```bash [bash]
docker ps -a --filter "name=^dw-d-" --filter status=exited -q | xargs docker rm
docker volume ls -q --filter "name=^dw-d-" | xargs docker volume rm
```

```powershell [PowerShell]
docker ps -a --filter "name=^dw-d-" --filter status=exited -q | ForEach-Object { docker rm $_ }
docker volume ls -q --filter "name=^dw-d-" | ForEach-Object { docker volume rm $_ }
```

:::

```text
c7d86c7787e9
fab36bc933f2
dw-d-cafe-data
```

3단계: 남은 것을 확인합니다.

```bash
docker container ls -a --filter "name=^dw-d-" --format "{{.Names}} {{.Status}}"
```

```text
dw-d-web Up 26 hours
```

실행 중인 `dw-d-web`은 `status=exited` 조건에 걸리지 않아 남았습니다.

- `--filter name=`은 **부분 일치**입니다. `name=dw-d-`는 `my-dw-d-x`도 고릅니다. `^`를 붙여 `name=^dw-d-`라고 쓰면 "dw-d-로 **시작하는**" 것만 고릅니다.
- `-q`는 ID만 출력합니다. `xargs`(PowerShell은 `ForEach-Object`)가 그 ID를 하나씩 `docker rm`에 넘깁니다.
- 대상이 하나도 없으면 bash의 `xargs`는 인자 없이 `docker rm`을 실행해 `requires at least 1 argument` 오류를 냅니다. 무해하지만, GNU xargs에서는 `xargs -r`로 막을 수 있습니다.

::: danger 내 것만 지우는 원칙
- `docker rm -f $(docker ps -aq)`처럼 **필터 없는 전체 대상 명령**은 쓰지 않습니다. 다른 사람의 실행 중인 컨테이너까지 강제로 지웁니다.
- 볼륨 삭제는 되돌릴 수 없습니다. 볼륨 이름을 한 번 더 읽고, 필요하면 [볼륨 백업과 복원](../part3-data/04-backup-restore)으로 먼저 백업합니다.
- 지우는 순서는 **컨테이너 → 네트워크 → 볼륨 → 이미지**입니다. 쓰이고 있는 것은 지워지지 않으므로 앞에서부터 지웁니다.
:::

Compose 프로젝트는 프로젝트 단위로 정리하는 것이 가장 안전합니다. `docker compose -p 프로젝트이름 down`은 그 프로젝트의 컨테이너 · 네트워크만 지우고, `-v`를 붙이면 그 프로젝트의 볼륨도 지웁니다([Compose 명령](../part5-compose/02-compose-commands)).

### 라벨을 처음부터 붙이는 습관

정리를 쉽게 하려면 **만들 때** 라벨을 붙입니다.

| 어디서 | 방법 |
|---|---|
| 이미지 | Dockerfile `LABEL project=dw-d-cafe`, 또는 `docker build --label project=dw-d-cafe` |
| 컨테이너 · 볼륨 · 네트워크 | `--label project=dw-d-cafe` |
| Compose | 자동으로 `com.docker.compose.project=프로젝트이름` 라벨이 붙습니다 |

Compose 라벨로 고르는 예:

```bash
docker ps -a --filter label=com.docker.compose.project=dw-d-shop
```

### WSL2 가상 디스크가 줄지 않는 문제 (설명만)

Windows의 Docker Desktop(WSL2 백엔드)은 Docker 데이터를 **가상 디스크 파일**(`.vhdx`, 예: `%LOCALAPPDATA%\Docker\wsl\...\ext4.vhdx` — 위치는 Desktop 버전에 따라 다름)에 저장합니다. 이 파일은 필요할 때 커지지만, **안에서 이미지 · 볼륨을 지워도 파일 크기가 자동으로 줄지 않습니다.**

```mermaid
flowchart LR
  a["이미지 빌드 · 볼륨 증가"] --> b["ext4.vhdx 가 커짐<br/>(예: 60GB)"]
  b --> c["prune · rm 으로 정리"]
  c --> d["VM 안 빈 공간은 늘어남<br/>docker system df 감소"]
  d --> e["Windows 에서 본 vhdx 크기는<br/>그대로 60GB"]
  e -.->|"압축 작업 필요"| f["vhdx 크기 감소"]
```

그림처럼 Docker 안에서는 공간이 비지만 Windows 탐색기에서 보는 `.vhdx` 파일은 큰 그대로입니다. 이 빈 공간은 Docker가 다음에 다시 쓰므로 낭비는 아니지만, Windows 드라이브 공간을 돌려받으려면 별도의 압축(compact) 작업이 필요합니다.

공식 문서와 커뮤니티에서 안내하는 방법은 다음과 같습니다. 이 위키 환경에서는 **실행하지 않았습니다**(WSL을 내리면 같은 PC의 다른 작업이 모두 멈춥니다).

| 방법 | 설명 |
|---|---|
| Docker Desktop의 정리 기능 | 버전에 따라 **Troubleshoot** 메뉴의 "Clean / Purge data"나 디스크 사용량 화면이 있습니다. Purge는 **모든 Docker 데이터를 지우므로** 주의합니다 |
| WSL 희소(sparse) VHD | 최근 WSL 버전은 가상 디스크를 희소 파일로 설정해 빈 공간을 자동으로 돌려주는 옵션을 제공합니다(WSL · Desktop 버전에 따라 지원 여부가 다름) |
| `Optimize-VHD` · `diskpart compact vdisk` | WSL을 완전히 내린 뒤 vhdx를 압축하는 수동 방법. Hyper-V 도구나 관리자 권한이 필요합니다 |

::: warning 공용 PC에서는 담당자와 상의합니다
`wsl --shutdown`, Docker Desktop 재시작, 데이터 Purge는 그 PC의 모든 컨테이너와 WSL 배포판을 멈춥니다. 회사 PC나 여러 사람이 쓰는 PC에서는 작업 시간과 백업을 맞춘 뒤 진행합니다. 자세한 WSL2 문제는 [Windows · WSL2와 빌드 문제 해결](../part10-master/02-wsl2-build-issues)에서 다룹니다.
:::

### 정리 순서 체크리스트

1. `docker system df`로 어디가 큰지 봅니다(읽기 전용).
2. 큰 항목을 `-v`, `docker builder du`, `docker images --filter`로 좁힙니다.
3. 지울 대상을 **이름 · 라벨 · 프로젝트**로 고르고, 목록 명령으로 먼저 확인합니다.
4. 컨테이너 → 네트워크 → 볼륨 → 이미지 순으로 지웁니다. 볼륨은 백업을 먼저 생각합니다.
5. 전체 prune은 혼자 쓰는 PC에서, 출력의 경고를 읽은 뒤에만 씁니다.
6. 다시 `docker system df`로 줄었는지 확인합니다.

## 자주 하는 실수

### 1. 지우려는 이미지를 컨테이너가 쓰고 있다

```text
Error response from daemon: conflict: unable to remove repository reference "dw-d-hc-web:1.0" (must force) - container 8c3381e2907f is using its referenced image 1d843e1ad367
```

(`docker create --name dw-d-useimg dw-d-hc-web:1.0`으로 컨테이너를 만든 뒤 `docker rmi dw-d-hc-web:1.0`을 실행해 재현했습니다. ID는 실행마다 다릅니다.)

- **원인**: 멈춘 컨테이너라도 그 이미지를 쓰고 있으면 이미지를 지울 수 없습니다.
- **해결**: 컨테이너를 먼저 지우고 이미지를 지웁니다. `-f`로 강제로 지우는 것은 권하지 않습니다.

### 2. prune 했는데 디스크가 안 늘었다 (Windows)

- **원인**: WSL2의 `.vhdx`는 자동으로 줄지 않습니다. 또는 `RECLAIMABLE`이 작았거나, 큰 것이 볼륨 · 로그였습니다.
- **해결**: `docker system df`로 Docker 안쪽이 줄었는지 먼저 확인합니다. Windows 공간을 돌려받으려면 위의 vhdx 압축 방법을 담당자와 상의해 진행합니다. 로그가 크면 [로그 회전](./01-logging)을 설정합니다.

### 3. 이름 필터가 다른 것까지 고른다

`docker ps -a --filter name=web`은 `dw-d-web`뿐 아니라 이름에 `web`이 **들어간** 모든 컨테이너(다른 프로젝트 포함)를 고릅니다.

- **원인**: `name` 필터는 부분 일치입니다.
- **해결**: `name=^dw-d-`처럼 시작 기호 `^`와 고유한 머리글을 씁니다. 지우기 전에 반드시 목록을 봅니다.

### 4. 대상이 없을 때 xargs 오류

```text
"docker rm" requires at least 1 argument.
See 'docker rm --help'.
```

- **원인**: 필터 결과가 비어 `xargs`가 인자 없이 `docker rm`을 실행했습니다.
- **해결**: 무해한 오류입니다. GNU xargs는 `xargs -r`, 또는 결과가 있을 때만 실행하도록 스크립트에서 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 현황판 읽기

`docker system df`를 실행하고, 네 줄 중 `RECLAIMABLE`이 가장 큰 항목이 무엇인지, 그것을 지우면 어떤 위험이 있는지 적어 보세요.

::: details 정답 보기

PC마다 다릅니다. `Local Volumes`가 크면 "안 쓰는 볼륨에 다른 프로젝트의 데이터가 있을 수 있음", `Images`면 "다시 받거나 빌드하는 시간이 듦", `Build Cache`면 "다음 빌드가 느려짐"이 위험입니다.
:::

### 문제 2 ⭐ 댕글링 이미지 보기

`docker images --filter dangling=true`로 이름 없는 이미지가 있는지 확인하세요. 지우지는 않습니다.

::: details 정답 보기

```bash
docker images --filter dangling=true
```

`<none>` 이미지가 나오면 같은 태그로 다시 빌드하며 남은 옛 이미지입니다.
:::

### 문제 3 ⭐⭐ 라벨로 만들고 라벨로 지우기

`--label project=dw-d-q3`를 붙인 멈춘 컨테이너 두 개를 만들고, 목록 확인 → 삭제 → 확인 순서로 정리하세요.

::: details 정답 보기

```bash
docker run --name dw-d-q3a --label project=dw-d-q3 alpine:3.20 true
docker run --name dw-d-q3b --label project=dw-d-q3 alpine:3.20 true
docker ps -a --filter label=project=dw-d-q3
docker ps -a --filter label=project=dw-d-q3 -q | xargs docker rm
docker ps -a --filter label=project=dw-d-q3
```

PowerShell에서는 `xargs docker rm` 대신 `ForEach-Object { docker rm $_ }`를 씁니다.
:::

### 문제 4 ⭐⭐ prune 범위 말하기

다음 명령이 지우는 것을 각각 말하세요(실행하지 않습니다).
1. `docker image prune`
2. `docker image prune -a --filter until=168h`
3. `docker system prune --volumes`

::: details 정답 보기

1. 댕글링(`<none>`) 이미지만.
2. 컨테이너가 쓰지 않는 이미지 중 168시간(7일)보다 오래전에 만들어진 것 전부(태그 있어도).
3. 멈춘 컨테이너, 안 쓰는 네트워크, 댕글링 이미지, 빌드 캐시, 그리고 안 쓰는 볼륨(Engine 23.0 이상에서는 익명 볼륨).
:::

### 문제 5 ⭐⭐⭐ 정리 스크립트 설계

한빛 마켓 팀이 공용 빌드 서버에서 "우리 팀 실습 자원만" 매주 정리하려 합니다. 안전한 정리 스크립트의 원칙 세 가지와 명령 예를 쓰세요.

::: details 정답 보기

원칙 예:
1. 만들 때부터 `--label team=hanbit-market`을 붙이고, 정리는 그 라벨로만 고릅니다.
2. 지우기 전에 같은 필터로 목록을 로그에 남깁니다.
3. 볼륨은 자동 정리에서 빼거나, 백업 후 사람이 확인해 지웁니다. `-f` 전체 prune은 쓰지 않습니다.

```bash
docker ps -a --filter label=team=hanbit-market --filter status=exited
docker ps -a --filter label=team=hanbit-market --filter status=exited -q | xargs -r docker rm
docker image prune -a --filter label=team=hanbit-market --filter until=168h
```

마지막 줄의 prune도 라벨로 범위를 좁혔고, 실행 전에 `docker images --filter label=team=hanbit-market`으로 대상을 확인합니다.
:::

## 확인 퀴즈

1. `docker system df`의 `RECLAIMABLE`은 무엇을 뜻하나요?
2. `docker image prune`과 `docker image prune -a`의 차이는?
3. Engine 23.0 이상에서 `docker volume prune`이 기본으로 지우는 볼륨은?
4. `--filter name=dw-d-`와 `--filter name=^dw-d-`의 차이는?
5. Windows에서 Docker 이미지를 지워도 C 드라이브 공간이 늘지 않는 이유는?

::: details 정답 보기

1. prune 하면 되찾을 수 있는 크기(지금 안 쓰이는 것의 크기)의 추정치입니다.
2. 앞은 댕글링 이미지만, 뒤는 컨테이너가 쓰지 않는 모든 이미지를 지웁니다.
3. 컨테이너가 붙지 않은 익명 볼륨입니다(`-a`를 줘야 이름 있는 볼륨도 지움).
4. 앞은 이름에 `dw-d-`가 들어간 것, 뒤는 `dw-d-`로 시작하는 것입니다.
5. Docker 데이터가 WSL2 가상 디스크(`.vhdx`)에 있고, 그 파일은 안에서 지워도 자동으로 줄지 않기 때문입니다.
:::

## 정리

- Docker는 이미지 · 컨테이너 · 볼륨 · 빌드 캐시(그리고 로그)로 디스크를 씁니다. `docker system df`(`-v`), `docker builder du`로 안전하게 봅니다.
- 각 prune은 지우는 범위가 다르고, `-a` · `--volumes`를 붙일수록 넓어집니다. 볼륨은 되돌릴 수 없습니다.
- `--filter until=` · `label=`로 범위를 좁힐 수 있지만, until은 "내 것"을 뜻하지 않습니다.
- 공용 환경에서는 **이름(`^머리글`) · 라벨 · Compose 프로젝트**로 내 것만 고르고, 목록을 먼저 본 뒤 지웁니다.
- WSL2의 `.vhdx`는 자동으로 줄지 않으며, 압축 작업은 PC 전체에 영향이 있어 신중히 합니다.

## 다음 단계

[모니터링: stats · events · 메트릭 수집 맛보기](./05-monitoring)에서 컨테이너 사용량과 사건(시작 · 종료 · OOM · 헬스 상태 변화)을 지켜보는 방법을 배웁니다.
