---
title: '들여다보기: logs · exec · inspect · stats'
---

# 들여다보기: logs · exec · inspect · stats

<LessonMeta level="입문" :minutes="45" prev="컨테이너의 상태(created · running · paused · exited)와 run · stop · kill · start · rm, 종료 코드 읽는 법을 배웠습니다." />

## 이번에 배울 것

- `docker logs`로 컨테이너의 출력 보기: `-f`(따라가기), `--tail`, `--since`, `-t`(시각)
- 컨테이너 로그가 어디서 오는지: 표준 출력(stdout)과 표준 오류(stderr)
- `docker exec`로 돌고 있는 컨테이너 안에서 명령 실행하기, `exec -it ... sh`로 안에 들어가기
- `docker inspect`로 컨테이너의 모든 설정 · 상태 보기, `--format`으로 필요한 값만 뽑기
- `docker stats --no-stream`으로 CPU · 메모리 사용량 보기
- `docker top`으로 컨테이너 안의 프로세스를 호스트 쪽에서 보기
- `docker cp`로 컨테이너와 PC 사이에 파일 주고받기

## 먼저 알아 둘 것

- [컨테이너 수명 주기](./02-lifecycle)의 `docker run -d`, `--name`, `docker rm -f`를 쓸 수 있어야 합니다.
- **표준 출력(stdout)** 은 프로그램이 일반 메시지를 내보내는 통로, **표준 오류(stderr)** 는 오류 메시지를 내보내는 통로입니다. 터미널에서는 둘 다 화면에 섞여 보이지만, 사실은 다른 통로입니다.
- 이 레슨은 nginx에 요청을 보내 로그를 만들기 위해 **포트 매핑** `-p 127.0.0.1:9310:80`을 씁니다. "PC의 9310번 포트로 오는 요청을 컨테이너의 80번 포트로 넘긴다"는 뜻이고, 자세한 내용은 다음 레슨에서 배웁니다.
- 요청은 `curl`로 보냅니다. Windows 10 이후에는 `curl.exe`가 기본으로 들어 있습니다. PowerShell 5.1에서는 `curl`이 `Invoke-WebRequest`의 별칭이라 출력 모양이 다르므로 **`curl.exe`** 라고 씁니다. 브라우저로 `http://localhost:9310`을 열어도 됩니다.

## 비유로 이해하기

돌고 있는 컨테이너는 **문이 닫힌 주방**입니다. 손님(사용자)은 주방 안을 직접 볼 수 없습니다. 대신 주방을 살피는 방법이 몇 가지 있습니다.

- `docker logs`는 **주방 일지**입니다. 주방장이 큰 소리로 외친 말(표준 출력 · 표준 오류)이 모두 적혀 있습니다. 주방이 문을 닫은 뒤(컨테이너가 꺼진 뒤)에도 일지는 남아 있습니다.
- `docker exec`는 **주방에 들어가서 직접 무언가를 해 보는 것**입니다. 냉장고를 열어 보고(`ls`), 레시피를 읽어 보고(`cat`), 직원이 몇 명 일하는지 셉니다(`ps`).
- `docker inspect`는 **주방의 등록 서류**입니다. 언제 문을 열었는지, 주소(IP)는 어디인지, 어떤 규칙(재시작 정책, 메모리 한도)으로 운영하는지 다 적혀 있습니다.
- `docker stats`는 **전기 · 가스 계량기**입니다. 지금 이 순간 자원을 얼마나 쓰는지 보여 줍니다.
- `docker cp`는 **배식구**입니다. 문을 열지 않고 작은 창으로 물건을 넣고 뺍니다.

## 개념 설명

### 실습 준비

nginx 컨테이너를 하나 띄우고 요청을 몇 번 보내 로그를 만듭니다.

```bash
docker run -d --name dw-b-web -p 127.0.0.1:9310:80 nginx:1.27-alpine
```

::: code-group

```bash [bash]
curl -s -o /dev/null http://localhost:9310/
curl -s -o /dev/null http://localhost:9310/
curl -s -o /dev/null http://localhost:9310/
curl -s -o /dev/null http://localhost:9310/nope
```

```powershell [PowerShell]
curl.exe -s -o NUL http://localhost:9310/
curl.exe -s -o NUL http://localhost:9310/
curl.exe -s -o NUL http://localhost:9310/
curl.exe -s -o NUL http://localhost:9310/nope
```

:::

`-s`는 진행 표시를 끄고, `-o /dev/null`(PowerShell은 `NUL`)은 응답 본문을 버리라는 뜻입니다. 정상 페이지(`/`)를 세 번, 없는 페이지(`/nope`)를 한 번 요청했습니다.

### docker logs: 컨테이너가 내보낸 출력

```bash
docker logs dw-b-web
```

