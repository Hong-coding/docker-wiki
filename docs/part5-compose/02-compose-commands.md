---
title: 'Compose 명령: up · down · ps · logs · exec · build'
---

# Compose 명령: up · down · ps · logs · exec · build

<LessonMeta level="중급" :minutes="45" prev="compose.yaml의 구조(name · services · networks · volumes)와 Compose v2의 docker compose 명령을 배웠습니다." />

## 이번에 배울 것

- 올리기·내리기: `up -d`, `down`, `down -v`
- 상태 보기: `ps`, `ps -a`, `logs`, `logs -f`, `top`
- 안으로 들어가기: `exec`와 `run --rm`의 차이
- 이미지 다루기: `build`, `up -d --build`, `pull`
- 멈추고 다시 켜기: `stop`, `start`, `restart`
- 설정 확인: `config`
- `up -d`를 다시 쳤을 때 Compose가 "그대로 두기 / 다시 만들기"를 판단하는 방법

## 먼저 알아 둘 것

- [Compose가 왜 필요한가와 compose.yaml 구조](./01-why-compose)를 마쳤다고 가정합니다.
- `docker logs`, `docker exec`를 써 본 적이 있으면 좋습니다([들여다보기: logs · exec · inspect · stats](../part1-container/03-logs-exec-inspect)).
- 실습 폴더는 `C:\docker-practice\compose\02`(macOS·Linux `~/docker-practice/compose/02`)입니다.

## 비유로 이해하기

compose.yaml이 카페 오픈 체크리스트라면, Compose 명령은 매니저에게 하는 말입니다.

| 매니저에게 하는 말 | Compose 명령 |
|---|---|
| "체크리스트대로 가게 열어. 이미 열려 있는 건 그대로 둬" | `up -d` |
| "레시피가 바뀌었으니 메뉴를 새로 만들어 와" | `build`, `up -d --build` |
| "지금 누가 근무 중이야?" | `ps` |
| "주방에서 무슨 말이 오가는지 들려줘" | `logs -f` |
| "일하는 바리스타한테 가서 물어봐" | `exec` |
| "임시 직원 한 명 불러서 이것만 하고 보내" | `run --rm` |
| "잠깐 문 닫아(가구는 그대로)" | `stop` |
| "마감하고 매장 정리해(창고 재고는 남겨)" | `down` |
| "폐업. 창고 재고까지 다 버려" | `down -v` |

## 개념 설명

### 실습 프로젝트 준비

한빛 카페 메뉴를 JSON으로 돌려주는 아주 작은 Node.js API(`api`)와 nginx(`web`) 두 서비스로 실습합니다. 폴더 구조는 다음과 같습니다.

```text
C:\docker-practice\compose\02
├─ compose.yaml
└─ api
   ├─ Dockerfile
   └─ server.js
```

```js [api/server.js]
// 한빛 카페 메뉴 API: 아주 작은 HTTP 서버
const http = require('http');
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ shop: '한빛 카페', menu: ['아메리카노', '라테'] }));
}).listen(port, () => console.log(`menu api listening on ${port}`));
```

```dockerfile [api/Dockerfile]
FROM node:22-alpine
WORKDIR /app
COPY server.js .
EXPOSE 3000
CMD ["node", "server.js"]
```

```yaml [compose.yaml]
name: dw-e-cmd
services:
  api:
    build: ./api              # api 폴더의 Dockerfile로 이미지를 만듭니다
    image: dw-e-cmd-api:1.0   # 만든 이미지에 붙일 이름
    mem_limit: 128m
  web:
    image: nginx:1.27-alpine
    ports:
      - "9346:80"
    mem_limit: 128m
    volumes:
      - web-logs:/var/log/nginx
volumes:
  web-logs:
```

`api`에는 `ports`가 없습니다. 바깥(내 PC)에서 직접 부를 일이 없고, 같은 프로젝트의 `web`이 Compose 네트워크 안에서 `api:3000`으로 부르면 되기 때문입니다.

### 명령 전체 지도

