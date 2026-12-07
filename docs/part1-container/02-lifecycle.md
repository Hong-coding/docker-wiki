---
title: '컨테이너 수명 주기: run · ps · stop · start · rm'
---

# 컨테이너 수명 주기: run · ps · stop · start · rm

<LessonMeta level="입문" :minutes="45" prev="이미지는 읽기 전용 레이어를 쌓은 것이고, 컨테이너는 그 위에 쓰기 레이어를 얹은 것임을 실험으로 확인했습니다." />

## 이번에 배울 것

- 컨테이너가 거치는 상태: **created · running · paused · exited** (그리고 restarting · removing · dead)
- 상태를 바꾸는 명령: `docker create` · `run` · `start` · `pause` · `unpause` · `stop` · `kill` · `restart` · `rm`
- `docker run`의 자주 쓰는 옵션: `-d`, `-it`, `--name`, `--rm`
- `docker ps`와 `docker ps -a`의 차이, 필터로 내 컨테이너만 보기
- `docker stop`과 `docker kill`의 차이(신호, 10초 유예)
- **종료 코드(exit code)** 읽는 법: 0 · 1 · 126 · 127 · 137 · 143
- 자주 만나는 오류: 이름 충돌, 실행 중인 컨테이너 지우기, 일시 정지 중 exec

## 먼저 알아 둘 것

- [이미지와 컨테이너](./01-image-and-container)에서 본 "컨테이너 = 이미지 + 쓰기 레이어" 그림을 기억해 둡니다. 이 레슨의 `stop`/`start`는 쓰기 레이어를 남기고, `rm`은 쓰기 레이어를 지웁니다.
- **프로세스(process)** 는 실행 중인 프로그램 하나를 뜻합니다. 컨테이너 안에는 **주 프로세스(PID 1)** 가 하나 있고, 이 프로세스가 끝나면 컨테이너도 끝납니다. 이 레슨에서 가장 중요한 한 문장입니다.
- **신호(signal)** 는 운영체제가 프로세스에 보내는 짧은 알림입니다. `SIGTERM`(이제 정리하고 끝내 주세요), `SIGKILL`(지금 바로 강제 종료), `SIGQUIT`(nginx에서는 "하던 요청을 마무리하고 끝내기") 정도만 알면 충분합니다.

## 비유로 이해하기

컨테이너의 수명 주기는 **카페 직원의 근무**와 비슷합니다.

- `docker create`는 **직원 채용**입니다. 이름표(컨테이너 이름)와 사물함(쓰기 레이어)은 받았지만 아직 출근하지 않았습니다(created).
- `docker start`는 **출근**입니다. 일을 시작합니다(running).
- `docker pause`는 **"잠깐 멈춰!"** 입니다. 하던 동작 그대로 얼어붙습니다. 손님(요청)이 와도 응대하지 않지만, 풀어 주면 그 자리에서 이어서 합니다(paused).
- `docker stop`은 **"정리하고 퇴근하세요"** 입니다. 직원은 하던 일을 마무리하고 나갑니다. 10초 안에 안 나가면 경비원이 끌어냅니다(exited).
- `docker kill`은 **즉시 끌어내기**입니다. 정리할 시간을 주지 않습니다.
- `docker rm`은 **퇴사 처리**입니다. 사물함도 비웁니다. 같은 이름표를 다른 사람에게 줄 수 있게 됩니다.
- `docker run`은 **채용 + 출근을 한 번에** 하는 것입니다.

퇴근(exited)한 직원은 사물함이 그대로라 다음 날 출근(start)하면 어제 두고 간 물건이 그대로 있습니다. 퇴사(rm)하면 사물함도 사라집니다.

## 개념 설명

### 상태 전체 그림

```mermaid
stateDiagram-v2
  [*] --> created: docker create
  [*] --> running: docker run
  created --> running: docker start
  running --> paused: docker pause
  paused --> running: docker unpause
  running --> exited: stop, kill, 주 프로세스 종료
  exited --> running: docker start / restart
  running --> running: docker restart
  created --> [*]: docker rm
  exited --> [*]: docker rm
  running --> [*]: docker rm -f
```

