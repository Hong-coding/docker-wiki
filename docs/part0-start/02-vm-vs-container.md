---
title: 가상 머신과 컨테이너의 차이
---

# 가상 머신과 컨테이너의 차이

<LessonMeta level="입문" :minutes="30" prev="컨테이너가 프로그램과 실행 환경을 이미지 한 상자에 담아 '내 PC에서는 되는데' 문제를 줄인다는 것을 배웠습니다." />

## 이번에 배울 것

- 가상 머신(VM)이 무엇이고, 하이퍼바이저와 게스트 OS가 어떤 역할을 하는지
- 컨테이너가 **호스트 커널을 같이 쓴다**는 말의 뜻
- 컨테이너를 만드는 두 가지 Linux 기능: **네임스페이스**(보이는 것 나누기)와 **cgroup**(쓰는 양 제한하기)
- 가상 머신과 컨테이너의 크기 · 시작 시간 · 격리 수준 비교
- Windows와 macOS에서 Linux 컨테이너가 도는 이유(작은 Linux VM)
- 둘 중 무엇을 언제 쓰는지, 그리고 둘을 함께 쓰는 실무 모습

## 먼저 알아 둘 것

[컨테이너가 왜 필요한가](./01-why-containers)에서 배운 이미지 · 컨테이너라는 낱말을 씁니다. 이 레슨의 명령은 설치 후 직접 쳐 볼 수 있지만, 지금은 출력을 읽기만 해도 괜찮습니다.

새로 나오는 낱말입니다.

| 용어 | 뜻 |
|---|---|
| 호스트(host) | 컨테이너나 가상 머신을 **실어 나르는 쪽** 컴퓨터. 내 PC나 서버 |
| 커널(kernel) | 운영체제의 핵심. CPU · 메모리 · 디스크 · 네트워크를 직접 다루고, 프로그램끼리 자원을 나눠 주는 관리자 |
| 프로세스(process) | 실행 중인 프로그램 하나. 작업 관리자에 보이는 항목 하나하나 |

## 비유로 이해하기

한빛 카페가 새 지점을 여러 개 내려고 합니다. 방법이 두 가지 있습니다.

**가상 머신은 단독 건물입니다.** 지점마다 땅 위에 건물을 하나씩 짓습니다. 건물마다 자기 전기 설비, 수도관, 보일러, 경비실이 있습니다. 옆 건물에 불이 나도 우리 건물은 안전합니다. 대신 짓는 데 오래 걸리고, 건물마다 설비를 따로 갖추느라 땅과 돈이 많이 듭니다.

**컨테이너는 공유 오피스의 칸막이 방입니다.** 큰 건물 하나(호스트) 안에 방을 여러 개 나눕니다. 전기 · 수도 · 보일러 · 경비(커널)는 건물 것을 같이 씁니다. 방마다 문과 벽(네임스페이스)이 있어서 옆 방이 보이지 않고, 관리실이 방마다 전기 사용량 한도(cgroup)를 걸어 둡니다. 방 하나 꾸미는 데 몇 초면 되고 공간도 적게 듭니다. 대신 건물 설비에 문제가 생기면 모든 방이 영향을 받습니다.

| 비유 | 가상 머신 | 컨테이너 |
|---|---|---|
| 단위 | 단독 건물 | 칸막이 방 |
| 설비(커널) | 건물마다 따로 | 건물 하나를 같이 씀 |
| 짓는 시간 | 수십 초~수 분 | 1~2초 |
| 공간(용량) | 수 GB | 수 MB~수백 MB |
| 옆집 사고의 영향 | 거의 없음 | 건물 설비 문제는 함께 영향 |

## 개념 설명

### 가상 머신: 컴퓨터 안에 컴퓨터를 하나 더

**가상 머신(VM, Virtual Machine)** 은 소프트웨어로 흉내 낸 컴퓨터입니다. CPU · 메모리 · 디스크 · 네트워크 카드를 흉내 내고, 그 위에 운영체제를 **통째로** 하나 더 설치합니다.

