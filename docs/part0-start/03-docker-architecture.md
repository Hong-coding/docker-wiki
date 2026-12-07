---
title: 'Docker 구성: 엔진 · CLI · Desktop · 레지스트리'
---

# Docker 구성: 엔진 · CLI · Desktop · 레지스트리

<LessonMeta level="입문" :minutes="35" prev="가상 머신은 게스트 OS를 통째로 올리고, 컨테이너는 호스트 커널을 같이 쓰며 네임스페이스와 cgroup으로 칸막이를 친다는 것을 배웠습니다." />

## 이번에 배울 것

- "Docker"라는 이름 아래 있는 부품들: **CLI · dockerd(엔진) · containerd · runc · 레지스트리**
- `docker` 명령이 엔진에 **REST API**로 요청을 보낸다는 것과 그 증거
- 엔진 안에서 containerd와 runc가 나눠 맡는 일
- Docker Desktop이 Windows · macOS에서 엔진을 **Linux VM(WSL2)** 안에 숨겨 돌리는 구조
- 레지스트리(Docker Hub 등)와 이미지 이름이 레지스트리 주소를 품고 있다는 것
- `docker version` · `docker context ls` 출력 읽는 법

## 먼저 알아 둘 것

[가상 머신과 컨테이너의 차이](./02-vm-vs-container)의 "Windows와 macOS에서는: 결국 작은 Linux VM" 그림을 떠올립니다. 이 레슨은 그 그림을 부품 단위로 확대합니다.

새 낱말입니다.

| 용어 | 뜻 |
|---|---|
| CLI(Command Line Interface) | 터미널에 글자로 명령을 쳐서 쓰는 프로그램. 여기서는 `docker` 명령 |
| 데몬(daemon) | 화면 없이 뒤에서 계속 돌며 요청을 기다리는 프로그램. Windows의 "서비스"와 비슷 |
| API(Application Programming Interface) | 프로그램끼리 요청과 응답을 주고받는 약속 |
| REST API | HTTP(웹 요청 방식)로 주고받는 API. 주소(`/containers/json`)와 동작(`GET`, `POST`)으로 요청을 표현 |

## 비유로 이해하기

한빛 카페 본사에서 지점 주방에 주문을 넣는 과정을 생각해 봅니다.

- **CLI(`docker` 명령)는 주문 태블릿**입니다. 손님(나)이 "라떼 한 잔"을 누르면 주문서가 주방으로 갑니다. 태블릿은 커피를 만들지 않습니다.
- **dockerd(Docker 엔진)는 주방 매니저**입니다. 주문서를 받아 재료(이미지)가 있는지 확인하고, 없으면 창고에 주문하고, 바리스타에게 일을 나눠 줍니다. 네트워크(배달 동선)와 볼륨(보관 창고)도 매니저가 챙깁니다.
- **containerd는 주방 반장**입니다. 지금 만들고 있는 잔들(실행 중인 컨테이너)을 관리하고, 재료 상자를 풀어 놓습니다.
- **runc는 바리스타**입니다. 실제로 한 잔을 만드는 사람입니다. 한 잔을 내놓으면 다음 주문을 받으러 빠집니다.
- **레지스트리는 본사 물류 창고**입니다. 밀키트(이미지)를 보관하고, 주문이 오면 내려보냅니다.
- **Docker Desktop은 쇼핑몰 안 매장 공사**입니다. 쇼핑몰(Windows)은 카페 주방 설비(Linux 커널)를 직접 들일 수 없어서, 매장 안에 독립된 주방 부스(WSL2 VM)를 설치하고 그 안에 매니저 · 반장 · 바리스타를 들여보냅니다. 태블릿만 바깥 매장에 있습니다.

## 개념 설명

### 전체 그림

```mermaid
flowchart LR
  cli["docker CLI<br/>명령 입력"] -->|"REST API"| d["dockerd<br/>Docker 엔진"]
  d -->|"gRPC"| ctd["containerd<br/>컨테이너 관리"]
  ctd --> shim["containerd-shim"]
  shim --> runc["runc<br/>컨테이너 생성"]
  runc --> c["컨테이너<br/>프로세스"]
  d -->|"pull · push"| reg["레지스트리<br/>Docker Hub 등"]
```

