---
title: '모니터링: stats · events · 메트릭 수집 맛보기'
---

# 모니터링: stats · events · 메트릭 수집 맛보기

<LessonMeta level="고급" :minutes="35" prev="docker system df로 디스크 사용량을 읽고, 각 prune이 지우는 범위를 비교했으며, 이름 · 라벨로 내 자원만 안전하게 정리했습니다." />

## 이번에 배울 것

- 모니터링의 세 가지 재료: **메트릭 · 이벤트 · 로그**
- `docker stats`를 `--no-stream` · `--format`으로 원하는 칸만 뽑아 보기, JSON으로 받아 스크립트에 쓰기
- `docker events`로 컨테이너의 사건(create · start · die · oom · health_status)을 실시간 · 과거 범위로 보기
- `--since` · `--until` · `--filter`로 이벤트 좁히기, 시간대(time zone) 함정
- cAdvisor · Prometheus · Grafana로 메트릭을 모으고 그래프로 보는 구조(개념 소개)
- 무엇을 감시하고 언제 알림을 보낼지 고르는 법

## 먼저 알아 둘 것

- [리소스 제한](./02-resource-limits)의 `docker stats`, OOM Kill과 [헬스 체크](./03-healthcheck)의 상태 전이를 알고 있어야 합니다. 이 레슨은 그 둘을 "지켜보는" 쪽에서 다시 봅니다.
- 실습 이름은 `dw-d-`로 시작합니다. 컨테이너를 잠깐 넷까지 띄우지만 모두 작은 한도(64MB 이하)를 겁니다.

## 비유로 이해하기

가게 운영을 생각합니다.

- **메트릭(metric)** 은 계기판의 숫자입니다. 냉장고 온도, 전기 사용량, 시간당 손님 수처럼 **계속 변하는 값**을 일정 간격으로 잽니다. → `docker stats`, cAdvisor
- **이벤트(event)** 는 출입 기록부입니다. "10시 문 열림, 14시 냉동고 차단기 내려감, 14시 1분 냉동고 다시 켬"처럼 **일어난 일**을 시각과 함께 적습니다. → `docker events`
- **로그(log)** 는 직원 업무 일지입니다. 앱이 스스로 남기는 자세한 설명입니다. → `docker logs`

계기판만 보면 "언제 무슨 일이 있었는지"를 모르고, 기록부만 보면 "얼마나 심각했는지"를 모릅니다. 셋을 함께 봐야 원인을 찾습니다.

## 개념 설명

### 모니터링의 세 재료

```mermaid
flowchart LR
  subgraph src["Docker 호스트"]
    c["컨테이너들"]
    eng["Docker 엔진"]
  end
  c -->|"cgroup 사용량"| m["메트릭<br/>docker stats · cAdvisor"]
  eng -->|"상태 변화"| e["이벤트<br/>docker events"]
  c -->|"stdout · stderr"| l["로그<br/>docker logs"]
  m --> d["대시보드 · 알림"]
  e --> d
  l --> d
```

메트릭은 cgroup이 재는 자원 사용량에서, 이벤트는 Docker 엔진의 상태 변화에서, 로그는 컨테이너의 표준 출력에서 나옵니다. 운영에서는 이 셋을 한곳(대시보드 · 알림 시스템)에 모아 봅니다.

### 실습 컨테이너 준비

서로 다른 상황의 컨테이너 넷을 만듭니다: 평범한 웹(`mon1`), CPU를 쓰는 루프(`mon2`), 헬스 체크가 있는 웹(`mon3`), 곧 OOM으로 죽을 컨테이너(`mon4`).

```bash
docker run -d --name dw-d-mon1 --memory 64m nginx:1.27-alpine
docker run -d --name dw-d-mon2 --memory 64m --cpus 0.3 alpine:3.20 sh -c 'while true; do :; done'
docker run -d --name dw-d-mon3 --memory 64m --health-cmd "wget -qO- http://127.0.0.1/ >/dev/null || exit 1" --health-interval 3s nginx:1.27-alpine
docker run --name dw-d-mon4 --memory 32m --memory-swap 32m alpine:3.20 sh -c 'tail /dev/zero'
```

