---
title: 비루트 사용자와 권한 줄이기
---

# 비루트 사용자와 권한 줄이기

<LessonMeta level="고급" :minutes="45" prev="컨테이너는 호스트 커널을 공유하고, 기본 root와 capability 14개, --privileged·docker.sock의 위험을 확인했습니다." />

## 이번에 배울 것

- Dockerfile의 `USER`로 앱을 비루트 사용자로 실행하기, `id`로 확인하기
- `docker run --user`로 실행할 때 사용자 바꾸기
- 비루트로 바꾸면 생기는 **파일 권한 문제**와 고치는 법(`COPY --chown`, 볼륨 폴더 소유자)
- `--cap-drop ALL`과 `--cap-add`로 capability를 필요한 것만 남기기
- `--read-only`와 `--tmpfs`로 컨테이너 파일 시스템을 읽기 전용으로 만들기
- `--security-opt no-new-privileges`로 실행 중 권한 상승 막기
- 위 옵션을 Compose 파일에 옮기기

## 먼저 알아 둘 것

- [컨테이너 보안의 기본](./01-security-basics)에서 본 root(`uid=0`)와 capability 14개.
- [Dockerfile 명령어 자세히](../part2-dockerfile/02-instructions)의 `USER`, `COPY`, `WORKDIR`.
- [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs)의 tmpfs(메모리에만 있는 임시 파일 시스템).
- 실습 폴더를 만듭니다.

::: code-group

```bash [bash]
mkdir -p ~/docker-practice/security/nonroot
cd ~/docker-practice/security/nonroot
```

```powershell [PowerShell]
New-Item -ItemType Directory -Force C:\docker-practice\security\nonroot
cd C:\docker-practice\security\nonroot
```

:::

## 비유로 이해하기

한빛 카페에 아르바이트생이 새로 왔습니다. 첫날부터 **금고 열쇠, 사무실 열쇠, 창고 열쇠를 모두** 줄 필요는 없습니다. 계산대 열쇠 하나면 일을 합니다.

- **비루트 사용자(`USER`)** = 사장(root)이 아니라 아르바이트생 이름으로 일하게 하기
- **capability 줄이기(`--cap-drop`)** = 열쇠 꾸러미에서 쓰지 않는 열쇠 빼기
- **읽기 전용 파일 시스템(`--read-only`)** = 가게 벽에 붙은 메뉴판은 아무도 고치지 못하게 코팅하고, 메모는 정해진 메모지(`/tmp` tmpfs)에만 쓰기
- **no-new-privileges** = 근무 중에 "사장님 열쇠 좀 잠깐 빌려 주세요"를 아예 금지하기

아르바이트생이 나쁜 마음을 먹거나 열쇠를 잃어버려도(앱이 뚫려도), 잃는 것은 계산대 하나로 끝납니다.

## 개념 설명

### 권한을 줄이는 네 단계

```mermaid
flowchart LR
  a["기본 실행<br/>root · capability 14개<br/>쓰기 가능"] -->|"USER"| b["비루트 사용자"]
  b -->|"--cap-drop ALL"| c["capability 0개<br/>필요한 것만 --cap-add"]
  c -->|"--read-only + --tmpfs"| d["쓰기는 /tmp 등<br/>정해진 곳만"]
  d -->|"no-new-privileges"| e["실행 중 권한 상승 차단"]
```

왼쪽의 기본 실행에서 시작해 오른쪽으로 갈수록 권한이 줄어듭니다. 한 번에 모두 적용하면 앱이 왜 안 뜨는지 찾기 어려우므로, 한 단계씩 적용하고 확인하는 것을 권합니다.

### `USER`: 이미지에 비루트 사용자 만들기

`C:\docker-practice\security\nonroot`에 두 파일을 만듭니다.

```bash [hello.sh]
echo "한빛 카페 앱 시작: $(id)"
```

```dockerfile [Dockerfile]
FROM alpine:3.20
# 앱 전용 그룹·사용자를 만든다(-S: 시스템 계정, 로그인 셸 없음)
RUN addgroup -S -g 10001 cafe && adduser -S -u 10001 -G cafe cafe
WORKDIR /app
COPY --chown=cafe:cafe hello.sh .
USER cafe
CMD ["sh", "/app/hello.sh"]
```

