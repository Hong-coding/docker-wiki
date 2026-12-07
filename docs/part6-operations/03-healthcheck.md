---
title: 헬스 체크로 상태 감시하기
---

# 헬스 체크로 상태 감시하기

<LessonMeta level="고급" :minutes="35" prev="--memory · --cpus · --pids-limit로 자원을 제한하고, OOM Kill(137, OOMKilled)을 재현하며, docker stats · update를 썼습니다." />

## 이번에 배울 것

- "프로세스는 살아 있는데 서비스는 고장"인 상태를 Docker가 모르는 이유
- `docker run --health-cmd`와 Dockerfile `HEALTHCHECK`로 헬스 체크 걸기
- 상태 전이 `starting` → `healthy` → `unhealthy` → `healthy`를 실제로 관찰하기
- `interval` · `timeout` · `retries` · `start-period`의 뜻과 시간 계산
- `docker inspect`로 검사 기록(`State.Health.Log`) 읽기, `--filter health=`로 골라 보기
- 좋은 헬스 체크 명령을 고르는 법과 `unhealthy`가 되면 Docker가 **하지 않는** 일

## 먼저 알아 둘 것

- Dockerfile을 쓰고 빌드할 수 있어야 합니다([첫 Dockerfile](../part2-dockerfile/01-first-dockerfile)).
- Compose의 `healthcheck`를 이미 봤다면([depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)) 이번 레슨은 같은 기능을 컨테이너 하나 단위로 자세히 봅니다.
- 실습 이름은 `dw-d-`, 포트는 `9337`을 씁니다.
- Git Bash에서는 `docker exec 컨테이너 rm /usr/...`처럼 `/`로 시작하는 경로가 Windows 경로로 바뀌는 문제가 있어 `MSYS_NO_PATHCONV=1`을 먼저 설정합니다(아래 "자주 하는 실수 4").

## 비유로 이해하기

가게 문이 열려 있다고(프로세스가 떠 있다고) 장사가 되는 것은 아닙니다. 직원이 잠들어 있으면 손님은 주문을 못 합니다.

- `docker ps`의 `Up`은 "**가게 문이 열려 있다**"만 알려 줍니다.
- **헬스 체크**는 매니저가 **5초마다 손님인 척 주문을 넣어 보는 것**입니다. 주문이 제대로 나오면 "정상(healthy)", 연달아 몇 번 실패하면 "이상(unhealthy)" 표지판을 겁니다.
- 처음 문을 연 직후에는 준비 시간이 필요하니, **개점 준비 시간**(start period) 동안의 실패는 세지 않습니다.
- 매니저는 표지판만 겁니다. **직원을 깨우거나 바꾸는 것은 다른 사람의 일**(오케스트레이터 · 감시 도구 · 사람)입니다.

## 개념 설명

### Up만으로는 부족하다

Docker는 컨테이너의 첫 프로세스(PID 1)가 살아 있으면 `Up`으로 봅니다. 하지만 다음 상황에서도 프로세스는 살아 있습니다.

- 웹 서버가 교착 상태(deadlock)에 빠져 요청에 답하지 않음
- 앱이 DB 연결을 잃어 모든 요청에 500 오류
- 설정 파일이나 정적 파일이 사라져 403 · 404만 돌려줌
- JVM이 메모리 부족으로 GC만 돌며 거의 멈춤

헬스 체크는 컨테이너 **안에서** 명령을 주기적으로 실행하고, 종료 코드로 상태를 판단합니다.

| 종료 코드 | 뜻 |
|---|---|
| `0` | 성공(healthy) |
| `1` | 실패(unhealthy) |
| `2` | 예약됨. 쓰지 않습니다 |

그래서 명령 끝에 `|| exit 1`을 붙여 "실패하면 무조건 1"로 맞추는 관용구를 씁니다.

### 상태 전이

```mermaid
stateDiagram-v2
  [*] --> starting: 컨테이너 시작
  starting --> healthy: 검사 1번 성공
  starting --> unhealthy: start-period 이후 retries 번 연속 실패
  healthy --> unhealthy: retries 번 연속 실패
  unhealthy --> healthy: 검사 1번 성공
```