`dw-d-mon4`는 32MB 한도에서 메모리를 먹다가 곧 OOM으로 끝납니다. 한도를 꼭 걸고 실행합니다.

### docker stats를 원하는 모양으로

`docker stats`는 기본으로 화면을 계속 갱신합니다(`Ctrl+C`로 종료). `--no-stream`은 한 번만 찍고 끝냅니다. `--format`으로 칸을 고릅니다.

```bash
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.PIDs}}" dw-d-mon1 dw-d-mon2 dw-d-mon3
```

```text
NAME        CPU %     MEM USAGE / LIMIT   MEM %     PIDS
dw-d-mon1   0.00%     9.484MiB / 64MiB    14.82%    13
dw-d-mon2   29.63%    340KiB / 64MiB      0.52%     1
dw-d-mon3   0.00%     9.621MiB / 64MiB    15.03%    13
```

- `dw-d-mon2`는 `--cpus 0.3` 한도에 맞춰 약 30%에서 멈춰 있습니다.
- nginx는 작업 프로세스를 CPU 개수만큼 띄워서 PIDS가 13입니다(CPU 12개 + 마스터 1개).
- 컨테이너 이름을 주지 않으면 **실행 중인 모든 컨테이너**가 나오므로, 공용 PC에서는 이름을 적거나 아래처럼 고릅니다.

`--format`에 쓸 수 있는 자리 표시자(중괄호 두 쌍 안에 씁니다):

| 자리 표시자 | 뜻 |
|---|---|
| `.Name`, `.ID`, `.Container` | 이름, 짧은 ID, 지정한 이름 또는 ID |
| `.CPUPerc` | CPU 사용률 |
| `.MemUsage`, `.MemPerc` | 메모리 사용량 / 한도, 한도 대비 % |
| `.NetIO`, `.BlockIO` | 네트워크 · 디스크 입출력 누적 |
| `.PIDs` | 프로세스 수 |

`json` 함수를 쓰면 스크립트가 읽기 좋은 JSON 한 줄로 나옵니다.

```bash
docker stats --no-stream --format "{{json .}}" dw-d-mon1
```

```text
{"BlockIO":"0B / 0B","CPUPerc":"0.00%","Container":"dw-d-mon1","ID":"b7dbfefba95c","MemPerc":"14.82%","MemUsage":"9.484MiB / 64MiB","Name":"dw-d-mon1","NetIO":"656B / 0B","PIDs":"13"}
```

이름 머리글로 내 컨테이너만 골라 stats를 보려면 `docker ps`로 이름을 뽑아 넘깁니다.

::: code-group

```bash [bash]
docker stats --no-stream $(docker ps -q --filter "name=^dw-d-")
```

```powershell [PowerShell]
docker stats --no-stream (docker ps -q --filter "name=^dw-d-")
```

:::

::: tip docker stats의 한계
`docker stats`는 **지금 이 순간**만 보여 주고 과거를 저장하지 않습니다. "어젯밤 3시에 메모리가 얼마였나"는 알 수 없습니다. 기록이 필요하면 아래의 cAdvisor + Prometheus처럼 주기적으로 모아 저장하는 도구를 씁니다. 짧게 기록하고 싶다면 위의 JSON 출력을 일정 간격으로 파일에 쌓는 스크립트도 방법입니다.
:::

### docker events: 사건 기록부

`docker events`는 Docker 엔진에서 일어난 일을 시각 순서로 보여 줍니다. 옵션 없이 실행하면 **지금부터 생기는 사건을 계속** 보여 주고(`Ctrl+C`로 종료), `--since` · `--until`을 주면 과거 범위를 보고 끝납니다.

