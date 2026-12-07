---
title: '네트워크 드라이버: bridge · host · none'
---

# 네트워크 드라이버: bridge · host · none

<LessonMeta level="중급" :minutes="40" prev="IP · 포트 · NAT의 뜻과 docker0 브리지 · veth 구조, -p 포트 매핑이 하는 일을 배웠습니다." />

## 이번에 배울 것

- 네트워크 드라이버(driver)가 무엇이고 왜 여러 종류가 있는지
- `bridge`: 기본 bridge 네트워크의 동작과 **이름으로 통신할 수 없는 한계**를 직접 재현하기
- 옛 방식 `--link`가 무엇이었고 왜 쓰지 않는지
- `host`: 호스트의 네트워크를 그대로 쓰는 방식, 그리고 Docker Desktop에서 Linux와 다르게 동작하는 점
- `none`: 네트워크를 완전히 끊는 방식과 쓸모
- `overlay` · `macvlan` · `ipvlan`은 무엇인지(소개만)
- 상황별로 어떤 드라이버를 고를지

## 먼저 알아 둘 것

- [컨테이너 네트워크 기초](./01-network-basics)에서 본 `docker0`, veth, `-p`, 컨테이너 IP를 기억하고 있어야 합니다.
- 실습 이름은 `dw-d-`, 포트는 `9330`~`9344` 범위를 씁니다.
- 이 위키의 실행 환경은 Docker Desktop 4.27.2(Engine 25.0.3, Windows 11 + WSL2)입니다. Linux 서버에서 결과가 다른 부분은 본문에 따로 적었습니다.

## 비유로 이해하기

컨테이너를 **사무실**, 호스트를 **건물**에 비유하면 네트워크 드라이버는 "사무실에 전화를 어떻게 놓느냐"입니다.

| 드라이버 | 비유 |
|---|---|
| `bridge` | 사무실마다 **내선 전화**를 놓고 층 교환기(브리지)에 연결합니다. 바깥과 통화하려면 안내 데스크(NAT)를 거칩니다. |
| `host` | 사무실 벽을 허물고 **건물 대표 전화기를 같이 씁니다.** 교환기도 안내 데스크도 없어서 빠르지만, 같은 번호(포트)를 두 사무실이 쓸 수 없습니다. |
| `none` | **전화기를 아예 놓지 않습니다.** 혼자 서류 작업만 하는 방입니다. |
| `overlay` | 여러 건물(여러 호스트)을 **전용 회선**으로 이어 한 층처럼 쓰는 내선망입니다. |
| `macvlan` | 사무실마다 **바깥 도로에 직접 난 출입문과 주소**를 줍니다. 바깥에서 보면 건물이 아니라 독립된 가게처럼 보입니다. |

## 개념 설명

### 네트워크 드라이버란

**드라이버(driver)** 는 "이 네트워크를 어떤 방식으로 만들어 줄지"를 정하는 플러그인입니다. 네트워크를 만들 때 고르고, 만든 뒤에는 바꿀 수 없습니다.

```bash
docker network ls
```

```text
NETWORK ID     NAME      DRIVER    SCOPE
424d693b154a   bridge    bridge    local
33a26f80e375   host      host      local
6e2273b88139   none      null      local
...
```

- 세 네트워크는 Docker가 처음부터 만들어 둔 것이고 지울 수 없습니다.
- `DRIVER` 칸이 드라이버 이름입니다. `none` 네트워크의 드라이버 이름은 `null`입니다.
- `SCOPE: local`은 "이 호스트 안에서만 유효"하다는 뜻입니다. `overlay`는 여러 호스트에 걸쳐 `swarm` 범위가 됩니다.
- `...` 아래의 다른 프로젝트 네트워크는 줄였습니다.

```mermaid
flowchart TD
  q1{"컨테이너가 네트워크에<br/>붙어야 하나?"} -->|"아니요"| none["none<br/>루프백만"]
  q1 -->|"예"| q2{"여러 호스트에 걸쳐<br/>통신해야 하나?"}
  q2 -->|"예"| ov["overlay<br/>(Swarm 등)"]
  q2 -->|"아니요"| q3{"호스트 네트워크를<br/>그대로 써야 하나?"}
  q3 -->|"예 (Linux)"| host["host"]
  q3 -->|"아니요"| q4{"바깥 랜에서 컨테이너가<br/>독립 기기로 보여야 하나?"}
  q4 -->|"예"| mv["macvlan / ipvlan"]
  q4 -->|"아니요"| br["사용자 정의 bridge<br/>(대부분 여기)"]
```

