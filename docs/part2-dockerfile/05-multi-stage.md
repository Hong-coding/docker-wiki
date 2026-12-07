---
title: 멀티 스테이지 빌드와 이미지 크기 줄이기
---

# 멀티 스테이지 빌드와 이미지 크기 줄이기

<LessonMeta level="초급" :minutes="50" prev="레이어 구조와 빌드 캐시 규칙, 의존성을 먼저 복사하는 순서, .dockerignore의 효과를 실측했습니다." />

## 이번에 배울 것

- **빌드할 때만 필요한 것**(컴파일러, 빌드 도구, 개발용 라이브러리)과 **실행할 때 필요한 것**을 나누는 이유
- 멀티 스테이지 빌드: `FROM ... AS 이름`, `COPY --from=이름`
- `node:22-alpine`으로 정적 사이트를 빌드하고 `nginx:1.27-alpine`으로 서비스하기
- 크기 실측: 한 단계 이미지 **199MB** → nginx 멀티 스테이지 **48.2MB** → busybox 멀티 스테이지 **4.42MB**
- `--target`으로 특정 스테이지까지만 빌드하기, 쓰지 않는 스테이지를 건너뛰는 BuildKit의 동작
- 베이스 이미지 고르기: alpine · slim · distroless의 차이와 주의점

## 먼저 알아 둘 것

- [레이어와 빌드 캐시](./04-layers-cache): 의존성 먼저 복사하는 순서, 뒤에서 지워도 크기가 줄지 않는다는 것, `.dockerignore`
- [CMD와 ENTRYPOINT](./03-cmd-entrypoint): exec 형식 `CMD`

실습 폴더는 `C:\docker-practice\part2\05`(macOS·Linux는 `~/docker-practice/part2/05`)입니다. 이미지 이름은 `dw-c-web:태그`, 포트는 `9321`, `9322`를 씁니다.

## 비유로 이해하기

케이크 가게를 생각합니다.

- 케이크를 **만들려면** 오븐, 믹서, 짤주머니, 밀가루 포대가 필요합니다.
- 손님에게 **내갈 때는** 완성된 케이크와 접시만 있으면 됩니다.

한 단계 Dockerfile은 **오븐과 믹서까지 케이크 상자에 함께 넣어 배달하는 것**과 같습니다. 무겁고, 손님(운영 서버) 쪽에서 쓸 일도 없는 도구가 따라갑니다. 도구가 많을수록 고장(취약점)도 많습니다.

멀티 스테이지 빌드는 **주방(빌드 스테이지)과 포장대(실행 스테이지)를 나누는 것**입니다. 주방에서 케이크를 다 만든 뒤, 포장대에는 **완성된 케이크만**(`COPY --from=build`) 옮겨 상자에 담습니다. 주방 도구는 주방에 남고 상자에는 들어가지 않습니다.

## 개념 설명

### 한 단계 Dockerfile의 문제

웹 프론트엔드(React, Vue, 순수 JS 등)는 보통 이렇게 만듭니다.

1. Node.js로 라이브러리를 설치하고(`npm ci`)
2. 빌드 도구(Vite 등)로 HTML·JS·CSS 파일을 만들어 `dist/` 폴더에 내놓습니다(`npm run build`).
3. 그 결과는 **그냥 정적 파일**이라 웹 서버만 있으면 서비스할 수 있습니다. 실행할 때 Node.js는 필요 없습니다.

실습 프로젝트입니다. Vite라는 빌드 도구로 간단한 메뉴 페이지를 만듭니다.

```text
05/
├── .dockerignore
├── Dockerfile
├── Dockerfile.single
├── Dockerfile.busybox
├── index.html
├── package.json
├── package-lock.json
└── src/
    └── main.js
```

```json [package.json]
{
  "name": "hanbit-cafe-web",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "vite build"
  },
  "devDependencies": {
    "vite": "5.4.11"
  }
}
```

