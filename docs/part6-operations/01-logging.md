---
title: 로그 드라이버와 로그 회전
---

# 로그 드라이버와 로그 회전

<LessonMeta level="고급" :minutes="40" prev="Part 5에서 compose.yaml 하나로 웹 + DB + 관리 도구 개발 환경을 올리고 내리며 헬스 체크 · 프로필 · 환경 파일로 다듬었습니다." />

## 이번에 배울 것

- 컨테이너 로그가 **어디에, 어떤 형식으로** 쌓이는지(표준 출력 → 로그 드라이버 → 파일)
- 기본 로그 드라이버 `json-file`과 실제 로그 파일 모양
- 로그를 그대로 두면 디스크가 가득 차는 이유와 **로그 회전**(`--log-opt max-size` · `max-file`)으로 막는 법
- 실제로 로그 파일이 `.1`, `.2`로 돌아가며 오래된 줄이 사라지는 것 관찰하기
- `local` 드라이버, `none` 드라이버, 외부로 보내는 드라이버(syslog · journald · fluentd 등)의 차이
- 데몬 기본값을 정하는 `daemon.json`의 `log-driver` · `log-opts`(설명만)
- `docker logs`의 `--tail` · `--since` · `-t` · `-f`를 운영에서 쓰는 법

## 먼저 알아 둘 것

- `docker logs`로 컨테이너 출력을 본 적이 있어야 합니다([들여다보기: logs · exec · inspect · stats](../part1-container/03-logs-exec-inspect)).
- 이 파트의 실습 이름은 `dw-d-`로 시작하고, 포트는 `9330`~`9344` 범위를 씁니다.
- 이 위키 환경의 기본 로그 드라이버는 `json-file`입니다. 확인 방법은 아래에 있습니다.

## 비유로 이해하기

컨테이너 로그는 **가게의 영수증 프린터**와 비슷합니다.

- 앱은 그냥 영수증을 계속 뽑습니다(표준 출력 `stdout` · 표준 오류 `stderr`에 씀). 종이가 어디에 쌓이는지는 신경 쓰지 않습니다.
- **로그 드라이버**는 "뽑힌 영수증을 어디에 모을지" 정하는 장치입니다. 계산대 옆 상자(`json-file`, `local`)에 모을 수도, 본사로 팩스(`syslog`, `fluentd`)를 보낼 수도, 아예 버릴(`none`) 수도 있습니다.
- 상자에 모으기만 하고 비우지 않으면 언젠가 **가게가 영수증으로 가득** 찹니다. 로그 회전은 "상자 하나가 차면 새 상자로 바꾸고, 상자는 최대 3개까지만 두고 가장 오래된 상자는 버린다"는 규칙입니다.

## 개념 설명

### 로그가 흘러가는 길

Docker에서 "컨테이너 로그"는 **컨테이너의 첫 번째 프로세스(PID 1)가 표준 출력과 표준 오류에 쓴 내용**입니다. 앱이 컨테이너 안의 파일(`/var/log/app.log`)에 쓴 로그는 Docker가 모릅니다.

```mermaid
flowchart LR
  app["앱 프로세스<br/>(PID 1)"] -->|"stdout · stderr"| eng["Docker 엔진<br/>(로그 수집)"]
  eng --> drv{"로그 드라이버"}
  drv -->|"json-file · local"| file["호스트의 로그 파일"]
  drv -->|"syslog · journald"| sys["호스트 로그 시스템"]
  drv -->|"fluentd · gelf · awslogs"| ext["외부 로그 서버"]
  drv -->|"none"| trash["버림"]
  file -->|"docker logs"| cli["터미널"]
```

앱은 표준 출력에 쓰기만 하고, Docker 엔진이 그 내용을 받아 로그 드라이버에 넘깁니다. 드라이버가 파일 · 호스트 로그 시스템 · 외부 서버 중 어디로 보낼지 정합니다. `docker logs`는 주로 파일에 저장된 로그를 다시 읽어 보여 줍니다.

::: tip 컨테이너 앱은 로그를 표준 출력에 씁니다
컨테이너용 앱은 로그를 파일이 아니라 **표준 출력**에 쓰는 것이 원칙입니다(12-Factor 앱의 "로그는 이벤트 스트림"). 공식 nginx 이미지도 `/var/log/nginx/access.log`를 `/dev/stdout`으로 연결해 두어서 `docker logs`로 접속 기록이 보입니다. 파일에 쓰는 옛 앱은 설정을 바꾸거나 파일을 `/dev/stdout`으로 링크합니다.
:::

