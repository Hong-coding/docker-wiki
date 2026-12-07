---
title: 'CMD와 ENTRYPOINT: 셸 형식과 exec 형식'
---

# CMD와 ENTRYPOINT: 셸 형식과 exec 형식

<LessonMeta level="초급" :minutes="45" prev="WORKDIR · ENV · ARG · ADD · COPY · EXPOSE · USER로 이미지의 작업 폴더, 환경 변수, 실행 사용자를 정하는 법을 배웠습니다." />

## 이번에 배울 것

- 같은 명령을 쓰는 두 가지 모양: **셸 형식**(`CMD nginx -g "daemon off;"`)과 **exec 형식**(`CMD ["nginx", "-g", "daemon off;"]`)
- 컨테이너 안의 **PID 1**이 무엇이고, 왜 `docker stop`이 10초나 걸리는 일이 생기는지 직접 재현하기
- 시작 스크립트에서 `exec`를 쓰는 이유
- `ENTRYPOINT`와 `CMD`를 함께 쓰면 어떻게 합쳐지는지(조합 표)
- `docker run` 뒤의 인자와 `--entrypoint`로 덮어쓰기
- 공식 이미지(nginx)는 이 둘을 어떻게 쓰고 있는지

## 먼저 알아 둘 것

- [첫 Dockerfile](./01-first-dockerfile): `CMD`는 컨테이너가 시작할 때 실행되고, `docker run 이미지 명령`으로 덮어쓸 수 있다는 것
- [컨테이너 수명 주기](../part1-container/02-lifecycle): `docker stop`이 컨테이너를 멈춘다는 것

실습 폴더는 `C:\docker-practice\part2\03`(macOS·Linux는 `~/docker-practice/part2/03`)입니다. 이미지·컨테이너 이름은 `dw-c-`로 시작합니다.

## 비유로 이해하기

컨테이너를 **가게**, PID 1을 **점장**이라고 생각합니다.

- 본사(Docker)가 영업을 끝내라고 할 때는 **점장에게만** 연락합니다("마감하세요" = SIGTERM 신호).
- 점장이 직접 주방장(nginx)이라면, 연락을 받자마자 손님을 정리하고 문을 닫습니다. **1초 안에** 끝납니다.
- 그런데 점장 자리에 **전화 교환원(셸 `/bin/sh`)** 이 앉아 있으면 문제가 생깁니다. 교환원은 "마감하세요" 연락을 받고도 주방장에게 전달하지 않습니다. 본사는 10초를 기다리다가 결국 **전기를 내려 버립니다**(SIGKILL). 주방에서 하던 일은 정리되지 못한 채 끝납니다.

셸 형식으로 쓰면 이 교환원이 점장 자리에 앉게 되는 경우가 있습니다. exec 형식이나 `exec` 명령은 주방장을 바로 점장 자리에 앉히는 방법입니다.

## 개념 설명

### 두 가지 형식

`CMD`, `ENTRYPOINT`, `RUN`은 모두 두 가지 모양으로 쓸 수 있습니다.

| 형식 | 모양 | 실제로 실행되는 것 |
|---|---|---|
| 셸 형식(shell form) | `CMD nginx -g "daemon off;"` | `/bin/sh -c "nginx -g \"daemon off;\""` |
| exec 형식(exec form) | `CMD ["nginx", "-g", "daemon off;"]` | `nginx` 프로그램을 바로 실행 |

- **셸 형식**은 한 줄 문자열을 셸(`/bin/sh -c`)에 넘깁니다. 셸이 해석하므로 `$변수`, `&&`, `|`, `>` 같은 셸 문법을 쓸 수 있습니다.
- **exec 형식**은 JSON 배열입니다. 셸을 거치지 않고 첫 원소의 프로그램을 바로 실행합니다. 셸 문법(`$HOME`, `&&`)은 **해석되지 않습니다.**
- exec 형식은 반드시 **큰따옴표**를 씁니다. 작은따옴표(`['nginx']`)는 JSON이 아니어서 셸 형식으로 취급됩니다.

