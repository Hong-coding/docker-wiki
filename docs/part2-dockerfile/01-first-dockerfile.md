---
title: '첫 Dockerfile: FROM · RUN · COPY · CMD'
---

# 첫 Dockerfile: FROM · RUN · COPY · CMD

<LessonMeta level="초급" :minutes="45" prev="Part 1에서 남이 만든 이미지를 받아 컨테이너를 실행·관찰·삭제하고, 포트·환경 변수·태그를 다루는 법을 배웠습니다." />

## 이번에 배울 것

- Dockerfile(도커파일)이 무엇이고, 이미지와 어떤 관계인지
- 가장 기본이 되는 명령어 네 개: `FROM` · `RUN` · `COPY` · `CMD`
- `docker build -t 이름:태그 .` 명령의 각 부분, 특히 마지막의 점(`.`)이 뜻하는 **빌드 컨텍스트**
- 빌드 출력(`#1`, `#2` ... 로 이어지는 줄)을 읽는 법
- 직접 만든 이미지 두 개를 실행해 보기
  - nginx 위에 올린 정적 웹 사이트 "한빛 카페"
  - alpine 위에 올린 셸 스크립트 "오늘의 메뉴"
- 처음 Dockerfile을 쓸 때 거의 모두가 겪는 오류 네 가지

## 먼저 알아 둘 것

- [이미지와 컨테이너](../part1-container/01-image-and-container): 이미지는 읽기 전용 설계도, 컨테이너는 그 설계도로 실행한 프로그램 하나라는 것
- [포트 매핑과 환경 변수](../part1-container/04-ports-env): `-p 9320:80`이 "내 PC의 9320번을 컨테이너의 80번으로 연결"이라는 뜻이라는 것
- [이미지 태그 · 다이제스트](../part1-container/06-tags-registry): `nginx:1.27-alpine`에서 콜론 뒤가 태그라는 것

이 레슨의 실습은 아래 폴더에서 합니다. 없으면 만듭니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/part2/01-cafe/site
cd ~/docker-practice/part2/01-cafe
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\part2\01-cafe\site
cd C:\docker-practice\part2\01-cafe
```

:::

이 레슨에서 쓰는 이름은 모두 `dw-c-`로 시작합니다(이미지 `dw-c-cafe:1.0`, `dw-c-menu:1.0`, 컨테이너 `dw-c-cafe-web`). 포트는 `9320`을 씁니다.

## 비유로 이해하기

Part 1에서는 **가게에서 파는 밀키트(공식 이미지)** 를 사다가 바로 데워 먹었습니다. 이제는 내 가게만의 메뉴를 만들 차례입니다.

Dockerfile은 **레시피 카드**입니다.

1. "시판 육수(`FROM nginx:1.27-alpine`)에서 시작한다"
2. "양파를 썰어 볶는다(`RUN apk add ...`)"
3. "우리 가게 소스를 붓는다(`COPY site/ ...`)"
4. "손님이 주문하면 이렇게 내간다(`CMD [...]`)"

이 레시피 카드를 주방장(`docker build`)에게 건네면, 주방장은 위에서부터 한 줄씩 따라 하며 **밀키트(이미지)** 를 하나 만들어 냉장고(로컬 이미지 저장소)에 넣어 둡니다. 그 뒤로는 `docker run`으로 몇 번이든 같은 맛의 요리(컨테이너)를 꺼낼 수 있습니다.

중요한 점은 주방장이 **카드에 적힌 것만** 한다는 것입니다. 카드에 "소스를 붓는다"고만 적고 소스를 주방(빌드 컨텍스트)에 가져다 놓지 않으면, 주방장은 "소스가 없다"고 일을 멈춥니다. 이 "주방에 가져다 놓은 재료"가 이번 레슨의 핵심 개념인 **빌드 컨텍스트**입니다.

## 개념 설명

### Dockerfile에서 컨테이너까지

```mermaid
flowchart LR
  df["Dockerfile<br/>레시피 카드"] -->|"docker build"| img["이미지<br/>dw-c-cafe:1.0"]
  ctx["빌드 컨텍스트<br/>site/index.html"] -->|"함께 전달"| img
  img -->|"docker run"| c1["컨테이너<br/>dw-c-cafe-web"]
  img -->|"docker run"| c2["컨테이너<br/>(몇 개든)"]
```

- **Dockerfile**: 이미지를 어떻게 만들지 적은 텍스트 파일입니다. 파일 이름은 보통 확장자 없이 `Dockerfile`(D 대문자)입니다.
- **빌드 컨텍스트(build context)**: 빌드할 때 Docker 엔진에 함께 보내는 파일 묶음입니다. Dockerfile의 `COPY`는 이 묶음 안에 있는 파일만 이미지에 넣을 수 있습니다.
- **`docker build`**: Dockerfile과 빌드 컨텍스트를 받아 이미지를 만듭니다.
- **`docker run`**: 만든 이미지로 컨테이너를 실행합니다. Part 1에서 하던 것과 똑같습니다.

### Dockerfile의 기본 문법

Dockerfile은 한 줄에 **명령어(instruction) 하나**와 그 인자를 적습니다.

```dockerfile
# 이 줄은 주석입니다
명령어 인자들
```

- 명령어는 대소문자를 가리지 않지만, 관례상 **대문자**로 씁니다(`FROM`, `RUN`). 인자와 구별하기 쉽게 하려는 것입니다.
- `#`으로 시작하는 줄은 주석입니다.
- 위에서 아래로 **순서대로** 실행됩니다. 순서가 중요합니다(04 레슨의 캐시에서 다시 봅니다).
- 첫 명령어는 (주석과 `ARG`, 파서 지시자를 빼면) 반드시 `FROM`입니다.

