---
title: '리소스 제한: 메모리 · CPU · OOM'
---

# 리소스 제한: 메모리 · CPU · OOM

<LessonMeta level="고급" :minutes="45" prev="로그 드라이버(json-file · local · none)와 max-size · max-file 로그 회전, daemon.json의 로그 기본값을 배웠습니다." />

## 이번에 배울 것

- 한도를 걸지 않은 컨테이너가 호스트 전체를 위험하게 만드는 이유
- 메모리 한도 `--memory`와 스왑 한도 `--memory-swap`의 관계
- 한도를 넘었을 때의 **OOM Kill**을 작은 한도(32MB)로 직접 재현하고 `OOMKilled`, 종료 코드 137 확인하기
- CPU 한도 `--cpus`(그리고 `--cpu-shares`, `--cpuset-cpus`)
- 프로세스 개수 한도 `--pids-limit`으로 포크 폭탄 막기
- `docker stats`로 사용량 보기, `docker update`로 실행 중에 한도 바꾸기
- 컨테이너 안의 `free`가 한도를 모르는 문제와 JVM 같은 런타임의 주의점

## 먼저 알아 둘 것

- `docker inspect`, `docker stats`를 한 번 써 봤으면 좋습니다([들여다보기](../part1-container/03-logs-exec-inspect)).
- 이 위키 환경은 Docker Desktop이 가상 머신에 **약 7.6GiB** 메모리와 **CPU 12개**를 준 상태입니다. 숫자는 PC와 Desktop 설정마다 다릅니다.
- 실습 이름은 `dw-d-`로 시작합니다. OOM 실습은 반드시 **작은 한도 안에서만** 합니다. 한도 없이 메모리를 먹는 명령을 실행하면 Docker Desktop 전체가 멈출 수 있습니다.

## 비유로 이해하기

한 건물(호스트)에 여러 가게(컨테이너)가 **전기와 수도를 함께** 씁니다.

- 한도를 걸지 않으면 한 가게가 대형 냉동고를 수십 대 돌려 건물 전체 전기를 다 써 버릴 수 있습니다. 그러면 옆 가게까지 정전이 됩니다.
- **메모리 한도**는 가게마다 단 **차단기**입니다. 정해진 양을 넘게 쓰면 그 가게의 차단기만 내려갑니다(OOM Kill). 건물 전체는 무사합니다.
- **CPU 한도**는 수도꼭지의 **최대 유량**입니다. 넘었다고 물을 끊지는 않고, 더 세게 나오지 않을 뿐입니다(느려짐).
- **PID 한도**는 가게에 들일 수 있는 **최대 직원 수**입니다. 누가 직원을 끝없이 뽑으려 해도 정원에서 멈춥니다.

## 개념 설명

### 한도가 없으면

아무 옵션 없이 컨테이너를 띄우고 `docker stats`로 봅니다.

```bash
docker run -d --name dw-d-free alpine:3.20 sleep 60
docker stats --no-stream --format "{{.Name}} {{.MemUsage}}" dw-d-free
docker rm -f dw-d-free
```

```text
dw-d-free 316KiB / 7.612GiB
```

`/` 뒤의 `7.612GiB`가 이 컨테이너의 메모리 한도입니다. 한도를 안 걸면 **Docker 엔진이 쓸 수 있는 메모리 전부**가 한도입니다. 메모리 누수가 있는 앱 하나가 이것을 다 먹으면, Linux 커널이 메모리를 되찾으려고 **아무 프로세스나**(다른 컨테이너, DB, 심하면 Docker 엔진까지) 강제 종료합니다.

```mermaid
flowchart TD
  subgraph host["호스트 메모리 (약 7.6GiB)"]
    a["한빛 카페 웹<br/>한도 없음 · 누수"]
    b["바다 서점 DB<br/>한도 없음"]
    c["Docker 엔진"]
  end
  a -->|"메모리를 다 먹음"| oom["커널 OOM Killer 발동"]
  oom -->|"엉뚱한 프로세스를 죽일 수 있음"| b
  oom --> c
```