OOM으로 죽은 `dw-d-mon4`의 사건을 봅니다. `--since 10m`은 "10분 전부터", `--until 0s`는 "지금까지"입니다.

```bash
docker events --since 10m --until 0s --filter "container=dw-d-mon4" --format '{{.Time}} {{.Action}} {{.Actor.Attributes.name}}'
```

```text
1796093557 create dw-d-mon4
1796093557 attach dw-d-mon4
1796093558 start dw-d-mon4
1796093558 oom dw-d-mon4
1796093558 die dw-d-mon4
```

- `.Time`은 유닉스 시각(1970년부터 센 초)입니다.
- `create` → `attach`(`-d` 없이 실행해 터미널이 붙음) → `start` → **`oom`** → `die` 순서로, 시작 1초 만에 OOM으로 죽었습니다.
- 컨테이너가 사라진 뒤에도 이벤트 기록은 엔진에 남아 있어 나중에 원인을 찾을 수 있습니다. 다만 엔진은 최근 이벤트를 **제한된 개수만** 메모리에 보관하므로(엔진을 다시 시작하면 사라짐), 오래 보관하려면 외부로 모아야 합니다.

```mermaid
stateDiagram-v2
  [*] --> created: create
  created --> running: start
  running --> running: health_status
  running --> dead: oom 후 die
  running --> stopped: kill 후 die 후 stop
  stopped --> running: start
  dead --> [*]: destroy
  stopped --> [*]: destroy
```

컨테이너는 `create`로 만들어지고 `start`로 실행되며, 실행 중에 헬스 상태가 바뀔 때마다 `health_status` 이벤트가 생깁니다. OOM이면 `oom` 다음에 `die`, `docker stop`이면 `kill` → `die` → `stop`, 지우면 `destroy`가 기록됩니다.

#### 필터로 중요한 사건만

같은 종류의 필터를 여러 번 쓰면 **또는(OR)**, 다른 종류끼리는 **그리고(AND)** 입니다.

```bash
docker stop dw-d-mon1
docker events --since 10m --until 0s --filter type=container --filter event=oom --filter event=die --format '{{.Action}} {{.Actor.Attributes.name}} exit={{.Actor.Attributes.exitCode}}'
```

```text
oom dw-d-mon4 exit=<no value>
die dw-d-mon4 exit=137
die dw-d-mon1 exit=0
```

- 실제 출력에는 같은 시간대의 다른 프로젝트 컨테이너 사건도 섞여 나와서, `dw-d-`가 들어간 줄만 옮겼습니다. 공용 PC에서는 `--filter container=이름`이나 `--filter label=...`로 좁힙니다.
- `die` 이벤트에는 `exitCode`가 붙습니다. 137이면 강제 종료, 0이면 정상 종료입니다. `oom` 이벤트에는 종료 코드가 없어 `<no value>`로 나옵니다.

헬스 상태 변화만 보기:

```bash
docker events --since 10m --until 0s --filter event=health_status --filter container=dw-d-mon3 --format '{{.Action}} {{.Actor.Attributes.name}}'
```

```text
health_status: healthy dw-d-mon3
```

`Action`에 상태가 붙어 `health_status: healthy`, `health_status: unhealthy`로 나옵니다. 단독 컨테이너는 unhealthy여도 재시작하지 않으므로([헬스 체크](./03-healthcheck)), 이 이벤트를 받아 알림을 보내는 것이 흔한 방법입니다.

`--format` 없이 보면 사건 한 줄에 모든 속성이 나옵니다.

```bash
docker events --since 10m --until 0s --filter container=dw-d-mon1
```