이번 레슨에서 쓰는 명령어 네 개를 먼저 표로 봅니다.

| 명령어 | 하는 일 | 언제 실행되나 |
|---|---|---|
| `FROM 이미지:태그` | 어떤 이미지에서 시작할지(베이스 이미지) 정합니다 | 빌드할 때 |
| `RUN 명령` | 이미지 안에서 명령을 실행하고, 그 결과(바뀐 파일)를 이미지에 남깁니다 | 빌드할 때 |
| `COPY 원본 대상` | 빌드 컨텍스트의 파일을 이미지 안으로 복사합니다 | 빌드할 때 |
| `CMD ["실행파일", "인자"]` | 컨테이너가 **시작될 때** 실행할 기본 명령을 적어 둡니다 | 실행할 때(`docker run`) |

`RUN`과 `CMD`의 차이를 꼭 기억합니다. `RUN`은 **이미지를 만드는 동안** 한 번 실행되고 끝납니다. `CMD`는 빌드 중에는 실행되지 않고, 이미지에 "시작하면 이걸 실행해" 라는 메모로만 남습니다.

### 실습 1: 정적 웹 사이트 이미지 만들기

#### 파일 준비

`site/index.html`을 만듭니다.

```html [site/index.html]
<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>한빛 카페</title></head>
<body>
  <h1>한빛 카페</h1>
  <p>오늘의 커피: 아메리카노 3,000원</p>
</body>
</html>
```

같은 폴더(`01-cafe`)에 `Dockerfile`을 만듭니다.

```dockerfile [Dockerfile]
# 한빛 카페 정적 사이트 이미지
FROM nginx:1.27-alpine
COPY site/ /usr/share/nginx/html/
```

폴더 구조는 이렇게 됩니다.

```text
01-cafe/
├── Dockerfile
└── site/
    └── index.html
```

::: warning 메모장으로 만들 때
Windows 메모장은 저장할 때 `Dockerfile.txt`처럼 `.txt`를 몰래 붙이기도 합니다. "파일 형식"을 "모든 파일"로 바꾸고 이름을 `Dockerfile`로 저장한 뒤, `dir`(PowerShell은 `ls`)로 이름을 확인합니다. VS Code를 쓰면 이런 문제가 없습니다.
:::

두 줄의 뜻은 다음과 같습니다.

- `FROM nginx:1.27-alpine`: 웹 서버 nginx가 이미 설치·설정된 공식 이미지에서 시작합니다. 이 이미지는 컨테이너가 시작되면 nginx를 띄우고, `/usr/share/nginx/html/` 폴더의 파일을 웹으로 보여 주도록 이미 만들어져 있습니다.
- `COPY site/ /usr/share/nginx/html/`: 빌드 컨텍스트의 `site/` 폴더 **안의 내용**을 이미지의 `/usr/share/nginx/html/`에 복사합니다. 원래 있던 nginx 기본 `index.html`은 우리 파일로 덮어써집니다.

`CMD`가 없는데도 괜찮은 이유는, `FROM`으로 가져온 nginx 이미지에 이미 `CMD`(nginx 실행)가 들어 있고 그것을 **물려받기** 때문입니다.

#### 빌드하기

```bash
docker build -t dw-c-cafe:1.0 .
```

명령을 쪼개 보면 이렇습니다.

| 부분 | 뜻 |
|---|---|
| `docker build` | 이미지를 만듭니다 |
| `-t dw-c-cafe:1.0` | 만든 이미지에 이름(`dw-c-cafe`)과 태그(`1.0`)를 붙입니다. `-t`는 `--tag`의 줄임 |
| `.` | **빌드 컨텍스트**의 경로. 점은 "지금 폴더"라는 뜻입니다. Dockerfile도 기본적으로 이 폴더에서 찾습니다 |

실제 출력입니다(Git Bash에서 실행).

```text
#0 building with "default" instance using docker driver

#1 [internal] load build definition from Dockerfile
#1 transferring dockerfile:
#1 transferring dockerfile: 137B 0.3s done
#1 DONE 0.6s

#2 [internal] load metadata for docker.io/library/nginx:1.27-alpine
#2 DONE 0.0s

#3 [internal] load .dockerignore
#3 transferring context:
#3 transferring context: 2B 0.1s done
#3 DONE 0.3s

#4 [1/2] FROM docker.io/library/nginx:1.27-alpine
#4 CACHED

#5 [internal] load build context
#5 transferring context: 269B 0.1s done
#5 DONE 0.5s

#6 [2/2] COPY site/ /usr/share/nginx/html/
#6 DONE 1.2s

#7 exporting to image
#7 exporting layers
#7 exporting layers 0.3s done
#7 writing image sha256:53b78974238b798ae145247315cdc9f5176caec26f9507d83b40aea341cd6ca0 0.0s done
#7 naming to docker.io/library/dw-c-cafe:1.0 0.0s done
#7 DONE 0.3s

What's Next?
  View a summary of image vulnerabilities and recommendations → docker scout quickview
```

