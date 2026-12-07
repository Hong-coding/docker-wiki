---
title: '컨테이너 네트워크 기초: IP · 포트 · NAT'
---

# 컨테이너 네트워크 기초: IP · 포트 · NAT

<LessonMeta level="중급" :minutes="40" prev="Part 3에서 볼륨 · 바인드 마운트 · tmpfs로 컨테이너의 데이터를 지키고 백업 · 복원했습니다." />

## 이번에 배울 것

- IP 주소, 포트, 서브넷, 게이트웨이, NAT가 무엇인지 입문자 눈높이로 이해하기
- 컨테이너 하나가 네트워크에 붙는 구조: 호스트 · `docker0` 브리지 · veth 쌍 · 컨테이너의 `eth0`
- 컨테이너 안에서 `ip addr`, `ip route`, `/etc/resolv.conf`, `/etc/hosts`로 네트워크 설정 읽기
- 포트 매핑(`-p 9330:80`)이 실제로 하는 일과 `docker port`로 확인하기
- `0.0.0.0`과 `127.0.0.1`에 묶는 것의 차이, `-P`의 무작위 포트
- Docker Desktop(Windows · macOS)에서 컨테이너 IP로 직접 접속이 안 되는 이유

## 먼저 알아 둘 것

- 컨테이너를 실행 · 중지 · 삭제할 수 있어야 합니다([컨테이너 수명 주기](../part1-container/02-lifecycle)).
- `-p` 옵션으로 포트를 연 적이 있으면 좋습니다([포트 매핑과 환경 변수](../part1-container/04-ports-env)). 이번 레슨은 그 `-p`가 **안쪽에서 무슨 일을 하는지**를 봅니다.
- 이 레슨의 실습 이름은 `dw-d-`로 시작합니다(예: `dw-d-web`). 포트는 `9330`~`9344` 범위를 씁니다. 다른 프로그램이 같은 포트를 쓰고 있으면 숫자를 바꿔도 됩니다.

## 비유로 이해하기

컨테이너 네트워크는 **큰 건물 안의 사무실**과 비슷합니다.

- **호스트(host, Docker가 돌아가는 컴퓨터)** 는 건물입니다. 건물에는 바깥 도로에서 찾아오는 **대표 주소**가 하나 있습니다.
- **컨테이너**는 건물 안의 사무실입니다. 사무실마다 **내선 번호**(컨테이너 IP, 예: `172.17.0.7`)가 있지만, 이 번호는 건물 안에서만 통합니다.
- **`docker0` 브리지**는 층마다 있는 **내선 교환기**입니다. 같은 층 사무실끼리는 교환기를 거쳐 서로 전화할 수 있습니다.
- **포트(port)** 는 사무실 안의 **창구 번호**입니다. 한 사무실(컨테이너)에 창구가 여러 개(80번 웹 창구, 5432번 DB 창구) 있을 수 있습니다.
- **포트 매핑(`-p 9330:80`)** 은 건물 안내 데스크에 "대표 번호 9330번으로 걸려 온 전화는 ○○ 사무실 80번 창구로 돌려 주세요"라고 **돌려주기 규칙**을 적어 두는 것입니다.
- **NAT(Network Address Translation, 주소 변환)** 는 이 돌려주기를 해 주는 안내 데스크의 일 자체입니다. 사무실에서 바깥으로 거는 전화도 안내 데스크가 "대표 번호에서 거는 것처럼" 바꿔서 내보냅니다.

바깥 사람은 사무실 내선 번호를 몰라도, 대표 번호와 창구 번호만 알면 원하는 사무실에 닿을 수 있습니다. 이것이 컨테이너 네트워크의 핵심입니다.

## 개념 설명

### IP 주소 · 포트 · 서브넷을 한 번에

네트워크 용어 몇 개를 먼저 짚습니다.