- **하이퍼바이저(hypervisor)**: 진짜 하드웨어를 여러 가상 머신에 나눠 주는 관리 프로그램입니다. Windows의 Hyper-V, VMware, VirtualBox, Linux의 KVM이 대표적입니다.
- **게스트 OS(guest OS)**: 가상 머신 안에 설치한 운영체제입니다. 자기만의 커널을 가집니다. 반대로 진짜 컴퓨터의 운영체제는 **호스트 OS**라고 부릅니다.

```mermaid
flowchart TD
  subgraph vm1["가상 머신 1"]
    a1["앱 A"] --> l1["라이브러리"] --> g1["게스트 OS<br/>커널 포함"]
  end
  subgraph vm2["가상 머신 2"]
    a2["앱 B"] --> l2["라이브러리"] --> g2["게스트 OS<br/>커널 포함"]
  end
  g1 --> hv["하이퍼바이저"]
  g2 --> hv
  hv --> hw["하드웨어<br/>CPU · 메모리 · 디스크"]
```

그림을 아래에서 위로 읽습니다. 하드웨어 위에 하이퍼바이저가 있고, 하이퍼바이저가 가상 하드웨어를 만들어 가상 머신마다 나눠 줍니다. 가상 머신마다 **게스트 OS가 통째로** 들어 있고, 그 위에 라이브러리와 앱이 올라갑니다. 앱 두 개를 띄우려고 운영체제를 두 벌 띄운 셈입니다.

가상 머신의 특징은 이렇습니다.

- 게스트 OS가 자기 커널을 가지므로, Windows 위에서 Linux를, Linux 위에서 Windows를 돌릴 수 있습니다.
- 격리가 강합니다. 한 가상 머신이 망가져도 다른 가상 머신은 거의 영향을 받지 않습니다.
- 운영체제를 통째로 부팅하므로 시작에 수십 초~수 분이 걸립니다.
- 운영체제 한 벌이 수 GB이고, 켜 두기만 해도 메모리를 수백 MB~수 GB 차지합니다.

### 컨테이너: 커널은 같이, 칸막이만 따로

컨테이너에는 게스트 OS의 커널이 없습니다. **호스트의 커널을 같이 쓰고**, 커널이 제공하는 격리 기능으로 프로세스마다 칸막이를 칠 뿐입니다.

```mermaid
flowchart TD
  subgraph c1["컨테이너 1"]
    b1["앱 A"] --> m1["라이브러리 · 배포판 파일<br/>Alpine"]
  end
  subgraph c2["컨테이너 2"]
    b2["앱 B"] --> m2["라이브러리 · 배포판 파일<br/>Debian"]
  end
  m1 --> eng["컨테이너 엔진<br/>Docker"]
  m2 --> eng
  eng --> k["호스트 OS의 Linux 커널<br/>네임스페이스 · cgroup"]
  k --> hw2["하드웨어"]
```

이 그림에는 "게스트 OS" 칸이 없습니다. 컨테이너 안에는 앱과 라이브러리, 그리고 배포판의 **사용자 영역 파일**(셸, 패키지 관리자, 설정 파일 같은 것)만 들어 있습니다. 모든 컨테이너는 아래의 **같은 Linux 커널** 하나를 씁니다. 컨테이너 엔진(Docker)은 커널의 기능을 불러 칸막이를 만들어 주는 역할을 합니다.

::: tip "Alpine 컨테이너", "Debian 컨테이너"라는 말
[앞 레슨](./01-why-containers)에서 한 PC에 Alpine 상자와 Debian 상자가 함께 있었습니다. 이것은 Alpine **커널**과 Debian **커널**이 따로 있다는 뜻이 아닙니다. 커널은 하나이고, 상자 안의 **파일**(셸, 라이브러리, 패키지 관리자)만 Alpine 것과 Debian 것으로 다릅니다.
:::

### 확인: 컨테이너들은 정말 커널을 같이 쓰나

배포판이 다른 두 이미지에서 커널 버전을 물어봅니다. `uname -r`은 지금 돌고 있는 커널의 버전을 출력하는 Linux 명령입니다.

```bash
docker run --rm alpine:3.20 uname -r
docker run --rm postgres:15 uname -r
```

```text
5.15.153.1-microsoft-standard-WSL2
5.15.153.1-microsoft-standard-WSL2
```