- 시작하면 `starting`입니다. 검사가 **한 번이라도 성공**하면 `healthy`가 됩니다.
- `healthy`에서 검사가 `retries`번 **연속** 실패하면 `unhealthy`가 됩니다.
- `unhealthy`에서도 검사는 계속되고, 한 번 성공하면 바로 `healthy`로 돌아옵니다.
- `start-period` 동안의 실패는 연속 실패 횟수에 세지 않습니다(그 동안 성공하면 바로 `healthy`).

### docker run으로 헬스 체크 걸기

nginx에 "자기 자신에게 웹 요청을 보내 보는" 헬스 체크를 겁니다. 여기서는 alpine 계열 이미지에 대부분 들어 있는 BusyBox `wget`을 씁니다.

::: code-group

```bash [bash]
docker run -d --name dw-d-hc -p 9337:80 \
  --health-cmd "wget -qO- http://localhost/ >/dev/null || exit 1" \
  --health-interval 5s --health-timeout 3s \
  --health-retries 2 --health-start-period 10s \
  nginx:1.27-alpine
```

```powershell [PowerShell]
docker run -d --name dw-d-hc -p 9337:80 `
  --health-cmd "wget -qO- http://localhost/ >/dev/null || exit 1" `
  --health-interval 5s --health-timeout 3s `
  --health-retries 2 --health-start-period 10s `
  nginx:1.27-alpine
```

:::

| 옵션 | 기본값 | 뜻 |
|---|---|---|
| `--health-cmd` | 없음 | 검사 명령. 셸(`/bin/sh -c`)로 실행됩니다 |
| `--health-interval` | 30s | 검사 간격 |
| `--health-timeout` | 30s | 검사 하나가 이 시간보다 오래 걸리면 실패로 봄 |
| `--health-retries` | 3 | 몇 번 연속 실패하면 unhealthy인가 |
| `--health-start-period` | 0s | 시작 직후 실패를 세지 않는 준비 시간 |
| `--health-start-interval` | 5s | 준비 시간 동안의 검사 간격(Engine 25.0부터) |
| `--no-healthcheck` | | 이미지에 적힌 HEALTHCHECK를 끔 |

`docker ps`로 상태를 봅니다. 바로 볼 때와 몇 초 뒤를 비교합니다.

```bash
docker ps --filter name=dw-d-hc --format "{{.Names}} {{.Status}}"
```

```text
dw-d-hc Up Less than a second (health: starting)
```

```text
dw-d-hc Up 8 seconds (healthy)
```

`STATUS` 뒤 괄호 안에 헬스 상태가 붙습니다. 처음엔 `health: starting`, 첫 검사가 성공한 뒤 `healthy`가 되었습니다.

### unhealthy 만들어 보기

nginx 프로세스는 그대로 두고, 첫 화면 파일만 지워 "문은 열렸는데 장사는 안 되는" 상태를 만듭니다.

```bash
docker exec dw-d-hc rm /usr/share/nginx/html/index.html
```

약 10초(간격 5초 × 연속 실패 2번) 뒤에 봅니다.

```bash
docker ps --filter name=dw-d-hc --format "{{.Names}} {{.Status}}"
docker inspect dw-d-hc --format '{{.State.Health.Status}} streak={{.State.Health.FailingStreak}}'
```

```text
dw-d-hc Up 41 seconds (unhealthy)
unhealthy streak=3
```

- 프로세스는 살아 있어서 여전히 `Up`이지만 헬스 상태는 `unhealthy`입니다.
- `FailingStreak`는 현재 연속 실패 횟수입니다. 2번에서 unhealthy가 되었고, 확인하는 사이에 한 번 더 실패해 3입니다.

### 검사 기록 읽기

Docker는 최근 검사 결과 **5개**를 `State.Health.Log`에 남깁니다. 종료 코드와 출력만 뽑아 봅니다.