| 용어 | 뜻 | 예 |
|---|---|---|
| IP 주소 | 네트워크에서 기계(또는 컨테이너) 하나를 가리키는 번호 | `172.17.0.7` |
| 포트(port) | 한 기계 안에서 프로그램 하나를 가리키는 번호(0~65535) | 웹 `80`, PostgreSQL `5432` |
| 서브넷(subnet) | 같은 동네로 묶인 IP 주소 범위. `/16`은 앞 16비트가 같은 주소끼리 한 동네라는 뜻 | `172.17.0.0/16` = `172.17.0.0`~`172.17.255.255` |
| 게이트웨이(gateway) | 동네 바깥으로 나갈 때 거치는 출입문 주소 | `172.17.0.1` |
| 루프백(loopback) | "나 자신"을 가리키는 특별한 주소 | `127.0.0.1`, `localhost` |
| NAT | 주소를 바꿔 끼워 안쪽 주소와 바깥 주소를 이어 주는 기술 | 호스트 `9330` → 컨테이너 `80` |

"주소:포트" 한 쌍이 있어야 원하는 프로그램에 닿습니다. 예를 들어 `localhost:9330`은 "내 컴퓨터의 9330번 창구"입니다.

::: tip 사설 IP 대역
`172.17.x.x`, `192.168.x.x`, `10.x.x.x`는 **사설 IP 대역**입니다. 인터넷에서 직접 찾아올 수 없는, 건물 안 내선 번호 같은 주소입니다. Docker는 기본적으로 `172.17.0.0/16`부터 사설 대역을 골라 컨테이너에 나눠 줍니다.
:::

### 전체 구조: 호스트 · docker0 · veth · 컨테이너

Docker 엔진(Linux)은 처음 켜질 때 `docker0`라는 **가상 브리지**(bridge, 소프트웨어로 만든 스위치)를 만듭니다. 컨테이너를 기본 설정으로 실행하면 다음 일이 일어납니다.

1. Docker가 **veth 쌍**(virtual ethernet pair, 양 끝이 이어진 가상 랜선)을 하나 만듭니다.
2. 랜선 한쪽 끝은 컨테이너 안으로 들어가 `eth0`라는 이름이 됩니다.
3. 다른 끝은 호스트 쪽에 남아 `docker0` 브리지에 꽂힙니다.
4. 컨테이너 `eth0`에 `172.17.0.0/16` 범위의 IP가 하나 배정되고, 게이트웨이는 `docker0`의 주소 `172.17.0.1`이 됩니다.

```mermaid
flowchart TB
  out["바깥 네트워크 · 인터넷"]
  subgraph host["호스트 (Docker 엔진이 도는 Linux)"]
    nic["호스트 네트워크 카드<br/>eth0"]
    nat["NAT 규칙<br/>(iptables)"]
    br["docker0 브리지<br/>172.17.0.1/16"]
    v1["veth (호스트 쪽 끝)"]
    v2["veth (호스트 쪽 끝)"]
  end
  subgraph c1["컨테이너 dw-d-web"]
    e1["eth0<br/>172.17.0.7"]
  end
  subgraph c2["컨테이너 dw-d-peek"]
    e2["eth0<br/>172.17.0.6"]
  end
  out <--> nic
  nic <--> nat
  nat <--> br
  br --- v1
  br --- v2
  v1 ---|"veth 쌍"| e1
  v2 ---|"veth 쌍"| e2
```

그림을 글로 다시 정리하면, 컨테이너마다 가상 랜선(veth 쌍)이 하나씩 있고 그 랜선이 모두 `docker0` 브리지에 꽂혀 있습니다. 같은 브리지에 꽂힌 컨테이너끼리는 IP로 바로 통신할 수 있고, 바깥으로 나가거나 바깥에서 들어오는 통신은 호스트의 NAT 규칙(Linux의 `iptables`)을 거칩니다.