- Alpine 상자와 Debian 상자(`postgres:15`는 Debian 기반)가 **똑같은 커널 버전**을 보고합니다. 커널을 같이 쓴다는 증거입니다.
- 커널 이름의 `microsoft-standard-WSL2`가 눈에 띕니다. 이 PC는 Windows이므로 Linux 커널이 없습니다. Docker Desktop이 **WSL2라는 작은 Linux 가상 머신**을 띄우고, 그 안의 커널을 컨테이너들이 같이 쓰고 있습니다. 아래 "Windows와 macOS에서는"에서 다시 설명합니다.
- 숫자는 Docker Desktop과 WSL 버전에 따라 다르게 나옵니다.

### 네임스페이스: 보이는 것을 나눈다

**네임스페이스(namespace)** 는 Linux 커널이 "이 프로세스에게는 세상을 이만큼만 보여 준다"고 칸막이를 치는 기능입니다. 공유 오피스의 문과 벽에 해당합니다. 종류가 여러 개 있고, Docker는 컨테이너마다 이것들을 새로 만들어 줍니다.

| 네임스페이스 | 나누는 것 | 컨테이너에서 보이는 모습 |
|---|---|---|
| PID | 프로세스 번호 | 컨테이너 안의 첫 프로세스가 1번. 다른 컨테이너·호스트의 프로세스는 안 보임 |
| NET | 네트워크 | 컨테이너마다 자기 IP 주소와 포트 |
| MNT | 파일 시스템 마운트 | 컨테이너마다 자기 루트(`/`) 파일 시스템 |
| UTS | 호스트 이름 | 컨테이너마다 자기 호스트 이름 |
| IPC | 프로세스 간 통신 | 공유 메모리 등이 컨테이너끼리 섞이지 않음 |
| USER | 사용자 번호 | 컨테이너 안의 root를 밖의 일반 사용자에 대응(기본으로 켜져 있지는 않음) |

컨테이너 안에서 프로세스 목록과 호스트 이름을 봅니다.

```bash
docker run --rm alpine:3.20 sh -c "ps; hostname"
```

```text
PID   USER     TIME  COMMAND
    1 root      0:01 sh -c ps; hostname
    7 root      0:00 ps
7ce87457c7db
```

- `ps`(프로세스 목록)에 프로세스가 **두 개**뿐입니다. 이 PC에는 수백 개의 프로세스가 돌고 있지만, PID 네임스페이스 덕분에 컨테이너 안에서는 자기 것만 보입니다.
- 컨테이너에서 처음 실행한 `sh`가 **1번(PID 1)** 입니다. 일반 Linux에서 1번은 시스템을 처음 시작하는 init 프로세스의 자리인데, 컨테이너에서는 내 프로그램이 그 자리를 차지합니다. 이 사실은 [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)에서 중요해집니다.
- `hostname`의 결과 `7ce87457c7db`는 컨테이너 ID의 앞 12자리입니다. UTS 네임스페이스로 컨테이너마다 자기 호스트 이름을 가집니다. 실행할 때마다 달라집니다.

::: info Git Bash에서는 따옴표 안 명령을 그대로 씁니다
위 명령은 PowerShell과 Git Bash에서 똑같이 동작합니다. 다만 Git Bash에서 `/`로 시작하는 경로를 인자로 넘길 때는 [앞 레슨](./01-why-containers)의 `MSYS_NO_PATHCONV=1` 안내를 참고합니다.
:::

### cgroup: 쓰는 양을 제한한다

**cgroup(control group, 컨트롤 그룹)** 은 프로세스 묶음이 CPU · 메모리 · 디스크 입출력을 **얼마나 쓸 수 있는지** 제한하고 측정하는 Linux 커널 기능입니다. 공유 오피스의 방별 전기 사용량 한도에 해당합니다.

`--memory 256m` 옵션으로 메모리 한도를 걸고, 컨테이너 안에서 커널이 기록한 한도를 읽어 봅니다.

```bash
docker run --rm --memory 256m alpine:3.20 cat /sys/fs/cgroup/memory/memory.limit_in_bytes
docker run --rm alpine:3.20 cat /sys/fs/cgroup/memory/memory.limit_in_bytes
```