```mermaid
stateDiagram-v2
  state "없음" as none
  state "실행 중" as running
  state "정지" as stopped
  [*] --> none
  none --> running: up -d
  running --> stopped: stop
  stopped --> running: start
  running --> running: restart 또는 up -d
  running --> none: down
  stopped --> none: down
```

컨테이너는 "없음 → 실행 중 → 정지" 사이를 오갑니다. `up -d`와 `down`은 컨테이너를 **만들고 지우는** 명령이고, `stop`·`start`·`restart`는 이미 있는 컨테이너를 **끄고 켜는** 명령입니다. 이 차이가 이 레슨의 핵심입니다.

### up -d: 올리기

```bash
docker compose up -d
```

```text
 Network dw-e-cmd_default  Creating
 Network dw-e-cmd_default  Created
 Volume "dw-e-cmd_web-logs"  Creating
 Volume "dw-e-cmd_web-logs"  Created
 Container dw-e-cmd-api-1  Creating
 Container dw-e-cmd-web-1  Creating
 Container dw-e-cmd-api-1  Created
 Container dw-e-cmd-web-1  Created
 Container dw-e-cmd-api-1  Starting
 Container dw-e-cmd-web-1  Starting
 Container dw-e-cmd-api-1  Started
 Container dw-e-cmd-web-1  Started
```

네트워크 → 볼륨 → 컨테이너 순서로 만듭니다. 볼륨 이름은 `프로젝트명_볼륨명`(`dw-e-cmd_web-logs`)입니다. `api` 이미지(`dw-e-cmd-api:1.0`)가 아직 없으면 이 단계에서 빌드도 함께 합니다.

::: info build와 image를 함께 쓰면 먼저 pull을 시도합니다
`build:`와 `image:`를 같이 적은 서비스는 처음 `up`할 때 `image:` 이름으로 레지스트리에서 받아 오기를 먼저 시도합니다. 이 실습에서 처음 실행했을 때 `api Pulling` → `api Warning`이 잠깐 찍히고 나서 빌드로 넘어갔습니다. Docker Hub에 `dw-e-cmd-api`라는 이미지가 없으니 받기에 실패하고 직접 빌드한 것입니다. 정상 동작이지만, 실수로 남의 공개 이미지와 같은 이름을 쓰지 않도록 이미지 이름에 프로젝트 접두사를 붙이는 습관을 들입니다.
:::

한 번 더 `up -d`를 치면 어떻게 될까요?

```bash
docker compose up -d
```

```text
 Container dw-e-cmd-web-1  Running
 Container dw-e-cmd-api-1  Running
```

아무것도 다시 만들지 않습니다. Compose는 **파일의 설정과 실행 중인 컨테이너의 설정을 비교해서 달라진 것만** 다시 만듭니다. 이 성질을 멱등성(idempotency, 여러 번 해도 결과가 같음)이라고 합니다. 그래서 `up -d`는 "켜기"라기보다 "**파일과 똑같은 상태로 맞추기**"에 가깝습니다.

이번에는 두 서비스에 환경 변수 `TZ: Asia/Seoul`을 추가하고 다시 `up -d`를 쳐 봅니다.

```yaml [compose.yaml 일부]
  api:
    build: ./api
    image: dw-e-cmd-api:1.0
    mem_limit: 128m
    environment:
      TZ: Asia/Seoul
```

```bash
docker compose up -d
```

```text
 Container dw-e-cmd-web-1  Recreate
 Container dw-e-cmd-api-1  Recreate
 Container dw-e-cmd-web-1  Recreated
 Container dw-e-cmd-api-1  Recreated
 Container dw-e-cmd-web-1  Starting
 Container dw-e-cmd-api-1  Starting
 Container dw-e-cmd-api-1  Started
 Container dw-e-cmd-web-1  Started
```

`Recreate`(다시 만들기)가 찍혔습니다. 환경 변수는 컨테이너를 만들 때 정해지는 값이라, 바꾸려면 컨테이너를 새로 만들어야 합니다. Compose가 그것을 알아서 해 준 것입니다.

