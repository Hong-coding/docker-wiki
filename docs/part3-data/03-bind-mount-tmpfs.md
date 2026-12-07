---
title: 바인드 마운트와 tmpfs
---

# 바인드 마운트와 tmpfs

<LessonMeta level="초급" :minutes="45" prev="볼륨을 만들고 -v · --mount로 붙여, PostgreSQL 컨테이너를 지웠다 다시 만들어도 데이터가 남게 했습니다." />

## 이번에 배울 것

- **바인드 마운트(bind mount)**: 내 PC의 폴더를 컨테이너에 그대로 연결하기
- 개발할 때 파일을 고치면 컨테이너에 **바로 반영**되는 것을 nginx로 확인하기
- Windows에서 경로 쓰는 법: **PowerShell(`${PWD}`)과 bash(`$(pwd)`)의 차이**, Git Bash의 경로 변환 함정
- 읽기 전용 연결 `:ro` / `readonly`
- 없는 경로를 붙였을 때 `-v`와 `--mount`, Docker Desktop과 Linux의 차이
- Windows 폴더 연결이 **느린 이유**와 실제 측정, WSL 파일 시스템에 두는 방법
- **tmpfs**: 메모리에만 두는 임시 저장 공간과 크기 제한
- 볼륨 · 바인드 마운트 · tmpfs 고르는 법

## 먼저 알아 둘 것

- [볼륨](./02-volumes)의 `-v`와 `--mount` 문법
- [포트 매핑과 환경 변수](../part1-container/04-ports-env)의 `-p 내PC포트:컨테이너포트`

실습 폴더는 `C:\docker-practice`(macOS · Linux는 `~/docker-practice`)입니다. 이 레슨의 이름은 `dw-a-web`(nginx), `dw-a-tmp`(tmpfs 실습)이고, 포트는 `9300`을 씁니다. 실습 전에 `docker ps`로 9300 포트를 다른 컨테이너가 쓰고 있지 않은지 확인합니다.

## 비유로 이해하기

- **볼륨은 카페 안의 장부 서랍**입니다. 관리실(Docker)이 관리하고, 직원은 서랍 이름만 압니다.
- **바인드 마운트는 사장님 집 책상을 카페에 직통으로 연결한 창구**입니다. 사장님이 집 책상(내 PC 폴더)에서 메뉴판 원고를 고치면, 카페 벽(컨테이너)에 걸린 메뉴판이 즉시 바뀝니다. 대신 창구가 집과 카페 사이를 오가므로 서류가 많으면 느리고, 집 주소를 틀리게 적으면 빈 책상이 연결됩니다.
- **tmpfs는 화이트보드**입니다. 빠르게 쓰고 지울 수 있지만, 가게 문을 닫으면(컨테이너를 멈추면) 지워집니다. 다른 사람이 볼 일 없는 메모(임시 파일, 잠깐 쓰는 비밀 값)에 씁니다.

## 개념 설명

### 바인드 마운트란

**바인드 마운트**는 호스트(내 PC)의 **특정 폴더나 파일**을 컨테이너 안의 경로에 그대로 연결합니다. 볼륨과 달리 Docker가 관리하는 영역이 아니라 **내가 고른 경로**를 씁니다.

```mermaid
flowchart LR
  subgraph pc["내 PC"]
    dir["C:\docker-practice\site<br/>index.html"]
    editor["편집기 VS Code"] -->|"저장"| dir
  end
  subgraph ctr["컨테이너 dw-a-web · nginx"]
    html["/usr/share/nginx/html"]
  end
  dir <-->|"바인드 마운트 · 같은 파일"| html
  browser["브라우저<br/>localhost:9300"] --> ctr
```

편집기로 `C:\docker-practice\site\index.html`을 저장하면, 같은 파일이 컨테이너 안의 `/usr/share/nginx/html/index.html`로 보입니다. 복사가 아니라 **같은 파일**이므로, 브라우저로 새로 고치면 바로 바뀐 내용이 나옵니다.

| 항목 | 볼륨 | 바인드 마운트 |
|---|---|---|
| 위치 | Docker가 정함 | 내가 고른 호스트 경로 |
| 관리 | `docker volume` 명령 | 탐색기 · 편집기 등 일반 도구 |
| 호스트에서 직접 보기 | 어려움(VM 안) | 쉬움 |
| 빈 볼륨 · 폴더일 때 이미지 파일 복사 | 함 | **안 함**(내 폴더가 그대로 덮음) |
| Docker Desktop 성능 | 빠름 | Windows · macOS 폴더는 느림 |
| 이식성 | 어디서나 같은 명령 | 경로가 PC마다 다름 |
| 대표 용도 | DB 데이터 | 개발 중 소스 코드, 설정 파일 하나 |