```text
/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration
/docker-entrypoint.sh: Looking for shell scripts in /docker-entrypoint.d/
/docker-entrypoint.sh: Launching /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh
10-listen-on-ipv6-by-default.sh: info: Getting the checksum of /etc/nginx/conf.d/default.conf
10-listen-on-ipv6-by-default.sh: info: Enabled listen on IPv6 in /etc/nginx/conf.d/default.conf
/docker-entrypoint.sh: Sourcing /docker-entrypoint.d/15-local-resolvers.envsh
/docker-entrypoint.sh: Launching /docker-entrypoint.d/20-envsubst-on-templates.sh
/docker-entrypoint.sh: Launching /docker-entrypoint.d/30-tune-worker-processes.sh
/docker-entrypoint.sh: Configuration complete; ready for start up
2026/12/01 02:16:46 [notice] 1#1: using the "epoll" event method
2026/12/01 02:16:46 [notice] 1#1: nginx/1.27.5
2026/12/01 02:16:46 [notice] 1#1: built by gcc 14.2.0 (Alpine 14.2.0) 
2026/12/01 02:16:46 [notice] 1#1: OS: Linux 5.15.153.1-microsoft-standard-WSL2
2026/12/01 02:16:46 [notice] 1#1: getrlimit(RLIMIT_NOFILE): 1048576:1048576
...
2026/12/01 02:16:46 [notice] 1#1: start worker process 41
172.17.0.1 - - [01/Dec/2026:02:16:47 +0000] "GET / HTTP/1.1" 200 615 "-" "curl/8.2.1" "-"
172.17.0.1 - - [01/Dec/2026:02:16:47 +0000] "GET / HTTP/1.1" 200 615 "-" "curl/8.2.1" "-"
172.17.0.1 - - [01/Dec/2026:02:16:47 +0000] "GET / HTTP/1.1" 200 615 "-" "curl/8.2.1" "-"
2026/12/01 02:16:48 [error] 33#33: *4 open() "/usr/share/nginx/html/nope" failed (2: No such file or directory), client: 172.17.0.1, server: localhost, request: "GET /nope HTTP/1.1", host: "localhost:9310"
172.17.0.1 - - [01/Dec/2026:02:16:48 +0000] "GET /nope HTTP/1.1" 404 153 "-" "curl/8.2.1" "-"
```

(가운데 worker 프로세스 시작 줄 몇 개를 `...`로 줄였습니다.)

- 앞부분 `/docker-entrypoint.sh: ...`는 nginx 이미지의 시작 스크립트가 남긴 줄입니다.
- `[notice] ... nginx/1.27.5`, `OS: Linux 5.15...-WSL2`는 nginx가 켜지면서 남긴 줄입니다. Docker Desktop의 WSL2 리눅스 커널 위에서 돈다는 것도 보입니다.
- `172.17.0.1 - - [...] "GET / HTTP/1.1" 200 615`는 **접근 로그(access log)** 입니다. 요청 하나에 한 줄. `200`은 성공, `615`는 응답 크기(바이트)입니다. `172.17.0.1`은 요청을 보낸 쪽 주소인데, PC에서 보낸 요청이 Docker의 가상 네트워크를 거쳐 들어오므로 Docker 네트워크의 관문 주소로 보입니다([네트워크 기초](../part4-network/01-network-basics)).
- `[error] ... open() "/usr/share/nginx/html/nope" failed`는 **오류 로그(error log)** 입니다. 없는 파일을 요청해서 `404`가 났습니다.

#### 로그는 어디서 오나

`docker logs`가 보여 주는 것은 **컨테이너 주 프로세스의 표준 출력과 표준 오류**입니다. 컨테이너 안의 파일(`/var/log/...`)을 읽는 것이 아닙니다. 공식 nginx 이미지는 접근 로그 파일을 표준 출력으로, 오류 로그 파일을 표준 오류로 연결해 두었기 때문에 `docker logs`에 보입니다.

```mermaid
flowchart LR
  app["주 프로세스 (nginx)"] -->|"stdout<br/>접근 로그"| drv["로그 드라이버<br/>(기본 json-file)"]
  app -->|"stderr<br/>시작 메시지 · 오류 로그"| drv
  drv --> file["엔진 안의 로그 파일<br/>(컨테이너별 *-json.log)"]
  file -->|"docker logs"| cli["내 터미널"]
```

프로그램이 표준 출력 · 표준 오류로 내보낸 것을 Docker의 **로그 드라이버**가 받아 저장하고, `docker logs`가 그것을 읽어 터미널에 보여 줍니다. 기본 드라이버 `json-file`은 컨테이너마다 로그 파일을 하나씩 엔진 안에 둡니다. 그래서:

- 앱이 로그를 **파일에만** 쓰고 화면에 출력하지 않으면 `docker logs`에 아무것도 안 나옵니다. 컨테이너용 앱은 로그를 표준 출력으로 내보내는 것이 원칙입니다.
- 컨테이너가 꺼져도(exited) 로그는 남아 있어서 `docker logs`로 볼 수 있습니다. **컨테이너가 바로 죽을 때 가장 먼저 볼 곳**입니다.
- 컨테이너를 `docker rm`하면 로그 파일도 함께 지워집니다.
- 기본 설정에서는 로그 파일이 끝없이 커질 수 있습니다. 회전(rotation) 설정은 [로그 드라이버와 로그 회전](../part6-operations/01-logging)에서 다룹니다.

`docker logs`도 두 통로를 구분해서 내보냅니다. stdout만 세어 보면 13줄, stderr만 세어 보면 19줄이었습니다(nginx 시작 메시지와 오류 로그는 stderr 쪽).

::: code-group

```bash [bash]
docker logs dw-b-web 2>/dev/null | wc -l
docker logs dw-b-web 2>&1 >/dev/null | wc -l
```