그림처럼 한도가 없으면 문제를 일으킨 컨테이너가 아니라 엉뚱한 DB나 엔진이 희생될 수 있습니다. 컨테이너마다 한도를 걸면 문제를 일으킨 컨테이너 **안에서만** 정리가 끝납니다.

이 제한은 Linux 커널의 **cgroup**(control group, 프로세스 묶음별로 자원 사용량을 재고 제한하는 기능)이 해 줍니다. Docker는 컨테이너마다 cgroup을 하나씩 만들고, `--memory` 같은 옵션을 cgroup 설정값으로 넣습니다.

### 메모리 한도: --memory와 --memory-swap

| 옵션 | 뜻 |
|---|---|
| `--memory 256m` (`-m`) | 컨테이너가 쓸 수 있는 메모리(RAM) 최대치. 최소 6MB |
| `--memory-swap 256m` | 메모리 + 스왑을 **합친** 최대치. `--memory`와 같게 주면 스왑을 쓰지 않습니다 |
| `--memory-swap -1` | 스왑 무제한(호스트 스왑이 허락하는 만큼) |
| `--memory-reservation 128m` | 부드러운 한도. 호스트 메모리가 모자랄 때 이 값까지 줄이도록 압박합니다 |
| `--oom-kill-disable` | OOM Kill을 끕니다. **메모리 한도 없이 쓰면 호스트 전체가 멈출 수 있어 쓰지 않습니다** |

`--memory-swap`을 따로 주지 않으면 공식 문서 기준 **`--memory`의 2배**가 됩니다(곧 스왑을 `--memory`만큼 더 쓸 수 있음). 스왑은 디스크를 메모리처럼 쓰는 것이라 아주 느리므로, 운영에서는 `--memory`와 `--memory-swap`을 같게 주어 "한도를 넘으면 느려지지 말고 바로 알 수 있게" 하는 경우가 많습니다.

```mermaid
flowchart LR
  m["--memory 256m<br/>RAM 256MB"] --> s1["--memory-swap 미지정<br/>RAM 256 + 스왑 256"]
  m --> s2["--memory-swap 256m<br/>RAM 256 + 스왑 0"]
  m --> s3["--memory-swap 512m<br/>RAM 256 + 스왑 256"]
  m --> s4["--memory-swap -1<br/>RAM 256 + 스왑 무제한"]
```

`--memory-swap`은 "스왑의 양"이 아니라 "메모리와 스왑의 합"이라는 점이 헷갈리기 쉽습니다. 위 그림처럼 `--memory`와 같게 주면 스왑이 0이 됩니다.

잘못된 조합은 실행 전에 거절됩니다.

```bash
docker run --rm --memory 64m --memory-swap 32m alpine:3.20 true
docker run --rm --memory 4m alpine:3.20 true
```

```text
docker: Error response from daemon: Minimum memoryswap limit should be larger than memory limit, see usage.
See 'docker run --help'.
docker: Error response from daemon: Minimum memory limit allowed is 6MB.
See 'docker run --help'.
```

### OOM Kill 재현 (작은 한도 안에서만)

메모리 32MB, 스왑 없음으로 한도를 걸고, 메모리를 계속 먹는 명령을 실행합니다. `tail /dev/zero`는 끝없는 0 바이트에서 "마지막 줄"을 찾으려고 줄바꿈 없는 데이터를 메모리에 계속 쌓습니다.

::: danger 반드시 한도를 걸고 실행합니다
아래 명령에서 `--memory 32m --memory-swap 32m`을 빼면 컨테이너가 Docker 가상 머신의 메모리를 다 먹어, 다른 컨테이너와 Docker Desktop 전체가 멈출 수 있습니다. 한도를 꼭 확인하고 실행합니다.
:::

```bash
docker run --name dw-d-oom --memory 32m --memory-swap 32m alpine:3.20 sh -c 'tail /dev/zero'
echo "exit=$?"
```

```text
exit=137
```

아무 메시지 없이 곧 끝나고, 종료 코드가 **137**입니다. PowerShell에서는 `echo "exit=$LASTEXITCODE"`로 봅니다. 무슨 일이 있었는지 `inspect`로 봅니다.

```bash
docker inspect dw-d-oom --format 'OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}} Mem={{.HostConfig.Memory}} Swap={{.HostConfig.MemorySwap}}'
docker ps -a --filter name=dw-d-oom --format "{{.Status}}"
```