::: info 화면 모양이 다를 수 있습니다
PowerShell 같은 터미널에서 직접 실행하면 위 내용이 파란 글씨로 한 줄씩 덮어써지며 접힌 모양(`[+] Building 걸린시간 (단계수) FINISHED` 형태의 요약 줄과 단계 목록)으로 보입니다. 내용은 같습니다. 위처럼 모든 줄을 펼쳐 보고 싶으면 `--progress=plain`을 붙입니다(06 레슨). 걸린 시간, `sha256:...` 값은 실행할 때마다 다릅니다.
:::

### 빌드 출력 읽기

출력이 길어 보이지만 규칙은 단순합니다. `#숫자`는 **작업 단계 번호**이고, 같은 번호의 줄은 같은 작업의 진행 상황입니다.

| 단계 | 뜻 |
|---|---|
| `#0 building with "default" instance using docker driver` | 어떤 빌더로 빌드하는지. 기본 빌더(BuildKit)를 쓴다는 뜻입니다 |
| `#1 load build definition from Dockerfile` | Dockerfile을 읽어 엔진으로 보냈습니다(137바이트) |
| `#2 load metadata for ...nginx:1.27-alpine` | `FROM`에 적은 베이스 이미지 정보를 확인합니다 |
| `#3 load .dockerignore` | 빌드 컨텍스트에서 뺄 파일 목록을 읽습니다. 지금은 파일이 없어 2바이트 |
| `#4 [1/2] FROM ...` `CACHED` | Dockerfile의 1번째 단계. 베이스 이미지가 이미 PC에 있어 그대로 씁니다 |
| `#5 load build context` `transferring context: 269B` | **빌드 컨텍스트를 엔진에 보냈습니다.** 269바이트 = 우리 `index.html` 크기 정도 |
| `#6 [2/2] COPY site/ ...` | Dockerfile의 2번째 단계. 실제로 파일을 복사했습니다 |
| `#7 exporting to image` | 결과를 이미지로 저장하고 `dw-c-cafe:1.0` 이름을 붙였습니다 |

- `[1/2]`, `[2/2]`처럼 **대괄호 안의 분수**가 Dockerfile의 명령 순서입니다. `[internal]`은 Docker가 알아서 하는 준비 작업입니다.
- 단계의 끝에 `DONE 시간`이 붙으면 성공, `CACHED`면 "예전에 만든 결과를 재사용"했다는 뜻입니다.
- 실패하면 `ERROR`와 함께 Dockerfile의 몇 번째 줄인지 화살표(`>>>`)로 보여 줍니다(아래 "자주 하는 실수").
- 단계 번호는 병렬로 진행되기 때문에 출력 순서가 조금 섞일 수 있습니다. 예를 들어 `#4 ...`가 나왔다가 다른 단계 뒤에 `#4`가 다시 나오기도 합니다. 번호로 묶어서 읽으면 됩니다.
- 마지막의 `What's Next? ... docker scout quickview`는 Docker Desktop이 보여 주는 안내 문구입니다(Docker Desktop 4.17 이후). 무시해도 됩니다. 취약점 스캔은 Part 7에서 다룹니다.

#### 만든 이미지 확인

```bash
docker images dw-c-cafe
```

```text
REPOSITORY   TAG       IMAGE ID       CREATED          SIZE
dw-c-cafe    1.0       53b78974238b   15 seconds ago   48.2MB
```

크기가 48.2MB로, 베이스인 `nginx:1.27-alpine`(48.2MB)과 거의 같습니다. 우리가 더한 것은 HTML 파일 하나뿐이기 때문입니다. 이 "베이스 위에 조금씩 얹는" 구조는 04 레슨의 레이어에서 자세히 봅니다.

#### 실행하기

```bash
docker run -d --rm --name dw-c-cafe-web -p 9320:80 dw-c-cafe:1.0
curl -s localhost:9320
```

```text
0422af4e365cef97d3fee4c2755c2b25df386d4e5c7dfe7703eaf6734e58c49b
<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>한빛 카페</title></head>
<body>
  <h1>한빛 카페</h1>
  <p>오늘의 커피: 아메리카노 3,000원</p>
</body>
</html>
```

첫 줄은 컨테이너 ID(실행할 때마다 다름)이고, 그 아래가 우리가 넣은 HTML입니다. 브라우저로 `http://localhost:9320`을 열어도 "한빛 카페"가 보입니다.

::: tip PowerShell 5.1의 curl
Windows PowerShell 5.1에서 `curl`은 진짜 curl이 아니라 `Invoke-WebRequest`의 별칭이라 출력 모양이 다릅니다. `curl.exe -s localhost:9320`처럼 `.exe`를 붙이면 위와 같은 결과를 봅니다.
:::