### 지금 기본 드라이버 확인하기

```bash
docker info --format '{{.LoggingDriver}}'
```

```text
json-file
```

아무것도 바꾸지 않은 Docker의 기본 로그 드라이버는 `json-file`입니다.

### json-file: 기본 드라이버 들여다보기

1초마다 주문 한 줄을 찍는 컨테이너를 띄웁니다.

```bash
docker run -d --name dw-d-log alpine:3.20 sh -c 'i=0; while true; do i=$((i+1)); echo "order $i: americano"; sleep 1; done'
```

몇 초 뒤 로그를 여러 방법으로 봅니다.

```bash
docker logs dw-d-log | tail -2
docker logs --tail 1 -t dw-d-log
docker logs --since 2s dw-d-log
```

```text
order 4: americano
order 5: americano
2026-12-01T02:43:09.135712342Z order 5: americano
order 4: americano
order 5: americano
order 6: americano
```

| 옵션 | 뜻 |
|---|---|
| `--tail 1` | 끝에서 1줄만. 로그가 큰 컨테이너에서 **꼭** 씁니다(없으면 처음부터 전부 읽음) |
| `-t` | Docker가 기록한 시각(UTC)을 앞에 붙임 |
| `--since 2s` | 최근 2초 동안의 로그만. `10m`, `1h`, `2026-12-01T02:00:00` 같은 형식도 됩니다 |
| `--until` | 이 시각 이전까지만 |
| `-f` | 새 로그를 계속 따라가며 보여 줌. `Ctrl+C`로 빠져나옴 |

이 컨테이너가 쓰는 로그 설정과 로그 파일 위치를 봅니다.

```bash
docker inspect dw-d-log --format '{{.HostConfig.LogConfig.Type}} {{json .HostConfig.LogConfig.Config}}'
docker inspect dw-d-log --format '{{.LogPath}}'
```

```text
json-file {}
/var/lib/docker/containers/959530f5.../959530f5...-json.log
```

- 드라이버는 `json-file`, 옵션은 비어 있습니다(`{}`). **크기 제한이 없다**는 뜻입니다.
- 로그 파일은 `/var/lib/docker/containers/컨테이너ID/컨테이너ID-json.log`에 있습니다(ID는 줄였습니다). Docker Desktop에서는 이 경로가 Windows가 아니라 **Docker Desktop의 Linux 가상 머신 안**에 있어서 탐색기로 볼 수 없습니다.

```bash
docker rm -f dw-d-log
```

### 로그를 그대로 두면 생기는 일

`json-file`의 기본값은 **크기 제한 없음**입니다. 하루에 로그를 수 GB 찍는 앱을 몇 달 돌리면 로그 파일 하나가 호스트 디스크를 다 채웁니다. 디스크가 가득 차면 그 호스트의 **다른 컨테이너와 DB까지** 쓰기에 실패하고 멈춥니다. 운영 장애 원인으로 자주 꼽히는 상황입니다.

```mermaid
flowchart LR
  a["앱이 로그를 계속 씀"] --> b["json-file 이 끝없이 커짐<br/>(기본: 제한 없음)"]
  b --> c["호스트 디스크 100%"]
  c --> d["DB · 다른 컨테이너<br/>쓰기 실패"]
  b -.->|"max-size · max-file"| e["일정 크기에서<br/>회전 · 삭제"]
```

그림처럼 회전 설정이 없으면 로그 파일 하나가 디스크를 다 채워 같은 호스트의 다른 서비스까지 멈출 수 있습니다. `max-size`와 `max-file`을 주면 정해진 크기 안에서 오래된 로그를 버리며 돌아갑니다.

### 로그 회전 직접 보기

`--log-opt`로 컨테이너마다 회전 옵션을 줍니다. 관찰하기 쉽게 아주 작은 값(10KB, 파일 3개)으로 해 보고, 영수증 2000줄을 한꺼번에 찍습니다.

::: code-group

```bash [bash]
docker run -d --name dw-d-rot \
  --log-opt max-size=10k --log-opt max-file=3 \
  alpine:3.20 sh -c 'i=0; while [ $i -lt 2000 ]; do i=$((i+1)); echo "receipt line $i hanbit cafe"; done; sleep 600'
```