::: info Docker Desktop은 한 겹이 더 있습니다
Windows와 macOS에는 Linux 커널이 없으므로, Docker Desktop은 작은 **Linux 가상 머신**(Windows는 WSL2 위)을 띄우고 그 안에서 Docker 엔진을 돌립니다. 위 그림의 "호스트"는 사실 그 가상 머신이고, Windows는 한 겹 더 바깥에 있습니다. Docker Desktop이 Windows의 `localhost`로 들어온 요청을 가상 머신까지 전달해 주기 때문에 `-p`로 연 포트는 Windows에서도 `localhost`로 접속됩니다. 이 차이가 아래 "컨테이너 IP로 직접 접속"에서 드러납니다.
:::

### 기본 bridge 네트워크 살펴보기

`docker0`는 Docker 안에서 `bridge`라는 이름의 네트워크로 보입니다.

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

- `bridge`, `host`, `none` 세 개는 Docker가 처음부터 만들어 두는 네트워크입니다. 각각의 차이는 다음 레슨 [네트워크 드라이버](./02-network-drivers)에서 봅니다.
- `...` 아래는 Compose 등으로 만들어진 다른 네트워크라 줄였습니다. 네트워크 ID는 PC마다 다릅니다.

기본 bridge의 주소 범위와 게이트웨이를 봅니다. `--format`에 넣는 템플릿은 중괄호 두 쌍으로 감싼 Go 템플릿입니다.

```bash
docker network inspect bridge --format '{{json .IPAM.Config}}'
```

```text
[{"Subnet":"172.17.0.0/16","Gateway":"172.17.0.1"}]
```

- `Subnet`: 이 네트워크의 컨테이너가 받을 수 있는 주소 범위입니다.
- `Gateway`: 컨테이너가 바깥으로 나갈 때 거치는 주소, 곧 `docker0` 브리지 자신의 주소입니다.

`--format` 없이 `docker network inspect bridge`를 치면 옵션도 볼 수 있습니다. 그중 몇 개만 옮깁니다.

```text
"com.docker.network.bridge.default_bridge": "true",
"com.docker.network.bridge.enable_icc": "true",
"com.docker.network.bridge.enable_ip_masquerade": "true",
"com.docker.network.bridge.host_binding_ipv4": "0.0.0.0",
"com.docker.network.bridge.name": "docker0",
"com.docker.network.driver.mtu": "1500"
```

| 옵션 | 뜻 |
|---|---|
| `bridge.name: docker0` | 호스트에 만들어진 브리지 장치 이름 |
| `enable_icc: true` | ICC(Inter-Container Communication). 같은 브리지의 컨테이너끼리 통신 허용 |
| `enable_ip_masquerade: true` | IP 마스커레이드(NAT의 한 종류). 컨테이너가 바깥으로 나갈 때 호스트 주소로 바꿔 내보냄 |
| `host_binding_ipv4: 0.0.0.0` | `-p`에 주소를 안 적으면 호스트의 모든 주소에 포트를 엶 |
| `mtu: 1500` | 한 번에 보내는 패킷 최대 크기 |

### 컨테이너 안에서 네트워크 설정 읽기

컨테이너 하나를 띄워 안쪽 설정을 한꺼번에 봅니다. `alpine:3.20`에는 `ip` 명령(BusyBox 판)이 들어 있습니다.

```bash
docker run --rm --name dw-d-peek alpine:3.20 sh -c 'ip addr; echo ===; ip route; echo ===; cat /etc/resolv.conf; echo ===; cat /etc/hosts'
```

