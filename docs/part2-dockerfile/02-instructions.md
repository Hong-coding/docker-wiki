---
title: '명령어 자세히: WORKDIR · ENV · ARG · ADD · EXPOSE · USER'
---

# 명령어 자세히: WORKDIR · ENV · ARG · ADD · EXPOSE · USER

<LessonMeta level="초급" :minutes="50" prev="첫 Dockerfile을 FROM · RUN · COPY · CMD로 쓰고, docker build와 빌드 컨텍스트, 빌드 출력 읽는 법을 배웠습니다." />

## 이번에 배울 것

- `WORKDIR`: 작업 폴더를 정하고, 왜 `RUN cd`로는 안 되는지
- `ENV`와 `ARG`: **실행할 때도 남는 값**과 **빌드할 때만 쓰는 값**의 차이, `FROM` 앞에 둔 `ARG`의 범위
- `ADD`와 `COPY`: `ADD`만 하는 일(원격 URL 받기, tar 자동 풀기)과 그래도 `COPY`를 권하는 이유
- `COPY --chmod`로 권한까지 한 번에 넣기
- `EXPOSE`: 문서용 표시일 뿐 포트를 열지 않는다는 것을 직접 확인
- `USER`: 루트가 아닌 사용자로 실행하기
- `LABEL`, `HEALTHCHECK`, `SHELL` 맛보기
- `docker image inspect`로 이미지에 남은 설정 확인하기

## 먼저 알아 둘 것

- [첫 Dockerfile](./01-first-dockerfile)의 `FROM` · `RUN` · `COPY` · `CMD`와 빌드 컨텍스트
- [포트 매핑과 환경 변수](../part1-container/04-ports-env)의 `-p`, `-e` 옵션

실습 폴더는 `C:\docker-practice\part2\02-inst`(macOS·Linux는 `~/docker-practice/part2/02-inst`)입니다. 이미지 이름은 `dw-c-inst:1.0` 등 `dw-c-`로 시작합니다.

## 비유로 이해하기

01 레슨의 레시피 카드에 이제 **조리 메모**를 더합니다.

- `WORKDIR` = "지금부터 이 도마 위에서 작업한다" (작업대 정하기)
- `ENV` = 완성된 요리에 붙여 두는 **영양 성분표**. 손님(실행 중인 컨테이너)도 볼 수 있습니다.
- `ARG` = 주방장에게만 건네는 **오늘의 주문 메모**("오늘은 소금 2g"). 조리 중에만 보고, 손님 접시에는 남지 않습니다.
- `ADD`/`COPY` = 재료 들여오기. `COPY`는 "있는 그대로 가져와", `ADD`는 "포장(tar)이면 뜯어서, 택배(URL)면 받아서 가져와"까지 알아서 합니다. 알아서 해 주는 게 편하지만 예상과 다르게 뜯어 버리기도 합니다.
- `EXPOSE` = 메뉴판에 적힌 "배달 창구 8080번". **메뉴판에 적는다고 창구가 열리지는 않습니다.** 창구를 여는 것은 `docker run -p`입니다.
- `USER` = "이 요리는 사장(root)이 아니라 직원(cafe) 계정으로 낸다"

## 개념 설명

### 이번 레슨의 Dockerfile 한눈에 보기

이 레슨에서는 명령어 여러 개를 한 Dockerfile에 모아 두고 하나씩 뜯어 봅니다.

```text
02-inst/
├── Dockerfile
├── menu-data.tar.gz      # data/menu.txt를 tar로 묶은 파일
└── app/
    └── hello.sh
```

```sh [app/hello.sh]
#!/bin/sh
echo "가게: ${SHOP_NAME}"
echo "버전: ${APP_VERSION:-없음}"
echo "빌드 번호(ARG): ${BUILD_NO:-없음}"
echo "현재 폴더: $(pwd)"
echo "사용자: $(id)"
```

`${이름:-없음}`은 셸 문법으로 "변수가 비어 있으면 `없음`이라고 출력"이라는 뜻입니다.

```dockerfile [Dockerfile]
ARG ALPINE_VERSION=3.20
FROM alpine:${ALPINE_VERSION}
ARG BUILD_NO=0
ARG APP_VERSION=1.0
ENV SHOP_NAME="한빛 카페" \
    APP_VERSION=${APP_VERSION}
LABEL org.opencontainers.image.title="hanbit-cafe-tool" \
      org.opencontainers.image.version="${APP_VERSION}"
WORKDIR /app
RUN echo "빌드 중 BUILD_NO=${BUILD_NO}, 현재 폴더=$(pwd)"
COPY --chmod=755 app/hello.sh ./hello.sh
ADD menu-data.tar.gz ./data-add/
COPY menu-data.tar.gz ./data-copy/
RUN addgroup -S cafe && adduser -S -G cafe cafe
USER cafe
EXPOSE 8080
CMD ["./hello.sh"]
```

