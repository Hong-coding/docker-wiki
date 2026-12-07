---
title: '트러블슈팅: 포트 충돌 · 권한 · 컨테이너가 바로 죽을 때'
---

# 트러블슈팅: 포트 충돌 · 권한 · 컨테이너가 바로 죽을 때

<LessonMeta level="마스터" :minutes="60" prev="Part 9에서 여러 서버에 컨테이너를 나눠 띄우는 오케스트레이션의 필요성과 Swarm, Kubernetes로 넘어가는 다리를 배웠습니다." />

## 이번에 배울 것

- 어떤 문제든 같은 순서로 보는 **진단 5단계**: `ps -a` → `logs` → `inspect`(State·ExitCode) → `exec` → `events`
- **포트 충돌**: `port is already allocated`를 직접 재현하고, 포트를 쓰는 컨테이너·프로세스를 찾는 법(Windows `netstat -ano`, `Get-NetTCPConnection` / 리눅스 `ss`, `lsof`)
- 포트는 열렸는데 접속이 안 될 때: 앱이 컨테이너 안에서 `127.0.0.1`에만 묶인 경우
- **이름 충돌**: `Conflict. The container name ... is already in use`
- **권한 문제**: 볼륨·바인드 마운트의 `Permission denied`, `Read-only file system`, 비루트 사용자
- **바로 죽는 컨테이너**: 종료 코드 0·1·125·126·127·137·139·143의 뜻과 실제 재현

## 먼저 알아 둘 것

이 레슨은 아래 명령을 이미 써 봤다고 가정합니다. 처음 보는 것이 있으면 링크한 레슨을 먼저 봅니다.

| 명령 | 하는 일 | 배운 곳 |
|---|---|---|
| `docker ps -a` | 멈춘 것까지 모든 컨테이너 목록 | [컨테이너 수명 주기](../part1-container/02-lifecycle) |
| `docker logs` | 컨테이너가 표준 출력·표준 오류로 낸 로그 | [들여다보기](../part1-container/03-logs-exec-inspect) |
| `docker inspect` | 컨테이너의 모든 설정과 상태를 JSON으로 | [들여다보기](../part1-container/03-logs-exec-inspect) |
| `docker exec` | 실행 중인 컨테이너 안에서 명령 실행 | [들여다보기](../part1-container/03-logs-exec-inspect) |
| `docker events` | Docker 엔진에서 일어난 사건(생성·시작·종료 등)의 기록 | [모니터링](../part6-operations/05-monitoring) |
| `--memory` | 컨테이너 메모리 한도 | [리소스 제한](../part6-operations/02-resource-limits) |

용어 두 개를 먼저 정리합니다.

- **종료 코드(exit code)**: 프로그램이 끝나면서 운영체제에 돌려주는 0~255 사이 숫자입니다. 0은 "정상 종료", 0이 아니면 "무언가 잘못됨"이라는 약속입니다. 컨테이너의 종료 코드는 컨테이너 안 **1번 프로세스(PID 1, 컨테이너를 시작할 때 실행한 바로 그 프로그램)** 의 종료 코드입니다.
- **시그널(signal)**: 운영체제가 프로세스에 보내는 짧은 신호입니다. `SIGTERM`(15, "정리하고 끝내 줘"), `SIGKILL`(9, "지금 당장 끝"), `SIGSEGV`(11, "잘못된 메모리 접근")가 대표적입니다. 시그널로 죽은 프로세스의 종료 코드는 관례상 **128 + 시그널 번호**입니다.

## 비유로 이해하기

컨테이너 문제를 푸는 것은 **동네 병원의 진료 순서**와 비슷합니다.

1. 접수(`docker ps -a`): 환자가 지금 어떤 상태인지 봅니다. 살아 있나, 쓰러졌나, 접수만 하고 진료실에 못 들어갔나.
2. 문진(`docker logs`): 환자가 마지막으로 한 말을 듣습니다. 대부분 여기서 원인이 나옵니다.
3. 검사 결과지(`docker inspect`): 체온·혈압처럼 숫자로 남은 기록을 봅니다. 종료 코드, OOM 여부, 오류 문장, 시작·종료 시각.
4. 직접 진찰(`docker exec`): 환자가 살아 있다면 안으로 들어가 파일·포트·환경 변수를 직접 확인합니다.
5. 병상 일지(`docker events`): 언제 쓰러졌고 몇 번 다시 일어났는지 시간순 기록을 봅니다.

의사가 검사부터 하지 않고 "어디가 아프세요?"부터 묻듯이, 우리도 복잡한 도구보다 **가장 싼 확인부터** 합니다.

## 개념 설명

### 진단 5단계 한눈에 보기

```mermaid
flowchart TD
  start["문제 발생"] --> ps["1 docker ps -a<br/>상태 확인"]
  ps -->|"Up 인데 접속 안 됨"| port["포트 · 바인딩 확인<br/>docker port · exec"]
  ps -->|"Exited"| logs["2 docker logs<br/>마지막 출력"]
  ps -->|"Created"| err["inspect의 State.Error<br/>실행 파일 · 마운트 문제"]
  ps -->|"Restarting"| ev["5 docker events<br/>반복 패턴"]
  logs -->|"로그가 비어 있음"| insp["3 docker inspect<br/>ExitCode · OOMKilled"]
  logs -->|"원인이 보임"| fix["설정 · 코드 수정"]
  insp --> fix
  port --> exec["4 docker exec<br/>안에서 직접 확인"]
  exec --> fix
  err --> fix
  ev --> logs
```

도식은 첫 단계인 `docker ps -a`의 **STATUS 열**에 따라 길이 갈린다는 것을 보여 줍니다. `Up`인데 접속이 안 되면 포트와 바인딩을, `Exited`면 로그를, `Created`에서 멈췄으면 `inspect`의 오류 문장을, `Restarting`을 반복하면 이벤트 기록을 먼저 봅니다. 로그가 비어 있으면 종료 코드와 OOM 여부로 원인을 좁힙니다.

### 1단계: docker ps -a로 상태부터 봅니다

`docker ps`는 **실행 중인 컨테이너만** 보여 줍니다. 바로 죽은 컨테이너는 목록에 없으므로 "컨테이너가 안 만들어졌다"고 오해하기 쉽습니다. 문제가 생기면 항상 `-a`를 붙입니다.