위 흐름도처럼 대부분의 개발 · 운영 상황은 마지막 칸, **사용자 정의 bridge**로 갑니다. 네트워크가 필요 없으면 `none`, 여러 서버에 걸치면 `overlay`, 성능이나 특수한 이유로 호스트 네트워크를 그대로 써야 하면 `host`, 컨테이너가 바깥 랜의 독립 기기처럼 보여야 하면 `macvlan`을 고릅니다.

### bridge: 아무것도 안 정하면 쓰는 기본값

`--network`를 주지 않고 `docker run`을 하면 컨테이너는 **기본 bridge 네트워크**(이름 `bridge`, 장치 `docker0`)에 붙습니다. 앞 레슨에서 본 그 구조입니다.

```bash
docker run -d --name dw-d-a alpine:3.20 sleep 600
docker inspect dw-d-a --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{$v.IPAddress}}{{end}}'
```

```text
bridge 172.17.0.2
```

`dw-d-a`가 `bridge` 네트워크에서 `172.17.0.2`를 받았습니다(IP는 실행할 때마다 다를 수 있습니다). `sleep 600`은 600초 동안 아무것도 안 하고 살아 있게 하는 명령입니다.

### 기본 bridge의 한계: 이름으로 부를 수 없다

이제 다른 컨테이너 `dw-d-b`를 기본 bridge에 띄우고, `dw-d-a`를 **이름으로** 불러 봅니다.

```bash
docker run --rm --name dw-d-b alpine:3.20 ping -c 1 -W 2 dw-d-a
```

```text
ping: bad address 'dw-d-a'
```

`bad address`는 "그런 이름의 주소를 찾을 수 없다"는 뜻입니다. 두 컨테이너는 같은 `docker0`에 붙어 있어서 IP(`172.17.0.2`)로는 통신이 되지만, **기본 bridge에는 컨테이너 이름을 IP로 바꿔 주는 DNS가 없습니다.**

```mermaid
sequenceDiagram
  participant B as dw-d-b
  participant D as DNS 서버 (호스트 쪽)
  participant A as dw-d-a 172.17.0.2
  B->>D: dw-d-a 의 주소는?
  D-->>B: 모르는 이름
  Note over B: ping bad address
  B->>A: 172.17.0.2 로 직접 보내면 통신됨
```

기본 bridge의 컨테이너는 이름을 물을 때 호스트 쪽 DNS(앞 레슨에서 본 `/etc/resolv.conf`의 주소)에 묻습니다. 그 DNS는 인터넷 도메인은 알아도 Docker 컨테이너 이름은 모르므로 답을 주지 못합니다. IP로 직접 보내는 것은 여전히 됩니다.

기본 bridge의 한계를 정리하면 다음과 같습니다.

| 한계 | 설명 |
|---|---|
| 이름으로 통신 불가 | 내장 DNS가 없어 컨테이너 이름을 풀지 못합니다 |
| IP가 바뀜 | 컨테이너를 다시 만들면 IP가 바뀔 수 있어 IP를 적어 두는 방식은 깨집니다 |
| 격리 부족 | 아무 옵션 없이 띄운 **모든** 컨테이너가 같은 네트워크에 모입니다. 상관없는 프로젝트끼리도 서로 닿습니다 |
| 실행 중에 떼고 붙이기 어려움 | 사용자 정의 네트워크는 `docker network connect/disconnect`로 실행 중에도 바꾸지만, 기본 bridge는 설계상 권장되지 않습니다 |
| 설정 변경이 전역 | 기본 bridge의 MTU 등을 바꾸려면 데몬 설정을 바꾸고 엔진을 다시 시작해야 합니다 |

Docker 공식 문서도 "운영에는 기본 bridge 대신 사용자 정의 bridge를 쓰라"고 권합니다. 사용자 정의 bridge는 다음 레슨 [사용자 정의 네트워크와 내장 DNS](./03-user-defined-network)에서 만듭니다.

### 옛 방식 --link

예전에는 기본 bridge에서 이름으로 부르려고 `--link`를 썼습니다.

```bash
docker run --rm --name dw-d-b --link dw-d-a alpine:3.20 sh -c 'ping -c 1 -W 2 dw-d-a | head -2; grep dw-d-a /etc/hosts'
```

```text
PING dw-d-a (172.17.0.2): 56 data bytes
64 bytes from 172.17.0.2: seq=0 ttl=64 time=7.139 ms
172.17.0.2	dw-d-a d80c810fc1a8
```

