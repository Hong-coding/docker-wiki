---
title: '레이어와 빌드 캐시, .dockerignore'
---

# 레이어와 빌드 캐시, .dockerignore

<LessonMeta level="초급" :minutes="50" prev="CMD와 ENTRYPOINT의 셸 형식·exec 형식 차이, PID 1과 시그널, 둘의 조합과 덮어쓰기를 배웠습니다." />

## 이번에 배울 것

- 이미지가 **레이어(layer)** 라는 얇은 층을 쌓아 만든 것이라는 것, `docker history`로 층을 보는 법
- 앞 레이어의 파일을 뒤에서 지워도 이미지가 작아지지 않는 이유(실측)
- **빌드 캐시**가 언제 재사용되고 언제 깨지는지(캐시 무효화 규칙)
- "의존성 파일 먼저 복사" 순서로 소스만 고쳤을 때 빌드를 **14.8초 → 6.0초**로 줄인 실측
- `.dockerignore`로 빌드 컨텍스트를 **200MB → 수백 바이트**로, 이미지를 **427MB → 227MB**로 줄이고 비밀 파일이 들어가는 사고를 막은 실측

## 먼저 알아 둘 것

- [첫 Dockerfile](./01-first-dockerfile)의 빌드 컨텍스트, 빌드 출력의 `CACHED`
- [명령어 자세히](./02-instructions)의 `WORKDIR`, `COPY`

이 레슨은 Node.js 이미지 `node:22-alpine`을 씁니다. Node.js를 몰라도 괜찮습니다. "`package.json`에 적힌 라이브러리를 `npm ci`가 내려받아 설치한다"는 것만 알면 됩니다. 실습 폴더는 `C:\docker-practice\part2\04`(macOS·Linux는 `~/docker-practice/part2/04`), 이미지 이름은 `dw-c-api` 등입니다.

## 비유로 이해하기

이미지는 **투명 필름을 겹쳐 놓은 그림**입니다.

- 맨 아래 필름(베이스 이미지)에 리눅스 기본 파일이 그려져 있습니다.
- `RUN`, `COPY` 한 줄마다 그 위에 **새 필름을 한 장** 올리고, 바뀐 부분만 그립니다.
- 위에서 내려다보면 모든 필름이 겹쳐 하나의 그림(컨테이너가 보는 파일 시스템)으로 보입니다.
- 위 필름에 "여기는 지움"이라고 덮어 그려도, **아래 필름의 그림은 그대로** 남아 있어서 필름 뭉치의 무게(이미지 크기)는 줄지 않습니다.

빌드 캐시는 **복사집의 필름 보관함**입니다. "어제와 똑같은 원본, 똑같은 지시"라면 새로 그리지 않고 보관함에서 꺼내 줍니다. 그런데 중간 필름 한 장이 바뀌면, 그 위에 올라갈 필름들은 바뀐 그림 위에 다시 그려야 하므로 **그 장부터 위로는 전부 새로** 만듭니다. 자주 바뀌는 것(소스 코드)을 위쪽에, 잘 안 바뀌는 것(라이브러리)을 아래쪽에 두어야 하는 이유입니다.

## 개념 설명

### 레이어 구조

```mermaid
flowchart TB
  l5["CMD node server.js<br/>(설정만, 0B)"]
  l4["COPY . .<br/>소스 코드 36.5kB"]
  l3["RUN npm ci<br/>node_modules 59.1MB"]
  l2["COPY package.json package-lock.json<br/>36.2kB"]
  l1["FROM node:22-alpine<br/>베이스 이미지 레이어들"]
  l5 --- l4 --- l3 --- l2 --- l1
```

- 파일 시스템을 바꾸는 명령(`RUN`, `COPY`, `ADD`)마다 레이어가 하나 생깁니다.
- `CMD`, `ENV`, `EXPOSE` 등은 설정(메타데이터)만 바꾸고 크기는 0B입니다.
- 레이어는 **읽기 전용**이고 여러 이미지가 **공유**합니다. `node:22-alpine`을 베이스로 하는 이미지가 10개여도 베이스 레이어는 디스크에 한 벌만 있습니다.
- 컨테이너를 실행하면 맨 위에 **쓰기 가능한 얇은 레이어**가 하나 더 붙습니다. 컨테이너 안에서 만든 파일은 여기에 쓰이고, 컨테이너를 지우면 함께 사라집니다(Part 3에서 자세히).