- `docker run`은 created를 거쳐 곧바로 running이 됩니다. 그림에서는 한 번에 가는 화살표로 그렸습니다.
- running 상태의 컨테이너는 `docker stop`·`docker kill`을 받거나, **안의 주 프로세스가 스스로 끝나면** exited가 됩니다.
- exited 컨테이너는 쓰기 레이어를 가진 채 남아 있다가, `docker start`로 다시 running이 되거나 `docker rm`으로 사라집니다.
- running 상태에서 바로 지우려면 `docker rm -f`(강제)를 써야 합니다.
- 그림 밖의 상태로 `restarting`(재시작 정책이 다시 켜는 중, 05 레슨), `removing`(지우는 중), `dead`(지우다 실패한 드문 상태)가 있습니다.

### docker run 한 줄 뜯어보기

```bash
docker run -d --name dw-b-web --rm nginx:1.27-alpine
```

| 부분 | 뜻 |
|---|---|
| `docker run` | 이미지로 컨테이너를 만들고(create) 켭니다(start) |
| `-d` (`--detach`) | 뒤에서 실행하고 터미널을 바로 돌려줍니다. 웹 서버처럼 계속 도는 것에 씁니다 |
| `--name dw-b-web` | 컨테이너 이름. 없으면 무작위 이름이 붙습니다 |
| `--rm` | 컨테이너가 끝나면(exited) 자동으로 지웁니다 |
| `nginx:1.27-alpine` | 쓸 이미지 |
| (이미지 뒤) | 명령을 더 쓰면 이미지의 기본 명령(CMD) 대신 실행합니다 |

**옵션은 이미지 이름 앞에** 씁니다. 이미지 이름 뒤에 쓴 것은 모두 "컨테이너 안에서 실행할 명령"으로 취급됩니다. `docker run nginx:1.27-alpine --name web`처럼 쓰면 `--name web`이 nginx에 넘어가 엉뚱하게 동작합니다.

### 실험 1: create → start → pause → stop

`docker run` 대신 단계를 하나씩 나눠 봅니다. 먼저 만들기만 합니다.

```bash
docker create --name dw-b-life nginx:1.27-alpine
```

```text
1db2522f8b9d0cf3926b2349402135d01d84475df703d2e1b0660ebb57c46067
```

컨테이너 ID가 출력되었지만 아직 켜지지 않았습니다. `docker ps`는 **켜져 있는 컨테이너만** 보여 주므로, 꺼진 것까지 보려면 `-a`(`--all`)를 붙입니다.

```bash
docker ps -a --filter name=dw-b-
```

```text
CONTAINER ID   IMAGE               COMMAND                   CREATED         STATUS    PORTS     NAMES
1db2522f8b9d   nginx:1.27-alpine   "/docker-entrypoint.…"   9 seconds ago   Created             dw-b-life
```

`STATUS`가 `Created`입니다. 이제 켭니다.

```bash
docker start dw-b-life
docker ps --filter name=dw-b-
```

```text
dw-b-life
CONTAINER ID   IMAGE               COMMAND                   CREATED          STATUS         PORTS     NAMES
1db2522f8b9d   nginx:1.27-alpine   "/docker-entrypoint.…"   28 seconds ago   Up 6 seconds   80/tcp    dw-b-life
```

`STATUS`가 `Up 6 seconds`(켜진 지 6초)가 되었습니다. `CREATED`는 만든 시각, `Up ...`은 켜진 시각부터 센 것이라 둘이 다릅니다. `PORTS`의 `80/tcp`는 "컨테이너 안에서 80번 포트를 쓴다"는 뜻이고, 아직 밖으로 열린 것은 아닙니다(04 레슨).

이번에는 일시 정지합니다.

```bash
docker pause dw-b-life
docker ps --filter name=dw-b-
```

```text
dw-b-life
CONTAINER ID   IMAGE               COMMAND                   CREATED          STATUS                   PORTS     NAMES
1db2522f8b9d   nginx:1.27-alpine   "/docker-entrypoint.…"   37 seconds ago   Up 15 seconds (Paused)   80/tcp    dw-b-life
```

`(Paused)`가 붙었습니다. 일시 정지된 컨테이너는 프로세스가 얼어 있어서 안에서 명령을 실행할 수도 없습니다.

```bash
docker exec dw-b-life ls
```

```text
Error response from daemon: Container dw-b-life is paused, unpause the container before exec
```