```text
2026-12-01T11:52:35.455878160+09:00 container create b7dbfefba95c... (image=nginx:1.27-alpine, maintainer=NGINX Docker Maintainers <docker-maint@nginx.com>, name=dw-d-mon1)
2026-12-01T11:52:35.768390998+09:00 container start b7dbfefba95c... (image=nginx:1.27-alpine, maintainer=NGINX Docker Maintainers <docker-maint@nginx.com>, name=dw-d-mon1)
2026-12-01T11:52:50.642206379+09:00 container kill b7dbfefba95c... (image=nginx:1.27-alpine, maintainer=NGINX Docker Maintainers <docker-maint@nginx.com>, name=dw-d-mon1, signal=3)
...
```

- 컨테이너 ID는 줄였습니다. 시각이 `+09:00`(한국 시간)으로 나옵니다. **클라이언트(내 PC)의 시간대**로 표시되기 때문입니다.
- `kill ... signal=3`: `docker stop`이 보낸 신호가 15번(`SIGTERM`)이 아니라 3번(`SIGQUIT`)입니다. nginx 이미지가 Dockerfile의 `STOPSIGNAL SIGQUIT`로 "부드럽게 끄는 신호"를 바꿔 두었기 때문입니다.

`docker events`의 주요 필터:

| 필터 | 예 |
|---|---|
| `type` | `container`, `image`, `volume`, `network`, `daemon` |
| `event` | `create`, `start`, `die`, `oom`, `kill`, `stop`, `destroy`, `health_status`, `pull`, `delete` |
| `container` | 이름이나 ID |
| `image` | 이미지 이름 |
| `label` | `label=project=dw-d-cafe` |

::: warning --since에 시각을 쓸 때의 시간대
`--since 2026-12-01T02:52:00`처럼 **시간대 없이** 시각을 쓰면 클라이언트 PC의 지역 시간으로 해석됩니다. 이 위키 환경(한국 시간)에서 UTC 시각을 시간대 없이 넣었더니 9시간 어긋나 이벤트가 하나도 나오지 않았습니다. `10m`처럼 상대 시간을 쓰거나, `2026-12-01T02:52:00Z`처럼 끝에 `Z`(UTC)를 붙이거나, 유닉스 시각을 씁니다.
:::

실습 컨테이너를 정리합니다.

```bash
docker rm -f dw-d-mon1 dw-d-mon2 dw-d-mon3 dw-d-mon4
```

### 이벤트로 간단한 알림 만들기 (아이디어)

`docker events`는 사건이 생길 때마다 한 줄씩 출력하므로, 다른 프로그램에 이어 붙여 알림을 만들 수 있습니다.

```bash
docker events --filter event=oom --filter event=die --filter "label=project=dw-d-cafe" --format '{{.Time}} {{.Action}} {{.Actor.Attributes.name}} {{.Actor.Attributes.exitCode}}' |
while read t action name code; do
  # 정상 종료(0)는 건너뛰고, 그 밖의 종료와 OOM 만 기록합니다
  [ "$code" = "0" ] && continue
  echo "$(date) ALERT $action $name exit=$code" >> ~/docker-practice/alerts.log
done
```

이 스크립트는 사건이 올 때까지 계속 기다리며, OOM이나 비정상 종료가 생기면 파일에 한 줄을 남깁니다. 실제 운영에서는 파일 대신 메신저 웹훅 · 메일 · 모니터링 시스템으로 보냅니다. 웹훅 주소 같은 비밀 값은 스크립트에 적지 말고 환경 변수로 넘깁니다. 이 위키 환경에서는 이 스크립트를 상시 실행하지 않았습니다.

### 메트릭 수집: cAdvisor · Prometheus · Grafana (개념)

`docker stats`는 "지금"만 보여 줍니다. 여러 서버의 컨테이너를 **기록하고, 그래프로 보고, 기준을 넘으면 알림**을 보내려면 메트릭 수집 도구를 씁니다. 가장 흔한 오픈 소스 조합은 다음과 같습니다.