### 실습 앱 준비

```json [package.json]
{
  "name": "hanbit-cafe-api",
  "version": "1.0.0",
  "private": true,
  "main": "server.js",
  "dependencies": {
    "express": "4.21.2",
    "typescript": "5.6.3",
    "lodash": "4.17.21",
    "date-fns": "4.1.0",
    "pg": "8.13.1"
  }
}
```

```js [server.js]
// 한빛 카페 메뉴 API
const express = require('express');
const app = express();
app.get('/menu', (req, res) => res.json([{ name: '아메리카노', price: 3000 }]));
app.listen(3000, () => console.log('한빛 카페 API 시작: 3000'));
```

라이브러리는 설치 시간을 눈에 보이게 하려고 몇 개 더 넣었습니다. `npm ci`는 `package-lock.json`(설치할 정확한 버전 목록)이 있어야 하므로, PC에 Node.js가 없어도 컨테이너로 만들어 둡니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/w -w /w node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/w" -w /w node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

:::

`--package-lock-only`는 라이브러리를 설치하지 않고 `package-lock.json`만 만드는 옵션입니다. 실행이 끝나면 폴더에 `package-lock.json`이 생깁니다.

### 레이어 보기: docker history

이 레슨 뒤에서 만들 `dw-c-api:good` 이미지의 레이어입니다.

```bash
docker history dw-c-api:good
```

```text
IMAGE          CREATED              CREATED BY                                       SIZE      COMMENT
c9679f4c7b0f   39 seconds ago       CMD ["node" "server.js"]                         0B        buildkit.dockerfile.v0
<missing>      39 seconds ago       COPY . . # buildkit                              36.5kB    buildkit.dockerfile.v0
<missing>      About a minute ago   RUN /bin/sh -c npm ci --omit=dev --no-audit …   59.1MB    buildkit.dockerfile.v0
<missing>      About a minute ago   COPY package.json package-lock.json ./ # bui…   36.2kB    buildkit.dockerfile.v0
<missing>      25 hours ago         WORKDIR /app                                     0B        buildkit.dockerfile.v0
<missing>      2 weeks ago          CMD ["node"]                                     0B        buildkit.dockerfile.v0
<missing>      2 weeks ago          ENTRYPOINT ["docker-entrypoint.sh"]              0B        buildkit.dockerfile.v0
<missing>      2 weeks ago          COPY docker-entrypoint.sh /usr/local/bin/ # …   388B      buildkit.dockerfile.v0
<missing>      2 weeks ago          RUN /bin/sh -c apk add --no-cache --virtual …   5.37MB    buildkit.dockerfile.v0
<missing>      2 weeks ago          ENV YARN_VERSION=1.22.22                         0B        buildkit.dockerfile.v0
<missing>      2 weeks ago          RUN /bin/sh -c addgroup -g 1000 node     && …   154MB     buildkit.dockerfile.v0
<missing>      2 weeks ago          ENV NODE_VERSION=22.23.5                         0B        buildkit.dockerfile.v0
<missing>      3 weeks ago          CMD ["/bin/sh"]                                  0B        buildkit.dockerfile.v0
<missing>      3 weeks ago          ADD alpine-minirootfs-3.24.4-x86_64.tar.gz /…   8.43MB    buildkit.dockerfile.v0
```

- **위가 최신, 아래가 오래된 것**입니다. 맨 아래 `ADD alpine-minirootfs...`가 Alpine 리눅스, 그 위가 Node.js 설치(154MB), 그 위의 다섯 줄이 우리 Dockerfile입니다.
- `node:22-alpine`의 Node.js 버전(`22.23.5`)과 Alpine 버전(`3.24.4`)은 받은 시점에 따라 다릅니다. `22-alpine`처럼 큰 버전만 적은 태그는 새 버전이 나오면 내용이 바뀝니다.
- `<missing>`은 오류가 아닙니다. 중간 레이어에는 따로 이미지 ID가 붙어 있지 않다는 뜻입니다(BuildKit으로 빌드했거나 다른 곳에서 받은 이미지).
- `CREATED BY`가 잘려 있으면 `docker history --no-trunc dw-c-api:good`으로 전체를 봅니다.
- 이 표는 이미지를 받은 누구나 볼 수 있습니다. `RUN` 명령에 비밀번호를 적으면 여기에 그대로 남습니다.

