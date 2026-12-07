---
title: '설치하기: Windows(WSL2) · macOS · Linux'
---

# 설치하기: Windows(WSL2) · macOS · Linux

<LessonMeta level="입문" :minutes="45" prev="docker CLI가 REST API로 dockerd에 요청하고, containerd · runc가 실행하며, Docker Desktop은 이 엔진을 WSL2 Linux VM 안에서 돌린다는 것을 배웠습니다." />

## 이번에 배울 것

- 설치 전에 확인할 것: 운영체제 버전, CPU 가상화, 회사 PC의 라이선스 · 설치 정책
- Windows: **WSL2 준비(`wsl --install`) → Docker Desktop 설치 → 설정 확인** 순서
- 설치가 끝났는지 확인하는 명령: `wsl --version`, `wsl -l -v`, `docker version`, `docker compose version`, `docker buildx version`
- macOS와 Linux 설치의 큰 흐름과 Windows와 다른 점
- 설치 직후 해 둘 설정(메모리, 자동 시작)과 자주 만나는 설치 오류

## 먼저 알아 둘 것

[Docker 구성](./03-docker-architecture)에서 본 그림을 떠올립니다. Windows · macOS에서는 **Docker Desktop**이 Linux VM과 그 안의 엔진, 그리고 `docker` CLI를 한 번에 설치해 줍니다. Linux에서는 Docker Engine과 CLI를 패키지로 설치합니다.

| 운영체제 | 설치할 것 | 엔진이 도는 곳 |
|---|---|---|
| Windows 10/11 | WSL2 + Docker Desktop | WSL2 VM |
| macOS | Docker Desktop | macOS 내장 가상화 위의 Linux VM |
| Linux | Docker Engine + CLI(+ Compose · Buildx 플러그인) | 호스트 그대로 |

::: warning 회사 PC라면 설치 전에 확인합니다
Docker Desktop은 **사용 조건에 따라 유료 구독이 필요할 수 있습니다.** 작성 시점(2026-11) 기준 Docker의 공식 안내에는 회사 규모(직원 수 · 매출)에 따라 개인 · 교육 · 소규모 회사의 무료 사용과 그 밖의 유료 구독을 나누는 조건이 있습니다. 조건은 바뀔 수 있고, 회사마다 계약 상황이 다르므로 **이 위키가 사용 가능 여부를 판단할 수 없습니다.** 회사 PC에 설치하기 전에 IT · 라이선스 담당 부서에 먼저 확인합니다.

또 회사 PC에는 가상화 · 프로그램 설치를 막는 보안 정책이 있을 수 있습니다. Docker Desktop 대신 쓰는 다른 도구(WSL2 안에 Docker Engine 직접 설치, Podman, Rancher Desktop 등)도 있지만, 어떤 것을 쓸지는 역시 담당 부서와 상의합니다.
:::

## 비유로 이해하기

쇼핑몰(Windows) 안에 카페 주방(Linux 엔진)을 들이는 공사라고 생각합니다.

1. **건물 관리실에 허가 받기**: 쇼핑몰이 독립 부스를 허용하는지(CPU 가상화 켜짐, 회사 정책) 확인합니다.
2. **부스 설치**: 쇼핑몰이 제공하는 표준 부스(WSL2)를 설치합니다. `wsl --install` 한 줄이 이 일을 합니다.
3. **주방 장비 반입**: 부스 안에 매니저 · 반장 · 바리스타(dockerd · containerd · runc)를 들이고, 매장 쪽에 주문 태블릿(CLI)을 둡니다. Docker Desktop 설치 프로그램이 이 일을 합니다.
4. **시험 주문**: 태블릿으로 주문해 한 잔이 나오는지(`docker version`, `docker run hello-world`) 봅니다.

macOS는 쇼핑몰이 부스를 알아서 마련해 주는 경우이고, Linux는 처음부터 카페 건물이라 부스 없이 장비만 들이면 됩니다.

## 개념 설명

### Windows 설치 전체 흐름