아래는 이 레슨의 실습을 하다가 본 실제 목록입니다(이름이 `dw-g-exit`로 시작하는 것만 골랐습니다).

```bash
docker ps -a --filter name=dw-g-exit --format "table {{.Names}}\t{{.Status}}"
```

```text
NAMES          STATUS
dw-g-exit127   Created
dw-g-exit126   Created
dw-g-exit1     Exited (1) 45 seconds ago
dw-g-exit0     Exited (0) 57 seconds ago
```

STATUS 열을 읽는 법입니다.

| STATUS | 뜻 | 다음에 볼 것 |
|---|---|---|
| `Up 2 minutes` | 실행 중 | 접속 문제라면 포트·바인딩 |
| `Exited (0) ...` | 정상 종료. 할 일을 다 하고 끝났음 | 원래 오래 도는 프로그램이었는지 |
| `Exited (1) ...` 등 0이 아닌 숫자 | 비정상 종료 | `docker logs`, 종료 코드 표 |
| `Created` | 만들어지기만 하고 **시작에 실패** | `docker inspect`의 `State.Error` |
| `Restarting (1) ...` | 재시작 정책 때문에 죽고 살아나기를 반복 | `docker logs`, `docker events` |

::: tip --filter로 내 것만 보기
여러 프로젝트를 함께 쓰는 PC에서는 `docker ps -a`가 길어집니다. `--filter name=dw-`처럼 이름으로 거르거나, `--filter status=exited`로 멈춘 것만 볼 수 있습니다.
:::

```bash
docker ps -a --filter name=dw-g- --filter status=exited --format "table {{.Names}}\t{{.Status}}"
```

```text
NAMES          STATUS
dw-g-ev        Exited (137) 39 seconds ago
dw-g-noinit    Exited (137) 26 hours ago
dw-g-init      Exited (143) 26 hours ago
dw-g-oom       Exited (137) 26 hours ago
dw-g-exit139   Exited (139) 26 hours ago
dw-g-exit1     Exited (1) 26 hours ago
dw-g-exit0     Exited (0) 26 hours ago
```

(출력 일부를 줄였습니다.) 같은 137이라도 원인이 다를 수 있습니다. 아래 종료 코드 절에서 구분합니다.

### 2단계: docker logs로 마지막 말을 듣습니다

컨테이너가 죽었어도 **지우기 전까지는 로그가 남아 있습니다.** 그래서 `--rm`으로 실행한 컨테이너는 죽으면 로그도 함께 사라집니다. 원인을 모를 때는 `--rm`을 빼고 다시 실행해 로그를 봅니다.

```bash
docker logs --tail 3 dw-g-web1
```

```text
2026/11/30 00:53:11 [notice] 1#1: start worker process 40
2026/11/30 00:53:11 [notice] 1#1: start worker process 41
172.17.0.1 - - [30/Nov/2026:00:55:56 +0000] "GET / HTTP/1.1" 200 615 "-" "Mozilla/5.0 (Windows NT; Windows NT 10.0; ko-KR) WindowsPowerShell/5.1.26100.9818" "-"
```

- `--tail 3`: 마지막 3줄만 봅니다. 죽은 컨테이너의 원인은 대개 **마지막 몇 줄**에 있습니다.
- `-f`: 계속 따라가며 봅니다(Ctrl+C로 빠져나옴).
- `--since 10m`: 최근 10분 것만 봅니다.
- `-t`: 각 줄 앞에 시각을 붙입니다.

로그가 **비어 있다면** 그 자체가 단서입니다. 앱이 출력을 하기도 전에 죽었거나(실행 파일 문제), 앱이 로그를 파일로만 쓰고 표준 출력에는 쓰지 않는 것입니다.

### 3단계: docker inspect로 숫자를 봅니다

`docker inspect`의 `State` 부분은 컨테이너가 어떻게 끝났는지 기록한 결과지입니다. JSON 전체는 길어서, 템플릿으로 `State`만 꺼냅니다.

```bash
docker inspect --format "{{json .State}}" dw-g-oom
```

```text
{"Status":"exited","Running":false,"Paused":false,"Restarting":false,"OOMKilled":true,"Dead":false,"Pid":0,"ExitCode":137,"Error":"","StartedAt":"2026-11-30T00:58:22.655326255Z","FinishedAt":"2026-11-30T00:58:23.493046281Z"}
```

| 필드 | 뜻 |
|---|---|
| `Status` | `created`, `running`, `exited`, `restarting` 등 |
| `ExitCode` | 1번 프로세스의 종료 코드 |
| `OOMKilled` | 메모리 한도를 넘어 커널이 강제로 죽였으면 `true` |
| `Error` | 시작 단계에서 난 오류 문장(시작 실패일 때만 채워짐) |
| `StartedAt` / `FinishedAt` | 시작·종료 시각(UTC). 둘의 차이가 1초 안쪽이면 "바로 죽은" 것 |

여러 컨테이너를 한 번에 비교할 때는 필요한 필드만 한 줄로 찍습니다.

```bash
docker inspect --format "{{.Name}} {{.State.Status}} exit={{.State.ExitCode}} err={{.State.Error}}" dw-g-exit127 dw-g-exit126 dw-g-exit1
```

```text
/dw-g-exit127 created exit=127 err=failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "nosuchcmd": executable file not found in $PATH: unknown
/dw-g-exit126 created exit=126 err=failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "/etc/hosts": permission denied: unknown
/dw-g-exit1 exited exit=1 err=
```

`Created` 상태인 두 컨테이너는 `Error`에 원인이 그대로 적혀 있고, 앱이 직접 실패한 `dw-g-exit1`은 `Error`가 비어 있습니다. **`Error`가 채워져 있으면 Docker·런타임 단계의 실패, 비어 있으면 앱 단계의 실패**라고 기억하면 됩니다.

### 4단계: docker exec로 안에 들어가 봅니다

컨테이너가 **살아 있을 때만** 씁니다. 죽은 컨테이너에 `exec`를 하면 이렇게 됩니다.

```bash
docker exec dw-g-exit0 ls
```

```text
Error response from daemon: container dc2148d288958b2d792b174047993d6e92d6adac06c69d58d73a48a1f6b1d02d is not running
```