### 지워도 줄지 않는다: 실측

```dockerfile [04-rm/Dockerfile.split]
FROM alpine:3.20
RUN head -c 50000000 /dev/urandom > /big.bin
RUN rm /big.bin
```

```dockerfile [04-rm/Dockerfile.one]
FROM alpine:3.20
RUN head -c 50000000 /dev/urandom > /big.bin && rm /big.bin
```

두 파일 모두 50MB 파일을 만들었다가 지웁니다. 차이는 `RUN`을 두 줄로 나눴느냐, 한 줄에 `&&`로 이었느냐뿐입니다.

```bash
docker build -q -f Dockerfile.split -t dw-c-rm:split .
docker build -q -f Dockerfile.one -t dw-c-rm:one .
docker images --filter reference='dw-c-rm'
docker history dw-c-rm:split
```

```text
REPOSITORY   TAG       IMAGE ID       CREATED                  SIZE
dw-c-rm      one       ecb8c4babf75   Less than a second ago   7.81MB
dw-c-rm      split     59168e140d0c   4 seconds ago            57.8MB
IMAGE          CREATED         CREATED BY                                       SIZE      COMMENT
59168e140d0c   5 seconds ago   RUN /bin/sh -c rm /big.bin # buildkit            0B        buildkit.dockerfile.v0
<missing>      6 seconds ago   RUN /bin/sh -c head -c 50000000 /dev/urandom…   50MB      buildkit.dockerfile.v0
...
```

- `split`은 **57.8MB**입니다. `rm`한 레이어는 0B지만, 아래 레이어에 50MB가 그대로 남아 있습니다. 컨테이너 안에서는 `/big.bin`이 보이지 않지만 이미지 파일에는 들어 있습니다.
- `one`은 **7.81MB**로 alpine과 같습니다. 같은 `RUN` 안에서 만들고 지웠으므로 레이어에 기록될 때는 이미 없습니다.
- 그래서 `apt-get update && apt-get install ... && rm -rf /var/lib/apt/lists/*`처럼 **설치와 청소를 한 `RUN`에** 씁니다. Alpine의 `apk add --no-cache`는 처음부터 캐시를 남기지 않는 옵션입니다.
- 비밀 파일도 마찬가지입니다. 앞 레이어에 넣었다가 뒤에서 지워도 이미지를 받은 사람은 그 레이어를 꺼내 볼 수 있습니다.

### 빌드 캐시 규칙

BuildKit은 Dockerfile을 위에서부터 한 단계씩 보면서 "이 단계를 예전에 똑같이 실행한 적이 있나?"를 확인합니다.

| 명령 | 캐시를 재사용하는 조건 |
|---|---|
| `FROM` | 같은 베이스 이미지(같은 다이제스트) |
| `RUN` | **명령 문자열이 글자 하나까지 같고**, 앞 단계가 모두 캐시였음 |
| `COPY`, `ADD` | 복사할 **파일들의 내용(체크섬)과 메타데이터**가 같고, 앞 단계가 모두 캐시였음. 파일 수정 시각만 바뀐 것은 상관없음 |
| `ENV`, `ARG`, `WORKDIR` 등 | 값이 같음. `ARG` 값이 바뀌면 그 `ARG`를 쓰는 아래 단계가 다시 실행됨 |

그리고 가장 중요한 규칙입니다.

> **한 단계의 캐시가 깨지면, 그 아래의 모든 단계는 캐시를 쓰지 않고 다시 실행됩니다.**

```mermaid
flowchart TD
  s1["FROM node:22-alpine<br/>CACHED"] --> s2["WORKDIR /app<br/>CACHED"]
  s2 --> s3["COPY . .<br/>server.js가 바뀜 → 다시 실행"]
  s3 --> s4["RUN npm ci<br/>명령은 같지만 위가 바뀌어 다시 실행"]
  s4 --> s5["CMD<br/>다시 기록"]
```