왼쪽에서 오른쪽으로 읽습니다. 우리가 치는 `docker` CLI는 **dockerd**(Docker 엔진, 데몬)에 REST API로 요청을 보냅니다. dockerd는 이미지가 없으면 **레지스트리**에서 받아 오고, 컨테이너 실행은 **containerd**에 맡깁니다. containerd는 컨테이너마다 작은 감독 프로세스(**containerd-shim**)를 두고, 실제로 네임스페이스와 cgroup을 설정해 프로세스를 띄우는 일은 **runc**가 합니다. runc는 컨테이너를 띄우고 나면 빠지고, 이후에는 shim이 컨테이너를 지켜봅니다.

부품별로 하나씩 봅니다.

### 1. Docker CLI: 요청을 보내는 쪽

`docker` 명령은 **클라이언트**입니다. 컨테이너를 직접 만들지 않고, "이런 컨테이너를 만들어 달라"는 요청을 엔진에 보내고 결과를 화면에 보여 줄 뿐입니다. 그래서 `docker version`은 클라이언트와 서버 두 부분으로 나뉘어 나옵니다.

```bash
docker version
```

```text
Client:
 Cloud integration: v1.0.35+desktop.10
 Version:           25.0.3
 API version:       1.44
 Go version:        go1.21.6
 Git commit:        4debf41
 Built:             Tue Feb  6 21:13:02 2024
 OS/Arch:           windows/amd64
 Context:           default

Server: Docker Desktop 4.27.2 (137060)
 Engine:
  Version:          25.0.3
  API version:      1.44 (minimum version 1.24)
  Go version:       go1.21.6
  Git commit:       f417435
  Built:            Tue Feb  6 21:14:25 2024
  OS/Arch:          linux/amd64
  Experimental:     false
 containerd:
  Version:          1.6.28
  GitCommit:        ae07eda36dd25f8a1b98dfbf587313b99c0190bb
 runc:
  Version:          1.1.12
  GitCommit:        v1.1.12-0-g51d5e94
 docker-init:
  Version:          0.19.0
  GitCommit:        de40ad0
```

한 줄씩 읽어 봅니다.

| 줄 | 뜻 |
|---|---|
| `Client:` → `OS/Arch: windows/amd64` | `docker` CLI는 **Windows 프로그램**입니다 |
| `Client:` → `API version: 1.44` | CLI가 쓸 수 있는 엔진 API 버전 |
| `Context: default` | 어느 엔진에 요청을 보낼지 고르는 설정 이름(아래 "컨텍스트" 참고) |
| `Server: Docker Desktop 4.27.2` | 요청을 받는 쪽이 Docker Desktop의 엔진입니다 |
| `Engine:` → `OS/Arch: linux/amd64` | 엔진은 **Linux 프로그램**입니다. Windows PC인데 Linux라고 나오는 이유는 WSL2 VM 안에서 돌기 때문입니다 |
| `API version: 1.44 (minimum version 1.24)` | 엔진이 알아듣는 API 버전 범위. 오래된 CLI(1.24 이상)도 받아 줍니다 |
| `containerd:` · `runc:` | 엔진 아래에서 일하는 부품의 버전. 위 그림의 부품이 실제로 설치되어 있다는 증거입니다 |
| `docker-init:` | `--init` 옵션을 줄 때 컨테이너의 1번 프로세스로 들어가는 작은 init 프로그램 |

`Server:` 부분이 나오지 않고 오류가 나면, CLI는 있는데 엔진이 꺼져 있다는 뜻입니다. 아래 "자주 하는 실수 1"을 봅니다. 버전 숫자와 커밋 값은 설치한 버전마다 다릅니다.

### 2. REST API: CLI와 엔진 사이의 약속

CLI는 엔진에 **HTTP 요청**을 보냅니다. 평소에는 보이지 않지만, 엔진에 연결하지 못했을 때의 오류 메시지에 요청 주소가 그대로 드러납니다. 아래는 일부러 존재하지 않는 연결 통로(`dw_not_running`)를 가리켜 엔진이 꺼진 상황을 흉내 낸 결과입니다.

```bash
docker -H npipe:////./pipe/dw_not_running ps
```

```text
error during connect: Get "http://%2F%2F.%2Fpipe%2Fdw_not_running/v1.24/containers/json": open //./pipe/dw_not_running: The system cannot find the file specified.
```

