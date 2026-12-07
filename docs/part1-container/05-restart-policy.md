---
title: 재시작 정책과 자동 실행
---

# 재시작 정책과 자동 실행

<LessonMeta level="입문" :minutes="30" prev="-p로 포트를 공개하고 127.0.0.1에 묶는 법, -e · --env-file로 환경 변수를 넘기는 법을 배웠습니다." />

## 이번에 배울 것

- **재시작 정책(restart policy)** 이 무엇이고 왜 필요한지
- 네 가지 정책 `no` · `on-failure[:최대 횟수]` · `always` · `unless-stopped`의 차이
- 일부러 실패하는 컨테이너로 `on-failure`를 직접 재현하고 `RestartCount` 읽기
- `Restarting` 상태와 재시작 간격이 점점 늘어나는 이유
- 사람이 `docker stop`/`kill`로 멈춘 컨테이너는 왜 다시 켜지지 않는지
- `always`와 `unless-stopped`가 갈리는 순간: Docker 엔진이 다시 시작될 때
- `docker update --restart`로 이미 있는 컨테이너의 정책 바꾸기
- PC · 서버가 재부팅된 뒤 컨테이너가 자동으로 올라오게 하려면 무엇이 필요한지

## 먼저 알아 둘 것

- [컨테이너 수명 주기](./02-lifecycle)의 상태(running · exited)와 종료 코드(0, 1, 137)를 알아야 합니다. 재시작 정책은 **종료 코드를 보고** 다시 켤지 정합니다.
- **Docker 엔진(데몬, dockerd)** 은 컨테이너를 실제로 관리하는 백그라운드 프로그램입니다. 재시작 정책을 실행하는 것도 엔진입니다. Docker Desktop에서는 Docker Desktop을 켜면 엔진이 함께 켜지고, 끄면 함께 꺼집니다.
- 이 레슨의 실험은 수십 초씩 기다리는 부분이 있습니다. 명령을 친 뒤 바로 결과가 다르게 보여도 잠시 뒤 다시 확인합니다.

## 비유로 이해하기

재시작 정책은 **가게 문을 닫았을 때 매니저에게 주는 지시**입니다.

- `no`: "문이 닫혀도 그냥 두세요." 기본값입니다.
- `on-failure`: "**사고로** 닫혔을 때만 다시 여세요. 정상 영업 종료(종료 코드 0)면 그대로 두세요. 단, 세 번까지만 시도하세요(`:3`)."
- `always`: "무슨 이유로 닫혔든 다시 여세요." 다만 사장님(사람)이 직접 닫으면 그날은 열지 않습니다. 그래도 **다음 날 아침 건물이 다시 열리면(엔진 재시작) 문을 엽니다.**
- `unless-stopped`: `always`와 같지만, "사장님이 직접 닫은 가게는 **다음 날에도** 열지 마세요."

매니저(Docker 엔진)는 사고가 연달아 나면 바로 다시 열지 않고 잠깐씩 기다렸다 엽니다. 그 기다림이 점점 길어집니다. 계속 무너지는 가게를 1초에 수백 번 여닫는 일을 막기 위해서입니다.

## 개념 설명

### 네 가지 정책 한눈에

| 정책 | 앱이 스스로 끝남 (코드 0) | 앱이 실패로 끝남 (코드 0 아님) | 사람이 `stop` · `kill` | 엔진 · PC 재시작 후 |
|---|---|---|---|---|
| `no` (기본) | 그대로 꺼짐 | 그대로 꺼짐 | 꺼짐 | 꺼진 채로 |
| `on-failure[:N]` | 그대로 꺼짐 | **다시 켬**(N번까지) | 꺼짐 | 꺼지기 전에 켜져 있었으면 다시 켬 |
| `always` | **다시 켬** | **다시 켬** | 꺼짐(그 순간은) | **다시 켬**(사람이 멈춘 것도) |
| `unless-stopped` | **다시 켬** | **다시 켬** | 꺼짐 | 사람이 멈춘 것은 **꺼진 채로**, 나머지는 다시 켬 |

정책은 `docker run --restart <정책>`으로 정합니다. 엔진 · PC 재시작 열의 동작은 Docker 공식 문서 기준이며, 이 위키 환경에서는 다른 프로젝트에 영향을 주지 않으려고 엔진을 재시작하지 않았습니다(아래 "엔진이 다시 시작될 때" 참고).

