---
title: 'BuildKit과 buildx: 캐시 마운트 · 시크릿 · 멀티 플랫폼'
---

# BuildKit과 buildx: 캐시 마운트 · 시크릿 · 멀티 플랫폼

<LessonMeta level="초급" :minutes="50" prev="멀티 스테이지 빌드로 빌드 도구를 최종 이미지에서 떼어 내고, --target과 베이스 이미지 선택으로 이미지를 199MB에서 48.2MB(busybox는 4.42MB)로 줄였습니다." />

## 이번에 배울 것

- BuildKit(빌드킷)과 buildx(빌드엑스)가 무엇이고, `docker build`와 어떤 관계인지
- 예전 빌더(레거시 빌더)와의 차이, `DOCKER_BUILDKIT` 환경 변수
- `--progress=plain`으로 빌드 로그를 모두 펼쳐 보기
- `RUN --mount=type=cache`: 패키지 다운로드 캐시를 빌드 사이에 재사용하되 이미지에는 넣지 않기
- `RUN --mount=type=secret`: 토큰을 빌드 중에만 쓰고 **이미지·history에 남기지 않기**(직접 확인)
- `docker buildx build --platform`: 다른 CPU(arm64)용 이미지 만들기와, 기본 드라이버로는 여러 플랫폼을 한 번에 만들 수 없는 이유
- `docker buildx du`로 빌드 캐시가 디스크를 얼마나 쓰는지 읽기

## 먼저 알아 둘 것

- [레이어와 빌드 캐시](./04-layers-cache): 캐시 무효화 규칙, 뒤에서 지워도 앞 레이어에 남는다는 것
- [멀티 스테이지 빌드](./05-multi-stage)
- [명령어 자세히](./02-instructions)의 `ARG`, 그리고 "비밀 값을 `ARG`·`ENV`로 넣지 않는다"는 경고

실습 폴더는 `C:\docker-practice\part2\06`(macOS·Linux는 `~/docker-practice/part2/06`)입니다. 이미지 이름은 `dw-c-npm`, `dw-c-secret`, `dw-c-arch` 등을 씁니다.

## 비유로 이해하기

BuildKit은 **새로 들인 주방 시스템**입니다. 예전 주방(레거시 빌더)은 레시피를 한 줄씩 순서대로만 처리했지만, 새 주방은 서로 상관없는 일을 동시에 하고, 쓰지 않을 요리(스테이지)는 아예 건너뜁니다. 그리고 세 가지 특별한 설비가 있습니다.

- **캐시 마운트** = 주방 한쪽의 **식재료 창고**. 매번 시장(인터넷)에 가지 않고 창고에서 꺼내 씁니다. 창고는 주방에 붙어 있을 뿐, 손님에게 나가는 도시락(이미지)에는 들어가지 않습니다.
- **시크릿 마운트** = 조리하는 동안만 잠깐 보여 주는 **금고 비밀번호 쪽지**. 쓰고 나면 바로 회수해서, 도시락에도 조리 기록(history)에도 남지 않습니다. 반면 `ARG`로 넘기는 것은 쪽지 내용을 **조리 기록장에 그대로 받아 적는 것**과 같습니다.
- **멀티 플랫폼** = 같은 레시피로 **가스레인지용과 인덕션용**(amd64용과 arm64용) 도시락을 함께 만드는 것. 다만 지금 주방(기본 드라이버)은 한 번에 한 종류만 포장할 수 있습니다.

## 개념 설명

### BuildKit, buildx, docker build

```mermaid
flowchart LR
  u["docker build"] -->|"별칭(Desktop)"| bx["docker buildx build<br/>(CLI 플러그인)"]
  bx --> drv{"빌더 드라이버"}
  drv -->|"docker 드라이버(기본)"| bk1["엔진 내장 BuildKit"]
  drv -->|"docker-container 드라이버"| bk2["컨테이너로 띄운 BuildKit"]
  bk1 --> st["엔진의 이미지 저장소"]
```

- **BuildKit**: 이미지를 실제로 만드는 빌드 엔진입니다. 병렬 빌드, 필요 없는 스테이지 건너뛰기, 캐시 마운트, 시크릿 등을 지원합니다. **Docker Engine 23.0부터 리눅스에서도 기본 빌더**가 되었고, Docker Desktop은 그 전부터 기본으로 써 왔습니다.
- **buildx**: BuildKit을 다루는 CLI 플러그인입니다. Docker Desktop에서 `docker build`는 사실 `docker buildx build`의 별칭입니다.
- **빌더 드라이버**: buildx가 BuildKit을 어디서 돌릴지 정하는 방식입니다. 기본은 엔진에 내장된 BuildKit을 쓰는 `docker` 드라이버입니다.

확인해 봅니다.

```bash
docker buildx version
docker build --help
```

```text
github.com/docker/buildx v0.12.1-desktop.4 6996841df2f61988c2794d84d33205368f96c317

Usage:  docker buildx build [OPTIONS] PATH | URL | -
...
```

`docker build --help`가 `docker buildx build`의 사용법을 보여 줍니다. 01 레슨의 오류 메시지에 `"docker buildx build" requires exactly 1 argument`라고 나왔던 이유입니다.

```bash
docker buildx ls
```