살아 있는 컨테이너라면 안에서 자주 확인하는 것은 다음과 같습니다.

```bash
docker exec dw-g-web1 env                 # 환경 변수가 제대로 들어갔나
docker exec dw-g-web1 ls -l /usr/share/nginx/html   # 파일이 제자리에 있나
docker exec dw-g-web1 netstat -tln        # 어느 주소·포트에서 기다리나
docker exec -it dw-g-web1 sh              # 셸로 들어가 직접 둘러보기
```

죽은 컨테이너의 파일을 보고 싶으면, 같은 이미지로 **명령만 바꿔** 새 컨테이너를 띄웁니다. 예: `docker run --rm -it --entrypoint sh <이미지>`. 원래 앱 대신 셸이 뜨므로 파일과 설정을 마음껏 볼 수 있습니다.

### 5단계: docker events로 시간순 기록을 봅니다

`docker events`는 엔진에서 일어난 사건을 시간순으로 보여 줍니다. 보통은 실시간으로 흘려보지만, `--since`와 `--until`을 주면 지난 기록을 보고 끝납니다. 아래는 메모리 32MB 한도로 메모리를 계속 먹는 컨테이너를 실행한 직후의 기록입니다.

```bash
docker events --since 5m --until 0s --filter container=dw-g-ev --format "{{.Type}} {{.Action}}"
```

```text
container create
container attach
container start
container oom
container die
```

`oom` 사건 바로 다음에 `die`가 있으므로 "메모리 부족으로 죽었다"가 기록으로 확인됩니다. 재시작 정책이 걸린 컨테이너라면 `start` → `die` → `start` → `die`가 반복되는 모습으로 보입니다.

::: info events 기록은 영원하지 않습니다
엔진이 메모리에 들고 있는 최근 사건만 보여 주므로 오래된 사건은 나오지 않을 수 있습니다. 이 위키 환경에서도 하루 지난 컨테이너의 사건은 나오지 않았습니다. 사고 직후에 바로 확인하는 것이 좋습니다.
:::

### 포트 충돌: port is already allocated

**포트 매핑(`-p 호스트포트:컨테이너포트`)** 은 호스트의 포트 하나를 컨테이너에 연결합니다. 호스트의 한 포트는 한 번에 한 곳에만 연결할 수 있으므로, 같은 호스트 포트를 두 컨테이너가 쓰려고 하면 두 번째가 실패합니다.

```bash
docker run -d --name dw-g-web1 -p 9380:80 nginx:1.27-alpine
docker run -d --name dw-g-web2 -p 9380:80 nginx:1.27-alpine
```

```text
6f362d8570a857068337de0bb07c944323963e9bc2043df13cf87e13953ef74c
0e51a0db0b1a7678fc18f7cc6de0d0a5fb3d57efb1e9fa510c5a19d23e0886a8
docker: Error response from daemon: driver failed programming external connectivity on endpoint dw-g-web2 (0dd7826ef7411f7cf61c1042a1ccbcd2dfa7db4570bfe60163d925ff3a5a740d): Bind for 0.0.0.0:9380 failed: port is already allocated.
```

눈여겨볼 점이 세 가지 있습니다.

1. 두 번째 명령도 **컨테이너 ID를 먼저 찍었습니다.** 컨테이너는 만들어졌고, 시작하면서 포트를 연결하다 실패한 것입니다.
2. 그래서 `dw-g-web2`는 지워지지 않고 `Created` 상태로 남습니다. 같은 이름으로 다시 실행하면 이번에는 이름 충돌이 납니다.
3. `docker run`의 종료 코드는 125입니다. 125는 **Docker 자신이 실패**했다는 뜻입니다(종료 코드 표 참고).

```bash
docker ps -a --filter name=dw-g- --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

```text
NAMES       STATUS          PORTS
dw-g-web2   Created         
dw-g-web1   Up 16 seconds   0.0.0.0:9380->80/tcp
```

해결은 둘 중 하나입니다.

- 다른 호스트 포트를 씁니다: `docker rm dw-g-web2` 후 `-p 9381:80`으로 다시 실행.
- 포트를 쓰던 쪽을 멈춥니다: `docker stop dw-g-web1`.

#### 누가 포트를 쓰고 있는지 찾기

컨테이너끼리 충돌이라면 `docker ps`의 PORTS 열로 찾을 수 있습니다. 컨테이너가 많으면 포트 번호로 거릅니다.

```bash
docker ps --filter publish=9380 --format "{{.Names}} {{.Ports}}"
```

포트를 쓰는 쪽이 **Docker가 아닌 일반 프로그램**일 수도 있습니다. 이때는 운영체제 도구로 찾습니다. 아래는 PowerShell에서 9381번 포트로 연습용 리스너를 열어 두고 찾아본 실제 출력입니다.

::: code-group

```powershell [PowerShell]
netstat -ano | Select-String ':9381 '
Get-NetTCPConnection -LocalPort 9381 -State Listen |
  Select-Object LocalAddress, LocalPort, State, OwningProcess
Get-Process -Id 42920 | Select-Object Id, ProcessName
```

```bash [bash (Linux)]
sudo ss -ltnp 'sport = :9381'
sudo lsof -iTCP:9381 -sTCP:LISTEN
```

:::

```text
  TCP    0.0.0.0:9381           0.0.0.0:0              LISTENING       42920

LocalAddress LocalPort  State OwningProcess
------------ ---------  ----- -------------
0.0.0.0           9381 Listen         42920

   Id ProcessName
   -- -----------
