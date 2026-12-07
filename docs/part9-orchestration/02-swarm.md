---
title: Docker Swarm 맛보기
---

# Docker Swarm 맛보기

<LessonMeta level="실전" :minutes="45" prev="오케스트레이터가 스케줄링 · 자가 치유 · 스케일 · 롤링 업데이트를 해 주며, 원하는 상태를 선언하면 조정 루프가 지킨다는 것을 배웠습니다." />

## 이번에 배울 것

- Docker Swarm이 무엇이고, Docker 엔진의 "Swarm 모드"가 무슨 뜻인지
- 실습 전 안전 확인: 이미 Swarm 모드인지 `docker info`로 보기
- `docker swarm init`으로 PC 한 대짜리 Swarm 만들기, `docker node ls`
- `docker service create --replicas`로 레플리카 3개 띄우기
- 컨테이너를 지워도 다시 살아나는 **자가 치유** 직접 보기
- `docker service scale`, `docker service update`(롤링 업데이트), `docker service rollback`
- `docker stack deploy`로 compose 파일을 Swarm에 배포하기와 Compose와의 차이
- 실습 후 `docker swarm leave --force`로 원래대로 되돌리기

## 먼저 알아 둘 것

- [오케스트레이션이 왜 필요한가](./01-why-orchestration)의 낱말: 노드, 매니저, 워커, 레플리카, 롤링 업데이트
- [Compose의 deploy.resources](../part5-compose/06-dev-environment)와 compose.yaml 구조
- 실습 환경: Docker Desktop(Engine 25.0.3), PC 한 대. 여러 대 클러스터는 이 위키 환경에서 만들지 않았습니다.
- 실습 폴더: `C:\docker-practice\swarm`(macOS·Linux `~/docker-practice/swarm`)

::: warning 이 레슨은 Docker 엔진의 모드를 바꿉니다
`docker swarm init`은 내 Docker 엔진을 Swarm 모드로 바꾸고, 실습이 끝나면 `docker swarm leave --force`로 되돌립니다. 회사 PC·공용 서버처럼 **다른 사람이 Swarm을 쓰고 있을 수 있는 환경**에서는 반드시 아래 "0단계" 확인을 먼저 하고, 이미 Swarm 모드라면 init/leave 없이 읽기만 합니다. 이미 쓰고 있는 Swarm에서 `leave --force`를 하면 그 위의 서비스가 모두 사라집니다.
:::

## 비유로 이해하기

Swarm(스웜)은 영어로 "벌 떼"입니다. 벌집에는 여왕벌과 일벌이 있습니다.

- **매니저 노드**는 여왕벌입니다. "꽃밭에 일벌 3마리를 보내라"는 계획을 세우고 기억합니다.
- **워커 노드**는 일벌이 사는 벌집 칸입니다. 실제로 일(컨테이너)을 합니다.
- **서비스**는 "꽃밭에 늘 3마리"라는 **임무**이고, **태스크(task)** 는 그 임무를 맡은 일벌 한 마리(컨테이너 하나)입니다.
- 일벌 한 마리가 사라지면 여왕벌이 곧바로 새 일벌을 보냅니다(자가 치유).

이 레슨에서는 벌집이 하나뿐입니다. PC 한 대가 여왕벌이면서 일벌 칸 노릇까지 합니다.

## 개념 설명

### Docker Swarm이란

Docker Swarm(정식 이름은 Swarm mode)은 **Docker 엔진에 들어 있는 오케스트레이터**입니다. 따로 설치할 것이 없고, `docker swarm init` 한 줄로 켭니다. compose 파일 형식을 거의 그대로 쓸 수 있어 Docker를 아는 사람이 오케스트레이션을 가장 빨리 맛볼 수 있습니다.