```text
NAME/NODE       DRIVER/ENDPOINT STATUS  BUILDKIT PLATFORMS
default *       docker                           
  default       default         running v0.12.5  linux/amd64, linux/amd64/v2, linux/amd64/v3, linux/arm64, linux/riscv64, linux/ppc64le, linux/s390x, linux/386, linux/mips64le, linux/mips64, linux/arm/v7, linux/arm/v6
desktop-linux   docker                           
  desktop-linux desktop-linux   running v0.12.5  linux/amd64, linux/amd64/v2, linux/amd64/v3, linux/arm64, linux/riscv64, linux/ppc64le, linux/s390x, linux/386, linux/mips64le, linux/mips64, linux/arm/v7, linux/arm/v6
```

- `default *`: 지금 쓰는 빌더(별표)입니다. `DRIVER`가 `docker`, 엔진 내장 BuildKit 버전은 `v0.12.5`입니다.
- `PLATFORMS`: 이 빌더가 만들 수 있는 CPU 아키텍처 목록입니다. 내 PC는 `amd64`(일반 Intel·AMD)인데 `arm64` 등도 보이는 것은 Docker Desktop이 **QEMU 에뮬레이션**(다른 CPU의 명령을 흉내 내 실행하는 기술)을 미리 설치해 두었기 때문입니다.

### 레거시 빌더와 DOCKER_BUILDKIT

`DOCKER_BUILDKIT=0`으로 예전 빌더를 강제로 쓸 수 있습니다. 비교를 위해 01 레슨의 `dw-c-menu` 폴더에서 실행했습니다.

::: code-group

```bash [bash]
DOCKER_BUILDKIT=0 docker build -t dw-c-menu:legacy .
```

```powershell [PowerShell]
$env:DOCKER_BUILDKIT = "0"; docker build -t dw-c-menu:legacy .; Remove-Item Env:DOCKER_BUILDKIT
```

:::

```text
DEPRECATED: The legacy builder is deprecated and will be removed in a future release.
            BuildKit is currently disabled; enable it by removing the DOCKER_BUILDKIT=0
            environment-variable.

Step 1/5 : FROM alpine:3.20
 ---> bf8527eb54c3
Step 2/5 : RUN apk add --no-cache curl
 ---> Using cache
 ---> 950b0d59da24
Step 3/5 : COPY menu.sh /usr/local/bin/menu.sh
 ---> Using cache
 ---> df78e766de9b
...
Step 5/5 : CMD ["/usr/local/bin/menu.sh"]
 ---> Using cache
 ---> c667cc9766e2
```

- 첫 줄부터 **"레거시 빌더는 폐기 예정"** 이라는 경고가 나옵니다.
- 출력 모양이 완전히 다릅니다. `#번호` 대신 `Step 1/5`, `CACHED` 대신 `Using cache`, 그리고 단계마다 중간 이미지 ID(`---> 950b0d59da24`)를 만듭니다. 오래된 블로그 글의 빌드 출력이 이 모양이면 레거시 빌더로 빌드한 것입니다.
- 레거시 빌더에서는 이 레슨의 `RUN --mount`, `COPY --chmod` 같은 기능을 쓸 수 없습니다.

`DOCKER_BUILDKIT=1`은 Engine 18.09~22.x의 리눅스에서 BuildKit을 켜던 방법입니다. 지금은 기본값이 BuildKit이므로 설정하지 않아도 됩니다. CI 서버의 Docker가 아주 오래된 경우에만 확인합니다.

### --progress=plain

BuildKit의 기본 출력(`--progress=auto`)은 터미널이면 한 화면에 접어서 보여 주고, 다 끝나면 `RUN`의 출력을 지웁니다. 빌드가 실패하거나 `RUN`이 무엇을 출력했는지 보고 싶을 때는 `--progress=plain`으로 모든 줄을 펼칩니다.

```bash
docker build --progress=plain -t dw-c-npm:cache -f Dockerfile.cache .
```

이 위키의 빌드 출력이 `#8 7.661 added 85 packages in 7s`처럼 모든 줄을 보여 준 것은 `--progress=plain`이거나 출력을 파일·파이프로 보냈기 때문입니다(터미널이 아니면 자동으로 plain이 됩니다). 단, **캐시된 단계(`CACHED`)는 다시 실행되지 않으므로 출력도 없습니다.** 출력을 꼭 다시 보고 싶으면 `--no-cache`를 함께 씁니다.

환경 변수 `BUILDKIT_PROGRESS=plain`으로 기본값을 바꿀 수도 있습니다.

### Dockerfile 문법 지시자: `# syntax=`

```dockerfile
# syntax=docker/dockerfile:1
```

Dockerfile 맨 첫 줄의 이 주석은 **파서 지시자(parser directive)** 입니다. "이 Dockerfile은 `docker/dockerfile:1` 문법(최신 1.x)으로 해석하라"는 뜻이고, BuildKit은 그 문법 해석기(프런트엔드)를 이미지로 받아 씁니다. 빌드 출력에 이런 줄이 보입니다.

```text
#2 resolve image config for docker.io/docker/dockerfile:1
#3 docker-image://docker.io/docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
```

- 엔진을 업데이트하지 않아도 최신 Dockerfile 기능을 쓸 수 있게 해 줍니다. 이 레슨의 `RUN --mount`, `RUN --network`를 쓰는 Dockerfile에 붙였습니다.
- 반드시 **첫 줄**이어야 합니다. 그 위에 다른 주석이나 빈 줄이 있으면 평범한 주석으로 취급됩니다.
- 인터넷이 막힌 환경에서는 문법 이미지를 받지 못해 빌드가 실패할 수 있습니다. 그런 곳에서는 지시자를 빼고 엔진 내장 문법을 씁니다.