```text
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever
30: eth0@if31: <BROADCAST,MULTICAST,UP,LOWER_UP,M-DOWN> mtu 1500 qdisc noqueue state UP
    link/ether 02:42:ac:11:00:06 brd ff:ff:ff:ff:ff:ff
    inet 172.17.0.6/16 brd 172.17.255.255 scope global eth0
       valid_lft forever preferred_lft forever
===
default via 172.17.0.1 dev eth0
172.17.0.0/16 dev eth0 scope link  src 172.17.0.6
===
# DNS requests are forwarded to the host. DHCP DNS options are ignored.
nameserver 192.168.65.7
===
127.0.0.1	localhost
::1	localhost ip6-localhost ip6-loopback
fe00::0	ip6-localnet
ff00::0	ip6-mcastprefix
ff02::1	ip6-allnodes
ff02::2	ip6-allrouters
172.17.0.6	b6cbca6abc24
```

하나씩 읽어 봅니다.

1. **`ip addr`** — 네트워크 장치 목록입니다.
   - `lo`: 루프백. 컨테이너 자기 자신(`127.0.0.1`)입니다. **컨테이너 안의 `localhost`는 호스트가 아니라 컨테이너 자신**이라는 점을 꼭 기억합니다.
   - `eth0@if31`: veth 쌍의 컨테이너 쪽 끝입니다. `@if31`은 "짝꿍이 호스트 쪽 31번 장치"라는 뜻입니다.
   - `inet 172.17.0.6/16`: 이 컨테이너가 받은 IP입니다. 실행할 때마다, PC마다 다릅니다.
   - `link/ether 02:42:ac:11:00:06`: MAC 주소. 뒤쪽 `ac:11:00:06`은 16진수로 `172.17.0.6`과 같습니다.
2. **`ip route`** — 길 안내표입니다.
   - `default via 172.17.0.1`: 모르는 곳으로 가는 패킷은 게이트웨이 `172.17.0.1`(docker0)로 보냅니다.
   - `172.17.0.0/16 dev eth0`: 같은 동네(`172.17.x.x`)는 `eth0`로 직접 보냅니다.
3. **`/etc/resolv.conf`** — 이름(도메인)을 IP로 바꿔 주는 DNS 서버 주소입니다. 기본 bridge에서는 호스트의 DNS 설정을 거의 그대로 받습니다. Docker Desktop에서는 `192.168.65.7` 같은 Desktop 내부 주소가 보입니다(Docker Desktop 버전에 따라 다를 수 있습니다). 사용자 정의 네트워크에서는 이 값이 `127.0.0.11`로 바뀌는데, [사용자 정의 네트워크와 내장 DNS](./03-user-defined-network)에서 다룹니다.
4. **`/etc/hosts`** — 이름표 파일입니다. 마지막 줄에 컨테이너 ID 앞 12자리(`b6cbca6abc24`)가 자기 IP로 적혀 있습니다. 컨테이너의 호스트 이름(hostname)이 기본으로 컨테이너 ID이기 때문입니다.

### 포트 매핑과 NAT

이제 nginx 웹 서버를 띄우고 호스트 포트 `9330`을 컨테이너 포트 `80`에 연결합니다.

```bash
docker run -d --name dw-d-web -p 9330:80 nginx:1.27-alpine
```

```text
cb6bdcce23f3a6fefb11c60b041f9981196b2f092d76034ecb00be417f844f82
```

출력은 새 컨테이너의 ID입니다(실행할 때마다 다릅니다). 어느 포트가 어디로 이어졌는지 봅니다.

```bash
docker ps --filter name=dw-d- --format "table {{.Names}}\t{{.Ports}}"
docker port dw-d-web
```

```text
NAMES      PORTS
dw-d-web   0.0.0.0:9330->80/tcp
80/tcp -> 0.0.0.0:9330
```

- `0.0.0.0:9330->80/tcp`: 호스트의 **모든 주소**(`0.0.0.0`)의 9330번으로 온 TCP 연결을 컨테이너의 80번으로 넘깁니다.
- `docker port`는 같은 정보를 "컨테이너 포트 → 호스트 포트" 방향으로 보여 줍니다.