- `addgroup -S -g 10001 cafe`: `cafe` 그룹을 만들고 번호(gid)를 10001로 정합니다.
- `adduser -S -u 10001 -G cafe cafe`: `cafe` 사용자를 만들고 번호(uid)를 10001로 정합니다. `-S`는 비밀번호·로그인 셸이 없는 시스템 계정입니다.
- `COPY --chown=cafe:cafe`: 복사한 파일의 소유자를 `cafe`로 합니다. 이 옵션이 없으면 root 소유로 복사됩니다.
- `USER cafe`: **이 줄 다음의 `RUN`과 컨테이너 실행**이 모두 `cafe` 사용자로 진행됩니다. 그래서 패키지 설치처럼 root가 필요한 일은 `USER`보다 위에 둡니다.

::: tip uid를 숫자로 고정하는 이유
uid를 정하지 않으면 배포판마다 다른 번호가 붙습니다. 숫자로 고정하면 볼륨 권한을 맞추거나 Kubernetes의 `runAsUser`로 검사할 때 편합니다. 10000 이상을 쓰면 호스트의 일반 사용자(보통 1000번대)와 겹칠 일이 적습니다. `USER cafe` 대신 `USER 10001:10001`처럼 숫자로 써 두면, 이미지 안에 `/etc/passwd`가 없는 distroless 이미지에서도 동작합니다.
:::

빌드하고 실행합니다.

```bash
docker build -t dw-f-nonroot:1.0 .
docker run --rm dw-f-nonroot:1.0
```

```text
한빛 카페 앱 시작: uid=10001(cafe) gid=10001(cafe) groups=10001(cafe)
```

`uid=10001(cafe)`로 실행되었습니다. 앞 레슨의 `uid=0(root)`와 비교합니다.

이미지에 적힌 사용자는 `docker inspect`로 확인합니다.

```bash
docker inspect --format '{{.Config.User}}' dw-f-nonroot:1.0
```

```text
cafe
```

값이 비어 있으면 root로 실행되는 이미지입니다. 남이 만든 이미지를 쓸 때 이 값을 먼저 봅니다.

### 비루트가 막아 주는 것

같은 이미지에서 시스템 파일을 건드리거나 패키지를 설치해 봅니다.

```bash
docker run --rm dw-f-nonroot:1.0 sh -c 'touch /etc/hacked; apk add curl'
```

```text
touch: /etc/hacked: Permission denied
ERROR: Unable to lock database: Permission denied
ERROR: Failed to open apk database: Permission denied
```

앱이 뚫려 공격자가 이 컨테이너에서 명령을 실행하게 되더라도 `/etc`를 고치거나 도구를 설치할 수 없습니다. 탈출 취약점이 있어도 호스트에서 uid 10001(권한 없는 사용자)에 그칩니다.

### `--user`: 실행할 때 사용자 바꾸기

이미지를 고치지 않고 실행할 때 사용자를 정할 수도 있습니다.

```bash
docker run --rm --user 1000:1000 alpine:3.20 id
```

```text
uid=1000 gid=1000 groups=1000
```

이름 없이 번호만 나옵니다. 이미지의 `/etc/passwd`에 1000번 사용자가 없기 때문입니다. 없는 번호여도 실행은 됩니다. 다만 홈 폴더가 없고, 쓸 수 있는 폴더도 거의 없습니다.

```bash
docker run --rm --user 1000:1000 alpine:3.20 sh -c 'echo hi > /hi.txt'
```

```text
sh: can't create /hi.txt: Permission denied
```

`--user`는 "이 이미지를 비루트로도 돌릴 수 있나" 시험해 볼 때 유용합니다. 운영에서는 이미지에 `USER`를 넣어 두는 것이 기본이고, `--user`는 덮어쓰기 용도입니다.

### 비루트의 대가: 파일 권한 문제

비루트로 바꾸면 가장 먼저 만나는 문제는 **볼륨에 쓸 수 없다**는 것입니다. 새 볼륨을 붙여 봅니다.

```bash
docker run --rm -v dw-f-data:/data dw-f-nonroot:1.0 sh -c 'ls -ld /data; echo hi > /data/a.txt'
```

```text
drwxr-xr-x    2 root     root          4096 Dec  1 02:41 /data
sh: can't create /data/a.txt: Permission denied
```

이미지에 `/data` 폴더가 없으니 Docker가 마운트 지점을 root 소유로 만들었고, `cafe` 사용자는 쓸 수 없습니다.