```bash
docker inspect dw-d-hc --format '{{range .State.Health.Log}}{{.ExitCode}} {{.Output}}{{println}}{{end}}'
```

```text
...
1 wget: server returned error: HTTP/1.1 403 Forbidden
```

- 앞쪽 기록은 줄였습니다. 실패 원인이 그대로 보입니다: `index.html`이 없어 nginx가 `403 Forbidden`을 돌려주었습니다.
- 명령의 표준 출력 · 표준 오류가 `Output`에 남으므로, 헬스 체크 명령이 **실패 이유를 짧게 찍도록** 만들면 장애 원인을 빨리 찾습니다.
- 전체 JSON은 아래처럼 `json` 함수로 봅니다. 각 기록에 `Start` · `End` 시각도 있습니다.

```bash
docker inspect dw-d-hc --format '{{json .State.Health}}'
```

`unhealthy`인 컨테이너만 골라 볼 수 있습니다.

```bash
docker ps --filter health=unhealthy --filter name=dw-d- --format "{{.Names}}"
```

```text
dw-d-hc
```

`--filter health=`에는 `starting`, `healthy`, `unhealthy`, `none`(헬스 체크 없음)을 쓸 수 있습니다.

### 다시 healthy로

파일을 다시 만들면 다음 검사에서 바로 돌아옵니다.

```bash
docker exec dw-d-hc sh -c 'echo ok > /usr/share/nginx/html/index.html'
docker ps --filter name=dw-d-hc --format "{{.Names}} {{.Status}}"
```

```text
dw-d-hc Up 49 seconds (healthy)
```

이 컨테이너에 저장된 헬스 체크 설정도 볼 수 있습니다. 시간은 나노초(10억분의 1초) 단위입니다.

```bash
docker inspect dw-d-hc --format '{{json .Config.Healthcheck}}'
docker rm -f dw-d-hc
```

```text
{"Test":["CMD-SHELL","wget -qO- http://localhost/ >/dev/null || exit 1"],"Interval":5000000000,"Timeout":3000000000,"StartPeriod":10000000000,"Retries":2}
dw-d-hc
```

`CMD-SHELL`은 "셸로 실행하는 명령"이라는 뜻입니다.

### 시간 계산

```mermaid
sequenceDiagram
  participant D as Docker 엔진
  participant C as 컨테이너
  Note over C: 시작 직후 starting
  D->>C: 검사 (start-period 안)
  C-->>D: 실패 (세지 않음)
  D->>C: 검사
  C-->>D: 성공
  Note over C: healthy
  D->>C: interval 마다 검사
  C-->>D: 실패 1
  D->>C: 검사
  C-->>D: 실패 2 (retries 도달)
  Note over C: unhealthy
```

그림처럼 고장이 난 뒤 `unhealthy`로 표시되기까지 대략 **`interval` × `retries`** (검사가 오래 걸리면 `timeout`까지 더해)가 걸립니다. 기본값(30초 × 3번)이면 고장을 알아차리는 데 1분 30초쯤 걸립니다. 너무 짧게 잡으면 잠깐의 지연에도 `unhealthy`가 되고, 검사 자체가 부하가 됩니다. 웹 서비스는 간격 10~30초, 재시도 3번 정도에서 시작해 조정하는 경우가 많습니다.

### Dockerfile에 HEALTHCHECK 넣기

이미지를 만드는 사람이 "이 앱은 이렇게 검사하면 된다"를 이미지에 적어 둘 수 있습니다.

```dockerfile [Dockerfile]
FROM nginx:1.27-alpine
# 자기 자신에게 HTTP 요청을 보내 응답이 오면 정상으로 봅니다
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
```

```bash
docker build -t dw-d-hc-web:1.0 .
docker image inspect dw-d-hc-web:1.0 --format '{{json .Config.Healthcheck}}'
```

```text
{"Test":["CMD-SHELL","wget -qO- http://127.0.0.1/ >/dev/null || exit 1"],"Interval":10000000000,"Timeout":3000000000,"StartPeriod":5000000000,"Retries":3}
```