`pause`는 리눅스의 cgroup freezer(프로세스 묶음을 통째로 얼리는 기능)를 씁니다. 메모리는 그대로 차지하고 CPU만 쓰지 않습니다. 실무에서는 잘 쓰지 않지만, 상태 이름은 알아 둡니다. 풀어 줍니다.

```bash
docker unpause dw-b-life
```

```text
dw-b-life
```

### 실험 2: stop과 종료 코드 0

```bash
docker stop dw-b-life
docker ps -a --filter name=dw-b-
```

```text
dw-b-life
CONTAINER ID   IMAGE               COMMAND                   CREATED              STATUS                     PORTS     NAMES
1db2522f8b9d   nginx:1.27-alpine   "/docker-entrypoint.…"   About a minute ago   Exited (0) 8 seconds ago             dw-b-life
```

`Exited (0) 8 seconds ago`는 "8초 전에 종료 코드 0으로 끝났다"는 뜻입니다. **종료 코드 0은 정상 종료**입니다. nginx는 `docker stop`이 보낸 신호를 받고 하던 일을 마무리한 뒤 스스로 깨끗이 끝났습니다.

`docker stop`이 보내는 신호는 기본이 `SIGTERM`이지만, 이미지에 `STOPSIGNAL`이 적혀 있으면 그 신호를 보냅니다. nginx 이미지는 01 레슨의 `docker history`에서 본 것처럼 `STOPSIGNAL SIGQUIT`이라 `SIGQUIT`을 보냅니다.

### 실험 3: kill과 종료 코드 137

같은 컨테이너를 다시 켜고, 이번에는 `kill`로 끕니다.

```bash
docker start dw-b-life
docker kill dw-b-life
docker ps -a --filter name=dw-b-
```

```text
dw-b-life
dw-b-life
CONTAINER ID   IMAGE               COMMAND                   CREATED              STATUS                       PORTS     NAMES
1db2522f8b9d   nginx:1.27-alpine   "/docker-entrypoint.…"   About a minute ago   Exited (137) 6 seconds ago             dw-b-life
```

`docker kill`은 기본으로 `SIGKILL`을 보냅니다. `SIGKILL`은 프로세스가 막거나 정리할 수 없는 강제 종료입니다. 종료 코드 **137 = 128 + 9**(SIGKILL의 번호가 9)입니다. "신호를 맞고 죽으면 128 + 신호 번호"라는 규칙을 기억하면 137, 143 같은 숫자를 바로 읽을 수 있습니다.

`stop`과 `kill`의 차이를 그림으로 봅니다.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant D as Docker 엔진
  participant P as 주 프로세스(PID 1)
  U->>D: docker stop
  D->>P: SIGTERM (nginx는 SIGQUIT)
  alt 10초 안에 스스로 끝남
    P-->>D: 정상 종료 (보통 코드 0)
  else 10초가 지나도 안 끝남
    D->>P: SIGKILL
    P-->>D: 강제 종료 (코드 137)
  end
  U->>D: docker kill
  D->>P: SIGKILL (바로)
  P-->>D: 강제 종료 (코드 137)
```

`docker stop`은 먼저 "정리하고 끝내 달라"는 신호를 보내고 **기본 10초**를 기다립니다. 그 안에 끝나지 않으면 `SIGKILL`로 강제 종료합니다. `docker kill`은 기다리지 않고 바로 `SIGKILL`을 보냅니다. 데이터베이스처럼 끝내기 전에 파일을 정리해야 하는 프로그램에 `kill`을 쓰면 데이터가 깨질 수 있으므로, 평소에는 `stop`을 씁니다.

실습한 컨테이너를 지웁니다. 꺼진 컨테이너는 `-f` 없이 지울 수 있습니다.

```bash
docker rm dw-b-life
```

```text
dw-b-life
```

### 실험 4: 신호를 무시하는 컨테이너와 10초 유예

컨테이너의 주 프로세스가 `SIGTERM`을 처리하지 않으면 어떻게 될까요? `alpine:3.20`으로 `sleep 300`(300초 기다리기)을 실행합니다. 이 `sleep`은 PID 1로 실행되는데, 리눅스에서 PID 1은 처리 방법을 따로 정하지 않은 신호를 **무시**합니다.

```bash
docker run -d --name dw-b-sleep alpine:3.20 sleep 300
```

시간을 재면서 멈춥니다.

::: code-group

```bash [bash]
time docker stop dw-b-sleep
```

```powershell [PowerShell]
Measure-Command { docker stop dw-b-sleep }
```

:::

```text
dw-b-sleep