### 캐시 마운트: RUN --mount=type=cache

04 레슨에서 `package.json`이 바뀌면 `npm ci`가 다시 실행되어 패키지를 **전부 다시** 내려받는 것을 봤습니다. 하나만 추가해도 85개를 다시 받습니다. 캐시 마운트는 패키지 관리자의 다운로드 캐시 폴더를 **빌드와 빌드 사이에 보존되는 별도 저장소**로 연결합니다.

```dockerfile [Dockerfile.nocache]
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
CMD ["node", "server.js"]
```

```dockerfile [Dockerfile.cache]
# syntax=docker/dockerfile:1
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund --prefer-offline
COPY . .
CMD ["node", "server.js"]
```

- `--mount=type=cache,target=/root/.npm`: npm의 다운로드 캐시 폴더(`/root/.npm`)를 캐시 마운트로 연결합니다. 이 `RUN`이 끝나면 마운트는 떨어지고, 그 안의 내용은 **이미지 레이어에 들어가지 않고** BuildKit 쪽에 보관됩니다.
- `--prefer-offline`: 캐시에 있으면 네트워크 확인 없이 캐시를 먼저 쓰라는 npm 옵션입니다.
- 언어별 캐시 폴더 예: pip `/root/.cache/pip`, Maven `/root/.m2`, Go `/root/.cache/go-build`, apk `/var/cache/apk`, apt `/var/cache/apt`(apt는 `sharing=locked`를 함께 권장).

#### 효과 1: 이미지가 작아짐(실측)

캐시 마운트 없이 `npm ci`를 하면 npm의 다운로드 캐시가 이미지 안에 남습니다.

```bash
docker run --rm dw-c-npm:nocache du -sh /root/.npm /app/node_modules
```

```text
10.1M	/root/.npm
74.0M	/app/node_modules
```

```bash
docker run --rm dw-c-npm:cache ls -la /root/.npm
docker run --rm dw-c-npm:cache du -sh /app/node_modules
```

```text
ls: /root/.npm: No such file or directory
74.0M	/app/node_modules
```

설치된 라이브러리(`node_modules`)는 74.0M로 같지만, 캐시 마운트를 쓴 이미지에는 npm 다운로드 캐시(`/root/.npm`, 10.1M)가 없습니다.

`docker history`로 `npm ci` 레이어를 비교하면 캐시 마운트를 쓴 쪽이 51.4MB, 쓰지 않은 쪽이 60.2MB로, 대략 npm 캐시 크기만큼 차이가 났습니다. 04 레슨의 `--no-cache` 패키지 옵션처럼 "다운로드 캐시를 이미지에 남기지 않는" 효과가 저절로 생깁니다.

#### 효과 2: 다시 빌드할 때 네트워크 없이도 설치(실측)

캐시가 정말 보존되는지 가장 확실하게 확인하는 방법은 **네트워크를 끊고** 설치해 보는 것입니다. `RUN --network=none`은 그 단계만 네트워크 없이 실행하는 옵션이고, `npm ci --offline`은 캐시에 없는 패키지가 있으면 실패하게 하는 옵션입니다.

```dockerfile [Dockerfile.offline]
# syntax=docker/dockerfile:1
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN --network=none --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund --offline
```

`Dockerfile.cache`로 한 번 빌드해 캐시를 채운 뒤 실행했습니다.

```bash
docker build --progress=plain -f Dockerfile.offline -t dw-c-npm:offline .
```

```text
#11 5.641 added 87 packages in 5s
```

**네트워크가 없는데도** 87개 패키지가 설치되었습니다. 캐시 마운트에 앞 빌드가 받아 둔 패키지가 남아 있기 때문입니다. 같은 Dockerfile에서 캐시 마운트만 뺀 `Dockerfile.offline-nomount`는 이렇게 실패합니다.

```dockerfile [Dockerfile.offline-nomount]
# syntax=docker/dockerfile:1
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN --network=none \
    npm ci --omit=dev --no-audit --no-fund --offline
```

```text
#11 2.325 npm error code ENOTCACHED
#11 2.325 npm error request to https://registry.npmjs.org/xtend/-/xtend-4.0.2.tgz failed: cache mode is 'only-if-cached' but no cached response is available.
...
#11 ERROR: process "/bin/sh -c npm ci --omit=dev --no-audit --no-fund --offline" did not complete successfully: exit code: 1
```

```mermaid
flowchart LR
  b1["빌드 1<br/>npm ci"] -->|"다운로드한 패키지 저장"| cm[("캐시 마운트<br/>/root/.npm")]
  cm -->|"다음 빌드에 다시 연결"| b2["빌드 2<br/>npm ci"]
  b1 --> l1["이미지 레이어<br/>node_modules만"]
  b2 --> l2["이미지 레이어<br/>node_modules만"]
```

캐시 마운트는 빌드 사이에 이어지지만 이미지 레이어에는 들어가지 않습니다.

#### 빌드 시간은 얼마나 줄까