호스트(Windows)에서 접속해 봅니다. PowerShell 5.1의 `curl`은 `Invoke-WebRequest`의 별칭이라 출력이 다르므로, PowerShell에서는 `curl.exe`라고 적습니다.

::: code-group

```bash [bash]
curl -sI http://localhost:9330 | head -3
```

```powershell [PowerShell]
curl.exe -sI http://localhost:9330
```

:::

```text
HTTP/1.1 200 OK
Server: nginx/1.27.5
Date: Mon, 30 Nov 2026 00:54:47 GMT
```

`200 OK`면 성공입니다. 요청이 지나간 길을 순서대로 그리면 다음과 같습니다.

```mermaid
sequenceDiagram
  participant B as 브라우저 또는 curl
  participant H as 호스트 9330번
  participant N as NAT 규칙
  participant C as dw-d-web 80번
  B->>H: localhost 9330 으로 요청
  H->>N: 9330 으로 온 요청 확인
  N->>C: 목적지를 172.17.0.7 80 으로 바꿔 전달
  C-->>N: 응답 200 OK
  N-->>B: 출발지를 호스트 주소로 바꿔 돌려줌
```

curl은 호스트의 9330번에 요청했을 뿐인데, NAT 규칙이 목적지를 컨테이너의 `172.17.0.7:80`으로 바꿔 끼워 전달하고, 응답은 다시 호스트 주소에서 온 것처럼 바꿔 돌려줍니다. 이 "목적지 바꿔 끼우기"를 DNAT(Destination NAT)라고 하고, 컨테이너가 바깥으로 나갈 때 출발지를 호스트 주소로 바꾸는 것을 SNAT(Source NAT), 또는 마스커레이드라고 합니다. Linux에서는 Docker가 이 규칙을 `iptables`에 자동으로 넣습니다. Docker Desktop에서는 추가로 Desktop의 포트 전달 프로그램이 Windows의 `localhost`와 가상 머신을 이어 줍니다.

### 같은 bridge의 컨테이너끼리는 IP로 통신

`dw-d-web`의 IP를 확인하고, 다른 컨테이너에서 그 IP로 접속해 봅니다.

```bash
docker inspect dw-d-web --format '{{.NetworkSettings.IPAddress}}'
```

```text
172.17.0.7
```

```bash
docker run --rm alpine:3.20 sh -c 'wget -qO- http://172.17.0.7 | head -4'
```

```text
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
```

- 같은 `docker0` 브리지에 붙어 있으므로 IP로 바로 닿습니다. 이때는 포트 매핑과 상관없이 **컨테이너 포트 80**으로 접속합니다. 컨테이너끼리 통신할 때는 `-p`가 필요 없습니다.
- IP는 PC마다, 실행 순서마다 달라집니다. 위 명령의 `172.17.0.7`은 자기 출력에 나온 값으로 바꿉니다.
- 그런데 IP는 컨테이너를 다시 만들 때마다 바뀔 수 있어서, 실무에서는 IP 대신 **이름**으로 부르고 싶습니다. 기본 bridge에서 이름으로 부르면 어떻게 되는지는 다음 레슨에서 직접 확인합니다.

### 컨테이너 IP로 호스트에서 직접 접속 (Docker Desktop)

Linux 서버라면 호스트가 `docker0`에 직접 붙어 있으므로 호스트에서 `curl http://172.17.0.7`이 됩니다. Docker Desktop에서는 어떨까요?

::: code-group

```bash [bash]
curl -s -m 3 http://172.17.0.7 ; echo "exit=$?"
```

```powershell [PowerShell]
curl.exe -s -m 3 http://172.17.0.7 ; "exit=$LASTEXITCODE"
```

:::

```text
exit=28
```

- `-m 3`은 3초 뒤 포기하라는 옵션이고, 종료 코드 `28`은 curl의 "시간 초과"입니다.
- Docker Desktop의 컨테이너 IP는 **가상 머신 안쪽 주소**라서 Windows에서는 닿지 않습니다. Windows에서 컨테이너에 접속하려면 `-p`로 포트를 열고 `localhost:호스트포트`를 씁니다.