이 이미지로 만든 컨테이너는 옵션 없이도 헬스 체크를 합니다. `--no-healthcheck`로 끌 수도 있습니다.

```bash
docker run -d --name dw-d-hc2 dw-d-hc-web:1.0
docker run -d --name dw-d-hc3 --no-healthcheck dw-d-hc-web:1.0
docker ps --filter name=dw-d-hc --format "{{.Names}} {{.Status}}"
```

```text
dw-d-hc3 Up 8 seconds
dw-d-hc2 Up 9 seconds (health: starting)
```

- `dw-d-hc3`은 헬스 체크가 꺼져 괄호가 없습니다.
- `dw-d-hc2`는 9초가 지났는데 아직 `starting`입니다. 이 위키 환경(Engine 25.0)에서 첫 검사가 시작 후 약 `interval`(10초) 뒤에 실행되었기 때문입니다. 조금 더 기다리면 `healthy`가 됩니다. 시작 직후 더 빨리 확인하고 싶다면 Engine 25.0부터 생긴 `--start-interval`(Dockerfile `HEALTHCHECK --start-interval=1s`)을 씁니다.

```bash
docker rm -f dw-d-hc2 dw-d-hc3
```

`HEALTHCHECK` 형식:

| 형식 | 예 |
|---|---|
| 셸 형식 | `HEALTHCHECK CMD wget -qO- http://127.0.0.1/ \|\| exit 1` |
| exec 형식 | `HEALTHCHECK CMD ["/app/healthcheck"]` (셸 없는 최소 이미지에서) |
| 끄기 | `HEALTHCHECK NONE` (부모 이미지의 검사를 끔) |

Dockerfile에는 `HEALTHCHECK`가 하나만 유효합니다. 여러 개 쓰면 마지막 것만 적용됩니다.

### 좋은 헬스 체크 명령

| 좋은 예 | 피할 예 |
|---|---|
| 앱이 제공하는 가벼운 상태 주소(`/health`, `/actuator/health`) | 무거운 페이지, DB 전체를 읽는 쿼리 |
| `127.0.0.1`(컨테이너 자신)로 요청 | 외부 도메인, 다른 서비스 주소 |
| 이미지에 이미 있는 도구(`wget`, `pg_isready`, `redis-cli ping`) | 검사만을 위해 도구를 따로 설치해 이미지가 커짐 |
| 짧은 `timeout` | timeout 없이 오래 매달리는 명령 |

데이터베이스 예:

| 이미지 | 헬스 체크 명령 예 |
|---|---|
| `postgres:15-alpine` | `pg_isready -U postgres` |
| `redis:7-alpine` | `redis-cli ping` |
| Spring Boot 앱 | `wget -qO- http://127.0.0.1:8080/actuator/health` |

::: warning 의존 서비스까지 검사에 넣지 않습니다
웹 앱의 헬스 체크가 DB까지 검사하면, DB가 잠깐 느려질 때 **모든 웹 컨테이너가 동시에 unhealthy**가 되고 오케스트레이터가 한꺼번에 재시작해 장애가 커질 수 있습니다. 헬스 체크는 "이 컨테이너가 스스로 요청을 받을 수 있는가"에 집중합니다. 의존 서비스 상태는 모니터링으로 따로 봅니다.
:::

### unhealthy가 되면 Docker가 하는 일과 하지 않는 일

| 환경 | unhealthy일 때 |
|---|---|
| `docker run` 단독 | **표시만 합니다.** 재시작하지 않습니다. `--restart`는 프로세스가 **종료될 때만** 동작합니다 |
| Docker Compose | `depends_on`의 `condition: service_healthy`로 시작 순서를 맞추는 데 씁니다. 자동 재시작은 하지 않습니다 |
| Docker Swarm | unhealthy 작업(task)을 교체합니다 |
| Kubernetes | Docker의 HEALTHCHECK를 쓰지 않고 자체 probe(liveness · readiness)를 씁니다 |