```text
268435456
9223372036854771712
```

- 첫 줄 `268435456`은 바이트 단위로 256MB(256 × 1024 × 1024)입니다. Docker가 `--memory` 값을 cgroup에 적어 넣었고, 커널이 이 한도를 지킵니다. 한도를 넘게 쓰면 커널이 컨테이너의 프로세스를 강제로 끝냅니다(OOM Kill). [리소스 제한](../part6-operations/02-resource-limits)에서 자세히 다룹니다.
- 둘째 줄의 아주 큰 숫자는 "사실상 제한 없음"이라는 뜻입니다. 한도를 걸지 않으면 컨테이너는 호스트(여기서는 WSL2 VM)의 메모리를 다른 프로세스와 경쟁하며 씁니다.
- 이 경로(`/sys/fs/cgroup/memory/...`)는 **cgroup v1** 의 경로입니다. 이 위키의 실습 환경은 `docker info`의 `Cgroup Version: 1`입니다. 최신 Linux 배포판은 cgroup v2를 쓰고, 그때는 `/sys/fs/cgroup/memory.max` 파일에 한도가 들어 있습니다. 경로가 달라 `No such file or directory`가 나오면 이 차이 때문입니다.

네임스페이스와 cgroup을 합치면 이렇게 됩니다.

```mermaid
flowchart LR
  p["프로세스<br/>내 앱"] --> ns["네임스페이스<br/>무엇이 보이나"]
  p --> cg["cgroup<br/>얼마나 쓰나"]
  ns --> k["호스트 Linux 커널"]
  cg --> k
  k --> c["= 컨테이너"]
```

컨테이너는 특별한 물건이 아니라, **네임스페이스로 시야를 가리고 cgroup으로 사용량을 묶은 평범한 Linux 프로세스**입니다. 여기에 이미지(상자 속 파일)를 루트 파일 시스템으로 붙여 준 것이 Docker 컨테이너입니다.

### 시작 시간과 크기 비교

컨테이너 하나를 만들고, 명령을 실행하고, 지우는 데 걸리는 시간을 재 봅니다. bash의 `time`을 씁니다(PowerShell에서는 `Measure-Command { docker run --rm alpine:3.20 echo hello }`).

```bash
time docker run --rm alpine:3.20 echo hello
```

```text
hello

real	0m2.069s
user	0m0.061s
sys	0m0.310s
```

- `real`이 실제로 걸린 시간입니다. 컨테이너 생성 · 실행 · 삭제까지 약 2초였습니다. 운영체제를 부팅하지 않고 프로세스 하나를 칸막이 안에서 띄울 뿐이기 때문입니다. PC 성능과 상태에 따라 1초 안팎에서 몇 초까지 다릅니다.
- 같은 일을 가상 머신으로 하려면 게스트 OS 부팅부터 해야 하므로 보통 수십 초 이상 걸립니다.

이미지 크기도 봅니다.

```bash
docker images alpine:3.20
```

```text
REPOSITORY   TAG       IMAGE ID       CREATED        SIZE
alpine       3.20      bf8527eb54c3   7 months ago   7.81MB
```

Alpine Linux의 사용자 영역 파일 전체가 **약 8MB**입니다. 커널이 빠져 있고, 꼭 필요한 파일만 담았기 때문입니다. 가상 머신용 Linux 설치 이미지는 보통 수백 MB~수 GB입니다. `IMAGE ID`와 `CREATED`는 받은 시점에 따라 다릅니다.

### 한눈에 비교

| 항목 | 가상 머신 | 컨테이너 |
|---|---|---|
| 격리 방법 | 하이퍼바이저가 하드웨어를 흉내 냄 | 커널의 네임스페이스 · cgroup |
| 운영체제 | 게스트 OS(커널 포함)를 통째로 | 호스트 커널 공유, 사용자 영역 파일만 |
| 크기 | 수 GB | 수 MB~수백 MB |
| 시작 시간 | 수십 초~수 분 | 1초 안팎 |
| 한 대에 띄우는 개수 | 수 개~수십 개 | 수십~수백 개 |
| 다른 OS 실행 | 가능(Linux 위 Windows 등) | 호스트 커널과 같은 종류만(Linux 컨테이너는 Linux 커널 필요) |
| 격리 강도 | 강함 | 상대적으로 약함(커널 공유) |
| 주 용도 | 서버 한 대를 여러 대로 나누기, 다른 OS 돌리기 | 앱 하나를 환경째 포장해 옮기기 |