**해결: 이미지 안에 폴더를 미리 만들고 소유자를 정해 둡니다.** 이름 있는 볼륨은 처음 붙일 때 비어 있으면, 이미지의 해당 폴더 내용과 **소유자·권한을 복사해 옵니다.**

```dockerfile [Dockerfile]
FROM alpine:3.20
# 앱 전용 그룹·사용자를 만든다(-S: 시스템 계정, 로그인 셸 없음)
RUN addgroup -S -g 10001 cafe && adduser -S -u 10001 -G cafe cafe
# 볼륨으로 쓸 폴더를 미리 만들어 cafe 소유로 둔다(빈 볼륨은 이 소유자를 물려받음)
RUN mkdir /data && chown cafe:cafe /data
WORKDIR /app
COPY --chown=cafe:cafe hello.sh .
USER cafe
CMD ["sh", "/app/hello.sh"]
```

```bash
docker build -t dw-f-nonroot:1.1 .
docker run --rm -v dw-f-data2:/data dw-f-nonroot:1.1 sh -c 'ls -ld /data; echo hi > /data/a.txt && echo saved'
```

```text
drwxr-xr-x    2 cafe     cafe          4096 Dec  1 02:42 /data
saved
```

이번에는 `/data`가 `cafe` 소유로 만들어져 저장되었습니다.

```mermaid
flowchart TD
  q{"볼륨에 쓸 수 없다<br/>Permission denied"} --> t{"어떤 마운트?"}
  t -->|"새 이름 있는 볼륨"| v["이미지에 폴더를 만들고<br/>chown 해 두기"]
  t -->|"이미 root 소유로 만든 볼륨"| o["root로 한 번 chown 하는<br/>초기화 컨테이너 실행"]
  t -->|"바인드 마운트(호스트 폴더)"| b["호스트 폴더 소유자를<br/>컨테이너 uid와 맞추거나<br/>--user로 호스트 uid 지정"]
```

볼륨 권한 문제는 마운트 종류에 따라 해결법이 다릅니다. 새 이름 있는 볼륨은 이미지 안의 폴더 소유자를 물려받으므로 Dockerfile에서 `chown`해 두면 됩니다. 이미 root 소유로 만들어진 볼륨은 물려받기가 일어나지 않으므로 `docker run --rm -v 볼륨:/data alpine:3.20 chown -R 10001:10001 /data`처럼 root로 한 번 소유자를 바꿉니다. 바인드 마운트는 호스트 폴더의 권한이 그대로 보이므로 호스트 쪽 소유자를 맞춥니다(Docker Desktop의 Windows 폴더 바인드 마운트는 권한이 다르게 보일 수 있습니다).

::: danger 볼륨 지우기
실습 볼륨은 다 쓰면 지웁니다. `docker volume rm`은 데이터를 되돌릴 수 없게 지웁니다.

```bash
docker volume rm dw-f-data dw-f-data2
```

:::

### `--cap-drop ALL`과 `--cap-add`

비루트 사용자는 capability를 거의 쓰지 못하지만, root로 돌아야 하는 이미지(공식 nginx 등)도 많습니다. 그럴 때 capability를 줄입니다. 먼저 전부 뺍니다.

```bash
docker run --rm --cap-drop ALL alpine:3.20 chown nobody /etc/hostname
```

```text
chown: /etc/hostname: Operation not permitted
```

root인데도 파일 소유자를 바꾸지 못합니다. `CAP_CHOWN`이 빠졌기 때문입니다. 그 하나만 돌려줍니다.

```bash
docker run --rm --cap-drop ALL --cap-add CHOWN alpine:3.20 sh -c 'chown nobody /etc/motd && echo ok'
```

```text
ok
```

실제 이미지로 해 봅니다. 공식 nginx를 capability 없이 띄우면 시작하자마자 죽습니다.

```bash
docker run -d --name dw-f-ngx --cap-drop ALL nginx:1.27-alpine
docker logs dw-f-ngx
```

```text
2026/12/01 02:41:55 [emerg] 1#1: chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)
nginx: [emerg] chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)
```

로그가 "무엇을 하다가 막혔는지"를 알려 줍니다. nginx 마스터는 시작할 때 캐시 폴더 소유자를 바꾸고(`CHOWN`), 워커를 `nginx` 사용자로 바꾸고(`SETUID`, `SETGID`), 80번 포트를 엽니다(`NET_BIND_SERVICE`). 이 네 개만 돌려줍니다.