```text
OOMKilled=true ExitCode=137 Mem=33554432 Swap=33554432
Exited (137) 1 second ago
```

- `OOMKilled=true`: 커널의 OOM Killer(Out Of Memory Killer)가 이 컨테이너의 프로세스를 강제 종료했다는 **확실한 증거**입니다.
- `ExitCode=137`: 137 = 128 + 9. 신호 9번(`SIGKILL`, 거절할 수 없는 강제 종료)으로 죽었다는 뜻입니다. `docker kill`로 죽여도 137이 나오므로, **137만 보고 OOM이라고 단정하지 말고 `OOMKilled`를 확인**합니다.
- `Mem=33554432`: 32 × 1024 × 1024 바이트 = 32MiB.

```mermaid
stateDiagram-v2
  [*] --> running: docker run
  running --> running: 메모리 사용 증가
  running --> oomkilled: 한도 32MiB 초과
  oomkilled --> exited: SIGKILL 137
  exited --> [*]: docker rm
```

컨테이너는 실행 중에 메모리를 계속 늘리다가 한도를 넘는 순간 커널이 `SIGKILL`을 보내고, 종료 코드 137로 `Exited` 상태가 됩니다. 재시작 정책(`--restart`)이 있으면 다시 시작되어 OOM과 재시작이 반복될 수 있으니, `docker ps`의 재시작 횟수와 `OOMKilled`를 함께 봅니다.

```bash
docker rm dw-d-oom
```

### CPU 한도

| 옵션 | 뜻 |
|---|---|
| `--cpus 0.5` | CPU 0.5개 분량까지만(Engine 1.13부터). 가장 많이 씀 |
| `--cpu-shares 512` | 바쁠 때의 **상대적 비중**(기본 1024). 한가할 때는 제한하지 않음 |
| `--cpuset-cpus "0,1"` | 이 CPU 번호에서만 실행 |

`--cpus`는 넘어도 죽이지 않고 **느리게** 만듭니다(스로틀링, throttling). CPU를 계속 쓰는 무한 루프로 확인합니다. 같은 컨테이너에 메모리 64MB, PID 20개 한도도 함께 겁니다.

```bash
docker run -d --name dw-d-res --memory 64m --cpus 0.5 --pids-limit 20 alpine:3.20 sh -c 'while true; do :; done'
docker stats --no-stream dw-d-res
```

```text
CONTAINER ID   NAME       CPU %     MEM USAGE / LIMIT   MEM %     NET I/O     BLOCK I/O   PIDS
f5086bd61678   dw-d-res   49.62%    336KiB / 64MiB      0.51%     516B / 0B   0B / 0B     1
```

| 칸 | 뜻 |
|---|---|
| `CPU %` | CPU 1개를 100%로 본 사용률. 무한 루프인데 **약 50%** 에서 멈춤 = `--cpus 0.5` |
| `MEM USAGE / LIMIT` | 지금 쓰는 메모리 / 한도(64MiB) |
| `MEM %` | 한도 대비 사용률 |
| `NET I/O` | 받은 / 보낸 네트워크 양 |
| `BLOCK I/O` | 디스크 읽기 / 쓰기 양 |
| `PIDS` | 컨테이너 안의 프로세스(스레드 포함) 수 |

`docker stats`의 CPU %는 CPU 개수만큼 100%를 넘을 수 있습니다. 한도 없이 CPU 4개를 다 쓰면 `400%`로 보입니다.

설정이 들어간 값을 `inspect`로 봅니다.

```bash
docker inspect dw-d-res --format 'Memory={{.HostConfig.Memory}} NanoCpus={{.HostConfig.NanoCpus}} PidsLimit={{.HostConfig.PidsLimit}}'
```

```text
Memory=67108864 NanoCpus=500000000 PidsLimit=20
```

`NanoCpus`는 CPU 1개를 10억(10^9)으로 본 값입니다. 5억 = 0.5개입니다.

가진 CPU보다 많이 달라고 하면 거절됩니다.

```bash
docker run --rm --cpus 99 alpine:3.20 true
```

