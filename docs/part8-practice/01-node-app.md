---
title: Node.js 앱 컨테이너화
---

# Node.js 앱 컨테이너화

<LessonMeta level="실전" :minutes="60" prev="Part 7에서 비루트 실행, capability·읽기 전용, 시크릿 분리, 최소 이미지와 Trivy 스캔으로 컨테이너의 공격 면적을 줄였습니다." />

## 이번에 배울 것

- express로 만든 작은 API(한빛 카페 메뉴)를 컨테이너로 만들기
- `package-lock.json`과 `npm ci`로 **언제 빌드해도 같은 의존성** 설치하기
- `NODE_ENV=production`과 `--omit=dev`의 의미
- 멀티 스테이지 + BuildKit 캐시 마운트로 빌드 속도와 이미지 정리
- 공식 이미지의 비루트 사용자 `node`로 실행하기
- PID 1과 SIGTERM: `docker stop`이 1초에 끝나는 이미지와 10초 걸리는 이미지의 차이
- `.dockerignore`, `HEALTHCHECK`까지 갖춘 운영용 Dockerfile 완성

## 먼저 알아 둘 것

- [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)의 셸 형식과 exec 형식.
- [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage), [BuildKit과 buildx](../part2-dockerfile/06-buildkit)의 `RUN --mount=type=cache`.
- [비루트 사용자와 권한 줄이기](../part7-security/02-non-root).
- PC에 Node.js를 설치하지 않아도 됩니다. `node:22-alpine` 이미지 안에서 `npm`을 실행합니다. Node.js 22는 작성 시점(2026-11) 기준 LTS(장기 지원) 버전입니다. 이 위키 환경에서 받은 `node:22-alpine`의 Node.js는 v22.23.5, npm은 10.9.9였습니다. 태그 `22-alpine`은 22.x의 최신을 가리키므로 받는 시점에 따라 숫자가 다릅니다.

실습 폴더를 만듭니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/practice/node-app
cd ~/docker-practice/practice/node-app
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\practice\node-app
cd C:\docker-practice\practice\node-app
```

:::

### 용어

| 용어 | 뜻 |
|---|---|
| `package.json` | 앱 이름·실행 스크립트·필요한 패키지(의존성)와 허용 버전 범위를 적은 파일 |
| `package-lock.json` | 실제로 설치된 모든 패키지(의존성의 의존성까지)의 **정확한 버전**과 무결성 해시를 적은 파일 |
| `npm install` | `package.json`을 보고 설치하며, 필요하면 lock 파일을 **고칩니다** |
| `npm ci` | lock 파일 **그대로** 설치합니다. lock과 `package.json`이 안 맞으면 실패합니다. CI·Docker 빌드용 |
| devDependencies | 테스트·빌드 도구처럼 개발할 때만 필요한 의존성 |
| PID 1 | 컨테이너 안에서 처음 실행된 프로세스. `docker stop`의 신호를 받는 대상 |
| SIGTERM | "정리하고 끝내 주세요"라는 종료 신호. `docker stop`이 먼저 보냅니다 |

## 비유로 이해하기

`package.json`은 **"우유 1리터쯤, 계란 한 판쯤"** 이라고 적은 장보기 목록입니다. 가게(npm 저장소)에 갈 때마다 다른 브랜드·다른 날짜의 우유를 사 올 수 있습니다. `package-lock.json`은 **"○○ 우유 1L, 바코드 880..., 유통기한 ..."** 까지 적은 영수증입니다. `npm ci`는 영수증 그대로 다시 사 오는 사람이라서, 오늘 빌드한 이미지와 석 달 뒤 빌드한 이미지에 같은 물건이 들어갑니다.

PID 1은 **가게의 점장**입니다. 문 닫을 시간(SIGTERM)이 되면 본사(Docker)는 점장에게만 연락합니다. 점장이 직접 일하는 사람(`node`)이면 손님을 마저 받고 정리합니다. 점장이 연락만 받고 직원에게 전하지 않는 사람(일부 셸)이면, 본사는 10초 기다리다 강제로 셔터를 내립니다(SIGKILL).

## 개념 설명

### 전체 그림

```mermaid
flowchart LR
  src["package.json<br/>package-lock.json<br/>server.js"] --> deps["1단계 deps<br/>node:22-alpine<br/>npm ci --omit=dev"]
  cache[("BuildKit 캐시<br/>/root/.npm")] -.->|"재사용"| deps
  deps -->|"node_modules만 복사"| run["2단계 실행 이미지<br/>node:22-alpine<br/>USER node"]
  src -->|"server.js 복사"| run
  run -->|"docker run -p 9362:3000"| ctr["컨테이너<br/>PID 1 = node"]