`RUN` 캐시에서 자주 놓치는 점도 있습니다. `RUN apk add curl`처럼 **명령 문자열이 같으면, 인터넷의 패키지가 새 버전으로 바뀌었어도 캐시를 씁니다.** Docker는 명령의 결과를 미리 알 수 없으므로 글자만 비교합니다. 최신 패키지로 새로 받고 싶으면 `docker build --no-cache`로 전체를 다시 빌드하거나, 버전을 명시(`curl=8.14.1-r2`)해서 명령 문자열을 바꿉니다.

### 순서가 빌드 시간을 바꾼다: 실측

두 Dockerfile을 비교합니다.

```dockerfile [Dockerfile.bad]
FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm ci --omit=dev --no-audit --no-fund
CMD ["node", "server.js"]
```

```dockerfile [Dockerfile.good]
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
CMD ["node", "server.js"]
```

- `bad`는 소스 전체를 먼저 복사하고 설치합니다.
- `good`은 **의존성 목록 파일(`package.json`, `package-lock.json`)만 먼저 복사해 설치**하고, 소스는 그 다음에 복사합니다.
- `npm ci --omit=dev`는 `package-lock.json`대로 정확히 설치하되 개발용 라이브러리는 빼는 명령입니다.

처음 빌드(캐시 없음)는 둘 다 `npm ci`를 실행합니다. 걸린 시간을 쟀습니다(빌드 명령 전체의 벽시계 시간).

```bash
docker build --progress=plain -f Dockerfile.bad -t dw-c-api:bad .
docker build --progress=plain -f Dockerfile.good -t dw-c-api:good .
```

```text
Dockerfile.bad -> 12785 ms
#8 [4/4] RUN npm ci --omit=dev --no-audit --no-fund
#8 7.945 added 85 packages in 7s
Dockerfile.good -> 17338 ms
#8 [4/5] RUN npm ci --omit=dev --no-audit --no-fund
#8 11.09 added 85 packages in 10s
```

(시간 측정 줄은 이 위키에서 빌드 앞뒤 시각을 재어 덧붙인 것이고, 빌드 출력은 `npm ci` 부분만 남겼습니다.) 첫 빌드는 둘 다 패키지 85개를 받으므로 비슷합니다. 차이(12.8초 대 17.3초)는 네트워크 상태에 따른 흔들림입니다.

이제 **소스 코드(`server.js`)만 한 줄 고치고** 다시 빌드합니다. 개발하면서 가장 자주 하는 일입니다.

::: code-group

```bash [bash]
echo "// 수정 2" >> server.js
```

```powershell [PowerShell]
Add-Content server.js "// 수정 2"
```

:::

```text
Dockerfile.bad -> 14841 ms
#7 [3/4] COPY . .
#8 [4/4] RUN npm ci --omit=dev --no-audit --no-fund
#8 8.742 added 85 packages in 8s
Dockerfile.good -> 5968 ms
#7 [3/5] COPY package.json package-lock.json ./
#8 [4/5] RUN npm ci --omit=dev --no-audit --no-fund
#8 CACHED
#9 [5/5] COPY . .
```

| Dockerfile | 소스만 고친 뒤 빌드 | `npm ci` |
|---|---|---|
| `bad` (소스 먼저) | **14.8초** | 다시 실행(85개 다시 받음) |
| `good` (의존성 먼저) | **6.0초** | `CACHED` |

- `bad`는 `COPY . .`에 `server.js`가 포함되므로 그 단계의 캐시가 깨지고, **아래의 `npm ci`까지 다시 실행**됩니다. 라이브러리는 하나도 안 바뀌었는데 매번 다시 받습니다.
- `good`은 `package.json`·`package-lock.json`이 그대로이므로 `npm ci`가 `CACHED`이고, 마지막 `COPY . .`만 다시 실행됩니다.
- 6.0초 중 대부분은 빌드 준비와 이미지 내보내기 시간입니다. 라이브러리가 수백 개인 실제 프로젝트라면 차이는 분 단위로 벌어집니다.