### 실습 1: 웹 페이지 폴더 연결하기

실습 폴더에 `site` 폴더와 `index.html`을 만듭니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/site
cd ~/docker-practice
printf '<h1>한빛 카페</h1>\n' > site/index.html
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\site
Set-Location C:\docker-practice
Set-Content -Path site\index.html -Value '<h1>한빛 카페</h1>' -Encoding UTF8
```

:::

::: info PowerShell 5.1의 UTF8 저장
PowerShell 5.1의 `-Encoding UTF8`은 파일 앞에 BOM(눈에 안 보이는 표시 3바이트)을 붙입니다. 브라우저는 대부분 문제없이 읽지만, 설정 파일처럼 BOM을 싫어하는 프로그램도 있으니 VS Code 같은 편집기로 "UTF-8"(BOM 없음)으로 저장하는 것이 가장 안전합니다.
:::

nginx 컨테이너를 띄우면서 `site` 폴더를 nginx의 웹 문서 폴더에 **읽기 전용**으로 연결합니다. 현재 폴더 경로는 셸마다 다르게 씁니다.

::: code-group

```bash [bash]
docker run -d --name dw-a-web --memory 256m -p 127.0.0.1:9300:80 \
  -v "$(pwd)/site":/usr/share/nginx/html:ro \
  nginx:1.27-alpine
```

```powershell [PowerShell]
docker run -d --name dw-a-web --memory 256m -p 127.0.0.1:9300:80 `
  -v "${PWD}\site:/usr/share/nginx/html:ro" `
  nginx:1.27-alpine