```

1단계(deps)에서 lock 파일대로 운영 의존성만 설치합니다. npm이 내려받은 패키지 캐시는 BuildKit 캐시 마운트에 두어 이미지에 남기지 않고, 다음 빌드에서 재사용합니다. 2단계(실행 이미지)에는 `node_modules`와 앱 파일만 복사하고 비루트 사용자 `node`로 실행합니다. 컨테이너가 뜨면 `node` 프로세스가 PID 1이 되어 종료 신호를 직접 받습니다.

### 1단계: 앱 만들기

```json [package.json]
{
  "name": "hanbit-cafe-api",
  "version": "1.0.0",
  "private": true,
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "4.21.2"
  }
}
```

의존성은 웹 프레임워크 express 하나입니다. 버전 앞에 `^`를 붙이지 않고 정확한 버전으로 적었습니다. `^4.21.2`라고 쓰면 "4.x 중 4.21.2 이상"이라는 뜻이 되어, lock 파일이 없을 때 설치되는 버전이 날마다 달라질 수 있습니다.

```js [server.js]
// 한빛 카페 메뉴 API: 컨테이너 실습용 최소 서버
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const APP_NAME = process.env.APP_NAME || 'hanbit-cafe';

app.get('/', (req, res) => {
  res.json({ app: APP_NAME, env: process.env.NODE_ENV || 'development', pid: process.pid });
});

app.get('/menu', (req, res) => {
  res.json([
    { id: 1, name: '아메리카노', price: 3000 },
    { id: 2, name: '카페라테', price: 3500 },
  ]);
});

// 헬스 체크용: 오케스트레이터·로드 밸런서가 살아 있는지 확인한다
app.get('/healthz', (req, res) => res.send('ok'));

const server = app.listen(PORT, () => {
  console.log(`[${APP_NAME}] listening on ${PORT} (NODE_ENV=${process.env.NODE_ENV})`);
});