줄 끝의 `\`는 "다음 줄에 이어서"라는 뜻입니다. 긴 명령을 여러 줄로 나눌 때 씁니다(PowerShell의 백틱과 상관없이 **Dockerfile 안에서는 항상 `\`** 입니다).

빌드할 때 `--build-arg`로 `ARG` 값을 넘깁니다.

```bash
docker build --progress=plain --build-arg BUILD_NO=42 --build-arg APP_VERSION=1.2 -t dw-c-inst:1.0 .
```

```text
#0 building with "default" instance using docker driver
...
#4 [1/7] FROM docker.io/library/alpine:3.20
#4 CACHED
#6 [2/7] WORKDIR /app
#6 DONE 0.1s
#7 [3/7] RUN echo "빌드 중 BUILD_NO=42, 현재 폴더=$(pwd)"
#7 0.495 빌드 중 BUILD_NO=42, 현재 폴더=/app
#7 DONE 0.5s
#8 [4/7] COPY --chmod=755 app/hello.sh ./hello.sh
#8 DONE 0.1s
#9 [5/7] ADD menu-data.tar.gz ./data-add/
#9 DONE 0.1s
#10 [6/7] COPY menu-data.tar.gz ./data-copy/
#10 DONE 0.1s
#11 [7/7] RUN addgroup -S cafe && adduser -S -G cafe cafe
#11 DONE 0.5s
#12 exporting to image
...
#12 naming to docker.io/library/dw-c-inst:1.0 0.0s done
#12 DONE 0.2s
```

(`--progress=plain`은 모든 줄을 펼쳐 보여 주는 옵션이고, 준비 단계는 `...`로 줄였습니다.)

단계가 `[1/7]`부터 `[7/7]`까지 7개입니다. 명령어는 17줄인데 단계는 7개인 이유는, **파일 시스템을 바꾸는 명령**(`FROM`, `WORKDIR`, `RUN`, `COPY`, `ADD`)만 단계로 보이고, `ENV`·`LABEL`·`USER`·`EXPOSE`·`CMD`처럼 **설정만 바꾸는 명령**은 따로 단계로 표시되지 않기 때문입니다.

실행 결과입니다.

```bash
docker run --rm dw-c-inst:1.0
```

```text
가게: 한빛 카페
버전: 1.2
빌드 번호(ARG): 없음
현재 폴더: /app
사용자: uid=100(cafe) gid=101(cafe) groups=101(cafe)
```

다섯 줄이 이 레슨의 거의 모든 것을 보여 줍니다. 하나씩 봅니다.

```mermaid
flowchart LR
  ba["--build-arg<br/>BUILD_NO=42"] --> arg["ARG<br/>빌드 중에만 존재"]
  arg -->|"RUN에서 사용"| layer["이미지 레이어"]
  arg -->|"ENV로 옮겨 담으면"| env["ENV<br/>이미지 설정에 저장"]
  env --> ctr["컨테이너 환경 변수"]
  e["docker run -e"] -->|"덮어쓰기"| ctr
```

`ARG`는 빌드가 끝나면 사라지고, `ENV`는 이미지 설정에 저장되어 컨테이너까지 전해집니다. `ARG` 값을 컨테이너에서도 쓰고 싶으면 `ENV`로 옮겨 담아야 합니다. 컨테이너를 실행할 때 `-e`로 `ENV` 값을 덮어쓸 수 있습니다.

### WORKDIR: 작업 폴더

```dockerfile
WORKDIR /app
```

- 이 줄 **아래의** `RUN`, `COPY`, `ADD`, `CMD`, `ENTRYPOINT`가 모두 `/app`을 기준으로 동작합니다. 빌드 출력의 `현재 폴더=/app`, 실행 결과의 `현재 폴더: /app`이 그 증거입니다.
- 폴더가 없으면 **자동으로 만듭니다.** `RUN mkdir -p /app`을 따로 쓰지 않아도 됩니다.
- `COPY ... ./hello.sh`의 `./`가 `/app/`을 뜻하게 됩니다. `CMD ["./hello.sh"]`도 `/app`에서 실행됩니다.
- 여러 번 쓸 수 있고, 상대 경로로 쓰면 앞의 `WORKDIR`에 이어 붙습니다(`WORKDIR /app` 다음 `WORKDIR src` → `/app/src`).

**왜 `RUN cd /app`으로는 안 될까요?** `RUN` 한 줄은 각각 **새 셸**에서 실행되고 끝납니다. `RUN cd /app` 다음 줄의 `RUN`은 다시 `/`에서 시작합니다. 폴더 이동을 다음 줄까지 유지하는 방법은 `WORKDIR`뿐입니다. 한 줄 안에서만 필요하면 `RUN cd /app && make`처럼 `&&`로 잇습니다.

`WORKDIR`가 없으면 작업 폴더는 베이스 이미지가 정한 곳(alpine은 `/`)입니다. 루트(`/`)에 파일을 흩뿌리면 시스템 파일과 섞이므로, **앱용 `WORKDIR`를 정하는 습관**을 들입니다.

### ENV: 이미지에 남는 환경 변수

```dockerfile
ENV SHOP_NAME="한빛 카페" \
    APP_VERSION=${APP_VERSION}