### Windows와 macOS에서는: 결국 작은 Linux VM

Linux 컨테이너는 Linux 커널이 필요합니다. 그런데 Windows와 macOS에는 Linux 커널이 없습니다. 그래서 Docker Desktop은 **가상 머신과 컨테이너를 함께** 씁니다.

```mermaid
flowchart TD
  subgraph win["Windows 11 PC"]
    cli["docker 명령<br/>PowerShell · Git Bash"]
    subgraph wsl["WSL2 가상 머신 · Linux 커널"]
      eng["Docker 엔진"]
      ca["컨테이너 A"]
      cb["컨테이너 B"]
    end
  end
  cli -->|"명령 전달"| eng
  eng --> ca
  eng --> cb
```

- Windows에서는 **WSL2**(Windows Subsystem for Linux 2, Windows가 제공하는 가벼운 Linux 가상 머신)가 진짜 Linux 커널을 돌립니다. Docker 엔진과 컨테이너는 모두 그 안에 있습니다.
- 우리가 PowerShell에서 치는 `docker` 명령은 Windows 쪽에서 돌고, 명령을 WSL2 안의 엔진에 전달합니다.
- macOS의 Docker Desktop도 비슷하게 내장된 Linux 가상 머신 안에서 엔진을 돌립니다.
- Linux 서버에서는 가상 머신 없이 호스트 커널 위에서 바로 돕니다. 그래서 운영 서버는 대부분 Linux입니다.

이 구조는 [Docker 구성](./03-docker-architecture)에서 더 자세히 그리고, [설치하기](./04-install)에서 직접 설치합니다.

::: info Windows 컨테이너
Windows 커널을 쓰는 "Windows 컨테이너"도 따로 있습니다. Docker Desktop에서 모드를 바꿔 쓰는데, 이 위키는 실무에서 대부분을 차지하는 **Linux 컨테이너**만 다룹니다.
:::

### 실무에서는 둘을 함께 쓴다

가상 머신과 컨테이너는 경쟁 관계라기보다 층이 다릅니다. 클라우드에서 서버를 빌리면 그 서버 자체가 보통 가상 머신이고, 그 위에 Docker를 설치해 컨테이너를 여러 개 띄웁니다.

| 상황 | 고르는 것 |
|---|---|
| 앱을 환경째 포장해 여러 서버에 똑같이 배포 | 컨테이너 |
| 개발 PC에서 DB · 메시지 큐를 잠깐 띄웠다 지우기 | 컨테이너 |
| 다른 운영체제(예: Linux PC에서 Windows 프로그램)가 필요 | 가상 머신 |
| 서로 믿을 수 없는 고객의 코드를 강하게 분리 | 가상 머신(또는 가상 머신 + 컨테이너) |
| 커널 설정 · 커널 모듈을 바꿔야 하는 실험 | 가상 머신 |

## 자주 하는 실수

### 1. cgroup 경로가 없다는 오류

```text
cat: can't open '/sys/fs/cgroup/memory/memory.limit_in_bytes': No such file or directory
```

- **원인**: 호스트가 cgroup v2를 쓰고 있습니다. cgroup v1과 v2는 파일 경로와 이름이 다릅니다. (이 위키의 실습 환경은 cgroup v1이라 이 오류가 나지 않았습니다. 이 메시지는 v2 환경에서 v1 경로를 읽을 때의 형태입니다.)
- **해결**: `docker info`에서 `Cgroup Version:` 줄을 확인합니다. v2라면 `cat /sys/fs/cgroup/memory.max`를 읽습니다. 값이 `268435456`처럼 나오면 한도가 걸린 것이고, `max`면 제한이 없는 것입니다.

### 2. Git Bash에서 컨테이너 안 경로가 Windows 경로로 바뀐다