- `-H`는 "이 주소의 엔진에 연결하라"는 옵션입니다. 평소에는 쓰지 않습니다.
- `Get ".../v1.24/containers/json"`: `docker ps`는 사실 **`GET /containers/json`** 이라는 HTTP 요청이었습니다. `v1.24`는 API 버전입니다.
- `npipe`는 Windows의 **명명된 파이프(named pipe)**, 같은 PC 안의 프로그램끼리 통신하는 통로입니다. Linux에서는 같은 역할을 **유닉스 소켓** `/var/run/docker.sock` 파일이 합니다.

`docker` 명령과 API 요청은 대략 이렇게 짝지어집니다.

| CLI 명령 | REST API 요청 |
|---|---|
| `docker ps` | `GET /containers/json` |
| `docker run` | `POST /containers/create` → `POST /containers/{id}/start` |
| `docker images` | `GET /images/json` |
| `docker pull` | `POST /images/create` |
| `docker version` | `GET /version` |

이 구조 덕분에 `docker` CLI가 아닌 다른 프로그램(VS Code의 Docker 확장, CI 도구, 모니터링 도구)도 같은 API로 엔진을 다룰 수 있습니다.

::: danger 엔진의 API 통로는 "관리자 권한"과 같습니다
`/var/run/docker.sock`이나 엔진의 TCP 포트에 접근할 수 있으면 컨테이너를 마음대로 만들고 호스트 파일을 마운트할 수 있습니다. 사실상 호스트의 관리자 권한입니다. 엔진 API를 인증 없이 네트워크(예: `tcp://0.0.0.0:2375`)에 열어 두지 않고, 컨테이너에 `docker.sock`을 붙여 줄 때는 이유를 분명히 알고 씁니다. [컨테이너 보안의 기본](../part7-security/01-security-basics)에서 다룹니다.
:::

### 3. dockerd: Docker 엔진

**dockerd**는 Docker 엔진의 본체이자 데몬입니다. 하는 일이 많습니다.

- API 요청 받기
- 이미지 관리: 레지스트리에서 받기(pull), 올리기(push), 만들기(build, 실제 빌드는 BuildKit이 담당)
- 네트워크 관리: 컨테이너마다 IP 주소, 포트 연결([Part 4](../part4-network/01-network-basics))
- 볼륨 관리: 데이터 저장 공간([Part 3](../part3-data/02-volumes))
- 컨테이너 실행은 containerd에 맡기기

### 4. containerd와 runc: 실제 실행 담당

| 부품 | 하는 일 | 비고 |
|---|---|---|
| containerd | 컨테이너의 수명(생성 · 시작 · 중지 · 삭제) 관리, 이미지 레이어 풀어 두기 | CNCF(클라우드 네이티브 컴퓨팅 재단) 프로젝트. Kubernetes도 이것을 직접 씁니다 |
| containerd-shim | 컨테이너 하나마다 붙는 감독 프로세스. 컨테이너의 입출력과 종료 코드를 지킴 | dockerd나 containerd를 다시 시작해도 컨테이너가 살아 있을 수 있게 해 줍니다 |
| runc | 네임스페이스 · cgroup을 설정하고 컨테이너 프로세스를 띄움 | OCI 표준(아래)의 기준 구현 |

**OCI(Open Container Initiative)** 는 이미지 형식과 컨테이너 실행 방식을 정한 공개 표준입니다. Docker로 만든 이미지를 Podman, Kubernetes(containerd) 같은 다른 도구에서도 그대로 쓸 수 있는 이유가 이 표준 덕분입니다.

### 5. 컨테이너가 만들어지는 순서

`docker run`을 하면 부품들이 이 순서로 움직입니다.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant CLI as docker CLI
  participant D as dockerd
  participant R as 레지스트리
  participant C as containerd
  participant RC as runc
  U->>CLI: docker run alpine echo hi
  CLI->>D: POST /containers/create
  D->>D: 이미지가 PC에 있는지 확인
  D->>R: 없으면 이미지 요청
  R-->>D: 이미지 레이어 전달
  D->>C: 컨테이너 생성과 시작 요청
  C->>RC: 네임스페이스와 cgroup으로 실행
  RC-->>C: 프로세스 시작 후 빠짐
  C-->>D: 실행 중 상태 보고
  D-->>CLI: 출력 스트림 전달
  CLI-->>U: 화면에 hi 출력