```mermaid
flowchart TD
  a["docker compose up -d"] --> b{"컨테이너가 있나?"}
  b -->|"없음"| c["새로 만들고 시작"]
  b -->|"있음"| d{"파일 설정과 같은가?"}
  d -->|"같음"| e["그대로 둠 (Running)"]
  d -->|"다름"| f["지우고 다시 만듦 (Recreate)"]
```

`up -d`는 컨테이너가 없으면 만들고, 있으면 설정을 비교해서 같으면 그대로 두고, 다르면 다시 만듭니다. 볼륨의 데이터는 컨테이너를 다시 만들어도 남습니다.

자주 쓰는 `up` 옵션입니다.

| 옵션 | 뜻 |
|---|---|
| `-d` | 백그라운드 실행 |
| `--build` | 시작 전에 이미지를 다시 빌드 |
| `--force-recreate` | 설정이 같아도 무조건 다시 만듦 |
| `--no-deps` | 지정한 서비스만, 의존 서비스는 건드리지 않음 |
| `--remove-orphans` | 파일에서 지운 서비스의 컨테이너(고아)를 정리 |
| `서비스명` | 그 서비스만 올림. 예: `docker compose up -d web` |

### ps: 상태 보기

```bash
docker compose ps
```

```text
NAME             IMAGE               COMMAND                   SERVICE   CREATED         STATUS         PORTS
dw-e-cmd-api-1   dw-e-cmd-api:1.0    "docker-entrypoint.s…"   api       2 minutes ago   Up 2 minutes   3000/tcp
dw-e-cmd-web-1   nginx:1.27-alpine   "/docker-entrypoint.…"   web       2 minutes ago   Up 2 minutes   0.0.0.0:9346->80/tcp
```

- `api`의 PORTS는 `3000/tcp`뿐입니다. 컨테이너가 3000번을 열었지만 **내 PC에는 연결(publish)하지 않았다**는 뜻입니다.
- `web`은 `0.0.0.0:9346->80/tcp`로 내 PC의 9346번이 컨테이너 80번에 연결되어 있습니다.
- `ps`는 기본적으로 **실행 중인 것만** 보여 줍니다. 멈춘 컨테이너까지 보려면 `ps -a`를 씁니다.

### exec: 실행 중인 컨테이너 안에서 명령

`exec`는 이미 떠 있는 컨테이너 안에서 명령을 하나 실행합니다. `docker exec`와 같지만 **컨테이너 이름 대신 서비스 이름**을 씁니다.

`web` 컨테이너 안에서 `api` 서비스를 불러 봅니다.

```bash
docker compose exec web wget -qO- http://api:3000/menu
```

```text
{"shop":"한빛 카페","menu":["아메리카노","라테"]}
```

`web` 컨테이너가 `api`라는 **서비스 이름**만으로 API 컨테이너를 찾았습니다. Compose가 만든 네트워크의 내장 DNS 덕분입니다(03 레슨).

환경 변수와 호스트 이름도 확인해 봅니다.

```bash
docker compose exec api sh -c 'echo $TZ; hostname'
```

```text
Asia/Seoul
a419322e0787
```

호스트 이름은 컨테이너 ID 앞 12자리라 실행할 때마다 다릅니다. 셸로 들어가려면 `docker compose exec api sh`를 칩니다(alpine 기반 이미지에는 `bash`가 없고 `sh`가 있습니다). 나올 때는 `exit`.

::: tip Windows Git Bash에서 경로가 바뀔 때
Git Bash에서 `docker compose exec api ls /app`처럼 `/`로 시작하는 인자를 넘기면 Git Bash가 Windows 경로로 바꿔 버려 `No such file or directory`가 날 수 있습니다. 이럴 때는 `//app`처럼 슬래시를 두 번 쓰거나 PowerShell에서 실행합니다.
:::

### run --rm: 일회용 컨테이너

`run`은 서비스 정의를 바탕으로 **새 컨테이너를 하나 더** 만들어 명령을 실행합니다. `--rm`을 붙이면 끝나자마자 지웁니다.

```bash
docker compose run --rm api node -e "console.log(process.version)"
```

```text
v22.23.5
```