```text
cat: can't open 'C:/Program Files/Git/sys/fs/cgroup/memory/memory.limit_in_bytes': No such file or directory
```

- **원인**: Git Bash(MSYS)가 `/`로 시작하는 인자를 Windows 경로로 자동 변환했습니다. 컨테이너에는 `C:/Program Files/Git/...` 같은 경로가 없습니다.
- **해결**: `MSYS_NO_PATHCONV=1 docker run ...`처럼 변환을 끄고 실행하거나, PowerShell에서 실행합니다.

### 3. "컨테이너니까 완전히 안전하다"고 믿는다

```text
docker run --privileged ...
```

- **원인**: 컨테이너는 커널을 공유하므로 가상 머신보다 격리가 약합니다. 특히 `--privileged`(모든 권한 허용) 옵션을 주면 컨테이너 안에서 호스트 장치에 거의 그대로 접근할 수 있습니다.
- **해결**: 출처를 모르는 이미지를 함부로 실행하지 않고, `--privileged`는 이유를 알 때만 씁니다. [컨테이너 보안의 기본](../part7-security/01-security-basics)에서 다룹니다.

### 4. 컨테이너 안에서 `uname -r`을 보고 "Alpine 커널"이라고 오해한다

```text
5.15.153.1-microsoft-standard-WSL2
```

- **원인**: 컨테이너 안에서 보이는 커널은 상자 안의 것이 아니라 호스트(여기서는 WSL2 VM)의 커널입니다.
- **해결**: 배포판은 `/etc/os-release`로, 커널은 `uname -r`로 따로 확인합니다. 커널 버전에 기대는 프로그램은 개발 PC와 운영 서버의 커널이 다를 수 있다는 점을 기억합니다.

## 직접 해 보기

[설치하기](./04-install)를 마친 뒤 풀어 봅니다. 모든 명령에 `--rm`을 붙여 실행 후 컨테이너가 남지 않게 합니다.

### 문제 1 ⭐ 커널 같이 쓰기 확인

`alpine:3.20`과 `busybox:1.36` 두 이미지에서 `uname -r`을 실행해, 두 컨테이너가 같은 커널을 쓰는지 확인해 보세요.

::: details 정답 보기
```bash
docker run --rm alpine:3.20 uname -r
docker run --rm busybox:1.36 uname -r
```

두 줄이 똑같이 나옵니다. 이 위키 환경에서는 `5.15.153.1-microsoft-standard-WSL2`였습니다. `busybox:1.36`이 없으면 처음 실행할 때 이미지를 받는 출력이 먼저 나옵니다.
:::

### 문제 2 ⭐ 내 컨테이너의 호스트 이름

`docker run --rm alpine:3.20 hostname`을 두 번 실행해 보세요. 결과가 같나요, 다르나요? 왜 그럴까요?

::: details 정답 보기
매번 다릅니다. 컨테이너마다 새 UTS 네임스페이스가 만들어지고, Docker가 컨테이너 ID 앞 12자리를 호스트 이름으로 붙이기 때문입니다. `--hostname hanbit-cafe` 옵션을 주면 원하는 이름으로 정할 수 있습니다.
:::

### 문제 3 ⭐⭐ 메모리 한도 읽기

`--memory 128m`으로 실행한 컨테이너 안에서 메모리 한도를 읽고, 바이트 숫자가 128MB와 맞는지 계산해 보세요.

::: details 정답 보기
```bash
docker run --rm --memory 128m alpine:3.20 cat /sys/fs/cgroup/memory/memory.limit_in_bytes
```

`134217728`이 나옵니다. 128 × 1024 × 1024 = 134,217,728이므로 맞습니다. cgroup v2 환경이면 경로를 `/sys/fs/cgroup/memory.max`로 바꿉니다.
:::

### 문제 4 ⭐⭐ 프로세스 목록 비교

PowerShell에서 `Get-Process | Measure-Object`로 Windows의 프로세스 수를 세고, `docker run --rm alpine:3.20 ps`의 줄 수와 비교해 보세요. 이 차이를 만드는 것은 어떤 기능인가요?