```bash
docker rm -f dw-f-ngx
docker run -d --name dw-f-ngx --cap-drop ALL --cap-add CHOWN --cap-add SETUID --cap-add SETGID --cap-add NET_BIND_SERVICE -p 127.0.0.1:9360:80 nginx:1.27-alpine
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9360
```

```text
200
```

기본 14개에서 4개로 줄였는데 잘 동작합니다. 나머지 10개(`NET_RAW`, `MKNOD`, `KILL`, `DAC_OVERRIDE` 등)는 공격자에게만 쓸모 있습니다.

::: tip PowerShell에서 curl
Windows PowerShell 5.1에서 `curl`은 `Invoke-WebRequest`의 별칭입니다. 위 옵션을 그대로 쓰려면 `curl.exe`로 부릅니다.
:::

::: danger
다 쓴 컨테이너를 지웁니다. `docker rm -f dw-f-ngx`
:::

| 자주 돌려주는 capability | 언제 필요한가 |
|---|---|
| `NET_BIND_SERVICE` | 전통적으로 1024 미만 포트(80, 443)를 열 때 필요한 권한. 아래 팁처럼 Docker 20.10부터는 기본 bridge 네트워크에서 없어도 열리지만, `--network host`나 다른 런타임을 생각해 nginx처럼 낮은 포트를 여는 이미지에는 남겨 두는 편이 안전함 |
| `CHOWN` | 시작할 때 파일 소유자를 바꾸는 이미지(nginx, postgres 등) |
| `SETUID`, `SETGID` | root로 시작해 다른 사용자로 내려가는 이미지 |
| `DAC_OVERRIDE` | root가 다른 사용자 소유 파일을 권한 무시하고 읽고 쓸 때. 가능하면 소유자를 고쳐서 없앰 |

**처음부터 비루트 + 높은 포트**로 만든 이미지는 `--cap-drop ALL`만으로 잘 돕니다. Part 8의 Node.js 이미지가 그 예입니다.

### `--read-only`와 `--tmpfs`

공격자가 컨테이너에 들어오면 가장 먼저 하는 일은 도구를 내려받거나 설정 파일을 고치는 것입니다. 컨테이너의 파일 시스템을 읽기 전용으로 만들면 이것이 막힙니다.

```bash
docker run --rm --read-only alpine:3.20 sh -c 'touch /x; touch /tmp/x'
```

```text
touch: /x: Read-only file system
touch: /tmp/x: Read-only file system
```

`/tmp`까지 막혔습니다. 대부분의 앱은 임시 파일을 쓰므로, 쓰기가 필요한 곳만 tmpfs(메모리 기반 임시 파일 시스템)로 열어 줍니다.

```bash
docker run --rm --read-only --tmpfs /tmp:size=16m alpine:3.20 sh -c 'touch /tmp/x && echo tmp-ok; df -h /tmp | tail -1'
```

```text
tmp-ok
tmpfs                    16.0M         0     16.0M   0% /tmp
```

`size=16m`으로 크기를 제한했습니다. tmpfs는 메모리를 쓰므로 크기를 정해 두지 않으면 컨테이너 메모리 한도까지 커질 수 있습니다. 컨테이너가 멈추면 내용은 사라집니다.

```mermaid
flowchart LR
  subgraph ctr["--read-only 컨테이너"]
    root["/ (이미지 레이어)<br/>읽기 전용"]
    tmp["/tmp<br/>tmpfs 16MB"]
    data["/data<br/>볼륨"]
  end
  app["앱 프로세스"] -->|"읽기만"| root
  app -->|"임시 파일"| tmp
  app -->|"남겨야 할 데이터"| data
```

읽기 전용 컨테이너에서 앱은 이미지 레이어를 읽기만 합니다. 임시 파일은 tmpfs(`/tmp`)에, 남겨야 할 데이터는 볼륨(`/data`)에 씁니다. 쓰는 곳이 이렇게 정해지면, 이상한 위치에 파일이 생기는 일 자체가 불가능해집니다.

nginx라면 캐시와 PID 파일 위치를 tmpfs로 열어 줘야 합니다(`/var/cache/nginx`, `/var/run`). 어느 폴더가 필요한지는 `--read-only`로 띄워 보고 로그의 `Read-only file system` 경로를 하나씩 보며 찾습니다.

### `no-new-privileges`