```

:::

- `-p 127.0.0.1:9300:80`: 내 PC의 9300번 포트를 컨테이너의 80번 포트로 연결하고, 내 PC 안에서만 접속되게 합니다.
- `-v "현재폴더/site":/usr/share/nginx/html:ro`: 콜론 앞이 **경로 모양**이므로 바인드 마운트입니다. `:ro`는 읽기 전용입니다.
- bash의 `$(pwd)`, PowerShell의 `${PWD}`는 현재 폴더의 전체 경로로 바뀝니다. 경로에 공백이 있을 수 있으므로 **큰따옴표로 감쌉니다.**

접속해 봅니다(PowerShell 5.1에서는 `curl`이 다른 명령의 별칭이므로 `curl.exe`로 씁니다).

```bash
curl http://localhost:9300
```

```text
<h1>한빛 카페</h1>
```

### 실습 2: 파일을 고치면 바로 반영된다

컨테이너를 그대로 둔 채 **내 PC에서** 파일을 고칩니다.

::: code-group

```bash [bash]
printf '<h1>한빛 카페</h1>\n<p>오늘의 메뉴: 한빛 라떼</p>\n' > site/index.html
curl http://localhost:9300
```

```powershell [PowerShell]
Set-Content -Path site\index.html -Value '<h1>한빛 카페</h1>','<p>오늘의 메뉴: 한빛 라떼</p>' -Encoding UTF8
curl.exe http://localhost:9300
```

:::

```text
<h1>한빛 카페</h1>
<p>오늘의 메뉴: 한빛 라떼</p>
```

컨테이너를 다시 만들지도, 이미지를 다시 빌드하지도 않았는데 바뀐 내용이 나옵니다. 이것이 개발할 때 바인드 마운트를 쓰는 이유입니다. 소스 코드 폴더를 연결해 두면 편집기에서 저장하는 즉시 컨테이너가 새 코드를 봅니다.

### 실습 3: 읽기 전용 확인

컨테이너 안에서 연결된 폴더에 쓰려고 하면 막힙니다.

```bash
docker exec dw-a-web sh -c "echo x > /usr/share/nginx/html/a.html"
```

```text
sh: can't create /usr/share/nginx/html/a.html: Read-only file system
```

웹 서버처럼 **읽기만 하면 되는** 컨테이너에는 `:ro`를 붙이는 습관을 들입니다. 컨테이너 안의 프로그램이 잘못되거나 공격을 받아도 내 PC의 원본 파일을 고치거나 지울 수 없습니다.

마운트 정보를 봅니다(경로의 사용자 폴더 부분은 `C:\docker-practice` 기준으로 바꿔 적었습니다).

```bash
docker inspect dw-a-web --format "{{json .Mounts}}"
```

```text
[{"Type":"bind","Source":"/c/docker-practice/site","Destination":"/usr/share/nginx/html","Mode":"ro","RW":false,"Propagation":"rprivate"}]
```

- `Type: bind`: 바인드 마운트입니다.
- `RW: false`, `Mode: ro`: 읽기 전용입니다.
- `Source`의 모양은 어떤 셸에서 어떤 형식으로 경로를 넘겼느냐에 따라 `/c/...` 또는 `C:\...`로 다르게 보입니다.

실습 1~3의 컨테이너를 지웁니다.

```bash
docker rm -f dw-a-web
```

::: tip 바인드 마운트한 내 파일은 컨테이너를 지워도 그대로입니다
`docker rm -f`는 컨테이너만 지웁니다. `C:\docker-practice\site`는 원래 내 폴더이므로 그대로 남습니다. 반대로 `:ro` 없이 붙인 컨테이너 안에서 `rm -rf`를 하면 **내 PC의 파일이 실제로 지워집니다.** 바인드 마운트는 내 폴더를 컨테이너에 그대로 내주는 것임을 기억합니다.
:::

### `--mount`로 쓰는 바인드 마운트

::: code-group

```bash [bash]
docker run --rm --mount type=bind,source="$(pwd)/site",target=/web,readonly alpine:3.20 cat /web/index.html
```

```powershell [PowerShell]
docker run --rm --mount "type=bind,source=${PWD}\site,target=/web,readonly" alpine:3.20 cat /web/index.html
```

:::

```text
<h1>한빛 카페</h1>
<p>오늘의 메뉴: 한빛 라떼</p>
```

PowerShell에서는 `--mount` 값 전체를 큰따옴표로 감싸야 `${PWD}`가 펼쳐지고 쉼표가 PowerShell 문법으로 해석되지 않습니다.

### Windows 경로 쓰는 법 정리

| 셸 | 현재 폴더 | 예 | 비고 |
|---|---|---|---|
| PowerShell | `${PWD}` | `-v "${PWD}\site:/web"` | `C:\...` 형식. 백슬래시 그대로 |
| PowerShell | 절대 경로 | `-v "C:\docker-practice\site:/web"` | 드라이브 문자 뒤 콜론은 Docker가 알아서 구분 |
| 명령 프롬프트(cmd) | `%cd%` | `-v "%cd%\site:/web"` | |
| Git Bash | `$(pwd)` | `-v "$(pwd)/site":/web` | `/c/...` 형식. **경로 변환 주의**(아래) |
| WSL · macOS · Linux | `$(pwd)` | `-v "$(pwd)/site":/web` | |

### Git Bash의 경로 변환 함정

Git Bash(MSYS)는 Windows 프로그램에 인자를 넘길 때 `/`로 시작하는 인자를 **Windows 경로로 바꿔** 버립니다. `docker.exe`는 Windows 프로그램이므로 이 변환을 당합니다.

```bash
docker run --rm -v "$(pwd)/site":/usr/share/nginx/html nginx:1.27-alpine ls /usr/share/nginx/html
```

```text
ls: C:/Program Files/Git/usr/share/nginx/html: No such file or directory
```

마지막 인자 `/usr/share/nginx/html`이 `C:/Program Files/Git/usr/share/nginx/html`로 바뀌어 컨테이너에 전달되었습니다. 컨테이너 안에 그런 경로는 없습니다. 변환을 끄면 정상입니다.

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd)/site":/usr/share/nginx/html nginx:1.27-alpine ls /usr/share/nginx/html
```

```text
index.html
```

해결 방법은 세 가지입니다.

- 명령 앞에 `MSYS_NO_PATHCONV=1`을 붙입니다. 자주 쓴다면 `export MSYS_NO_PATHCONV=1`로 그 창 전체에 적용합니다.
- 호스트 경로는 `$(pwd -W)`(Git Bash에서 `C:/...` 모양의 Windows 경로를 돌려줌)로 쓰고, 컨테이너 쪽 경로는 `//usr/share/nginx/html`처럼 슬래시 두 개로 시작합니다. 슬래시 두 개로 시작하는 인자는 변환 대상에서 빠지고, Linux는 `//web`을 `/web`과 같게 취급합니다. 호스트 경로를 `$(pwd)`(`/c/...` 모양)로 두면 `-v` 값 전체가 변환되어 이 방법이 통하지 않았습니다.
- Docker 명령은 PowerShell이나 WSL 터미널에서 실행합니다.

### 없는 경로를 붙이면

호스트에 없는 경로를 `-v`로 붙이면, Docker는 오류 없이 **빈 폴더를 만들어** 붙입니다.