```text
docker: Error response from daemon: Range of CPUs is from 0.01 to 12.00, as there are only 12 CPUs available.
```

### 실행 중에 한도 바꾸기: docker update

컨테이너를 다시 만들지 않고 한도를 바꿉니다. 메모리를 올릴 때는 `--memory-swap`도 함께 올려야 "메모리가 스왑 합계보다 크다" 오류가 나지 않습니다.

```bash
docker update --memory 128m --memory-swap 128m --cpus 0.25 dw-d-res
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.PIDs}}" dw-d-res
```

```text
dw-d-res
NAME       CPU %     MEM USAGE / LIMIT   PIDS
dw-d-res   26.43%    336KiB / 128MiB     1
```

CPU가 약 25%로 내려가고 메모리 한도가 128MiB로 올라갔습니다. `docker update`는 CPU · 메모리 · PID · 재시작 정책 같은 값을 바꿀 수 있지만, 로그 드라이버 · 포트 · 네트워크 · 볼륨은 바꿀 수 없습니다(다시 만들어야 함).

### 프로세스 개수 한도: --pids-limit

**포크 폭탄**(fork bomb)은 프로세스가 자기 복제를 끝없이 반복해 시스템의 프로세스 표를 가득 채우는 공격 · 실수입니다. `--pids-limit`은 컨테이너 안의 프로세스 수를 제한합니다. 안전하게 `sleep` 30개를 띄워 봅니다(한도 20).

```bash
docker exec dw-d-res sh -c 'for i in $(seq 1 30); do sleep 60 & done; wait'
docker stats --no-stream --format "{{.Name}} pids={{.PIDs}}" dw-d-res
```

```text
sh: can't fork: Resource temporarily unavailable
dw-d-res pids=19
```

- 20개 한도에 걸려 새 프로세스를 만들지 못했습니다(`can't fork`).
- 한도가 꽉 찬 상태에서는 `docker exec`조차 새 프로세스를 만들지 못해 실패할 수 있습니다. 이 실습에서도 다음 `docker exec`가 `OCI runtime exec failed: ... connection reset by peer`로 실패했습니다. 이럴 때는 컨테이너를 다시 시작하거나 지웁니다.

```bash
docker rm -f dw-d-res
```

### 컨테이너 안의 free는 한도를 모른다

```bash
docker run --rm --memory 64m alpine:3.20 free -m
```

```text
              total        used        free      shared  buff/cache   available
Mem:           7795        1322        3203          40        3270        6140
```

한도를 64MB로 걸었는데 `free`는 **호스트(가상 머신)의 전체 메모리 7795MB**를 보여 줍니다. `free`나 `/proc/meminfo`는 cgroup 한도를 반영하지 않기 때문입니다.

이것이 문제가 되는 경우:

- **옛 JVM**: 컨테이너 인식 기능이 없던 옛 Java(8u191 이전 등)는 호스트 메모리를 보고 힙을 크게 잡았다가 OOM Kill을 당했습니다. Java 10 이상(8u191 이상 백포트)은 cgroup 한도를 읽어 힙을 정하며, 기본 최대 힙은 한도의 25%입니다. `-XX:MaxRAMPercentage=75.0`처럼 비율로 정하는 것을 권합니다.
- **Node.js · Python 등**: 런타임마다 한도 인식 방식이 다릅니다. Node.js는 `--max-old-space-size`로 힙을 한도보다 작게 정해 둡니다.

진짜 한도는 `docker stats`의 LIMIT이나 cgroup 파일에서 봅니다. cgroup 파일 경로는 버전에 따라 다릅니다(cgroup v1은 `/sys/fs/cgroup/memory/memory.limit_in_bytes`, v2는 `/sys/fs/cgroup/memory.max`). 이 위키 환경은 `docker info`에서 `CgroupVersion: 1`로 나옵니다. 최근 Linux 배포판과 Docker Desktop 버전은 v2를 쓰는 경우가 많습니다.

### 얼마로 잡아야 하나