42920 powershell
```

- `netstat -ano`: 모든(`-a`) 연결을 숫자로(`-n`) 보여 주고, 맨 끝 열에 프로세스 번호(PID, `-o`)를 붙입니다.
- `Get-NetTCPConnection`: PowerShell 방식입니다. `OwningProcess`가 PID입니다.
- `Get-Process -Id`: PID로 프로그램 이름을 찾습니다. 위 결과는 연습용 리스너를 연 PowerShell 자신입니다.
- 리눅스의 `ss -ltnp`(listen·tcp·숫자·process)와 `lsof -iTCP:포트`는 같은 일을 합니다. 다른 사용자의 프로세스는 `sudo`가 있어야 보입니다. 이 위키 환경(Windows)에서는 리눅스 명령을 실행하지 않았습니다.

Docker Desktop이 연 포트는 Windows에서 보면 Docker의 백엔드 프로세스가 연 것으로 보입니다. 같은 방법으로 9380을 조회했을 때의 실제 결과입니다.

```text
LocalAddress LocalPort  State OwningProcess
------------ ---------  ----- -------------
::1               9380 Listen         39760
::                9380 Listen         29640
```

PID 29640은 `com.docker.backend`, 39760은 `wslrelay`였습니다. 즉 **포트 주인이 Docker 관련 프로세스로 나오면 컨테이너가 쓰는 포트**이므로 `docker ps`에서 찾으면 됩니다.

::: warning Windows에서는 충돌이 오류로 바로 드러나지 않을 수도 있습니다
이 위키 환경(Docker Desktop, Engine 25.0.3)에서 Windows 프로그램이 9381을 쓰고 있는 상태로 `docker run -p 9381:80`을 실행했더니, 오류 없이 컨테이너가 떴습니다. 반대로 컨테이너가 9380을 쓰는 상태에서 Windows 프로그램이 `0.0.0.0:9380`을 여는 것도 성공했습니다. Windows는 IPv4·IPv6 주소별로 따로 포트를 열 수 있어서 이런 일이 생깁니다. 이때 `localhost:9381`로 접속하면 **어느 쪽이 응답할지 예측하기 어렵습니다.** Docker Desktop 버전과 설정에 따라 `ports are not available` 같은 오류가 나기도 합니다. "포트는 매핑됐는데 엉뚱한 응답이 온다"면 `netstat -ano`로 같은 포트를 연 프로세스가 둘 이상인지 확인합니다.
:::

### 포트는 열렸는데 접속이 안 될 때: 127.0.0.1에 묶인 앱

`docker ps`에 `0.0.0.0:9384->8080/tcp`가 보이는데도 접속이 안 되는 흔한 원인은, **앱이 컨테이너 안에서 `127.0.0.1`(자기 자신만 받는 주소)에서만 기다리는 것**입니다. 포트 매핑으로 들어온 요청은 컨테이너의 네트워크 장치(예: `172.17.0.x`)로 들어오는데, 앱은 `127.0.0.1`만 듣고 있으니 받을 수 없습니다.

busybox의 작은 웹 서버로 재현했습니다.

```bash
docker run -d --name dw-g-lo -p 9384:8080 busybox:1.36 httpd -f -p 127.0.0.1:8080
curl -sS -m 5 http://localhost:9384/
```

```text
curl: (52) Empty reply from server
```

안에서 확인하면 원인이 바로 보입니다.

```bash
docker exec dw-g-lo netstat -tln
```

```text
Active Internet connections (only servers)
Proto Recv-Q Send-Q Local Address           Foreign Address         State       
tcp        0      0 127.0.0.1:8080          0.0.0.0:*               LISTEN      
```

`Local Address`가 `127.0.0.1:8080`입니다. 앱 설정을 `0.0.0.0:8080`(모든 주소에서 받기)으로 바꾸면 해결됩니다. Node.js의 `app.listen(3000, '127.0.0.1')`, 개발 서버의 `--host` 옵션, Spring Boot의 `server.address`처럼 언어마다 설정 이름이 다릅니다.

```mermaid
flowchart LR
  pc["브라우저 · curl<br/>localhost:9384"] -->|"포트 매핑"| eth["컨테이너 eth0<br/>172.17.0.x:8080"]
  eth -->|"받는 앱 없음"| x["연결 끊김"]
  lo["컨테이너 lo<br/>127.0.0.1:8080"] --> app["httpd"]
```

도식처럼 요청은 컨테이너의 `eth0` 쪽으로 들어오는데 앱은 `lo`(루프백) 쪽에만 붙어 있어 둘이 만나지 못합니다.

### 이름 충돌: The container name is already in use

컨테이너 이름은 엔진 안에서 하나뿐이어야 합니다. **멈춘 컨테이너도 이름을 계속 차지합니다.** 그래서 어제 실습한 컨테이너를 지우지 않고 같은 명령을 다시 치면 이 오류를 만납니다.

```bash
docker run -d --name dw-g-web1 -p 9382:80 nginx:1.27-alpine
```

```text
docker: Error response from daemon: Conflict. The container name "/dw-g-web1" is already in use by container "6f362d8570a857068337de0bb07c944323963e9bc2043df13cf87e13953ef74c". You have to remove (or rename) that container to be able to reuse that name.
See 'docker run --help'.
```

해결은 메시지가 말한 그대로입니다.

- 지운다: `docker rm dw-g-web1`(실행 중이면 `docker stop` 후 `rm`, 또는 `docker rm -f`)
- 이름을 바꾼다: `docker rename dw-g-web1 dw-g-web1-old`
- 처음부터 `--rm`을 붙여 실행하면 끝날 때 자동으로 지워져 이 문제가 줄어듭니다.

실행 중인 컨테이너를 그냥 `rm`하면 이렇게 거절됩니다.

```bash
docker rm dw-g-web1
```

```text
Error response from daemon: cannot remove container "/dw-g-web1": container is running: stop the container before removing or force remove
```

::: danger docker rm -f는 되돌릴 수 없습니다
`docker rm -f`는 실행 중인 컨테이너를 강제로 죽이고 지웁니다. 컨테이너 안에만 있던 데이터(볼륨에 넣지 않은 것)는 함께 사라집니다. 이름이 정말 내 실습용인지 확인하고 씁니다.
:::

Compose에서도 `container_name:`을 직접 정해 두면 같은 이름이 남아 있을 때 똑같이 충돌합니다. Compose가 붙이는 이름(`프로젝트-서비스-1`)을 그대로 쓰면 이런 충돌이 적습니다.

### 권한 문제: Permission denied와 Read-only file system

#### 비루트 사용자로 볼륨에 쓸 때

[비루트 사용자](../part7-security/02-non-root)로 실행하는 것은 좋은 습관이지만, 새로 만든 볼륨은 기본적으로 **root가 주인**입니다. UID(사용자 번호) 1000으로 쓰려고 하면 거절됩니다.

```bash
docker volume create dw-g-data
docker run --rm --user 1000:1000 -v dw-g-data:/data alpine:3.20 touch /data/a.txt
```

```text
touch: /data/a.txt: Permission denied
```

해결 방법은 상황에 따라 고릅니다.

| 방법 | 예 | 언제 |
|---|---|---|
| 이미지에서 폴더 주인을 미리 바꿔 둠 | Dockerfile에 `RUN mkdir /data && chown 1000:1000 /data` 후 `USER 1000` | 내가 이미지를 만들 때. 빈 볼륨을 처음 붙이면 이미지 폴더의 주인·권한이 볼륨에 복사됨 |
| 한 번만 root로 주인 변경 | `docker run --rm -v dw-g-data:/data alpine:3.20 chown 1000:1000 /data` | 이미 만들어진 볼륨 |
| 공식 이미지가 정한 UID 사용 | 이미지 문서에 적힌 사용자로 실행 | postgres, nginx 같은 공식 이미지 |

`chmod 777`로 모두에게 쓰기 권한을 주는 것은 빠르지만 보안상 권하지 않습니다.

#### 읽기 전용으로 붙인 마운트

`:ro`를 붙여 마운트하면 컨테이너 안에서는 쓸 수 없습니다. 오류 문장이 `Permission denied`가 아니라 `Read-only file system`이라는 점이 다릅니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)/site":/site:ro alpine:3.20 touch /site/b.txt
```