```powershell [PowerShell]
docker run -d --name dw-d-rot `
  --log-opt max-size=10k --log-opt max-file=3 `
  alpine:3.20 sh -c 'i=0; while [ $i -lt 2000 ]; do i=$((i+1)); echo "receipt line $i hanbit cafe"; done; sleep 600'
```

:::

설정이 들어갔는지 봅니다.

```bash
docker inspect dw-d-rot --format '{{json .HostConfig.LogConfig}}'
```

```text
{"Type":"json-file","Config":{"max-file":"3","max-size":"10k"}}
```

남아 있는 로그의 첫 줄과 줄 수를 봅니다.

```bash
docker logs dw-d-rot | head -1
docker logs dw-d-rot | wc -l
```

```text
receipt line 1728 hanbit cafe
273
```

2000줄을 찍었는데 **273줄만** 남았고, 첫 줄이 1번이 아니라 1728번입니다. 1~1727번 줄은 회전되며 버려졌습니다. PowerShell에서는 `docker logs dw-d-rot | Select-Object -First 1`, `(docker logs dw-d-rot | Measure-Object -Line).Lines`로 같은 것을 볼 수 있습니다.

실제 파일도 보겠습니다. 아래 명령은 Docker Desktop 가상 머신의 로그 폴더를 읽기 전용(`:ro`)으로 잠깐 붙여 목록만 보는 **관찰용** 명령입니다. 운영 서버에서는 호스트에서 바로 `ls`로 볼 수 있습니다. Git Bash에서는 경로가 바뀌지 않도록 `MSYS_NO_PATHCONV=1`을 앞에 붙입니다.

```bash
ID=$(docker inspect dw-d-rot --format '{{.Id}}')
MSYS_NO_PATHCONV=1 docker run --rm -v /var/lib/docker/containers/$ID:/c:ro alpine:3.20 sh -c 'ls -l /c | grep json; head -c 120 /c/*-json.log'
```

```text
-rw-r-----    1 root     root          7092 Dec  1 02:43 <ID>-json.log
-rw-r-----    1 root     root         10088 Dec  1 02:43 <ID>-json.log.1
-rw-r-----    1 root     root         10081 Dec  1 02:43 <ID>-json.log.2
-rw-------    1 root     root          2800 Dec  1 02:43 config.v2.json
-rw-------    1 root     root          1503 Dec  1 02:43 hostconfig.json
{"log":"receipt line 1930 hanbit cafe\n","stream":"stdout","time":"2026-12-01T02:43:12.895065212Z"}
```

- 긴 컨테이너 ID는 `<ID>`로 바꿔 적었습니다.
- `-json.log`(지금 쓰는 파일) + `.1` + `.2`, 모두 **3개**(`max-file=3`)이고 각 파일은 10KB 안팎(`max-size=10k`)입니다. 가장 오래된 파일이 넘치면 지워지고 번호가 하나씩 밀립니다.
- 파일 한 줄은 `{"log": 원래 출력, "stream": stdout/stderr, "time": 시각}` 모양의 JSON입니다. 원래 출력 `receipt line 1930 hanbit cafe` 31바이트가 JSON으로 싸이면서 약 100바이트가 되었습니다. **json-file은 원래 로그보다 디스크를 꽤 더 씁니다.**
- 회전 기준은 대략이라 파일 크기가 10KB를 조금 넘을 수 있습니다.

```mermaid
flowchart LR
  w["-json.log<br/>(지금 쓰는 중)"] -->|"10k 넘으면"| r1["-json.log.1"]
  r1 -->|"밀림"| r2["-json.log.2"]
  r2 -->|"max-file=3 초과"| del["삭제"]
```

현재 파일이 `max-size`를 넘으면 `.1`로 이름이 바뀌고, 기존 `.1`은 `.2`로 밀리며, `max-file` 개수를 넘는 가장 오래된 파일은 지워집니다.

```bash
docker rm -f dw-d-rot
```

::: warning 회전 옵션은 컨테이너를 만들 때 정해집니다
`--log-opt`는 **컨테이너를 만들 때** 고정됩니다. 실행 중인 컨테이너의 로그 설정은 `docker update`로 바꿀 수 없고, 컨테이너를 다시 만들어야 합니다. 운영에서는 처음부터 넣어 두거나, 아래 데몬 기본값으로 정해 둡니다.
:::