| 단계 | 할 일 |
|---|---|
| 1. 재기 | 한도 없이(또는 넉넉히) 띄우고 평소 · 최대 부하에서 `docker stats`로 MEM USAGE를 봅니다 |
| 2. 여유 | 최대 사용량의 1.3~1.5배쯤을 `--memory`로 잡습니다(경험칙이며 앱마다 다름) |
| 3. 맞추기 | JVM 힙 등 런타임 설정을 한도보다 작게 맞춥니다 |
| 4. 감시 | `OOMKilled`, 재시작 횟수, 메모리 사용률 알림을 겁니다([모니터링](./05-monitoring)) |

Compose에서는 `services.이름.mem_limit`, `cpus`, `pids_limit`(또는 `deploy.resources.limits`)로 적습니다.

```yaml [compose.yaml]
services:
  api:
    image: eclipse-temurin:21-jre-alpine
    mem_limit: 768m
    memswap_limit: 768m
    cpus: 1.0
    pids_limit: 200
```

## 자주 하는 실수

### 1. 이유 없이 137로 죽는다

```text
Exited (137) 1 second ago
```

- **원인**: 메모리 한도를 넘어 OOM Kill을 당했을 가능성이 큽니다. `docker kill`이나 `docker stop` 시간 초과로도 137이 나옵니다.
- **해결**: `docker inspect 컨테이너`의 `State.OOMKilled`를 봅니다. `true`면 한도를 올리거나 앱의 메모리 사용(힙 크기, 캐시, 누수)을 줄입니다. 로그에는 남지 않는 경우가 많으므로 `docker events --filter event=oom`도 함께 봅니다.

### 2. --memory-swap을 --memory보다 작게 준다

```text
docker: Error response from daemon: Minimum memoryswap limit should be larger than memory limit, see usage.
```

- **원인**: `--memory-swap`은 메모리 + 스왑의 합이므로 `--memory`보다 작을 수 없습니다.
- **해결**: 같게 주거나(스왑 없음) 더 크게 줍니다. `docker update`로 메모리를 올릴 때도 스왑 합계를 같이 올립니다.

### 3. CPU를 너무 많이 요청한다

```text
docker: Error response from daemon: Range of CPUs is from 0.01 to 12.00, as there are only 12 CPUs available.
```

- **원인**: 엔진이 가진 CPU 수보다 큰 `--cpus`를 줬습니다. Docker Desktop은 설정한 CPU 수만 엔진에 보입니다.
- **해결**: 가진 수 이하로 줍니다. 개발 PC와 서버의 CPU 수가 다르므로 Compose 파일의 값도 확인합니다.

### 4. PID 한도에 걸려 exec도 안 된다

```text
sh: can't fork: Resource temporarily unavailable
OCI runtime exec failed: exec failed: unable to start container process: read init-p: connection reset by peer: unknown
```

- **원인**: 컨테이너 안 프로세스가 `--pids-limit`을 다 채워 새 프로세스를 만들 수 없습니다.
- **해결**: 컨테이너를 재시작 · 재생성하고, 프로세스가 왜 늘어나는지(자식 프로세스를 정리하지 않는 앱, 스레드 폭증)를 고칩니다. 한도가 너무 작으면 `docker update --pids-limit 200`으로 늘립니다.

## 직접 해 보기

### 문제 1 ⭐ 한도 확인

`--memory 100m`으로 alpine 컨테이너를 띄우고 `docker stats --no-stream`의 LIMIT 칸을 확인하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-r1 --memory 100m alpine:3.20 sleep 120
docker stats --no-stream dw-d-r1
docker rm -f dw-d-r1
```

`MEM USAGE / LIMIT`에 `... / 100MiB`가 나옵니다.
:::

### 문제 2 ⭐ OOM 판정

본문의 OOM 재현을 해 보고, 종료 코드와 `OOMKilled` 값을 한 줄로 출력하세요.

::: details 정답 보기

```bash
docker run --name dw-d-r2 --memory 32m --memory-swap 32m alpine:3.20 sh -c 'tail /dev/zero'
docker inspect dw-d-r2 --format '{{.State.ExitCode}} {{.State.OOMKilled}}'
docker rm dw-d-r2
```

`137 true`가 나옵니다.
:::

### 문제 3 ⭐⭐ docker kill과 비교

`sleep 300` 컨테이너를 `docker kill`로 죽였을 때의 종료 코드와 `OOMKilled`를 확인하고, 문제 2와 비교하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-r3 alpine:3.20 sleep 300
docker kill dw-d-r3
docker inspect dw-d-r3 --format '{{.State.ExitCode}} {{.State.OOMKilled}}'
docker rm dw-d-r3
```