```html [index.html]
<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>한빛 카페</title></head>
<body>
  <h1>한빛 카페</h1>
  <ul id="menu"></ul>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

```js [src/main.js]
// 한빛 카페 메뉴를 화면에 그립니다
const menu = [
  { name: '아메리카노', price: 3000 },
  { name: '카페라테', price: 3500 },
];
document.querySelector('#menu').innerHTML = menu
  .map((m) => `<li>${m.name} ${m.price.toLocaleString('ko-KR')}원</li>`)
  .join('');
```

```text [.dockerignore]
node_modules
dist
Dockerfile*
.dockerignore
```

`package-lock.json`은 04 레슨처럼 컨테이너로 만들어 둡니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/w -w /w node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/w" -w /w node:22-alpine npm install --package-lock-only --no-audit --no-fund
```

:::

먼저 한 단계로 만든 Dockerfile입니다.

```dockerfile [Dockerfile.single]
# 한 단계로 빌드와 실행을 모두 하는 이미지
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
EXPOSE 4173
CMD ["npx", "vite", "preview", "--host", "0.0.0.0"]
```

```bash
docker build --progress=plain -f Dockerfile.single -t dw-c-web:single .
```

빌드 출력에서 `npm run build` 부분입니다.

```text
#10 [6/6] RUN npm run build
#10 0.973 
#10 0.973 > hanbit-cafe-web@1.0.0 build
#10 0.973 > vite build
#10 0.973 
#10 1.381 vite v5.4.11 building for production...
#10 1.483 transforming...
#10 1.523 ✓ 3 modules transformed.
#10 1.558 rendering chunks...
#10 1.570 computing gzip size...
#10 1.575 dist/index.html                0.23 kB │ gzip: 0.21 kB
#10 1.576 dist/assets/index-D5592pNU.js  0.89 kB │ gzip: 0.55 kB
#10 1.576 ✓ built in 140ms
```

빌드 결과물은 **0.23kB + 0.89kB, 합쳐서 약 1kB**입니다. 그런데 이미지 크기는

```text
dw-c-web:single        199MB
```

**199MB**입니다. 1kB를 서비스하려고 Node.js 런타임(약 168MB짜리 베이스 이미지)과 Vite·라이브러리(`node_modules`)를 모두 싣고 다니는 셈입니다. 게다가 `vite preview`는 공식 문서에서도 운영용 서버가 아니라 미리 보기용이라고 안내합니다.

### 멀티 스테이지 빌드

```dockerfile [Dockerfile]
# 1단계: Node.js로 정적 파일을 빌드합니다
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2단계: 빌드 결과(dist)만 nginx로 서비스합니다
FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist/ /usr/share/nginx/html/
```

새로 나온 문법은 두 가지입니다.

- **`FROM 이미지 AS 이름`**: 이 `FROM`부터 다음 `FROM` 전까지가 하나의 **스테이지(stage)** 입니다. `AS build`로 이름을 붙였습니다. Dockerfile에 `FROM`이 여러 번 나오면 멀티 스테이지 빌드가 됩니다(Docker 17.05부터 지원).
- **`COPY --from=build 원본 대상`**: 빌드 컨텍스트가 아니라 **`build` 스테이지의 파일 시스템**에서 복사합니다. 이름 대신 순번(`--from=0`)이나 다른 이미지(`--from=nginx:1.27-alpine`)도 쓸 수 있지만, 이름이 읽기 쉽고 순서가 바뀌어도 안전합니다.

**최종 이미지는 마지막 스테이지**(`runtime`)입니다. `build` 스테이지의 Node.js, `node_modules`, 소스 코드는 최종 이미지에 들어가지 않습니다.