이번에는 이름이 풀립니다. 비결은 마지막 줄입니다. `--link`는 DNS가 아니라 **`dw-d-b`의 `/etc/hosts` 파일에 `dw-d-a`의 IP를 한 줄 적어 주는** 방식입니다.

::: warning --link는 레거시입니다
Docker 공식 문서는 `--link`를 레거시(legacy, 언젠가 없어질 수 있는 옛 기능)로 분류하고 사용자 정의 네트워크를 쓰라고 안내합니다. `/etc/hosts`에 적힌 IP는 `dw-d-a`가 다시 만들어지면 낡은 값이 되고, 연결이 한 방향뿐이며, 컨테이너가 많아지면 관리할 수 없습니다. 옛 문서나 스크립트에서 보면 "사용자 정의 네트워크로 바꿀 대상"으로 읽습니다.
:::

실습 컨테이너를 지웁니다.

```bash
docker rm -f dw-d-a
```

### host: 호스트의 네트워크를 그대로 쓴다

`--network host`를 주면 컨테이너가 **자기 네트워크 공간을 따로 갖지 않고 호스트의 네트워크를 그대로** 씁니다. veth도 NAT도 없습니다. 컨테이너 안에서 80번을 열면 곧 호스트의 80번이 열립니다.

Docker Desktop에서 실행해 봅니다.

```bash
docker run --rm --network host alpine:3.20 sh -c 'ip -o -4 addr | awk "{print \$2, \$4}"; hostname'
```

```text
lo 127.0.0.1/8
services1 192.168.65.6/32
eth0 192.168.65.3/24
br-c634bf6afcfa 172.22.0.1/16
docker0 172.17.0.1/16
...
docker-desktop
```

- 컨테이너 안인데 `docker0`, `br-...`(사용자 정의 bridge들)가 모두 보입니다. **호스트의 네트워크 장치 목록을 그대로** 보고 있다는 뜻입니다.
- 호스트 이름도 `docker-desktop`입니다. 그런데 Windows의 장치가 아니라 **Docker Desktop의 Linux 가상 머신** 장치입니다(`192.168.65.x`는 Desktop 내부 주소). `br-...` 줄 일부는 줄였습니다.

`--network host`와 `-p`를 함께 쓰면 경고가 나옵니다.

```bash
docker run --rm --network host -p 9332:80 alpine:3.20 true
```

```text
WARNING: Published ports are discarded when using host network mode
```

호스트 네트워크에서는 컨테이너 포트가 곧 호스트 포트이므로 `-p`가 의미 없어 무시된다는 경고입니다.

#### Docker Desktop에서 host가 다르게 보이는 이유

host 네트워크로 9332번에 작은 웹 서버(BusyBox `httpd`)를 띄우고, 가상 머신 안과 Windows 양쪽에서 접속해 봅니다.

```bash
docker run -d --name dw-d-hostweb --network host busybox:1.36 httpd -f -p 9332
docker run --rm --network host alpine:3.20 wget -qO- -T 3 http://127.0.0.1:9332
```

```text
wget: server returned error: HTTP/1.1 404 Not Found
```

같은 host 네트워크의 다른 컨테이너에서는 9332번에 닿았습니다(보여 줄 파일이 없어 `404`지만 서버가 응답했다는 뜻입니다). 이제 Windows에서 접속합니다.

::: code-group

```bash [bash]
curl -s -m 3 -o /dev/null -w "%{http_code}\n" http://localhost:9332; echo "curl exit=$?"
```

```powershell [PowerShell]
curl.exe -s -m 3 -o NUL -w "%{http_code}\n" http://localhost:9332; "curl exit=$LASTEXITCODE"
```

:::

```text
000
curl exit=7
```

curl 종료 코드 `7`은 "연결 실패"입니다. host 네트워크의 "호스트"가 **Windows가 아니라 Docker Desktop의 가상 머신**이기 때문에, 가상 머신에서 연 포트가 Windows의 `localhost`로 전달되지 않았습니다.

```mermaid
flowchart LR
  subgraph win["Windows"]
    cu["curl localhost:9332"]
  end
  subgraph vm["Docker Desktop Linux VM (host 네트워크의 실제 호스트)"]
    hw["dw-d-hostweb<br/>httpd :9332"]
    al["다른 host 컨테이너<br/>wget 127.0.0.1:9332"]
  end
  al -->|"됨"| hw
  cu -.->|"전달 안 됨 (exit 7)"| hw
```