```mermaid
flowchart TD
  ex["컨테이너가 끝남"] --> who{"누가 끝냈나?"}
  who -->|"사람: docker stop · kill"| man["다시 켜지 않음<br/>(모든 정책)"]
  who -->|"앱이 스스로 / 충돌 / OOM"| pol{"정책은?"}
  pol -->|"no"| n1["다시 켜지 않음"]
  pol -->|"on-failure"| code{"종료 코드 0?"}
  code -->|"예"| n2["다시 켜지 않음"]
  code -->|"아니오"| cnt{"최대 횟수 남음?"}
  cnt -->|"예"| re["잠깐 기다린 뒤 다시 켬"]
  cnt -->|"아니오"| n3["포기, Exited로 남음"]
  pol -->|"always · unless-stopped"| re
```

컨테이너가 끝나면 엔진은 먼저 **사람이 멈췄는지**를 봅니다. 사람이 `docker stop`이나 `docker kill`로 멈췄다면 어떤 정책이든 다시 켜지 않습니다. 앱이 스스로 끝났거나 충돌 · 메모리 부족으로 죽었다면 정책을 봅니다. `on-failure`는 종료 코드가 0이 아니고 최대 횟수가 남았을 때만, `always`와 `unless-stopped`는 항상 다시 켭니다.

### 실험 1: no · on-failure:3 · on-failure 비교

같은 시각에 세 컨테이너를 띄웁니다. 앞 두 개는 2초 뒤 **실패(exit 1)** 로, 마지막은 2초 뒤 **성공(exit 0)** 으로 끝나는 명령입니다. 시작할 때마다 시각을 한 줄 출력하게 해서 몇 번 켜졌는지 로그로 셀 수 있게 했습니다.

```bash
docker run -d --name dw-b-no alpine:3.20 sh -c 'echo "start $(date +%T)"; sleep 2; exit 1'
docker run -d --name dw-b-fail --restart on-failure:3 alpine:3.20 sh -c 'echo "start $(date +%T)"; sleep 2; exit 1'
docker run -d --name dw-b-ok --restart on-failure alpine:3.20 sh -c 'echo "start $(date +%T)"; sleep 2; exit 0'
```

`$(date +%T)`는 컨테이너 안의 셸이 바꾸도록 작은따옴표 안에 넣었습니다. 5초쯤 뒤 상태를 봅니다.

```bash
docker ps -a --filter name=dw-b- --format 'table {{.Names}}\t{{.Status}}'
```

```text
NAMES       STATUS
dw-b-ok     Exited (0) 4 seconds ago
dw-b-fail   Up 1 second
dw-b-no     Exited (1) 10 seconds ago
```

- `dw-b-no`: 정책 없음. 실패로 끝나고 그대로 `Exited (1)`.
- `dw-b-fail`: 실패했지만 `on-failure`라 다시 켜져서 `Up 1 second`입니다.
- `dw-b-ok`: `on-failure`지만 **성공(0)으로 끝났으므로** 다시 켜지 않았습니다.

30초쯤 더 기다린 뒤 다시 봅니다.

```text
NAMES       STATUS
dw-b-ok     Exited (0) 30 seconds ago
dw-b-fail   Exited (1) 22 seconds ago
dw-b-no     Exited (1) 36 seconds ago
```

`dw-b-fail`도 결국 멈췄습니다. 몇 번 다시 켜졌는지 `inspect`로 확인합니다.

```bash
docker inspect --format '{{.Name}} {{.RestartCount}} {{.State.ExitCode}} {{.HostConfig.RestartPolicy.Name}}:{{.HostConfig.RestartPolicy.MaximumRetryCount}}' dw-b-no dw-b-fail dw-b-ok
```

```text
/dw-b-no 0 1 no:0
/dw-b-fail 3 1 on-failure:3
/dw-b-ok 0 0 on-failure:0
```

`dw-b-fail`의 `RestartCount`가 **3**입니다. 처음 실행 1번 + 재시작 3번 = 총 4번 실행되고 포기했습니다. 로그로도 확인됩니다.

```bash
docker logs dw-b-fail
```

```text
start 02:24:12
start 02:24:16
start 02:24:20
start 02:24:23
```