| 낱말 | Swarm에서의 뜻 | Compose와 비교 |
|---|---|---|
| 노드(node) | Swarm에 참여한 Docker 엔진 하나 | (Compose는 엔진 하나뿐) |
| 서비스(service) | "이 이미지로 레플리카 N개"라는 원하는 상태 | compose의 `services:` 하나 |
| 태스크(task) | 서비스가 만든 컨테이너 하나 | 컨테이너 `프로젝트-서비스-1` |
| 스택(stack) | compose 파일로 한꺼번에 배포한 서비스 묶음 | Compose 프로젝트 |
| overlay 네트워크 | 여러 노드에 걸친 가상 네트워크 | `프로젝트_default`(bridge) |

```mermaid
flowchart TD
  cli["docker service create<br/>docker stack deploy"] --> mgr["매니저 노드<br/>원하는 상태 저장 (Raft)"]
  mgr --> svc["서비스 dw-e-web<br/>replicas: 3"]
  svc --> t1["태스크 dw-e-web.1"]
  svc --> t2["태스크 dw-e-web.2"]
  svc --> t3["태스크 dw-e-web.3"]
  t1 --> c1["컨테이너"]
  t2 --> c2["컨테이너"]
  t3 --> c3["컨테이너"]
```

명령은 매니저 노드로 갑니다. 매니저는 서비스의 원하는 상태를 저장하고(여러 매니저끼리는 Raft라는 합의 방식으로 같은 상태를 나눠 가집니다), 레플리카 수만큼 태스크를 만들어 노드에 배정합니다. 태스크 하나가 컨테이너 하나입니다.

::: info Swarm의 현재 위치
작성 시점(2026-11) 기준으로 Swarm mode는 Docker Engine에 포함되어 계속 유지되고 있지만, 새로 시작하는 대규모 프로젝트는 대부분 Kubernetes를 고릅니다. 이 레슨은 Swarm을 **오케스트레이션 개념을 몸으로 익히는 도구**로 씁니다. 운영 도입을 검토한다면 최신 공식 문서와 팀의 상황을 함께 따져 봅니다.
:::

### 0단계: 이미 Swarm 모드인지 확인

```bash
docker info --format '{{.Swarm.LocalNodeState}}'
```

```text
inactive
```

| 값 | 뜻 | 이 레슨에서 |
|---|---|---|
| `inactive` | Swarm 모드가 아님 | 아래 실습 진행 |
| `active` | 이미 Swarm에 참여 중 | **init/leave 하지 말고** 읽기만 |
| `pending` · `error` 등 | 참여 중이거나 문제 상태 | 손대지 말고 관리자에게 확인 |

PowerShell에서도 같은 명령이 동작합니다. 위 명령은 중괄호 템플릿을 쓰므로 블록 그대로 복사해 칩니다. 템플릿 없이 `docker info`만 쳐서 `Swarm:` 줄을 찾아도 됩니다.

### 1단계: Swarm 시작

```bash
docker swarm init
```

```text
Swarm initialized: current node (ynkdhham4s5wmdp7gyx2d2zge) is now a manager.

To add a worker to this swarm, run the following command:

    docker swarm join --token SWMTKN-... 192.168.0.10:2377

To add a manager to this swarm, run 'docker swarm join-token manager' and follow the instructions.
```

- 이 PC의 엔진이 **매니저**가 되었습니다. 괄호 안은 노드 ID로, 실행할 때마다 다릅니다.
- `docker swarm join --token ...`은 다른 서버를 워커로 붙일 때 그 서버에서 칠 명령입니다. 토큰(`SWMTKN-...`)은 클러스터에 들어오는 열쇠이므로 **문서나 메신저에 그대로 붙이지 않습니다.** 여기서는 가렸고, IP도 예시 값으로 바꿨습니다.
- 2377번 포트는 Swarm 매니저가 쓰는 포트입니다.

이 위키 환경에서는 다른 서버를 붙이지 않았습니다. PC 한 대에서는 매니저가 워커 역할도 함께 합니다.