// docker stop 은 PID 1 에 SIGTERM 을 보낸다. 받은 요청을 마저 처리하고 끝낸다
function shutdown(signal) {
  console.log(`[${APP_NAME}] ${signal} 받음: 새 연결을 받지 않고 종료합니다`);
  server.close(() => {
    console.log(`[${APP_NAME}] 종료 완료`);
    process.exit(0);
  });
  // 10초 안에 안 끝나면 강제로 끝낸다(docker stop 기본 유예 시간과 맞춤)
  setTimeout(() => process.exit(1), 9000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```

- `PORT`, `APP_NAME`을 환경 변수로 받습니다. 같은 이미지를 설정만 바꿔 여러 개 띄울 수 있습니다(03 레슨에서 씁니다).
- `app.listen(PORT)`는 주소를 지정하지 않아 모든 주소(`0.0.0.0`)에서 듣습니다. 컨테이너 안에서 `127.0.0.1`로만 들으면 `-p`로 연결해도 바깥에서 접속할 수 없습니다.
- 마지막 부분이 **SIGTERM 처리**입니다. `server.close()`는 새 연결을 받지 않고, 처리 중인 요청이 끝나면 콜백을 부릅니다. 끝나지 않는 연결이 있을 때를 대비해 9초 뒤 강제 종료 타이머를 둡니다(`unref()`는 이 타이머 때문에 프로세스가 살아 있지 않게 하는 옵션입니다).

### 2단계: lock 파일 만들기

PC에 Node.js가 없어도 컨테이너 안에서 lock 파일을 만들 수 있습니다. `--package-lock-only`는 `node_modules`를 만들지 않고 lock 파일만 만듭니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/app -w /app node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/app" -w /app node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

:::

```text
...
npm notice To update run: npm install -g npm@12.2.3
npm notice
```

(npm 새 버전 안내 메시지만 나오고 끝납니다. 앞부분은 줄였습니다.) 폴더에 `package-lock.json`이 생겼습니다. 열어 보면 express 하나를 위해 69개 패키지(`node_modules/...` 항목)의 정확한 버전과 `integrity` 해시가 들어 있습니다.

::: tip lock 파일은 git에 올립니다
`package-lock.json`은 소스와 함께 커밋합니다. 이 파일이 있어야 동료 PC, CI, Docker 빌드가 모두 같은 의존성을 설치합니다. 반대로 `node_modules` 폴더는 git과 Docker 빌드 컨텍스트에서 모두 뺍니다.
:::

### 3단계: `.dockerignore`

```text [.dockerignore]
node_modules
npm-debug.log
.git
.env
.env.*
Dockerfile*
.dockerignore
```

`node_modules`를 빼는 것이 가장 중요합니다. PC에서 `npm install`을 한 적이 있으면 수백 MB의 `node_modules`가 빌드 컨텍스트로 넘어가 빌드가 느려지고, Windows·macOS용으로 빌드된 네이티브 모듈이 Linux 이미지에 섞여 들어가 실행 중 오류가 날 수 있습니다. `.env`는 [시크릿 관리](../part7-security/03-secrets)에서 본 이유로 뺍니다.

### 4단계: Dockerfile

```dockerfile [Dockerfile]
# syntax=docker/dockerfile:1

# 1단계: 운영 의존성만 설치한다
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# npm 캐시는 캐시 마운트에 두어 레이어에 남기지 않고, 다음 빌드에서 재사용한다
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund

# 2단계: 실행 이미지
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
# node 이미지에 이미 있는 비루트 사용자 node(uid 1000)를 쓴다
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json server.js ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
# npm start 대신 node 를 직접 PID 1 로 실행해야 SIGTERM 을 받는다
CMD ["node", "server.js"]
```

줄마다 이유가 있습니다.

| 줄 | 이유 |
|---|---|
| `FROM node:22-alpine AS deps` | 의존성 설치용 스테이지. 버전(22)을 고정해 Node.js 메이저 버전이 몰래 바뀌지 않게 함 |
| `COPY package.json package-lock.json ./` | **소스보다 먼저** 의존성 파일만 복사. 소스만 바뀌면 다음 `npm ci` 레이어는 캐시를 씀 |
| `--mount=type=cache,target=/root/.npm` | npm 다운로드 캐시를 BuildKit 캐시에 둠. 이미지 크기에 포함되지 않고, lock이 바뀌어 다시 설치할 때도 빨라짐 |
| `npm ci --omit=dev` | lock 그대로, devDependencies는 빼고 설치 |
| `ENV NODE_ENV=production` | express 등 많은 라이브러리가 운영 모드로 동작(오류 상세 숨김, 뷰 캐시 등). npm도 이 값이면 dev 의존성을 빼지만, 여기서는 `--omit=dev`로 명시함 |
| `COPY --from=deps --chown=node:node` | 1단계 결과 중 `node_modules`만 가져오고 소유자를 `node`로 |
| `USER node` | 공식 node 이미지에 들어 있는 uid 1000의 비루트 사용자 |
| `HEALTHCHECK ... wget` | alpine에는 `curl`이 없고 busybox `wget`이 있음. `/healthz`가 실패하면 `unhealthy` |
| `CMD ["node", "server.js"]` | exec 형식. `node`가 PID 1이 되어 SIGTERM을 직접 받음 |

이 예제는 빌드 단계(TypeScript 컴파일, 프런트엔드 번들 등)가 없어서 두 단계가 비슷해 보입니다. 빌드가 있는 앱은 중간에 "devDependencies까지 설치 → `npm run build`" 스테이지를 하나 더 두고, 결과물(`dist/`)만 실행 이미지로 복사합니다. 연습 문제 5에서 해 봅니다.

### 5단계: 빌드와 실행

```bash
docker build -t dw-f-node:1.0.0 .
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' --filter reference='dw-f-node' --filter reference='node:22-alpine'
```

```text
dw-f-node:1.0.0 170MB
node:22-alpine 168MB
```

(빌드 진행 출력은 줄였습니다.) 베이스 이미지 168MB에 앱과 의존성이 약 2MB 더해졌습니다. 빌드 도구나 npm 캐시는 들어가지 않았습니다.

```bash
docker run -d --name dw-f-node --memory 256m -p 127.0.0.1:9362:3000 dw-f-node:1.0.0
curl -s localhost:9362/
curl -s localhost:9362/menu
```

```text
{"app":"hanbit-cafe","env":"production","pid":1}
[{"id":1,"name":"아메리카노","price":3000},{"id":2,"name":"카페라테","price":3500}]
```

응답의 `"pid":1`이 중요합니다. Node.js 프로세스가 컨테이너의 PID 1입니다. `"env":"production"`은 Dockerfile의 `ENV`가 적용되었다는 뜻입니다.

::: tip PowerShell에서 curl
Windows PowerShell 5.1에서는 `curl.exe -s localhost:9362/`처럼 `curl.exe`로 부르거나 `Invoke-RestMethod http://localhost:9362/menu`를 씁니다.
:::

컨테이너 안의 사용자와 프로세스를 봅니다.

```bash
docker exec dw-f-node sh -c 'id; ps -o user,pid,args'
```

```text
uid=1000(node) gid=1000(node) groups=1000(node)
USER     PID   COMMAND
node         1 node server.js
node        14 ps -o user,pid,args
```

비루트 `node` 사용자로, PID 1에 `node server.js`가 있습니다.

### 6단계: SIGTERM과 우아한 종료

```bash
docker stop dw-f-node
docker logs dw-f-node
```

```text
dw-f-node
[hanbit-cafe] listening on 3000 (NODE_ENV=production)
[hanbit-cafe] SIGTERM 받음: 새 연결을 받지 않고 종료합니다
[hanbit-cafe] 종료 완료
```

`docker stop`은 이 위키 환경에서 약 1.2초 만에 끝났습니다(bash의 `time docker stop dw-f-node`로 잰 값). 로그에 SIGTERM을 받아 정리하고 끝낸 흔적이 남았습니다.

```bash
docker rm dw-f-node
```

```mermaid
sequenceDiagram
  participant D as docker stop
  participant P as PID 1
  participant A as 처리 중인 요청
  D->>P: SIGTERM
  alt PID 1이 node이고 핸들러가 있음
    P->>A: 새 연결 거절, 남은 요청 마무리
    P-->>D: exit 0 (약 1초)
  else PID 1이 신호를 전달하지 않는 셸
    Note over P: 신호 무시, node는 모름
    D->>P: 10초 뒤 SIGKILL
    P-->>D: exit 137, 요청 끊김
  end
```

`docker stop`은 PID 1에 SIGTERM을 보내고 기본 10초를 기다립니다. PID 1이 `node`이고 핸들러가 있으면 남은 요청을 마무리하고 스스로 끝납니다. PID 1이 신호를 자식에게 전하지 않는 셸이면 아무 일도 일어나지 않다가 10초 뒤 SIGKILL로 강제 종료되고, 처리 중이던 요청은 끊깁니다.

### 나쁜 예와 비교: 셸이 PID 1일 때

같은 이미지를 셸을 거쳐 실행해 봅니다. `sh -c '명령1; 명령2'`처럼 셸이 할 일이 남아 있으면 셸이 PID 1로 남습니다.

```bash
docker run -d --name dw-f-sig --memory 256m dw-f-node:1.0.0 sh -c 'node server.js; echo done'
docker exec dw-f-sig ps -o pid,args
```

```text
PID   COMMAND
    1 sh -c node server.js; echo done
    8 node server.js
   15 ps -o pid,args
```

PID 1은 `sh`이고 `node`는 PID 8입니다.

```bash
docker stop dw-f-sig
docker logs dw-f-sig
docker inspect --format '{{.State.ExitCode}}' dw-f-sig
docker rm dw-f-sig
```

```text
dw-f-sig
[hanbit-cafe] listening on 3000 (NODE_ENV=production)
137
```

`docker stop`이 이번에는 **약 11초** 걸렸고, 로그에 "SIGTERM 받음"이 없으며, 종료 코드는 137(128 + 9, SIGKILL)입니다. 셸이 SIGTERM을 받았지만 `node`에게 전하지 않아, Docker가 10초 기다린 뒤 강제로 죽인 것입니다. 배포할 때마다 10초씩 늦어지고, 처리 중이던 주문 요청이 끊깁니다.

Dockerfile에서 `CMD node server.js`처럼 **셸 형식**으로 쓰면 `/bin/sh -c "node server.js"`로 실행됩니다. 셸에 따라 마지막 명령을 바로 실행(exec)해 주기도 하지만 보장되지 않으므로, 항상 **exec 형식**(`CMD ["node", "server.js"]`)으로 씁니다.

::: info `npm start`로 실행하면?
이 위키 환경(npm 10.9.9)에서 `npm start`로 실행했을 때는 npm이 PID 1이 되고 `node`가 자식 프로세스로 떴지만, `docker stop`이 1초 만에 끝나 신호가 전달되었습니다. 그래도 `npm start`를 PID 1로 쓰지 않는 것을 권합니다. 프로세스가 하나 더 생기고, 로그에 `npm notice` 같은 잡음이 섞이며, npm 버전에 따라 신호 전달 동작이 달랐던 이력이 있기 때문입니다.
:::

::: tip 신호를 처리하지 않는 앱이라면: `--init`
코드를 고칠 수 없는 앱이나 자식 프로세스를 많이 만드는 앱은 `docker run --init`(Compose는 `init: true`)을 붙입니다. Docker가 작은 init 프로세스(tini)를 PID 1로 넣어 신호를 전달하고 좀비 프로세스를 거둡니다. 다만 앱이 SIGTERM에서 할 정리(요청 마무리, DB 연결 닫기)는 앱이 직접 해야 합니다.
:::

### 운영 Dockerfile 체크리스트

```mermaid
flowchart TD
  a["버전 고정 베이스<br/>node:22-alpine"] --> b["lock 파일 + npm ci"]
  b --> c["의존성 먼저 COPY<br/>캐시 활용"]
  c --> d["--omit=dev · NODE_ENV=production"]
  d --> e["멀티 스테이지로 결과만 복사"]
  e --> f["USER node"]
  f --> g["exec 형식 CMD + SIGTERM 처리"]
  g --> h["HEALTHCHECK · .dockerignore"]
```

이 레슨에서 만든 Dockerfile이 지킨 항목을 순서대로 모은 것입니다. 베이스 버전을 고정하고, lock 파일과 `npm ci`로 의존성을 고정하고, 의존성 파일을 먼저 복사해 캐시를 살리고, 운영 의존성만 설치하고, 멀티 스테이지로 결과만 옮기고, 비루트로 실행하고, exec 형식으로 신호를 받고, 헬스 체크와 `.dockerignore`로 마무리합니다.

## 자주 하는 실수

### 1. lock 파일과 package.json이 맞지 않아 `npm ci` 실패

`package.json`에 의존성을 추가하고 lock 파일을 갱신하지 않은 채 빌드하면 다음과 같이 실패합니다.

```text
npm error code EUSAGE
npm error
npm error `npm ci` can only install packages when your package.json and package-lock.json or npm-shrinkwrap.json are in sync. Please update your lock file with `npm install` before continuing.
npm error
npm error Missing: dayjs@1.11.13 from lock file
```

- **원인**: `npm ci`는 lock 파일을 고치지 않습니다. 둘이 다르면 일부러 실패합니다.
- **해결**: 개발 PC(또는 컨테이너)에서 `npm install`로 lock 파일을 갱신하고 함께 커밋합니다. Dockerfile에서 `npm ci`를 `npm install`로 바꾸는 것은 해결이 아닙니다(빌드마다 의존성이 달라집니다).

### 2. `COPY . .`를 의존성 설치보다 먼저 씀

```dockerfile
COPY . .
RUN npm ci
```

- **원인**: 소스 한 줄만 고쳐도 `COPY . .` 레이어가 바뀌어 그 뒤의 `npm ci`가 매번 다시 실행됩니다.
- **해결**: `package.json`과 `package-lock.json`만 먼저 복사해 `npm ci`를 하고, 소스는 그 다음에 복사합니다. [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache)를 참고합니다.

### 3. `docker stop`이 10초씩 걸리고 종료 코드 137

```text
137
```

- **원인**: PID 1이 셸이거나, 앱에 SIGTERM 핸들러가 없습니다. Node.js는 PID 1일 때 SIGTERM의 기본 동작(종료)이 적용되지 않으므로 핸들러가 꼭 필요합니다.
- **해결**: exec 형식 `CMD ["node", "server.js"]`로 바꾸고, `process.on('SIGTERM', ...)`에서 서버를 닫습니다. 코드를 고칠 수 없으면 `--init`을 씁니다.

### 4. 앱이 `127.0.0.1`에서만 들어 접속이 안 됨

```text
curl: (52) Empty reply from server
```

(형태 예시입니다. `app.listen(3000, '127.0.0.1')`처럼 주소를 고정했을 때 나는 증상입니다.)

- **원인**: 컨테이너 안의 `127.0.0.1`은 컨테이너 자신만 뜻합니다. Docker의 포트 전달은 컨테이너의 네트워크 인터페이스로 들어오므로 닿지 않습니다.
- **해결**: 주소를 지정하지 않거나 `0.0.0.0`으로 듣습니다. 바깥 노출 범위는 `-p 127.0.0.1:9362:3000`처럼 호스트 쪽에서 제한합니다.

### 5. 비루트로 바꿨더니 파일을 못 씀

```text
Error: EACCES: permission denied, open '/app/uploads/a.png'
```

(형태 예시입니다.)

- **원인**: `COPY`한 파일과 폴더가 root 소유이고, `USER node`로는 쓸 수 없습니다.
- **해결**: `COPY --chown=node:node`를 쓰고, 업로드 폴더처럼 쓰기가 필요한 폴더는 Dockerfile에서 만들어 `chown`하거나 볼륨으로 둡니다([비루트 사용자와 권한 줄이기](../part7-security/02-non-root)).

## 직접 해 보기

### 문제 1 ⭐ 환경 변수로 이름 바꾸기

`dw-f-node:1.0.0`을 `APP_NAME=bada-books`로 띄우고 `/` 응답에서 이름이 바뀌었는지 확인해 보세요. 포트는 9363을 씁니다.

::: details 정답 보기

```bash
docker run -d --name dw-f-books --memory 256m -e APP_NAME=bada-books -p 127.0.0.1:9363:3000 dw-f-node:1.0.0
curl -s localhost:9363/
docker rm -f dw-f-books
```

```text
{"app":"bada-books","env":"production","pid":1}
```

이미지를 다시 빌드하지 않고 환경 변수만으로 설정을 바꿨습니다. 같은 이미지를 여러 환경에 배포할 수 있는 이유입니다.
:::

### 문제 2 ⭐ 종료 시간 재기

`dw-f-node:1.0.0` 컨테이너를 띄운 뒤 `docker stop`에 걸리는 시간을 재 보세요. bash는 `time`, PowerShell은 `Measure-Command`를 씁니다.

:::: details 정답 보기

::: code-group

```bash [bash]
docker run -d --name dw-f-node --memory 256m dw-f-node:1.0.0
time docker stop dw-f-node
docker rm dw-f-node
```

```powershell [PowerShell]
docker run -d --name dw-f-node --memory 256m dw-f-node:1.0.0
Measure-Command { docker stop dw-f-node }
docker rm dw-f-node
```

:::

이 위키 환경에서는 약 1.2초였습니다. 10초 이상 걸리면 신호 처리를 다시 확인합니다.
::::

### 문제 3 ⭐⭐ 신호 문제 재현하기

이미지를 고치지 않고 `docker run`의 명령만 바꿔 "셸이 PID 1"인 상황을 만들고, 종료 코드가 137이 되는 것을 확인해 보세요. 그 다음 `--init`을 붙이면 결과가 어떻게 바뀌는지도 확인해 보세요.

::: details 정답 보기

```bash
docker run -d --name dw-f-sig --memory 256m dw-f-node:1.0.0 sh -c 'node server.js; echo done'
docker stop dw-f-sig
docker inspect --format '{{.State.ExitCode}}' dw-f-sig
docker rm dw-f-sig
```

종료 코드는 137입니다. `--init`을 붙이면 tini가 PID 1이 되어 신호를 자식 프로세스 그룹에 전달합니다.

```bash
docker run -d --init --name dw-f-sig --memory 256m dw-f-node:1.0.0 sh -c 'node server.js; echo done'
docker stop dw-f-sig
docker logs dw-f-sig
docker rm dw-f-sig
```

이 위키 환경에서 `--init`을 붙인 결과는 다음과 같았습니다.

```text
[hanbit-cafe] listening on 3000 (NODE_ENV=production)
```

`docker stop`은 약 1초로 빨라졌고 종료 코드는 143(128 + 15, SIGTERM)이었지만, 로그에 "SIGTERM 받음"이 **없습니다.** tini는 기본적으로 직계 자식인 `sh`에게만 신호를 전달했고, `sh`가 끝나며 컨테이너가 내려갈 때 `node`는 정리할 기회 없이 함께 종료되었습니다. 즉 `--init`은 "빨리 끝나게"는 해 주지만 "우아하게 끝나게"까지 보장하지는 않습니다. 근본 해결은 셸을 거치지 않는 exec 형식입니다(tini에는 프로세스 그룹 전체에 신호를 보내는 `-g` 옵션도 있습니다).
:::

### 문제 4 ⭐⭐ 이미지 스캔

[최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)에서 배운 Trivy로 `dw-f-node:1.0.0`을 스캔해 보세요. OS 패키지와 npm 패키지가 따로 나오는지 확인합니다.

::: details 정답 보기

```bash
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image --scanners vuln dw-f-node:1.0.0
```

결과에 `alpine` 대상(OS 패키지)과 `node-pkg` 대상(`node_modules`의 `package.json`들)이 따로 나옵니다. 숫자는 스캔하는 날짜에 따라 다릅니다. npm 패키지 취약점은 lock 파일을 갱신(`npm update` 후 커밋)해서 고칩니다.
:::

### 문제 5 ⭐⭐⭐ 빌드 단계가 있는 앱

TypeScript로 쓴 앱이라고 가정합니다. `npm run build`가 `dist/server.js`를 만들고, 빌드에는 devDependencies(`typescript`)가 필요합니다. 3단계 Dockerfile(deps-dev → build → 실행)을 써 보세요.

::: details 정답 보기

```dockerfile [Dockerfile]
# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# 빌드에는 devDependencies(typescript)가 필요하므로 전부 설치한다
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
CMD ["node", "dist/server.js"]
```

최종 이미지에는 `typescript`도, `src`도 없고 운영 의존성과 컴파일 결과만 남습니다. (이 Dockerfile은 형태를 보여 주는 정답이며, 이 위키 환경에서는 TypeScript 앱을 따로 빌드하지 않았습니다.)
:::

## 확인 퀴즈

1. `npm install`과 `npm ci`의 가장 큰 차이는?
2. Dockerfile에서 `package.json`과 lock 파일을 소스보다 먼저 `COPY`하는 이유는?
3. `CMD ["node", "server.js"]`와 `CMD node server.js`의 차이는?
4. `docker stop` 후 종료 코드 137이 나왔다면 무슨 일이 있었나요?
5. 공식 node 이미지에서 비루트로 실행하려면 어떤 사용자를 쓰나요?

::: details 정답 보기

1. `npm ci`는 lock 파일 그대로만 설치하고 lock 파일을 바꾸지 않으며, `package.json`과 맞지 않으면 실패합니다. `npm install`은 필요하면 lock 파일을 갱신합니다.
2. 소스만 바뀌었을 때 의존성 설치 레이어의 캐시를 재사용해 빌드를 빠르게 하기 위해서입니다.
3. 앞은 exec 형식으로 `node`가 PID 1이 되어 신호를 직접 받습니다. 뒤는 셸 형식으로 `/bin/sh -c`를 거치므로 셸이 PID 1이 될 수 있고, 신호가 전달되지 않을 수 있습니다.
4. 앱이 SIGTERM에 반응해 끝나지 않아, 유예 시간(기본 10초) 뒤 SIGKILL(9)로 강제 종료되었습니다. 137 = 128 + 9.
5. 이미지에 이미 있는 `node` 사용자(uid 1000)를 `USER node`로 씁니다.
:::

## 정리

- `package-lock.json`을 커밋하고 Docker 빌드에서는 `npm ci --omit=dev`로 언제나 같은 운영 의존성만 설치합니다.
- 의존성 파일을 먼저 복사하고 BuildKit 캐시 마운트를 쓰면 빌드가 빨라지고 캐시가 이미지에 남지 않습니다.
- `NODE_ENV=production`, `USER node`, `.dockerignore`(특히 `node_modules`, `.env`)는 기본으로 넣습니다.
- exec 형식 `CMD ["node", ...]`로 `node`를 PID 1로 두고, SIGTERM 핸들러에서 서버를 닫으면 `docker stop`이 1초 안에 깨끗하게 끝납니다.
- 셸이 PID 1이면 신호가 전달되지 않아 10초 뒤 강제 종료(137)됩니다.

## 다음 단계

[Spring Boot(Java) 앱 컨테이너화](./02-spring-boot-app)에서 Maven 빌드 스테이지와 JRE 실행 이미지, JVM 메모리 설정을 다룹니다. Node.js만 다룬다면 [nginx 리버스 프록시 앞에 두기](./03-nginx-reverse-proxy)로 바로 넘어가도 됩니다.