```bash
docker run --rm -v "$(pwd)/nothere":/data alpine:3.20 ls -la /data
```

```text
total 4
drwxrwxrwx    1 root     root          4096 Dec  1 02:27 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:27 ..
```

`/data`가 비어 있고, 실행 후 내 PC에 `nothere` 폴더가 새로 생겨 있습니다. 경로를 잘못 적으면 "파일이 하나도 안 보여요"가 됩니다.

`--mount`는 원래 없는 경로에 **오류**를 냅니다. Docker 엔진 쪽(Linux)에 없는 경로로 확인하면 이렇습니다.

```bash
docker run --rm --mount type=bind,source=/nonexistent-dw-a,target=/data alpine:3.20 ls /data
```

```text
docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /nonexistent-dw-a.
See 'docker run --help'.
```

::: warning Docker Desktop에서 Windows 경로는 다르게 동작합니다
이 위키 환경(Docker Desktop 4.27, Windows)에서는 `--mount type=bind`에 **Windows 쪽의 없는 경로**(`C:\docker-practice\nothere` 같은 것)를 주면 오류 없이 폴더가 만들어지고 빈 폴더가 붙었습니다. Docker Desktop의 파일 공유 기능이 경로를 처리하기 때문으로 보입니다. Linux 서버에서는 위 출력처럼 오류가 납니다. Docker Desktop 버전에 따라 동작이 바뀔 수 있으므로, **어느 쪽이든 경로를 먼저 확인하는 습관**이 가장 확실합니다(PowerShell `Test-Path .\site`, bash `ls -d site`).
:::

### 파일 하나만 연결하기

폴더뿐 아니라 파일 하나도 붙일 수 있습니다. 설정 파일 하나만 바꿔 끼울 때 씁니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)/site/index.html":/tmp/menu.html:ro alpine:3.20 cat /tmp/menu.html
```

```powershell [PowerShell]
docker run --rm -v "${PWD}\site\index.html:/tmp/menu.html:ro" alpine:3.20 cat /tmp/menu.html
```

:::

파일 하나를 붙일 때는 호스트 파일이 **반드시 있어야** 합니다. 없으면 Docker가 그 이름으로 **폴더**를 만들어 붙여, 프로그램이 "파일이 아니라 폴더"라며 실패합니다. 또 일부 편집기는 저장할 때 파일을 지우고 새로 만드는데, 그러면 컨테이너는 옛 파일을 계속 볼 수 있습니다(파일 단위 마운트는 파일 자체를 가리키기 때문입니다). 자주 바뀌는 파일은 **폴더째** 붙이는 편이 안전합니다.

### Windows 폴더 연결은 왜 느린가

Docker Desktop에서 컨테이너는 WSL2 VM 안에 있습니다. Windows 폴더(`C:\...`)를 바인드 마운트하면, 컨테이너의 파일 접근이 **VM 경계를 넘어 Windows 파일 시스템까지** 다녀와야 합니다.

```mermaid
flowchart LR
  subgraph vm["WSL2 VM"]
    c["컨테이너"]
    v[("볼륨 · VM 안 ext4")]
    w["WSL 배포판 폴더<br/>~/docker-practice"]
  end
  win["Windows 폴더<br/>C:\docker-practice"]
  c -->|"빠름"| v
  c -->|"빠름"| w
  c -->|"느림 · 경계 넘기"| win