real	0m16.777s
user	0m0.169s
sys	0m0.434s
```

(Git Bash의 `time` 출력입니다. PowerShell의 `Measure-Command`는 `TotalSeconds : 16.7...`처럼 표시합니다.)

```bash
docker ps -a --filter name=dw-b-sleep
```

```text
CONTAINER ID   IMAGE         COMMAND       CREATED          STATUS                       PORTS     NAMES
...            alpine:3.20   "sleep 300"   ...              Exited (137) 5 seconds ago             dw-b-sleep
```

(ID와 시각은 줄였습니다.) `SIGTERM`을 무시했기 때문에 Docker는 10초를 다 기다린 뒤 `SIGKILL`을 보냈고, 그래서 `docker stop`을 했는데도 종료 코드가 **137**입니다. 이 위키 환경에서는 Docker Desktop 가상 머신이 바빠서 명령 자체에 몇 초가 더 걸려 16초쯤 나왔습니다. PC에 따라 10~12초 정도로 나오는 것이 보통입니다.

기다리는 시간은 `-t`(`--time`)로 바꿉니다.

```bash
docker start dw-b-sleep
docker stop -t 2 dw-b-sleep
```

```text
dw-b-sleep
dw-b-sleep
```

이번에는 2초만 기다리고 `SIGKILL`을 보냈습니다(이 환경에서는 명령 전체가 약 6초). 상태는 역시 `Exited (137)`입니다.

::: tip stop인데 137이 나오면
`docker stop`을 했는데 매번 137로 끝나고 10초씩 걸린다면, 그 컨테이너의 프로그램이 `SIGTERM`을 제대로 처리하지 못하는 것입니다. 정리 작업(연결 닫기, 파일 저장)이 생략되고 있다는 뜻이므로 고칠 대상입니다. 원인과 해결(exec 형식 CMD, `--init`)은 [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)에서 다룹니다.
:::

```bash
docker rm dw-b-sleep
```

### 종료 코드 읽기

주 프로세스가 스스로 끝나면 그 프로세스의 종료 코드가 컨테이너의 종료 코드가 됩니다. 일부러 코드 3으로 끝내 봅니다.

```bash
docker run --name dw-b-exit3 alpine:3.20 sh -c 'echo bye; exit 3'
```

```text
bye
```

`-d`가 없으므로 컨테이너의 출력(`bye`)이 터미널에 그대로 나오고, 컨테이너가 끝나면 터미널이 돌아옵니다. 이때 `docker run` 명령 자체의 종료 코드도 컨테이너의 종료 코드와 같아집니다.

::: code-group

```bash [bash]
echo $?
```

```powershell [PowerShell]
$LASTEXITCODE
```

:::

```text
3
```

```bash
docker ps -a --filter name=dw-b-
```

```text
CONTAINER ID   IMAGE         COMMAND                   CREATED          STATUS                      PORTS     NAMES
e2d29ba47b4a   alpine:3.20   "sh -c 'echo bye; ex…"   13 seconds ago   Exited (3) 11 seconds ago             dw-b-exit3
```

이번에는 **없는 명령**을 실행해 봅니다.

```bash
docker run --rm alpine:3.20 nosuchcmd
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "nosuchcmd": executable file not found in $PATH: unknown.
```

`docker run`의 종료 코드는 **127**입니다. 이번에는 **실행할 수 없는 파일**(일반 텍스트 파일)을 명령으로 줍니다.

```bash
docker run --rm alpine:3.20 /etc/hosts
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "/etc/hosts": permission denied: unknown.
```

종료 코드는 **126**입니다. 자주 보는 종료 코드를 정리합니다.

| 코드 | 뜻 | 흔한 원인 |
|---|---|---|
| 0 | 정상 종료 | 할 일을 다 마침, `docker stop`에 깨끗이 응답 |
| 1 | 일반 오류 | 앱이 오류로 끝남. `docker logs`로 원인 확인 |
| 2 등 | 앱이 정한 오류 | 앱 문서 확인 |
| 125 | Docker 자체 오류 | `docker run` 옵션이 틀림, 이름 충돌 등 컨테이너가 만들어지지도 않음 |
| 126 | 실행할 수 없음 | 명령 파일에 실행 권한이 없음, 디렉터리를 실행하려 함 |
| 127 | 명령을 찾을 수 없음 | 명령 이름 오타, 이미지에 그 프로그램이 없음 |
| 137 | 128 + 9 (SIGKILL) | `docker kill`, `stop` 10초 초과, **메모리 부족(OOM)으로 강제 종료** |
| 143 | 128 + 15 (SIGTERM) | `docker stop`의 SIGTERM을 받고 끝남(정상 종료 처리를 안 하는 앱) |

137은 메모리 부족일 때도 나오므로, 137을 보면 `docker inspect`로 `OOMKilled` 값을 확인합니다(03 레슨, [리소스 제한](../part6-operations/02-resource-limits)).

```bash
docker rm dw-b-exit3
```

### -it: 컨테이너 안에서 셸 쓰기

`-i`(`--interactive`)는 키보드 입력을 컨테이너에 연결하고, `-t`(`--tty`)는 터미널 화면(프롬프트, 줄 편집)을 만들어 줍니다. 둘을 합친 `-it`로 컨테이너 안의 셸을 직접 씁니다.

```bash
docker run -it --rm alpine:3.20 sh
```

프롬프트가 `/ #`로 바뀌면 컨테이너 안입니다. `cat /etc/alpine-release`처럼 명령을 치고, 다 쓰면 `exit`를 입력합니다. 셸(`sh`)이 주 프로세스이므로 `exit`로 셸이 끝나면 컨테이너도 끝나고, `--rm` 때문에 바로 지워집니다.