```bash
docker ps --filter name=dw-c-
```

```text
CONTAINER ID   IMAGE           COMMAND                   CREATED          STATUS         PORTS                  NAMES
0422af4e365c   dw-c-cafe:1.0   "/docker-entrypoint.…"   13 seconds ago   Up 6 seconds   0.0.0.0:9320->80/tcp   dw-c-cafe-web
```

`COMMAND`에 `/docker-entrypoint.…`가 보입니다. 우리는 실행 명령을 적지 않았지만 nginx 이미지가 가지고 있던 시작 명령을 물려받은 것입니다(03 레슨에서 이 "ENTRYPOINT"를 다룹니다).

다 봤으면 멈춥니다. `--rm`으로 띄웠으므로 멈추면 컨테이너는 자동으로 지워집니다.

```bash
docker stop dw-c-cafe-web
```

```text
dw-c-cafe-web
```

HTML을 고치면 어떻게 될까요? 컨테이너 안의 파일은 **이미지를 만들 때 복사된 것**이므로, `site/index.html`을 고쳐도 이미 만든 이미지와 컨테이너에는 반영되지 않습니다. 다시 `docker build`를 해야 합니다. 이것이 "이미지는 그 시점의 스냅숏"이라는 뜻입니다.

### 실습 2: 셸 스크립트 이미지 만들기(RUN과 CMD)

이번에는 웹 서버가 아니라, 실행하면 메뉴를 출력하고 끝나는 작은 프로그램을 만듭니다. 이번에는 `RUN`과 `CMD`를 직접 씁니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/part2/01-menu
cd ~/docker-practice/part2/01-menu
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\part2\01-menu
cd C:\docker-practice\part2\01-menu
```

:::

```sh [menu.sh]
#!/bin/sh
# 한빛 카페 오늘의 메뉴를 출력합니다
echo "=== 한빛 카페 오늘의 메뉴 ==="
echo "날짜: $(date +%Y-%m-%d)"
echo "아메리카노 3000원"
echo "카페라테   3500원"
echo "curl 버전: $(curl --version | head -n 1 | cut -d' ' -f1-2)"
```

::: warning Windows에서 셸 스크립트를 만들 때는 줄바꿈을 LF로
Windows 편집기는 줄 끝을 CRLF(`\r\n`)로 저장하는 경우가 많습니다. 리눅스 컨테이너 안의 셸은 `\r`을 이해하지 못해 스크립트가 실행되지 않습니다. VS Code 오른쪽 아래의 `CRLF`를 눌러 `LF`로 바꾼 뒤 저장합니다. 이 문제는 "자주 하는 실수 4"에서 실제로 재현합니다.
:::

```dockerfile [Dockerfile]
# 한빛 카페 메뉴 출력 이미지
FROM alpine:3.20
RUN apk add --no-cache curl
COPY menu.sh /usr/local/bin/menu.sh
RUN chmod +x /usr/local/bin/menu.sh
CMD ["/usr/local/bin/menu.sh"]
```

한 줄씩 봅니다.

- `FROM alpine:3.20`: 약 7.8MB짜리 작은 리눅스 배포판 Alpine에서 시작합니다. 셸(`/bin/sh`)과 기본 명령은 있지만 curl은 없습니다.
- `RUN apk add --no-cache curl`: Alpine의 패키지 관리자 `apk`로 curl을 설치합니다. `--no-cache`는 패키지 목록을 이미지에 남기지 않아 크기를 줄이는 옵션입니다. **빌드할 때 한 번** 실행되고, 설치된 결과만 이미지에 남습니다.
- `COPY menu.sh /usr/local/bin/menu.sh`: 스크립트를 이미지 안에 복사합니다.
- `RUN chmod +x ...`: 실행 권한을 줍니다. (Windows 파일은 리눅스식 실행 권한 정보가 없으므로 붙여 주는 것이 안전합니다. 02 레슨에서 `COPY --chmod`로 한 줄에 줄이는 법을 봅니다.)
- `CMD ["/usr/local/bin/menu.sh"]`: 컨테이너가 시작되면 이 스크립트를 실행하라고 **적어 둡니다.** 대괄호와 큰따옴표로 쓴 이 모양을 **exec 형식**이라고 합니다(03 레슨에서 자세히).

```bash
docker build -t dw-c-menu:1.0 .
```

```text
#0 building with "default" instance using docker driver

#1 [internal] load build definition from Dockerfile
#1 transferring dockerfile: 227B 0.5s done
#1 DONE 0.9s
...
#5 [1/4] FROM docker.io/library/alpine:3.20
#5 DONE 0.3s

#4 [internal] load build context
#4 transferring context: 306B 0.2s done
#4 DONE 0.8s