```

컨테이너에서 볼륨이나 WSL 배포판 안의 폴더는 같은 Linux 파일 시스템 안이라 빠르게 접근합니다. Windows 폴더는 파일 하나를 읽고 쓸 때마다 VM과 Windows 사이를 오가야 해서 느립니다. 특히 **작은 파일이 아주 많을 때**(예: Node.js의 `node_modules`, 빌드 결과물) 차이가 큽니다.

작은 파일 2,000개를 쓰는 시간을 세 곳에서 재 보았습니다(bash, Git Bash에서 `MSYS_NO_PATHCONV=1`을 켜고 실행).

```bash
S='i=0; while [ $i -lt 2000 ]; do echo "주문 $i" > /w/f$i.txt; i=$((i+1)); done'
time docker run --rm -v "$(pwd)/perf":/w alpine:3.20 sh -c "$S"
time docker run --rm -v dw-a-perf:/w alpine:3.20 sh -c "$S"
time docker run --rm alpine:3.20 sh -c "mkdir /w; $S"
```

| 저장 위치 | `real` 시간 |
|---|---|
| Windows 폴더 바인드 마운트(`C:\docker-practice\perf`) | 16.836초 |
| 볼륨(`dw-a-perf`) | 1.803초 |
| 컨테이너 쓰기 레이어 | 1.971초 |

같은 일인데 Windows 폴더 쪽이 **약 9배** 느렸습니다(컨테이너 시작 · 삭제 시간 약 1~2초가 모두에 포함되어 있으므로, 순수 쓰기 시간의 차이는 더 큽니다). 숫자는 PC 성능, 백신 프로그램의 실시간 검사, Docker Desktop 버전에 따라 크게 달라집니다.

정리하고 넘어갑니다.

```bash
docker volume rm dw-a-perf
```

빠르게 하려면 이렇게 합니다.

- **DB 데이터, 의존성 폴더(`node_modules` 등)는 볼륨**에 둡니다.
- 소스 코드를 바인드 마운트해야 한다면 프로젝트를 **WSL 배포판 안**(예: Ubuntu의 `~/docker-practice`)에 두고, WSL 터미널에서 `docker` 명령을 실행합니다. Docker Desktop의 Settings → Resources → WSL integration에서 그 배포판을 켜 두면 WSL 안에서 `docker` 명령을 쓸 수 있습니다. Windows 탐색기에서는 `\\wsl$\Ubuntu\home\사용자\docker-practice`로 열 수 있고, VS Code는 WSL 확장으로 엽니다. (이 위키 환경에는 Ubuntu 배포판이 없어 WSL 안 경로의 측정은 하지 않았습니다. Docker 공식 문서는 WSL 파일 시스템에 두는 것을 성능상 권장합니다.)
- 반대로 WSL 안에서 `/mnt/c/...`(Windows 드라이브)를 붙이면 Windows 폴더를 붙인 것과 같아 느립니다.

### tmpfs: 메모리에만 두기

**tmpfs**는 호스트의 **메모리**에 만드는 임시 파일 시스템입니다. 디스크에 아무것도 남기지 않습니다(Docker Desktop에서는 VM의 메모리). Linux 컨테이너에서만 쓸 수 있습니다.

`--tmpfs 경로`로 붙입니다.

```bash
docker run --rm --tmpfs /cache alpine:3.20 sh -c "df -h /cache; mount | grep /cache"
```

```text
Filesystem                Size      Used Available Use% Mounted on
tmpfs                     3.8G         0      3.8G   0% /cache
tmpfs on /cache type tmpfs (rw,nosuid,nodev,noexec,relatime)
```

- 크기를 정하지 않으면 엔진 쪽 메모리의 절반 정도(여기서는 3.8G)까지 쓸 수 있다고 나옵니다. 실제로 쓴 만큼만 메모리를 차지합니다.
- `noexec`: 기본값으로 이 폴더 안의 파일은 실행할 수 없습니다.

`--mount`로는 크기를 정할 수 있습니다.

```bash
docker run --rm --mount type=tmpfs,target=/cache,tmpfs-size=16m alpine:3.20 dd if=/dev/zero of=/cache/big bs=1M count=20
```

```text
dd: error writing '/cache/big': No space left on device
17+0 records in
16+0 records out
16777216 bytes (16.0MB) copied, 0.011275 seconds, 1.4GB/s
```

20MB를 쓰려 했지만 16MB에서 "공간 없음"으로 멈췄습니다. 메모리 속도라 1초에 1GB 넘게 쓰였습니다(속도는 실행마다 다릅니다). `tmpfs-size`를 걸어 두면 컨테이너가 임시 파일로 메모리를 다 써 버리는 일을 막습니다. 크기 단위는 `--mount`에서 바이트 수나 `16m` 같은 접미사로 씁니다.

tmpfs의 내용은 컨테이너를 **멈추기만 해도** 사라집니다.

```bash
docker run -d --name dw-a-tmp --memory 256m --tmpfs /cache alpine:3.20 sleep 600
docker exec dw-a-tmp sh -c "echo 세션 > /cache/s.txt; cat /cache/s.txt"
docker restart dw-a-tmp
docker exec dw-a-tmp ls -la /cache
docker diff dw-a-tmp
```

```text
(컨테이너 ID)
세션
dw-a-tmp
total 4
drwxr-xr-x    2 root     root            40 Dec  1 02:28 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:28 ..
A /cache
```

- `restart`(멈췄다 다시 시작) 뒤 `/cache`가 비었습니다. 쓰기 레이어(`stop`/`start`에 남음)보다도 수명이 짧습니다.
- `docker diff`에는 연결 지점인 `/cache` 폴더만 `A`로 나오고, 안의 파일은 나오지 않습니다. tmpfs 안의 내용은 쓰기 레이어에 기록되지 않기 때문입니다.

```bash
docker rm -f dw-a-tmp
```

tmpfs가 어울리는 곳은 이렇습니다.

- 빠르게 쓰고 버리는 캐시, 빌드 중간 파일
- 디스크에 남으면 안 되는 민감한 임시 데이터(예: 잠깐 풀어 둔 인증서). 단, 메모리가 부족하면 스왑으로 디스크에 내려갈 수 있다는 점은 알아 둡니다.
- `--read-only` 컨테이너에서 쓰기가 꼭 필요한 `/tmp` 같은 폴더

### 세 가지 비교와 고르는 법

```mermaid
flowchart TD
  q1{"컨테이너를 지워도<br/>남아야 하나?"} -->|"아니요"| q3{"멈춰도 사라져도 되고<br/>빨라야 하나?"}
  q3 -->|"예"| t["tmpfs"]
  q3 -->|"아니요"| l["쓰기 레이어 그대로"]
  q1 -->|"예"| q2{"내 PC에서 직접<br/>보고 고쳐야 하나?"}
  q2 -->|"예 · 소스 · 설정"| b["바인드 마운트"]
  q2 -->|"아니요 · DB 등"| v["볼륨"]