이미지에 어떻게 저장되는지 봅니다. 아래 두 Dockerfile은 실습을 위해 nginx 이미지의 원래 `ENTRYPOINT`를 `ENTRYPOINT []`로 비워 두었습니다(이유는 뒤에서 봅니다).

```dockerfile [Dockerfile.shell]
FROM nginx:1.27-alpine
ENTRYPOINT []
CMD echo "한빛 카페 웹 서버 시작" && nginx -g "daemon off;"
```

```dockerfile [Dockerfile.exec]
FROM nginx:1.27-alpine
ENTRYPOINT []
CMD ["nginx", "-g", "daemon off;"]
```

```bash
docker build -q -f Dockerfile.shell -t dw-c-shell:1.0 .
docker build -q -f Dockerfile.exec -t dw-c-exec:1.0 .
docker image inspect dw-c-shell:1.0 --format '{{json .Config.Cmd}}'
docker image inspect dw-c-exec:1.0 --format '{{json .Config.Cmd}}'
```

```text
["/bin/sh","-c","echo \"한빛 카페 웹 서버 시작\" && nginx -g \"daemon off;\""]
["nginx","-g","daemon off;"]
```

(`-q`는 빌드 출력을 숨기고 이미지 ID만 보여 주는 옵션입니다. 이미지 ID 줄은 생략했습니다.)

셸 형식은 저장될 때 **`["/bin/sh","-c","..."]`로 바뀌어** 들어갑니다. 즉 컨테이너가 시작되면 일단 `/bin/sh`가 실행되고, 그 셸이 우리 명령을 실행합니다.

### PID 1과 시그널

리눅스에서 실행 중인 프로그램(프로세스)에는 번호(PID)가 붙습니다. 컨테이너는 자기만의 번호 공간을 가지므로, **컨테이너가 처음 실행한 프로그램이 PID 1**이 됩니다.

PID 1은 특별합니다.

1. `docker stop`은 **PID 1에게만** SIGTERM(종료 요청 신호)을 보냅니다.
2. PID 1이 끝나면 컨테이너 전체가 끝납니다.
3. 리눅스는 PID 1에 대해서는, 프로그램이 직접 처리하겠다고 등록하지 않은 신호를 **무시**합니다. 그래서 SIGTERM을 처리하지 않는 프로그램이 PID 1이면 종료 요청이 그냥 사라집니다.

`docker stop`의 동작 순서입니다.

```mermaid
sequenceDiagram
  participant D as docker stop
  participant P as PID 1
  participant C as 자식 프로세스(nginx)
  D->>P: SIGTERM(종료 요청)
  alt PID 1이 nginx 자신
    P->>P: 정리 후 종료(1초 안쪽)
  else PID 1이 셸(sh)
    P--xC: 신호를 전달하지 않음
    Note over D: 10초 기다림(기본값)
    D->>P: SIGKILL(강제 종료)
  end
```

PID 1이 신호를 받아 스스로 끝내면 바로 멈추고, 그렇지 않으면 Docker는 **10초**(기본 유예 시간)를 기다린 뒤 SIGKILL로 강제 종료합니다.

### 10초 재현: 셸이 PID 1이 되는 경우

#### 먼저 정상인 경우(exec 형식)

```bash
docker run -d --rm --name dw-c-exec dw-c-exec:1.0
docker exec dw-c-exec ps -o pid,comm,args
```

```text
PID   COMMAND          COMMAND
    1 nginx            nginx: master process nginx -g daemon off;
    7 nginx            nginx: worker process
    8 nginx            nginx: worker process
```

(뒷부분은 줄였습니다.) PID 1이 nginx입니다. 멈추는 시간을 재 봅니다.

::: code-group

```bash [bash]
time docker stop dw-c-exec
```

```powershell [PowerShell]
Measure-Command { docker stop dw-c-exec }
```

:::

이 위키에서는 bash의 `time`으로 쟀습니다. PowerShell의 `Measure-Command`는 `TotalSeconds` 등으로 같은 시간을 보여 줍니다.

```text
dw-c-exec

real	0m0.851s
...
```

1초 안쪽에 끝났습니다.

#### 셸 형식이지만 정상으로 끝나는 경우