```powershell [PowerShell]
docker run --rm -v "${PWD}/site:/site:ro" alpine:3.20 touch /site/b.txt
```

:::

```text
touch: /site/b.txt: Read-only file system
```

의도한 읽기 전용이라면 앱이 쓰는 경로를 다른 곳(볼륨이나 tmpfs)으로 바꾸고, 실수라면 `:ro`를 뺍니다.

#### Windows 바인드 마운트의 권한

Docker Desktop(Windows)에서 Windows 폴더를 바인드 마운트하면, 리눅스 쪽에서는 **모든 파일이 root 소유에 `rwxrwxrwx`로 보이고 누구나 쓸 수 있습니다.** 같은 폴더를 UID 1000으로 붙여 본 실제 결과입니다.

```bash
docker run --rm --user 1000:1000 -v "C:\docker-practice\site:/site" alpine:3.20 sh -c "ls -ln /site; touch /site/c.txt && echo ok"
```

```text
total 0
-rwxrwxrwx    1 0        0                3 Dec  1 02:56 index.html
ok
```

그래서 **Windows에서는 되던 것이 리눅스 서버에서는 `Permission denied`** 가 나는 일이 생깁니다. 리눅스에서는 호스트 파일의 실제 UID·권한이 그대로 보이기 때문입니다. 리눅스 서버에 배포하기 전에 컨테이너가 어떤 UID로 도는지(`docker exec <이름> id`), 호스트 폴더의 주인이 누구인지(`ls -ln`) 맞춰 봅니다. 이 위키 환경에서는 리눅스 호스트 실습을 하지 않았습니다.

::: info Windows 파일 공유
예전 Hyper-V 기반 Docker Desktop은 설정에서 드라이브 공유(File sharing)를 켜야 바인드 마운트가 됐습니다. WSL2 기반에서는 Windows 드라이브가 자동으로 공유되므로 보통 따로 설정할 것이 없습니다. 회사 PC에서 보안 정책으로 특정 폴더 접근이 막혀 있으면 마운트한 폴더가 비어 보이거나 오류가 날 수 있습니다. 이때는 IT 담당 부서에 정책을 확인합니다.
:::

#### 없는 경로를 --mount로 붙일 때

`-v`는 호스트에 없는 경로를 주면 빈 폴더를 만들어 붙이지만, `--mount type=bind`는 **없으면 거절**합니다.

```bash
docker run --rm --mount type=bind,src=/dw-g-nope,dst=/x alpine:3.20 true
```

```text
docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /dw-g-nope.
See 'docker run --help'.
```

경로 오타를 일찍 잡아 주므로 `--mount`가 더 안전합니다.

### 바로 죽는 컨테이너와 종료 코드

#### 종료 코드 표

| 코드 | 뜻 | 대표 원인 | 이 위키에서 재현 |
|---|---|---|---|
| 0 | 정상 종료 | 할 일이 끝남. 웹 서버 대신 짧은 명령을 실행함 | 했음 |
| 1 | 앱이 오류로 끝남(일반 오류) | 설정 파일 없음, 연결 실패, 예외 | 했음 |
| 125 | **Docker 자신**이 실패 | 잘못된 옵션, 포트·이름 충돌, 마운트 오류 | 했음 |
| 126 | 실행 파일은 찾았으나 **실행할 수 없음** | 실행 권한 없음, 디렉터리를 실행 | 했음 |
| 127 | 실행 파일을 **찾지 못함** | 명령 오타, 이미지에 없는 프로그램, PATH 문제 | 했음 |
| 137 | 128+9, **SIGKILL**로 죽음 | 메모리 한도 초과(OOM), `docker kill`, `docker stop` 유예 시간 초과 | 했음 |
| 139 | 128+11, **SIGSEGV**(잘못된 메모리 접근) | 네이티브 라이브러리 버그, 아키텍처 불일치 | 셸 안에서 했음 |
| 143 | 128+15, **SIGTERM**을 받고 끝남 | `docker stop`에 정상 반응 | 했음 |

125·126·127은 `docker run` 명령 자체의 종료 코드로도 돌아옵니다. 스크립트에서 `docker run`의 결과를 검사할 때 "125면 Docker 설정 문제, 126·127이면 실행할 명령 문제"로 나눌 수 있습니다.

```mermaid
flowchart TD
  ec["종료 코드"] --> z{"0인가"}
  z -->|"예"| done["정상 종료<br/>오래 돌 명령인지 확인"]
  z -->|"아니오"| big{"128보다 큰가"}
  big -->|"예"| sig["시그널로 죽음<br/>코드 - 128 = 시그널 번호"]
  big -->|"아니오"| d{"125 · 126 · 127인가"}
  d -->|"예"| dk["Docker · 실행 파일 문제<br/>inspect의 Error 확인"]
  d -->|"아니오"| app["앱 오류<br/>docker logs 확인"]
  sig --> oom{"OOMKilled true"}
  oom -->|"예"| mem["메모리 한도 늘리기 · 앱 메모리 줄이기"]
  oom -->|"아니오"| kill["kill · stop · 외부 종료 확인"]
```