```powershell [PowerShell]
docker logs dw-b-web 2>$null | Measure-Object -Line
```

:::

```text
13
19
```

그래서 `docker logs ... | grep error`처럼 파이프로 거를 때 stderr 줄이 걸러지지 않고 화면에 그냥 나오는 일이 있습니다. bash에서는 `docker logs dw-b-web 2>&1 | grep error`처럼 `2>&1`(stderr를 stdout으로 합치기)을 붙입니다.

#### --tail: 마지막 몇 줄만

로그가 길면 끝부분만 봅니다.

```bash
docker logs --tail 2 dw-b-web
```

```text
2026/12/01 02:16:48 [error] 33#33: *4 open() "/usr/share/nginx/html/nope" failed (2: No such file or directory), client: 172.17.0.1, server: localhost, request: "GET /nope HTTP/1.1", host: "localhost:9310"
172.17.0.1 - - [01/Dec/2026:02:16:48 +0000] "GET /nope HTTP/1.1" 404 153 "-" "curl/8.2.1" "-"
```

몇 달 돌린 컨테이너에 `docker logs`를 그냥 치면 수십만 줄이 쏟아집니다. 운영 중인 컨테이너는 **항상 `--tail`을 붙이는 습관**을 들입니다.

#### -t: Docker가 받은 시각 붙이기

```bash
docker logs --tail 1 -t dw-b-web
```

```text
2026-12-01T02:16:48.036868464Z 172.17.0.1 - - [01/Dec/2026:02:16:48 +0000] "GET /nope HTTP/1.1" 404 153 "-" "curl/8.2.1" "-"
```

맨 앞의 `2026-12-01T02:16:48.036868464Z`는 Docker가 그 줄을 받은 시각입니다. 끝의 `Z`는 UTC(협정 세계시) 기준이라는 뜻으로, 한국 시각은 여기에 9시간을 더합니다. 앱이 자기 로그에 시각을 남기지 않을 때 특히 쓸모 있습니다.

#### --since / --until: 시간으로 자르기

```bash
docker logs --since 10m dw-b-web
docker logs --since 2026-12-01T02:16:47 --until 2026-12-01T02:16:48 dw-b-web
```

`--since 10m`은 "최근 10분", `30s`, `2h`처럼 씁니다. 날짜·시각을 직접 줄 수도 있습니다(시간대를 안 쓰면 PC의 시간대로 해석합니다). "어젯밤 장애 시각 전후 로그만"처럼 범위를 좁힐 때 씁니다.

#### -f: 따라가며 보기

```bash
docker logs -f --tail 1 dw-b-web
```

`-f`(`--follow`)는 지금까지의 로그(여기서는 마지막 1줄)를 보여 준 뒤 끝내지 않고 **새로 생기는 줄을 계속 보여 줍니다.** 다른 터미널에서 요청을 보내면 한 줄씩 바로 나타납니다.

```text
172.17.0.1 - - [01/Dec/2026:02:17:14 +0000] "GET / HTTP/1.1" 200 21 "-" "curl/8.2.1" "-"
172.17.0.1 - - [01/Dec/2026:02:17:18 +0000] "GET / HTTP/1.1" 200 21 "-" "curl/8.2.1" "-"
```

첫 줄은 `--tail 1`로 보여 준 기존 로그이고, 두 번째 줄은 기다리는 동안 새로 들어온 요청입니다. 멈추려면 **Ctrl + C**를 누릅니다. Ctrl + C는 `docker logs` 명령만 끝낼 뿐 컨테이너에는 영향이 없습니다. `--tail` 없이 `-f`만 쓰면 처음부터 전부 출력한 다음 따라가므로, 둘을 함께 쓰는 것이 보통입니다.

### docker exec: 돌고 있는 컨테이너 안에서 명령 실행

`docker exec <컨테이너> <명령>`은 **이미 켜져 있는 컨테이너** 안에서 새 프로세스를 하나 실행합니다. 새 컨테이너를 만드는 `docker run`과 다릅니다.

```bash
docker exec dw-b-web nginx -v
```

```text
nginx version: nginx/1.27.5
```

컨테이너 안에서 어떤 프로세스가 도는지 봅니다.

```bash
docker exec dw-b-web ps
```

```text
PID   USER     TIME  COMMAND
    1 root      0:00 nginx: master process nginx -g daemon off;
   30 nginx     0:00 nginx: worker process
   31 nginx     0:00 nginx: worker process
...
   41 nginx     0:00 nginx: worker process
   48 root      0:00 ps
```

(worker 프로세스 줄 일부를 줄였습니다. worker 수는 PC의 CPU 개수에 따라 다릅니다.)

- **PID 1이 nginx master 프로세스**입니다. 02 레슨에서 말한 "주 프로세스"가 이것입니다.
- 마지막 `ps`는 방금 `docker exec`로 실행한 프로세스입니다. 명령이 끝나면 사라집니다.
- PC에는 프로세스가 수백 개 돌고 있지만 컨테이너 안에서는 자기 프로세스만 보입니다. 이것이 컨테이너의 **격리**입니다.

몇 가지 옵션을 더 봅니다.

```bash
docker exec dw-b-web whoami
docker exec -w /etc/nginx dw-b-web pwd
```

```text
root
/etc/nginx
```