`Dockerfile.shell`(`echo ... && nginx ...`)로 같은 실험을 하면 결과가 의외입니다.

```bash
docker run -d --rm --name dw-c-shell dw-c-shell:1.0
docker exec dw-c-shell ps -o pid,comm,args
```

```text
PID   COMMAND          COMMAND
    1 nginx            nginx: master process nginx -g daemon off;
    7 nginx            nginx: worker process
    8 nginx            nginx: worker process
```

셸 형식인데도 PID 1이 nginx입니다. Alpine의 셸(BusyBox `sh`)은 `-c`로 받은 명령의 **마지막 명령을 실행할 때 자기 자신을 그 프로그램으로 바꾸는(exec) 최적화**를 하기 때문입니다. 그래서 이 경우는 멈추는 것도 빠릅니다. 셸 종류(bash, dash 등)와 명령 모양에 따라 이 최적화가 일어나기도 하고 안 일어나기도 하므로, **기대해서는 안 되는 동작**입니다.

#### 셸이 PID 1에 남는 경우

nginx 뒤에 한 줄을 더 붙이면 셸은 nginx가 끝난 다음 할 일이 남아 있으므로 자기 자신을 바꿀 수 없습니다.

```dockerfile [Dockerfile.shell2]
FROM nginx:1.27-alpine
ENTRYPOINT []
CMD nginx -g "daemon off;"; echo "한빛 카페 웹 서버 종료"
```

```bash
docker build -q -f Dockerfile.shell2 -t dw-c-shell:2.0 .
docker run -d --rm --name dw-c-shell dw-c-shell:2.0
docker exec dw-c-shell ps -o pid,args
```

```text
PID   COMMAND
    1 /bin/sh -c nginx -g "daemon off;"; echo "한빛 카페 웹 서버 종료"
    7 nginx: master process nginx -g daemon off;
```

이번에는 **PID 1이 `/bin/sh`** 이고 nginx는 PID 7입니다.

```bash
time docker stop dw-c-shell
```

```text
dw-c-shell

real	0m10.759s
...
```

**10.7초.** 셸이 SIGTERM을 nginx에게 전달하지 않았고, Docker가 10초를 기다린 뒤 강제로 끝냈습니다. 마지막의 `echo "한빛 카페 웹 서버 종료"`도 실행되지 못했습니다.

유예 시간은 `-t`(초)로 바꿀 수 있습니다.

```bash
docker run -d --rm --name dw-c-shell dw-c-shell:2.0
time docker stop -t 3 dw-c-shell
```

```text
dw-c-shell

real	0m3.962s
...
```

3초 뒤에 강제 종료되었습니다. 하지만 유예 시간을 줄이는 것은 **해결책이 아닙니다.** 강제 종료(SIGKILL)는 프로그램이 처리 중이던 요청, 파일 쓰기, DB 연결을 정리할 기회를 주지 않습니다. 데이터베이스 같은 프로그램이라면 데이터가 깨질 수도 있습니다.

강제 종료되었는지는 종료 코드로도 알 수 있습니다. `--rm` 없이 실행하고 멈춘 뒤 상태를 보면

```text
Exited (137) Less than a second ago
```

`137` = 128 + 9(SIGKILL 번호)로, **강제로 죽었다**는 뜻입니다. 정상 종료라면 보통 `Exited (0)`입니다.

### 시작 스크립트와 exec

실무에서 가장 흔한 경우는 "시작 전에 몇 가지 준비를 하는 스크립트"입니다.

```sh [start.sh]
#!/bin/sh
echo "한빛 카페 웹 서버 시작"
nginx -g "daemon off;"
```

```sh [start-exec.sh]
#!/bin/sh
echo "한빛 카페 웹 서버 시작"
exec nginx -g "daemon off;"
```

```dockerfile [Dockerfile.script]
FROM nginx:1.27-alpine
ENTRYPOINT []
COPY --chmod=755 start.sh start-exec.sh /
CMD ["/start.sh"]
```

`CMD`는 exec 형식이지만, 실행되는 것이 **셸 스크립트**이므로 스크립트를 해석하는 셸이 PID 1이 됩니다.