`start` 줄이 네 개입니다. 같은 컨테이너가 다시 켜진 것이라(새 컨테이너가 아님) 로그가 이어서 쌓입니다. `on-failure:0`(횟수 생략)은 **횟수 제한 없이** 계속 다시 켠다는 뜻입니다.

```bash
docker rm dw-b-no dw-b-fail dw-b-ok
```

### 실험 2: always와 Restarting 상태, 늘어나는 간격

이번에는 1초 뒤 **성공(0)** 으로 끝나는 명령에 `always`를 겁니다.

```bash
docker run -d --name dw-b-always --restart always alpine:3.20 sh -c 'echo "start $(date +%T)"; sleep 1; exit 0'
```

3초마다 상태를 봤습니다.

```text
Up 1 second
Restarting (0) 2 seconds ago
Restarting (0) 4 seconds ago
Restarting (0) 8 seconds ago
Up Less than a second
Up 2 seconds
```

- `always`라서 **정상 종료(0)인데도** 다시 켭니다.
- `Restarting (0) 2 seconds ago`는 "종료 코드 0으로 끝났고, 다시 켜려고 기다리는 중"이라는 상태입니다. 02 레슨 그림 밖에 있던 `restarting` 상태가 이것입니다.

로그에서 시작 시각의 간격을 봅니다.

```bash
docker logs dw-b-always
```

```text
...
start 02:25:32
start 02:25:35
start 02:25:39
start 02:25:45
```

(앞부분은 줄였습니다.) 간격이 3초 → 4초 → 6초로 점점 늘어납니다. 명령 자체가 1초 걸리니, 그 위에 **기다리는 시간이 점점 길어진** 것입니다. Docker 공식 문서에 따르면 엔진은 다시 켜기 전에 100밀리초부터 시작해 매번 두 배로 기다리는 시간을 늘리고(최대 1분), 컨테이너가 **10초 이상** 정상적으로 돌면 기다리는 시간을 처음으로 되돌립니다. 그래서 계속 바로 죽는 컨테이너가 엔진과 PC를 괴롭히지 않습니다.

::: tip "켜졌다 꺼졌다" 반복은 고장 신호
`docker ps`에서 `Restarting (1) ...`이나 `Up Less than a second`가 계속 보이면, 재시작 정책이 **고장 난 앱을 계속 다시 켜고 있는 것**입니다. 정책이 문제를 고쳐 주지는 않습니다. `docker logs --tail 50`으로 왜 죽는지 먼저 봅니다([들여다보기](./03-logs-exec-inspect)).
:::

### 실험 3: 사람이 멈추면 다시 켜지 않는다

`always`인 `dw-b-always`를 사람이 멈춰 봅니다.

```bash
docker stop dw-b-always
docker ps -a --filter name=dw-b-always --format '{{.Status}}'
```

```text
dw-b-always
Exited (0) 2 seconds ago
```

5초 뒤에 다시 봐도 그대로입니다.

```text
Exited (0) 8 seconds ago
```

`docker stop`(그리고 `docker kill`)은 "사람이 일부러 멈췄다"는 표시를 남기고, 엔진은 이 컨테이너를 다시 켜지 않습니다. 그렇지 않다면 `always` 컨테이너는 영영 멈출 수 없을 것입니다.

::: danger 되돌릴 수 없습니다
재시작을 반복하는 컨테이너를 지울 때는 `docker rm -f`를 씁니다. 쓰기 레이어와 로그도 함께 사라지므로, 원인을 조사해야 한다면 먼저 `docker logs`를 저장해 둡니다.
:::

```bash
docker rm -f dw-b-always
```

### 실험 4: 메모리 부족으로 죽을 때

앱이 메모리 부족(OOM)으로 강제 종료되는 것도 "사고"입니다. 메모리 한도를 32MB로 아주 작게 걸고, 메모리를 끝없이 먹는 명령(`tail /dev/zero`)을 실행합니다.

```bash
docker run -d --name dw-b-oom --memory 32m --restart on-failure:2 alpine:3.20 sh -c 'echo "start $(date +%T)"; tail /dev/zero'
```

15초쯤 뒤에 봅니다.

```bash
docker ps -a --filter name=dw-b-oom --format '{{.Status}}'
docker inspect --format '{{.RestartCount}} {{.State.ExitCode}} {{.State.OOMKilled}}' dw-b-oom
docker logs dw-b-oom
```