```

먼저 컨테이너를 지워도 남아야 하는지 묻습니다. 남아야 하는데 내 PC에서 직접 보고 고쳐야 하는 소스 코드나 설정이면 바인드 마운트, 그렇지 않은 DB 데이터 같은 것은 볼륨을 고릅니다. 남지 않아도 되는 데이터 중 빠르고 흔적 없이 쓰고 버릴 것은 tmpfs에 둡니다.

| 항목 | 볼륨 | 바인드 마운트 | tmpfs |
|---|---|---|---|
| 저장 위치 | Docker 관리 영역 | 내가 고른 호스트 경로 | 메모리 |
| 컨테이너 삭제 후 | 남음 | 남음 | 사라짐 |
| 컨테이너 멈춤 후 | 남음 | 남음 | 사라짐 |
| `-v` 문법 | `-v 이름:경로` | `-v 호스트경로:경로` | 없음(`--tmpfs 경로`) |
| `--mount` | `type=volume` | `type=bind` | `type=tmpfs` |
| 읽기 전용 | `:ro` / `readonly` | `:ro` / `readonly` | 해당 없음 |
| 여러 컨테이너가 공유 | 가능 | 가능 | 불가 |
| Docker Desktop 성능 | 빠름 | Windows 폴더는 느림 | 가장 빠름 |

## 자주 하는 실수

### 1. Git Bash에서 컨테이너 경로가 `C:/Program Files/Git/...`로 바뀐다

```text
ls: C:/Program Files/Git/usr/share/nginx/html: No such file or directory
```

- **원인**: Git Bash가 `/`로 시작하는 인자를 Windows 경로로 자동 변환했습니다.
- **해결**: `MSYS_NO_PATHCONV=1`을 붙이거나, 경로를 `//usr/...`로 쓰거나, PowerShell에서 실행합니다.

### 2. 경로를 잘못 적어 빈 폴더가 붙었다

```text
total 4
drwxrwxrwx    1 root     root          4096 Dec  1 02:27 .
drwxr-xr-x    1 root     root          4096 Dec  1 02:27 ..
```

- **원인**: `-v`는 없는 호스트 경로를 빈 폴더로 만들어 붙입니다. `site`를 `stie`로 적거나, 다른 폴더에서 `$(pwd)`를 썼습니다. nginx라면 `403 Forbidden`이 나옵니다(`index.html`이 없으므로).
- **해결**: 이 레슨의 "실습 3"처럼 `docker inspect`로 마운트 정보(`Mounts`)를 꺼내 `Source`가 맞는지 보고, 실수로 생긴 빈 폴더는 지웁니다. 실행 전에 `cd`로 실습 폴더에 있는지 확인합니다.

### 3. 엔진 쪽에 없는 경로를 `--mount`로 붙였다

```text
docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /nonexistent-dw-a.
See 'docker run --help'.
```