```

- `ENV 이름=값` 형식입니다. 값에 공백이 있으면 큰따옴표로 감쌉니다. 한 줄에 여러 개를 쓸 수 있습니다.
- 설정한 값은 **이후의 빌드 단계**(`RUN`)와 **실행 중인 컨테이너** 모두에서 보입니다.
- 이미지 설정(메타데이터)에 저장되므로 `docker image inspect`로 누구나 볼 수 있습니다.

이미지에 저장된 값을 확인합니다.

```bash
docker image inspect dw-c-inst:1.0 --format '{{json .Config.Env}}'
```

```text
["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin","SHOP_NAME=한빛 카페","APP_VERSION=1.2"]
```

`PATH`는 alpine 이미지가 원래 가지고 있던 값이고, 뒤의 두 개가 우리가 더한 것입니다. `APP_VERSION`이 `1.2`인 것은 `--build-arg APP_VERSION=1.2`를 `ENV`로 옮겨 담았기 때문입니다.

`docker run -e`로 덮어쓸 수 있습니다.

```bash
docker run --rm -e SHOP_NAME="바다 서점" dw-c-inst:1.0
```

```text
가게: 바다 서점
버전: 1.2
...
```

(뒤 세 줄은 같아서 줄였습니다.) `ENV`는 "기본값"이고, 실행할 때 바꿀 수 있습니다. 운영 환경마다 달라지는 값(DB 주소 등)은 이렇게 실행할 때 넘깁니다.

::: danger 비밀번호·토큰을 ENV나 ARG에 넣지 않습니다
`ENV DB_PASSWORD=example-only-password`처럼 쓰면 그 값이 이미지 설정에 그대로 남아, 이미지를 받은 누구나 `docker image inspect`로 읽을 수 있습니다. `ARG`로 넘긴 값도 그 값을 쓴 `RUN` 명령이 `docker history`에 기록됩니다. 비밀 값은 실행할 때 환경 변수 파일·시크릿으로 넘기거나, 빌드 중에 꼭 필요하면 [BuildKit의 시크릿 마운트](./06-buildkit)를 씁니다. 자세한 내용은 [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

### ARG: 빌드할 때만 쓰는 값

```dockerfile
ARG BUILD_NO=0
ARG APP_VERSION=1.0
```

- `ARG 이름=기본값`으로 선언하고, `docker build --build-arg 이름=값`으로 바꿉니다.
- **빌드하는 동안에만** 존재합니다. 실행 결과의 `빌드 번호(ARG): 없음`이 그 증거입니다. 빌드 중 `RUN`에서는 `BUILD_NO=42`로 보였지만, 컨테이너에는 남지 않았습니다.
- 컨테이너에서도 쓰려면 `ENV APP_VERSION=${APP_VERSION}`처럼 `ENV`로 옮겨 담습니다.
- 선언하지 않은 이름을 `--build-arg`로 넘기면 조용히 무시됩니다. 이 위키 환경(BuildKit v0.12)에서는 `--build-arg NOPE=1`을 줘도 경고가 보이지 않았습니다. 오타를 내도 알려 주지 않으니 이름을 잘 확인합니다.

#### ENV와 ARG 비교

| 구분 | `ARG` | `ENV` |
|---|---|---|
| 값을 정하는 곳 | Dockerfile 기본값, `docker build --build-arg` | Dockerfile, `docker run -e` |
| 빌드 중 `RUN`에서 보임 | 예(선언한 뒤부터) | 예(선언한 뒤부터) |
| 실행 중 컨테이너에서 보임 | 아니요 | 예 |
| 이미지 설정에 저장 | 아니요(단, 쓴 `RUN` 명령은 history에 남음) | 예 |
| 주 용도 | 베이스 이미지 버전, 빌드 번호, 빌드 옵션 | 앱 설정 기본값, `PATH`, 언어 설정 |

#### FROM 앞의 ARG

`ARG`는 `FROM`보다 앞에 올 수 있는 유일한 명령입니다. 베이스 이미지 버전을 빌드할 때 고르려고 씁니다.

```dockerfile [02-arg/Dockerfile]
ARG ALPINE_VERSION=3.20
FROM alpine:${ALPINE_VERSION}
RUN echo "FROM 뒤에서 ALPINE_VERSION=[${ALPINE_VERSION}]"
ARG ALPINE_VERSION
RUN echo "다시 선언한 뒤 ALPINE_VERSION=[${ALPINE_VERSION}]"
```

```bash
docker build --progress=plain --no-cache -t dw-c-arg:1.0 .
```

```text
...
#5 [2/3] RUN echo "FROM 뒤에서 ALPINE_VERSION=[${ALPINE_VERSION}]"
#5 0.333 FROM 뒤에서 ALPINE_VERSION=[]
#6 [3/3] RUN echo "다시 선언한 뒤 ALPINE_VERSION=[3.20]"
#6 0.504 다시 선언한 뒤 ALPINE_VERSION=[3.20]
...
```

(`--no-cache`는 캐시를 쓰지 않고 모든 단계를 다시 실행하게 하는 옵션입니다. `RUN`의 출력을 다시 보려고 붙였습니다.)

**`FROM` 앞의 `ARG`는 `FROM` 줄에서만 쓸 수 있고, `FROM` 뒤에서는 빈 값**입니다. 뒤에서도 쓰려면 `FROM` 뒤에 `ARG ALPINE_VERSION`처럼 **값 없이 한 번 더 선언**합니다. 그러면 앞에서 정한 값을 이어받습니다.

빌드할 때 버전을 바꿔 봅니다.

```bash
docker build --progress=plain --build-arg ALPINE_VERSION=3.19 -t dw-c-arg:1.0 .
```

```text
#2 [internal] load metadata for docker.io/library/alpine:3.19
#4 [1/3] FROM docker.io/library/alpine:3.19@sha256:6baf43584bcb78f2e5847d1de515f23499913ac9f12bdf834811a3145eb11ca1
...
#6 [3/3] RUN echo "다시 선언한 뒤 ALPINE_VERSION=[3.19]"
#6 0.361 다시 선언한 뒤 ALPINE_VERSION=[3.19]
```

Dockerfile을 고치지 않고 베이스 이미지만 바꿔 빌드했습니다. PC에 `alpine:3.19`가 없으면 이때 받아 옵니다.

```mermaid
flowchart TD
  a1["ARG ALPINE_VERSION=3.20<br/>(FROM 앞: 전역)"] -->|"FROM 줄에서만 보임"| f["FROM alpine:${ALPINE_VERSION}"]
  f --> r1["RUN: 빈 값"]
  r1 --> a2["ARG ALPINE_VERSION<br/>(값 없이 다시 선언)"]
  a2 --> r2["RUN: 3.20"]