```mermaid
flowchart TD
  s1["1 · 요구 사항 확인<br/>Windows 버전 · 가상화"] --> s2["2 · WSL2 설치<br/>wsl --install"]
  s2 --> s3["3 · PC 다시 시작"]
  s3 --> s4["4 · Docker Desktop 설치<br/>Use WSL 2 선택"]
  s4 --> s5["5 · Docker Desktop 실행<br/>약관 · 로그인은 선택"]
  s5 --> s6["6 · 설치 확인<br/>docker version"]
  s6 --> s7["7 · 첫 컨테이너<br/>hello-world"]
```

위에서 아래로 진행합니다. 요구 사항을 확인하고, WSL2를 먼저 설치한 뒤 PC를 다시 시작합니다. 그다음 Docker Desktop을 설치하면서 WSL2 백엔드를 고르고, 실행한 뒤 `docker version`으로 확인합니다. 마지막 단계인 첫 컨테이너는 [다음 레슨](./05-hello-world)에서 합니다.

### Windows 1단계: 요구 사항 확인

| 항목 | 확인 방법 | 필요한 상태 |
|---|---|---|
| Windows 버전 | `Win + R` → `winver` | Windows 11, 또는 Windows 10의 최근 빌드(정확한 최소 빌드는 Docker 공식 문서의 시스템 요구 사항 확인) |
| 64비트 | 설정 → 시스템 → 정보 | 64비트 운영 체제 |
| CPU 가상화 | 작업 관리자 → 성능 → CPU | "가상화: 사용" |
| 메모리 | 설정 → 시스템 → 정보 | 공식 최소 요구는 4GB, 실습에는 8GB 이상 권장 |

**가상화가 "사용 안 함"이면** PC를 다시 시작해 BIOS/UEFI 설정 화면에 들어가 Intel VT-x(Intel Virtualization Technology) 또는 AMD-V(SVM Mode)를 켭니다. 메뉴 이름과 들어가는 키(F2, Del 등)는 PC 제조사마다 다르므로 제조사 안내를 따릅니다. 회사 PC는 BIOS가 잠겨 있을 수 있으니 담당 부서에 요청합니다.

### Windows 2단계: WSL2 설치

**WSL(Windows Subsystem for Linux)** 은 Windows 안에서 Linux를 돌리는 기능이고, **WSL2**는 진짜 Linux 커널을 가벼운 VM으로 돌리는 두 번째 버전입니다. Docker Desktop의 권장 백엔드입니다.

PowerShell을 **관리자 권한으로** 엽니다(시작 메뉴에서 PowerShell을 오른쪽 클릭 → 관리자 권한으로 실행). 그리고 다음을 실행합니다.

```powershell
wsl --install
```

- 이 한 줄이 WSL 기능 켜기, 가상 머신 플랫폼 켜기, Linux 커널 받기, 기본 배포판(Ubuntu) 설치를 한 번에 합니다.
- 끝나면 PC를 다시 시작하라는 안내가 나옵니다. 다시 시작합니다.
- 다시 시작하면 Ubuntu 창이 열리고 Linux 사용자 이름과 비밀번호를 만들라고 합니다. Docker Desktop만 쓸 거라면 Ubuntu는 꼭 필요하지 않지만, Linux 명령을 연습하기 좋으므로 만들어 두어도 됩니다. 이 비밀번호는 Windows 비밀번호와 별개입니다.
- 이 위키 환경은 이미 WSL이 설치되어 있어 `wsl --install`을 다시 실행하지 않았습니다. 출력 화면은 Windows 버전마다 다르므로 옮기지 않았습니다.

::: tip 이미 WSL을 쓰고 있다면
예전에 WSL1으로 설치했다면 `wsl --set-default-version 2`로 기본값을 WSL2로 바꿉니다. 오래된 WSL이면 `wsl --update`로 최신으로 올립니다.
:::

설치를 확인합니다(PowerShell, 관리자 권한 필요 없음).

```powershell
wsl --version
```

```text
WSL 버전: 2.2.4.0
커널 버전: 5.15.153.1-2
WSLg 버전: 1.0.61
MSRDC 버전: 1.2.5326
Direct3D 버전: 1.611.1-81528511
DXCore 버전: 10.0.26091.1-240325-1447.ge-release
Windows 버전: 10.0.26200.9974
```