이 위키 환경에서 의존성을 하나씩 추가하며 여러 번 쟀을 때, `npm ci` 시간은 캐시 마운트가 있을 때 약 6~16초, 없을 때 약 9~14초로 **네트워크 상태에 따른 흔들림이 더 커서** 일정한 차이를 보여 주지 못했습니다. npm 레지스트리가 빠르고 패키지가 적으면 차이가 작고, 패키지가 많거나 네트워크가 느린 환경(사내 프록시, 해외 저장소)일수록 효과가 커집니다. 숫자는 자기 프로젝트에서 직접 재어 보는 것을 권합니다.

#### 캐시 마운트 주의점

- `--no-cache`로 빌드하면 캐시 마운트도 **빈 상태로 새로 시작**하는 것을 이 위키 환경에서 확인했습니다(앞 빌드가 남긴 파일이 보이지 않았음). 캐시를 비우려는 목적이 아니라면 `--no-cache`를 습관적으로 쓰지 않습니다.
- 캐시 마운트는 **빌더마다 따로** 있습니다. CI 서버처럼 매번 새 빌더를 만드는 환경에서는 효과가 없고, 그때는 레지스트리 캐시(`--cache-to`/`--cache-from`)를 검토합니다.
- 캐시 내용은 언제든 정리될 수 있습니다. **캐시가 없어도 빌드가 성공하도록** 써야 합니다(그래서 실무 Dockerfile에는 `--offline`이 아니라 `--prefer-offline`을 씁니다).

### 시크릿 마운트: RUN --mount=type=secret

사내 패키지 저장소에서 라이브러리를 받으려면 토큰이 필요한 경우가 있습니다. 먼저 **잘못된 방법**을 봅니다.

::: danger 실습 토큰은 가짜 값입니다
아래 `example-only-token`은 예시 값입니다. 실제 토큰을 실습에 쓰지 않습니다. 실제 토큰 파일은 `.gitignore`와 `.dockerignore`에 넣어 git과 빌드 컨텍스트에서 모두 뺍니다.
:::

```dockerfile [Dockerfile.arg]
FROM alpine:3.20
ARG NPM_TOKEN
RUN echo "토큰 길이: ${#NPM_TOKEN}" && echo "//registry.example.com/:_authToken=${NPM_TOKEN}" > /root/.npmrc && rm /root/.npmrc
```

`.npmrc`를 같은 `RUN`에서 만들고 지웠으므로 파일은 레이어에 남지 않습니다(04 레슨). 그러면 안전할까요?

```bash
docker build --progress=plain --build-arg NPM_TOKEN=example-only-token -t dw-c-secret:arg -f Dockerfile.arg .
docker history --no-trunc dw-c-secret:arg --format '{{.CreatedBy}}'
```

```text
#5 0.356 토큰 길이: 18
RUN |1 NPM_TOKEN=example-only-token /bin/sh -c echo "토큰 길이: ${#NPM_TOKEN}" && echo "//registry.example.com/:_authToken=${NPM_TOKEN}" > /root/.npmrc && rm /root/.npmrc # buildkit
ARG NPM_TOKEN
...
```

**토큰이 `docker history`에 평문으로 남았습니다**(`RUN |1 NPM_TOKEN=example-only-token ...`). `ARG`를 쓴 `RUN`은 그 값이 이미지 기록에 함께 저장됩니다. 이미지를 레지스트리에 올리면 받는 누구나 볼 수 있습니다. 반면 `docker image inspect`의 `Env`에는 나오지 않아(`["PATH=..."]`뿐) 놓치기 쉽습니다.

이제 **시크릿 마운트**입니다.

```dockerfile [Dockerfile.secret]
# syntax=docker/dockerfile:1
FROM alpine:3.20
RUN --mount=type=secret,id=npm_token \
    echo "토큰 길이: $(wc -c < /run/secrets/npm_token)" && ls -l /run/secrets/
RUN ls /run/secrets/ 2>&1 || echo "다음 단계에는 시크릿이 없음"
```

토큰은 파일로 준비하고, `.dockerignore`에 넣어 빌드 컨텍스트에서 뺍니다.

::: code-group

```bash [bash]
printf 'example-only-token\n' > npm_token.txt
echo "npm_token.txt" > .dockerignore
```

```powershell [PowerShell]
Set-Content -Encoding ascii npm_token.txt "example-only-token"
Set-Content -Encoding ascii .dockerignore "npm_token.txt"
```

:::

```bash
docker build --progress=plain --secret id=npm_token,src=npm_token.txt -t dw-c-secret:mount -f Dockerfile.secret .
```

```text
#8 0.302 토큰 길이: 19
#8 0.303 total 4
#8 0.303 -r--------    1 root     root            19 Dec  1 02:37 npm_token
#9 0.484 ls: /run/secrets/: No such file or directory
#9 0.484 다음 단계에는 시크릿이 없음
```

- `--secret id=npm_token,src=npm_token.txt`: 내 PC의 `npm_token.txt`를 `npm_token`이라는 이름의 시크릿으로 빌더에 넘깁니다. 빌드 컨텍스트와는 별개의 통로입니다.
- `--mount=type=secret,id=npm_token`: 이 `RUN`이 실행되는 동안만 `/run/secrets/npm_token` 파일로 보입니다. 권한은 `-r--------`(root만 읽기)입니다. `target=경로`로 위치를, `env=이름`으로 환경 변수로 받게 할 수도 있습니다(`env=`는 최신 Dockerfile 문법에서 지원).
- 길이가 19인 것은 파일 끝의 줄바꿈까지 센 것입니다. 실제로 쓸 때는 `$(cat /run/secrets/npm_token)`으로 읽습니다.
- **다음 `RUN`에서는 `/run/secrets/`가 없습니다.** 마운트는 그 `RUN` 동안만 존재합니다.