Node 버전 숫자는 이미지를 받은 시점에 따라 다릅니다.

| | `exec` | `run --rm` |
|---|---|---|
| 대상 | **이미 실행 중인** 컨테이너 | **새로 만든** 일회용 컨테이너 |
| 서비스가 꺼져 있으면 | 오류 | 상관없이 실행 |
| `ports` 적용 | (원래 컨테이너 것) | 기본으로 적용 안 함(충돌 방지). 필요하면 `--service-ports` |
| 주 용도 | 실행 중인 앱 들여다보기, 디버깅 | DB 마이그레이션, 테스트, 일회성 스크립트 |

```mermaid
flowchart LR
  subgraph proj["프로젝트 dw-e-cmd"]
    api1["dw-e-cmd-api-1<br/>실행 중"]
    tmp["dw-e-cmd-api-run-...<br/>일회용"]
  end
  ex["exec api ..."] -->|"기존 컨테이너 안에서"| api1
  rn["run --rm api ..."] -->|"새로 만들고 끝나면 삭제"| tmp
```

`exec`는 이미 있는 `api-1` 안으로 들어가고, `run --rm`은 같은 설정으로 새 컨테이너를 만들어 실행한 뒤 지웁니다. `--rm`을 빼먹으면 `dw-e-cmd-api-run-...` 같은 이름의 멈춘 컨테이너가 쌓이므로 `run`에는 거의 항상 `--rm`을 붙입니다.

### logs: 로그 보기

```bash
docker compose logs api
```

```text
api-1  | menu api listening on 3000
api-1  | GET /menu
```

줄 앞에 `서비스-번호 |`가 붙습니다. 서비스 이름을 빼면 프로젝트 전체 로그가 섞여 나오고, 서비스마다 색이 다르게 표시됩니다.

| 옵션 | 뜻 |
|---|---|
| `-f` | 계속 따라 보기(follow). `Ctrl+C`로 빠져나옵니다. 컨테이너는 멈추지 않습니다 |
| `--tail 20` | 마지막 20줄부터 |
| `-t` | 줄마다 시각 표시 |
| `--since 10m` | 최근 10분 |

```bash
docker compose logs -f --tail 2 api
```

```text
api-1  | menu api listening on 3000
```

이 상태로 다른 터미널에서 `docker compose exec web wget -qO- http://api:3000/menu`를 치면, 따라 보는 화면에 `api-1  | GET /menu`가 새로 붙습니다.

### top: 컨테이너 안의 프로세스

```bash
docker compose top api
```

```text
dw-e-cmd-api-1
UID    PID     PPID    C    STIME   TTY   TIME       CMD
root   93954   93927   0    02:40   ?     00:00:00   node server.js
```

PID는 Docker 가상 머신 기준 번호라 실행할 때마다 다릅니다.

### build와 pull: 이미지 다루기

`build`는 `build:`가 있는 서비스의 이미지를 만듭니다.

```bash
docker compose build --progress plain
```

```text
...
#7 [api 3/3] COPY server.js .
#7 CACHED

#8 [api] exporting to image
#8 exporting layers done
#8 writing image sha256:8154d036b5a4... 0.0s done
#8 naming to docker.io/library/dw-e-cmd-api:1.0 done
#8 DONE 0.0s
```

앞부분은 줄였습니다. 이미 만든 적이 있어 `CACHED`(캐시 사용)로 금방 끝났습니다. `--progress plain`은 진행 표시를 한 줄씩 평범하게 찍는 옵션이고, 빼면 화면이 계속 갱신되는 모양으로 나옵니다.

**중요**: `build`는 이미지만 만들고 실행 중인 컨테이너는 바꾸지 않습니다. 코드를 고친 뒤에는 이렇게 합니다.

```bash
docker compose up -d --build
```

`pull`은 `image:`로 지정한 공식 이미지를 레지스트리에서 새로 받습니다.

```bash
docker compose pull web
```

```text
 web Pulling 
 web Pulled 
```