| 접속하는 곳 → 대상 | Linux | Docker Desktop (Windows · macOS) |
|---|---|---|
| 호스트 → `localhost:9330` (`-p` 열린 포트) | 됨 | 됨 |
| 호스트 → 컨테이너 IP `172.17.0.7:80` | 됨 | **안 됨** |
| 같은 네트워크 컨테이너 → `172.17.0.7:80` | 됨 | 됨 |

### 어디에 포트를 열까: 0.0.0.0과 127.0.0.1

`-p 9330:80`처럼 앞에 주소를 쓰지 않으면 `0.0.0.0`(모든 주소)에 포트가 열립니다. 같은 와이파이 · 사내망의 다른 PC도 `내 PC IP:9330`으로 접속할 수 있다는 뜻입니다(방화벽 설정에 따라 다름).

내 PC에서만 접속되게 하려면 주소를 붙입니다.

```bash
docker run -d --name dw-d-local -p 127.0.0.1:9331:80 nginx:1.27-alpine
docker ps --filter name=dw-d-local --format "{{.Ports}}"
```

```text
127.0.0.1:9331->80/tcp
```

`127.0.0.1:9331->80/tcp`로 바뀌었습니다. 개발용 DB · 관리 도구처럼 바깥에 보일 필요가 없는 포트는 이렇게 여는 습관을 들입니다.

::: warning 방화벽을 우회할 수 있습니다
Linux 서버에서 `-p`로 연 포트는 Docker가 `iptables`에 직접 규칙을 넣기 때문에, `ufw` 같은 방화벽 도구로 막아 둔 포트도 열릴 수 있습니다(공식 문서 기준, 이 위키 환경에서는 Linux 서버로 확인하지 않았습니다). 서버에서는 꼭 필요한 포트만 열고, 내부용 포트는 `127.0.0.1:`에 묶습니다.
:::

### -P: 무작위 포트로 열기

대문자 `-P`(`--publish-all`)는 이미지에 `EXPOSE`로 적힌 포트를 **호스트의 빈 포트 아무거나**에 엽니다.

```bash
docker run -d --name dw-d-rand -P nginx:1.27-alpine
docker port dw-d-rand
```

```text
80/tcp -> 0.0.0.0:32768
```

- 호스트 포트(`32768`)는 그때그때 비어 있는 번호가 골라집니다. 매번 바뀌므로 주로 테스트에서 포트 충돌을 피할 때 씁니다.
- `EXPOSE`는 "이 이미지는 80번을 쓴다"는 **설명서**일 뿐, 그것만으로 포트가 열리지 않습니다. 실제로 여는 것은 `-p`나 `-P`입니다.

실습 컨테이너를 정리합니다(`dw-d-web`은 다음 레슨에서 다시 만들므로 지워도 됩니다).

```bash
docker rm -f dw-d-local dw-d-rand
```

::: danger docker rm -f
`-f`는 실행 중인 컨테이너도 강제로 멈추고 지웁니다. 컨테이너 안에만 있던 데이터는 되돌릴 수 없습니다. 이름이 `dw-d-`로 시작하는지 확인하고 실행합니다.
:::

## 자주 하는 실수

### 1. 포트가 이미 쓰이고 있다

```text
docker: Error response from daemon: driver failed programming external connectivity on endpoint dw-d-web2 (546c8aceaefb...): Bind for 0.0.0.0:9330 failed: port is already allocated.
```

- **원인**: 호스트의 9330번을 이미 다른 컨테이너(`dw-d-web`)나 프로그램이 쓰고 있습니다. 호스트 포트 하나는 한 곳에만 연결할 수 있습니다.
- **해결**: 다른 호스트 포트를 씁니다(`-p 9332:80`). 누가 쓰는지 보려면 아래 명령으로 컨테이너별 포트를 봅니다. 이 오류가 나도 컨테이너는 **만들어진 채로 남아 있으므로**(`Created` 상태) `docker rm dw-d-web2`로 지우고 다시 실행합니다.