```

### ADD와 COPY

둘 다 파일을 이미지에 넣지만, `ADD`는 두 가지를 더 합니다.

| 기능 | `COPY` | `ADD` |
|---|---|---|
| 빌드 컨텍스트의 파일·폴더 복사 | 예 | 예 |
| 원격 URL에서 파일 받기 | 아니요 | 예 |
| 로컬 tar 파일(`.tar`, `.tar.gz` 등) 자동 풀기 | 아니요 | 예 |
| `--chmod`, `--chown` 옵션 | 예 | 예 |
| 다른 빌드 스테이지에서 복사(`--from`) | 예 | 아니요 |

실습 Dockerfile에서 같은 `menu-data.tar.gz`를 `ADD`와 `COPY`로 각각 넣었습니다. 결과를 봅니다.

```bash
docker run --rm dw-c-inst:1.0 ls -lR /app
```

```text
/app:
total 12
drwxr-xr-x    2 root     root          4096 Nov 30 04:03 data-add
drwxr-xr-x    2 root     root          4096 Nov 30 04:03 data-copy
-rwxr-xr-x    1 root     root           176 Nov 30 04:03 hello.sh

/app/data-add:
total 4
-rw-r--r--    1 197609   197121          17 Nov 30 04:03 menu.txt

/app/data-copy:
total 4
-rwxr-xr-x    1 root     root           154 Nov 30 04:03 menu-data.tar.gz
```

- `ADD`로 넣은 쪽(`data-add`)은 tar가 **풀려서** `menu.txt`가 들어 있습니다.
- `COPY`로 넣은 쪽(`data-copy`)은 tar 파일 **그대로** 들어 있습니다.
- 풀린 `menu.txt`의 소유자가 `197609`라는 이상한 숫자입니다. tar를 만든 Windows(Git Bash)의 사용자 번호가 tar 안에 기록되어 있다가 그대로 풀렸기 때문입니다. 이런 예상 밖의 결과가 `ADD`의 자동 풀기가 위험한 이유 중 하나입니다.
- `hello.sh`는 `COPY --chmod=755` 덕분에 `RUN chmod` 없이 실행 권한(`-rwxr-xr-x`)을 가졌습니다. 01 레슨에서 본 "chmod 하느라 파일이 두 번 기록되는" 문제가 없습니다. `--chmod`는 BuildKit에서 쓸 수 있습니다(Engine 23.0부터 BuildKit이 기본이라 따로 설정하지 않아도 됩니다).

원격 URL을 `ADD`로 받아 봅니다.

```dockerfile [02-add/Dockerfile]
FROM alpine:3.20
ADD https://dl-cdn.alpinelinux.org/alpine/v3.20/main/x86_64/APKINDEX.tar.gz /downloads/
RUN ls -l /downloads/
```

```bash
docker build --progress=plain --no-cache -t dw-c-add:1.0 .
```

```text
...
#5 https://dl-cdn.alpinelinux.org/alpine/v3.20/main/x86_64/APKINDEX.tar.gz
#5 DONE 0.3s
#6 [2/3] ADD https://dl-cdn.alpinelinux.org/alpine/v3.20/main/x86_64/APKINDEX.tar.gz /downloads/
#6 DONE 0.1s
#7 [3/3] RUN ls -l /downloads/
#7 0.496 total 464
#7 0.496 -rw-------    1 root     root        473618 Nov  5 09:07 APKINDEX.tar.gz
#7 DONE 0.5s
...
```

- URL로 받은 파일은 이름이 `.tar.gz`여도 **풀리지 않습니다.** 자동 풀기는 빌드 컨텍스트의 로컬 tar 파일에만 적용됩니다.
- 권한이 `-rw-------`(600)입니다. 소유자만 읽을 수 있어서, 나중에 `USER`로 바꾼 일반 사용자는 이 파일을 읽지 못합니다.
- 내려받은 파일이 바뀌었는지 검증하지 않으면, 같은 Dockerfile이라도 빌드할 때마다 다른 내용이 들어갈 수 있습니다.

**권장: 기본은 `COPY`, tar를 일부러 풀어야 할 때만 `ADD`.** Docker 공식 모범 사례도 같은 권고입니다. 원격 파일이 필요하면 `RUN wget`/`curl`로 받고 체크섬(sha256)을 확인한 뒤 압축을 푸는 것이 무엇을 하는지 드러나서 안전합니다. 최신 Dockerfile 문법에는 `ADD --checksum=sha256:...` 옵션도 있지만 문법 버전에 따라 지원이 달라 이 위키 환경에서는 사용하지 않았습니다.

### EXPOSE: 문서일 뿐, 포트를 열지 않습니다

```dockerfile
EXPOSE 8080
```

`EXPOSE`는 "이 이미지의 프로그램은 8080번 포트를 쓸 예정"이라고 **적어 두는 것**입니다. 직접 확인해 봅니다.

```bash
docker run -d --rm --name dw-c-expose dw-c-inst:1.0 sleep 60
docker ps --filter name=dw-c-expose --format 'table {{.Names}}\t{{.Ports}}'
docker port dw-c-expose
```

```text
b4f13e09d62007e3a1793e4ca4f5f0823aa007cd46fd0af67fa9a46e972df854
NAMES         PORTS
dw-c-expose   8080/tcp
```

`PORTS`에 `8080/tcp`만 있고 `0.0.0.0:xxxx->` 같은 화살표가 **없습니다.** `docker port`도 아무것도 출력하지 않았습니다. 즉 내 PC에서 이 컨테이너로 들어가는 길은 열리지 않았습니다. (`sleep 60`은 CMD를 덮어써서 컨테이너를 60초 동안 살려 두려는 것입니다.)

```bash
docker rm -f dw-c-expose
```

::: danger
`docker rm -f`는 실행 중인 컨테이너를 강제로 멈추고 지웁니다. 이름이 맞는지 확인하고 실행합니다.
:::

그러면 `EXPOSE`는 왜 쓸까요?

1. **문서**: 이미지를 쓰는 사람이 `docker image inspect`로 어떤 포트를 연결하면 되는지 알 수 있습니다.
2. **`-P`(대문자) 옵션**: `docker run -P`는 `EXPOSE`된 포트를 모두 내 PC의 **무작위 빈 포트**에 연결합니다.

```bash
docker run -d --rm --name dw-c-expose -P dw-c-inst:1.0 sleep 60
docker port dw-c-expose
```

```text
e4c9aa5b2d4cfae41ac675cb4aef33fda1b3bab11556460f46c55aaf7d646414
8080/tcp -> 0.0.0.0:32769
```

이번에는 `32769`번이 연결되었습니다. 번호는 그때 비어 있는 포트 중에서 고르므로 매번 다릅니다. 포트를 정해서 열려면 Part 1에서처럼 `-p 9320:8080`을 씁니다.

```mermaid
flowchart LR
  ex["EXPOSE 8080<br/>(이미지 설정의 메모)"] -.->|"아무 일도 안 함"| host["내 PC 포트"]
  p["docker run -p 9320:8080"] -->|"실제로 연결"| host
  P["docker run -P"] -->|"EXPOSE를 읽어 무작위 포트 연결"| host