그림처럼 host 네트워크의 컨테이너는 가상 머신 안에서만 보이고, `-p`도 무시되므로 Windows까지 이어 줄 길이 없습니다. Linux 서버에서는 호스트가 곧 그 서버이므로 `curl localhost:9332`가 됩니다.

::: info Docker Desktop의 host 네트워크 지원 (버전에 따라 다름)
Docker 공식 문서에 따르면 Docker Desktop 4.29부터 Desktop에서도 host 네트워크를 쓸 수 있게 하는 기능이 베타로 추가되었고, 설정에서 켜야 동작한다고 안내합니다. 이 위키의 실행 환경(Docker Desktop 4.27.2)에는 그 기능이 없어 위처럼 Windows에서 접속되지 않았습니다. 이 위키 환경에서는 새 버전으로 확인하지 않았으므로, 쓰는 Desktop 버전의 공식 문서와 릴리스 노트에서 지원 여부와 제한(예: TCP · UDP 범위, 지원 운영체제)을 확인합니다. 작성 시점(2026-11) 기준으로도 Linux와 완전히 같다고 단정하지 않습니다.
:::

host 네트워크를 쓰는 경우:

- **Linux 서버에서** NAT를 거치지 않아 생기는 아주 작은 성능 이득이 필요할 때(대량 패킷 처리 등)
- 포트를 아주 많이 쓰거나, 범위를 미리 알 수 없는 프로그램(일부 VoIP · 모니터링 에이전트)
- 호스트의 네트워크 장치를 직접 관찰해야 하는 도구(예: 노드 모니터링 에이전트)

대신 **격리가 사라지므로** 포트 충돌을 직접 관리해야 하고, 컨테이너 안 프로그램이 호스트의 모든 네트워크 장치에 닿습니다. 보안상 꼭 필요할 때만 씁니다.

```bash
docker rm -f dw-d-hostweb
```

### none: 네트워크를 끊는다

`--network none`은 루프백(`lo`)만 남기고 네트워크를 붙이지 않습니다.

```bash
docker run --rm --network none alpine:3.20 sh -c 'ip addr; ip route; echo ===; wget -T 3 -qO- http://example.com'
```

```text
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever
===
wget: bad address 'example.com'
```

- `eth0`가 없고, `ip route`는 아무것도 출력하지 않습니다(길 안내표가 비었습니다).
- 바깥 도메인은 이름도 풀리지 않습니다.

쓰는 경우:

- 외부와 통신하면 안 되는 **일회성 계산 · 변환 작업**(파일을 읽어 결과 파일만 쓰는 배치 등)
- 믿기 어려운 코드나 파일을 **격리해 다뤄 볼 때**(네트워크로 정보를 내보내지 못하게)
- 볼륨 백업처럼 네트워크가 필요 없는 작업에서 공격 면적을 줄일 때

### overlay · macvlan · ipvlan (소개)

이 위키 환경(Docker Desktop 한 대)에서는 실습하지 않고 개념만 봅니다.

| 드라이버 | 하는 일 | 주로 쓰는 곳 |
|---|---|---|
| `overlay` | 여러 Docker 호스트를 하나의 가상 네트워크로 묶습니다. 서로 다른 서버의 컨테이너가 같은 네트워크에 있는 것처럼 통신합니다 | Docker Swarm. [Docker Swarm 맛보기](../part9-orchestration/02-swarm)에서 다룹니다 |
| `macvlan` | 컨테이너에 **고유 MAC 주소**를 주어 바깥 랜(사무실 공유기 등)에 독립 기기처럼 붙입니다. 공유기에서 IP를 받은 PC처럼 보입니다 | 랜에서 직접 보여야 하는 옛 시스템, 네트워크 장비 연동 |
| `ipvlan` | macvlan과 비슷하지만 MAC 주소는 호스트 것을 함께 씁니다. MAC 개수 제한이 있는 환경에서 씁니다 | macvlan을 쓸 수 없는 스위치 · 클라우드 환경 |

macvlan · ipvlan은 호스트의 실제 네트워크 카드와 랜 구성(공유기, 스위치 설정)에 깊이 묶이고, Docker Desktop에서는 Linux 서버처럼 동작하지 않습니다(공식 문서 기준). 실제로 쓸 일이 생기면 네트워크 담당자와 IP 대역을 먼저 맞춥니다.

### 한눈에 비교