이 패턴은 언어마다 같습니다.

| 언어 | 먼저 복사할 의존성 파일 | 설치 명령 |
|---|---|---|
| Node.js | `package.json`, `package-lock.json` | `npm ci` |
| Python | `requirements.txt` | `pip install -r requirements.txt` |
| Java(Maven) | `pom.xml` | `mvn dependency:go-offline` |
| Go | `go.mod`, `go.sum` | `go mod download` |

### .dockerignore: 빌드 컨텍스트 줄이기

실무 폴더에는 이미지에 넣으면 안 되는 것이 많습니다. 실험을 위해 200MB짜리 로그 파일과 비밀 값이 든 `.env` 파일을 만들었습니다.

```text
04/
├── .env                 # DB_PASSWORD=example-only-password
├── logs/debug.log       # 200MB
├── Dockerfile.bad
├── Dockerfile.good
├── package.json
├── package-lock.json
└── server.js
```

::: warning
`.env` 파일의 비밀번호는 예시 값입니다. 실제 비밀번호를 담은 `.env`는 git에도, 이미지에도 넣지 않습니다.
:::

`.dockerignore` 없이 `Dockerfile.good`으로 빌드합니다.

```bash
docker build --progress=plain -f Dockerfile.good -t dw-c-api:good .
```

```text
-> 24262 ms
#3 transferring context: 2B 0.0s done
#5 transferring context: 200.05MB 14.7s done
```

빌드 컨텍스트로 **200.05MB를 14.7초 동안** 보냈습니다. 그리고 이미지 안을 보면

```bash
docker run --rm dw-c-api:good ls -la /app
```

```text
total 72
drwxr-xr-x    1 root     root          4096 Dec  1 02:23 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:23 ..
-rwxr-xr-x    1 root     root            34 Dec  1 02:23 .env
-rwxr-xr-x    1 root     root           111 Dec  1 02:21 Dockerfile.bad
-rwxr-xr-x    1 root     root           150 Dec  1 02:21 Dockerfile.good
drwxr-xr-x    2 root     root          4096 Dec  1 02:23 logs
drwxr-xr-x   86 root     root          4096 Dec  1 02:22 node_modules
-rwxr-xr-x    1 root     root         35976 Dec  1 02:22 package-lock.json
-rwxr-xr-x    1 root     root           242 Dec  1 02:22 package.json
-rwxr-xr-x    1 root     root           268 Dec  1 02:23 server.js
```

`COPY . .`이 `.env`, `logs`, Dockerfile까지 **모두** 이미지에 넣었습니다. 비밀 값도 그대로 읽힙니다.

```bash
docker run --rm dw-c-api:fat cat /app/.env
```

```text
DB_PASSWORD=example-only-password
```

(`dw-c-api:fat`은 같은 조건으로 따로 태그를 붙여 둔 이미지입니다.) 이미지를 레지스트리에 올리는 순간 이 비밀번호가 함께 퍼집니다.

이제 `.dockerignore`를 만듭니다. 빌드 컨텍스트 폴더의 맨 위에 두며, 문법은 `.gitignore`와 비슷합니다.

```text [.dockerignore]
node_modules
logs
*.log
.env
.git
Dockerfile*
.dockerignore
```

| 줄 | 이유 |
|---|---|
| `node_modules` | 컨테이너 안에서 `npm ci`로 새로 설치합니다. PC의 것(Windows용 바이너리가 섞일 수 있음)을 넣으면 안 됩니다 |
| `logs`, `*.log` | 크고 필요 없는 파일 |
| `.env` | 비밀 값 |
| `.git` | 저장소 기록 전체. 크고, 과거 커밋의 비밀이 들어 있을 수 있습니다 |
| `Dockerfile*`, `.dockerignore` | 이미지 안에서는 필요 없습니다(빌드에는 따로 전달되므로 빼도 빌드는 됩니다) |

다시 빌드합니다.

```text
-> 5926 ms
#3 transferring context: 100B done
#5 transferring context: 101B 0.0s done
```

```bash
docker run --rm dw-c-api:good ls -la /app
```