단독 컨테이너에서 unhealthy를 처리하려면 모니터링 도구가 `health_status` 이벤트를 보고 알림을 보내거나 재시작하게 만듭니다([모니터링](./05-monitoring)).

## 자주 하는 실수

### 1. 이미지에 없는 도구로 검사한다

`--health-cmd "curl -f http://localhost/ || exit 1"`처럼 검사 명령에 `curl`을 쓰면, `curl`이 없는 이미지에서는 검사가 매번 실패해 계속 `unhealthy`입니다. 예를 들어 `postgres:15-alpine`에서 같은 명령을 실행하면 다음과 같습니다.

```bash
docker run --rm postgres:15-alpine sh -c 'curl -f http://localhost/ || exit 1'
```

```text
sh: curl: not found
```

- **원인**: 이미지마다 들어 있는 도구가 다릅니다. 이 위키 환경에서 `nginx:1.27-alpine`에는 `curl`과 `wget`이 모두 있었지만, `postgres:15-alpine`에는 `wget`만 있었습니다. 이미지 버전에 따라 또 달라질 수 있습니다.
- **해결**: `docker run --rm 이미지 which curl wget`으로 먼저 확인하고 이미지에 있는 도구(BusyBox `wget`, `pg_isready` 등)를 씁니다. `Health.Log`의 `Output`에 `not found`가 보이면 이 경우입니다.

### 2. unhealthy인데 재시작될 거라 기대한다

```text
dw-d-hc Up 41 seconds (unhealthy)
```

- **원인**: 단독 컨테이너에서 헬스 체크는 상태 표시만 합니다. `--restart always`도 프로세스가 죽어야 동작합니다.
- **해결**: Swarm · Kubernetes 같은 오케스트레이터를 쓰거나, 모니터링으로 감지해 알림 · 재시작을 자동화합니다.

### 3. 준비 시간이 짧아 시작하자마자 unhealthy

JVM 앱처럼 뜨는 데 40초 걸리는 앱에 `start-period` 없이 `interval 5s`, `retries 3`을 걸면 15초 만에 `unhealthy`가 됩니다.

- **원인**: 앱이 아직 준비 중인데 실패를 세기 시작했습니다.
- **해결**: `--health-start-period 60s`처럼 실제 기동 시간보다 넉넉히 줍니다.

### 4. Git Bash에서 컨테이너 경로가 바뀐다

```text
rm: can't remove 'C:/Program Files/Git/usr/share/nginx/html/index.html': No such file or directory
```

- **원인**: Git Bash(MSYS)는 `/`로 시작하는 인자를 Windows 경로로 바꿔서 넘깁니다. 컨테이너 안 경로 `/usr/share/...`가 `C:/Program Files/Git/usr/share/...`로 바뀌었습니다.
- **해결**: `export MSYS_NO_PATHCONV=1`을 먼저 실행하거나, 경로를 `//usr/share/...`처럼 슬래시 두 개로 씁니다. PowerShell에서는 이 문제가 없습니다.

## 직접 해 보기

### 문제 1 ⭐ 상태 보기

본문처럼 `dw-d-hc`를 띄우고, `starting` → `healthy`로 바뀌는 것을 `docker ps`로 확인하세요.

::: details 정답 보기

본문의 `docker run` 명령 뒤에 `docker ps --filter name=dw-d-hc`를 몇 초 간격으로 실행합니다. `(health: starting)`에서 `(healthy)`로 바뀝니다.
:::

### 문제 2 ⭐ 기록 보기

`dw-d-hc`의 최근 검사 기록 중 종료 코드만 한 줄에 하나씩 출력하세요.

::: details 정답 보기

```bash
docker inspect dw-d-hc --format '{{range .State.Health.Log}}{{.ExitCode}}{{println}}{{end}}'
```

정상이면 `0`이 최대 5줄 나옵니다.
:::

### 문제 3 ⭐⭐ 고장 내고 고치기

`index.html`을 지워 `unhealthy`를 만들고, 실패 원인을 `Health.Log`에서 찾은 뒤 다시 `healthy`로 되돌리세요.

::: details 정답 보기