- `WSL 버전`과 `커널 버전`이 나오면 WSL2가 준비된 것입니다. 숫자는 PC마다 다릅니다.
- Windows 11도 내부 버전 번호는 `10.0.2xxxx`로 나옵니다.
- 영어 Windows에서는 `WSL version:`, `Kernel version:`처럼 영어로 나옵니다. (이 위키 환경의 터미널은 한글 제목 줄이 깨져 보여, 항목 이름을 한국어 Windows의 표기로 옮겨 적었습니다. 값은 실제 출력 그대로입니다.)
- `wsl --version`이 "알 수 없는 옵션" 같은 오류를 내면 Windows에 기본 포함된 아주 오래된 WSL입니다. `wsl --update`로 올립니다.

### Windows 3단계: Docker Desktop 설치

1. 웹 브라우저로 Docker 공식 사이트(docs.docker.com의 "Install Docker Desktop on Windows")에 들어가 설치 파일 `Docker Desktop Installer.exe`를 내려받습니다. **공식 사이트 외의 곳에서 받은 설치 파일은 쓰지 않습니다.**
2. 설치 파일을 실행합니다. 구성 화면에서 **"Use WSL 2 instead of Hyper-V (recommended)"** 를 켠 상태로 둡니다.
3. 설치가 끝나면 "Close and log out" 또는 다시 시작 안내가 나올 수 있습니다. 안내를 따릅니다.
4. 시작 메뉴에서 Docker Desktop을 실행합니다. 처음 실행하면 서비스 약관(Subscription Service Agreement) 동의 화면이 나옵니다. 앞의 라이선스 안내를 확인한 뒤 진행합니다.
5. Docker 계정 로그인은 **선택**입니다. 로그인하지 않아도 공개 이미지를 받고 실습할 수 있습니다(Docker Hub는 로그인하지 않은 사용자의 이미지 받기 횟수를 더 낮게 제한하므로, 많이 받으면 제한에 걸릴 수 있습니다).
6. 화면 왼쪽 아래에 엔진 상태가 **Engine running**으로 바뀌면 준비된 것입니다.

설치 직후 WSL 목록을 보면 Docker Desktop이 만든 배포판이 보입니다.

```powershell
wsl -l -v
```

```text
  NAME                   STATE           VERSION
* docker-desktop-data    Running         2
  docker-desktop         Running         2
```

Ubuntu를 설치했다면 `Ubuntu`도 함께 나옵니다. `docker-desktop`, `docker-desktop-data`는 Docker Desktop이 관리하는 것이므로 직접 들어가 고치지 않습니다. 최근 Docker Desktop 버전에서는 `docker-desktop` 하나만 보일 수 있습니다.

### Windows 4단계: 설치 확인

PowerShell(관리자 권한 아님)을 **새로 열고** 실행합니다. 설치 전에 열어 둔 창은 PATH(명령을 찾는 경로)가 갱신되지 않아 `docker`를 못 찾을 수 있습니다.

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
  ...
```

**`Client:`와 `Server:`가 모두 나오면 성공**입니다. 출력 뒷부분은 [Docker 구성](./03-docker-architecture)에서 자세히 읽었으므로 줄였습니다.

플러그인도 확인합니다.

```bash
docker compose version
docker buildx version
```

```text
Docker Compose version v2.24.5-desktop.1
github.com/docker/buildx v0.12.1-desktop.4 6996841df2f61988c2794d84d33205368f96c317
```

- Compose가 `v2.x`면 이 위키의 `docker compose` 명령을 그대로 쓸 수 있습니다.
- Buildx는 이미지 빌드 도구(BuildKit)의 CLI입니다.

엔진 상태를 요약해서 보려면 `docker info`를 씁니다. 출력이 길고 PC 정보가 들어 있으므로 일부만 보이고, 식별 정보는 가렸습니다.

```bash
docker info
```

```text
...
Server:
 Containers: 27
  Running: 8
  Paused: 0
  Stopped: 19
 Images: 30
 Server Version: 25.0.3
 Storage Driver: overlay2
 ...
 Cgroup Driver: cgroupfs
 Cgroup Version: 1
 ...
 Kernel Version: 5.15.153.1-microsoft-standard-WSL2
 Operating System: Docker Desktop
 OSType: linux
 Architecture: x86_64
 CPUs: 12
 Total Memory: 7.612GiB
 Name: docker-desktop
 ID: (가림)
 Docker Root Dir: /var/lib/docker
 ...