```text
total 56
drwxr-xr-x    1 root     root          4096 Dec  1 02:24 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:24 ..
drwxr-xr-x   86 root     root          4096 Dec  1 02:22 node_modules
-rwxr-xr-x    1 root     root         35976 Dec  1 02:22 package-lock.json
-rwxr-xr-x    1 root     root           242 Dec  1 02:22 package.json
-rwxr-xr-x    1 root     root           268 Dec  1 02:23 server.js
```

- `#3`의 100B는 `.dockerignore` 파일 자체입니다.
- 컨텍스트 전송이 **200.05MB(14.7초) → 101B(0.0초)** 로 줄었습니다. BuildKit은 직전 빌드에서 보낸 파일 중 바뀐 것만 다시 보내므로, 여기서는 몇 바이트만 오갔습니다.
- 빌드 전체 시간은 24.3초 → 5.9초가 되었습니다.
- `/app`에는 `node_modules`(컨테이너 안에서 설치한 것)와 앱 파일만 남았습니다.

이미지 크기도 비교합니다.

```bash
docker images --filter reference='dw-c-api'
```

```text
REPOSITORY   TAG       IMAGE ID       CREATED              SIZE
dw-c-api     fat       178e35770113   2 seconds ago        427MB
dw-c-api     good      c9679f4c7b0f   38 seconds ago       227MB
dw-c-api     bad       1bcc0abee0d9   About a minute ago   227MB
```

```bash
docker history dw-c-api:fat
```

```text
IMAGE          CREATED              CREATED BY                                       SIZE      COMMENT
178e35770113   4 seconds ago        CMD ["node" "server.js"]                         0B        buildkit.dockerfile.v0
<missing>      4 seconds ago        COPY . . # buildkit                              200MB     buildkit.dockerfile.v0
...
```

`.dockerignore`가 없는 `fat`은 `COPY . .` 레이어가 **200MB**, 이미지가 **427MB**입니다. 있는 `good`은 36.5kB 레이어에 **227MB**입니다.

```mermaid
flowchart LR
  dir["프로젝트 폴더<br/>191MB"] --> di{".dockerignore"}
  di -->|"없음"| big["컨텍스트 200MB 전송<br/>이미지 427MB, .env 포함"]
  di -->|"있음"| small["컨텍스트 수백 B 전송<br/>이미지 227MB, .env 없음"]
```

::: tip .dockerignore는 Dockerfile마다 둘 수도 있습니다
BuildKit에서는 `Dockerfile.good` 옆에 `Dockerfile.good.dockerignore`를 두면 그 Dockerfile로 빌드할 때만 그 규칙을 씁니다. 하나의 폴더에서 여러 이미지를 만들 때 유용합니다.
:::

### 캐시를 일부러 무시하기

| 명령 | 효과 |
|---|---|
| `docker build --no-cache .` | 모든 단계를 다시 실행 |
| `docker build --pull .` | 베이스 이미지를 레지스트리에서 다시 확인해 새 버전이 있으면 받음 |
| `docker build --no-cache-filter 스테이지이름 .` | 특정 스테이지만 캐시 무시(05 레슨의 멀티 스테이지에서) |

보안 패치를 반영하려면 정기적으로 `--pull --no-cache`로 다시 빌드합니다. 빌드 캐시가 디스크를 얼마나 쓰는지는 [BuildKit과 buildx](./06-buildkit)에서 `docker buildx du`로 봅니다.

## 자주 하는 실수

### 실수 1: 소스 하나 고쳤는데 매번 라이브러리를 다시 받음

```text
#7 [3/4] COPY . .
#8 [4/4] RUN npm ci --omit=dev --no-audit --no-fund
#8 8.742 added 85 packages in 8s
```

- **원인**: `COPY . .`가 설치 명령보다 위에 있어서, 소스가 바뀌면 설치 단계의 캐시까지 깨집니다.
- **해결**: 의존성 파일만 먼저 `COPY`하고 설치한 뒤, 나머지 소스를 `COPY`합니다.

### 실수 2: 빌드가 시작하자마자 한참 멈춰 있음

```text
#5 transferring context: 200.05MB 14.7s done
```