#6 [2/4] RUN apk add --no-cache curl
#6 4.513 fetch https://dl-cdn.alpinelinux.org/alpine/v3.20/main/x86_64/APKINDEX.tar.gz
#6 9.420 fetch https://dl-cdn.alpinelinux.org/alpine/v3.20/community/x86_64/APKINDEX.tar.gz
#6 10.79 (1/10) Installing ca-certificates (20261020-r0)
#6 12.71 (2/10) Installing brotli-libs (1.1.0-r2)
...
#6 14.51 (10/10) Installing curl (8.14.1-r2)
#6 14.70 Executing busybox-1.36.1-r31.trigger
#6 16.86 Executing ca-certificates-20261020-r0.trigger
#6 18.99 OK: 13 MiB in 24 packages
#6 DONE 20.3s

#7 [3/4] COPY menu.sh /usr/local/bin/menu.sh
#7 DONE 1.0s

#8 [4/4] RUN chmod +x /usr/local/bin/menu.sh
#8 DONE 2.5s

#9 exporting to image
...
#9 naming to docker.io/library/dw-c-menu:1.0 0.1s done
#9 DONE 1.5s
```

(중간의 패키지 설치 줄과 준비 단계는 `...`로 줄였습니다.)

새로 보이는 것이 있습니다.

- `#6 4.513 fetch ...`처럼 단계 번호 뒤의 **숫자는 그 단계가 시작된 뒤 지난 초**입니다. 그 뒤는 `RUN`으로 실행한 명령이 출력한 내용 그대로입니다. 빌드가 실패하면 여기서 원인을 찾습니다.
- `RUN apk add`가 20.3초로 가장 오래 걸렸습니다. 인터넷에서 패키지를 받기 때문입니다. 걸리는 시간은 네트워크에 따라 크게 다릅니다.
- 패키지 버전(`curl 8.14.1-r2` 등)은 빌드하는 날 저장소에 있는 최신 버전이므로 여러분과 다를 수 있습니다.

실행해 봅니다.

```bash
docker run --rm dw-c-menu:1.0
```

```text
=== 한빛 카페 오늘의 메뉴 ===
날짜: 2026-11-30
아메리카노 3000원
카페라테   3500원
curl 버전: curl 8.14.1
```

스크립트가 실행되고, 끝나면 컨테이너도 끝납니다. **컨테이너는 CMD로 시작한 프로그램이 끝나면 함께 끝납니다.** nginx는 계속 떠 있는 프로그램이라 컨테이너도 계속 떠 있었고, 메뉴 스크립트는 출력하고 끝나므로 컨테이너도 바로 끝납니다.

`docker run` 뒤에 명령을 붙이면 `CMD`를 **덮어쓸** 수 있습니다.

```bash
docker run --rm dw-c-menu:1.0 cat /etc/alpine-release
```

```text
3.20.10
```

::: warning Git Bash에서 경로가 이상하게 바뀔 때
Git Bash에서 `/etc/...`처럼 `/`로 시작하는 인자를 넘기면, Git Bash가 이것을 Windows 경로로 바꿔 버려 아래처럼 실패합니다.

```text
cat: can't open 'C:/Program Files/Git/etc/alpine-release': No such file or directory
```

명령 앞에 `MSYS_NO_PATHCONV=1`을 붙이거나(`MSYS_NO_PATHCONV=1 docker run ...`), 경로를 `//etc/alpine-release`처럼 슬래시 두 개로 시작합니다. PowerShell과 macOS·Linux bash에서는 이 문제가 없습니다.
:::

### 다시 빌드하면: 캐시

같은 명령을 한 번 더 실행해 봅니다.

```bash
docker build -t dw-c-menu:1.0 .
```

```text
...
#6 [2/4] RUN apk add --no-cache curl
#6 CACHED

#7 [3/4] COPY menu.sh /usr/local/bin/menu.sh
#7 CACHED

#8 [4/4] RUN chmod +x /usr/local/bin/menu.sh
#8 CACHED
...
```

20초 걸리던 `RUN apk add`가 `CACHED`로 바로 끝납니다. Docker는 **명령과 입력 파일이 그대로면 예전 결과를 다시 씁니다.** 이 빌드 캐시가 어떤 규칙으로 깨지는지, 어떻게 써야 빌드가 빨라지는지는 [레이어와 빌드 캐시](./04-layers-cache)에서 실측합니다.

### 이미지가 어떻게 쌓였는지 보기

`docker history`는 이미지가 어떤 명령으로 몇 바이트씩 쌓였는지 보여 줍니다.

```bash
docker history dw-c-menu:1.0
```

```text
IMAGE          CREATED         CREATED BY                                       SIZE      COMMENT
00f7b4d9f80d   3 minutes ago   CMD ["/usr/local/bin/menu.sh"]                   0B        buildkit.dockerfile.v0
<missing>      3 minutes ago   RUN /bin/sh -c chmod +x /usr/local/bin/menu.…   270B      buildkit.dockerfile.v0
<missing>      3 minutes ago   COPY menu.sh /usr/local/bin/menu.sh # buildk…   270B      buildkit.dockerfile.v0
<missing>      3 minutes ago   RUN /bin/sh -c apk add --no-cache curl # bui…   5.33MB    buildkit.dockerfile.v0
<missing>      7 months ago    CMD ["/bin/sh"]                                  0B        buildkit.dockerfile.v0
<missing>      7 months ago    ADD alpine-minirootfs-3.20.10-x86_64.tar.gz …   7.81MB    buildkit.dockerfile.v0
```