```bash
docker build -q -f Dockerfile.script -t dw-c-script:1.0 .
docker run -d --rm --name dw-c-script dw-c-script:1.0
docker exec dw-c-script ps -o pid,args
time docker stop dw-c-script
```

```text
PID   COMMAND
    1 {start.sh} /bin/sh /start.sh
    7 nginx: master process nginx -g daemon off;
dw-c-script

real	0m10.864s
...
```

PID 1이 `/bin/sh /start.sh`이고, 역시 10.8초가 걸렸습니다. 이번에는 `exec`를 쓴 스크립트로 실행합니다(`docker run` 뒤에 명령을 주면 `CMD`를 덮어씁니다).

```bash
docker run -d --rm --name dw-c-script dw-c-script:1.0 /start-exec.sh
docker exec dw-c-script ps -o pid,args
time docker stop dw-c-script
```

```text
PID   COMMAND
    1 nginx: master process nginx -g daemon off;
    7 nginx: worker process
dw-c-script

real	0m0.851s
...
```

셸의 `exec 명령`은 "새 프로세스를 만들지 말고, **지금 셸 자신을 그 명령으로 바꿔라**"는 뜻입니다. 셸이 사라지고 nginx가 PID 1을 이어받으므로 SIGTERM을 직접 받아 바로 끝납니다. **시작 스크립트의 마지막 줄에는 `exec`를 붙입니다.** 공식 이미지들의 `docker-entrypoint.sh`도 모두 마지막 줄이 `exec "$@"`입니다.

```mermaid
flowchart LR
  subgraph a["exec 없음"]
    a1["PID 1: sh start.sh"] --> a2["PID 7: nginx"]
  end
  subgraph b["exec nginx"]
    b1["PID 1: nginx<br/>(sh가 nginx로 바뀜)"]
  end
```

#### `--init`은 만능이 아닙니다

`docker run --init`은 작은 init 프로그램(`docker-init`, tini 기반)을 PID 1로 넣어 신호를 자식에게 전달하고, 끝난 자식 프로세스(좀비)를 거둡니다. 그런데 이번 경우에 써 보면

```bash
docker run -d --rm --init --name dw-c-script dw-c-script:1.0
docker exec dw-c-script ps -o pid,args
time docker stop dw-c-script
```

```text
PID   COMMAND
    1 /sbin/docker-init -- /start.sh
    7 {start.sh} /bin/sh /start.sh
    8 nginx: master process nginx -g daemon off;
dw-c-script

real	0m10.885s
...
```

여전히 10초가 걸렸습니다. init은 SIGTERM을 **바로 아래 자식(셸)에게만** 전달하는데, 셸이 그 신호로 nginx를 정리하지 않고 기다리기만 했기 때문입니다. `--init`은 "PID 1이 신호를 무시하는" 문제와 좀비 프로세스 문제에는 도움이 되지만, **중간에 낀 셸** 문제는 `exec`로 풀어야 합니다.

### ENTRYPOINT와 CMD

`ENTRYPOINT`도 시작 명령을 정합니다. 둘의 차이는 **역할**입니다.

- `ENTRYPOINT`: 이 컨테이너가 **항상** 실행할 프로그램(고정)
- `CMD`: 그 프로그램에 넘길 **기본 인자**(바꾸기 쉬움). `ENTRYPOINT`가 없으면 `CMD`가 실행할 명령 전체가 됨

```dockerfile [Dockerfile.combo]
FROM alpine:3.20
ENTRYPOINT ["echo", "주문:"]
CMD ["아메리카노"]
```

```bash
docker build -q -f Dockerfile.combo -t dw-c-order:1.0 .
docker run --rm dw-c-order:1.0
```

```text
주문: 아메리카노
```

실행되는 것은 `ENTRYPOINT` + `CMD` = `echo 주문: 아메리카노`입니다.

`docker run` 뒤에 인자를 주면 **`CMD`만 바뀌고** `ENTRYPOINT`는 그대로입니다.

```bash
docker run --rm dw-c-order:1.0 카페라테 바닐라라테
```