```

| 줄 | 뜻 |
|---|---|
| `Containers` / `Images` | 지금 엔진에 있는 컨테이너 · 이미지 수. 새로 설치했다면 0입니다(이 위키 환경은 다른 실습이 있어 숫자가 큽니다) |
| `Storage Driver: overlay2` | 이미지 레이어를 겹쳐 쓰는 방식. [Part 3](../part3-data/01-container-storage)에서 다룹니다 |
| `Cgroup Version` | cgroup v1/v2. [가상 머신과 컨테이너의 차이](./02-vm-vs-container) 참고 |
| `Kernel Version` | 컨테이너들이 같이 쓰는 커널. WSL2 커널입니다 |
| `CPUs` / `Total Memory` | Docker VM이 받은 CPU 수와 메모리. 컨테이너 전체가 이 안에서 나눠 씁니다 |
| `ID` | 엔진 고유 ID. 공유할 문서에는 가립니다 |

::: warning `docker info` 출력을 공유할 때
`docker info`에는 엔진 ID, 프록시 주소, 사설 레지스트리 주소, 사용자 경로 같은 정보가 들어 있을 수 있습니다. 질문 게시판이나 외부 문서에 붙일 때는 이런 줄을 가립니다.
:::

### Windows 5단계: 설치 직후 확인할 설정

Docker Desktop 화면 오른쪽 위 톱니바퀴(Settings)에서 확인합니다. 메뉴 이름은 Docker Desktop 버전에 따라 조금 다릅니다.

| 메뉴 | 항목 | 권장 |
|---|---|---|
| General | Start Docker Desktop when you sign in | 자주 쓰면 켜고, 가끔 쓰면 꺼서 PC 시작을 가볍게 |
| General | Use the WSL 2 based engine | 켜짐 |
| Resources | (WSL2 백엔드에서는) 메모리 · CPU를 WSL 설정이 결정 | 아래 팁 참고 |

::: tip WSL2 백엔드의 메모리
WSL2 백엔드에서는 Docker VM의 메모리를 Docker Desktop 화면이 아니라 WSL 설정(사용자 폴더의 `.wslconfig` 파일)이 정합니다. 기본값은 PC 메모리의 일정 비율입니다. 메모리를 바꾸는 방법과 주의점은 [Windows · WSL2와 빌드 문제 해결](../part10-master/02-wsl2-build-issues)에서 다룹니다. 다른 사람과 같이 쓰는 PC나 다른 작업이 Docker를 쓰는 중이라면 바꾸기 전에 확인합니다(설정을 바꾸면 WSL을 다시 시작해야 하고, 그동안 모든 컨테이너가 멈춥니다).
:::

### macOS 설치 (요약)

이 위키 환경에서는 macOS 설치를 실행하지 않았습니다. 아래는 Docker 공식 문서 기준의 흐름입니다.

1. Apple 메뉴 → 이 Mac에 관하여에서 칩을 확인합니다. **Apple Silicon(M 시리즈)** 과 **Intel**용 설치 파일이 따로 있습니다.
2. Docker 공식 사이트에서 칩에 맞는 `Docker.dmg`를 받아 열고, Docker 아이콘을 응용 프로그램 폴더로 끌어 넣습니다.
3. 응용 프로그램에서 Docker를 실행하고 권한 요청과 약관 화면을 진행합니다.
4. 터미널에서 `docker version`으로 확인합니다. `Server:`의 `OS/Arch`가 Apple Silicon에서는 `linux/arm64`로 나옵니다.

Windows와 다른 점은 이렇습니다.

- WSL 단계가 없습니다. Docker Desktop이 macOS의 가상화 기능으로 Linux VM을 직접 띄웁니다.
- Apple Silicon에서는 `arm64` 이미지가 기본입니다. `amd64` 전용 이미지는 에뮬레이션으로 느리게 돌거나 동작하지 않을 수 있습니다. 공식 이미지는 대부분 두 아키텍처를 모두 제공합니다.
- 회사 PC라면 라이선스 확인은 Windows와 똑같이 필요합니다.

### Linux 설치 (요약)

이 위키 환경에서는 Linux 설치를 실행하지 않았습니다. 아래는 Docker 공식 문서(docs.docker.com의 "Install Docker Engine") 기준의 흐름입니다.

```mermaid
flowchart LR
  a["배포판 기본 docker 패키지<br/>있으면 제거"] --> b["Docker 공식 저장소 등록<br/>GPG 키 포함"]
  b --> c["docker-ce · docker-ce-cli<br/>containerd.io · 플러그인 설치"]
  c --> d["서비스 시작<br/>systemctl"]
  d --> e["sudo docker run hello-world"]
  e --> f["선택: docker 그룹에<br/>사용자 추가"]