```text
Exited (137) 13 seconds ago
2 137 true
start 02:26:25
start 02:26:26
start 02:26:26
```

- 종료 코드 **137**(SIGKILL), `OOMKilled`는 **true**: 메모리 한도를 넘어 커널이 강제 종료했습니다.
- `RestartCount` 2: `on-failure:2`라 두 번 다시 켰고, 매번 같은 이유로 죽어서 포기했습니다.

재시작 정책은 이렇게 **같은 원인으로 계속 죽는 문제**는 해결하지 못합니다. 한도를 늘리거나 앱의 메모리 사용을 고쳐야 합니다([리소스 제한](../part6-operations/02-resource-limits)).

```bash
docker rm -f dw-b-oom
```

::: warning 메모리 실험은 작은 한도로만
`tail /dev/zero`는 한도가 없으면 Docker 가상 머신의 메모리를 모두 먹으려 합니다. 반드시 `--memory 32m`처럼 작은 한도를 함께 걸고, 끝나면 바로 지웁니다.
:::

### 엔진이 다시 시작될 때: always vs unless-stopped

`always`와 `unless-stopped`의 차이는 **Docker 엔진이 다시 켜질 때**(Docker Desktop 재시작, PC 재부팅, 리눅스 서버의 `systemctl restart docker`)에만 드러납니다.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant E as Docker 엔진
  participant A as 컨테이너 A (always)
  participant B as 컨테이너 B (unless-stopped)
  U->>E: docker stop A, docker stop B
  E->>A: 멈춤
  E->>B: 멈춤
  Note over E: PC 재부팅 / 엔진 재시작
  E->>A: 다시 켬
  Note over B: 사람이 멈춘 상태 유지
```

두 컨테이너를 모두 사람이 `docker stop`으로 멈춘 뒤 엔진이 다시 시작되면, `always`인 A는 **다시 켜지고**, `unless-stopped`인 B는 **꺼진 채로** 남습니다. 엔진이 다시 켜질 때 사람이 멈췄다는 표시를 `always`는 무시하고, `unless-stopped`는 존중합니다.

이 차이 때문에 실무에서는 보통 **`unless-stopped`를 기본으로** 씁니다. 점검하려고 일부러 멈춰 둔 컨테이너가 서버 재부팅 뒤 멋대로 켜지면 곤란하기 때문입니다. "무슨 일이 있어도 떠 있어야 하는" 모니터링 에이전트 같은 것에는 `always`를 쓰기도 합니다.

::: info 이 위키 환경에서는
이 비교는 Docker 엔진을 재시작해야 재현됩니다. 이 위키를 만든 PC는 다른 프로젝트의 컨테이너도 함께 돌고 있어서 엔진을 재시작하지 않았고, 위 내용은 Docker 공식 문서("Start containers automatically")를 기준으로 설명했습니다. 혼자 쓰는 PC라면 두 컨테이너를 만들어 `docker stop`한 뒤 Docker Desktop을 다시 시작해 직접 확인해 볼 수 있습니다.
:::

### docker update로 정책 바꾸기

포트나 환경 변수와 달리 재시작 정책은 **이미 만든 컨테이너에서도 바꿀 수 있습니다.**

```bash
docker run -d --name dw-b-web -p 127.0.0.1:9310:80 nginx:1.27-alpine
docker inspect --format '{{.HostConfig.RestartPolicy.Name}}' dw-b-web
```

```text
no
```

```bash
docker update --restart unless-stopped dw-b-web
docker inspect --format '{{.HostConfig.RestartPolicy.Name}}' dw-b-web
```

```text
dw-b-web
unless-stopped
```

`docker update`는 재시작 정책과 메모리 · CPU 한도 같은 일부 설정만 바꿀 수 있습니다. 포트 · 환경 변수 · 이미지 · 볼륨은 바꿀 수 없어서 컨테이너를 다시 만들어야 합니다.

정책을 바꾼 뒤 `docker kill`해 봅니다.

```bash
docker kill dw-b-web
docker ps -a --filter name=dw-b-web --format '{{.Status}}'
```

```text
Exited (137) 3 seconds ago
```

`unless-stopped`인데도 다시 켜지지 않았습니다. `docker kill`도 사람이 한 일이기 때문입니다. **재시작 정책을 시험하려면 `kill`이 아니라 앱이 스스로 죽게 해야 합니다**(실험 1, 4처럼).

```bash
docker rm -f dw-b-web
```

### --rm과 함께 쓸 수 없음

```bash
docker run --rm --restart always alpine:3.20 true
```

```text
docker: Conflicting options: --restart and --rm.
See 'docker run --help'.
```

`--rm`은 "끝나면 지워라", `--restart`는 "끝나면 다시 켜라"라서 서로 반대입니다. 둘 중 하나만 씁니다.

### PC · 서버 재부팅 후 자동 실행

재시작 정책은 **엔진이 켜져 있어야** 동작합니다. 그래서 재부팅 뒤 컨테이너가 자동으로 올라오려면 두 가지가 모두 필요합니다.

```mermaid
flowchart LR
  boot["PC · 서버 부팅"] --> eng{"Docker 엔진이<br/>자동으로 켜지나?"}
  eng -->|"아니오"| none["컨테이너도 안 켜짐"]
  eng -->|"예"| pol{"컨테이너의<br/>재시작 정책"}
  pol -->|"no · on-failure"| off["안 켜짐"]
  pol -->|"always · unless-stopped"| on["켜짐<br/>(unless-stopped는 사람이 멈춘 것 제외)"]