```bash
docker exec dw-d-hc rm /usr/share/nginx/html/index.html
docker ps --filter health=unhealthy --filter name=dw-d-
docker inspect dw-d-hc --format '{{range .State.Health.Log}}{{.Output}}{{end}}'
docker exec dw-d-hc sh -c 'echo ok > /usr/share/nginx/html/index.html'
```

원인은 `403 Forbidden`입니다. 파일을 되돌리면 다음 검사에서 `healthy`가 됩니다. Git Bash에서는 `MSYS_NO_PATHCONV=1`을 먼저 설정합니다.
:::

### 문제 4 ⭐⭐ PostgreSQL 헬스 체크

`postgres:15-alpine`을 `pg_isready`로 검사하는 `docker run` 명령을 쓰세요(간격 5초, 준비 시간 20초, 메모리 256MB).

::: details 정답 보기

```bash
docker run -d --name dw-d-pg --memory 256m -e POSTGRES_PASSWORD=example-only-password --health-cmd "pg_isready -U postgres || exit 1" --health-interval 5s --health-start-period 20s postgres:15-alpine
docker ps --filter name=dw-d-pg
docker rm -f dw-d-pg
```

비밀번호는 실습용 예시 값이며 실제로는 환경 변수 파일이나 시크릿으로 넘깁니다.
:::

### 문제 5 ⭐⭐⭐ 감지 시간 설계

한빛 카페 주문 API가 멈춘 뒤 **30초 안에** `unhealthy`로 표시되고, 기동에는 최대 45초가 걸립니다. 검사 하나는 보통 0.1초 걸립니다. `HEALTHCHECK` 한 줄을 설계하세요.

::: details 정답 보기

예:

```dockerfile
HEALTHCHECK --interval=8s --timeout=2s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health >/dev/null || exit 1
```

간격 8초 × 3번 = 약 24초(검사가 timeout까지 걸려도 약 30초)에 감지합니다. 기동 45초보다 넉넉한 60초를 준비 시간으로 둡니다.
:::

## 확인 퀴즈

1. 헬스 체크 명령이 성공 · 실패를 알리는 방법은?
2. 상태 세 가지와 처음 상태는?
3. `--health-interval 5s --health-retries 2`이면 고장 후 대략 몇 초 뒤 unhealthy가 되나요?
4. 단독 컨테이너가 unhealthy가 되면 Docker가 자동으로 재시작하나요?
5. 검사 실패 이유는 어디서 보나요?

::: details 정답 보기

1. 종료 코드입니다. 0은 성공, 1은 실패입니다.
2. `starting`, `healthy`, `unhealthy`. 처음은 `starting`입니다.
3. 약 10초입니다(5초 × 2번).
4. 하지 않습니다. 표시만 합니다.
5. `docker inspect`의 `State.Health.Log`(최근 5개, 종료 코드와 출력)입니다.
:::

## 정리

- `Up`은 프로세스가 살아 있다는 뜻일 뿐이고, 헬스 체크가 "실제로 일하는가"를 봅니다.
- `--health-cmd`나 Dockerfile `HEALTHCHECK`로 걸고, 종료 코드 0/1로 판단합니다. `|| exit 1`을 붙입니다.
- 상태는 `starting` → `healthy` ⇄ `unhealthy`이고, `retries`번 연속 실패해야 unhealthy가 됩니다. `start-period`로 기동 시간을 봐줍니다.
- `docker inspect`의 `State.Health`에서 상태 · 연속 실패 · 최근 5개 기록을, `docker ps --filter health=`로 상태별 목록을 봅니다.
- 단독 컨테이너는 unhealthy여도 재시작하지 않으므로 오케스트레이터나 모니터링과 함께 씁니다.

## 다음 단계

[정리와 디스크 관리: df · prune](./04-cleanup-disk)에서 쌓여 가는 이미지 · 컨테이너 · 볼륨 · 빌드 캐시가 디스크를 얼마나 쓰는지 보고, 다른 프로젝트를 건드리지 않고 안전하게 정리하는 법을 배웁니다.