종료 코드가 0이면 정상, 128보다 크면 시그널, 125~127이면 Docker·실행 파일 문제, 나머지는 앱 자신의 오류로 나누어 봅니다. 137이면 `OOMKilled`로 메모리 문제인지 한 번 더 가립니다.

#### 0: 할 일을 다 해서 끝났습니다

```bash
docker run --name dw-g-exit0 alpine:3.20 true
docker ps -a --filter name=dw-g-exit0 --format "{{.Status}}"
```

```text
Exited (0) 57 seconds ago
```

컨테이너는 **1번 프로세스가 살아 있는 동안만** 살아 있습니다. `alpine` 이미지의 기본 명령은 `/bin/sh`인데, `-d`로 실행하면 입력이 없어 셸이 바로 끝납니다. "백그라운드로 띄웠는데 바로 꺼졌어요"의 가장 흔한 원인입니다. 웹 서버처럼 계속 도는 프로그램을 1번 프로세스로 실행해야 합니다.

#### 1: 앱이 스스로 실패를 알렸습니다

```bash
docker run --name dw-g-exit1 alpine:3.20 ls /nope
```

```text
ls: /nope: No such file or directory
```

종료 코드 1은 너무 흔해서 숫자만으로는 원인을 알 수 없습니다. 반드시 `docker logs`를 봅니다.

#### 126: 실행할 수 없는 파일

```bash
docker run --name dw-g-exit126 alpine:3.20 /etc/hosts
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "/etc/hosts": permission denied: unknown.
```

`/etc/hosts`는 실행 권한이 없는 일반 파일입니다. 실무에서는 `COPY`한 스크립트에 실행 권한을 주지 않았을 때 자주 봅니다. Dockerfile에 `RUN chmod +x /entrypoint.sh`를 넣거나 `COPY --chmod=755`(BuildKit, Dockerfile 문법 1.2 이상)를 씁니다.

#### 127: 실행 파일을 찾지 못함

```bash
docker run --name dw-g-exit127 alpine:3.20 nosuchcmd
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "nosuchcmd": executable file not found in $PATH: unknown.
```

명령 이름 오타, 또는 그 이미지에 프로그램이 없는 경우입니다. 예를 들어 `alpine`에는 `bash`가 없어서 `docker exec -it <이름> bash`가 실패합니다. `sh`를 씁니다.

126·127 모두 앱이 시작조차 못 했으므로 컨테이너는 `Created` 상태로 남고 로그는 비어 있습니다.

#### 137: SIGKILL, 특히 메모리 부족(OOM)

메모리 한도 32MB인 컨테이너에서 메모리를 끝없이 먹는 명령을 실행했습니다(`tail /dev/zero`는 줄바꿈이 없는 입력을 계속 메모리에 쌓습니다). 한도를 작게 걸어 안전하게 재현한 것입니다.

```bash
docker run --name dw-g-oom --memory 32m --memory-swap 32m alpine:3.20 sh -c "tail /dev/zero"
docker inspect --format "Status={{.State.Status}} ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}" dw-g-oom
```

```text
Status=exited ExitCode=137 OOMKilled=true
```

화면에는 아무 메시지도 없이 끝납니다. 커널이 예고 없이 SIGKILL을 보내기 때문에 앱은 로그를 남길 틈이 없습니다. **로그가 비어 있고 137이면 `OOMKilled`부터 봅니다.**

`OOMKilled`가 `false`인 137은 다른 이유의 SIGKILL입니다. 대표적인 경우가 `docker stop`이 기다리다 지쳐 강제 종료한 경우입니다.

#### 143과 137: docker stop에 반응했나

`docker stop`은 먼저 SIGTERM을 보내고, 기본 10초 안에 끝나지 않으면 SIGKILL을 보냅니다. 1번 프로세스가 SIGTERM을 처리하지 않으면 10초를 꼬박 기다린 뒤 137로 끝납니다. 같은 `sleep 300`을 `--init`(작은 init 프로세스가 시그널을 전달해 줌) 유무만 바꿔 멈춰 봤습니다.

```bash
docker run -d --name dw-g-init --init alpine:3.20 sleep 300
docker run -d --name dw-g-noinit alpine:3.20 sleep 300
docker stop dw-g-init      # 약 4.7초 걸림
docker stop dw-g-noinit    # 약 14.2초 걸림
docker ps -a --filter name=dw-g-init --filter name=dw-g-noinit --format "table {{.Names}}\t{{.Status}}"
```

```text
NAMES         STATUS
dw-g-noinit   Exited (137) 2 seconds ago
dw-g-init     Exited (143) 18 seconds ago
```

(걸린 시간은 Git Bash의 `time`으로 잰 값이고 PC마다 다릅니다.) 리눅스 커널은 PID 1에게 처리기가 없는 시그널을 무시하게 하므로, `sleep`이 PID 1이면 SIGTERM을 받아도 죽지 않습니다. `--init`을 주면 init이 PID 1이 되고 `sleep`에게 SIGTERM을 전달해 바로 끝나므로 143이 됩니다. 운영에서 **종료가 늘 10초씩 걸리고 137로 끝난다면** 앱이 SIGTERM을 처리하지 않거나 셸 형식 `CMD`라서 시그널이 앱에 전달되지 않는 것입니다. [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)의 exec 형식을 다시 봅니다.

#### 139: 세그멘테이션 오류

139는 C·C++로 만든 네이티브 프로그램이 잘못된 메모리를 건드렸을 때 납니다. 셸 안에서 자식 프로세스에 SIGSEGV를 보내 셸이 받는 종료 코드를 확인했습니다.

```bash
docker run --name dw-g-exit139 alpine:3.20 sh -c 'sh -c "kill -SEGV \$\$"; echo "child=$?"; exit 139'
```

```text
Segmentation fault
child=139
```

자식이 SIGSEGV로 죽자 셸이 `Segmentation fault`를 찍고 종료 코드 139(128+11)를 받았습니다. 실제 앱에서 139가 나면 다음을 의심합니다.