::: tip 네트워크 주소가 여러 개일 때
PC에 네트워크 카드가 여러 개면 `could not choose an IP address to advertise` 같은 오류가 날 수 있습니다. 그때는 `docker swarm init --advertise-addr 192.168.0.10`처럼 다른 노드가 접속할 주소를 직접 적습니다. 이 위키 환경(Docker Desktop)에서는 옵션 없이 바로 됐습니다.
:::

```bash
docker node ls
```

```text
ID                            HOSTNAME         STATUS    AVAILABILITY   MANAGER STATUS   ENGINE VERSION
ynkdhham4s5wmdp7gyx2d2zge *   docker-desktop   Ready     Active         Leader           25.0.3
```

- `*`는 지금 명령을 받은 노드(이 PC)입니다.
- `MANAGER STATUS`가 `Leader`: 매니저 중 대표입니다. 매니저가 하나뿐이니 당연히 리더입니다.
- Docker Desktop의 엔진은 `docker-desktop`이라는 가상 머신 안에서 돌기 때문에 HOSTNAME이 이렇게 나옵니다.

### 2단계: 서비스 만들기(레플리카 3개)

나중에 버전을 올리는 실습을 하려고 일부러 한 단계 낮은 `nginx:1.26-alpine`으로 시작합니다.

::: code-group

```bash [bash]
docker service create --name dw-e-web --replicas 3 \
  --publish 9353:80 --limit-memory 64m nginx:1.26-alpine
```

```powershell [PowerShell]
docker service create --name dw-e-web --replicas 3 `
  --publish 9353:80 --limit-memory 64m nginx:1.26-alpine
```

:::

```text
...
verify: Waiting 1 seconds to verify that tasks are stable...
verify: Service converged
```

앞부분(서비스 ID와 진행 막대)은 줄였습니다. `Service converged`는 "원하는 상태(3개)에 실제 상태가 수렴했다"는 뜻입니다.

| 옵션 | 뜻 | docker run과 비교 |
|---|---|---|
| `--name dw-e-web` | 서비스 이름 | `--name` |
| `--replicas 3` | 같은 컨테이너 3개 | (없음) |
| `--publish 9353:80` | 9353번을 서비스의 80번으로 | `-p 9353:80` |
| `--limit-memory 64m` | 태스크마다 메모리 한도 | `--memory 64m` |

```bash
docker service ls
```

```text
ID             NAME       MODE         REPLICAS   IMAGE               PORTS
srs3cj2aanx1   dw-e-web   replicated   3/3        nginx:1.26-alpine   *:9353->80/tcp
```

`REPLICAS 3/3`은 "원하는 3개 중 3개 실행 중"입니다.

```bash
docker service ps dw-e-web
```

```text
ID             NAME         IMAGE               NODE             DESIRED STATE   CURRENT STATE           ERROR     PORTS
70plvv06vwwt   dw-e-web.1   nginx:1.26-alpine   docker-desktop   Running         Running 6 seconds ago             
ppxkjr397ri9   dw-e-web.2   nginx:1.26-alpine   docker-desktop   Running         Running 6 seconds ago             
jlonn0vkpr73   dw-e-web.3   nginx:1.26-alpine   docker-desktop   Running         Running 6 seconds ago             
```

태스크 3개가 모두 `docker-desktop` 노드에서 돕니다. 노드가 여러 개였다면 `NODE` 칸이 서로 달랐을 것입니다.

```bash
curl -s -o /dev/null -w "%{http_code}\n" localhost:9353
```

```text
200
```

### 라우팅 메시(routing mesh)

`--publish 9353:80`으로 연 포트는 Swarm의 **라우팅 메시**를 거칩니다. 어느 노드의 9353번으로 들어오든, Swarm이 살아 있는 태스크 중 하나로 요청을 보내 줍니다.

```mermaid
flowchart LR
  user["요청 localhost:9353"] --> mesh["ingress 라우팅 메시"]
  mesh --> t1["dw-e-web.1"]
  mesh --> t2["dw-e-web.2"]
  mesh --> t3["dw-e-web.3"]