```mermaid
flowchart LR
  subgraph s1["스테이지 build (node:22-alpine)"]
    a1["npm ci"] --> a2["npm run build"]
    a2 --> a3["/app/dist<br/>약 1kB"]
  end
  subgraph s2["스테이지 runtime (nginx:1.27-alpine)"]
    b1["/usr/share/nginx/html"]
  end
  a3 -->|"COPY --from=build"| b1
  s2 --> img["최종 이미지<br/>dw-c-web:multi"]
```

`build` 스테이지는 빌드가 끝나면 빌드 캐시로만 남고, 최종 이미지에는 `runtime` 스테이지만 들어갑니다.

```bash
docker build --progress=plain -t dw-c-web:multi .
```

```text
#0 building with "default" instance using docker driver
#1 [internal] load build definition from Dockerfile
#1 DONE 0.0s
#2 [internal] load metadata for docker.io/library/nginx:1.27-alpine
#2 DONE 0.0s
#3 [internal] load metadata for docker.io/library/node:22-alpine
#3 DONE 0.0s
#4 [internal] load .dockerignore
#4 DONE 0.0s
#5 [build 1/6] FROM docker.io/library/node:22-alpine
#5 DONE 0.0s
#6 [runtime 1/2] FROM docker.io/library/nginx:1.27-alpine
#6 CACHED
#7 [internal] load build context
#7 DONE 0.0s
#8 [build 4/6] RUN npm ci --no-audit --no-fund
#8 CACHED
#9 [build 5/6] COPY . .
#9 CACHED
#10 [build 2/6] WORKDIR /app
#10 CACHED
#11 [build 3/6] COPY package.json package-lock.json ./
#11 CACHED
#12 [build 6/6] RUN npm run build
#12 CACHED
#13 [runtime 2/2] COPY --from=build /app/dist/ /usr/share/nginx/html/
#13 DONE 0.0s
#14 exporting to image
#14 exporting layers 0.0s done
#14 naming to docker.io/library/dw-c-web:multi done
#14 DONE 0.0s
```

(전송량 줄은 줄였습니다.)

- 단계 이름 앞에 **스테이지 이름**이 붙습니다: `[build 4/6]`, `[runtime 2/2]`.
- 베이스 이미지 정보를 두 개(`nginx`, `node`) 불러옵니다.
- `build` 스테이지의 단계가 모두 `CACHED`입니다. 바로 앞에서 빌드한 `Dockerfile.single`과 **명령이 같은 단계는 캐시를 함께 씁니다.** 캐시는 Dockerfile 파일이 아니라 "베이스 + 명령 + 입력 파일"을 기준으로 하기 때문입니다.
- 출력 순서가 `[build 4/6]` → `[build 2/6]`처럼 섞여 보이는 것은 BuildKit이 단계들을 병렬로 확인하기 때문입니다. 번호로 읽습니다.
- 두 스테이지가 서로 기다릴 필요가 없는 부분(nginx 베이스 준비와 node 빌드)은 **동시에** 진행됩니다.

실행해 봅니다.

```bash
docker run -d --rm --name dw-c-web-multi -p 9321:80 dw-c-web:multi
curl -s localhost:9321
```

```text
<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>한빛 카페</title>  <script type="module" crossorigin src="/assets/index-D5592pNU.js"></script>
</head>
<body>
  <h1>한빛 카페</h1>
  <ul id="menu"></ul>
</body>
</html>
```

Vite가 `src/main.js`를 `assets/index-D5592pNU.js`로 묶어 바꿔 넣은 HTML이 nginx로 나옵니다. 브라우저로 `http://localhost:9321`을 열면 메뉴 두 줄이 보입니다. 파일 이름의 `D5592pNU`는 내용으로 만든 해시라 소스를 바꾸면 달라집니다.

최종 이미지 안에는 무엇이 있을까요?

```bash
docker run --rm dw-c-web:multi ls -R /usr/share/nginx/html
docker run --rm dw-c-web:multi sh -c 'which node npm || echo "node 없음"'
```

```text
/usr/share/nginx/html:
50x.html
assets
index.html

/usr/share/nginx/html/assets:
index-D5592pNU.js
node 없음
```