json-file의 주요 옵션:

| 옵션 | 기본값 | 뜻 |
|---|---|---|
| `max-size` | `-1`(제한 없음) | 파일 하나의 최대 크기. `k`, `m`, `g` 단위 |
| `max-file` | `1` | 남길 파일 개수. `max-size`가 있어야 의미가 있습니다 |
| `compress` | `disabled` | 회전된 파일을 gzip으로 압축 |
| `labels`, `env` | 없음 | 로그 줄에 컨테이너 라벨 · 환경 변수 값을 함께 기록 |

### local 드라이버

`local` 드라이버는 Docker가 내부 형식(protobuf)으로 저장하는 드라이버입니다. JSON보다 작게 저장하고, **기본으로 회전과 압축을 합니다**(공식 문서 기준 기본 `max-size` 20MB, `max-file` 5, 압축 켜짐).

```bash
docker run -d --name dw-d-loc --log-driver local --log-opt max-size=10k alpine:3.20 sh -c 'echo hello local'
docker logs dw-d-loc
docker rm -f dw-d-loc
```

```text
hello local
dw-d-loc
```

`docker logs`는 그대로 됩니다. 다만 파일 형식이 내부 형식이라 사람이나 다른 도구(로그 수집기)가 파일을 직접 읽을 수 없습니다. 파일을 직접 읽는 수집기(Filebeat, Fluent Bit의 tail 입력 등)를 쓰는 환경이라면 `json-file` + 회전을 씁니다.

### none 드라이버

```bash
docker run -d --name dw-d-nolog --log-driver none alpine:3.20 echo hi
docker logs dw-d-nolog
docker rm -f dw-d-nolog
```

```text
Error response from daemon: configured logging driver does not support reading
```

로그를 아예 저장하지 않으므로 `docker logs`도 읽을 수 없습니다. 장애가 났을 때 원인을 찾을 길이 없어지므로, 로그가 정말 필요 없는 일회성 작업에만 씁니다.

### 외부로 보내는 드라이버

| 드라이버 | 보내는 곳 | 메모 |
|---|---|---|
| `syslog` | 호스트나 원격 syslog 서버 | 전통적인 Linux 로그 시스템 |
| `journald` | systemd journal | `journalctl`로 조회 |
| `fluentd` | Fluentd · Fluent Bit | 중앙 로그 수집에 많이 씀 |
| `gelf` | Graylog 등 GELF 서버 | |
| `awslogs`, `gcplogs` | 클라우드 로그 서비스 | 인증 설정 필요 |

이 위키 환경에서는 외부 드라이버를 실행하지 않았습니다. Docker Engine 20.10부터는 **듀얼 로깅**(dual logging)으로 외부 드라이버를 쓰는 컨테이너도 `docker logs`로 최근 로그를 볼 수 있게 되었습니다(엔진이 로컬 캐시를 따로 남김, 공식 문서 기준). 외부 서버가 느리거나 끊기면 로그 전송이 앱을 막을 수 있으므로, `--log-opt mode=non-blocking`과 `max-buffer-size` 옵션도 함께 검토합니다.

::: warning 로그에 민감정보를 찍지 않습니다
로그는 회전 · 전송 · 백업되며 여러 사람과 시스템을 거칩니다. 비밀번호, 토큰, 카드 번호, 주민등록번호 같은 개인정보는 로그에 찍지 않거나 가려서(마스킹) 찍습니다. 컨테이너 시작 명령에 비밀번호를 넣으면 앱이 그 명령을 로그로 남길 수도 있습니다.
:::

### 데몬 기본값: daemon.json (설명만)

컨테이너마다 `--log-opt`를 붙이는 대신, Docker 엔진 설정 파일 `daemon.json`에 기본값을 둘 수 있습니다.

```json [daemon.json]
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
```

- `log-opts`의 값은 숫자라도 **문자열**(`"3"`)로 씁니다. 숫자로 쓰면 엔진이 설정을 읽지 못해 시작에 실패할 수 있습니다.
- 파일 위치: Linux는 `/etc/docker/daemon.json`, Docker Desktop은 **Settings → Docker Engine** 화면의 JSON 편집기입니다.
- 바꾼 뒤에는 엔진을 다시 시작해야 하고, **새로 만드는 컨테이너에만** 적용됩니다. 이미 있는 컨테이너는 다시 만들어야 합니다.
- Compose에서는 서비스마다 `logging:` 키로 같은 설정을 적을 수 있습니다.