```text
주문: 카페라테 바닐라라테
```

`ENTRYPOINT`를 바꾸려면 `--entrypoint`를 씁니다. 이때 `CMD`는 지워집니다.

```bash
docker run --rm --entrypoint date dw-c-order:1.0
```

```text
Tue Dec  1 02:19:08 UTC 2026
```

`--entrypoint`에는 프로그램 이름 하나만 줄 수 있습니다. 인자는 이미지 이름 **뒤에** 씁니다.

```bash
docker run --rm --entrypoint ls dw-c-order:1.0 /etc/alpine-release
```

```text
/etc/alpine-release
```

```mermaid
flowchart LR
  ep["ENTRYPOINT<br/>echo 주문:"] --> run["실제 실행<br/>echo 주문: 아메리카노"]
  cmd["CMD<br/>아메리카노"] --> run
  arg["docker run 이미지 카페라테"] -.->|"CMD를 바꿈"| cmd
  oe["--entrypoint date"] -.->|"ENTRYPOINT를 바꾸고 CMD를 지움"| ep
```

### 조합 표

`ENTRYPOINT`와 `CMD`를 각각 어떤 형식으로 썼는지에 따라 실제 실행되는 명령이 정해집니다. Docker 공식 문서의 표를 이 레슨의 예로 옮겼습니다.

| | `CMD` 없음 | `CMD ["아메리카노"]` | `CMD echo 아메리카노` (셸 형식) |
|---|---|---|---|
| `ENTRYPOINT` 없음 | 오류(실행할 것 없음, 베이스 이미지 것을 물려받음) | `아메리카노` (프로그램으로 실행) | `/bin/sh -c "echo 아메리카노"` |
| `ENTRYPOINT ["echo", "주문:"]` | `echo 주문:` | `echo 주문: 아메리카노` | `echo 주문: /bin/sh -c "echo 아메리카노"` |
| `ENTRYPOINT echo 주문:` (셸 형식) | `/bin/sh -c "echo 주문:"` | `/bin/sh -c "echo 주문:"` (CMD 무시) | `/bin/sh -c "echo 주문:"` (CMD 무시) |

핵심 규칙 세 가지입니다.

1. **`ENTRYPOINT`는 exec 형식으로 씁니다.** 셸 형식 `ENTRYPOINT`는 `CMD`와 `docker run` 인자를 모두 무시합니다.
2. `ENTRYPOINT` exec + `CMD` exec 조합이 "고정 프로그램 + 바꿀 수 있는 기본 인자"를 만드는 정석입니다.
3. `ENTRYPOINT` exec + `CMD` 셸 형식은 `/bin/sh -c ...`가 인자로 붙는 이상한 결과가 되므로 쓰지 않습니다.

셸 형식 `ENTRYPOINT`가 인자를 무시하는 것을 확인합니다.

```dockerfile [Dockerfile.entshell]
FROM alpine:3.20
ENTRYPOINT echo "주문:"
CMD ["아메리카노"]
```

```bash
docker build -q -f Dockerfile.entshell -t dw-c-order:shell .
docker run --rm dw-c-order:shell 카페라테
docker image inspect dw-c-order:shell --format '{{json .Config.Entrypoint}} {{json .Config.Cmd}}'
```

```text
주문:
["/bin/sh","-c","echo \"주문:\""] ["아메리카노"]
```

`CMD`(`아메리카노`)와 `docker run`의 인자(`카페라테`) 모두 출력되지 않았습니다. 실제 실행은 `/bin/sh -c 'echo "주문:"' 아메리카노`인데, `sh -c`는 문자열 뒤의 인자를 `$0`, `$1`로만 받고 쓰지 않기 때문입니다.

### 공식 이미지는 어떻게 쓰나: nginx

```bash
docker image inspect nginx:1.27-alpine --format '{{json .Config.Entrypoint}} {{json .Config.Cmd}} {{.Config.StopSignal}}'
```

```text
["/docker-entrypoint.sh"] ["nginx","-g","daemon off;"] SIGQUIT
```