받기만 하고 컨테이너는 바꾸지 않습니다. 새 이미지로 바꾸려면 이어서 `docker compose up -d`를 칩니다(이미지가 바뀌었으면 Recreate). 태그를 `1.27-alpine`처럼 고정해 두면 pull해도 같은 계열 안에서만 바뀝니다.

### stop · start · restart

```bash
docker compose restart api
```

```text
 Container dw-e-cmd-api-1  Restarting
 Container dw-e-cmd-api-1  Started
```

```bash
docker compose stop
```

```text
 Container dw-e-cmd-web-1  Stopping
 Container dw-e-cmd-api-1  Stopping
 Container dw-e-cmd-web-1  Stopped
 Container dw-e-cmd-api-1  Stopped
```

```bash
docker compose ps -a
```

```text
NAME             IMAGE               COMMAND                   SERVICE   CREATED         STATUS                      PORTS
dw-e-cmd-api-1   dw-e-cmd-api:1.0    "docker-entrypoint.s…"   api       5 minutes ago   Exited (137) 1 second ago   
dw-e-cmd-web-1   nginx:1.27-alpine   "/docker-entrypoint.…"   web       5 minutes ago   Exited (0) 11 seconds ago   
```

두 컨테이너의 종료 코드가 다릅니다.

- `web`(nginx)은 `Exited (0)`: 종료 신호(SIGTERM)를 받고 깔끔하게 끝났습니다.
- `api`(node)는 `Exited (137)`: 137 = 128 + 9(SIGKILL). `server.js`가 SIGTERM을 처리하지 않아서, Docker가 10초 기다린 뒤 강제로 죽였습니다. 그래서 `stop`이 10초 넘게 걸렸습니다.

Node 앱을 컨테이너 PID 1로 직접 띄우면 이런 일이 흔합니다. 앱에서 `process.on('SIGTERM', ...)`을 처리하거나 서비스에 `init: true`를 주면 빨리 끝납니다. 자세한 내용은 [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)와 [Node.js 앱 컨테이너화](../part8-practice/01-node-app)에서 다룹니다.

::: warning restart는 설정을 다시 읽지 않습니다
`restart`는 **이미 있는 컨테이너를 껐다 켜기만** 합니다. compose.yaml의 환경 변수·포트·이미지를 바꿨다면 `restart`로는 반영되지 않습니다. 그럴 때는 `up -d`를 씁니다. "restart했는데 안 바뀌어요"는 Compose 질문 중 가장 흔한 것 가운데 하나입니다.
:::

### down과 down -v: 내리기

```bash
docker compose down
```

```text
...
 Container dw-e-cmd-api-1  Removed
 Network dw-e-cmd_default  Removing
 Network dw-e-cmd_default  Removed
```

컨테이너와 네트워크를 지웠습니다. 볼륨은 남아 있습니다.

```bash
docker volume ls --filter name=dw-e-
```

```text
DRIVER    VOLUME NAME
local     dw-e-cmd_web-logs
```

볼륨까지 지우려면 `-v`를 붙입니다.

```bash
docker compose down -v
```

```text
 Volume dw-e-cmd_web-logs  Removing
 Volume dw-e-cmd_web-logs  Removed
```

::: danger docker compose down -v는 데이터를 지웁니다
`-v`는 compose.yaml의 `volumes:`에 적힌 **이름 있는 볼륨을 모두 지웁니다.** DB 볼륨이라면 데이터베이스가 통째로 사라지고 되돌릴 수 없습니다. 실습 환경을 처음부터 다시 만들 때만 쓰고, 운영 데이터가 있는 프로젝트에서는 절대 습관적으로 치지 않습니다. 필요한 데이터는 먼저 [볼륨 백업과 복원](../part3-data/04-backup-restore)으로 백업합니다.
:::

| 명령 | 컨테이너 | 네트워크 | 이름 있는 볼륨 | 이미지 |
|---|---|---|---|---|
| `stop` | 멈춤(남음) | 남음 | 남음 | 남음 |
| `down` | 삭제 | 삭제 | **남음** | 남음 |
| `down -v` | 삭제 | 삭제 | **삭제** | 남음 |
| `down --rmi local` | 삭제 | 삭제 | 남음 | `build`로 만든 이미지 삭제 |