```

사용자가 `docker run`을 치면 CLI가 엔진(dockerd)에 컨테이너 생성 요청을 보냅니다. dockerd는 이미지가 PC에 없으면 레지스트리에서 받아 오고, containerd에 실행을 맡깁니다. containerd는 runc를 불러 컨테이너 프로세스를 띄우고, 컨테이너의 출력은 다시 dockerd와 CLI를 거쳐 화면에 나옵니다. [첫 컨테이너](./05-hello-world)에서 이 순서를 실제 출력과 맞춰 봅니다.

### 6. Docker Desktop: Windows · macOS용 꾸러미

Linux 서버에서는 Docker Engine(dockerd · containerd · runc)과 CLI를 패키지로 설치하면 끝입니다. Windows와 macOS에는 Linux 커널이 없으므로 **Docker Desktop**이라는 꾸러미를 설치합니다. Docker Desktop에는 이런 것이 들어 있습니다.

- Linux VM(Windows는 **WSL2** 또는 Hyper-V, macOS는 내장 가상화) 과 그 안의 Docker 엔진
- Windows · macOS용 `docker` CLI와 플러그인(Compose, Buildx, Scout 등)
- 화면(GUI): 컨테이너 · 이미지 · 볼륨 목록, 설정(Resources의 CPU · 메모리 등)
- 파일 공유, 포트 전달, 프록시 같은 Windows ↔ VM 연결 장치

```mermaid
flowchart TD
  subgraph host["Windows 11"]
    ps["PowerShell · Git Bash<br/>docker CLI"]
    gui["Docker Desktop 화면"]
    subgraph vm["WSL2 VM · docker-desktop"]
      dd["dockerd"] --> cd["containerd · runc"]
      cd --> ctr["컨테이너들"]
    end
  end
  ps -->|"명명된 파이프"| dd
  gui --> dd
  browser["브라우저 localhost:포트"] -->|"포트 전달"| ctr
```

Windows 쪽에는 CLI와 Desktop 화면만 있고, 엔진과 컨테이너는 모두 WSL2 VM(`docker-desktop`이라는 이름의 WSL 배포판) 안에 있습니다. CLI는 명명된 파이프로 VM 안의 dockerd에 요청을 보내고, 브라우저에서 `localhost:포트`로 접속하면 Docker Desktop이 그 요청을 VM 안의 컨테이너로 전달해 줍니다.

WSL 안에 무엇이 도는지 확인할 수 있습니다(PowerShell).

```powershell
wsl -l -v
```

```text
  NAME                   STATE           VERSION
* docker-desktop-data    Running         2
  docker-desktop         Running         2
```

- `docker-desktop`은 엔진이 도는 WSL2 배포판, `docker-desktop-data`는 이미지 · 컨테이너 · 볼륨 데이터를 담는 배포판입니다. `VERSION 2`가 WSL2라는 뜻입니다.
- 최근 Docker Desktop 버전에서는 `docker-desktop` 하나로 합쳐져 보이기도 합니다. Ubuntu 같은 다른 WSL 배포판을 설치했다면 목록에 함께 나옵니다.

::: warning Docker Desktop VM의 메모리
컨테이너가 쓰는 메모리는 모두 이 VM의 메모리에서 나옵니다. `docker info`의 `Total Memory`가 VM이 받은 메모리입니다(이 위키 환경은 약 7.6GiB). 컨테이너를 많이 띄우면 VM 메모리가 부족해 엔진이 멈출 수 있으므로, 실습이 끝난 컨테이너는 바로 지웁니다. WSL2의 메모리 설정은 [Windows · WSL2와 빌드 문제 해결](../part10-master/02-wsl2-build-issues)에서 다룹니다.
:::

### 7. 컨텍스트: 어느 엔진에 말할까

CLI는 여러 엔진(내 PC의 Desktop, 원격 서버의 엔진 등) 중 하나를 골라 요청을 보낼 수 있습니다. 그 선택을 **컨텍스트(context)** 라고 합니다.

```bash
docker context ls
```

```text
NAME                TYPE                DESCRIPTION                               DOCKER ENDPOINT                             KUBERNETES ENDPOINT   ORCHESTRATOR
default *           moby                Current DOCKER_HOST based configuration   npipe:////./pipe/docker_engine
desktop-linux       moby                Docker Desktop                            npipe:////./pipe/dockerDesktopLinuxEngine
```

- `*` 표시가 지금 쓰는 컨텍스트입니다. `default`는 `npipe:////./pipe/docker_engine`, 즉 Docker Desktop의 엔진으로 연결됩니다.
- `moby`는 Docker 엔진의 오픈 소스 프로젝트 이름입니다.
- 처음에는 컨텍스트를 바꿀 일이 거의 없습니다. 원격 서버의 엔진을 다룰 때 `docker context create`로 추가합니다.