- `ENTRYPOINT ["/docker-entrypoint.sh"]`: 시작 전 준비(설정 템플릿 처리 등)를 하는 스크립트입니다. 마지막 줄에서 `exec "$@"`로 받은 인자(= `CMD`)를 실행하며 자기 자신을 바꿉니다.
- `CMD ["nginx", "-g", "daemon off;"]`: 기본으로 nginx를 실행합니다. `daemon off;`는 nginx를 백그라운드로 보내지 말고 앞에서 계속 실행하라는 옵션입니다. 컨테이너에서는 PID 1이 끝나면 컨테이너가 끝나므로 **포그라운드 실행이 필수**입니다.
- `StopSignal SIGQUIT`: `STOPSIGNAL` 명령으로 `docker stop`이 보낼 신호를 바꿔 두었습니다. nginx는 SIGQUIT을 받으면 처리 중인 요청을 마치고 우아하게 끝납니다.

이 구조 덕분에 `docker run nginx:1.27-alpine nginx -T`(설정 출력)처럼 `CMD`만 바꿔도 준비 스크립트는 그대로 거칩니다. 앞의 실습에서 `ENTRYPOINT []`로 비운 이유는, 이 준비 스크립트 없이 우리가 쓴 명령이 PID 1이 되는 모습을 그대로 보려는 것이었습니다.

### 언제 무엇을 쓰나

| 상황 | 권장 |
|---|---|
| 웹 서버·API처럼 실행할 것이 하나이고, 가끔 디버깅용으로 다른 명령을 실행하고 싶다 | `CMD` exec 형식만 |
| CLI 도구처럼 "이 프로그램 + 사용자가 주는 인자" 구조 | `ENTRYPOINT` exec + `CMD` 기본 인자 |
| 시작 전에 준비 작업(설정 파일 생성, 대기)이 필요 | `ENTRYPOINT ["/entrypoint.sh"]` + `CMD [...]`, 스크립트 끝은 `exec "$@"` |
| 환경 변수 확장(`$PORT`)이 꼭 필요 | `CMD ["sh", "-c", "exec myapp --port $PORT"]`처럼 셸을 명시하고 `exec` 사용 |

## 자주 하는 실수

### 실수 1: docker stop이 항상 10초 걸림

```text
real	0m10.759s
```

- **원인**: PID 1이 셸이라 SIGTERM이 앱에 전달되지 않습니다. `docker exec 컨테이너 ps -o pid,args`로 PID 1을 확인합니다.
- **해결**: `CMD`를 exec 형식으로 쓰고, 시작 스크립트 마지막 줄에 `exec`를 붙입니다. 앱 자체가 SIGTERM을 처리하지 않는다면 `docker run --init`을 함께 씁니다. 종료 코드가 `137`이면 강제 종료된 것입니다.

### 실수 2: ENTRYPOINT가 있는 이미지에 명령을 줌

01 레슨의 `dw-c-menu`처럼 `CMD`만 있는 이미지는 `docker run 이미지 cat ...`으로 덮어쓸 수 있었습니다. 그런데 `ENTRYPOINT`가 있는 이미지에서 같은 방식으로 셸을 열려고 하면 셸이 실행되지 않고 엔트리포인트의 인자로 들어갑니다. 반대로, 실행할 수 없는 문자열을 명령 자리에 넣으면 이런 오류가 납니다.

```bash
docker run --rm dw-c-menu:1.0 --help
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "--help": executable file not found in $PATH: unknown.
```

- **원인**: `dw-c-menu`에는 `ENTRYPOINT`가 없으므로 `--help`가 `CMD`를 대신해 **실행할 프로그램 이름**이 되었고, 그런 프로그램이 없습니다.
- **해결**: 이미지가 `ENTRYPOINT`를 가지는지 `docker image inspect 이미지 --format` 으로 먼저 봅니다(Entrypoint, Cmd 필드). 인자만 바꾸고 싶은 CLI 이미지라면 `ENTRYPOINT`를 두도록 Dockerfile을 바꾸고, 엔트리포인트를 건너뛰어 셸을 열고 싶으면 `docker run --rm -it --entrypoint sh 이미지`를 씁니다.

### 실수 3: exec 형식에서 환경 변수가 안 풀림