빌드 결과물과 nginx 기본 파일(`50x.html`)뿐이고, Node.js는 없습니다.

```bash
docker history dw-c-web:multi
```

```text
IMAGE          CREATED          CREATED BY                                       SIZE      COMMENT
e08d6d4a3937   51 seconds ago   COPY /app/dist/ /usr/share/nginx/html/ # bui…   1.15kB    buildkit.dockerfile.v0
<missing>      19 months ago    RUN /bin/sh -c set -x     && apkArch="$(cat …   36.3MB    buildkit.dockerfile.v0
...
```

우리 레이어는 **1.15kB 하나**입니다. 그 아래는 nginx 이미지 그대로입니다.

### 더 작게: busybox로 서비스하기

정적 파일 몇 개를 보여 주는 데 nginx도 필요 없다면, BusyBox(여러 리눅스 기본 명령을 하나로 묶은 4MB짜리 도구 모음)에 들어 있는 작은 웹 서버 `httpd`를 쓸 수 있습니다.

```dockerfile [Dockerfile.busybox]
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM busybox:1.36 AS runtime
COPY --from=build /app/dist/ /www/
EXPOSE 8080
CMD ["httpd", "-f", "-p", "8080", "-h", "/www"]
```

- 빌드 스테이지는 똑같고 실행 스테이지만 바꿨습니다. 멀티 스테이지의 장점입니다.
- `httpd -f`(포그라운드 실행), `-p 8080`(포트), `-h /www`(문서 폴더)입니다. 03 레슨에서 본 대로 포그라운드 실행이어야 컨테이너가 끝나지 않습니다.

```bash
docker build -f Dockerfile.busybox -t dw-c-web:busybox .
docker run -d --rm --name dw-c-web-bb -p 9322:8080 dw-c-web:busybox
curl -s localhost:9322
```

```text
<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>한빛 카페</title>  <script type="module" crossorigin src="/assets/index-D5592pNU.js"></script>
</head>
<body>
...
```

(뒷부분은 같아서 줄였습니다.) 같은 페이지가 나옵니다.

```bash
docker rm -f dw-c-web-multi dw-c-web-bb
```

::: danger
`docker rm -f`는 실행 중인 컨테이너를 강제로 지웁니다. 이름을 확인하고 실행합니다.
:::

::: warning busybox httpd는 학습·내부용입니다
BusyBox `httpd`는 기능이 아주 적습니다(압축 전송, 캐시 헤더, SPA 라우팅 설정 등이 nginx만큼 풍부하지 않음). 이 예시는 "실행 스테이지만 바꾸면 크기가 이렇게 달라진다"를 보여 주려는 것이고, 실제 서비스는 nginx 같은 검증된 웹 서버를 권합니다.
:::

### 크기 비교(실측)

```bash
docker images --filter reference='dw-c-web' --format 'table {{.Repository}}:{{.Tag}}\t{{.Size}}'
```

```text
REPOSITORY:TAG         SIZE
dw-c-web:busybox       4.42MB
dw-c-web:multi         48.2MB
dw-c-web:build-stage   199MB
dw-c-web:single        199MB
```

베이스 이미지 크기도 함께 봅니다.

```text
node:22-alpine                              168MB
alpine:3.20                                 7.81MB
nginx:1.27-alpine                           48.2MB
busybox:1.36                                4.42MB
```

| 이미지 | 실행 스테이지 | 크기 | 들어 있는 것 |
|---|---|---|---|
| `dw-c-web:single` | `node:22-alpine` | 199MB | Node.js, npm, Vite, `node_modules`, 소스, 결과물 |
| `dw-c-web:multi` | `nginx:1.27-alpine` | 48.2MB | nginx + 결과물 1kB |
| `dw-c-web:busybox` | `busybox:1.36` | 4.42MB | busybox + 결과물 1kB |