```

요청은 Swarm이 만든 `ingress` 네트워크를 지나 세 태스크 중 하나로 나뉘어 갑니다. Compose에서는 같은 포트를 컨테이너 세 개가 동시에 쓸 수 없었지만, Swarm에서는 서비스가 포트를 하나 열고 그 뒤의 레플리카로 나눠 줍니다.

### 3단계: 자가 치유 보기

태스크 1번의 컨테이너를 **손으로 지워** 봅니다. 컨테이너 이름은 `서비스명.번호.태스크ID` 형식입니다.

```bash
docker ps --filter name=dw-e-web.1 --format '{{.Names}}'
```

```text
dw-e-web.1.70plvv06vwwtmnk22x5s8knzo
```

```bash
docker rm -f dw-e-web.1.70plvv06vwwtmnk22x5s8knzo
```

이름은 실행할 때마다 다르므로 앞 명령의 출력을 복사해 씁니다. 몇 초 뒤 태스크 목록을 봅니다.

```bash
docker service ps dw-e-web
```

```text
NAME             IMAGE               DESIRED STATE   CURRENT STATE            ERROR
dw-e-web.1       nginx:1.26-alpine   Running         Running 2 seconds ago    
 \_ dw-e-web.1   nginx:1.26-alpine   Shutdown        Failed 8 seconds ago     "task: non-zero exit (137)"
dw-e-web.2       nginx:1.26-alpine   Running         Running 22 seconds ago   
dw-e-web.3       nginx:1.26-alpine   Running         Running 22 seconds ago   
```

출력 칸을 일부만 남겼습니다(`--format`으로 이름·이미지·상태·오류만 골라 봤습니다).

- `\_ dw-e-web.1 ... Failed ... (137)`: 우리가 강제로 지운 옛 태스크입니다. 137은 SIGKILL로 죽었다는 뜻입니다.
- 맨 위 `dw-e-web.1 ... Running 2 seconds ago`: Swarm이 **새로 띄운** 태스크입니다.

아무도 명령하지 않았는데 개수가 다시 3개로 맞춰졌습니다. 이것이 01 레슨에서 본 조정 루프와 자가 치유입니다. 그 사이에도 나머지 두 태스크가 요청을 받았으므로 `curl`은 계속 `200`을 돌려줍니다.

::: tip Swarm 아래에서 개수를 바꾸려면
`docker rm`으로 지워도 다시 살아나므로, Swarm 서비스의 컨테이너는 손으로 지우지 않습니다. 개수를 바꾸고 싶으면 **원하는 상태**를 바꿉니다(다음 단계의 `scale`).
:::

### 4단계: 스케일

```bash
docker service scale dw-e-web=2
```

```text
...
verify: Waiting 1 seconds to verify that tasks are stable...
verify: Service converged
```

```bash
docker service ls
```

```text
NAME       REPLICAS   IMAGE
dw-e-web   2/2        nginx:1.26-alpine
```

3개에서 2개로 줄었습니다. 늘릴 때도 같습니다(`dw-e-web=5`). `docker service update --replicas 2 dw-e-web`도 같은 일을 합니다. 이 위키는 PC 자원을 아끼려고 줄이는 방향으로 실습했습니다.

### 5단계: 롤링 업데이트

이미지를 `nginx:1.27-alpine`으로 바꿉니다. 한 번에 1개씩(`--update-parallelism 1`), 하나 바꾸고 5초 쉬고(`--update-delay 5s`) 다음 것을 바꿉니다.

```bash
docker service update --image nginx:1.27-alpine --update-parallelism 1 --update-delay 5s dw-e-web
```

```text
...
verify: Waiting 1 seconds to verify that tasks are stable...
verify: Service converged
```

```bash
docker service ps dw-e-web
```

```text
NAME             IMAGE               DESIRED STATE   CURRENT STATE
dw-e-web.1       nginx:1.27-alpine   Running         Running 15 seconds ago
 \_ dw-e-web.1   nginx:1.26-alpine   Shutdown        Shutdown 16 seconds ago
 \_ dw-e-web.1   nginx:1.26-alpine   Shutdown        Failed 41 seconds ago