| 옵션 | 뜻 | 예 |
|---|---|---|
| `-it` | 키보드 입력 + 터미널 화면. 셸에 들어갈 때 | `docker exec -it dw-b-web sh` |
| `-w` | 명령을 실행할 작업 폴더 | `docker exec -w /etc/nginx dw-b-web ls` |
| `-u` | 실행할 사용자 | `docker exec -u nginx dw-b-web whoami` |
| `-e` | 이 명령에만 줄 환경 변수 | `docker exec -e LANG=C dw-b-web env` |
| `-d` | 뒤에서 실행하고 바로 돌아오기 | `docker exec -d dw-b-web sh -c 'sleep 5'` |

#### exec -it sh: 컨테이너 안에 들어가기

여러 명령을 이어서 쳐 보고 싶으면 셸을 띄웁니다.

```bash
docker exec -it dw-b-web sh
```

프롬프트가 `/ #`로 바뀌면 컨테이너 안입니다. `ls /usr/share/nginx/html`, `cat /etc/nginx/conf.d/default.conf`처럼 명령을 치고, 다 쓰면 `exit`를 입력합니다. 이때 끝나는 것은 **`exec`로 띄운 셸 하나**뿐이고 nginx(PID 1)는 계속 돕니다. 02 레슨의 `docker run -it ... sh`에서 `exit`하면 컨테이너가 끝났던 것과 다릅니다. 그때는 셸이 PID 1이었기 때문입니다.

::: tip bash가 없을 때
Alpine 기반 이미지에는 `bash`가 없고 `sh`만 있습니다. `docker exec -it dw-b-web bash`는 `executable file not found` 오류가 납니다. 우선 `sh`를 써 보고, 데비안·우분투 기반 이미지라면 `bash`를 씁니다. 아주 작은 이미지(distroless 등)에는 셸 자체가 없어서 `exec`로 들어갈 수 없습니다. 그럴 때는 로그와 `inspect`로 살핍니다.
:::

::: warning 컨테이너 안에서 고친 것은 임시입니다
`exec`로 들어가 설정 파일을 고치거나 프로그램을 설치하면 당장은 반영되지만, **컨테이너를 지우고 다시 만들면 사라집니다**(쓰기 레이어). 또 어떤 서버에서 무엇을 고쳤는지 기록이 남지 않습니다. 확인 · 진단용으로만 쓰고, 계속 필요한 변경은 이미지(Dockerfile)나 마운트한 설정 파일에 반영합니다.
:::

`exec`의 종료 코드는 안에서 실행한 명령의 종료 코드입니다.

```bash
docker exec dw-b-web sh -c 'ls /nope'
```

```text
ls: /nope: No such file or directory
```

이때 `docker exec`의 종료 코드는 `1`입니다. 스크립트에서 "컨테이너 안에서 이 명령이 성공했는지"를 확인할 때 씁니다.

### docker inspect: 모든 정보를 JSON으로

`docker inspect`는 컨테이너(또는 이미지, 볼륨, 네트워크)의 설정과 상태를 **JSON**(중괄호와 따옴표로 된 데이터 형식) 한 덩어리로 보여 줍니다.

```bash
docker inspect dw-b-web
```

```text
[
    {
        "Id": "bf40b84d5583c874d06d675a46eb4120e400d7779589c08b3b0f96d2e11e98d2",
        "Created": "2026-12-01T02:16:46.291814102Z",
        "Path": "/docker-entrypoint.sh",
        "Args": [
            "nginx",
            "-g",
            "daemon off;"
        ],
        "State": {
            "Status": "running",
            "Running": true,
            "Paused": false,
            "Restarting": false,
            "OOMKilled": false,
            "Dead": false,
            "Pid": 67456,
            "ExitCode": 0,
            "Error": "",
            "StartedAt": "2026-12-01T02:16:46.697847978Z",
            "FinishedAt": "0001-01-01T00:00:00Z"
        },
        "Image": "sha256:6769dc3a703c719c1d2756bda113659be28ae16cf0da58dd5fd823d6b9a050ea",
        ...
        "Name": "/dw-b-web",
        "RestartCount": 0,
        ...
```

(실제 출력은 200줄이 넘습니다. 앞부분만 옮기고 엔진 안의 파일 경로 몇 줄은 `...`로 줄였습니다.)

자주 보는 위치를 정리합니다.

| 위치 | 내용 |
|---|---|
| `State.Status` | running, exited 등 현재 상태 |
| `State.ExitCode` | 마지막 종료 코드 |
| `State.OOMKilled` | 메모리 부족으로 강제 종료되었는지(true/false) |
| `State.StartedAt` / `FinishedAt` | 켜진 시각 / 꺼진 시각(UTC) |
| `RestartCount` | 재시작 정책으로 다시 켜진 횟수(05 레슨) |
| `Config.Image` | 만들 때 쓴 이미지 이름(`nginx:1.27-alpine`) |
| `Image` | 실제 이미지 ID(`sha256:...`) |
| `Config.Env` | 환경 변수 목록(04 레슨) |
| `HostConfig.PortBindings` / `NetworkSettings.Ports` | 포트 매핑(04 레슨) |
| `HostConfig.RestartPolicy` | 재시작 정책(05 레슨) |
| `HostConfig.Memory` | 메모리 한도(바이트, 0이면 한도 없음) |
| `NetworkSettings.IPAddress` | 기본 bridge 네트워크에서의 IP |
| `Mounts` | 볼륨 · 바인드 마운트(Part 3) |