Linux에는 실행하면 파일 소유자의 권한으로 도는 setuid 프로그램(예: `su`, `passwd`)이 있습니다. 비루트 사용자라도 이런 프로그램을 이용해 권한을 높일 수 있습니다. `no-new-privileges`는 컨테이너 프로세스가 **실행 중에 새 권한을 얻는 것을 커널 수준에서 막습니다.**

```bash
docker run --rm --security-opt no-new-privileges alpine:3.20 grep NoNewPrivs /proc/self/status
```

```text
NoNewPrivs:	1
```

앞 레슨에서는 `0`이었습니다. `1`이면 setuid 비트가 붙은 프로그램을 실행해도 권한이 올라가지 않습니다. 앱 동작에는 거의 영향이 없으므로 기본으로 붙여 두기 좋은 옵션입니다. 엔진 설정(`daemon.json`의 `"no-new-privileges": true`)으로 모든 컨테이너에 기본 적용할 수도 있습니다(이 위키 환경에서는 엔진 설정을 바꾸지 않았습니다).

### Compose로 옮기기

지금까지의 옵션을 compose.yaml로 쓰면 다음과 같습니다.

```yaml [compose.yaml]
name: dw-f-hardened
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "127.0.0.1:9360:80"
    cap_drop:
      - ALL
    cap_add:
      - CHOWN
      - SETUID
      - SETGID
      - NET_BIND_SERVICE
    read_only: true
    tmpfs:
      - /var/cache/nginx:size=32m
      - /var/run:size=1m
      - /tmp:size=16m
    security_opt:
      - no-new-privileges:true
    mem_limit: 256m
  app:
    image: dw-f-nonroot:1.1
    user: "10001:10001"
    cap_drop:
      - ALL
    read_only: true
    tmpfs:
      - /tmp:size=16m
    security_opt:
      - no-new-privileges:true
```

| `docker run` 옵션 | Compose 키 |
|---|---|
| `--user` | `user:` |
| `--cap-drop` / `--cap-add` | `cap_drop:` / `cap_add:` |
| `--read-only` | `read_only: true` |
| `--tmpfs` | `tmpfs:` |
| `--security-opt` | `security_opt:` |

Compose v2에서는 `version:` 키를 쓰지 않습니다. 위 파일의 `web` 서비스와 같은 옵션 조합은 위에서 `docker run`으로 하나씩 확인했습니다.

## 자주 하는 실수

### 1. `USER`를 너무 위에 둬서 빌드가 실패

```text
ERROR: Unable to lock database: Permission denied
ERROR: Failed to open apk database: Permission denied
```

- **원인**: `USER cafe` 뒤에 `RUN apk add ...`를 썼습니다. `USER` 다음의 `RUN`은 그 사용자로 실행되므로 패키지를 설치할 수 없습니다.
- **해결**: 패키지 설치·폴더 생성·`chown`처럼 root가 필요한 `RUN`을 모두 끝낸 뒤 맨 마지막 쪽에 `USER`를 둡니다.

### 2. 비루트로 바꿨더니 볼륨에 쓰지 못함

```text
sh: can't create /data/a.txt: Permission denied
```

- **원인**: 마운트 지점(`/data`)이 root 소유입니다.
- **해결**: 이미지에서 `mkdir /data && chown cafe:cafe /data`를 해 두면 새 볼륨이 소유자를 물려받습니다. 이미 만든 볼륨은 root 컨테이너로 한 번 `chown -R 10001:10001 /data`를 합니다.

### 3. `--cap-drop ALL`을 붙였더니 nginx가 바로 죽음

```text
nginx: [emerg] chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)
```

- **원인**: 공식 nginx 이미지는 root로 시작해 `chown`·사용자 전환·80번 포트 바인딩을 합니다.
- **해결**: `--cap-add CHOWN --cap-add SETUID --cap-add SETGID --cap-add NET_BIND_SERVICE`로 필요한 것만 돌려주거나, 비루트용 이미지(`nginxinc/nginx-unprivileged`, 8080 포트)를 씁니다.

### 4. `--read-only`로 바꿨더니 앱이 임시 파일을 못 씀

```text
touch: /tmp/x: Read-only file system
```

- **원인**: `--read-only`는 `/tmp`까지 읽기 전용으로 만듭니다.
- **해결**: `--tmpfs /tmp:size=16m`처럼 쓰기가 필요한 경로만 tmpfs로 엽니다. 남겨야 하는 데이터는 볼륨으로 둡니다.