dw-e-web.2       nginx:1.27-alpine   Running         Running 5 seconds ago
 \_ dw-e-web.2   nginx:1.26-alpine   Shutdown        Shutdown 6 seconds ago
```

- `dw-e-web.1`이 먼저 1.27로 바뀌고(15초 전), 약 10초 뒤에 `dw-e-web.2`가 바뀌었습니다(5초 전). **한 번에 하나씩**, 사이에 쉬는 시간을 두고 바꿨다는 것이 시각으로 보입니다.
- 옛 태스크는 `Shutdown`으로 기록이 남습니다. 맨 아래 `Failed`는 3단계에서 지운 것입니다.

```mermaid
sequenceDiagram
  participant M as 매니저
  participant T1 as 태스크1
  participant T2 as 태스크2
  M->>T1: 1.26 중지
  M->>T1: 1.27로 새로 시작
  Note over M: update-delay 5초 대기
  M->>T2: 1.26 중지
  M->>T2: 1.27로 새로 시작
  Note over M: Service converged
```

매니저는 태스크 1을 새 버전으로 바꾼 뒤 5초를 기다렸다가 태스크 2를 바꿉니다. 바꾸는 동안 다른 태스크가 요청을 받습니다.

자주 쓰는 업데이트 옵션입니다.

| 옵션 | 뜻 |
|---|---|
| `--update-parallelism N` | 한 번에 바꿀 태스크 수 |
| `--update-delay 5s` | 묶음 사이 대기 시간 |
| `--update-order start-first` | 새 태스크를 먼저 띄우고 옛 것을 내림(기본은 `stop-first`) |
| `--update-failure-action rollback` | 업데이트 실패 시 자동 롤백(기본은 `pause`) |
| `--update-monitor 30s` | 바꾼 뒤 이 시간 동안 지켜보고 실패를 판단 |

헬스 체크(`--health-cmd` 또는 이미지의 `HEALTHCHECK`)가 있으면 Swarm은 새 태스크가 healthy가 되어야 다음으로 넘어갑니다. 운영에서는 헬스 체크와 `--update-failure-action rollback`을 함께 쓰는 것이 안전합니다.

### 6단계: 롤백

새 버전에 문제가 있다고 가정하고 이전 설정으로 되돌립니다.

```bash
docker service rollback dw-e-web
```

```text
...
verify: Waiting 1 seconds to verify that tasks are stable...
verify: Service converged
```

```bash
docker service ls
```

```text
NAME       REPLICAS   IMAGE
dw-e-web   2/2        nginx:1.26-alpine
```

이미지가 다시 1.26이 되었습니다. Swarm은 서비스의 **바로 이전 설정**을 기억하고 있어서, 이전 태그를 몰라도 한 줄로 돌아갑니다. 상태는 서비스 정보에서도 확인할 수 있습니다.

```bash
docker service inspect dw-e-web --format '{{.UpdateStatus.State}} {{.UpdateStatus.Message}}'
```

```text
rollback_completed rollback completed
```

::: warning 롤백은 한 단계만
`rollback`은 "바로 직전 설정"으로만 돌아갑니다. 두 번 연속 `rollback`하면 다시 1.27로 돌아옵니다(직전의 직전이 아니라, 롤백 직전 설정으로 돌아가기 때문). 여러 단계 이전으로 가려면 `docker service update --image 원하는태그`로 명시합니다. 배포한 태그를 기록해 두는 습관이 중요합니다.
:::

서비스를 지웁니다.

```bash
docker service rm dw-e-web
```

```text
dw-e-web
```

### 7단계: docker stack deploy

서비스를 하나씩 `docker service create`로 만드는 대신, **compose 파일로 여러 서비스를 한 번에** 배포할 수 있습니다. 이것이 스택(stack)입니다.

```yaml [stack.yaml]
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "9354:80"
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 64m
      update_config:
        parallelism: 1
        delay: 5s
      restart_policy:
        condition: on-failure
  cache:
    image: redis:7-alpine
    depends_on: [web]
    deploy:
      replicas: 1
      resources:
        limits:
          memory: 64m