- **원인**: `--mount type=bind`는 없는 경로를 만들어 주지 않습니다. Linux 서버에서 자주 봅니다. Windows에서는 `C:\` 없이 `/data` 같은 리눅스 모양 경로를 쓰면 이 경로를 VM 안에서 찾으므로 이렇게 됩니다.
- **해결**: 호스트 경로를 먼저 만들고(`mkdir`), Windows에서는 `C:\...`나 `${PWD}`로 Windows 경로를 정확히 씁니다.

### 4. 같은 경로에 두 가지를 붙였다

```bash
docker run --rm -v dw-a-x:/data --tmpfs /data alpine:3.20 true
```

```text
docker: Error response from daemon: Duplicate mount point: /data.
See 'docker run --help'.
```

- **원인**: 컨테이너 안의 한 경로에는 마운트를 하나만 붙일 수 있습니다.
- **해결**: 컨테이너 경로를 서로 다르게 정합니다. 위 명령에서는 `dw-a-x` 볼륨이 먼저 만들어질 수 있으므로 `docker volume ls --filter name=dw-a-x`로 확인하고 지웁니다.

### 5. Windows 폴더를 붙였더니 너무 느리다

```text
real	0m16.836s
```

- **원인**: Docker Desktop에서 Windows 폴더 바인드 마운트는 VM 경계를 넘나들어 작은 파일이 많을수록 느립니다. 같은 작업이 볼륨에서는 1.8초였습니다.
- **해결**: 의존성 폴더 · DB는 볼륨에 두고, 소스 코드는 WSL 배포판 안에 두고 WSL 터미널에서 실행합니다. 백신 프로그램의 실시간 검사 예외 설정은 회사 보안 정책에 따라 담당 부서에 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 내 메뉴판 띄우기

`C:\docker-practice\site\index.html`에 "바다 서점 카페 메뉴"를 적고, nginx 컨테이너 `dw-a-web`에 읽기 전용으로 붙여 `http://localhost:9300`에서 확인해 보세요.

:::: details 정답 보기
::: code-group

```bash [bash]
cd ~/docker-practice
printf '<h1>바다 서점 카페 메뉴</h1>\n' > site/index.html
docker run -d --name dw-a-web -p 127.0.0.1:9300:80 -v "$(pwd)/site":/usr/share/nginx/html:ro nginx:1.27-alpine
curl http://localhost:9300
docker rm -f dw-a-web
```

```powershell [PowerShell]
Set-Location C:\docker-practice
Set-Content -Path site\index.html -Value '<h1>바다 서점 카페 메뉴</h1>' -Encoding UTF8
docker run -d --name dw-a-web -p 127.0.0.1:9300:80 -v "${PWD}\site:/usr/share/nginx/html:ro" nginx:1.27-alpine
curl.exe http://localhost:9300
docker rm -f dw-a-web
```

:::

브라우저에서 `http://localhost:9300`을 열어도 됩니다. 9300 포트가 이미 쓰이고 있다면 `port is already allocated` 오류가 나므로 다른 포트로 바꿉니다.
::::

### 문제 2 ⭐ 읽기 전용 확인

문제 1의 컨테이너에서 `docker exec`로 `index.html`을 지우려고 해 보세요. 결과는 어떤가요? 내 PC의 파일은 무사한가요?

::: details 정답 보기
```bash
docker exec dw-a-web rm /usr/share/nginx/html/index.html
```

`rm: can't remove '/usr/share/nginx/html/index.html': Read-only file system` 오류가 나고 내 PC의 파일은 그대로입니다. `:ro` 없이 붙였다면 내 PC의 파일이 실제로 지워집니다.
:::

### 문제 3 ⭐⭐ Git Bash 함정 피하기

Git Bash에서 `MSYS_NO_PATHCONV`를 쓰지 않고, 슬래시 두 개 방법으로 `site` 폴더를 `/web`에 붙여 `ls /web`을 실행해 보세요.

::: details 정답 보기
```bash
docker run --rm -v "$(pwd -W)/site://web:ro" alpine:3.20 ls //web
```

```text
index.html
```

호스트 경로를 `$(pwd -W)`로 Windows 모양(`C:/...`)으로 만들고, 컨테이너 쪽 경로를 `//web`으로 쓰면 Git Bash가 변환하지 않습니다. `$(pwd)`(`/c/...`)를 쓰면 `ls: /web: No such file or directory`가 나와 실패합니다.
:::

### 문제 4 ⭐⭐ tmpfs 크기 제한

`/cache`에 8MB tmpfs를 붙이고, 10MB 파일을 쓰려 할 때 무슨 일이 일어나는지 확인해 보세요.

::: details 정답 보기
```bash
docker run --rm --mount type=tmpfs,target=/cache,tmpfs-size=8m alpine:3.20 dd if=/dev/zero of=/cache/big bs=1M count=10
```

`dd: error writing '/cache/big': No space left on device`와 함께 8MB(8388608 bytes)에서 멈춥니다. 크기 한도가 메모리 낭비를 막아 줍니다.
:::