### 8. 레지스트리: 이미지 창고

**레지스트리(registry)** 는 이미지를 보관하고 나눠 주는 서버입니다.

| 레지스트리 | 설명 |
|---|---|
| Docker Hub (`docker.io`) | Docker의 기본 공개 레지스트리. `alpine`, `nginx`, `postgres` 같은 공식 이미지가 있음 |
| GitHub Container Registry (`ghcr.io`) | GitHub의 레지스트리 |
| 클라우드 레지스트리 | AWS ECR, Google Artifact Registry, Azure ACR 등 |
| 사내 레지스트리 | 회사가 직접 운영(Harbor, `registry:2` 이미지 등) |

이미지 이름은 사실 레지스트리 주소를 품고 있습니다. 생략된 부분을 Docker가 채워 넣습니다.

```mermaid
flowchart LR
  short["alpine:3.20"] -->|"생략된 부분 채우기"| full["docker.io/library/alpine:3.20"]
  full --> p1["docker.io<br/>레지스트리"]
  full --> p2["library<br/>계정 · 공식 이미지"]
  full --> p3["alpine<br/>저장소"]
  full --> p4["3.20<br/>태그"]
```

`alpine:3.20`이라고만 적으면 Docker는 레지스트리를 `docker.io`(Docker Hub), 계정을 `library`(공식 이미지 자리)로 채워 `docker.io/library/alpine:3.20`을 찾습니다. 다른 레지스트리의 이미지는 `ghcr.io/계정/이름:태그`처럼 주소를 앞에 붙여 씁니다. 자세한 내용은 [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)에서 다룹니다.

### 9. Docker Engine 25.0의 플러그인들

`docker info`의 앞부분에는 CLI 플러그인 목록이 나옵니다. 플러그인은 `docker compose`, `docker buildx`처럼 `docker` 뒤에 붙는 하위 명령을 추가합니다. 아래는 이 위키 환경의 출력 중 일부입니다(설치 경로는 기본 설치 경로라 그대로 두었습니다).

```bash
docker info
```

```text
Client:
 Version:    25.0.3
 Context:    default
 Debug Mode: false
 Plugins:
  buildx: Docker Buildx (Docker Inc.)
    Version:  v0.12.1-desktop.4
    Path:     C:\Program Files\Docker\cli-plugins\docker-buildx.exe
  compose: Docker Compose (Docker Inc.)
    Version:  v2.24.5-desktop.1
    Path:     C:\Program Files\Docker\cli-plugins\docker-compose.exe
  ...
  scout: Docker Scout (Docker Inc.)
    Version:  v1.4.1
    Path:     C:\Program Files\Docker\cli-plugins\docker-scout.exe
...
```

| 플러그인 | 명령 | 다루는 곳 |
|---|---|---|
| Buildx | `docker buildx` | BuildKit으로 이미지 빌드. Engine 23.0부터 `docker build`의 기본 빌더가 BuildKit입니다. [BuildKit과 buildx](../part2-dockerfile/06-buildkit) |
| Compose | `docker compose` | 여러 컨테이너를 파일 하나로. Compose v2부터 `docker compose`(띄어 씀)이며, 예전 v1의 `docker-compose`는 2023년에 지원이 끝났습니다. [Part 5](../part5-compose/01-why-compose) |
| Scout | `docker scout` | 이미지 취약점 분석. Docker Desktop 4.17 이후 포함. [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning) |

## 자주 하는 실수

### 1. Docker Desktop을 켜지 않고 명령을 친다

```text
error during connect: Get "http://%2F%2F.%2Fpipe%2Fdw_not_running/v1.24/containers/json": open //./pipe/dw_not_running: The system cannot find the file specified.
```