최종 이미지 크기는 사실상 **실행 스테이지의 베이스 이미지 크기**로 정해집니다. 멀티 스테이지로 빌드 도구를 떼어 냈으니, 이제 크기를 줄이는 다음 손잡이는 "실행 스테이지에 무엇을 고르느냐"입니다.

작은 이미지가 좋은 이유는 크기만이 아닙니다.

- **전송 시간**: 레지스트리에서 받는 시간, 배포 시간이 줄어듭니다.
- **공격 면적**: 들어 있는 프로그램이 적을수록 취약점이 나올 곳도 적습니다. 실행 이미지에 `npm`, 컴파일러, 셸이 없으면 공격자가 들어와도 할 수 있는 일이 줄어듭니다.
- **디스크**: 서버마다 이미지가 쌓이므로 차이가 곱해집니다.

### --target: 특정 스테이지까지만 빌드

`--target 스테이지이름`을 주면 그 스테이지까지만 빌드하고 그 스테이지를 이미지로 만듭니다.

```bash
docker build --progress=plain --target build -t dw-c-web:build-stage .
```

```text
#1 [internal] load build definition from Dockerfile
#2 [internal] load metadata for docker.io/library/node:22-alpine
#3 [internal] load .dockerignore
#4 [build 1/6] FROM docker.io/library/node:22-alpine
#5 [internal] load build context
#6 [build 2/6] WORKDIR /app
#7 [build 3/6] COPY package.json package-lock.json ./
#8 [build 4/6] RUN npm ci --no-audit --no-fund
#9 [build 5/6] COPY . .
#10 [build 6/6] RUN npm run build
```

(단계 이름 줄만 남겼습니다.) `nginx` 메타데이터를 **아예 불러오지 않았습니다.** BuildKit은 목표 스테이지에 필요 없는 스테이지는 건너뜁니다. 이전의 클래식 빌더(BuildKit 이전)는 위에서부터 모든 스테이지를 실행했습니다.

`--target`을 쓰는 곳은 이렇습니다.

- **빌드 결과를 디버깅**: `docker run --rm -it dw-c-web:build-stage sh`로 들어가 `dist/`를 직접 봅니다.
- **테스트 스테이지**: `FROM build AS test` + `RUN npm test`를 만들어 두고, CI에서는 `--target test`로 테스트만 돌립니다.
- **개발용 이미지**: `dev` 스테이지(개발 서버, 디버거 포함)와 `runtime` 스테이지를 한 Dockerfile에 두고 골라 빌드합니다.

```mermaid
flowchart TD
  base["FROM node:22-alpine AS build"] --> test["FROM build AS test<br/>RUN npm test"]
  base --> dev["FROM build AS dev<br/>CMD vite dev"]
  base --> rt["FROM nginx:1.27-alpine AS runtime<br/>COPY --from=build"]
  t1["--target test"] -.-> test
  t2["--target dev"] -.-> dev
  t3["(기본) 마지막 스테이지"] -.-> rt
```

### 베이스 이미지 고르기: alpine · slim · distroless

실행 스테이지에 쓸 수 있는 베이스 이미지는 크게 네 종류입니다.

| 종류 | 예 | C 표준 라이브러리 | 셸·패키지 관리자 | 특징 |
|---|---|---|---|---|
| 일반(full) | `node:22`, `debian:bookworm` | glibc | 있음(apt) | 빌드 도구까지 많이 포함, 가장 큼 |
| slim | `node:22-slim`, `debian:bookworm-slim` | glibc | 있음(apt) | Debian에서 문서·불필요한 패키지를 뺀 것 |
| alpine | `node:22-alpine`, `nginx:1.27-alpine` | musl | 있음(apk) | 아주 작음, glibc 대신 musl |
| distroless | `gcr.io/distroless/static`, `gcr.io/distroless/nodejs22` | glibc(또는 없음) | **없음** | 앱 실행에 필요한 것만, 셸도 없음 |