- 다른 CPU 아키텍처용 바이너리를 억지로 실행함(예: arm64 이미지 위에 amd64 라이브러리)
- 이미지 안의 C 라이브러리 종류가 다름(alpine의 musl과 glibc용 바이너리)
- 네이티브 모듈(Node.js의 C++ 애드온 등)을 다른 환경에서 빌드해 복사함

::: tip PID 1에게 직접 보낸 시그널은 무시될 수 있습니다
같은 실험을 `sh -c 'kill -SEGV $$'`처럼 PID 1 자신에게 보내면 커널이 무시해 종료 코드 0이 나왔습니다. 시그널 실험은 자식 프로세스에게 보내야 결과가 보입니다.
:::

### 진단 결과를 남기는 습관

문제를 풀고 나면 아래 네 줄을 메모해 둡니다. 다음에 같은 문제가 생기면 몇 분 만에 끝납니다.

```text
현상: dw-g-web2 실행 시 포트 9380 bind 실패 (exit 125)
원인: 같은 포트를 dw-g-web1이 사용 중
조치: dw-g-web2를 9381로 변경
재발 방지: 실습 포트 범위를 서비스별로 미리 나눠 적어 둠
```

## 자주 하는 실수

### 1. docker ps만 보고 "컨테이너가 안 만들어졌다"고 판단함

```text
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
```

- **원인**: `docker ps`는 실행 중인 것만 보여 줍니다. 바로 죽은 컨테이너는 목록에 없습니다.
- **해결**: `docker ps -a`로 봅니다. `Exited`나 `Created`로 남아 있을 것입니다.

### 2. --rm으로 실행해서 로그를 볼 수 없음

```text
Error response from daemon: No such container: dw-g-nope
```

- **원인**: `--rm` 컨테이너는 끝나자마자 지워지므로, 죽은 뒤에 `docker logs`를 치면 컨테이너가 없습니다.
- **해결**: 원인을 찾는 동안에는 `--rm`을 빼고 실행합니다. 또는 `-d` 없이 앞에서(foreground) 실행해 출력을 바로 봅니다.

### 3. 포트 충돌 뒤 같은 명령을 다시 쳐서 이름 충돌

```text
docker: Error response from daemon: Conflict. The container name "/dw-g-web2" is already in use by container "...". You have to remove (or rename) that container to be able to reuse that name.
```

- **원인**: 포트 충돌로 실패한 컨테이너가 `Created` 상태로 남아 이름을 차지합니다.
- **해결**: `docker rm dw-g-web2`로 먼저 지우고, 포트를 바꿔 다시 실행합니다.

### 4. OOM인데 앱 버그를 찾느라 시간을 씀

```text
Exited (137) 39 seconds ago
```

- **원인**: 로그가 비어 있어 원인을 모르겠다며 코드를 뒤집니다. 사실은 메모리 한도 초과였습니다.
- **해결**: 137이면 `docker inspect`로 `OOMKilled`를 먼저 봅니다. `true`면 `--memory`를 늘리거나, JVM이라면 힙 크기를 한도에 맞춥니다.

### 5. 컨테이너 안에서 localhost로 다른 컨테이너를 부름

```text
curl: (7) Failed to connect to localhost port 5432
```

- **원인**: 컨테이너 안의 `localhost`는 **그 컨테이너 자신**입니다. DB 컨테이너가 아닙니다.
- **해결**: 같은 사용자 정의 네트워크에 두고 컨테이너 이름(Compose면 서비스 이름)으로 부릅니다. [사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network)를 봅니다.

## 직접 해 보기

실습 포트는 9380~9399, 이름은 `dw-g-`로 시작하게 합니다. 끝나면 만든 것만 지웁니다.

### 문제 1 ⭐ 포트 충돌 재현하고 고치기

`nginx:1.27-alpine`으로 `dw-g-q1a`를 9390 포트에 띄운 뒤, `dw-g-q1b`도 9390에 띄워 오류를 확인하고, `dw-g-q1b`를 9391로 고쳐 두 개 모두 실행되게 하세요.

::: details 정답 보기

```bash
docker run -d --name dw-g-q1a -p 9390:80 nginx:1.27-alpine
docker run -d --name dw-g-q1b -p 9390:80 nginx:1.27-alpine   # port is already allocated
docker rm dw-g-q1b                                           # Created 상태로 남은 것 지우기
docker run -d --name dw-g-q1b -p 9391:80 nginx:1.27-alpine
docker ps --filter name=dw-g-q1 --format "{{.Names}} {{.Ports}}"
docker rm -f dw-g-q1a dw-g-q1b
```

두 번째 실패 뒤 `rm`을 하지 않으면 이름 충돌이 이어서 납니다.
:::

### 문제 2 ⭐ 종료 코드 맞히기

다음 세 명령의 종료 코드를 먼저 예상하고, 실제로 실행해 `docker ps -a`로 확인하세요.

```bash
docker run --name dw-g-q2a alpine:3.20 sh -c "exit 3"
docker run --name dw-g-q2b alpine:3.20 bash
docker run --name dw-g-q2c alpine:3.20 echo hi
```

::: details 정답 보기

- `dw-g-q2a`: 3. 앱(셸)이 직접 3을 돌려줬습니다.
- `dw-g-q2b`: 127. alpine에는 `bash`가 없습니다. 상태는 `Created`.
- `dw-g-q2c`: 0. `hi`를 찍고 정상 종료합니다.

정리: `docker rm dw-g-q2a dw-g-q2b dw-g-q2c`
:::

### 문제 3 ⭐⭐ OOM 확인하기

메모리 한도 32MB로 `tail /dev/zero`를 실행하는 `dw-g-q3` 컨테이너를 만들고, 종료 코드와 `OOMKilled` 값, 그리고 `docker events`에서 `oom` 사건을 확인하세요.

::: details 정답 보기

```bash
docker run --name dw-g-q3 --memory 32m --memory-swap 32m alpine:3.20 sh -c "tail /dev/zero"
docker inspect --format "{{.State.ExitCode}} {{.State.OOMKilled}}" dw-g-q3
docker events --since 5m --until 0s --filter container=dw-g-q3 --format "{{.Action}}"
docker rm dw-g-q3
```

`137 true`가 나오고, 사건 목록에 `oom` 다음 `die`가 보입니다. `--memory-swap`을 `--memory`와 같게 주어야 스왑으로 버티지 않고 바로 OOM이 납니다.
:::