| 항목 | bridge (기본) | bridge (사용자 정의) | host | none |
|---|---|---|---|---|
| 자기 IP | 있음(`172.17.x.x`) | 있음(만든 대역) | 없음(호스트 것을 씀) | 없음(루프백만) |
| 컨테이너 이름으로 통신 | **안 됨** | 됨(내장 DNS) | 해당 없음 | 해당 없음 |
| `-p` 포트 매핑 | 필요 | 필요 | 무시됨 | 의미 없음 |
| 격리 | 보통(모든 컨테이너가 모임) | 좋음(네트워크별 분리) | 없음 | 가장 강함 |
| Docker Desktop에서 | Linux와 같음 | Linux와 같음 | **VM의 네트워크**를 씀 | Linux와 같음 |

## 자주 하는 실수

### 1. 기본 bridge에서 이름으로 부른다

```text
ping: bad address 'dw-d-a'
```

- **원인**: 기본 bridge(`--network` 미지정)에는 내장 DNS가 없어 컨테이너 이름이 풀리지 않습니다.
- **해결**: `docker network create dw-d-net`으로 사용자 정의 네트워크를 만들고 두 컨테이너를 모두 `--network dw-d-net`으로 띄웁니다. `--link`로 땜질하지 않습니다.

### 2. host 네트워크에 -p를 같이 쓴다

```text
WARNING: Published ports are discarded when using host network mode
```

- **원인**: host 네트워크에서는 컨테이너 포트가 곧 호스트 포트라 `-p`가 무시됩니다.
- **해결**: `-p`를 빼고, 프로그램이 듣는 포트를 직접 바꿉니다(예: `httpd -p 9332`). Docker Desktop에서 Windows로 접속해야 하면 host 대신 bridge + `-p`를 씁니다.

### 3. Docker Desktop에서 host 네트워크로 띄웠는데 Windows에서 접속이 안 된다

```text
000
curl exit=7
```

- **원인**: Docker Desktop의 "호스트"는 Windows가 아니라 Linux 가상 머신입니다. 이 위키 환경(4.27.2)에서는 가상 머신의 포트가 Windows로 전달되지 않았습니다.
- **해결**: bridge 네트워크에 `-p`로 엽니다. 새 Desktop의 host 네트워크 기능을 쓰려면 버전과 설정을 공식 문서에서 확인합니다.

### 4. host 네트워크에서 포트 충돌

host 네트워크로 nginx 두 개를 띄우면 두 번째 nginx는 80번을 열지 못하고 곧 꺼집니다. `docker logs`로 보면 nginx가 `bind() to 0.0.0.0:80 failed (98: Address already in use)` 같은 오류를 남깁니다(이 위키 환경에서는 재현하지 않은 예시이며, 오류 문장은 프로그램마다 다릅니다).

- **원인**: host 네트워크에서는 모든 컨테이너가 호스트의 포트 번호 하나를 함께 씁니다.
- **해결**: 컨테이너마다 다른 포트를 쓰도록 프로그램 설정을 바꾸거나, bridge 네트워크로 돌아갑니다.

## 직접 해 보기

### 문제 1 ⭐ 드라이버 이름 확인

`docker network ls`로 기본 네트워크 세 개의 드라이버 이름을 확인하세요. `none` 네트워크의 드라이버 이름은 무엇인가요?

::: details 정답 보기

```bash
docker network ls
```

`bridge`는 `bridge`, `host`는 `host`, `none`은 `null` 드라이버입니다.
:::

### 문제 2 ⭐ 기본 bridge 한계 재현