::: warning inspect 출력을 남에게 보낼 때
`inspect` 출력에는 **환경 변수 값이 그대로** 들어 있습니다. 비밀번호를 환경 변수로 넘긴 컨테이너라면 비밀번호가 보입니다. 오류를 물어보려고 출력을 붙여 넣을 때는 `Config.Env`, 호스트 경로, 호스트 이름을 가립니다. 비밀번호를 환경 변수보다 안전하게 넘기는 방법은 [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

#### --format으로 필요한 값만 뽑기

JSON 전체를 읽는 대신, **Go 템플릿**(Docker가 쓰는 출력 틀 문법)으로 원하는 값만 꺼낼 수 있습니다. 중괄호 두 쌍 안에 점으로 시작하는 경로를 적습니다. JSON의 `State` 안의 `Status`라면 `.State.Status`입니다.

```bash
docker inspect --format '{{.State.Status}}' dw-b-web
```

```text
running
```

```bash
docker inspect --format '{{.NetworkSettings.IPAddress}}' dw-b-web
```

```text
172.17.0.2
```

`172.17.0.2`는 Docker 기본 네트워크에서 이 컨테이너가 받은 IP입니다. 컨테이너마다, 실행할 때마다 달라질 수 있습니다.

덩어리째 보고 싶은 값은 `json` 함수를 씁니다.

```bash
docker inspect --format '{{json .NetworkSettings.Ports}}' dw-b-web
```

```text
{"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"9310"}]}
```

값 여러 개를 한 줄에 뽑을 수도 있습니다.

```bash
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.RestartPolicy.Name}}' dw-b-web
```

```text
268435456 no
```

`268435456`바이트 = 256MiB(이 위키 환경에서 실행할 때 `--memory 256m`을 붙였기 때문입니다. 붙이지 않았다면 `0`). 재시작 정책은 기본값 `no`입니다.

목록은 `range`로 한 줄씩 출력합니다.

```bash
docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' dw-b-web
```

```text
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
NGINX_VERSION=1.27.5
PKG_RELEASE=1
DYNPKG_RELEASE=1
NJS_VERSION=0.8.10
NJS_RELEASE=1
```

이 환경 변수들은 내가 넣은 것이 아니라 **이미지에 들어 있던 기본값**입니다(01 레슨의 `docker history`에서 본 `ENV` 줄들). 다음 레슨에서 직접 환경 변수를 넣어 봅니다.

::: tip PowerShell에서 --format 쓰기
위 명령은 템플릿을 작은따옴표로 감쌌기 때문에 PowerShell과 bash에서 그대로 동작합니다. 템플릿 안에 큰따옴표가 필요한 경우(예: `table` 서식에 탭 `\t`)는 셸마다 따옴표 처리가 달라 헷갈리기 쉬우므로, 처음에는 위처럼 작은따옴표 + 공백 구분으로 쓰는 것을 권합니다.
:::

경로 이름을 틀리면 이런 오류가 납니다.

```bash
docker inspect --format '{{.State.Statuss}}' dw-b-web
```

```text
template parsing error: template: :1:8: executing "" at <.State.Statuss>: map has no entry for key "Statuss"
```

`Statuss`라는 키가 없다는 뜻입니다. 대소문자도 정확히 맞춰야 합니다. 경로가 기억나지 않으면 `docker inspect dw-b-web`의 전체 출력에서 찾아 그대로 옮깁니다.

`--format`은 `inspect`뿐 아니라 `docker ps`, `docker image ls`, `docker stats`에서도 쓸 수 있습니다.

```bash
docker ps --filter name=dw-b- --format '{{.Names}} {{.Status}} {{.Ports}}'
```

### docker stats: 자원 사용량

```bash
docker stats --no-stream dw-b-web
```

```text
CONTAINER ID   NAME       CPU %     MEM USAGE / LIMIT   MEM %     NET I/O          BLOCK I/O   PIDS
bf40b84d5583   dw-b-web   0.00%     10.62MiB / 256MiB   4.15%     2.82kB / 4.2kB   0B / 0B     13
```

| 열 | 뜻 |
|---|---|
| `CPU %` | CPU 사용률. 코어 하나를 꽉 쓰면 100%, 두 개면 200%까지 올라갑니다 |
| `MEM USAGE / LIMIT` | 쓰는 메모리 / 쓸 수 있는 최대. 한도를 안 걸면 LIMIT은 Docker 가상 머신 전체 메모리 |
| `MEM %` | 위 둘의 비율 |
| `NET I/O` | 네트워크로 받은 양 / 보낸 양(켜진 뒤 누적) |
| `BLOCK I/O` | 디스크에서 읽은 양 / 쓴 양 |
| `PIDS` | 컨테이너 안의 프로세스 · 스레드 수. nginx master 1 + worker 12 = 13 |

`--no-stream`이 없으면 `top`처럼 화면을 계속 갱신하고, Ctrl + C로 멈춥니다. 이름을 빼면 켜진 모든 컨테이너가 나옵니다. 보고 싶은 열만 고를 수도 있습니다.

```bash
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}" dw-b-web
```

```text
NAME       CPU %     MEM USAGE / LIMIT
dw-b-web   0.00%     10.62MiB / 256MiB
```

nginx는 요청이 없을 때 메모리를 10MiB 정도만 씁니다. 데이터베이스나 자바 앱은 수백 MiB~수 GiB를 쓰므로, PC가 느려지면 `docker stats --no-stream`으로 범인을 먼저 찾습니다. 모니터링은 [모니터링](../part6-operations/05-monitoring)에서 더 다룹니다.

### docker top: 바깥에서 본 프로세스

`docker exec ... ps`는 컨테이너 **안에서** 본 프로세스이고, `docker top`은 Docker 엔진(호스트) **쪽에서** 본 같은 프로세스입니다.

```bash
docker top dw-b-web
```

```text
UID                 PID                 PPID                C                   STIME               TTY                 TIME                CMD
root                67456               67437               0                   02:16               ?                   00:00:00            nginx: master process nginx -g daemon off;
_rpc                67504               67456               0                   02:16               ?                   00:00:00            nginx: worker process
_rpc                67505               67456               0                   02:16               ?                   00:00:00            nginx: worker process
...
```

(worker 줄 일부를 줄였습니다.)

두 가지가 다릅니다.

1. **PID**: 안에서는 `1`이던 nginx master가 바깥에서는 `67456`입니다. 컨테이너는 자기만의 PID 번호표(PID 네임스페이스)를 가지고 있어서, 같은 프로세스가 안과 밖에서 다른 번호를 갖습니다. 이 번호는 `docker inspect`의 `State.Pid`와 같습니다.
2. **사용자 이름**: 안에서는 `nginx`이던 worker가 바깥에서는 `_rpc`로 보입니다. 프로세스는 사실 사용자 **번호(UID 101)** 로 돌고, 이름은 각자의 `/etc/passwd`에서 찾아 붙입니다. 컨테이너 안에서는 101번이 `nginx`, Docker Desktop 가상 머신에서는 101번이 `_rpc`라 이름이 달라 보이는 것입니다. 사용자 번호와 보안은 [비루트 사용자](../part7-security/02-non-root)에서 다룹니다.

```mermaid
flowchart LR
  subgraph host["Docker 엔진 쪽 (호스트)에서 보면"]
    h1["PID 67456 root<br/>nginx master"]
    h2["PID 67504 _rpc(UID 101)<br/>nginx worker"]
  end
  subgraph ctr["컨테이너 dw-b-web 안에서 보면"]
    c1["PID 1 root<br/>nginx master"]
    c2["PID 30 nginx(UID 101)<br/>nginx worker"]
  end
  h1 ---|"같은 프로세스"| c1
  h2 ---|"같은 프로세스"| c2
```

컨테이너 안의 프로세스는 "따로 떨어진 가상 머신"에서 도는 것이 아니라 **호스트의 커널 위에서 도는 평범한 프로세스**이고, 번호표와 시야만 분리되어 있다는 것을 보여 줍니다.

### docker cp: 파일 주고받기

실습 폴더에 HTML 파일을 하나 만들고 컨테이너 안으로 복사합니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/part1 && cd ~/docker-practice/part1
printf '<h1>Hanbit Cafe</h1>\n' > index.html
docker cp index.html dw-b-web:/usr/share/nginx/html/index.html
curl -s http://localhost:9310/
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\part1 | Out-Null
Set-Location C:\docker-practice\part1
Set-Content -Path index.html -Value '<h1>Hanbit Cafe</h1>' -Encoding ascii
docker cp index.html dw-b-web:/usr/share/nginx/html/index.html
curl.exe -s http://localhost:9310/
```

:::

```text
<h1>Hanbit Cafe</h1>
```

nginx 기본 환영 페이지 대신 방금 넣은 파일이 나옵니다. `docker cp <PC 경로> <컨테이너>:<컨테이너 경로>` 형식이고, 컨테이너 쪽은 이름 뒤에 콜론을 붙여 구분합니다. 반대 방향(컨테이너 → PC)은 순서만 바꿉니다.

```bash
docker cp dw-b-web:/etc/nginx/conf.d/default.conf ./default.conf
```

복사해 온 파일 앞부분입니다.

```nginx [default.conf]
server {
    listen       80;
    listen  [::]:80;
    server_name  localhost;
```

- `docker cp`는 **꺼진 컨테이너에도** 쓸 수 있습니다. 바로 죽는 컨테이너에서 설정 파일이나 오류 파일을 꺼내 볼 때 유용합니다.
- 터미널에 따라 `Successfully copied ...` 같은 진행 메시지가 나올 수 있습니다.
- `cp`로 넣은 파일도 쓰기 레이어에 있으므로 컨테이너를 지우면 사라집니다. 웹 페이지를 계속 바꾸며 개발할 때는 `cp` 대신 바인드 마운트([바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs))를 씁니다.

### 어떤 명령을 언제 쓰나

```mermaid
flowchart TD
  q["컨테이너에 문제가 있다"] --> s{"docker ps -a 의 STATUS"}
  s -->|"Exited / Restarting"| l["docker logs --tail 50<br/>마지막 출력 확인"]
  l --> i["docker inspect --format<br/>ExitCode · OOMKilled"]
  s -->|"Up 인데 이상함"| l2["docker logs -f --tail 20"]
  l2 --> e["docker exec -it ... sh<br/>안에서 설정 · 파일 확인"]
  s -->|"Up 인데 느림"| st["docker stats --no-stream<br/>docker top"]
```

컨테이너에 문제가 생기면 먼저 `docker ps -a`로 상태를 봅니다. 꺼졌거나 계속 재시작 중이면 **로그 → 종료 코드 · OOMKilled** 순서로 원인을 찾고, 켜져 있는데 동작이 이상하면 **로그를 따라가며 → exec로 안을 확인**하고, 느리면 **stats · top**으로 자원을 봅니다. 이 순서는 [트러블슈팅](../part10-master/01-troubleshooting)에서 더 넓게 다룹니다.

## 자주 하는 실수

### 1. 없는 컨테이너 이름

```text
Error response from daemon: No such container: dw-b-nope
```

- **원인**: 이름 오타이거나, `--rm`으로 실행해서 이미 지워졌습니다.
- **해결**: `docker ps -a`로 정확한 이름을 확인합니다. `--rm`으로 띄운 컨테이너는 꺼지면 로그도 함께 사라지므로, 왜 죽는지 조사할 때는 `--rm`을 빼고 실행합니다.

### 2. 템플릿 키 오타

```text
template parsing error: template: :1:8: executing "" at <.State.Statuss>: map has no entry for key "Statuss"
```

- **원인**: `--format`에 적은 경로가 JSON에 없습니다. 대소문자도 구분합니다(`.state.status`는 안 됩니다).
- **해결**: `docker inspect <이름>` 전체 출력에서 키 이름을 그대로 복사합니다.

### 3. 일시 정지 · 꺼진 컨테이너에 exec

```text
Error response from daemon: Container dw-b-life is paused, unpause the container before exec
```

- **원인**: `exec`는 켜져 있는(running) 컨테이너에만 됩니다. 꺼진 컨테이너라면 `Error response from daemon: container 63b263eb7078... is not running` 같은 오류가 납니다.
- **해결**: 일시 정지면 `docker unpause`, 꺼져 있으면 `docker start` 후 실행합니다. 켜자마자 죽는 컨테이너라면 `exec` 대신 `docker logs`와 `docker cp`로 살핍니다.

### 4. 셸이 없음

```text
OCI runtime exec failed: exec failed: unable to start container process: exec: "bash": executable file not found in $PATH: unknown
```

- **원인**: 이미지에 `bash`가 없습니다(Alpine, busybox 기반).
- **해결**: `sh`를 씁니다. 그래도 없다면 셸이 없는 최소 이미지이므로 로그 · inspect로 살핍니다.

### 5. docker logs에 아무것도 안 나옴

- **원인**: 앱이 로그를 표준 출력이 아니라 컨테이너 안의 파일에 쓰고 있습니다.
- **해결**: 당장은 `docker exec dw-b-web tail -n 50 /경로/app.log`로 파일을 봅니다. 근본적으로는 앱 설정을 바꿔 표준 출력으로 내보냅니다. 공식 nginx 이미지는 로그 파일을 `/dev/stdout`, `/dev/stderr`로 연결해 둔 좋은 예입니다.

## 직접 해 보기

### 문제 1 ⭐ 404만 골라 보기

`dw-b-web`에 없는 페이지를 몇 번 요청한 뒤, 로그에서 `404`가 들어간 줄만 골라 보세요.

:::: details 정답 보기
::: code-group

```bash [bash]
curl -s -o /dev/null http://localhost:9310/menu
docker logs dw-b-web 2>&1 | grep ' 404 '
```

```powershell [PowerShell]
curl.exe -s -o NUL http://localhost:9310/menu
docker logs dw-b-web 2>&1 | Select-String ' 404 '
```

:::

접근 로그는 표준 출력으로 나오지만, 오류 로그와 섞어서 거를 때를 대비해 `2>&1`로 합치는 습관을 들이면 좋습니다.
::::

### 문제 2 ⭐ 켜진 시각과 이미지 ID

`--format`으로 `dw-b-web`이 켜진 시각(`State.StartedAt`)과 이미지 ID(`Image`)를 한 줄에 출력하세요.

::: details 정답 보기
```bash
docker inspect --format '{{.State.StartedAt}} {{.Image}}' dw-b-web
```

`2026-12-01T02:16:46.697847978Z sha256:6769dc3a...` 같은 한 줄이 나옵니다. 시각은 UTC이고, 이미지 ID는 `docker image ls`의 `IMAGE ID`와 앞 12자리가 같습니다.
:::

### 문제 3 ⭐⭐ 안과 밖의 PID 비교

`docker inspect`의 `State.Pid` 값과 `docker top`의 master 프로세스 PID가 같은지, 그리고 컨테이너 안(`docker exec ... ps`)에서는 몇 번인지 확인하세요.

::: details 정답 보기
```bash
docker inspect --format '{{.State.Pid}}' dw-b-web
docker top dw-b-web
docker exec dw-b-web ps
```

`State.Pid`와 `docker top`의 `nginx: master process` 줄 PID가 같고(이 위키에서는 67456), 컨테이너 안에서는 `1`입니다. 같은 프로세스를 다른 PID 번호표로 본 것입니다.
:::

### 문제 4 ⭐⭐ 설정 파일 꺼내 고쳐 넣기

`docker cp`로 `/etc/nginx/conf.d/default.conf`를 꺼내 `server_name  localhost;`를 `server_name  hanbit.local;`로 고친 뒤 다시 넣고, nginx가 설정을 다시 읽게 하세요. 설정 문법 검사도 해 봅니다.

::: details 정답 보기
```bash
docker cp dw-b-web:/etc/nginx/conf.d/default.conf ./default.conf
# 편집기로 server_name 줄을 고친 뒤
docker cp ./default.conf dw-b-web:/etc/nginx/conf.d/default.conf
docker exec dw-b-web nginx -t
docker exec dw-b-web nginx -s reload
docker exec dw-b-web grep server_name /etc/nginx/conf.d/default.conf
```

`nginx -t`가 `syntax is ok`, `test is successful`을 출력하면 문법이 맞습니다. `nginx -s reload`는 컨테이너를 다시 시작하지 않고 설정만 다시 읽게 합니다(`docker restart dw-b-web`도 됩니다). 이 변경은 쓰기 레이어에 있으므로 컨테이너를 지우면 사라집니다.
:::

### 문제 5 ⭐⭐⭐ 죽은 컨테이너 부검하기

다음 컨테이너는 실행하자마자 꺼집니다. **컨테이너를 지우지 말고** 로그, 종료 코드, 마지막 출력을 근거로 왜 꺼졌는지 설명하세요.

```bash
docker run -d --name dw-b-crash alpine:3.20 sh -c 'echo "DB 연결 시도"; echo "연결 실패: 설정 없음" >&2; exit 2'
```

::: details 정답 보기
```bash
docker ps -a --filter name=dw-b-crash
docker logs dw-b-crash
docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.FinishedAt}}' dw-b-crash
docker rm dw-b-crash
```

`STATUS`는 `Exited (2)`, 로그에는 `DB 연결 시도`(stdout)와 `연결 실패: 설정 없음`(stderr)이 모두 나옵니다. `ExitCode`는 `2`, `OOMKilled`는 `false`이므로 메모리 문제가 아니라 **앱이 스스로 오류 코드 2로 끝난 것**입니다. 실제 앱이라면 로그의 마지막 오류 줄이 고칠 곳(여기서는 설정)을 알려 줍니다. `--rm`을 붙였다면 이 모든 증거가 사라졌을 것입니다.
:::

## 확인 퀴즈

1. `docker logs`가 보여 주는 것은 컨테이너 안의 무엇인가요?
2. `docker logs -f`를 Ctrl + C로 멈추면 컨테이너도 멈추나요?
3. `docker run -it alpine:3.20 sh`에서 `exit`하면 컨테이너가 끝나지만, `docker exec -it dw-b-web sh`에서 `exit`하면 컨테이너가 계속 도는 이유는?
4. 137로 끝난 컨테이너가 메모리 부족 때문인지 확인하려면 `inspect`의 어느 값을 보나요?
5. `docker exec`로 컨테이너 안의 설정을 고쳤습니다. 이 변경은 언제 사라지나요?

::: details 정답 보기
1. 주 프로세스의 표준 출력(stdout)과 표준 오류(stderr)입니다. 컨테이너 안의 로그 파일이 아닙니다.
2. 멈추지 않습니다. `docker logs` 명령만 끝납니다.
3. `run -it ... sh`에서는 셸이 주 프로세스(PID 1)라 셸이 끝나면 컨테이너가 끝나고, `exec`로 띄운 셸은 추가 프로세스일 뿐 PID 1(nginx)은 그대로이기 때문입니다.
4. `State.OOMKilled`입니다. `true`면 메모리 부족으로 강제 종료된 것입니다.
5. 컨테이너를 지우고(`docker rm`) 다시 만들 때 사라집니다. `stop`/`start`, `restart`로는 사라지지 않습니다.
:::

## 정리

- `docker logs`는 주 프로세스의 stdout · stderr를 보여 줍니다. `--tail`, `-f`, `-t`, `--since`를 함께 씁니다. 꺼진 컨테이너의 로그도 볼 수 있습니다.
- `docker exec`는 켜진 컨테이너 안에서 프로세스를 하나 더 실행합니다. `exec -it ... sh`로 들어가 진단하되, 고친 것은 임시라는 것을 기억합니다.
- `docker inspect`는 모든 설정 · 상태를 JSON으로 보여 주고, `--format`과 템플릿으로 필요한 값만 뽑습니다. 출력에 비밀번호가 보일 수 있으니 공유할 때 가립니다.
- `docker stats --no-stream`은 CPU · 메모리를, `docker top`은 호스트 쪽 PID로 본 프로세스를 보여 줍니다.
- `docker cp`는 켜졌든 꺼졌든 컨테이너와 PC 사이에 파일을 복사합니다.

실습한 컨테이너는 다음 레슨에서 같은 포트를 다시 쓰므로 지워 둡니다.

```bash
docker rm -f dw-b-web
```

## 다음 단계

이번 레슨에서 `-p 127.0.0.1:9310:80`을 설명 없이 썼습니다. 다음 레슨에서 포트 매핑이 정확히 무엇인지, 그리고 컨테이너에 설정을 넘기는 환경 변수를 배웁니다. [포트 매핑과 환경 변수](./04-ports-env)로 넘어갑니다.