```

### USER: 루트가 아닌 사용자로 실행

```dockerfile
RUN addgroup -S cafe && adduser -S -G cafe cafe
USER cafe
```

- 컨테이너 안의 프로그램은 기본적으로 **root(관리자)** 로 실행됩니다. 앱에 취약점이 있어 공격자가 들어오면 컨테이너 안에서 무엇이든 할 수 있게 됩니다.
- `RUN addgroup ... && adduser ...`로 `cafe` 그룹과 사용자를 만듭니다(Alpine 명령. `-S`는 로그인 없는 시스템 계정). Debian 계열 이미지에서는 `groupadd`/`useradd`를 씁니다.
- `USER cafe` **아래의** `RUN`, `CMD`, `ENTRYPOINT`가 `cafe`로 실행됩니다. 실행 결과 `uid=100(cafe)`가 증거입니다.
- 사용자를 만드는 `RUN`은 root 권한이 필요하므로 반드시 `USER`보다 **위에** 둡니다. 패키지 설치(`apk add`)도 마찬가지입니다.
- `COPY`로 넣은 파일은 기본적으로 root 소유입니다(`hello.sh`의 `root root`). `cafe`가 읽고 실행할 수 있으면 충분하지만, 앱이 파일을 **써야** 한다면 `COPY --chown=cafe:cafe`로 소유자를 바꿉니다.
- 실행할 때 `docker run --user`로 덮어쓸 수 있습니다.

비루트 실행과 권한 줄이기는 [비루트 사용자와 권한 줄이기](../part7-security/02-non-root)에서 깊게 다룹니다.

### LABEL: 이미지에 붙이는 이름표

```dockerfile
LABEL org.opencontainers.image.title="hanbit-cafe-tool" \
      org.opencontainers.image.version="${APP_VERSION}"