`137 false`가 나옵니다. 종료 코드는 같지만 `OOMKilled`가 다릅니다. 그래서 137만 보고 OOM이라고 판단하면 안 됩니다.
:::

### 문제 4 ⭐⭐ CPU 한도 바꾸기

무한 루프 컨테이너를 `--cpus 1`로 띄워 CPU %를 보고, `docker update`로 `0.2`로 내린 뒤 다시 보세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-r4 --memory 32m --cpus 1 alpine:3.20 sh -c 'while true; do :; done'
docker stats --no-stream --format "{{.Name}} {{.CPUPerc}}" dw-d-r4
docker update --cpus 0.2 dw-d-r4
docker stats --no-stream --format "{{.Name}} {{.CPUPerc}}" dw-d-r4
docker rm -f dw-d-r4
```

약 100%에서 약 20%로 내려갑니다. 측정 순간에 따라 숫자는 조금씩 다릅니다.
:::

### 문제 5 ⭐⭐⭐ 한도 설계

한빛 마켓 API(JVM)가 평소 400MB, 최대 550MB를 씁니다. `--memory`, `--memory-swap`, JVM 힙 옵션을 정하고 이유를 쓰세요.

::: details 정답 보기

예: `--memory 768m --memory-swap 768m`, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=70.0`.

- 최대 550MB의 약 1.4배인 768MB로 여유를 둡니다.
- 스왑을 막아 느려지는 대신 한도 초과를 바로 알 수 있게 합니다.
- 힙은 한도의 70%(약 537MB)로 두어 힙 밖 메모리(스레드 스택, 메타스페이스, 네이티브 메모리)를 위한 공간을 남깁니다. 실제 값은 부하 테스트로 다시 맞춥니다.
:::

## 확인 퀴즈

1. 메모리 한도를 걸지 않은 컨테이너의 한도는 얼마인가요?
2. `--memory 256m --memory-swap 256m`이면 스왑은 얼마나 쓸 수 있나요?
3. 종료 코드 137의 뜻과, OOM인지 확인하는 방법은?
4. CPU 한도를 넘으면 컨테이너는 어떻게 되나요?
5. `docker update`로 바꿀 수 없는 설정 두 가지는?

::: details 정답 보기

1. Docker 엔진이 쓸 수 있는 메모리 전부입니다(이 환경에서는 약 7.6GiB).
2. 0입니다. `--memory-swap`은 메모리와 스왑의 합입니다.
3. 128 + 9, `SIGKILL`로 강제 종료되었다는 뜻입니다. `docker inspect`의 `State.OOMKilled`가 `true`인지 봅니다.
4. 죽지 않고 스로틀링되어 느려집니다.
5. 예: 로그 드라이버, 포트 매핑, 네트워크, 볼륨(이 중 둘).
:::

## 정리

- 한도 없는 컨테이너는 호스트 메모리 전체를 쓸 수 있어 다른 서비스까지 위험하게 합니다. cgroup이 한도를 지켜 줍니다.
- `--memory`는 RAM 한도, `--memory-swap`은 RAM + 스왑 합계입니다. 같게 주면 스왑을 쓰지 않습니다.
- 한도를 넘으면 OOM Kill: 종료 코드 137 + `OOMKilled=true`. 137만으로 단정하지 않습니다.
- `--cpus`는 넘어도 죽이지 않고 느리게 만들며, `--pids-limit`은 포크 폭탄을 막습니다.
- `docker stats`로 사용량을 보고, `docker update`로 실행 중에 한도를 바꿉니다.
- 컨테이너 안의 `free`는 한도를 모르므로 JVM 등 런타임 설정을 한도에 맞춥니다.

## 다음 단계

[헬스 체크로 상태 감시하기](./03-healthcheck)에서 "프로세스는 살아 있는데 서비스는 응답하지 않는" 상태를 Docker가 알아차리게 만듭니다.