| 도구 | 역할 |
|---|---|
| **cAdvisor** | Google이 만든 컨테이너 메트릭 수집기. 호스트의 cgroup과 Docker 정보를 읽어 컨테이너별 CPU · 메모리 · 네트워크 · 디스크를 `/metrics` 주소로 내보냄 |
| **Prometheus** | 시계열 데이터베이스. 정해진 간격(예: 15초)으로 `/metrics`를 긁어 와(scrape) 저장하고, PromQL로 질의. Alertmanager와 함께 알림 |
| **Grafana** | Prometheus 등의 데이터를 대시보드 · 그래프로 보여 줌 |
| **node-exporter** | 호스트 자체(디스크 · 메모리 · CPU)의 메트릭 수집기 |

```mermaid
flowchart LR
  subgraph h["Docker 호스트"]
    cs["컨테이너들"]
    ca["cAdvisor<br/>/metrics"]
    ne["node-exporter<br/>/metrics"]
  end
  cs -.->|"cgroup 읽기"| ca
  pr["Prometheus<br/>15초마다 수집 · 저장"]
  pr -->|"scrape"| ca
  pr -->|"scrape"| ne
  gr["Grafana<br/>대시보드"] -->|"PromQL 질의"| pr
  am["Alertmanager<br/>알림"] --- pr
```

Prometheus가 일정 간격으로 cAdvisor와 node-exporter의 `/metrics` 주소를 긁어 와 저장하고, Grafana는 Prometheus에 질의해 그래프를 그리며, 기준을 넘으면 Alertmanager가 알림을 보냅니다. 수집기가 데이터를 "보내는" 것이 아니라 Prometheus가 "가져가는"(pull) 방식이라는 점이 특징입니다.

cAdvisor는 컨테이너 정보를 읽으려고 호스트의 `/`, `/var/run`, `/sys`, `/var/lib/docker` 등을 **읽기 전용으로 마운트**해야 하고, 그 자체로 메모리를 꽤 씁니다. 이 위키 환경은 여러 실습이 함께 도는 PC라 메모리를 아끼기 위해 cAdvisor · Prometheus · Grafana를 **실행하지 않았습니다.** 직접 해 보려면 각 프로젝트의 공식 문서에 있는 Compose 예제를 쓰고, 메모리 한도를 걸고, 포트는 `127.0.0.1:`에 묶어 엽니다(cAdvisor는 호스트 정보를 노출하므로 외부에 열지 않습니다).

::: info Docker 엔진 자체 메트릭
Docker 엔진도 `daemon.json`의 `metrics-addr` 설정으로 Prometheus 형식 메트릭을 내보낼 수 있습니다(엔진 동작에 대한 메트릭이며 컨테이너별 자원 사용량은 cAdvisor가 더 자세합니다). 데몬 설정 변경은 엔진 재시작이 필요하므로 이 위키 환경에서는 설명만 합니다.
:::

### 무엇을 감시할까

| 감시 항목 | 어디서 | 알림 예 |
|---|---|---|
| 메모리 사용률 | stats · cAdvisor | 한도의 90% 이상이 5분 지속 |
| OOM 발생 | events `oom` · `OOMKilled` | 한 번이라도 발생 |
| 비정상 종료 · 재시작 반복 | events `die`(exitCode≠0) · `RestartCount` | 10분에 3번 이상 |
| 헬스 상태 | events `health_status: unhealthy` | unhealthy가 되면 즉시 |
| CPU 스로틀링 | cAdvisor의 throttled 메트릭 | 지속적으로 높음 |
| 디스크 | `docker system df` · node-exporter | 호스트 디스크 80% 이상 |
| 로그 오류 | 로그 수집 시스템 | ERROR 급증 |

처음부터 모든 것을 감시하면 알림이 너무 많아 무시하게 됩니다(알림 피로). **OOM, 비정상 종료 반복, unhealthy, 디스크** 네 가지부터 시작하는 것을 권합니다.

## 자주 하는 실수