이 위키 환경에서 실측한 것은 alpine 계열(`alpine:3.20` 7.81MB, `node:22-alpine` 168MB, `nginx:1.27-alpine` 48.2MB)과 `busybox:1.36`(4.42MB)뿐입니다. slim과 distroless는 이미지를 받지 않아 크기를 재지 않았습니다. 크기는 태그와 시점에 따라 달라지므로 쓰기 전에 Docker Hub나 `docker images`로 직접 확인합니다.

고를 때 주의할 점입니다.

- **alpine의 musl**: 대부분의 앱은 문제없지만, glibc를 전제로 미리 컴파일된 네이티브 라이브러리(일부 Node.js 네이티브 모듈, Python 휠 등)는 alpine에서 설치가 실패하거나 다시 컴파일이 필요할 수 있습니다. 이럴 때는 slim을 씁니다.
- **빌드 스테이지와 실행 스테이지의 짝**: 빌드 스테이지에서 glibc용으로 컴파일한 바이너리를 alpine(musl) 실행 스테이지로 옮기면 실행되지 않을 수 있습니다. 같은 계열끼리 맞추는 것이 안전합니다.
- **distroless에는 셸이 없습니다**: `docker exec -it 컨테이너 sh`로 들어갈 수 없고, `CMD`는 반드시 exec 형식이어야 합니다(셸 형식은 `/bin/sh`가 없어 실패). 디버깅은 `:debug` 태그 변형이나 별도 디버그 컨테이너로 합니다.
- **busybox, scratch**: Go·Rust처럼 의존성이 없는 단일 실행 파일을 만드는 언어는 `FROM scratch`(완전히 빈 이미지)에 실행 파일 하나만 넣기도 합니다. 이 위키에서는 Go 빌드를 하지 않으므로 개념만 소개합니다.

최소 이미지와 취약점 스캔으로 실제 차이를 보는 것은 [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)에서 합니다.

## 자주 하는 실수

### 실수 1: COPY --from의 경로가 틀림

```dockerfile
COPY --from=build /dist/ /usr/share/nginx/html/
```

이런 줄로 빌드하면 01 레슨에서 본 `not found`와 같은 종류의 오류가 납니다.

```text
ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref 8be559d7-...::s8lkoezbr6am2pqxd73oduntk: "/dist": not found
```

- **원인**: `build` 스테이지는 `WORKDIR /app`이었으므로 결과물은 `/app/dist`에 있습니다. `COPY --from`의 원본 경로는 **그 스테이지 안의 절대 경로**입니다.
- **해결**: `docker build --target build -t 임시이름 .` 후 `docker run --rm 임시이름 ls /app`으로 실제 위치를 확인하고 경로를 고칩니다.

### 실수 2: 스테이지 이름 오타

```dockerfile
COPY --from=biuld /app/dist/ /usr/share/nginx/html/
```

```text
 > [internal] load metadata for docker.io/library/biuld:latest:
...
  11 | >>> COPY --from=biuld /app/dist/ /usr/share/nginx/html/
...
ERROR: failed to solve: biuld: pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed (did you mean build?)
```

- **현상**: 빌드가 `biuld`라는 **이미지**(`docker.io/library/biuld:latest`)를 Docker Hub에서 찾으려다 실패합니다.
- **원인**: `--from=` 뒤의 이름이 스테이지 이름과 일치하지 않으면 이미지 이름으로 해석합니다. 끝의 `(did you mean build?)`가 친절하게 비슷한 스테이지 이름을 알려 줍니다.
- **해결**: `AS` 뒤의 이름과 `--from=` 뒤의 이름을 똑같이 맞춥니다. 스테이지 이름은 소문자로 짓습니다.

### 실수 3: 최종 이미지가 생각과 다름