```bash
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

### 2. 컨테이너 안에서 localhost로 호스트를 부른다

```text
wget: can't connect to remote host (127.0.0.1): Connection refused
```

- **원인**: 컨테이너 안의 `localhost`(`127.0.0.1`)는 **컨테이너 자기 자신**입니다. 호스트에서 돌고 있는 프로그램이나 다른 컨테이너가 아닙니다.
- **해결**: 다른 컨테이너는 같은 사용자 정의 네트워크에 넣고 **컨테이너 이름**으로 부릅니다([사용자 정의 네트워크와 내장 DNS](./03-user-defined-network)). 호스트의 프로그램은 Docker Desktop에서 `host.docker.internal`로 부릅니다([컨테이너 간 통신 실습](./04-container-communication)).

### 3. 호스트에서 컨테이너 IP로 접속이 안 된다

```text
exit=28
```

- **원인**: Docker Desktop에서 컨테이너 IP(`172.17.x.x`)는 가상 머신 안쪽 주소입니다.
- **해결**: `-p 호스트포트:컨테이너포트`로 열고 `localhost:호스트포트`로 접속합니다.

### 4. 포트 순서를 거꾸로 적는다

`-p 80:9330`처럼 쓰면 "호스트 80번 → 컨테이너 9330번"이 되어, nginx가 듣지 않는 9330번으로 보내게 됩니다. 접속하면 연결이 끊기거나 응답이 없습니다.

- **원인**: `-p`의 순서는 항상 **`호스트:컨테이너`** 입니다.
- **해결**: "왼쪽이 바깥, 오른쪽이 안쪽"으로 외웁니다. `docker port`로 방향을 다시 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 내 컨테이너의 IP와 게이트웨이

`alpine:3.20` 컨테이너를 `--rm`으로 실행해, 컨테이너의 IP와 기본 게이트웨이 주소를 출력해 보세요.

::: details 정답 보기

```bash
docker run --rm alpine:3.20 sh -c 'ip -4 addr show eth0; ip route'
```

`inet 172.17.0.x/16`이 IP, `default via 172.17.0.1`의 `172.17.0.1`이 게이트웨이(docker0)입니다. IP 끝자리는 PC마다 다릅니다.
:::

### 문제 2 ⭐ 포트 확인

`nginx:1.27-alpine`을 이름 `dw-d-q2`, 호스트 포트 `9333`으로 띄우고, `docker port`로 연결을 확인한 뒤 브라우저에서 `http://localhost:9333`을 열어 보세요. 끝나면 지웁니다.

::: details 정답 보기

```bash
docker run -d --name dw-d-q2 -p 9333:80 nginx:1.27-alpine
docker port dw-d-q2
docker rm -f dw-d-q2
```

`80/tcp -> 0.0.0.0:9333`이 나오고 브라우저에 "Welcome to nginx!"가 보이면 성공입니다.
:::

### 문제 3 ⭐⭐ 내 PC에서만 열기

같은 nginx를 이번에는 **이 PC에서만** 접속되도록 `9334`번에 띄우세요. `docker ps`의 PORTS 칸이 어떻게 다른지 설명하세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-q3 -p 127.0.0.1:9334:80 nginx:1.27-alpine
docker ps --filter name=dw-d-q3
docker rm -f dw-d-q3
```

PORTS가 `0.0.0.0:...`가 아니라 `127.0.0.1:9334->80/tcp`로 나옵니다. 루프백 주소에만 열렸으므로 같은 네트워크의 다른 PC에서는 접속할 수 없습니다.
:::

### 문제 4 ⭐⭐ 컨테이너끼리 IP로

`dw-d-q4`라는 nginx를 **포트를 열지 않고** 띄운 다음, 다른 `alpine:3.20` 컨테이너에서 그 IP로 웹 페이지 제목을 받아 오세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-q4 nginx:1.27-alpine
docker inspect dw-d-q4 --format '{{.NetworkSettings.IPAddress}}'
docker run --rm alpine:3.20 sh -c 'wget -qO- http://172.17.0.8 | grep title'
docker rm -f dw-d-q4
```