정말 남지 않았는지 확인합니다.

```bash
docker history --no-trunc dw-c-secret:mount --format '{{.CreatedBy}}'
```

```text
RUN /bin/sh -c ls /run/secrets/ 2>&1 || echo "다음 단계에는 시크릿이 없음" # buildkit
RUN /bin/sh -c echo "토큰 길이: $(wc -c < /run/secrets/npm_token)" && ls -l /run/secrets/ # buildkit
CMD ["/bin/sh"]
...
```

history에는 `RUN` 명령 문자열만 있고 토큰 값은 없습니다. history 전체에서 토큰 문자열을 세어 봐도

::: code-group

```bash [bash]
docker history --no-trunc dw-c-secret:mount --format '{{.CreatedBy}}' | grep -c example-only-token
```

```powershell [PowerShell]
(docker history --no-trunc dw-c-secret:mount --format '{{.CreatedBy}}' | Select-String example-only-token).Count
```

:::

```text
0
```

**0건**입니다. 컨테이너 안에도 없습니다.

```bash
docker run --rm dw-c-secret:mount ls -la /run/secrets
```

```text
ls: /run/secrets: No such file or directory
```

```mermaid
sequenceDiagram
  participant C as docker CLI
  participant B as BuildKit
  participant R as RUN 단계
  participant L as 이미지 레이어
  C->>B: --secret id=npm_token (별도 통로)
  B->>R: /run/secrets/npm_token 임시 마운트
  R->>R: 토큰으로 인증, 패키지 받기
  R-->>B: 단계 종료, 마운트 해제
  B->>L: 바뀐 파일만 기록(토큰 없음)
```

시크릿은 빌드 컨텍스트와 다른 통로로 빌더에 전달되고, 그 `RUN` 동안만 임시로 붙었다가 떨어지므로 레이어와 history 어디에도 남지 않습니다.

| 방법 | 레이어에 파일 | history에 값 | 권장 |
|---|---|---|---|
| `COPY .npmrc` 후 `RUN rm` | **남음**(앞 레이어) | 아니요 | 금지 |
| `ARG TOKEN` + `RUN ... $TOKEN` | 같은 `RUN`에서 지우면 안 남음 | **남음** | 금지 |
| `ENV TOKEN=...` | - | 이미지 설정에 **남음** | 금지 |
| `RUN --mount=type=secret` | 안 남음 | 안 남음 | **권장** |