```

Linux에서는 배포판이 기본으로 제공하는 오래된 Docker 패키지가 있으면 먼저 지우고, Docker의 공식 패키지 저장소를 등록한 뒤 Engine(`docker-ce`) · CLI · containerd · Compose · Buildx 플러그인을 설치합니다. 서비스를 시작하고 `hello-world`로 확인합니다. 마지막으로 `sudo` 없이 쓰고 싶으면 사용자를 `docker` 그룹에 넣습니다.

Ubuntu 기준으로 저장소 등록 후 설치하는 명령은 대략 이렇습니다. **저장소 등록 명령은 배포판 · 버전마다 다르고 바뀔 수 있으므로 반드시 공식 문서의 최신 명령을 복사해 씁니다.**

```bash
sudo apt-get update
sudo apt-get install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker run hello-world
```

```bash
# 선택: sudo 없이 docker 쓰기 (로그아웃 후 다시 로그인해야 반영)
sudo usermod -aG docker $USER
```

::: danger docker 그룹은 root 권한과 같습니다
`docker` 그룹에 든 사용자는 컨테이너에 호스트의 `/`를 마운트하는 식으로 사실상 root처럼 행동할 수 있습니다. 여러 사람이 쓰는 서버에서는 누구를 `docker` 그룹에 넣을지 신중하게 정합니다. root 없이 엔진을 돌리는 "rootless 모드"도 있습니다. [비루트 사용자와 권한 줄이기](../part7-security/02-non-root)에서 다룹니다.
:::

Linux에서는 Docker Desktop for Linux도 있지만, 서버에는 보통 Docker Engine만 설치합니다.

### 설치 후 체크리스트

| 확인 | 명령 | 기대 결과 |
|---|---|---|
| WSL2 (Windows) | `wsl --version` | 버전 정보가 나옴 |
| Docker VM (Windows) | `wsl -l -v` | `docker-desktop`이 `Running`, `VERSION 2` |
| CLI와 엔진 | `docker version` | `Client:`와 `Server:` 모두 나옴 |
| Compose | `docker compose version` | `v2.x` |
| Buildx | `docker buildx version` | 버전 정보가 나옴 |
| 첫 컨테이너 | `docker run --rm hello-world` | `Hello from Docker!` ([다음 레슨](./05-hello-world)) |

## 자주 하는 실수

### 1. 가상화가 꺼져 있다

```text
WslRegisterDistribution failed with error: 0x80370102
Please enable the Virtual Machine Platform Windows feature and ensure virtualization is enabled in the BIOS.
```

- **원인**: BIOS/UEFI에서 CPU 가상화(VT-x/AMD-V)가 꺼져 있거나, Windows 기능 "가상 머신 플랫폼"이 켜져 있지 않습니다. (이 위키 환경에서는 재현하지 않았습니다. Microsoft의 WSL 문제 해결 문서에 나오는 대표 오류입니다.)
- **해결**: 작업 관리자 → 성능 → CPU에서 "가상화"를 확인합니다. "사용 안 함"이면 BIOS에서 켭니다. 켜져 있다면 관리자 PowerShell에서 `wsl --install`을 다시 실행하거나 "Windows 기능 켜기/끄기"에서 "가상 머신 플랫폼"을 켜고 다시 시작합니다.

### 2. Docker Desktop을 켰는데 엔진이 아직 준비되지 않았다

```text
error during connect: Get "http://%2F%2F.%2Fpipe%2Fdw_not_running/v1.24/containers/json": open //./pipe/dw_not_running: The system cannot find the file specified.
```

- **원인**: Docker Desktop을 실행한 직후에는 VM과 엔진이 뜨는 데 수십 초가 걸립니다. 그 전에 명령을 치면 통로를 찾지 못합니다. (출력은 없는 파이프를 가리켜 재현한 것이고, 실제로는 `docker_engine` 같은 파이프 이름이 나옵니다.)
- **해결**: Docker Desktop 화면의 엔진 상태가 "Engine running"이 될 때까지 기다립니다. 계속 실패하면 Docker Desktop의 Troubleshoot(벌레 아이콘) 메뉴에서 진단을 실행합니다.

### 3. 설치했는데 `docker`를 찾을 수 없다

```text
docker : 'docker' 용어가 cmdlet, 함수, 스크립트 파일 또는 실행할 수 있는 프로그램 이름으로 인식되지 않습니다.
```

- **원인**: 설치 전에 열어 둔 PowerShell 창이라 PATH가 갱신되지 않았거나, 설치가 끝나지 않았습니다. (이 위키 환경에서는 재현하지 않았고, 한국어 PowerShell 5.1의 일반적인 "명령 없음" 메시지 형태를 옮겼습니다.)
- **해결**: PowerShell 창을 닫고 새로 엽니다. 그래도 안 되면 로그아웃 후 다시 로그인하거나 PC를 다시 시작합니다.

### 4. WSL1로 되어 있다

```text
  NAME      STATE           VERSION