- **원인**: 빌드 컨텍스트에 큰 파일(`node_modules`, 로그, 데이터, `.git`)이 들어 있습니다. 컨텍스트를 사용자 홈 폴더나 드라이브 루트(`C:\`)로 잡으면 수 GB를 보내려다 멈춘 것처럼 보입니다.
- **해결**: `.dockerignore`를 만들고, 빌드는 프로젝트 폴더에서 합니다. `transferring context:` 숫자로 효과를 확인합니다.

### 실수 3: 이미지에 비밀 파일이 들어감

```text
DB_PASSWORD=example-only-password
```

- **원인**: `COPY . .`는 `.dockerignore`에서 빼지 않은 모든 것을 넣습니다.
- **해결**: `.env`, 키 파일, `.git`을 `.dockerignore`에 넣습니다. 이미 퍼진 이미지라면 비밀번호를 바꾸고 이미지를 다시 빌드합니다. 뒤에서 `rm`해도 레이어에 남는다는 것을 이 레슨에서 확인했습니다.

### 실수 4: 지웠는데 이미지가 그대로 큼

```text
dw-c-rm      split     59168e140d0c   4 seconds ago            57.8MB
```

- **원인**: 파일을 만든 레이어와 지운 레이어가 다릅니다.
- **해결**: 만들기와 지우기를 한 `RUN` 안에서 `&&`로 잇습니다. 빌드 도구처럼 최종 이미지에 필요 없는 것이 크다면 [멀티 스테이지 빌드](./05-multi-stage)를 씁니다.

### 실수 5: 패키지가 최신으로 안 바뀜

- **현상**: 보안 패치가 나왔는데 다시 빌드해도 `RUN apk add ...`가 `CACHED`입니다.
- **원인**: 캐시는 명령 문자열만 비교합니다.
- **해결**: `docker build --pull --no-cache`로 다시 빌드하거나, 패키지 버전을 명시해 필요할 때 문자열을 바꿉니다.

## 직접 해 보기

### 문제 1 ⭐ 어떤 단계부터 다시 실행될까

`Dockerfile.good`에서 `package.json`의 `lodash` 버전을 바꾸고(그리고 lock 파일을 다시 만들고) 빌드하면, 어느 단계부터 다시 실행될까요?

::: details 정답 보기
`COPY package.json package-lock.json ./`부터 아래 전부(`RUN npm ci`, `COPY . .`)가 다시 실행됩니다. `FROM`, `WORKDIR`는 `CACHED`입니다.
:::

### 문제 2 ⭐ history 읽기

`docker history dw-c-api:good`에서 Node.js 런타임을 설치한 레이어는 몇 MB이고, 우리 앱이 더한 크기는 모두 몇 MB인가요?

::: details 정답 보기
Node.js 설치 레이어(`RUN ... addgroup -g 1000 node ...`)가 154MB입니다. 우리가 더한 것은 `COPY package*` 36.2kB + `npm ci` 59.1MB + `COPY . .` 36.5kB로 약 59.2MB입니다. 대부분이 라이브러리(`node_modules`)입니다.
:::

### 문제 3 ⭐⭐ .dockerignore 만들기

다음 폴더를 빌드할 `.dockerignore`를 써 보세요. 이미지에는 `src/`, `pom.xml`만 들어가면 됩니다.

```text
project/
├── .git/
├── .idea/
├── target/
├── src/
├── pom.xml
├── README.md
└── secrets/dev-key.pem
```

::: details 정답 보기
빼는 목록 방식:

```text
.git
.idea
target
secrets
*.pem
README.md
```

또는 "모두 빼고 필요한 것만 넣기" 방식(느낌표는 예외):

```text
*
!src
!pom.xml
```

두 번째 방식은 새 파일이 생겨도 실수로 들어가지 않아 더 안전합니다.
:::

### 문제 4 ⭐⭐ apt 청소

Debian 계열 이미지에서 아래 Dockerfile은 이미지가 불필요하게 큽니다. 고쳐 보세요.

```dockerfile
FROM debian:bookworm-slim
RUN apt-get update
RUN apt-get install -y curl
RUN rm -rf /var/lib/apt/lists/*
```

::: details 정답 보기
```dockerfile
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*
```

패키지 목록(`/var/lib/apt/lists`)을 받은 레이어와 지운 레이어가 같아야 크기가 줄어듭니다. 또 `apt-get update`를 따로 두면 그 단계만 캐시되어, 나중에 설치 목록을 바꿨을 때 오래된 패키지 목록으로 설치하려다 실패하는 문제도 생깁니다. `--no-install-recommends`는 추천 패키지를 빼서 더 작게 만듭니다. (이 위키 환경에서는 Debian 이미지를 받지 않아 크기를 재지 않았습니다.)
:::

### 문제 5 ⭐⭐⭐ 직접 측정

`dw-c-api` 실습에서 `.dockerignore`를 지운 채 `Dockerfile.bad`로 빌드하고, 소스를 한 줄 고친 뒤 다시 빌드해 걸린 시간과 `transferring context` 크기를 기록하세요. 그 다음 `.dockerignore`를 되돌리고 `Dockerfile.good`으로 같은 실험을 해서 표로 비교해 보세요.

::: details 정답 보기
결과는 PC와 네트워크에 따라 다르지만 경향은 같습니다. `bad` + `.dockerignore` 없음이 가장 느리고(컨텍스트 전송 + `npm ci` 재실행), `good` + `.dockerignore`가 가장 빠릅니다(수백 바이트 전송 + `npm ci` 캐시). 측정이 끝나면 `logs/debug.log`를 지우고 `docker rmi dw-c-api:bad dw-c-api:good dw-c-api:fat`으로 정리합니다.
:::

## 확인 퀴즈

1. 앞 레이어에서 만든 파일을 다음 `RUN`에서 지우면 이미지 크기는 어떻게 되나요?
2. `RUN apk add curl`의 캐시는 무엇이 바뀌어야 깨지나요?
3. 한 단계의 캐시가 깨지면 그 아래 단계는 어떻게 되나요?
4. 의존성 파일을 먼저 복사하는 이유를 한 문장으로 말해 보세요.
5. `.dockerignore`의 효과 두 가지는?

::: details 정답 보기
1. 줄지 않습니다. 아래 레이어에 파일이 그대로 남습니다.
2. 명령 문자열이 바뀌거나, 그 위의 단계 캐시가 깨져야 합니다. 인터넷의 패키지 버전이 바뀐 것은 알아채지 못합니다.
3. 모두 다시 실행됩니다.
4. 자주 바뀌는 소스와 잘 안 바뀌는 라이브러리 설치를 나눠, 소스만 바뀌었을 때 설치 단계의 캐시를 살리기 위해서입니다.
5. 빌드 컨텍스트 전송량과 시간을 줄이고, 불필요한 파일·비밀 파일이 이미지에 들어가는 것을 막습니다.
:::

## 정리

- 이미지는 읽기 전용 레이어를 쌓은 것이고, `RUN`·`COPY`·`ADD`마다 레이어가 생깁니다. `docker history`로 봅니다.
- 뒤 레이어에서 지운 파일도 앞 레이어에 남습니다. 만들기와 지우기는 한 `RUN`에서 합니다.
- 캐시는 명령 문자열과 복사 파일 내용으로 판단하고, 한 단계가 깨지면 아래는 전부 다시 실행됩니다.
- 의존성 파일 먼저 복사 → 설치 → 소스 복사 순서로, 소스만 고친 빌드가 14.8초에서 6.0초로 줄었습니다.
- `.dockerignore`로 컨텍스트 200MB → 수백 B, 이미지 427MB → 227MB가 되었고 `.env`가 들어가는 사고를 막았습니다.

## 다음 단계

`dw-c-api:good`은 227MB인데 그중 154MB가 Node.js 런타임입니다. 정적 웹 사이트처럼 **빌드할 때만 Node.js가 필요하고 실행할 때는 필요 없는** 경우라면, 빌드 도구를 최종 이미지에서 통째로 뺄 수 있습니다. [멀티 스테이지 빌드와 이미지 크기 줄이기](./05-multi-stage)로 넘어갑니다.

실습이 끝났으면 200MB짜리 `logs/debug.log`를 지우고 이미지를 정리합니다.

```bash
docker rmi dw-c-api:bad dw-c-api:fat dw-c-rm:split dw-c-rm:one
```