`dw-d-x`(alpine, `sleep 300`)를 띄우고, 다른 alpine 컨테이너에서 `ping -c 1 dw-d-x`가 실패하는 것을 확인하세요. 그다음 `docker inspect`로 IP를 알아내 IP로는 `ping`이 되는지 확인하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-x alpine:3.20 sleep 300
docker run --rm alpine:3.20 ping -c 1 -W 2 dw-d-x
docker inspect dw-d-x --format '{{.NetworkSettings.IPAddress}}'
docker run --rm alpine:3.20 ping -c 1 -W 2 172.17.0.2
docker rm -f dw-d-x
```

이름은 `bad address`, IP(자기 출력에 나온 값)는 응답이 옵니다.
:::

### 문제 3 ⭐⭐ none 네트워크 확인

`--network none` 컨테이너에서 `ip route`가 빈 이유를 설명하고, 같은 컨테이너에서 `ping -c 1 127.0.0.1`은 되는지 확인하세요.

::: details 정답 보기

```bash
docker run --rm --network none alpine:3.20 sh -c 'ip route; ping -c 1 127.0.0.1'
```

`eth0`가 없으니 바깥으로 가는 길도 없어 `ip route`가 비어 있습니다. 루프백 `lo`는 남아 있으므로 `127.0.0.1`에 대한 ping은 됩니다.
:::

### 문제 4 ⭐⭐ host 네트워크에서 보이는 것

`--network host`로 띄운 alpine에서 `hostname`과 `ip -o -4 addr`를 실행하고, 기본 bridge에서 실행했을 때와 무엇이 다른지 두 가지 쓰세요.

::: details 정답 보기

```bash
docker run --rm --network host alpine:3.20 sh -c 'hostname; ip -o -4 addr'
docker run --rm alpine:3.20 sh -c 'hostname; ip -o -4 addr'
```

1. host에서는 호스트 이름이 호스트의 것(Docker Desktop은 `docker-desktop`), bridge에서는 컨테이너 ID 12자리입니다.
2. host에서는 `docker0`, `br-...` 등 호스트 장치가 다 보이고, bridge에서는 `lo`와 `eth0`만 보입니다.
:::

### 문제 5 ⭐⭐⭐ 드라이버 고르기

다음 상황에 맞는 드라이버를 고르고 이유를 쓰세요.
1. 한빛 마켓의 웹 · API · DB 컨테이너 세 개가 서로 이름으로 통신해야 한다.
2. 바다 서점의 이미지 변환 배치는 입력 파일을 읽어 결과 파일만 쓰고, 외부로 아무것도 보내면 안 된다.
3. Linux 서버의 노드 모니터링 에이전트가 호스트의 모든 네트워크 장치 통계를 읽어야 한다.

::: details 정답 보기

1. **사용자 정의 bridge** — 내장 DNS로 이름 통신이 되고, 다른 프로젝트와 분리됩니다.
2. **none** — 네트워크가 없어 외부로 데이터를 내보낼 수 없습니다.
3. **host** — 호스트의 네트워크 장치를 그대로 봐야 합니다. 격리가 사라지므로 믿을 수 있는 이미지만 씁니다.
:::

## 확인 퀴즈

1. `--network`를 지정하지 않은 컨테이너는 어느 네트워크에 붙나요?
2. 기본 bridge에서 컨테이너 이름으로 통신이 안 되는 이유는?
3. `--link`는 이름을 어떤 방식으로 풀어 주나요? 왜 권장하지 않나요?
4. host 네트워크에서 `-p`를 쓰면 어떻게 되나요?
5. Docker Desktop 4.27에서 host 네트워크 컨테이너의 포트에 Windows가 접속하지 못한 이유는?

::: details 정답 보기

1. 기본 bridge 네트워크(이름 `bridge`, 장치 `docker0`)입니다.
2. 기본 bridge에는 컨테이너 이름을 IP로 바꿔 주는 내장 DNS가 없기 때문입니다.
3. 상대 컨테이너의 IP를 `/etc/hosts`에 적어 줍니다. 레거시 기능이고, 상대가 다시 만들어지면 IP가 낡고, 관리가 어렵기 때문입니다.
4. 무시됩니다(경고 `Published ports are discarded`). 컨테이너 포트가 곧 호스트 포트입니다.
5. host 네트워크의 호스트가 Windows가 아니라 Docker Desktop의 Linux 가상 머신이고, 그 포트가 Windows로 전달되지 않기 때문입니다.
:::

## 정리

- 드라이버는 네트워크를 만드는 방식입니다. 기본 제공은 `bridge` · `host` · `none`(드라이버 `null`)입니다.
- 기본 bridge는 내장 DNS가 없어 **컨테이너 이름으로 통신할 수 없습니다.** `--link`는 레거시입니다.
- `host`는 NAT · 격리 없이 호스트 네트워크를 그대로 씁니다. `-p`는 무시되고, Docker Desktop에서는 VM의 네트워크라 Linux와 다르게 동작합니다.
- `none`은 루프백만 남겨 외부와 완전히 끊습니다.
- `overlay`는 여러 호스트, `macvlan` · `ipvlan`은 랜에 직접 붙이는 특수 용도입니다.
- 대부분은 **사용자 정의 bridge**를 씁니다.

## 다음 단계

[사용자 정의 네트워크와 내장 DNS](./03-user-defined-network)에서 사용자 정의 bridge를 직접 만들고, 컨테이너 이름과 별칭으로 통신하며, 실행 중인 컨테이너를 네트워크에 붙이고 떼어 봅니다.