::: warning 시크릿을 써도 조심할 점
- `RUN` 안에서 토큰을 **파일로 복사하거나 `echo`로 출력**하면 그 결과는 레이어나 빌드 로그에 남습니다. 시크릿 파일은 읽기만 하고, 출력하지 않습니다(위 실습은 길이만 출력했습니다).
- 멀티 스테이지 빌드라면 시크릿을 쓰는 단계를 빌드 스테이지에 두어, 실수로 남은 흔적도 최종 이미지에 들어가지 않게 합니다.
- 컨테이너 **실행 중에** 필요한 비밀 값(DB 비밀번호 등)은 빌드 시크릿이 아니라 실행 시점의 시크릿·환경 변수 파일로 넘깁니다. [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

SSH 키로 비공개 git 저장소를 받아야 할 때는 비슷한 방식의 `RUN --mount=type=ssh`와 `docker build --ssh default`가 있습니다(이 위키 환경에서는 실행하지 않았습니다).

### 멀티 플랫폼 빌드: buildx build --platform

요즘 서버와 노트북에는 두 종류의 CPU가 많습니다.

- `linux/amd64`: 일반적인 Intel·AMD PC와 서버
- `linux/arm64`: Apple Silicon Mac(M 시리즈), AWS Graviton 같은 ARM 서버, 라즈베리 파이 4 이상

amd64용으로 만든 이미지는 arm64 서버에서 (에뮬레이션 없이는) 실행되지 않습니다. 그래서 공식 이미지들은 **한 태그 안에 여러 플랫폼용 이미지를 묶은 목록(매니페스트 리스트)** 으로 배포되고, `docker pull`은 내 CPU에 맞는 것을 골라 받습니다.

```dockerfile [06p/Dockerfile]
FROM alpine:3.20
RUN echo "빌드한 아키텍처: $(uname -m)" > /arch.txt
CMD ["cat", "/arch.txt"]
```

#### 기본 드라이버로 두 플랫폼을 한 번에

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t dw-c-arch:1.0 .
```

```text
ERROR: Multi-platform build is not supported for the docker driver.
Switch to a different driver, or turn on the containerd image store, and try again.
Learn more at https://docs.docker.com/go/build-multi-platform/
```

기본 `docker` 드라이버는 결과를 엔진의 기존 이미지 저장소에 넣는데, 이 저장소는 **한 이름에 한 플랫폼 이미지만** 담을 수 있습니다. 그래서 여러 플랫폼을 한 번에 만들 수 없습니다. 오류 메시지가 해결책 두 가지를 알려 줍니다.

1. **다른 드라이버로 빌더 만들기**: `docker-container` 드라이버는 BuildKit을 별도 컨테이너로 띄웁니다.
2. **containerd 이미지 저장소 켜기**: Docker Desktop 설정의 "Use containerd for pulling and storing images"를 켜면 엔진이 여러 플랫폼 이미지를 저장할 수 있습니다.

이 위키 환경에서는 공용 Docker 설정을 바꾸지 않기 위해 두 방법 모두 **실행하지 않았습니다.** 공식 문서 기준의 명령은 다음과 같습니다.

```bash
# 1) docker-container 드라이버 빌더를 만들고 사용
docker buildx create --name dw-c-builder --driver docker-container --use
# 2) 여러 플랫폼으로 빌드해 레지스트리에 바로 올림(로컬 엔진에는 담기지 않음)
docker buildx build --platform linux/amd64,linux/arm64 -t registry.example.com/hanbit/arch:1.0 --push .
# 3) 다 쓴 빌더 정리(빌더 컨테이너와 그 캐시가 지워집니다)
docker buildx rm dw-c-builder
```

- `docker-container` 드라이버로 여러 플랫폼을 빌드하면 결과는 빌더 안에만 있으므로, 보통 `--push`로 레지스트리에 올리거나 `--output type=oci,dest=파일.tar`로 파일에 씁니다. `--load`로 로컬 엔진에 넣는 것은 한 플랫폼씩만 됩니다(containerd 저장소를 켜지 않은 경우).
- 레지스트리에 올리는 실습은 [레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)에서 로컬 레지스트리로 합니다.

#### 한 플랫폼씩은 기본 드라이버로도 됩니다(실측)

```bash
docker buildx build --platform linux/arm64 --load -t dw-c-arch:arm64 .
```

```text
#4 [1/2] FROM docker.io/library/alpine:3.20@sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc
#5 [2/2] RUN echo "빌드한 아키텍처: $(uname -m)" > /arch.txt
#6 naming to docker.io/library/dw-c-arch:arm64 done
```

(단계 줄만 남겼습니다. 빌드는 약 5.4초 걸렸습니다.)

```bash
docker run --rm dw-c-arch:arm64
docker image inspect dw-c-arch:arm64 --format '{{.Os}}/{{.Architecture}}'
```

```text
WARNING: The requested image's platform (linux/arm64) does not match the detected host platform (linux/amd64/v3) and no specific platform was requested
빌드한 아키텍처: aarch64
linux/arm64
```

- amd64 PC에서 **arm64 이미지를 만들고 실행까지** 했습니다. `uname -m`이 `aarch64`(arm64의 다른 이름)입니다. QEMU 에뮬레이션 덕분입니다.
- 실행할 때 경고가 나옵니다. 내 PC와 다른 플랫폼이라는 뜻이고, `docker run --platform linux/arm64`로 명시하면 경고가 사라집니다.
- 에뮬레이션은 **느립니다.** 이 예처럼 `echo` 한 줄은 괜찮지만, 큰 프로젝트를 에뮬레이션으로 컴파일하면 몇 배에서 몇십 배 느려질 수 있습니다. Go처럼 교차 컴파일을 지원하는 언어는 Dockerfile의 `ARG TARGETPLATFORM`, `ARG BUILDPLATFORM` 같은 자동 빌드 인자와 `FROM --platform=$BUILDPLATFORM`으로 **빌드는 내 CPU에서, 결과물만 목표 CPU용**으로 만드는 방법을 씁니다.
- `alpine:3.20` 태그를 arm64용으로 받아 썼지만, 로컬의 `alpine:3.20` 이미지는 그대로 amd64로 남아 있었습니다(`docker image inspect alpine:3.20`으로 확인).

```mermaid
flowchart TD
  df["Dockerfile"] --> bx["docker buildx build"]
  bx -->|"--platform linux/arm64 --load"| one["로컬 이미지 1개<br/>(docker 드라이버 가능)"]
  bx -->|"--platform amd64,arm64"| q{"드라이버"}
  q -->|"docker"| err["오류: 지원하지 않음"]
  q -->|"docker-container 또는 containerd 저장소"| multi["매니페스트 리스트<br/>--push로 레지스트리에"]
```

### 빌드 캐시 디스크 사용량: docker buildx du

빌드 캐시(레이어 캐시, 캐시 마운트, 빌드 컨텍스트 사본)는 이미지와 별도로 디스크를 씁니다. `docker buildx du`는 그 사용량을 **읽기만** 합니다.

```bash
docker buildx du
```

```text
ID						RECLAIMABLE	SIZE		LAST ACCESSED
...
Shared:		4.762GB
Private:	2.618GB
Reclaimable:	7.38GB
Total:		7.38GB
```

(항목 목록은 길어서 줄였습니다. 숫자는 이 PC에서 다른 프로젝트까지 포함한 값이라 여러분과 크게 다릅니다.)

| 항목 | 뜻 |
|---|---|
| `ID` 목록 | 캐시 기록 하나하나. 뒤에 `*`가 붙은 것은 지금 사용 중 |
| `RECLAIMABLE` | 지금 지워도 되는지(사용 중이 아닌지) |
| `Shared` | 이미지 레이어 등과 공유되는 부분. 캐시를 지워도 이미지가 쓰고 있으면 공간이 돌아오지 않음 |
| `Private` | 빌드 캐시만 쓰는 부분 |
| `Reclaimable` | 정리하면 회수할 수 있는 크기 |

캐시 종류별로 보고 싶으면 `--filter type=...`(예: `type=exec.cachemount`는 캐시 마운트, `type=regular`는 레이어 캐시), 자세한 내용은 `--verbose`를 씁니다.

::: danger 빌드 캐시 정리는 신중하게
빌드 캐시를 지우는 명령은 `docker builder prune`(또는 `docker buildx prune`)입니다. 필터 없이 실행하면 **이 PC의 모든 프로젝트의 빌드 캐시**가 사라져, 다른 프로젝트의 다음 빌드가 처음부터 다시 받고 컴파일하게 됩니다. `-a`를 붙이면 사용 중이 아닌 캐시까지 모두 지웁니다. 이 위키 환경에서는 실행하지 않았습니다. `--filter until=168h`(7일 넘게 안 쓴 것만)처럼 범위를 좁히는 방법과 디스크 관리 전반은 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)에서 다룹니다.
:::

## 자주 하는 실수

### 실수 1: 기본 드라이버로 여러 플랫폼 빌드

```text
ERROR: Multi-platform build is not supported for the docker driver.
Switch to a different driver, or turn on the containerd image store, and try again.
```

- **원인**: 기본 `docker` 드라이버와 기존 이미지 저장소는 한 이름에 한 플랫폼만 담습니다.
- **해결**: 한 플랫폼씩 `--platform linux/arm64 --load`로 빌드하거나, `docker buildx create --driver docker-container`로 빌더를 만들어 `--push`합니다. 회사 PC에서 Docker Desktop 설정(containerd 저장소)을 바꾸기 전에는 같은 PC를 쓰는 다른 프로젝트에 영향이 없는지 확인합니다.

### 실수 2: --mount 문법을 레거시 빌더에서 씀

- **현상**: `DOCKER_BUILDKIT=0`이 설정된 환경(오래된 CI 설정 등)에서 `RUN --mount=...`가 있는 Dockerfile을 빌드하면 `the --mount option requires BuildKit` 같은 오류가 납니다.
- **원인**: 캐시·시크릿 마운트는 BuildKit 전용입니다.
- **해결**: `DOCKER_BUILDKIT=0` 설정을 지웁니다. Engine 23.0 이상이면 기본이 BuildKit입니다. (오류 문구는 엔진 버전에 따라 다를 수 있으며 이 위키 환경에서 재현하지 않았습니다.)

### 실수 3: 토큰을 ARG로 넘김

```text
RUN |1 NPM_TOKEN=example-only-token /bin/sh -c echo ...
```

- **원인**: `ARG`를 쓴 `RUN`은 값과 함께 history에 기록됩니다.
- **해결**: `RUN --mount=type=secret`과 `docker build --secret`을 씁니다. 이미 토큰이 들어간 이미지를 올렸다면 토큰을 폐기·재발급하고 이미지를 다시 빌드합니다.

### 실수 4: 캐시가 없으면 실패하는 Dockerfile

```text
#11 2.325 npm error code ENOTCACHED
```

- **원인**: 캐시 마운트를 믿고 `--offline` 같은 옵션을 썼는데, 새 빌더·CI·캐시 정리 뒤라 캐시가 비어 있습니다.
- **해결**: 캐시는 "있으면 빠르게"용입니다. `--prefer-offline`처럼 없으면 네트워크에서 받도록 씁니다. (이 레슨의 `--offline`은 캐시를 증명하려는 실험용이었습니다.)

### 실수 5: 시크릿 파일이 빌드 컨텍스트에 들어감

- **현상**: `--secret`을 잘 썼는데 이미지 안에 `npm_token.txt`가 있습니다.
- **원인**: 토큰 파일이 프로젝트 폴더에 있고 Dockerfile에 `COPY . .`가 있습니다. `--secret`과 상관없이 빌드 컨텍스트로도 넘어갔습니다.
- **해결**: 토큰 파일은 프로젝트 밖(예: 홈 폴더)에 두거나, `.dockerignore`에 반드시 넣습니다.

## 직접 해 보기

### 문제 1 ⭐ 빌더 확인

`docker buildx ls`에서 지금 쓰는 빌더의 이름, 드라이버, BuildKit 버전을 찾아 적어 보세요.

::: details 정답 보기
별표(`*`)가 붙은 줄이 지금 빌더입니다. 이 위키 환경에서는 이름 `default`, 드라이버 `docker`, BuildKit `v0.12.5`였습니다. Docker Desktop 버전에 따라 숫자가 다릅니다.
:::

### 문제 2 ⭐ plain 출력

01 레슨의 `dw-c-menu` Dockerfile을 `--progress=plain --no-cache`로 빌드하고, `apk add` 단계에서 설치된 패키지 수를 출력에서 찾아보세요.

::: details 정답 보기
```bash
docker build --progress=plain --no-cache -t dw-c-menu:1.0 .
```

`RUN apk add` 단계의 `(10/10) Installing curl`과 `OK: 13 MiB in 24 packages` 줄에서 확인합니다(숫자는 시점에 따라 다를 수 있습니다). `--no-cache`가 없으면 `CACHED`라서 출력이 보이지 않습니다.
:::

### 문제 3 ⭐⭐ apk 캐시 마운트

01 레슨의 `RUN apk add --no-cache curl`을 캐시 마운트를 쓰는 형태로 바꿔 보세요. (힌트: apk 캐시 폴더는 `/var/cache/apk`, 캐시를 쓰려면 `--no-cache`를 빼야 합니다.)

::: details 정답 보기
```dockerfile
# syntax=docker/dockerfile:1
FROM alpine:3.20
RUN --mount=type=cache,target=/var/cache/apk \
    apk add curl
```

`apk add --no-cache`는 "캐시를 쓰지도 남기지도 않음"이므로, 캐시 마운트를 쓸 때는 빼고, 캐시 폴더 자체를 마운트로 돌립니다. 마운트 덕분에 캐시는 이미지에 남지 않습니다. 다만 alpine 패키지는 작아서 효과가 크지 않을 수 있습니다.
:::

### 문제 4 ⭐⭐ 시크릿을 환경 변수처럼 쓰기

`Dockerfile.secret`의 `RUN`에서 토큰을 읽어 `TOKEN`이라는 셸 변수에 담고, 토큰의 앞 3글자만 출력해 보세요. 토큰 전체는 출력하지 않습니다.

::: details 정답 보기
```dockerfile
RUN --mount=type=secret,id=npm_token \
    TOKEN="$(cat /run/secrets/npm_token)" && echo "앞 3글자: $(echo "$TOKEN" | cut -c1-3)"
```

출력은 `앞 3글자: exa`입니다. 셸 변수는 그 `RUN`이 끝나면 사라지므로 레이어에 남지 않습니다. 실제 토큰은 앞 몇 글자도 로그에 남기지 않는 것이 좋습니다(여기서는 연습용 가짜 값이라 출력했습니다).
:::

### 문제 5 ⭐⭐⭐ arm64 이미지 비교

`dw-c-arch` Dockerfile을 `--platform linux/amd64 --load -t dw-c-arch:amd64`로도 빌드하고, 두 이미지의 `Architecture`와 실행 결과를 비교하세요. 그리고 두 이미지를 한 태그(`dw-c-arch:1.0`)로 묶으려면 무엇이 필요한지 설명하세요.

::: details 정답 보기
`dw-c-arch:amd64`는 `amd64`, 실행 결과 `x86_64`이고, `dw-c-arch:arm64`는 `arm64`, `aarch64`입니다. 한 태그로 묶으려면 매니페스트 리스트가 필요하고, 기본 `docker` 드라이버와 기존 이미지 저장소로는 만들 수 없습니다. `docker-container` 드라이버 빌더에서 `--platform linux/amd64,linux/arm64 --push`로 레지스트리에 올리거나, containerd 이미지 저장소를 켜야 합니다. 다 확인했으면 `docker rmi dw-c-arch:amd64 dw-c-arch:arm64`로 정리합니다.
:::

## 확인 퀴즈

1. Docker Desktop에서 `docker build`는 실제로 어떤 명령을 실행하나요?
2. BuildKit이 리눅스 Docker Engine의 기본 빌더가 된 버전은?
3. 캐시 마운트의 내용은 이미지 레이어에 들어가나요?
4. `ARG`로 넘긴 토큰과 `--mount=type=secret`으로 넘긴 토큰은 `docker history`에서 어떻게 다르게 보이나요?
5. 기본 `docker` 드라이버에서 `--platform linux/amd64,linux/arm64`가 실패하는 이유는?

::: details 정답 보기
1. `docker buildx build`입니다.
2. Docker Engine 23.0입니다.
3. 들어가지 않습니다. 빌더 쪽에 따로 보관되어 다음 빌드에서 다시 연결됩니다.
4. `ARG`는 `RUN |1 NPM_TOKEN=값 ...`처럼 값이 평문으로 남고, 시크릿 마운트는 명령 문자열만 남고 값은 남지 않습니다.
5. 기본 드라이버의 결과가 들어가는 기존 이미지 저장소는 한 이름에 한 플랫폼 이미지만 담을 수 있기 때문입니다.
:::

## 정리

- BuildKit은 Engine 23.0부터 기본 빌더이고, Docker Desktop의 `docker build`는 `docker buildx build`입니다. `DOCKER_BUILDKIT=0`의 레거시 빌더는 폐기 예정입니다.
- `--progress=plain`으로 모든 로그를 펼쳐 보고, `# syntax=docker/dockerfile:1`로 최신 문법을 씁니다.
- 캐시 마운트는 다운로드 캐시를 빌드 사이에 보존하되 이미지에 넣지 않습니다(npm 캐시 10.1MB가 빠지고, 네트워크 없이도 재설치 성공).
- 시크릿 마운트는 토큰을 그 `RUN` 동안만 보여 주며, history·레이어·컨테이너 어디에도 남기지 않습니다(`ARG`는 history에 평문으로 남음).
- 기본 드라이버는 한 번에 한 플랫폼만 빌드합니다. 여러 플랫폼은 `docker-container` 드라이버나 containerd 저장소와 `--push`가 필요합니다.
- `docker buildx du`로 캐시 사용량을 읽고, 정리는 다른 프로젝트 영향까지 생각해 신중히 합니다.

## 다음 단계

Part 2를 마쳤습니다. 이제 원하는 이미지를 작고 안전하게 만들 수 있습니다. 그런데 이 이미지로 만든 컨테이너를 지우면 그 안에서 쌓인 데이터(DB 파일, 업로드 파일)는 어떻게 될까요? Part 3의 첫 레슨 [컨테이너 안의 데이터는 왜 사라지나](../part3-data/01-container-storage)로 넘어갑니다.

실습을 마쳤으면 이 레슨에서 만든 이미지를 정리합니다.

```bash
docker rmi dw-c-npm:nocache dw-c-npm:cache dw-c-npm:offline dw-c-secret:arg dw-c-secret:mount dw-c-arch:arm64 dw-c-menu:legacy
```