```

```bash
docker image inspect dw-c-inst:1.0 --format '{{json .Config.Labels}}'
```

```text
{"org.opencontainers.image.title":"hanbit-cafe-tool","org.opencontainers.image.version":"1.2"}
```

- 키=값 형태의 메타데이터입니다. 이미지 동작에는 영향이 없고, 누가·언제·어떤 소스로 만들었는지 기록하는 데 씁니다.
- `org.opencontainers.image.*`는 OCI(컨테이너 이미지 표준 단체)가 정한 표준 키입니다. `title`, `version`, `source`(소스 저장소 주소), `created` 등이 있습니다.
- 라벨로 이미지를 걸러 볼 수도 있습니다: `docker images --filter label=org.opencontainers.image.title=hanbit-cafe-tool`

나머지 설정도 한 번에 확인합니다.

```bash
docker image inspect dw-c-inst:1.0 --format '{{json .Config.ExposedPorts}} {{.Config.User}} {{.Config.WorkingDir}}'
```

```text
{"8080/tcp":{}} cafe /app
```

### HEALTHCHECK 맛보기

`HEALTHCHECK`는 컨테이너가 "살아만 있는지"가 아니라 "제대로 일하는지"를 주기적으로 검사하는 명령을 적어 둡니다.

```dockerfile [02-hc/Dockerfile]
FROM nginx:1.27-alpine
HEALTHCHECK --interval=5s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://localhost/ || exit 1
```

- `--interval=5s`: 5초마다 검사합니다.
- `--timeout=3s`: 3초 안에 끝나지 않으면 실패로 봅니다.
- `--retries=3`: 연속 3번 실패하면 `unhealthy`가 됩니다.
- `CMD ...`: 검사 명령입니다. 종료 코드 0이면 정상, 1이면 비정상입니다. nginx alpine 이미지에 `wget`이 들어 있어 그것을 씁니다.

```bash
docker build -t dw-c-hc:1.0 .
docker run -d --rm --name dw-c-hc dw-c-hc:1.0
docker ps --filter name=dw-c-hc --format '{{.Names}} {{.Status}}'
```

```text
dw-c-hc Up Less than a second (health: starting)
```

8초쯤 뒤에 다시 보면

```text
dw-c-hc Up 9 seconds (healthy)
```

`STATUS`에 `(health: starting)` → `(healthy)`가 붙습니다. 확인했으면 `docker rm -f dw-c-hc`로 지웁니다. 헬스 체크 결과를 감시하고 Compose의 시작 순서에 쓰는 법은 [헬스 체크로 상태 감시하기](../part6-operations/03-healthcheck)와 [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)에서 다룹니다.

### SHELL: RUN이 쓰는 셸 바꾸기

`RUN apk add curl`처럼 **셸 형식**으로 쓴 명령은 리눅스 이미지에서 `/bin/sh -c "apk add curl"`로 실행됩니다. 01 레슨의 `docker history`에 `RUN /bin/sh -c apk add ...`로 보였던 이유입니다. `SHELL`은 이 기본 셸을 바꿉니다.

```dockerfile
FROM debian:bookworm-slim
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
RUN curl -fsSL https://example.com/data | tar -xz
```

- 위 예는 bash의 `pipefail` 옵션을 켜서, 파이프(`|`) 앞쪽 명령(`curl`)이 실패하면 `RUN` 전체가 실패하게 합니다. 기본 `/bin/sh -c`에서는 파이프 마지막 명령(`tar`)의 결과만 보기 때문에 다운로드 실패를 놓칠 수 있습니다.
- alpine 이미지에는 bash가 없으므로 `SHELL ["/bin/bash", ...]`를 쓰면 실패합니다. alpine에서는 `/bin/ash`에 `set -o pipefail`을 쓰는 방식이 있습니다.
- Windows 컨테이너에서는 `SHELL ["powershell", "-Command"]`처럼 PowerShell로 바꾸는 데 많이 씁니다(이 위키는 리눅스 컨테이너만 다룹니다).
- 위 예는 이 위키 환경에서 실행하지 않았습니다(이미지를 늘리지 않으려고). 개념만 기억합니다.

### 명령어 한눈에

| 명령어 | 빌드 단계로 보이나 | 컨테이너에 영향 | 한 줄 요약 |
|---|---|---|---|
| `WORKDIR` | 예 | 작업 폴더 | 이후 명령의 기준 폴더, 없으면 만듦 |
| `ENV` | 아니요(설정) | 환경 변수 | 이미지에 남는 기본값 |
| `ARG` | 아니요 | 없음 | 빌드할 때만 쓰는 값 |
| `COPY` | 예 | 파일 | 컨텍스트 파일 복사(권장) |
| `ADD` | 예 | 파일 | 복사 + URL 받기 + tar 풀기 |
| `EXPOSE` | 아니요(설정) | 없음(문서) | 쓰는 포트 메모, `-P`가 읽음 |
| `USER` | 아니요(설정) | 실행 사용자 | 이후 명령·실행을 그 사용자로 |
| `LABEL` | 아니요(설정) | 없음 | 메타데이터 이름표 |
| `HEALTHCHECK` | 아니요(설정) | 상태 검사 | 주기적 정상 여부 확인 |
| `SHELL` | 아니요(설정) | 없음 | 셸 형식 `RUN`의 셸 변경 |

## 자주 하는 실수

### 실수 1: FROM 앞의 ARG를 FROM 뒤에서 쓰려고 함

```text
#5 0.333 FROM 뒤에서 ALPINE_VERSION=[]
```

- **원인**: `FROM` 앞의 `ARG`는 `FROM` 줄에서만 보입니다. 오류 없이 빈 값이 되어 더 찾기 어렵습니다.
- **해결**: `FROM` 뒤에 `ARG ALPINE_VERSION`을 값 없이 다시 선언합니다.

### 실수 2: EXPOSE만 하고 접속이 안 된다고 함

연결되지 않은 포트(여기서는 9329)에 접속하면 이렇게 나옵니다.

```bash
curl localhost:9329
```

```text
curl: (7) Failed to connect to localhost port 9329 after 2247 ms: Couldn't connect to server
```

- **원인**: `EXPOSE`는 포트를 열지 않습니다. `docker ps`의 `PORTS`에 화살표(`->`)가 없으면 연결되지 않은 것입니다.
- **해결**: `docker run -p 9320:8080`처럼 `-p`로 연결합니다.
- 걸린 시간(`2247 ms`)은 환경마다 다릅니다.

### 실수 3: USER 뒤에서 패키지를 설치함

```dockerfile [02-user/Dockerfile]
FROM alpine:3.20
RUN adduser -S cafe
USER cafe
RUN apk add --no-cache curl
```

```bash
docker build -t dw-c-user .
```

```text
#6 [3/3] RUN apk add --no-cache curl
#6 0.456 ERROR: Unable to lock database: Permission denied
#6 0.456 ERROR: Failed to open apk database: Permission denied
#6 ERROR: process "/bin/sh -c apk add --no-cache curl" did not complete successfully: exit code: 99
...
ERROR: failed to solve: process "/bin/sh -c apk add --no-cache curl" did not complete successfully: exit code: 99
```

- **원인**: `USER cafe` 이후의 `RUN`은 일반 사용자 권한이라 시스템 패키지를 설치할 수 없습니다.
- **해결**: 패키지 설치·사용자 생성처럼 root가 필요한 일은 모두 `USER`보다 위에 두고, `USER`는 `CMD` 바로 앞쪽에 둡니다.
- `process "..." did not complete successfully: exit code: 99`는 `RUN` 명령이 0이 아닌 종료 코드로 끝났다는 뜻입니다. 진짜 원인은 그 위의 명령 출력(`Permission denied`)에 있습니다.

### 실수 4: ADD로 tar를 넣었는데 풀려 버림(또는 URL은 안 풀림)

- **현상**: 배포 파일 `release.tar.gz`를 그대로 넣으려 했는데 이미지 안에서 풀려 있습니다. 반대로 URL로 받은 `.tar.gz`는 풀리지 않습니다.
- **원인**: `ADD`는 컨텍스트의 로컬 tar만 자동으로 풉니다.
- **해결**: 그대로 넣을 때는 `COPY`를 씁니다. 풀어야 할 때만 `ADD`를 쓰고, URL은 `RUN curl ... && tar -xzf ...`로 명시적으로 처리합니다.

### 실수 5: 비밀 값을 ENV로 넣음

- **현상**: 이미지를 공유했는데 `docker image inspect`에 `DB_PASSWORD=...`가 보입니다.
- **원인**: `ENV`는 이미지 설정에 영구히 저장됩니다. 나중 레이어에서 `ENV DB_PASSWORD=`로 지워도 앞 레이어의 기록은 남습니다.
- **해결**: 비밀 값은 이미지에 넣지 않고 실행할 때 넘깁니다(`docker run --env-file`, Compose 시크릿). 이미 넣은 이미지는 다시 빌드하고, 노출된 비밀번호는 바꿉니다.

## 직접 해 보기

### 문제 1 ⭐ WORKDIR 확인

`dw-c-inst:1.0`으로 `docker run --rm dw-c-inst:1.0 pwd`를 실행하면 무엇이 나올까요? `--workdir /tmp`를 붙이면요?

::: details 정답 보기
처음은 `/app`, `docker run --rm --workdir /tmp dw-c-inst:1.0 pwd`는 `/tmp`가 나옵니다. `WORKDIR`도 실행할 때 `-w`(`--workdir`)로 덮어쓸 수 있습니다. (Git Bash에서는 `MSYS_NO_PATHCONV=1`을 붙입니다.)
:::

### 문제 2 ⭐ ARG를 ENV로

`BUILD_NO`도 컨테이너에서 보이게 Dockerfile을 고쳐 보세요. `docker run`의 세 번째 줄이 `빌드 번호(ARG): 42`가 되어야 합니다.

::: details 정답 보기
`ARG BUILD_NO=0` 아래에 다음을 더합니다.

```dockerfile
ENV BUILD_NO=${BUILD_NO}
```

다시 `--build-arg BUILD_NO=42`로 빌드하고 실행하면 `빌드 번호(ARG): 42`가 나옵니다.
:::

### 문제 3 ⭐⭐ 포트 연결

`dw-c-cafe:1.0`(01 레슨의 nginx 이미지)으로 `-P`를 써서 실행하면 어떤 포트가 연결될까요? nginx 이미지에 `EXPOSE`가 있는지 어떻게 확인하나요?

::: details 정답 보기
```bash
docker image inspect nginx:1.27-alpine --format '{{json .Config.ExposedPorts}}'
```

`{"80/tcp":{}}`가 나옵니다. 베이스의 `EXPOSE 80`을 물려받으므로 `docker run -d --rm --name dw-c-cafe-web -P dw-c-cafe:1.0` 후 `docker port dw-c-cafe-web`을 보면 `80/tcp -> 0.0.0.0:무작위번호`가 나옵니다. 확인 후 `docker stop dw-c-cafe-web`.
:::

### 문제 4 ⭐⭐ 파일을 쓰는 비루트 앱

`cafe` 사용자로 실행되는 앱이 `/app/logs/`에 로그 파일을 써야 합니다. `USER cafe` 위에 무엇을 추가해야 할까요?

::: details 정답 보기
```dockerfile
RUN mkdir -p /app/logs && chown cafe:cafe /app/logs
USER cafe
```

`WORKDIR`가 만든 `/app`과 `COPY`한 파일은 root 소유이므로, 쓰기가 필요한 폴더만 `cafe`에게 넘깁니다. 파일을 복사하면서 넘길 때는 `COPY --chown=cafe:cafe`를 씁니다.
:::

### 문제 5 ⭐⭐⭐ 베이스 버전 고르기

`node`처럼 여러 버전이 있는 베이스 이미지를 `--build-arg`로 고를 수 있게 하고, 고른 버전을 컨테이너에서 `BASE_VERSION` 환경 변수로 볼 수 있게 Dockerfile 첫 다섯 줄을 써 보세요.

::: details 정답 보기
```dockerfile
ARG ALPINE_VERSION=3.20
FROM alpine:${ALPINE_VERSION}
ARG ALPINE_VERSION
ENV BASE_VERSION=${ALPINE_VERSION}
CMD ["sh", "-c", "echo $BASE_VERSION"]
```

핵심은 `FROM` 뒤의 `ARG` 재선언과 `ENV`로 옮겨 담기입니다.
:::

## 확인 퀴즈

1. `RUN cd /app` 다음 줄의 `RUN pwd`는 무엇을 출력하나요? 왜 그런가요?
2. `ARG`와 `ENV` 중 실행 중인 컨테이너에서 보이는 것은?
3. `EXPOSE 8080`만 있고 `-p`가 없으면 `localhost:8080`으로 접속되나요?
4. `ADD`가 tar를 자동으로 푸는 경우와 풀지 않는 경우는?
5. `USER app`은 Dockerfile의 어디쯤에 두는 것이 좋을까요?

::: details 정답 보기
1. `/`(또는 직전 `WORKDIR`)입니다. `RUN`마다 새 셸에서 실행되므로 `cd`가 다음 줄까지 이어지지 않습니다.
2. `ENV`입니다. `ARG`는 빌드 중에만 있습니다.
3. 아니요. `EXPOSE`는 문서용이고, 연결은 `-p`(또는 `-P`)가 합니다.
4. 빌드 컨텍스트의 로컬 tar는 풀고, 원격 URL로 받은 파일은 풀지 않습니다.
5. 패키지 설치·사용자 생성 같은 root 작업을 모두 마친 뒤, `CMD` 가까이에 둡니다.
:::

## 정리

- `WORKDIR`는 이후 명령의 기준 폴더를 정하고 없으면 만듭니다. `RUN cd`는 다음 줄로 이어지지 않습니다.
- `ENV`는 이미지에 남아 컨테이너까지 가고 `-e`로 덮어씁니다. `ARG`는 빌드할 때만 있고 `--build-arg`로 바꿉니다.
- `FROM` 앞의 `ARG`는 `FROM` 줄 전용이며, 뒤에서 쓰려면 다시 선언합니다.
- 파일은 `COPY`(필요하면 `--chmod`, `--chown`)로 넣고, `ADD`는 로컬 tar를 일부러 풀 때만 씁니다.
- `EXPOSE`는 문서일 뿐이고 포트 연결은 `docker run -p`가 합니다.
- `USER`로 비루트 실행을 하되 root 작업은 그 위에 둡니다. 비밀 값은 `ENV`·`ARG`에 넣지 않습니다.

## 다음 단계

지금까지 `CMD ["./hello.sh"]`처럼 대괄호로 쓴 exec 형식만 썼습니다. 대괄호 없이 `CMD ./hello.sh`로 쓰면 무엇이 달라질까요? `docker stop`이 10초나 걸리는 이유, `ENTRYPOINT`와 `CMD`를 함께 쓰는 법을 [CMD와 ENTRYPOINT](./03-cmd-entrypoint)에서 직접 재현하며 봅니다.