```dockerfile
CMD ["echo", "$SHOP_NAME"]
```

- **현상**: `$SHOP_NAME`이 값이 아니라 글자 그대로 출력됩니다.
- **원인**: exec 형식은 셸을 거치지 않으므로 `$` 확장이 일어나지 않습니다.
- **해결**: `CMD ["sh", "-c", "echo $SHOP_NAME"]`처럼 셸을 명시합니다. 오래 실행되는 앱이면 `exec`를 붙입니다(`"exec myapp --name $SHOP_NAME"`).

### 실수 4: 작은따옴표로 쓴 exec 형식

```dockerfile
CMD ['nginx', '-g', 'daemon off;']
```

```bash
docker run --rm dw-c-sq:1.0
```

```text
/bin/sh: [nginx,: not found
```

- **현상**: 위 오류와 함께 컨테이너가 바로 끝납니다(종료 코드 127 = 명령을 찾지 못함).
- **원인**: JSON은 큰따옴표만 허용합니다. JSON으로 읽을 수 없으면 Docker는 이 줄을 셸 형식 문자열로 취급해 `/bin/sh -c "['nginx', ..."`를 실행합니다.
- **해결**: 반드시 큰따옴표를 씁니다. 오류 문구는 베이스 이미지의 셸에 따라 조금 다를 수 있습니다.

### 실수 5: 앱을 백그라운드로 실행함

```dockerfile
CMD nginx
```

- **현상**: 컨테이너가 시작하자마자 `Exited (0)`으로 끝납니다.
- **원인**: nginx는 기본적으로 자신을 백그라운드(데몬)로 보내고 원래 프로세스는 끝납니다. PID 1이 끝났으므로 컨테이너도 끝납니다.
- **해결**: 포그라운드 옵션(`nginx -g "daemon off;"`, 다른 서버는 `--foreground` 같은 옵션)으로 실행합니다. 공식 이미지의 `CMD`를 참고하면 좋습니다.

## 직접 해 보기

### 문제 1 ⭐ 형식 구별

다음 중 셸을 거쳐 실행되는 것을 모두 고르세요.

1. `CMD ["node", "server.js"]`
2. `CMD node server.js`
3. `ENTRYPOINT ["/entrypoint.sh"]` (내용은 `#!/bin/sh` 스크립트)
4. `RUN apk add curl`

::: details 정답 보기
2, 3, 4입니다. 2와 4는 셸 형식이라 `/bin/sh -c`로 실행됩니다. 3은 exec 형식이지만 실행하는 파일이 셸 스크립트라 셸이 PID 1이 됩니다(스크립트 끝에 `exec`가 필요한 이유).
:::

### 문제 2 ⭐ 인자 바꾸기

`dw-c-order:1.0`으로 `주문: 녹차 2잔`을 출력해 보세요. 그리고 `--entrypoint`로 `주문:` 없이 `녹차`만 출력해 보세요.

::: details 정답 보기
```bash
docker run --rm dw-c-order:1.0 녹차 2잔
docker run --rm --entrypoint echo dw-c-order:1.0 녹차
```
:::

### 문제 3 ⭐⭐ 10초 고치기

`start.sh`를 고치지 않고 `Dockerfile.script`만 바꿔서 `docker stop`이 1초 안에 끝나게 하려면 어떻게 할까요?

::: details 정답 보기
스크립트를 거치지 않는 방법이 가장 간단합니다.

```dockerfile
CMD ["/start-exec.sh"]
```

또는 스크립트의 일을 Dockerfile로 옮겨 `CMD ["nginx", "-g", "daemon off;"]`로 실행합니다. `start.sh` 자체를 쓰려면 마지막 줄에 `exec`를 붙이는 것이 정답입니다. `--init`만으로는 해결되지 않는 것을 이 레슨에서 확인했습니다.
:::

### 문제 4 ⭐⭐ 종료 코드 읽기

`--rm` 없이 `dw-c-shell:2.0`을 실행하고 `docker stop` 한 뒤 `docker ps -a --filter name=dw-c-shell`의 STATUS를 확인하세요. `dw-c-exec:1.0`은 어떤가요? 확인 후 컨테이너를 지웁니다.