### config: 최종 설정 확인

01 레슨에서 본 `config`는 문제를 찾을 때 가장 먼저 칩니다.

| 명령 | 출력 |
|---|---|
| `docker compose config` | 모든 파일·변수를 합친 최종 설정 전체 |
| `docker compose config --services` | 서비스 이름 목록 |
| `docker compose config --volumes` | 볼륨 이름 목록 |
| `docker compose config -q` | 출력 없이 문법만 검사(오류면 메시지) |

### 명령 한눈에 보기

| 하고 싶은 일 | 명령 |
|---|---|
| 전부 올리기 | `docker compose up -d` |
| 코드 고치고 다시 올리기 | `docker compose up -d --build` |
| 상태 보기 | `docker compose ps` / `ps -a` |
| 로그 따라 보기 | `docker compose logs -f 서비스` |
| 실행 중 컨테이너에서 명령 | `docker compose exec 서비스 명령` |
| 일회용 명령 | `docker compose run --rm 서비스 명령` |
| 껐다 켜기(설정 반영 안 됨) | `docker compose restart 서비스` |
| 잠시 끄기 | `docker compose stop` → `start` |
| 내리기(데이터 유지) | `docker compose down` |
| 내리기(데이터 삭제) | `docker compose down -v` |
| 최종 설정 확인 | `docker compose config` |

## 자주 하는 실수

### 1. 꺼진 서비스에 exec

```text
service "api" is not running
```

- **원인**: `exec`는 실행 중인 컨테이너에만 쓸 수 있습니다. `stop`했거나 컨테이너가 죽었습니다.
- **해결**: `docker compose ps -a`로 상태를 보고, 죽었다면 `docker compose logs api`로 원인을 찾습니다. 일회성 작업이면 `run --rm`을 씁니다.

### 2. 코드를 고쳤는데 그대로

오류 메시지 없이 옛 응답이 계속 나옵니다.

- **원인**: `restart`나 `up -d`만 했습니다. 이미지가 그대로라 옛 코드가 돕니다.
- **해결**: `docker compose up -d --build`. 개발 중에 자주 고친다면 06 레슨의 바인드 마운트나 `docker compose watch`를 씁니다.

### 3. 다른 폴더에서 같은 이름의 프로젝트

```text
 Container dw-e-cmd-api-1  Recreate
```

- **원인**: 다른 폴더의 compose.yaml도 `name: dw-e-cmd`를 쓰고 있어서, 남의 프로젝트 컨테이너를 덮어썼습니다. 프로젝트 이름이 같으면 Compose는 같은 프로젝트로 봅니다.
- **해결**: 프로젝트마다 고유한 `name:`을 씁니다. `docker compose ls`로 지금 떠 있는 프로젝트 이름과 파일 경로를 확인할 수 있습니다.

### 4. 포트를 이미 다른 컨테이너가 사용 중

```text
Error response from daemon: driver failed programming external connectivity on endpoint dw-e-cmd-web-1 (...): Bind for 0.0.0.0:9346 failed: port is already allocated
```

- **원인**: 내 PC의 9346번을 다른 컨테이너(또는 프로그램)가 쓰고 있습니다.
- **해결**: `docker ps`로 누가 쓰는지 보고 그 컨테이너를 내리거나, compose.yaml의 왼쪽 포트를 다른 번호로 바꿉니다.

## 직접 해 보기

### 문제 1 ⭐

실습 프로젝트를 올리고, `web`의 로그를 마지막 5줄부터 따라 보는 명령을 쓰세요. 다른 터미널에서 `curl localhost:9346`을 쳐서 로그가 붙는지 확인합니다.

::: details 정답 보기

```bash
docker compose up -d
docker compose logs -f --tail 5 web
```

`Ctrl+C`로 빠져나와도 컨테이너는 계속 돕니다.
:::

### 문제 2 ⭐

`web` 서비스 안에서 nginx 버전을 확인하세요(`nginx -v`). `exec`와 `run --rm` 중 어느 쪽이든 됩니다. 둘의 차이를 한 줄로 설명하세요.