### 1. --since에 시간대 없는 UTC 시각을 넣는다

출력이 아무것도 없습니다.

- **원인**: 시간대 없는 시각은 클라이언트의 지역 시간으로 해석됩니다. 이 위키 환경(한국 시간)에서 9시간 어긋났습니다.
- **해결**: `--since 10m` 같은 상대 시간, 끝에 `Z`를 붙인 UTC 시각, 또는 유닉스 시각을 씁니다.

### 2. docker events가 끝나지 않는다

`docker events --filter ...`를 쳤는데 프롬프트가 돌아오지 않습니다.

- **원인**: `--until`이 없으면 "지금부터 앞으로 생길 사건"을 계속 기다립니다. 정상 동작입니다.
- **해결**: 과거만 보려면 `--since 10m --until 0s`처럼 끝을 정합니다. 계속 볼 때는 `Ctrl+C`로 빠져나옵니다.

### 3. 이름 없이 docker stats를 실행해 다른 프로젝트까지 본다

- **원인**: 인자 없는 `docker stats`는 실행 중인 모든 컨테이너를 보여 줍니다. 화면 공유나 문서 캡처에 다른 프로젝트 이름이 노출될 수 있습니다.
- **해결**: 컨테이너 이름을 적거나 `$(docker ps -q --filter "name=^dw-d-")`로 고릅니다. 문서 · 보고서에 옮길 때 다른 프로젝트 · 고객사 이름은 가립니다.

### 4. oom 이벤트에서 종료 코드를 찾는다

```text
oom dw-d-mon4 exit=<no value>
```

- **원인**: `oom` 이벤트에는 `exitCode` 속성이 없습니다. 종료 코드는 뒤따르는 `die` 이벤트에 있습니다.
- **해결**: `oom`과 `die`를 함께 필터해 이어서 보거나, `docker inspect`의 `State.OOMKilled`와 `State.ExitCode`를 봅니다.

## 직접 해 보기

### 문제 1 ⭐ 원하는 칸만