이 위키를 만든 환경(자동화 도구)에서는 터미널 화면을 붙일 수 없어서, 입력을 파이프로 넘기는 `-i`만으로 같은 일을 했습니다.

```bash
echo 'cat /etc/alpine-release; exit' | docker run -i --rm alpine:3.20 sh
```

```text
3.20.10
```

::: warning 화면 없이 -t를 쓰면
스크립트나 CI처럼 터미널이 없는 곳에서 `-t`를 붙이면 `the input device is not a TTY` 오류가 납니다. 자동화 스크립트에서는 `-t`를 빼고 `-i`만 쓰거나 둘 다 뺍니다. Windows의 Git Bash(mintty)에서 이 오류가 나면 명령 앞에 `winpty`를 붙이거나 PowerShell에서 실행합니다.
:::

`-d` 없이, `-it` 없이 실행하면 출력만 보여 주고 끝납니다. 한 번 실행하고 버리는 명령에 `--rm`을 붙이는 습관을 들입니다.

```bash
docker run --rm alpine:3.20 echo "hello hanbit"
```

```text
hello hanbit
```

### 실험 5: restart와 이름 충돌, 실행 중 삭제

```bash
docker run -d --name dw-b-run nginx:1.27-alpine
```

켜진 컨테이너를 `-f` 없이 지우려고 하면 거절됩니다.

```bash
docker rm dw-b-run
```

```text
Error response from daemon: cannot remove container "/dw-b-run": container is running: stop the container before removing or force remove
```

같은 이름으로 또 만들려고 하면 이름 충돌이 납니다.

```bash
docker run -d --name dw-b-run nginx:1.27-alpine
```

```text
docker: Error response from daemon: Conflict. The container name "/dw-b-run" is already in use by container "c0ecba6d3abf62ecfacb128df761f14dbc0ef87810e53fb3bd20ba03fc0380ac". You have to remove (or rename) that container to be able to reuse that name.
See 'docker run --help'.
```

`docker restart`는 `stop` 후 `start`를 한 번에 합니다. 설정 파일을 바꾼 뒤 다시 읽게 할 때 자주 씁니다. 컨테이너는 그대로라 쓰기 레이어도 그대로입니다.

```bash
docker restart dw-b-run
docker ps --filter name=dw-b- --format "table {{.Names}}\t{{.Status}}"
```

```text
dw-b-run
NAMES      STATUS
dw-b-run   Up 12 seconds
```

`--format`은 보고 싶은 열만 고르는 옵션이고, `table`을 앞에 붙이면 제목 줄이 생깁니다. 03 레슨에서 자세히 봅니다. 정리합니다.

::: danger 되돌릴 수 없습니다
`docker rm -f`는 실행 중인 컨테이너를 강제로 끝내고(`SIGKILL`) 지웁니다. 정리할 시간을 주지 않고, 쓰기 레이어도 사라집니다.
:::