아래에서 위로 읽습니다. 맨 아래 두 줄은 `alpine:3.20`이 만들어질 때의 기록이고, 위의 네 줄이 우리 Dockerfile입니다.

- `RUN apk add`가 5.33MB를 더했습니다(curl과 라이브러리).
- `COPY`가 270B(스크립트 크기)를 더했습니다.
- `RUN chmod`도 270B를 더했습니다. 권한만 바꿨는데 파일 크기만큼 늘었습니다. 파일의 속성이 바뀌면 그 파일이 새 레이어에 **통째로 다시 기록**되기 때문입니다. 작은 파일이라 상관없지만, 큰 파일이면 이미지가 두 배로 커질 수 있습니다. 02 레슨의 `COPY --chmod`가 이 문제를 없앱니다.
- `CMD`는 파일을 바꾸지 않으므로 0B입니다. 설정(메타데이터)만 바꿉니다.
- 베이스 이미지에도 `CMD ["/bin/sh"]`가 있었지만, 우리 `CMD`가 **나중에 적혀서** 덮어썼습니다. `CMD`는 마지막 하나만 유효합니다.

### 빌드 컨텍스트 자세히

`docker build`의 마지막 인자 `.`이 빌드 컨텍스트입니다. 빌드는 다음 순서로 일어납니다.

```mermaid
sequenceDiagram
  participant U as docker CLI
  participant B as 빌더(BuildKit)
  U->>B: Dockerfile 전송
  U->>B: .dockerignore 전송
  B->>B: Dockerfile 분석, 필요한 파일 파악
  U->>B: 빌드 컨텍스트 파일 전송
  B->>B: FROM, RUN, COPY 차례로 실행
  B-->>U: 이미지 저장, 이름 붙이기 완료
```

여기서 알아 둘 점은 세 가지입니다.

1. **CLI와 빌더(엔진)는 다른 프로그램입니다.** Docker Desktop에서는 엔진이 WSL2 안의 리눅스에서 돌고 있습니다. 그래서 내 PC의 파일을 엔진 쪽으로 **보내야** 합니다. 이 묶음이 빌드 컨텍스트입니다.
2. **`COPY`는 빌드 컨텍스트 안의 파일만** 가져올 수 있습니다. `COPY ../secret.txt`처럼 컨텍스트 바깥을 가리킬 수 없습니다.
3. 빌드 컨텍스트에 쓸데없이 큰 파일(`node_modules`, 로그, 동영상)이 있으면 그만큼 전송 시간이 늘고 이미지에 실수로 들어갈 위험이 있습니다. `.dockerignore`로 빼는 방법과 실제 효과는 04 레슨에서 측정합니다.

```mermaid
flowchart TB
  subgraph ctx["빌드 컨텍스트(점 . = 01-menu 폴더)"]
    f1["Dockerfile"]
    f2["menu.sh"]
  end
  out["../secret.txt<br/>컨텍스트 바깥"]
  ctx -->|"전송됨"| b["빌더"]
  out -.->|"전송되지 않음"| b
```

컨텍스트 폴더와 Dockerfile 위치를 따로 정할 수도 있습니다. `-f`로 Dockerfile 경로를 주고, 마지막 인자로 컨텍스트를 줍니다.

```bash
docker build -f docker/Dockerfile.prod -t dw-c-menu:prod .
```

이 경우 Dockerfile은 `docker/Dockerfile.prod`를 읽고, `COPY`의 기준은 여전히 마지막 인자 `.`입니다. **`COPY`의 원본 경로는 Dockerfile 위치가 아니라 빌드 컨텍스트 기준**이라는 점을 기억합니다.

## 자주 하는 실수

### 실수 1: 마지막의 점(`.`)을 빠뜨림

```bash
docker build -t dw-c-menu:1.0
```

```text
ERROR: "docker buildx build" requires exactly 1 argument.
See 'docker buildx build --help'.

Usage:  docker buildx build [OPTIONS] PATH | URL | -

Start a build
```

- **원인**: 빌드 컨텍스트 경로가 없습니다. 오류에 `docker buildx build`라고 나오는 것은, Docker Desktop에서 `docker build`가 내부적으로 `docker buildx build`를 부르기 때문입니다(06 레슨).
- **해결**: 맨 끝에 `.`(또는 컨텍스트 폴더 경로)을 붙입니다.

### 실수 2: 이미지 이름에 대문자

```bash
docker build -t DW-C-Menu:1.0 .
```

```text
ERROR: invalid tag "DW-C-Menu:1.0": repository name must be lowercase
```

- **원인**: 이미지 이름(저장소 이름)은 **소문자**, 숫자, `-`, `_`, `.`만 쓸 수 있습니다. 태그 부분(`1.0`)은 대문자도 됩니다.
- **해결**: `dw-c-menu:1.0`처럼 소문자로 씁니다.

### 실수 3: COPY할 파일을 찾을 수 없음

컨텍스트 바깥 파일을 가리킨 경우입니다.