::: details 정답 보기

```bash
docker compose exec web nginx -v
docker compose run --rm web nginx -v
```

`exec`는 실행 중인 `dw-e-cmd-web-1` 안에서, `run --rm`은 새 일회용 컨테이너에서 실행하고 지웁니다.
:::

### 문제 3 ⭐⭐

`server.js`의 메뉴에 `'바닐라 라테'`를 추가했습니다. API 응답에 반영하는 명령은 무엇인가요? `restart`로는 왜 안 될까요?

::: details 정답 보기
`docker compose up -d --build`입니다. `server.js`는 이미지 안에 `COPY`로 들어가므로 이미지를 다시 빌드해야 합니다. `restart`는 같은 이미지로 만든 기존 컨테이너를 껐다 켜기만 합니다.
:::

### 문제 4 ⭐⭐

`docker compose stop`을 쳤더니 `api`만 10초 넘게 걸리고 `Exited (137)`이 됐습니다. 이유와 해결책 하나를 쓰세요.

::: details 정답 보기
`node server.js`가 PID 1로 돌면서 SIGTERM을 처리하지 않아 10초 뒤 SIGKILL(9)로 강제 종료되었습니다(128 + 9 = 137). compose.yaml의 `api`에 `init: true`를 주거나, `server.js`에 SIGTERM 처리 코드를 넣습니다.
:::

### 문제 5 ⭐⭐⭐

`down`과 `down -v`를 했을 때 남는 것을 각각 `docker volume ls --filter name=dw-e-`로 확인하고, 어떤 상황에서 각각을 쓰는지 정리하세요. 마지막에는 `down -v`로 실습 자원을 정리합니다.

::: details 정답 보기
`down` 뒤에는 `dw-e-cmd_web-logs`가 남고, `down -v` 뒤에는 없습니다. 평소 작업을 마칠 때는 `down`(데이터 유지), 실습 환경을 처음부터 다시 만들거나 완전히 치울 때만 `down -v`를 씁니다. `down -v`는 되돌릴 수 없습니다.
:::

## 확인 퀴즈

1. `up -d`를 두 번 연달아 치면 두 번째에는 무슨 일이 일어나나요?
2. 환경 변수를 바꾼 뒤 `restart`와 `up -d` 중 무엇을 써야 하나요?
3. `exec`와 `run --rm`의 가장 큰 차이는 무엇인가요?
4. `down`으로 지워지지 않는 것은 무엇인가요?
5. 종료 코드 137은 무엇을 뜻하나요?

::: details 정답 보기
1. 설정이 같으면 아무것도 다시 만들지 않고 `Running`만 표시합니다.
2. `up -d`입니다. 컨테이너를 다시 만들어야 환경 변수가 바뀝니다.
3. `exec`는 실행 중인 기존 컨테이너, `run --rm`은 새 일회용 컨테이너에서 실행합니다.
4. 이름 있는 볼륨(과 이미지)입니다. 볼륨까지 지우려면 `-v`가 필요합니다.
5. SIGKILL(9)로 강제 종료되었다는 뜻입니다(128 + 9). 종료 신호를 처리하지 않았거나 메모리 부족(OOM)으로 죽었을 때 볼 수 있습니다.
:::

## 정리

- `up -d`는 "파일과 같은 상태로 맞추기"입니다. 바뀐 것만 다시 만듭니다.
- 코드를 고쳤으면 `up -d --build`, 설정을 고쳤으면 `up -d`. `restart`는 설정을 다시 읽지 않습니다.
- `exec`는 기존 컨테이너, `run --rm`은 일회용 새 컨테이너에서 명령을 실행합니다.
- `logs -f`로 따라 보고, `ps -a`로 멈춘 컨테이너까지 봅니다.
- `down`은 볼륨을 남기고, `down -v`는 볼륨까지 지웁니다(되돌릴 수 없음).

## 다음 단계

`web`이 `api`라는 이름만으로 API를 찾을 수 있었던 이유를 알아봅니다. [Compose의 네트워크와 볼륨](./03-networks-volumes)으로 갑니다.