- **원인**: CLI가 엔진의 통로(명명된 파이프)를 찾지 못했습니다. Docker Desktop이 꺼져 있거나 아직 시작 중이면 이렇게 됩니다. 실제 상황에서는 파이프 이름이 `docker_engine` 또는 `dockerDesktopLinuxEngine`으로 나옵니다(위 출력은 없는 파이프를 일부러 가리켜 재현한 것입니다).
- **해결**: 시작 메뉴에서 Docker Desktop을 실행하고, 화면 왼쪽 아래 엔진 상태가 "Engine running"(초록)이 될 때까지 기다린 뒤 다시 실행합니다. `docker version`에 `Server:` 부분이 나오면 준비된 것입니다.

### 2. Linux에서 권한 오류가 난다

```text
permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock
```

- **원인**: Linux에서 `/var/run/docker.sock`은 root와 `docker` 그룹만 쓸 수 있습니다. 일반 사용자로 `docker` 명령을 쳤습니다. (이 위키의 Windows 환경에서는 나지 않는 오류이며, Docker 공식 문서에 나오는 형태를 옮겼습니다.)
- **해결**: `sudo`를 붙이거나, 사용자를 `docker` 그룹에 넣고 다시 로그인합니다. 단 `docker` 그룹은 사실상 root 권한과 같다는 점을 압니다. [설치하기](./04-install)의 Linux 부분을 봅니다.

### 3. `docker-compose`(하이픈)를 친다

```text
docker-compose: The term 'docker-compose' is not recognized ...
```

- **원인**: 옛 Compose v1의 명령 이름입니다. Compose v1은 2023년에 지원이 끝났고, 지금은 `docker` CLI의 플러그인인 v2를 `docker compose`(띄어 씀)로 씁니다. 설치 환경에 따라 `docker-compose`가 v2를 가리키는 별칭으로 남아 있기도 합니다. (위 메시지는 `docker-compose`가 없는 PowerShell에서 나오는 형태의 앞부분이며, 이 위키 환경에서는 재현하지 않았습니다.)
- **해결**: `docker compose version`으로 v2가 있는지 확인하고, 문서와 스크립트를 `docker compose`로 바꿉니다.

### 4. CLI와 엔진의 버전이 너무 다르다

```text
Error response from daemon: client version 1.45 is too new. Maximum supported API version is 1.44
```

- **원인**: CLI가 엔진보다 새 API 버전을 쓰려고 합니다. CLI와 엔진을 따로 설치했거나, 원격 엔진이 오래되었을 때 생깁니다. (이 위키 환경에서는 재현하지 않았습니다.)
- **해결**: 엔진을 올리거나, 환경 변수 `DOCKER_API_VERSION=1.44`로 CLI가 낮은 API 버전을 쓰게 합니다. Docker Desktop은 CLI와 엔진을 함께 업데이트하므로 보통 생기지 않습니다.

## 직접 해 보기

[설치하기](./04-install)를 마친 뒤 풀어 봅니다.

### 문제 1 ⭐ 클라이언트와 서버 찾기

`docker version`을 실행해 `Client:`와 `Server:`의 `OS/Arch`를 각각 적어 보세요. 왜 서로 다를까요?

::: details 정답 보기
Windows에서는 `Client: windows/amd64`, `Server: linux/amd64`(Apple Silicon Mac이면 `darwin/arm64`와 `linux/arm64`)처럼 나옵니다. CLI는 내 운영체제에서 도는 프로그램이고, 엔진은 Docker Desktop의 Linux VM 안에서 돌기 때문입니다. Linux 서버에서는 둘 다 `linux/...`입니다.
:::

### 문제 2 ⭐ 부품 버전 적기

`docker version` 출력에서 Engine, containerd, runc의 버전을 찾아 적어 보세요.

::: details 정답 보기
이 위키 환경에서는 Engine 25.0.3, containerd 1.6.28, runc 1.1.12였습니다. 설치한 Docker Desktop 버전에 따라 다릅니다. 세 부품이 모두 나온다는 것이 "CLI → dockerd → containerd → runc" 구조의 증거입니다.
:::

### 문제 3 ⭐⭐ 이미지 전체 이름 쓰기

다음 이미지 이름을 레지스트리 · 계정 · 저장소 · 태그를 모두 쓴 전체 이름으로 바꿔 보세요.

1. `nginx`
2. `postgres:15-alpine`
3. `ghcr.io/hanbit/cafe-web:1.0`