```bash
docker rm -f dw-b-run
```

```text
dw-b-run
```

### docker ps 더 잘 쓰기

| 명령 | 보여 주는 것 |
|---|---|
| `docker ps` | 켜진(running, paused) 컨테이너 |
| `docker ps -a` | 꺼진 것까지 전부 |
| `docker ps -q` | ID만 |
| `docker ps -a --filter name=dw-b-` | 이름에 `dw-b-`가 들어간 것 |
| `docker ps -a --filter status=exited` | 꺼진 것만 |
| `docker ps -a --filter ancestor=alpine:3.20` | 이 이미지로 만든 것만 |
| `docker ps -n 3` | 가장 최근에 만든 3개 |
| `docker container ls` | `docker ps`와 같음(새 이름 체계) |

Docker 명령은 옛 이름(`docker ps`, `docker rm`, `docker images`)과 새 이름(`docker container ls`, `docker container rm`, `docker image ls`)이 함께 있습니다. 둘 다 같은 일을 하므로 편한 쪽을 쓰면 됩니다.

::: warning 전체 대상 명령 조심
인터넷에서 `docker rm -f $(docker ps -aq)` 같은 명령을 자주 봅니다. 이 명령은 **PC의 모든 컨테이너**를 지웁니다. 다른 프로젝트의 컨테이너가 있는 PC에서는 쓰지 않고, 이름 필터로 내 것만 고릅니다.

```bash
docker ps -a --filter name=dw-b- -q
```

목록을 먼저 눈으로 확인하고, 이름을 적어 지우는 것이 안전합니다.
:::

## 자주 하는 실수

### 1. 이름이 이미 쓰이고 있음

```text
docker: Error response from daemon: Conflict. The container name "/dw-b-run" is already in use by container "c0ecba6d3abf...". You have to remove (or rename) that container to be able to reuse that name.
```

- **원인**: 같은 이름의 컨테이너가 있습니다. `docker ps`에 안 보여도 꺼진 채 남아 있을 수 있습니다.
- **해결**: `docker ps -a --filter name=dw-b-run`으로 확인합니다. 필요 없으면 `docker rm dw-b-run`(켜져 있으면 `docker rm -f`), 필요하면 `docker start dw-b-run`으로 다시 켭니다. 한 번 쓰고 버릴 컨테이너는 처음부터 `--rm`을 붙입니다.

### 2. 실행 중인 컨테이너를 지우려고 함

```text
Error response from daemon: cannot remove container "/dw-b-run": container is running: stop the container before removing or force remove
```

- **원인**: 켜진 컨테이너는 실수로 지우지 않도록 막혀 있습니다.
- **해결**: `docker stop dw-b-run` 후 `docker rm dw-b-run`을 하거나, 정리가 필요 없다면 `docker rm -f dw-b-run`을 씁니다. 데이터베이스는 `stop`을 먼저 하는 쪽이 안전합니다.

### 3. 실행하자마자 꺼짐 (Exited (0))

```text
STATUS
Exited (0) 2 seconds ago
```

- **원인**: 주 프로세스가 할 일을 마치고 끝났습니다. 예를 들어 `docker run -d alpine:3.20`은 기본 명령이 `/bin/sh`인데, 입력이 연결되지 않은 셸은 바로 끝납니다. 컨테이너는 "가상 서버"가 아니라 "프로세스 하나"라서 프로세스가 끝나면 함께 끝납니다.
- **해결**: 계속 떠 있어야 하는 프로그램(웹 서버 등)을 주 프로세스로 실행합니다. 셸을 쓰고 싶으면 `-it`로 붙거나, 연습용이라면 `sleep 300`처럼 오래 도는 명령을 줍니다.

### 4. 없는 명령, 실행 권한 없음 (127, 126)

```text
docker: Error response from daemon: ... exec: "nosuchcmd": executable file not found in $PATH: unknown.
```

- **원인**: 명령 이름 오타이거나, 그 이미지에 그 프로그램이 없습니다. 예를 들어 `alpine` 이미지에는 `bash`가 없어서 `docker run -it alpine:3.20 bash`도 이 오류가 납니다.
- **해결**: 이미지에 있는 명령을 씁니다(alpine은 `sh`). `permission denied`(126)이면 실행 파일이 아닌 것을 실행하려는 것이므로 경로를 확인합니다.