```dockerfile [Dockerfile.bad]
FROM alpine:3.20
COPY ../secret.txt /x
```

```text
------
Dockerfile.bad:2
--------------------
   1 |     FROM alpine:3.20
   2 | >>> COPY ../secret.txt /x
   3 |     
--------------------
ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref 8be559d7-...::0miuig1sn9xrf2zy63uoqq7xw: "/secret.txt": not found
```

파일 이름 오타(`menus.sh`)도 같은 오류가 납니다.

```text
   2 | >>> COPY menus.sh /x
...
ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref 8be559d7-...::zo4h6ev7zugkzbk2fhxzzxkpn: "/menus.sh": not found
```

- **원인**: `COPY`의 원본은 빌드 컨텍스트 안에서만 찾습니다. `../`는 컨텍스트 밖이라 잘려 나가고(`"/secret.txt"`로 바뀐 것에 주목), 컨텍스트 안에도 없어서 `not found`가 됩니다.
- **해결**: 오류의 `>>>` 줄과 따옴표 안의 경로를 봅니다. 파일 이름이 맞는지, 그 파일이 빌드 컨텍스트 폴더 안에 있는지 확인합니다. 바깥 파일이 꼭 필요하면 빌드 컨텍스트를 한 단계 위 폴더로 잡고(`docker build -f 01-menu/Dockerfile ..`) 경로를 고칩니다. `.dockerignore`에 그 파일이 빠져 있지 않은지도 확인합니다.
- `ref` 뒤의 긴 값은 실행할 때마다 다릅니다.

### 실수 4: Windows 줄바꿈(CRLF) 스크립트

`menu.sh`를 CRLF로 저장한 채 빌드하면 빌드는 성공하는데 실행이 실패합니다.

```bash
docker run --rm dw-c-crlf:1.0
```

```text
exec /usr/local/bin/menu.sh: no such file or directory
```

- **원인**: 첫 줄 `#!/bin/sh`가 실제로는 `#!/bin/sh\r`이 되어, 리눅스가 `/bin/sh\r`이라는 (없는) 프로그램을 찾습니다. 파일이 분명히 있는데 "no such file"이라고 나와서 헷갈리는 대표적인 오류입니다.
- **해결**: 편집기에서 줄바꿈을 LF로 바꿔 저장하고 다시 빌드합니다. Git을 쓴다면 저장소에 `.gitattributes`로 `*.sh text eol=lf`를 지정해 두면 Windows에서 내려받아도 LF가 유지됩니다.

### 실수 5: 고친 파일이 반영되지 않음

- **현상**: `site/index.html`을 고쳤는데 브라우저에 예전 내용이 보입니다.
- **원인**: 이미지는 빌드한 시점의 파일을 복사해 둔 것입니다. 이미 실행 중인 컨테이너도 예전 이미지로 만든 것입니다.
- **해결**: `docker build`로 이미지를 다시 만들고, 컨테이너를 멈춘 뒤 새로 `docker run`합니다. 개발 중 고칠 때마다 바로 보고 싶다면 바인드 마운트(Part 3)를 씁니다.

## 직접 해 보기

### 문제 1 ⭐ 메뉴 추가

`menu.sh`에 "바닐라라테 4000원" 줄을 추가하고, 이미지를 `dw-c-menu:1.1`로 빌드해 실행해 보세요. 빌드 출력에서 어떤 단계가 `CACHED`이고 어떤 단계가 다시 실행되었나요?

::: details 정답 보기
`menu.sh`에 `echo "바닐라라테 4000원"`을 추가한 뒤

```bash
docker build -t dw-c-menu:1.1 .
docker run --rm dw-c-menu:1.1
```

`RUN apk add`는 `CACHED`이고, `COPY menu.sh`부터 그 아래(`RUN chmod`)는 다시 실행됩니다. 파일 내용이 바뀌면 그 `COPY` 단계와 **그 뒤의 모든 단계**의 캐시가 무효가 됩니다(04 레슨에서 자세히).
:::

### 문제 2 ⭐ 다른 페이지 추가

한빛 카페 사이트에 `site/menu.html`을 추가하고 `dw-c-cafe:1.1`로 빌드한 뒤 `http://localhost:9320/menu.html`에서 보이는지 확인하세요. Dockerfile은 고쳐야 할까요?

::: details 정답 보기
Dockerfile은 고치지 않아도 됩니다. `COPY site/ /usr/share/nginx/html/`가 폴더 **안의 내용 전체**를 복사하기 때문입니다.

```bash
docker build -t dw-c-cafe:1.1 .
docker run -d --rm --name dw-c-cafe-web -p 9320:80 dw-c-cafe:1.1
curl -s localhost:9320/menu.html
docker stop dw-c-cafe-web
```
:::

### 문제 3 ⭐⭐ RUN과 CMD 구별

아래 Dockerfile로 만든 이미지를 `docker run`하면 무엇이 출력될까요? 빌드할 때는 무엇이 출력될까요?

```dockerfile
FROM alpine:3.20
RUN echo "빌드 중입니다"
CMD ["echo", "실행 중입니다"]
```