::: details 정답 보기
1. `docker.io/library/nginx:latest`(태그를 생략하면 `latest`)
2. `docker.io/library/postgres:15-alpine`
3. 이미 전체 이름입니다. 레지스트리 `ghcr.io`, 계정 `hanbit`, 저장소 `cafe-web`, 태그 `1.0`입니다.
:::

### 문제 4 ⭐⭐ 엔진이 꺼졌을 때

Docker Desktop을 끈 상태(트레이 아이콘 → Quit Docker Desktop)에서 `docker version`과 `docker ps`를 실행해, 무엇이 나오고 무엇이 안 나오는지 확인해 보세요. 확인한 뒤 Docker Desktop을 다시 켭니다.

::: details 정답 보기
`docker version`은 `Client:` 부분은 나오고, `Server:` 대신 `error during connect` 오류가 나옵니다. CLI는 Windows 프로그램이라 혼자서도 자기 버전을 알지만, 서버 정보는 엔진에 물어봐야 하기 때문입니다. `docker ps`는 엔진에 요청해야만 답할 수 있으므로 오류만 나옵니다. 회사 PC나 다른 작업 중인 PC라면 다른 사람이나 다른 프로그램이 Docker를 쓰고 있을 수 있으니 끄기 전에 확인합니다.
:::

### 문제 5 ⭐⭐⭐ 그림 그리기

아무것도 보지 않고, "PowerShell에서 `docker run nginx:1.27-alpine`을 쳤을 때 요청이 거쳐 가는 부품"을 Windows · WSL2 VM · 인터넷 세 구역으로 나눠 그려 보세요.

::: details 정답 보기
- Windows 구역: PowerShell → `docker` CLI
- WSL2 VM 구역: dockerd → containerd → containerd-shim → runc → nginx 컨테이너 프로세스
- 인터넷 구역: Docker Hub 레지스트리(`docker.io/library/nginx`), 이미지가 PC에 없을 때만 들름

CLI와 dockerd 사이는 명명된 파이프(REST API), dockerd와 레지스트리 사이는 HTTPS입니다. 이 레슨의 "전체 그림"과 "Docker Desktop" 도식을 합친 모양이면 정답입니다.
:::

## 확인 퀴즈

1. `docker` CLI는 컨테이너를 직접 만드나요?
2. `docker ps`는 엔진에 어떤 HTTP 요청으로 바뀌나요?
3. containerd와 runc의 역할 차이는 무엇인가요?
4. Docker Desktop을 쓰는 Windows PC에서 컨테이너는 실제로 어디서 실행되나요?
5. `alpine:3.20`을 받을 때 Docker는 어느 레지스트리에 요청하나요?

::: details 정답 보기
1. 아닙니다. CLI는 엔진(dockerd)에 REST API 요청을 보내고 결과를 보여 줄 뿐입니다.
2. `GET /containers/json`입니다.
3. containerd는 컨테이너의 수명과 이미지를 관리하고, runc는 네임스페이스와 cgroup을 설정해 컨테이너 프로세스를 실제로 띄운 뒤 빠집니다.
4. Docker Desktop이 띄운 WSL2 Linux VM 안에서 실행됩니다.
5. Docker Hub(`docker.io`)입니다. 전체 이름은 `docker.io/library/alpine:3.20`입니다.
:::

## 정리

- **CLI**(`docker`)는 요청을 보내는 클라이언트이고, **dockerd**(엔진)가 요청을 받아 이미지 · 네트워크 · 볼륨을 관리합니다.
- CLI와 엔진은 **REST API**로 이야기합니다(Windows는 명명된 파이프, Linux는 `/var/run/docker.sock`).
- 실제 실행은 **containerd**(수명 관리)와 **runc**(프로세스 생성)가 맡습니다. 둘 다 OCI 표준을 따릅니다.
- **Docker Desktop**은 Windows · macOS에서 엔진을 Linux VM(WSL2 등) 안에 넣어 돌리는 꾸러미입니다.
- 이미지는 **레지스트리**에서 오며, `alpine:3.20`은 `docker.io/library/alpine:3.20`의 줄임입니다.

## 다음 단계

[설치하기: Windows(WSL2) · macOS · Linux](./04-install)에서 이 레슨의 부품들을 내 PC에 실제로 설치합니다.