### 5. "비루트는 80번 포트를 못 연다"고 생각해 권한을 더 줌

```bash
docker run --rm alpine:3.20 cat /proc/sys/net/ipv4/ip_unprivileged_port_start
```

```text
0
```

- **원인**: Linux에서 1024 미만 포트는 원래 `NET_BIND_SERVICE` 권한이 필요합니다. 그런데 Docker 20.10부터는 컨테이너의 네트워크 네임스페이스에 `net.ipv4.ip_unprivileged_port_start=0`을 설정해, 기본 bridge 네트워크에서는 **비루트 사용자도 80번 포트를 열 수 있습니다.** 이 위키 환경에서도 Part 8의 Node.js 이미지를 `node` 사용자로 `PORT=80`에 띄웠을 때 정상으로 떴습니다. 반면 `--network host`로 띄우면 호스트의 설정을 따르므로 `listen EACCES: permission denied` 같은 오류가 날 수 있습니다.
- **해결**: 어느 환경에서도 문제없도록 컨테이너 안에서는 8080·3000 같은 높은 포트를 쓰고, `-p 80:8080`으로 바깥 포트만 80번에 연결하는 것을 기본으로 합니다. 그러면 `NET_BIND_SERVICE`를 줄 필요가 없어집니다.

## 직접 해 보기

### 문제 1 ⭐ 이미지의 사용자 확인

`nginx:1.27-alpine`, `alpine:3.20`, `dw-f-nonroot:1.0` 세 이미지의 `Config.User` 값을 확인해 보세요. 어느 이미지가 root로 실행되나요?

::: details 정답 보기

```bash
docker inspect --format '{{.Config.User}}' nginx:1.27-alpine
docker inspect --format '{{.Config.User}}' alpine:3.20
docker inspect --format '{{.Config.User}}' dw-f-nonroot:1.0
```

앞의 두 개는 빈 값(root로 실행), 마지막은 `cafe`입니다. nginx는 마스터가 root로 시작하고 워커만 `nginx` 사용자로 돕니다.
:::

### 문제 2 ⭐ 읽기 전용 + tmpfs

`alpine:3.20`을 읽기 전용으로 띄우되 `/tmp`에만 8MB tmpfs를 열고, `/tmp/memo.txt`에 "한빛 카페"를 쓴 뒤 읽어 보세요.

::: details 정답 보기

```bash
docker run --rm --read-only --tmpfs /tmp:size=8m alpine:3.20 sh -c 'echo "한빛 카페" > /tmp/memo.txt && cat /tmp/memo.txt'
```

```text
한빛 카페
```
:::

### 문제 3 ⭐⭐ 비루트 이미지 만들기

`alpine:3.20`을 바탕으로 uid·gid가 20001인 `market` 사용자로 실행되고, `/app/data` 폴더에 쓸 수 있는 `dw-f-market:1.0` 이미지를 만드세요. 실행하면 `id`를 출력하고 `/app/data/ok.txt`를 만들어야 합니다.

::: details 정답 보기

```dockerfile [Dockerfile]
FROM alpine:3.20
RUN addgroup -S -g 20001 market && adduser -S -u 20001 -G market market \
 && mkdir -p /app/data && chown -R market:market /app/data
WORKDIR /app
USER 20001:20001
CMD ["sh", "-c", "id && touch /app/data/ok.txt && ls -l /app/data"]
```

```bash
docker build -t dw-f-market:1.0 .
docker run --rm dw-f-market:1.0
```

`uid=20001(market)`과 `ok.txt`가 `market` 소유로 보이면 성공입니다. 다 쓰면 `docker rmi dw-f-market:1.0`으로 지웁니다.
:::

### 문제 4 ⭐⭐ 최소 capability 찾기

`--cap-drop ALL`을 붙인 상태에서 `alpine:3.20`으로 `chown nobody /etc/motd`와 `chmod 600 /etc/shadow`를 함께 성공시키려면 어떤 capability가 필요할까요? 직접 실행하며 찾아 보세요.

::: details 정답 보기

`chown`에는 `CHOWN`이 필요합니다. `/etc/shadow`는 root 소유이므로 root인 컨테이너에서는 `chmod`에 추가 권한이 필요하지 않습니다. 하나씩 빼 보며 확인합니다.