`172.17.0.8`은 위 `inspect`에 나온 값으로 바꿉니다. 컨테이너끼리는 `-p` 없이 컨테이너 포트(80)로 바로 통신합니다.
:::

### 문제 5 ⭐⭐⭐ MAC 주소 읽기

문제 1의 출력에서 `link/ether 02:42:ac:11:00:06` 같은 MAC 주소를 찾아, 뒤의 네 칸이 컨테이너 IP와 어떤 관계인지 설명하세요.

::: details 정답 보기

`ac:11:00:06`을 16진수에서 10진수로 바꾸면 `ac`=172, `11`=17, `00`=0, `06`=6, 곧 `172.17.0.6`입니다. 기본 bridge에서 Docker는 IP를 바탕으로 MAC 주소를 만듭니다(앞의 `02:42`는 Docker가 쓰는 고정 머리). Docker 버전과 네트워크 종류에 따라 이 규칙은 달라질 수 있습니다.
:::

## 확인 퀴즈

1. `-p 9330:80`에서 9330과 80은 각각 무엇의 포트인가요?
2. 컨테이너 안에서 `localhost`는 무엇을 가리키나요?
3. 같은 bridge에 있는 컨테이너끼리 통신할 때 `-p`가 필요한가요?
4. Docker Desktop에서 Windows가 컨테이너 IP(`172.17.0.7`)로 접속할 수 없는 이유는?
5. `-p 127.0.0.1:9331:80`과 `-p 9331:80`의 차이는?

::: details 정답 보기

1. 9330은 호스트 포트, 80은 컨테이너 포트입니다(`호스트:컨테이너`).
2. 컨테이너 자기 자신입니다. 호스트가 아닙니다.
3. 필요 없습니다. 컨테이너 IP와 컨테이너 포트로 바로 통신합니다. `-p`는 호스트 바깥에서 들어올 때만 필요합니다.
4. 컨테이너 IP는 Docker Desktop이 띄운 Linux 가상 머신 안쪽 주소라서 Windows에서 길이 없습니다.
5. 앞의 것은 호스트의 루프백에만 열려 이 PC에서만 접속되고, 뒤의 것은 모든 주소(`0.0.0.0`)에 열려 다른 PC에서도 접속될 수 있습니다.
:::

## 정리

- 컨테이너는 veth 쌍으로 `docker0` 브리지에 붙고, `172.17.0.0/16`에서 IP를 받으며, 게이트웨이는 `172.17.0.1`입니다.
- 컨테이너 안의 `localhost`는 컨테이너 자신입니다.
- `-p 호스트:컨테이너`는 NAT 규칙을 만들어 호스트 포트로 온 요청을 컨테이너 포트로 넘깁니다. 확인은 `docker port`.
- 같은 네트워크의 컨테이너끼리는 `-p` 없이 컨테이너 포트로 통신합니다.
- Docker Desktop에서는 호스트가 컨테이너 IP로 직접 닿지 않으므로 `localhost:호스트포트`를 씁니다.
- 바깥에 보일 필요가 없는 포트는 `127.0.0.1:`에 묶습니다.

## 다음 단계

[네트워크 드라이버: bridge · host · none](./02-network-drivers)에서 기본 bridge 말고 어떤 네트워크 종류가 있는지, 그리고 기본 bridge에서는 왜 컨테이너 **이름**으로 통신할 수 없는지 직접 재현해 봅니다.