### 5. 일시 정지 중 exec

```text
Error response from daemon: Container dw-b-life is paused, unpause the container before exec
```

- **원인**: `docker pause`로 얼어 있는 컨테이너입니다. `docker ps`의 `STATUS`에 `(Paused)`가 보입니다.
- **해결**: `docker unpause dw-b-life` 후 다시 실행합니다.

## 직접 해 보기

### 문제 1 ⭐ 상태 네 개 모두 보기

`dw-b-q1` 컨테이너(nginx:1.27-alpine)로 created → running → paused → exited 상태를 차례로 만들고, 각 단계에서 `docker ps -a --filter name=dw-b-q1`의 `STATUS`를 확인하세요. 마지막에 지웁니다.

::: details 정답 보기
```bash
docker create --name dw-b-q1 nginx:1.27-alpine
docker ps -a --filter name=dw-b-q1
docker start dw-b-q1
docker pause dw-b-q1
docker ps -a --filter name=dw-b-q1
docker unpause dw-b-q1
docker stop dw-b-q1
docker ps -a --filter name=dw-b-q1
docker rm dw-b-q1
```

`STATUS`는 `Created` → `Up ... (Paused)` → `Exited (0) ...`로 바뀝니다. paused에서 바로 stop해도 되지만, 이 위키에서는 상태 흐름을 그림과 맞추려고 unpause를 거쳤습니다.
:::

### 문제 2 ⭐ 껐다 켜도 남는 파일

`dw-b-q2`(nginx:1.27-alpine)를 띄우고 `/tmp/memo.txt`에 "바다 서점"을 적은 뒤, `stop` → `start` 후에도 파일이 남는지 확인하세요. 그다음 `rm -f` 후 같은 이름으로 다시 `run`하면 어떤지도 확인합니다.

::: details 정답 보기
```bash
docker run -d --name dw-b-q2 nginx:1.27-alpine
docker exec dw-b-q2 sh -c 'echo "바다 서점" > /tmp/memo.txt'
docker stop dw-b-q2
docker start dw-b-q2
docker exec dw-b-q2 cat /tmp/memo.txt
docker rm -f dw-b-q2
docker run -d --name dw-b-q2 nginx:1.27-alpine
docker exec dw-b-q2 cat /tmp/memo.txt
docker rm -f dw-b-q2
```

`stop`/`start` 뒤에는 "바다 서점"이 그대로 나옵니다(같은 컨테이너, 같은 쓰기 레이어). `rm -f` 후 새로 만든 컨테이너에서는 `No such file or directory`가 나옵니다.
:::

### 문제 3 ⭐⭐ 종료 코드 맞히기

다음 명령의 종료 코드를 먼저 예상한 뒤 실제로 확인하세요(`echo $?` 또는 PowerShell `$LASTEXITCODE`).

1. `docker run --rm alpine:3.20 true`
2. `docker run --rm alpine:3.20 false`
3. `docker run --rm alpine:3.20 ls /nope`
4. `docker run --rm alpine:3.20 bash`

::: details 정답 보기
1. `0`: `true`는 아무것도 안 하고 성공으로 끝나는 명령입니다.
2. `1`: `false`는 실패(1)로 끝나는 명령입니다.
3. `1`: `ls`가 없는 경로를 만나 오류로 끝납니다(busybox `ls`는 1을 돌려줍니다). 메시지 `ls: /nope: No such file or directory`도 나옵니다.
4. `127`: alpine 이미지에는 `bash`가 없습니다.
:::

### 문제 4 ⭐⭐ stop 유예 시간 재기

`dw-b-q4`(alpine:3.20, `sleep 300`)를 띄우고 `docker stop -t 3`과 기본 `docker stop`에 걸리는 시간을 비교하세요. 종료 코드는 각각 무엇인가요?

:::: details 정답 보기
::: code-group

```bash [bash]
docker run -d --name dw-b-q4 alpine:3.20 sleep 300
time docker stop -t 3 dw-b-q4
docker start dw-b-q4
time docker stop dw-b-q4
docker ps -a --filter name=dw-b-q4
docker rm dw-b-q4
```