::: details 정답 보기
- **빌드할 때** 빌드 출력의 `RUN` 단계에 `빌드 중입니다`가 한 번 보입니다(캐시가 있으면 `CACHED`라서 보이지 않습니다).
- **`docker run` 할 때마다** `실행 중입니다`가 출력됩니다. `빌드 중입니다`는 출력되지 않습니다. `RUN`은 빌드 때 한 번, `CMD`는 실행할 때마다입니다.
:::

### 문제 4 ⭐⭐ Dockerfile을 다른 폴더에 두기

`01-menu` 폴더 안에 `docker/` 폴더를 만들고 Dockerfile을 `docker/Dockerfile`로 옮겼습니다. `01-menu` 폴더에서 어떻게 빌드해야 할까요? Dockerfile 안의 `COPY menu.sh ...`는 고쳐야 할까요?

::: details 정답 보기
```bash
docker build -f docker/Dockerfile -t dw-c-menu:1.0 .
```

`COPY menu.sh ...`는 고치지 않습니다. `COPY`의 원본 경로는 Dockerfile 위치가 아니라 **빌드 컨텍스트(`.` = `01-menu`) 기준**이기 때문입니다.
:::

### 문제 5 ⭐⭐⭐ 히스토리 해석

`docker history dw-c-menu:1.0`에서 `RUN chmod` 줄이 270B인 이유를 설명하고, 만약 `menu.sh`가 100MB 파일이었다면 이미지 크기는 대략 어떻게 될지 말해 보세요.

::: details 정답 보기
파일의 권한(메타데이터)이 바뀌면 그 파일이 새 레이어에 통째로 다시 기록됩니다. 그래서 `COPY`로 270B, `chmod`로 다시 270B가 쌓였습니다. 100MB 파일이었다면 `COPY` 100MB + `chmod` 100MB로 이미지가 약 200MB 늘어납니다. 아래 레이어의 파일은 지워지거나 바뀌어도 이미지에서 사라지지 않기 때문입니다. 해결은 [명령어 자세히](./02-instructions)의 `COPY --chmod=755`입니다.
:::

## 확인 퀴즈

1. `docker build -t dw-c-cafe:1.0 .`에서 마지막 `.`은 무엇인가요?
2. `RUN`과 `CMD`는 각각 언제 실행되나요?
3. 한빛 카페 Dockerfile에는 `CMD`가 없는데 컨테이너가 nginx를 실행하는 이유는?
4. 빌드 출력의 `[2/4]`와 `CACHED`는 각각 무슨 뜻인가요?
5. Dockerfile의 `COPY`가 컨텍스트 바깥 파일(`../x`)을 가져오지 못하는 이유는?

::: details 정답 보기
1. 빌드 컨텍스트 경로(지금 폴더)입니다. 이 폴더의 파일이 빌더로 전송되고, Dockerfile도 기본적으로 여기서 찾습니다.
2. `RUN`은 이미지를 빌드할 때 한 번, `CMD`는 `docker run`으로 컨테이너가 시작될 때마다 실행됩니다.
3. 베이스 이미지 `nginx:1.27-alpine`에 들어 있는 시작 명령을 물려받았기 때문입니다.
4. `[2/4]`는 Dockerfile 4단계 중 2번째 단계, `CACHED`는 예전 빌드 결과를 재사용했다는 뜻입니다.
5. 빌더는 CLI가 보내 준 빌드 컨텍스트 안의 파일만 볼 수 있기 때문입니다.
:::

## 정리

- Dockerfile은 이미지를 만드는 레시피이고, `docker build -t 이름:태그 컨텍스트경로`로 이미지를 만듭니다.
- `FROM`으로 베이스를 고르고, `RUN`으로 빌드 중에 명령을 실행하고, `COPY`로 파일을 넣고, `CMD`로 시작 명령을 적어 둡니다.
- 빌드 컨텍스트(보통 `.`)는 빌더에 보내는 파일 묶음이고, `COPY`는 그 안의 파일만 가져올 수 있습니다.
- 빌드 출력은 `#번호` 단위로 읽고, `[n/m]`은 Dockerfile 단계, `CACHED`는 재사용, `>>>`는 실패한 줄입니다.
- 컨테이너는 `CMD`로 시작한 프로그램이 끝나면 함께 끝나고, `docker run 이미지 명령`으로 `CMD`를 덮어쓸 수 있습니다.
- Windows에서 만든 셸 스크립트는 LF 줄바꿈으로 저장합니다.

## 다음 단계

FROM · RUN · COPY · CMD만으로도 이미지를 만들 수 있지만, 실무 Dockerfile에는 작업 폴더(`WORKDIR`), 환경 변수(`ENV`), 빌드 인자(`ARG`), 실행 사용자(`USER`) 같은 명령이 더 들어갑니다. [명령어 자세히: WORKDIR · ENV · ARG · ADD · EXPOSE · USER](./02-instructions)로 넘어갑니다.

실습을 끝냈다면 이 레슨에서 만든 이미지를 지워도 됩니다(다음 레슨에서 다시 만듭니다).

```bash
docker rmi dw-c-cafe:1.0 dw-c-menu:1.0
```