### 문제 4 ⭐⭐ 비루트 사용자로 볼륨에 쓰기

`dw-g-q4` 볼륨을 만들고 UID 1000으로 `/data/ok.txt`를 만들려고 하면 실패합니다. 볼륨 주인을 바꿔 성공하게 하세요.

::: details 정답 보기

```bash
docker volume create dw-g-q4
docker run --rm --user 1000:1000 -v dw-g-q4:/data alpine:3.20 touch /data/ok.txt   # Permission denied
docker run --rm -v dw-g-q4:/data alpine:3.20 chown 1000:1000 /data
docker run --rm --user 1000:1000 -v dw-g-q4:/data alpine:3.20 sh -c "touch /data/ok.txt && ls -ln /data"
docker volume rm dw-g-q4
```

이미지를 직접 만든다면 Dockerfile에서 폴더를 만들고 `chown`해 두는 편이 깔끔합니다.
:::

### 문제 5 ⭐⭐⭐ 접속이 안 되는 원인 찾기

아래 컨테이너는 `Up` 상태인데 `curl localhost:9393`이 실패합니다. 진단 5단계 중 무엇을 써서 원인을 찾고, 어떻게 고칠지 쓰세요.

```bash
docker run -d --name dw-g-q5 -p 9393:8080 busybox:1.36 httpd -f -p 127.0.0.1:8080
```

::: details 정답 보기

1. `docker ps`: `Up`이고 `0.0.0.0:9393->8080/tcp` 매핑이 보입니다. 포트 매핑 자체는 정상입니다.
2. `docker logs dw-g-q5`: 비어 있습니다(httpd는 오류를 내지 않음).
3. `docker exec dw-g-q5 netstat -tln`: `127.0.0.1:8080`에서만 기다리는 것이 보입니다.
4. 고치기: `docker rm -f dw-g-q5` 후 `httpd -f -p 8080`(또는 `0.0.0.0:8080`)으로 다시 실행합니다.
:::

### 문제 6 ⭐⭐⭐ stop이 10초 걸리는 이유

`alpine:3.20`으로 `sleep 300`을 실행한 컨테이너를 `docker stop`하면 10초 넘게 걸리고 137로 끝납니다. 빠르게 143으로 끝나게 하는 방법을 두 가지 이상 쓰세요.

::: details 정답 보기

- `docker run --init ...`: init 프로세스가 SIGTERM을 자식에게 전달합니다.
- 앱이 SIGTERM을 처리하게 만듭니다(셸이라면 `trap`으로 처리기 등록).
- Dockerfile에서 셸 형식 대신 exec 형식 `CMD ["앱", "인자"]`를 써서 앱이 PID 1이 되고 시그널을 직접 받게 합니다(앱이 처리기를 갖고 있어야 함).
- 단순히 기다리는 시간만 줄이려면 `docker stop -t 3`도 있지만, 이것은 SIGKILL을 빨리 보낼 뿐이라 137입니다.
:::

## 확인 퀴즈

1. `docker run`이 컨테이너 ID를 찍은 뒤 `port is already allocated`로 실패했습니다. 이 컨테이너는 어떤 상태로 남나요?
2. 종료 코드 137이고 `OOMKilled`가 `false`입니다. 가능한 원인 두 가지는?
3. `docker inspect`의 `State.Error`가 채워져 있으면 어느 단계의 실패인가요?
4. 포트 매핑이 보이는데 `Empty reply from server`가 나옵니다. 컨테이너 안에서 무엇을 확인하나요?
5. Windows에서 9380 포트를 쓰는 프로세스를 찾는 PowerShell 명령은?

::: details 정답 보기

1. `Created` 상태로 남아 이름을 차지합니다.
2. `docker kill` 같은 외부 강제 종료, `docker stop` 유예 시간(기본 10초) 안에 끝나지 않아 SIGKILL을 받은 경우.
3. 앱이 시작하기 전, Docker·런타임 단계(실행 파일 없음, 권한 없음, 마운트 오류 등)의 실패입니다.
4. `docker exec <이름> netstat -tln`으로 앱이 `127.0.0.1`이 아닌 `0.0.0.0`에서 기다리는지 확인합니다.
5. `Get-NetTCPConnection -LocalPort 9380 -State Listen` 후 `OwningProcess`를 `Get-Process -Id`로 조회합니다(또는 `netstat -ano`).
:::

## 정리

- 진단 순서는 `docker ps -a` → `docker logs` → `docker inspect`(State·ExitCode·OOMKilled·Error) → `docker exec` → `docker events`입니다.
- STATUS가 `Created`면 시작 실패이므로 `State.Error`를, `Exited`면 로그와 종료 코드를 봅니다.
- 125는 Docker 자신, 126·127은 실행 파일, 128보다 큰 값은 시그널(137=KILL, 139=SEGV, 143=TERM)입니다.
- 포트 충돌은 `docker ps --filter publish=`와 `netstat -ano` / `Get-NetTCPConnection` / `ss` / `lsof`로 주인을 찾습니다.
- 매핑은 됐는데 접속이 안 되면 앱이 `127.0.0.1`에만 묶였는지 확인합니다.
- 비루트 사용자의 `Permission denied`는 폴더 주인(UID)을 맞춰 풉니다. Windows 바인드 마운트는 권한이 느슨해 리눅스 서버와 결과가 다를 수 있습니다.

실습 정리(이름이 `dw-g-`인 것만):

```bash
docker rm -f dw-g-web1 dw-g-web2 dw-g-lo
docker rm dw-g-exit0 dw-g-exit1 dw-g-exit126 dw-g-exit127 dw-g-exit139 dw-g-oom dw-g-ev dw-g-init dw-g-noinit
docker volume rm dw-g-data
```

::: danger
`docker rm -f`와 `docker volume rm`은 되돌릴 수 없습니다. 지우기 전에 `docker ps -a --filter name=dw-g-`, `docker volume ls --filter name=dw-g-`로 대상을 확인합니다.
:::

## 다음 단계

[Windows · WSL2와 빌드 문제 해결](./02-wsl2-build-issues)에서 CRLF 줄바꿈, WSL2 메모리·디스크, 빌드 캐시와 빌드 컨텍스트 문제를 다룹니다.