```powershell [PowerShell]
docker run -d --name dw-b-q4 alpine:3.20 sleep 300
Measure-Command { docker stop -t 3 dw-b-q4 }
docker start dw-b-q4
Measure-Command { docker stop dw-b-q4 }
docker ps -a --filter name=dw-b-q4
docker rm dw-b-q4
```

:::

`-t 3`은 약 3초 + 명령 처리 시간, 기본은 약 10초 + 명령 처리 시간이 걸립니다. PID 1인 `sleep`이 SIGTERM을 무시하므로 두 번 모두 SIGKILL로 끝나 종료 코드는 `137`입니다.
::::

### 문제 5 ⭐⭐⭐ 한 줄로 내 컨테이너만 정리하기

이름이 `dw-b-`로 시작하는 꺼진 컨테이너만 골라 지우는 방법을 생각해 보세요. 다른 컨테이너에는 영향이 없어야 합니다. 지우기 전에 목록을 먼저 확인합니다.

:::: details 정답 보기
먼저 대상을 확인합니다.

```bash
docker ps -a --filter name=dw-b- --filter status=exited
```

필터를 두 개 주면 "이름에 dw-b-가 있고 **그리고** 꺼진 것"입니다. 확인했으면 ID만 뽑아 지웁니다.

::: code-group

```bash [bash]
docker rm $(docker ps -aq --filter name=dw-b- --filter status=exited)
```

```powershell [PowerShell]
docker rm (docker ps -aq --filter name=dw-b- --filter status=exited)
```

:::

대상이 하나도 없으면 `docker rm`이 "인자가 필요하다"는 오류를 내지만 아무것도 지우지 않습니다. `--filter name=`은 "이름에 포함"이라 `my-dw-b-x` 같은 이름도 걸릴 수 있으므로, 지우기 전 목록 확인을 빼먹지 않습니다.
::::

## 확인 퀴즈

1. `docker ps`에 컨테이너가 안 보이는데 `docker run --name`으로 같은 이름을 쓰면 충돌이 납니다. 왜일까요?
2. `docker stop`과 `docker kill`의 차이를 신호와 시간으로 설명하세요.
3. 종료 코드 137을 봤을 때 떠올려야 할 원인 세 가지는?
4. `docker run -d alpine:3.20`이 바로 `Exited (0)`이 되는 이유는?
5. `docker run nginx:1.27-alpine --name web`이 의도대로 동작하지 않는 이유는?

::: details 정답 보기
1. 꺼진(exited) 컨테이너가 이름을 차지하고 있기 때문입니다. `docker ps -a`로 보입니다.
2. `stop`은 SIGTERM(또는 이미지의 STOPSIGNAL)을 보내고 기본 10초 기다린 뒤 SIGKILL을 보냅니다. `kill`은 바로 SIGKILL을 보냅니다.
3. `docker kill`, `docker stop`의 유예 시간 초과, 메모리 부족(OOM)으로 인한 강제 종료.
4. 기본 명령인 `/bin/sh`가 입력 없이 실행되어 바로 끝나고, 주 프로세스가 끝나면 컨테이너도 끝나기 때문입니다.
5. 이미지 이름 뒤에 쓴 것은 컨테이너 안에서 실행할 명령으로 넘어가기 때문입니다. 옵션은 이미지 이름 앞에 씁니다.
:::

## 정리

- 컨테이너 상태는 created · running · paused · exited가 기본이고, `docker ps -a`의 `STATUS`로 확인합니다.
- `run` = `create` + `start`. `stop`/`start`는 쓰기 레이어를 남기고, `rm`은 지웁니다.
- 주 프로세스(PID 1)가 끝나면 컨테이너도 끝납니다.
- `stop`은 정리할 시간(기본 10초)을 주고, `kill`은 바로 강제 종료합니다.
- 종료 코드: 0 정상, 1 앱 오류, 126 실행 불가, 127 명령 없음, 137 SIGKILL(OOM 포함), 143 SIGTERM.
- 한 번 쓰고 버릴 컨테이너에는 `--rm`, 오래 둘 컨테이너에는 `--name`을 붙이고, 지울 때는 이름 필터로 내 것만 고릅니다.

## 다음 단계

컨테이너를 켜고 끌 수 있게 되었으니, 이제 돌고 있는 컨테이너 안에서 무슨 일이 일어나는지 살펴봅니다. [들여다보기: logs · exec · inspect · stats](./03-logs-exec-inspect)로 넘어갑니다.