- **현상**: `docker run`했더니 nginx가 아니라 node가 실행됩니다.
- **원인**: **마지막 스테이지가 최종 이미지**입니다. 테스트용 스테이지를 Dockerfile 맨 뒤에 추가하면 그것이 기본 결과가 됩니다.
- **해결**: 운영용 스테이지를 맨 마지막에 두거나, 항상 `--target runtime`을 명시합니다.

### 실수 4: 실행 스테이지에서 필요한 파일을 빠뜨림

- **현상**: 백엔드 앱을 멀티 스테이지로 만들었더니 `Cannot find module 'express'` 같은 오류로 바로 죽습니다.
- **원인**: 정적 사이트와 달리 Node.js 서버 앱은 **실행할 때도** `node_modules`(운영용 라이브러리)가 필요합니다. 빌드 결과만 복사하고 라이브러리를 빠뜨렸습니다.
- **해결**: 실행 스테이지에서 `npm ci --omit=dev`로 운영용 라이브러리만 설치하거나, 빌드 스테이지에서 만든 운영용 `node_modules`를 `COPY --from`으로 가져옵니다. 이 내용은 [Node.js 앱 컨테이너화](../part8-practice/01-node-app)에서 실습합니다.

## 직접 해 보기

### 문제 1 ⭐ 스테이지 읽기

다음 Dockerfile의 최종 이미지 베이스는 무엇이고, `npm`은 최종 이미지에 들어 있나요?

```dockerfile
FROM node:22-alpine AS build
RUN npm --version
FROM nginx:1.27-alpine
COPY --from=build /etc/alpine-release /tmp/
```

::: details 정답 보기
최종 이미지 베이스는 `nginx:1.27-alpine`입니다. `npm`은 `build` 스테이지에만 있고 최종 이미지에는 들어 있지 않습니다. 최종 이미지에는 `build` 스테이지에서 복사한 `/tmp/alpine-release` 파일 하나만 더해집니다.
:::

### 문제 2 ⭐ 크기 확인

`dw-c-web:multi`에서 우리가 더한 레이어 크기를 `docker history`로 확인하고, 이미지 크기가 `nginx:1.27-alpine`과 같게 보이는 이유를 설명하세요.

::: details 정답 보기
`COPY /app/dist/ ...` 레이어가 1.15kB입니다. `docker images`의 크기는 MB 단위로 반올림해 보여 주므로 48.2MB로 같게 보입니다.
:::

### 문제 3 ⭐⭐ 테스트 스테이지 추가

`Dockerfile`에 `build` 스테이지를 이어받아 `node --version`을 실행하는 `test` 스테이지를 추가하세요. 기본 빌드 결과는 여전히 nginx 이미지여야 하고, `--target test`로는 테스트 스테이지만 빌드되어야 합니다.

::: details 정답 보기
`build` 스테이지와 `runtime` 스테이지 **사이**에 넣습니다.

```dockerfile
FROM build AS test
RUN node --version
```

`runtime`이 여전히 마지막이므로 기본 빌드는 nginx 이미지입니다. `docker build --target test -t dw-c-web:test .`로 테스트만 실행합니다. 이때 BuildKit은 `runtime` 스테이지를 건너뜁니다. 반대로 기본 빌드에서는 `runtime`이 `test`를 참조하지 않으므로 `test` 스테이지를 건너뜁니다.
:::

### 문제 4 ⭐⭐ 실행 스테이지 바꾸기

`Dockerfile.busybox`를 참고해, 실행 스테이지를 `nginx:1.27-alpine`으로 두되 포트 8080에서 서비스하려면 무엇을 해야 할까요?

::: details 정답 보기
nginx 기본 설정은 80번 포트를 씁니다. 8080으로 바꾸려면 설정 파일을 덮어써야 합니다.

```nginx [default.conf]
server {
    listen 8080;
    root /usr/share/nginx/html;
    index index.html;
}
```

```dockerfile
FROM nginx:1.27-alpine AS runtime
COPY default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
```