```yaml [compose.yaml]
services:
  web:
    image: nginx:1.27-alpine
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
```

::: danger 공용 PC · 서버의 데몬 설정은 함부로 바꾸지 않습니다
`daemon.json`을 바꾸고 엔진을 다시 시작하면 그 호스트의 **모든 컨테이너가 재시작**되거나 멈출 수 있고, JSON 문법 오류 하나로 엔진이 아예 켜지지 않을 수 있습니다. 여러 사람이 쓰는 PC나 운영 서버에서는 담당자와 일정 · 롤백 방법을 정한 뒤 바꿉니다. 이 위키 환경에서는 데몬 설정을 바꾸지 않았습니다.
:::

### 로그 운영 체크리스트

| 항목 | 권장 |
|---|---|
| 회전 | 모든 컨테이너에 `max-size` · `max-file`(또는 `local` 드라이버) |
| 출력 위치 | 앱은 표준 출력 · 표준 오류에 씀 |
| 조회 | `docker logs --tail 100 --since 10m`처럼 범위를 좁혀서 |
| 보관 | 오래 보관해야 하면 중앙 로그 시스템(Fluentd · Loki · Elasticsearch 등)으로 전송 |
| 민감정보 | 찍지 않거나 마스킹 |

## 자주 하는 실수

### 1. none 드라이버 컨테이너의 로그를 보려 한다

```text
Error response from daemon: configured logging driver does not support reading
```

- **원인**: `--log-driver none`(또는 듀얼 로깅이 꺼진 외부 드라이버)은 읽을 로그를 남기지 않습니다.
- **해결**: 로그가 필요하면 `json-file`이나 `local`로 컨테이너를 다시 만듭니다. 외부 드라이버라면 그 로그 시스템(syslog, Fluentd 등)에서 봅니다.

### 2. 회전이 없어 디스크가 가득 찬다

```text
no space left on device
```

- **원인**: `json-file`의 기본값은 크기 제한이 없어 로그 파일이 계속 커집니다.
- **해결**: 급하면 문제 컨테이너를 `--log-opt max-size=10m --log-opt max-file=3`으로 다시 만들고, 길게는 `daemon.json`이나 Compose `logging:`으로 기본값을 정합니다. 로그 파일을 손으로 지우면 엔진이 파일을 잡고 있어 공간이 바로 안 돌아오거나 `docker logs`가 깨질 수 있으므로 피합니다. 디스크 점검은 [정리와 디스크 관리](./04-cleanup-disk)를 봅니다.

### 3. docker logs를 범위 없이 실행한다

로그가 수 GB인 컨테이너에 `docker logs 컨테이너`를 그냥 치면 처음부터 모든 줄을 읽느라 터미널이 한참 멈춥니다.

- **원인**: `docker logs`는 기본으로 저장된 로그 **전체**를 출력합니다.
- **해결**: 항상 `--tail 100`이나 `--since 10m`을 붙입니다. 계속 보려면 `docker logs -f --tail 20`.

### 4. 앱이 파일에만 로그를 쓴다

`docker logs`에 아무것도 안 나오는데 앱은 정상으로 돌아가는 경우입니다.

- **원인**: 앱이 컨테이너 안 파일(`/app/logs/app.log`)에만 쓰고 있어 Docker가 모릅니다. 그 파일은 회전되지 않고 컨테이너 쓰기 레이어를 키웁니다.
- **해결**: 앱 설정을 표준 출력으로 바꾸거나, 이미지에서 로그 파일을 `/dev/stdout`으로 링크합니다(`ln -sf /dev/stdout /app/logs/app.log`).

## 직접 해 보기

### 문제 1 ⭐ 기본 드라이버와 로그 위치

`alpine:3.20`으로 `dw-d-l1` 컨테이너를 만들어 `echo hello`를 찍고, 그 컨테이너의 로그 드라이버와 로그 파일 경로를 `docker inspect`로 확인하세요.

::: details 정답 보기

```bash
docker run --name dw-d-l1 alpine:3.20 echo hello
docker inspect dw-d-l1 --format '{{.HostConfig.LogConfig.Type}} {{.LogPath}}'
docker rm dw-d-l1
```

`json-file /var/lib/docker/containers/.../...-json.log`처럼 나옵니다.
:::

### 문제 2 ⭐ 범위를 좁혀 보기