`alpine:3.20`으로 `sleep 120` 컨테이너 `dw-d-m1`을 띄우고, 이름 · 메모리 사용량 · PID 수만 표로 한 번 출력하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-m1 --memory 64m alpine:3.20 sleep 120
docker stats --no-stream --format "table {{.Name}}\t{{.MemUsage}}\t{{.PIDs}}" dw-d-m1
docker rm -f dw-d-m1
```
:::

### 문제 2 ⭐ 사건 순서 보기

`docker run --rm --name dw-d-m2 alpine:3.20 echo hi`를 실행한 뒤, 이 컨테이너의 사건을 `--since 5m --until 0s`로 보세요. `--rm` 때문에 마지막 사건은 무엇인가요?

::: details 정답 보기

```bash
docker run --rm --name dw-d-m2 alpine:3.20 echo hi
docker events --since 5m --until 0s --filter container=dw-d-m2 --format '{{.Action}}'
```

`create`, `attach`, `start`, `die` 뒤에 `--rm`이 자동으로 지워 `destroy`가 마지막입니다(버전에 따라 중간에 다른 사건이 더 보일 수 있습니다).
:::

### 문제 3 ⭐⭐ OOM 사건 찾기

32MB 한도로 OOM을 재현한 뒤, `docker events`로 `oom` 사건과 `die`의 종료 코드를 함께 찾으세요.

::: details 정답 보기

```bash
docker run --name dw-d-m3 --memory 32m --memory-swap 32m alpine:3.20 sh -c 'tail /dev/zero'
docker events --since 5m --until 0s --filter container=dw-d-m3 --filter event=oom --filter event=die --format '{{.Action}} {{.Actor.Attributes.exitCode}}'
docker rm dw-d-m3
```

`oom` 다음 줄에 `die 137`이 나옵니다.
:::

### 문제 4 ⭐⭐ 실시간 관찰

터미널 두 개를 엽니다. 하나에서 `docker events --filter "container=dw-d-m4"`를 켜 두고, 다른 하나에서 `dw-d-m4`(nginx)를 띄우고 멈추고 지우세요. 첫 터미널에 무엇이 찍히나요?

::: details 정답 보기

```bash
docker run -d --name dw-d-m4 --memory 64m nginx:1.27-alpine
docker stop dw-d-m4
docker rm dw-d-m4
```

첫 터미널에 `create`, `start`, `kill`(nginx는 `signal=3`), `die`, `stop`, `destroy`가 차례로 찍힙니다. 확인 후 `Ctrl+C`로 멈춥니다.
:::

### 문제 5 ⭐⭐⭐ 감시 설계

한빛 마켓 운영 서버에 컨테이너 10개가 돕니다. 처음 도입할 알림 네 가지와 각각의 데이터 출처(stats · events · cAdvisor · node-exporter 중)를 고르고, 알림이 너무 많아지지 않게 하는 방법을 쓰세요.

::: details 정답 보기

예:
1. OOM 발생 — events(`oom`) 또는 cAdvisor
2. 10분에 3번 이상 비정상 종료 — events(`die`, exitCode≠0)
3. unhealthy 전환 — events(`health_status: unhealthy`)
4. 호스트 디스크 80% 이상 — node-exporter

알림 피로를 줄이려면 "몇 분 지속될 때만" 조건을 두고, 같은 알림은 묶어서 보내며, 정상 종료(0)와 계획된 배포 시간의 종료는 제외합니다.
:::

## 확인 퀴즈

1. 메트릭 · 이벤트 · 로그는 각각 무엇을 알려 주나요?
2. `docker stats --no-stream`과 그냥 `docker stats`의 차이는?
3. `docker events`가 끝나지 않고 계속 기다리는 이유는?
4. OOM으로 죽은 컨테이너의 이벤트 순서는?
5. cAdvisor와 Prometheus의 역할 차이는?

::: details 정답 보기

1. 메트릭은 계속 변하는 수치(CPU · 메모리), 이벤트는 일어난 사건(start · die · oom), 로그는 앱이 남긴 자세한 기록입니다.
2. `--no-stream`은 한 번 찍고 끝나고, 없으면 계속 갱신합니다.
3. `--until`이 없으면 앞으로 생길 사건을 실시간으로 기다리기 때문입니다.
4. `create` → `start` → `oom` → `die`(exitCode 137)입니다(`-d` 없이 실행하면 `attach`도 있음).
5. cAdvisor는 컨테이너 메트릭을 모아 `/metrics`로 내보내고, Prometheus는 그것을 주기적으로 가져와 저장 · 질의 · 알림합니다.
:::

## 정리

- 모니터링은 메트릭(`docker stats`, cAdvisor) · 이벤트(`docker events`) · 로그(`docker logs`)를 함께 봅니다.
- `docker stats --no-stream --format`으로 원하는 칸만, `json`으로 스크립트용 출력을 얻습니다. 과거 기록은 남지 않습니다.
- `docker events --since 10m --until 0s --filter ...`로 과거 사건을, `--until` 없이 실시간 사건을 봅니다. 같은 필터는 OR, 다른 필터는 AND입니다.
- `oom`, `die`(exitCode), `health_status` 이벤트가 장애 감지의 핵심입니다. 시간대 없는 시각은 지역 시간으로 해석됩니다.
- 장기 기록 · 그래프 · 알림은 cAdvisor + Prometheus + Grafana(+ Alertmanager) 조합으로 만듭니다.

## 다음 단계

Part 6을 마쳤습니다. 지금까지 컨테이너를 "잘 돌리는" 법을 배웠다면, Part 7의 [컨테이너 보안의 기본: 격리의 한계](../part7-security/01-security-basics)에서는 컨테이너를 "안전하게 돌리는" 법을 배웁니다.