```bash
docker run --rm --cap-drop ALL --cap-add CHOWN alpine:3.20 sh -c 'chown nobody /etc/motd && chmod 600 /etc/shadow && echo ok'
```

만약 `chown nobody /etc/motd` 다음에 그 파일을 `chmod`하려 하면(이제 nobody 소유), 소유자가 아니므로 `FOWNER`가 더 필요합니다. 이처럼 "누가 소유한 파일인가"에 따라 필요한 capability가 달라집니다.
:::

### 문제 5 ⭐⭐⭐ 단단한 nginx

`nginx:1.27-alpine`을 다음 조건을 모두 만족하게 띄우고 `localhost:9361`에서 200 응답을 받아 보세요. 조건: capability 4개만, 읽기 전용 루트 파일 시스템, no-new-privileges, 메모리 256MB. 필요한 tmpfs 경로는 로그를 보며 찾습니다.

::: details 정답 보기

```bash
docker run -d --name dw-f-ngx2 --memory 256m \
  --cap-drop ALL --cap-add CHOWN --cap-add SETUID --cap-add SETGID --cap-add NET_BIND_SERVICE \
  --read-only --tmpfs /var/cache/nginx:size=32m --tmpfs /var/run:size=1m --tmpfs /tmp:size=16m \
  --security-opt no-new-privileges -p 127.0.0.1:9361:80 nginx:1.27-alpine
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9361
docker rm -f dw-f-ngx2
```

PowerShell에서는 줄 끝 `\` 대신 백틱(`` ` ``)을 쓰거나 한 줄로 씁니다. `/var/cache/nginx`나 `/var/run`을 빠뜨리면 `docker logs`에 `Read-only file system`과 함께 그 경로가 나옵니다. 공식 nginx 이미지의 시작 스크립트가 설정 파일을 고치려다 경고를 남길 수 있는데, 경고만 있고 응답이 200이면 성공입니다.
:::

## 확인 퀴즈

1. `USER` 다음에 `RUN apk add`를 쓰면 왜 실패하나요?
2. 새 이름 있는 볼륨을 비루트 컨테이너가 쓸 수 있게 하려면 Dockerfile에서 무엇을 해 두나요?
3. `--cap-drop ALL --cap-add NET_BIND_SERVICE`의 뜻을 한 문장으로 말해 보세요.
4. `--read-only`를 쓸 때 `--tmpfs`에 `size=`를 붙이는 이유는?
5. `NoNewPrivs: 1`은 무엇을 막나요?

::: details 정답 보기

1. `USER` 다음의 `RUN`은 그 비루트 사용자로 실행되어 패키지 데이터베이스에 쓸 권한이 없기 때문입니다.
2. 마운트할 폴더를 미리 만들고 앱 사용자 소유로 `chown`해 둡니다. 빈 볼륨은 처음 붙을 때 그 소유자·권한을 물려받습니다.
3. 모든 capability를 빼고 1024 미만 포트를 여는 권한 하나만 돌려준다는 뜻입니다(Docker 20.10 이후 기본 bridge 네트워크에서는 이 권한 없이도 낮은 포트가 열리지만, host 네트워크 등에서는 필요합니다).
4. tmpfs는 메모리를 쓰므로, 크기를 정하지 않으면 컨테이너 메모리 한도까지 커질 수 있기 때문입니다.
5. setuid 프로그램 등을 통해 실행 중에 프로세스가 새 권한을 얻는 것(권한 상승)을 막습니다.
:::

## 정리

- Dockerfile 마지막 쪽에 `USER`(가능하면 숫자 uid)를 넣어 비루트로 실행하고, `docker inspect`의 `Config.User`로 확인합니다.
- 비루트로 바꾸면 `COPY --chown`과 볼륨 폴더 `chown`으로 파일 권한을 맞춥니다.
- `--cap-drop ALL` 후 로그를 보며 필요한 capability만 `--cap-add`로 돌려줍니다.
- `--read-only` + 크기를 정한 `--tmpfs`로 쓰기 위치를 정해 두고, 남길 데이터는 볼륨에 둡니다.
- `--security-opt no-new-privileges`는 부작용이 거의 없으니 기본으로 붙입니다. 모두 Compose 키로 옮길 수 있습니다.

## 다음 단계

[시크릿 관리: 이미지에 넣지 않기](./03-secrets)에서 비밀번호·API 키가 이미지와 메타데이터에 어떻게 새는지 확인하고, 새지 않게 넘기는 법을 배웁니다.