1초마다 한 줄을 찍는 컨테이너를 띄우고, 최근 5초 로그만, 그리고 마지막 3줄만 시각과 함께 보세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-l2 alpine:3.20 sh -c 'while true; do date; sleep 1; done'
docker logs --since 5s dw-d-l2
docker logs --tail 3 -t dw-d-l2
docker rm -f dw-d-l2
```
:::

### 문제 3 ⭐⭐ 회전 관찰

`max-size=5k`, `max-file=2`로 1000줄을 찍는 컨테이너를 만들고, `docker logs | wc -l`로 남은 줄 수가 1000보다 적은지 확인하세요. 왜 적은지 설명하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-l3 --log-opt max-size=5k --log-opt max-file=2 alpine:3.20 sh -c 'for i in $(seq 1 1000); do echo "line $i"; done; sleep 300'
docker logs dw-d-l3 | wc -l
docker rm -f dw-d-l3
```

파일 2개 × 약 5KB까지만 남기고 오래된 파일을 지우므로 앞쪽 줄이 사라집니다. 남는 줄 수는 한 줄의 JSON 크기에 따라 달라집니다.
:::

### 문제 4 ⭐⭐ Compose에 회전 넣기

`nginx:1.27-alpine` 서비스 `web`에 `json-file`, `max-size` 5m, `max-file` 2를 적용하는 compose.yaml 조각을 쓰세요.

::: details 정답 보기

```yaml
services:
  web:
    image: nginx:1.27-alpine
    logging:
      driver: json-file
      options:
        max-size: "5m"
        max-file: "2"
```

값은 문자열로 씁니다.
:::

### 문제 5 ⭐⭐⭐ 운영 기본값 설계

운영 서버의 모든 새 컨테이너에 "파일 하나 10MB, 최대 5개, 회전 파일 압축"을 적용하려면 `daemon.json`을 어떻게 써야 하나요? 적용할 때 주의할 점 두 가지를 쓰세요.

::: details 정답 보기

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "5", "compress": "true" }
}
```

1. 엔진을 다시 시작해야 하므로 그 호스트의 컨테이너에 영향이 갑니다. 일정과 롤백(원래 파일 백업)을 준비합니다.
2. 새로 만드는 컨테이너에만 적용됩니다. 기존 컨테이너는 다시 만들어야 합니다.
:::

## 확인 퀴즈

1. Docker의 "컨테이너 로그"는 정확히 무엇을 모은 것인가요?
2. `json-file` 드라이버의 기본 `max-size`는?
3. `--log-opt max-size=10k --log-opt max-file=3`이면 로그 파일은 최대 몇 개, 대략 몇 KB까지 남나요?
4. 실행 중인 컨테이너의 로그 회전 설정을 바꾸려면?
5. `--log-driver none` 컨테이너에 `docker logs`를 하면?

::: details 정답 보기

1. 컨테이너 첫 프로세스가 표준 출력과 표준 오류에 쓴 내용입니다.
2. 제한 없음(`-1`)입니다.
3. 3개, 대략 30KB입니다.
4. 바꿀 수 없으므로 새 옵션으로 컨테이너를 다시 만듭니다.
5. `configured logging driver does not support reading` 오류가 납니다.
:::

## 정리

- 컨테이너 로그는 표준 출력 · 표준 오류를 로그 드라이버가 모은 것입니다. 기본 드라이버는 `json-file`입니다.
- `json-file`은 기본으로 크기 제한이 없어 디스크를 가득 채울 수 있습니다.
- `--log-opt max-size` · `max-file`로 회전하면 오래된 파일이 지워지며 일정 크기를 지킵니다. 컨테이너를 만들 때 정해집니다.
- `local`은 작게 저장하고 기본으로 회전하며, `none`은 로그를 남기지 않습니다.
- 데몬 기본값은 `daemon.json`의 `log-driver` · `log-opts`로 정하지만, 엔진 재시작이 필요하므로 공용 환경에서는 신중히 바꿉니다.
- `docker logs`는 `--tail` · `--since`로 범위를 좁혀 씁니다.

## 다음 단계

[리소스 제한: 메모리 · CPU · OOM](./02-resource-limits)에서 컨테이너 하나가 호스트의 메모리와 CPU를 다 쓰지 못하게 한도를 걸고, 한도를 넘었을 때 일어나는 OOM을 직접 재현합니다.