```

1. **엔진 자동 시작**
   - Windows · macOS의 Docker Desktop: Docker Desktop 설정(Settings)의 General에 있는 "Start Docker Desktop when you sign in to your computer"(로그인할 때 Docker Desktop 시작) 항목이 켜져 있어야 합니다. **사용자가 로그인해야** Docker Desktop이 켜지므로, 로그인 없이 돌아야 하는 서버 용도로는 맞지 않습니다. (이 위키에서는 설정을 바꾸지 않았습니다.)
   - 리눅스 서버: systemd로 엔진을 부팅 때 켜지게 합니다. 이 위키 환경에서는 실행하지 않았습니다.

     ```bash
     sudo systemctl enable docker
     ```

2. **컨테이너의 정책**이 `always` 또는 `unless-stopped`여야 합니다. `on-failure`도 엔진 재시작 전에 켜져 있던 컨테이너는 다시 켜지만, 의도를 분명히 하려고 보통 `unless-stopped`를 씁니다.

Compose에서는 서비스마다 `restart: unless-stopped`처럼 적습니다([Compose 명령](../part5-compose/02-compose-commands)). 여러 서버에 걸친 더 강한 자동 복구는 오케스트레이터의 몫입니다([오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration)).

### 어떤 정책을 고를까

| 상황 | 추천 정책 | 이유 |
|---|---|---|
| 한 번 실행하고 끝나는 작업(마이그레이션, 배치) | `no` 또는 `on-failure:3` | 성공하면 끝나야 함. 일시적 실패만 몇 번 재시도 |
| 학습 · 실습 컨테이너 | `no` + `--rm` | 끝나면 정리 |
| 서버에서 계속 도는 웹 · API · DB | `unless-stopped` | 죽으면 살리고, 점검 중 멈춘 것은 존중 |
| 무슨 일이 있어도 떠 있어야 하는 에이전트 | `always` | 사람이 멈췄어도 재부팅 뒤 다시 켬 |
| 계속 죽는 앱 | 정책보다 원인 수정 | 정책은 증상을 가릴 뿐 |

## 자주 하는 실수

### 1. --rm과 --restart를 함께 씀

```text
docker: Conflicting options: --restart and --rm.
```

- **원인**: "끝나면 지우기"와 "끝나면 다시 켜기"는 함께 쓸 수 없습니다.
- **해결**: 계속 돌 서비스는 `--restart`만, 한 번 쓰고 버릴 것은 `--rm`만 씁니다.

### 2. 재부팅 후 컨테이너가 안 올라옴

```text
STATUS
Exited (255) 2 hours ago
```

- **원인**: 정책이 `no`(기본)이거나, Docker 엔진(Docker Desktop) 자체가 자동으로 켜지지 않았습니다. 엔진이 갑자기 꺼지면 종료 코드가 255 같은 값으로 남기도 합니다. (이 출력은 설명을 위한 예시입니다.)
- **해결**: `docker inspect --format`으로 `HostConfig.RestartPolicy.Name`을 확인하고, `docker update --restart unless-stopped <이름>`으로 바꿉니다. 엔진 자동 시작 설정도 확인합니다.

### 3. kill로 시험했더니 재시작이 안 됨

```text
Exited (137) 3 seconds ago
```

- **원인**: `docker kill` · `docker stop`은 "사람이 멈춤"으로 기록되어 어떤 정책이든 다시 켜지 않습니다.
- **해결**: 재시작 정책은 앱이 스스로 죽는 상황(오류 종료, OOM)으로 시험합니다. 실험 1 · 4의 방법을 씁니다.

### 4. Restarting이 끝없이 반복됨

```text
STATUS
Restarting (1) 8 seconds ago
```

- **원인**: 앱이 시작하자마자 오류로 죽고, `always`나 `unless-stopped`가 계속 다시 켭니다. 간격이 점점 늘어 최대 1분까지 기다리며 영원히 반복합니다.
- **해결**: `docker logs --tail 50 <이름>`으로 원인을 찾습니다. 조사하는 동안 반복을 멈추려면 `docker update --restart no <이름>` 후 `docker stop <이름>`을 합니다. 실행 중인 상태에서 `exec`로 들어가 보기 어렵다면 [트러블슈팅](../part10-master/01-troubleshooting)의 방법을 씁니다.

## 직접 해 보기

### 문제 1 ⭐ 기본 정책 확인

정책을 주지 않고 `nginx:1.27-alpine` 컨테이너 `dw-b-q1`을 띄운 뒤, 재시작 정책과 재시작 횟수를 `inspect`로 확인하고 지우세요.

::: details 정답 보기
```bash
docker run -d --name dw-b-q1 nginx:1.27-alpine
docker inspect --format '{{.HostConfig.RestartPolicy.Name}} {{.RestartCount}}' dw-b-q1
docker rm -f dw-b-q1
```

`no 0`이 나옵니다. 기본 정책은 `no`입니다.
:::

### 문제 2 ⭐ 성공하면 다시 켜지 않는 on-failure

`--restart on-failure`로 `exit 0`하는 컨테이너와 `exit 5`하는 컨테이너를 띄우고 20초 뒤 둘의 `RestartCount`를 비교하세요. `exit 5` 쪽은 횟수 제한을 `:2`로 둡니다.

::: details 정답 보기
```bash
docker run -d --name dw-b-q2a --restart on-failure alpine:3.20 sh -c 'sleep 1; exit 0'
docker run -d --name dw-b-q2b --restart on-failure:2 alpine:3.20 sh -c 'sleep 1; exit 5'
```

20초 뒤:

```bash
docker inspect --format '{{.Name}} {{.RestartCount}} {{.State.ExitCode}}' dw-b-q2a dw-b-q2b
docker rm -f dw-b-q2a dw-b-q2b
```

`/dw-b-q2a 0 0`, `/dw-b-q2b 2 5`가 나옵니다. 성공(0)한 쪽은 다시 켜지지 않고, 실패(5)한 쪽은 두 번 다시 켜진 뒤 포기합니다.
:::

### 문제 3 ⭐⭐ 정책 바꿔 반복 멈추기

`--restart always`로 `sh -c 'sleep 1; exit 1'`을 실행하는 `dw-b-q3`을 띄우면 `Restarting`이 반복됩니다. 컨테이너를 지우지 않고 반복을 멈춘 뒤, 로그로 몇 번 켜졌는지 세어 보세요.

::::: details 정답 보기
```bash
docker run -d --name dw-b-q3 --restart always alpine:3.20 sh -c 'echo run; sleep 1; exit 1'
docker update --restart no dw-b-q3
docker stop dw-b-q3
```

::: code-group

```bash [bash]
docker logs dw-b-q3 | wc -l
```

```powershell [PowerShell]
(docker logs dw-b-q3 | Measure-Object -Line).Lines
```

:::

`docker update --restart no`로 정책을 바꾸면 다음 종료부터 다시 켜지지 않습니다. `docker stop`은 혹시 지금 켜져 있는 상태라면 멈춥니다. 로그의 `run` 줄 수가 실행된 횟수입니다. 확인 후 `docker rm dw-b-q3`.
:::::

### 문제 4 ⭐⭐ 몇 번까지 다시 켰나 계산

`--restart on-failure:4`인 컨테이너가 매번 실패하면, 로그에 시작 메시지가 몇 줄 찍히고 `RestartCount`는 얼마가 될까요? 예상한 뒤 확인합니다.

::: details 정답 보기
처음 실행 1번 + 재시작 4번 = 시작 메시지 **5줄**, `RestartCount`는 **4**입니다. 확인:

```bash
docker run -d --name dw-b-q4 --restart on-failure:4 alpine:3.20 sh -c 'echo start; exit 1'
```

30초쯤 뒤:

```bash
docker logs dw-b-q4
docker inspect --format '{{.RestartCount}}' dw-b-q4
docker rm dw-b-q4
```

재시작 간격이 점점 늘어나므로 너무 빨리 확인하면 아직 덜 시도한 상태일 수 있습니다.
:::

### 문제 5 ⭐⭐⭐ 서버 운영 시나리오

한빛 마켓의 웹 서버 컨테이너(`dw-b-market`, nginx:1.27-alpine, 호스트 9318 → 80, 이 PC에서만)를 리눅스 서버에 올린다고 가정합니다. ① 앱이 죽으면 다시 켜지고, ② 점검 때문에 일부러 멈춘 상태에서 서버가 재부팅되면 꺼진 채로 남고, ③ 서버 재부팅 뒤 자동으로 올라오게 하려면 무엇을 해야 하나요? 명령으로 적어 보세요.

::: details 정답 보기
```bash
docker run -d --name dw-b-market --restart unless-stopped -p 127.0.0.1:9318:80 nginx:1.27-alpine
```

- ①과 ②를 모두 만족하는 정책은 `unless-stopped`입니다. `always`는 ②를 어깁니다.
- ③을 위해 리눅스 서버에서는 엔진이 부팅 때 켜지도록 `sudo systemctl enable docker`를 해 둡니다(이 위키 환경에서는 실행하지 않음).
- 실습이 끝나면 `docker rm -f dw-b-market`으로 지웁니다.
:::

## 확인 퀴즈

1. 기본 재시작 정책은 무엇인가요?
2. `on-failure`는 종료 코드가 0일 때 다시 켜나요?
3. `always`인 컨테이너를 `docker stop`했습니다. 바로 다시 켜지나요? 엔진이 재시작되면요?
4. `always`와 `unless-stopped`의 차이가 드러나는 때는 언제인가요?
5. 이미 만든 컨테이너에 포트 매핑과 재시작 정책 중 나중에 바꿀 수 있는 것은?

::: details 정답 보기
1. `no`입니다.
2. 아니요. 0이 아닌 코드로 끝났을 때만 다시 켭니다.
3. 바로 다시 켜지지 않습니다. 엔진이 재시작되면 `always`는 다시 켭니다.
4. 사람이 멈춘 컨테이너가 있는 상태에서 Docker 엔진(PC · 서버)이 다시 시작될 때입니다. `unless-stopped`는 사람이 멈춘 것을 꺼진 채로 둡니다.
5. 재시작 정책입니다(`docker update --restart`). 포트 매핑은 컨테이너를 다시 만들어야 합니다.
:::

## 정리

- 재시작 정책은 컨테이너가 끝났을 때 Docker 엔진이 다시 켤지 정하는 규칙이며, `--restart`로 지정합니다.
- `no`(기본) · `on-failure[:N]`(실패할 때만, N번까지) · `always`(항상) · `unless-stopped`(항상, 단 사람이 멈춘 것은 재시작 후에도 꺼둠).
- 사람이 `stop` · `kill`한 컨테이너는 어떤 정책이든 바로 다시 켜지지 않습니다.
- 재시작 간격은 점점 늘어나며, `Restarting`이 반복되면 정책이 아니라 앱을 고쳐야 합니다.
- `docker update --restart`로 정책은 나중에 바꿀 수 있고, `--rm`과는 함께 쓸 수 없습니다.
- 재부팅 뒤 자동 실행에는 엔진 자동 시작 + `unless-stopped`(또는 `always`)가 모두 필요합니다.

## 다음 단계

이 파트에서 줄곧 `nginx:1.27-alpine`, `alpine:3.20`처럼 콜론 뒤에 무언가를 붙여 왔습니다. 마지막 레슨에서 이 태그가 무엇인지, 왜 `latest`를 피해야 하는지, 이미지를 정확히 고정하는 다이제스트와 이미지가 오는 곳인 레지스트리를 배웁니다. [이미지 태그 · 다이제스트 · 레지스트리(Docker Hub)](./06-tags-registry)로 넘어갑니다.