::: details 정답 보기
`dw-c-shell:2.0`은 `Exited (137)`(SIGKILL로 강제 종료), `dw-c-exec:1.0`은 nginx가 SIGTERM을 받아 스스로 끝나므로 137이 아닌 코드(보통 `0`)로 끝납니다. 지우기:

```bash
docker rm dw-c-shell dw-c-exec
```
:::

### 문제 5 ⭐⭐⭐ 엔트리포인트 스크립트 만들기

`ENTRYPOINT ["/entrypoint.sh"]` + `CMD ["nginx", "-g", "daemon off;"]` 구조로, 시작할 때 `SHOP_NAME` 환경 변수를 출력한 뒤 `CMD`를 실행하는 이미지를 만들어 보세요. `docker run 이미지 nginx -v`도 동작해야 합니다.

::: details 정답 보기
```sh [entrypoint.sh]
#!/bin/sh
set -e
echo "가게 이름: ${SHOP_NAME:-한빛 카페}"
exec "$@"
```

```dockerfile
FROM nginx:1.27-alpine
COPY --chmod=755 entrypoint.sh /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
```

`"$@"`는 스크립트가 받은 인자 전체(= `CMD` 또는 `docker run`의 인자)입니다. `exec`로 실행하므로 nginx가 PID 1이 됩니다. `docker run --rm 이미지 nginx -v`는 이름을 출력한 뒤 nginx 버전을 출력하고 끝납니다.
:::

## 확인 퀴즈

1. 셸 형식 `CMD`는 이미지에 어떤 모양으로 저장되나요?
2. `docker stop`은 어떤 프로세스에게 어떤 신호를 보내고, 몇 초 뒤에 강제 종료하나요?
3. 시작 스크립트 마지막 줄의 `exec`는 무엇을 하나요?
4. `ENTRYPOINT ["echo", "주문:"]`, `CMD ["아메리카노"]`인 이미지를 `docker run 이미지 녹차`로 실행하면?
5. 종료 코드 137은 무엇을 뜻하나요?

::: details 정답 보기
1. `["/bin/sh","-c","명령 문자열"]`
2. PID 1에게 SIGTERM을 보내고(이미지에 `STOPSIGNAL`이 있으면 그 신호), 기본 10초 뒤에 SIGKILL을 보냅니다.
3. 셸 프로세스를 새로 만들지 않고 셸 자신을 그 명령으로 바꿔, 그 명령이 PID 1을 이어받게 합니다.
4. `주문: 녹차`가 출력됩니다. 인자는 `CMD`만 바꿉니다.
5. 128 + 9(SIGKILL), 즉 강제로 종료되었다는 뜻입니다.
:::

## 정리

- 셸 형식은 `/bin/sh -c`를 거치고, exec 형식(큰따옴표 JSON 배열)은 프로그램을 바로 실행합니다.
- `docker stop`은 PID 1에게만 SIGTERM을 보내고 10초 뒤 SIGKILL합니다. 셸이 PID 1이면 앱이 신호를 못 받아 10초가 걸리고 `Exited (137)`로 끝납니다.
- 시작 스크립트의 마지막 줄은 `exec`로 앱을 실행합니다. `--init`은 중간에 낀 셸 문제까지 풀지는 못합니다.
- `ENTRYPOINT`는 고정 프로그램, `CMD`는 기본 인자입니다. 둘 다 exec 형식으로 씁니다.
- `docker run 이미지 인자`는 `CMD`를, `--entrypoint`는 `ENTRYPOINT`를 바꿉니다(이때 `CMD`는 지워짐).

## 다음 단계

지금까지 이미지를 몇 번 빌드하면서 `CACHED`를 자주 봤습니다. 캐시가 언제 쓰이고 언제 깨지는지, Dockerfile 순서를 바꾸면 빌드가 얼마나 빨라지는지, `.dockerignore`가 빌드 컨텍스트를 얼마나 줄이는지 [레이어와 빌드 캐시, .dockerignore](./04-layers-cache)에서 실제로 측정합니다.