`EXPOSE 8080`만 바꾸는 것으로는 부족합니다. `EXPOSE`는 문서일 뿐이라는 것을 02 레슨에서 확인했습니다.
:::

### 문제 5 ⭐⭐⭐ 베이스 고르기

다음 세 앱의 실행 스테이지 베이스로 무엇을 고르겠습니까? 이유도 적어 보세요.

1. Vite로 빌드한 React 정적 사이트
2. 네이티브 모듈(`bcrypt` 등 C++ 확장)을 쓰는 Node.js API 서버
3. 운영 중 장애가 나면 컨테이너에 들어가 `curl`로 점검해야 하는 내부 관리 도구

::: details 정답 보기
1. `nginx:1.27-alpine` 같은 작은 웹 서버 이미지. 실행에 Node.js가 필요 없습니다.
2. `node:22-slim`(glibc). 미리 빌드된 네이티브 모듈이 glibc를 전제로 하는 경우가 많아 alpine에서 문제가 생길 수 있습니다. alpine을 쓰려면 빌드 스테이지도 alpine으로 맞춰 컴파일합니다.
3. 셸과 패키지 관리자가 있는 alpine이나 slim. distroless는 셸이 없어 들어가 점검할 수 없습니다. 다만 운영 이미지에 디버깅 도구를 넣는 것은 공격 면적을 늘리므로, 가능하면 별도 디버그 컨테이너를 쓰는 방법도 검토합니다.
:::

## 확인 퀴즈

1. 멀티 스테이지 빌드에서 최종 이미지가 되는 것은 어느 스테이지인가요?
2. `COPY --from=build`는 어디에서 파일을 가져오나요?
3. `--target build`로 빌드할 때 BuildKit은 `runtime` 스테이지를 어떻게 하나요?
4. 이번 실측에서 single, multi(nginx), busybox 이미지 크기는 각각 얼마였나요?
5. distroless 이미지에서 셸 형식 `CMD`를 쓰면 안 되는 이유는?

::: details 정답 보기
1. 마지막 스테이지(또는 `--target`으로 지정한 스테이지)입니다.
2. 빌드 컨텍스트가 아니라 `build` 스테이지의 파일 시스템입니다.
3. 필요 없으므로 건너뜁니다(메타데이터도 불러오지 않음).
4. 199MB, 48.2MB, 4.42MB입니다.
5. 셸 형식은 `/bin/sh -c`로 실행되는데 distroless에는 `/bin/sh`가 없기 때문입니다.
:::

## 정리

- 빌드 도구와 실행 환경을 스테이지로 나누고, `COPY --from=스테이지`로 결과물만 옮깁니다.
- 최종 이미지는 마지막 스테이지이며, 크기는 실행 스테이지의 베이스가 거의 결정합니다.
- 실측: 한 단계 199MB → nginx 멀티 스테이지 48.2MB → busybox 4.42MB, 우리 레이어는 1.15kB였습니다.
- `--target`으로 원하는 스테이지까지만 빌드하고, BuildKit은 필요 없는 스테이지를 건너뜁니다.
- alpine(musl)·slim(glibc)·distroless(셸 없음)는 크기뿐 아니라 호환성과 디버깅 편의가 다르니 앱에 맞춰 고릅니다.

## 다음 단계

빌드는 이제 BuildKit이 담당합니다. 마지막 레슨에서는 BuildKit만의 기능 세 가지, 즉 패키지 다운로드를 빌드 사이에 재사용하는 **캐시 마운트**, 비밀 값을 레이어에 남기지 않는 **시크릿 마운트**, 여러 CPU 아키텍처용 이미지를 만드는 **멀티 플랫폼 빌드**를 [BuildKit과 buildx](./06-buildkit)에서 실습합니다.

실습을 마쳤으면 이미지를 정리합니다.

```bash
docker rmi dw-c-web:single dw-c-web:build-stage dw-c-web:busybox
```