### 문제 5 ⭐⭐⭐ 세 가지 마운트를 한 컨테이너에

alpine 컨테이너 하나에 ① `dw-a-quiz` 볼륨을 `/data`에, ② `site` 폴더를 `/web`에 읽기 전용으로, ③ tmpfs를 `/cache`에 붙이고, 컨테이너 안에서 `mount | grep -E "/data|/web|/cache"`로 세 연결을 모두 확인해 보세요.

:::: details 정답 보기
::: code-group

```bash [bash]
MSYS_NO_PATHCONV=1 docker run --rm \
  -v dw-a-quiz:/data \
  -v "$(pwd)/site":/web:ro \
  --tmpfs /cache \
  alpine:3.20 sh -c 'mount | grep -E "/data|/web|/cache"'
docker volume rm dw-a-quiz
```

```powershell [PowerShell]
docker run --rm `
  -v dw-a-quiz:/data `
  -v "${PWD}\site:/web:ro" `
  --tmpfs /cache `
  alpine:3.20 sh -c 'mount | grep -E "/data|/web|/cache"'
docker volume rm dw-a-quiz
```

:::

이 위키 환경의 출력은 이렇습니다(긴 옵션 일부는 줄였습니다).

```text
/dev/sdd on /data type ext4 (rw,relatime,discard,errors=remount-ro,data=ordered)
C:\ on /web type 9p (ro,dirsync,noatime,aname=drvfs;path=C:\;...)
tmpfs on /cache type tmpfs (rw,nosuid,nodev,noexec,relatime)
```

`/data`는 VM 디스크(`ext4`), `/web`은 Windows 드라이브를 VM에 공유하는 `9p` 파일 시스템(읽기 전용 `ro`), `/cache`는 `tmpfs`입니다. `/web`이 VM 경계를 넘는 `9p`라는 점이 앞의 "Windows 폴더 연결은 왜 느린가"의 실제 모습입니다. 장치 이름과 파일 시스템 이름은 Docker Desktop 버전과 환경마다 다를 수 있습니다.
::::

## 확인 퀴즈

1. 바인드 마운트와 볼륨의 가장 큰 차이는 무엇인가요?
2. PowerShell과 bash에서 현재 폴더를 `-v`에 넣는 표현을 각각 쓰세요.
3. `-v`에 없는 호스트 경로를 주면 어떻게 되나요?
4. Docker Desktop에서 Windows 폴더 바인드 마운트가 느린 이유와 대안은 무엇인가요?
5. tmpfs의 내용은 언제 사라지나요?

::: details 정답 보기
1. 바인드 마운트는 내가 고른 호스트 경로를 그대로 연결하고 일반 도구로 직접 보고 고칠 수 있습니다. 볼륨은 Docker가 관리하는 영역에 만들어지고 `docker volume` 명령으로 다룹니다.
2. PowerShell은 `"${PWD}\site:/경로"`, bash는 `"$(pwd)/site":/경로`입니다.
3. 오류 없이 빈 폴더를 만들어 붙입니다. 그래서 컨테이너 안이 비어 보입니다.
4. 컨테이너는 WSL2 VM 안에 있어 Windows 파일 시스템에 접근할 때 VM 경계를 넘나들기 때문입니다. 볼륨을 쓰거나, 프로젝트를 WSL 배포판 안에 두고 실행합니다.
5. 컨테이너가 멈출 때(삭제는 물론, `stop`·`restart`만 해도) 사라집니다.
:::

## 정리

- **바인드 마운트**는 내 PC 폴더를 컨테이너에 그대로 연결합니다. 고치면 즉시 반영되어 개발에 편리합니다.
- 경로: PowerShell `${PWD}`, bash `$(pwd)`, 항상 큰따옴표. Git Bash는 `MSYS_NO_PATHCONV=1`로 경로 변환을 끕니다.
- 읽기만 하는 컨테이너에는 `:ro`/`readonly`. 없는 경로는 `-v`가 빈 폴더를 만들므로 경로를 먼저 확인합니다.
- Docker Desktop에서 Windows 폴더 연결은 느립니다(실측 약 9배). DB · 의존성은 볼륨, 소스는 WSL 안에 둡니다.
- **tmpfs**는 메모리 임시 공간으로, 멈추면 사라집니다. `tmpfs-size`로 크기를 제한합니다.

## 다음 단계

[볼륨 백업과 복원](./04-backup-restore)에서 [볼륨](./02-volumes) 레슨의 PostgreSQL 볼륨을 파일 하나로 백업하고, 새 볼륨에 복원합니다.