::: details 정답 보기
Windows에는 보통 수백 개의 프로세스가 있지만 컨테이너 안의 `ps`는 `ps` 자신 하나(제목 줄 포함 두 줄)만 보여 줍니다. PID 네임스페이스가 컨테이너 밖의 프로세스를 보이지 않게 가렸기 때문입니다. 정확한 숫자는 PC마다 다릅니다.
:::

### 문제 5 ⭐⭐⭐ 시작 시간 재기

`alpine:3.20`과 `postgres:15-alpine`으로 각각 `echo hello`를 실행하며 시간을 재 보세요. 이미지 크기는 30배 넘게 차이 나는데 시간도 30배 차이가 날까요?

:::: details 정답 보기
::: code-group

```bash [bash]
time docker run --rm alpine:3.20 echo hello
time docker run --rm postgres:15-alpine echo hello
```

```powershell [PowerShell]
Measure-Command { docker run --rm alpine:3.20 echo hello }
Measure-Command { docker run --rm postgres:15-alpine echo hello }
```

:::

이미지를 이미 받아 두었다면 두 시간은 거의 비슷합니다. 컨테이너를 시작할 때 이미지 파일을 복사하지 않고, 읽기 전용 레이어 위에 얇은 쓰기 층만 붙이기 때문입니다([컨테이너 안의 데이터는 왜 사라지나](../part3-data/01-container-storage) 참고). 다만 PostgreSQL 서버 자체를 실행하면 DB 초기화 시간이 더해집니다. 여기서는 `echo`만 실행했으므로 그 시간이 없습니다.
::::

## 확인 퀴즈

1. 가상 머신에는 있고 컨테이너에는 없는 것은 무엇인가요?
2. 네임스페이스와 cgroup은 각각 무엇을 하나요? 한 문장씩 답해 보세요.
3. Windows PC에서 Linux 컨테이너가 돌 수 있는 이유는 무엇인가요?
4. 컨테이너 안에서 첫 번째로 실행한 프로그램의 PID는 몇 번인가요?
5. 서로 믿을 수 없는 여러 고객의 코드를 한 서버에서 돌려야 한다면, 컨테이너만으로 충분할까요?

::: details 정답 보기
1. 게스트 OS(자기 커널)입니다. 컨테이너는 호스트 커널을 같이 씁니다.
2. 네임스페이스는 프로세스에게 보이는 범위(프로세스 · 네트워크 · 파일 시스템 · 호스트 이름 등)를 나눕니다. cgroup은 프로세스 묶음이 쓰는 CPU · 메모리 등의 양을 제한하고 측정합니다.
3. Docker Desktop이 WSL2라는 Linux 가상 머신을 띄우고, 그 안의 Linux 커널 위에서 Docker 엔진과 컨테이너를 돌리기 때문입니다.
4. 1번입니다(PID 네임스페이스).
5. 충분하지 않을 수 있습니다. 컨테이너는 커널을 공유하므로 가상 머신보다 격리가 약합니다. 이런 경우에는 고객마다 가상 머신을 나누거나, 가상 머신 위에 컨테이너를 올리는 식으로 함께 씁니다.
:::

## 정리

- 가상 머신은 하이퍼바이저 위에 **게스트 OS를 통째로** 올리고, 컨테이너는 **호스트 커널을 같이 쓰며** 칸막이만 칩니다.
- 칸막이의 정체는 Linux 커널의 **네임스페이스**(보이는 것 나누기)와 **cgroup**(쓰는 양 제한)입니다.
- 그래서 컨테이너는 작고(수 MB) 빠르지만(1초 안팎), 격리는 가상 머신보다 약합니다.
- Windows · macOS의 Docker Desktop은 작은 **Linux VM(WSL2 등)** 안에서 엔진과 컨테이너를 돌립니다.
- 실무에서는 가상 머신(서버) 위에 컨테이너(앱)를 올려 둘을 함께 씁니다.

## 다음 단계

[Docker 구성: 엔진 · CLI · Desktop · 레지스트리](./03-docker-architecture)에서 `docker` 명령 한 줄이 어떤 프로그램들을 거쳐 컨테이너가 되는지 따라갑니다.