```

Compose에서는 `deploy:` 아래 중 `resources` 정도만 썼지만, 스택에서는 `replicas`, `update_config`, `restart_policy`, `placement`(어느 노드에 둘지)까지 모두 의미가 있습니다.

```bash
docker stack deploy -c stack.yaml dw-e-shop
```

```text
Creating network dw-e-shop_default
Creating service dw-e-shop_web
Creating service dw-e-shop_cache
```

이름 규칙이 Compose와 비슷합니다. 스택 이름 `dw-e-shop` 뒤에 `_서비스명`이 붙습니다.

```bash
docker stack services dw-e-shop
```

```text
ID             NAME              MODE         REPLICAS   IMAGE               PORTS
utls8n3pukzy   dw-e-shop_cache   replicated   1/1        redis:7-alpine      
de7lij27an6x   dw-e-shop_web     replicated   2/2        nginx:1.27-alpine   *:9354->80/tcp
```

```bash
docker network ls --filter name=dw-e-shop
```

```text
NETWORK ID     NAME                DRIVER    SCOPE
zno4m1tskgnu   dw-e-shop_default   overlay   swarm
```

Compose의 `프로젝트_default`는 `bridge`·`local`이었지만, 스택의 기본 네트워크는 **`overlay`·`swarm`** 입니다. 여러 노드에 흩어진 컨테이너를 하나의 네트워크로 묶는 드라이버입니다. 서비스 이름(`web`, `cache`)으로 서로를 찾는 것은 Compose와 같습니다.

### Compose와 stack의 차이

| 항목 | `docker compose up` | `docker stack deploy` |
|---|---|---|
| 범위 | 엔진 한 대 | Swarm 클러스터 |
| `build:` | 지원 | **지원 안 함.** 레지스트리 이미지만 |
| `depends_on` | 시작 순서·조건 | **무시**(위 실습에서도 별도 메시지 없이 무시됨) |
| `deploy.replicas` · `update_config` | 일부만 의미 | 모두 적용 |
| `container_name` | 지원 | 지원 안 함 |
| `.env` 자동 읽기 | 함 | **하지 않음**(셸 환경 변수만 치환) |
| 기본 네트워크 | bridge | overlay |
| 비밀 값 | 환경 변수·파일 | `docker secret`(암호화 저장) 사용 가능 |

`depends_on`이 무시된다는 점이 중요합니다. 오케스트레이터 환경에서는 서비스가 **어떤 순서로 떠도, 다른 서비스가 잠시 없어도** 버티도록 앱이 재시도해야 합니다([depends_on과 healthcheck](../part5-compose/04-depends-healthcheck) 레슨의 "depends_on이 하지 않는 일").

### 8단계: 정리하고 Swarm 끄기

```bash
docker stack rm dw-e-shop
```

```text
Removing service dw-e-shop_cache
Removing service dw-e-shop_web
Removing network dw-e-shop_default
```

이제 Swarm 모드를 끕니다. **0단계에서 `inactive`였던 경우에만** 합니다.

```bash
docker swarm leave --force
```

```text
Node left the swarm.
```

```bash
docker info --format '{{.Swarm.LocalNodeState}}'
```

```text
inactive
```

원래 상태(`inactive`)로 돌아왔습니다. 매니저 노드는 클러스터 정보를 들고 있으므로 `--force` 없이는 떠날 수 없습니다. 혼자 쓰는 실습 Swarm이라 `--force`로 정리했습니다.

::: danger 운영 Swarm에서 leave --force 금지
`docker swarm leave --force`를 매니저 노드에서 실행하면 그 노드가 가진 클러스터 상태가 사라지고, 매니저가 하나뿐인 클러스터라면 서비스·시크릿·설정이 모두 사라집니다. 실습용으로 직접 만든 Swarm에서만 씁니다.
:::

## 자주 하는 실수

### 1. 이미 Swarm인 엔진에서 init

```text
Error response from daemon: This node is already part of a swarm. Use "docker swarm leave" to leave this swarm and join another one.
```

- **원인**: 이미 Swarm 모드입니다. 누군가 쓰고 있을 수 있습니다.
- **해결**: 직접 만든 실습 Swarm이 확실할 때만 `leave`합니다. 아니면 그대로 두고, 기존 Swarm에서 `dw-e-` 이름의 서비스만 만들어 실습하거나 읽기만 합니다. (이 메시지는 Docker 공식 오류 문구이며, 이 위키 환경에서는 다른 Swarm을 건드리지 않기 위해 재현하지 않았습니다.)

### 2. Swarm이 아닌데 service 명령

```text
Error response from daemon: This node is not a swarm manager. Use "docker swarm init" or "docker swarm join" to connect this node to swarm and try again.
```

- **원인**: `docker service`, `docker stack`, `docker node` 명령은 Swarm 매니저에서만 됩니다. `leave` 뒤에 다시 쳤거나, 워커 노드에서 쳤습니다.
- **해결**: 매니저 노드에서 실행합니다. 실습이라면 0단계부터 다시 합니다. (위 메시지는 `leave` 뒤에 `docker service ls`를 쳐서 재현한 것입니다.)

### 3. stack에 build만 있는 서비스

`docker stack deploy`에 `build:`만 있고 `image:`가 없는 파일을 넣으면 서비스를 만들지 못합니다.

- **원인**: 스택은 빌드하지 않습니다. 모든 노드가 같은 이미지를 레지스트리에서 받아야 합니다.
- **해결**: 이미지를 빌드해 레지스트리에 올리고([레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)) `image:`에 태그를 적습니다.

### 4. 지워도 자꾸 살아나는 컨테이너

`docker rm -f`로 지웠는데 같은 이름 앞부분의 컨테이너가 또 떠 있습니다(오류 없음).

- **원인**: Swarm 서비스의 태스크입니다. 자가 치유가 원하는 개수를 맞추고 있습니다.
- **해결**: `docker service scale 서비스=0` 또는 `docker service rm 서비스`로 원하는 상태를 바꿉니다. 스택이면 `docker stack rm 스택`.

## 직접 해 보기

모든 문제는 0단계 확인 후 `inactive`였던 환경에서, 실습이 끝나면 `docker swarm leave --force`로 되돌린다는 전제입니다.

### 문제 1 ⭐

`redis:7-alpine`으로 레플리카 2개짜리 서비스 `dw-e-cache`를 만들고(메모리 64MB, 포트 공개 없음), 상태를 확인한 뒤 지우세요.

::: details 정답 보기

```bash
docker service create --name dw-e-cache --replicas 2 --limit-memory 64m redis:7-alpine
docker service ls
docker service ps dw-e-cache
docker service rm dw-e-cache
```
:::

### 문제 2 ⭐

`dw-e-web`이 3개 떠 있을 때, 개수를 1개로 줄이는 명령 두 가지를 쓰세요.

::: details 정답 보기
`docker service scale dw-e-web=1` 또는 `docker service update --replicas 1 dw-e-web`입니다.
:::

### 문제 3 ⭐⭐

새 태스크를 **먼저 띄우고** 옛 태스크를 내리도록, 그리고 실패하면 자동으로 롤백하도록 이미지를 업데이트하는 명령을 쓰세요.

::: details 정답 보기

```bash
docker service update --image nginx:1.27-alpine --update-order start-first --update-failure-action rollback dw-e-web
```
:::

### 문제 4 ⭐⭐

`docker service rollback dw-e-web`을 두 번 연속 실행하면 이미지는 무엇이 되나요? 1.26 → 1.27로 업데이트한 상태에서 시작한다고 합니다.

::: details 정답 보기
첫 번째 롤백으로 1.26, 두 번째 롤백으로 다시 1.27이 됩니다. 롤백은 "직전 설정"과 현재를 바꾸는 동작이기 때문입니다.
:::

### 문제 5 ⭐⭐⭐

Part 5의 [개발 환경 compose.yaml](../part5-compose/06-dev-environment)을 스택으로 배포하려면 무엇을 바꿔야 하는지 세 가지 이상 쓰세요.

::: details 정답 보기
① `web`의 `build:`를 빼고 레지스트리에 올린 `image:`만 남긴다, ② `.env`를 자동으로 읽지 않으므로 셸 환경 변수로 넘기거나, 비밀번호는 `docker secret`과 `secrets:`로 바꾼다, ③ `depends_on`이 무시되므로 앱이 DB 연결을 재시도하게 한다, ④ `db`는 로컬 볼륨이 노드를 따라가지 않으므로 `deploy.placement.constraints`로 노드를 고정한다, ⑤ `profiles`·`develop.watch` 같은 개발용 설정은 빼고, `127.0.0.1:` 포트 바인딩 대신 라우팅 메시 방식의 포트 공개를 검토한다.
:::

## 확인 퀴즈

1. Swarm에서 서비스와 태스크의 관계는 무엇인가요?
2. `docker swarm init` 전에 `docker info`로 무엇을 확인하나요? 왜인가요?
3. Swarm 서비스의 컨테이너를 `docker rm -f`로 지우면 어떻게 되나요?
4. `docker stack deploy`에서 무시되거나 지원되지 않는 compose 키 두 가지는?
5. 스택의 기본 네트워크 드라이버는 무엇인가요?

::: details 정답 보기
1. 서비스는 "이 이미지로 N개"라는 원하는 상태이고, 태스크는 그 서비스가 만든 컨테이너 하나하나입니다.
2. `Swarm.LocalNodeState`가 `inactive`인지 확인합니다. 이미 Swarm이라면 다른 사람이 쓰고 있을 수 있어 init/leave를 하면 안 되기 때문입니다.
3. Swarm이 원하는 개수를 맞추려고 새 태스크를 띄웁니다(자가 치유).
4. `build`(지원 안 함), `depends_on`(무시), `container_name`(지원 안 함) 등입니다.
5. `overlay`입니다.
:::

## 정리

- Swarm은 Docker 엔진에 들어 있는 오케스트레이터입니다. `docker swarm init`으로 켜고, 실습 후 `docker swarm leave --force`로 끕니다. 켜기 전에 `docker info`로 이미 Swarm인지 확인합니다.
- `docker service create --replicas`로 원하는 상태를 선언하면, 컨테이너를 지워도 Swarm이 다시 띄웁니다.
- `scale`로 개수를, `update`로 버전을 한 개씩 바꾸고(롤링 업데이트), `rollback`으로 직전 설정으로 돌아갑니다.
- `docker stack deploy`는 compose 파일을 Swarm에 배포합니다. `build`는 안 되고 `depends_on`은 무시되며, 네트워크는 overlay입니다.

## 다음 단계

Swarm에서 익힌 서비스 · 레플리카 · 롤링 업데이트 개념은 Kubernetes에서 이름만 바뀌어 그대로 나옵니다. [Kubernetes로 넘어가는 다리](./03-to-kubernetes)로 갑니다.