* Ubuntu    Stopped         1
```

- **원인**: 예전에 WSL1으로 설치한 배포판이 남아 있습니다. Docker Desktop의 WSL2 백엔드는 WSL2가 필요합니다. (이 출력은 형태를 보여 주는 예시이며 이 위키 환경의 출력이 아닙니다.)
- **해결**: `wsl --set-default-version 2`로 기본값을 바꾸고, 기존 배포판은 `wsl --set-version Ubuntu 2`로 바꿉니다. 변환에는 시간이 걸립니다.

### 5. 회사 네트워크에서 이미지를 받지 못한다

```text
docker: Error response from daemon: Get "https://registry-1.docker.io/v2/": net/http: request canceled while waiting for connection
```

- **원인**: 회사 방화벽이나 프록시가 Docker Hub 접속을 막거나, 프록시 설정이 필요합니다. (이 위키 환경에서는 재현하지 않았습니다.)
- **해결**: 회사의 프록시 주소를 담당 부서에 확인해 Docker Desktop의 Settings → Resources → Proxies에 넣습니다. 회사에 사내 레지스트리(미러)가 있다면 그것을 쓰도록 안내받습니다. 프록시 계정 정보 같은 인증 정보는 문서나 스크립트에 적어 두지 않습니다.

## 직접 해 보기

### 문제 1 ⭐ 가상화 확인

작업 관리자 → 성능 → CPU에서 "가상화" 항목이 "사용"인지 확인해 보세요.

::: details 정답 보기
오른쪽 아래 정보 목록에 "가상화: 사용"이 보이면 됩니다. "사용 안 함"이면 BIOS/UEFI에서 Intel VT-x 또는 AMD-V(SVM)를 켜야 합니다. 회사 PC라면 담당 부서에 요청합니다.
:::

### 문제 2 ⭐ 설치 체크리스트 채우기

이 레슨의 "설치 후 체크리스트" 다섯 줄(첫 컨테이너 제외)을 모두 실행하고 결과를 적어 보세요.

::: details 정답 보기
```powershell
wsl --version
wsl -l -v
docker version
docker compose version
docker buildx version
```

모든 명령이 오류 없이 버전 정보를 보여 주면 설치가 끝난 것입니다. `docker version`에서 `Server:`가 빠지면 Docker Desktop이 아직 준비 중이거나 꺼져 있습니다.
:::

### 문제 3 ⭐⭐ Docker VM이 받은 자원

`docker info`에서 `CPUs`와 `Total Memory`를 찾아, 내 PC 전체의 CPU · 메모리(작업 관리자 → 성능)와 비교해 보세요.

::: details 정답 보기
WSL2 백엔드에서는 Docker VM이 PC 메모리의 일부(기본값은 일정 비율)를 받으므로 `Total Memory`가 PC 전체 메모리보다 작게 나옵니다. 이 위키 환경에서는 `CPUs: 12`, `Total Memory: 7.612GiB`였습니다. 컨테이너 전체가 이 메모리 안에서 나눠 쓴다는 점을 기억합니다.
:::

### 문제 4 ⭐⭐ 내 PC의 엔진 정보 가리기

`docker info` 출력을 메모장에 붙이고, 외부에 공유한다고 가정해 가려야 할 줄을 표시해 보세요.

::: details 정답 보기
`ID`, `Name`(PC 이름이 들어가는 경우), `HTTP Proxy`/`HTTPS Proxy`(회사 프록시 주소), `Insecure Registries`·`Registry Mirrors`(사내 레지스트리 주소), 경로에 사용자 이름이 든 줄(`C:\Users\실제이름\...`)이 대상입니다. 버전 숫자, 스토리지 드라이버, cgroup 버전처럼 문제 해결에 필요한 정보는 남겨 둡니다.
:::

### 문제 5 ⭐⭐⭐ Linux 설치 절차 읽기

Docker 공식 문서의 "Install Docker Engine on Ubuntu" 페이지를 열어, 이 레슨의 Linux 흐름도 여섯 단계가 문서의 어느 부분에 해당하는지 짝지어 보세요.

::: details 정답 보기
대략 이렇게 짝지어집니다. "Uninstall old versions"(기존 패키지 제거) → "Set up Docker's apt repository"(공식 저장소와 GPG 키 등록) → "Install the Docker packages"(docker-ce 등 설치) → 서비스 시작(배포판에 따라 설치하면서 자동 시작) → "Verify that the installation is successful"(hello-world) → "Linux post-installation steps"(docker 그룹). 문서 구성은 바뀔 수 있으므로 제목이 조금 달라도 흐름이 맞으면 됩니다.
:::

## 확인 퀴즈

1. Windows에서 Docker Desktop보다 먼저 준비해야 하는 것은 무엇인가요?
2. 설치가 끝났는지 확인할 때 `docker version`에서 무엇을 봐야 하나요?
3. WSL2 백엔드에서 Docker VM의 메모리는 어디서 정해지나요?
4. Linux에서 사용자를 `docker` 그룹에 넣을 때 주의할 점은 무엇인가요?
5. 회사 PC에 Docker Desktop을 설치하기 전에 확인할 것 두 가지는 무엇인가요?

::: details 정답 보기
1. CPU 가상화 켜기와 WSL2 설치(`wsl --install`)입니다.
2. `Client:`와 `Server:`가 모두 나오는지 봅니다. `Server:`가 있어야 엔진이 응답하는 것입니다.
3. WSL 설정(사용자 폴더의 `.wslconfig`)이 정합니다. 설정하지 않으면 기본값(PC 메모리의 일정 비율)을 씁니다.
4. `docker` 그룹은 사실상 root 권한과 같으므로 꼭 필요한 사용자만 넣습니다.
5. Docker Desktop 라이선스(회사 조건에 따라 유료 구독 필요 여부)와 회사의 설치 · 보안 정책입니다. 둘 다 담당 부서에 확인합니다.
:::

## 정리

- Windows는 **가상화 확인 → `wsl --install` → 다시 시작 → Docker Desktop 설치(WSL 2 사용) → 실행** 순서입니다.
- 설치 확인은 `wsl --version`, `wsl -l -v`, `docker version`(Client와 Server 모두), `docker compose version`, `docker buildx version`.
- macOS는 칩(Apple Silicon/Intel)에 맞는 Docker Desktop, Linux는 공식 저장소에서 Docker Engine을 설치합니다.
- `docker info`로 엔진이 받은 CPU · 메모리를 보고, 공유할 때는 ID · 프록시 · 경로를 가립니다.
- 회사 PC는 **라이선스와 설치 정책을 담당 부서에 먼저 확인**합니다.

## 다음 단계

[첫 컨테이너: docker run hello-world 해부](./05-hello-world)에서 설치한 Docker로 첫 컨테이너를 실행하고, 그 뒤에서 일어난 일을 한 단계씩 따라갑니다.
