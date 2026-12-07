---
title: 사용자 정의 네트워크와 내장 DNS
---

# 사용자 정의 네트워크와 내장 DNS

<LessonMeta level="중급" :minutes="45" prev="bridge · host · none 드라이버의 차이와 기본 bridge에서는 컨테이너 이름으로 통신할 수 없다는 한계를 확인했습니다." />

## 이번에 배울 것

- `docker network create`로 사용자 정의 bridge 네트워크 만들기(서브넷 · 게이트웨이 지정 포함)
- 내장 DNS 서버 `127.0.0.11`이 컨테이너 이름을 IP로 바꿔 주는 원리
- `--network-alias`로 별칭 붙이기, 같은 별칭을 여러 컨테이너에 주었을 때의 동작
- `docker network connect` · `disconnect`로 **실행 중인** 컨테이너를 네트워크에 붙이고 떼기
- 한 컨테이너를 여러 네트워크에 붙여 앞단 · 뒷단을 나누는 구성
- `docker network inspect` · `ls` · `rm`으로 네트워크 살펴보고 지우기

## 먼저 알아 둘 것

- [네트워크 드라이버](./02-network-drivers)에서 기본 bridge가 이름을 풀지 못하는 것을 직접 봤어야 합니다.
- 이 레슨은 앞 레슨에서 만든 nginx 컨테이너 `dw-d-web`(기본 bridge, 포트 9330)을 다시 씁니다. 없으면 먼저 만듭니다.

```bash
docker run -d --name dw-d-web -p 9330:80 nginx:1.27-alpine
```

## 비유로 이해하기

기본 bridge가 **이름표 없는 공용 휴게실**이라면, 사용자 정의 네트워크는 **팀마다 따로 만든 회의실**입니다.

- 회의실(네트워크)에 들어온 사람(컨테이너)은 **출입 명부**에 이름이 적힙니다.
- 회의실 문 옆에는 **안내원**(내장 DNS, `127.0.0.11`)이 서 있어서 "dw-d-api 씨 어디 계세요?"라고 물으면 자리(IP)를 알려 줍니다.
- 사람에게 **별명**(네트워크 별칭)을 붙여 둘 수도 있습니다. "api 담당 찾아요"라고 해도 안내원이 알아듣습니다. 같은 별명을 가진 사람이 둘이면 안내원은 둘 다 알려 줍니다.
- 한 사람이 회의실 두 개에 **동시에 소속**될 수도 있고, 회의 중간에 다른 회의실로 **들어가거나 나올** 수도 있습니다(`connect` · `disconnect`).
- 다른 회의실 사람은 이 회의실의 명부를 볼 수 없습니다. 팀끼리 자연스럽게 분리됩니다.

## 개념 설명

### 네트워크 만들기

```bash
docker network create dw-d-net
```

```text
471a1e487daf1cabf15d365b9d3e5ac20b1421c52daf53e4cca7480558ca17cc
```

출력은 새 네트워크의 ID입니다. 드라이버를 적지 않으면 `bridge` 드라이버로 만들어집니다(`--driver bridge`와 같음). 주소 범위를 봅니다.

```bash
docker network inspect dw-d-net --format '{{.Driver}} {{json .IPAM.Config}}'
```

```text
bridge [{"Subnet":"172.28.0.0/16","Gateway":"172.28.0.1"}]
```

- Docker가 겹치지 않는 사설 대역(`172.28.0.0/16`)을 골라 주었습니다. 이미 있는 네트워크 수에 따라 `172.18`, `172.19`... 처럼 PC마다 다른 대역이 나옵니다.
- `IPAM`은 IP Address Management, 곧 "IP를 나눠 주는 관리자"입니다.
- 호스트 쪽에는 `br-471a1e487daf`처럼 네트워크 ID 앞 12자리로 된 브리지 장치가 새로 생깁니다(앞 레슨에서 host 네트워크로 본 `br-...` 장치들이 이것입니다).

### 이름으로 통신하기

`dw-d-net`에 컨테이너 `dw-d-api`를 띄웁니다. `--network-alias api`는 잠시 뒤에 설명합니다.

```bash
docker run -d --name dw-d-api --network dw-d-net --network-alias api alpine:3.20 sleep 900
```

같은 네트워크에 다른 컨테이너를 띄워 이름으로 불러 봅니다.

```bash
docker run --rm --name dw-d-cli --network dw-d-net alpine:3.20 sh -c 'cat /etc/resolv.conf; echo ===; ping -c 1 -W 2 dw-d-api'
```

```text
nameserver 127.0.0.11
options ndots:0
===
PING dw-d-api (172.28.0.2): 56 data bytes
64 bytes from 172.28.0.2: seq=0 ttl=64 time=2.188 ms

--- dw-d-api ping statistics ---
1 packets transmitted, 1 packets received, 0% packet loss
round-trip min/avg/max = 2.188/2.188/2.188 ms
```

앞 레슨에서 `bad address`가 나던 것과 달리 이번에는 이름이 `172.28.0.2`로 풀렸습니다. 차이는 첫 줄에 있습니다.

- 기본 bridge의 `/etc/resolv.conf`는 호스트 쪽 DNS를 가리켰지만, 사용자 정의 네트워크에서는 **`nameserver 127.0.0.11`** 입니다.
- `127.0.0.11`은 Docker 엔진이 컨테이너마다 넣어 주는 **내장 DNS 서버**(embedded DNS) 주소입니다. 컨테이너 안의 루프백 주소처럼 보이지만, 여기로 보낸 DNS 질문은 Docker 엔진이 가로채 답합니다.
- `options ndots:0`은 "점이 없는 짧은 이름도 그대로 먼저 물어보라"는 DNS 옵션입니다.

### 내장 DNS가 답하는 순서

```mermaid
sequenceDiagram
  participant C as dw-d-cli
  participant D as 내장 DNS 127.0.0.11
  participant E as Docker 엔진의 명부
  participant U as 호스트 쪽 DNS
  C->>D: dw-d-api 의 주소는?
  D->>E: 같은 네트워크에 dw-d-api 가 있나
  E-->>D: 있음 172.28.0.2
  D-->>C: 172.28.0.2
  C->>D: example.com 의 주소는?
  D->>E: 같은 네트워크에 있나
  E-->>D: 없음
  D->>U: 바깥 DNS 에 대신 물어봄
  U-->>C: 인터넷 주소 응답
```

내장 DNS는 먼저 **같은 네트워크에 붙은 컨테이너의 이름 · 별칭**에서 찾고, 없으면 호스트 쪽 DNS로 넘겨 인터넷 도메인을 풉니다. 그래서 사용자 정의 네트워크에서도 `apk add`나 `wget https://...`처럼 바깥 주소는 그대로 됩니다.

내장 DNS가 알아듣는 이름은 다음과 같습니다.

| 이름 | 예 | 설명 |
|---|---|---|
| 컨테이너 이름 | `dw-d-api` | `--name`으로 준 이름 |
| 네트워크 별칭 | `api` | `--network-alias`로 준 이름(네트워크마다 따로) |
| 컨테이너 ID 앞부분 | `d80c810fc1a8` | 짧은 ID. 잘 쓰지 않습니다 |
| Compose 서비스 이름 | `db`, `web` | Compose는 서비스 이름을 별칭으로 붙여 줍니다([Compose의 네트워크와 볼륨](../part5-compose/03-networks-volumes)) |

::: tip 다른 네트워크의 이름은 모릅니다
내장 DNS는 **같은 네트워크에 함께 붙은** 컨테이너만 답합니다. 기본 bridge의 `dw-d-web`은 `dw-d-net`에서 이름으로 찾을 수 없습니다. 네트워크가 곧 이름이 통하는 범위라고 기억합니다.
:::

### 별칭(--network-alias)

`dw-d-api`에는 `--network-alias api`로 별칭 `api`를 붙였습니다. 별칭으로 물어봅니다.

```bash
docker run --rm --network dw-d-net alpine:3.20 nslookup api 127.0.0.11
```

```text
Server:		127.0.0.11
Address:	127.0.0.11:53

Non-authoritative answer:

Non-authoritative answer:
Name:	api
Address: 172.28.0.2
```

- `api`가 `dw-d-api`의 IP `172.28.0.2`로 풀렸습니다.
- `nslookup`은 DNS 서버에 이름을 직접 물어보는 도구입니다. BusyBox판은 IPv4 · IPv6 두 번 물어서 `Non-authoritative answer:`가 두 번 나옵니다.

별칭이 좋은 이유는 **역할 이름과 실제 컨테이너 이름을 떼어 놓을 수 있기** 때문입니다. 앱 설정에는 `api`라고만 적어 두고, 실제 컨테이너는 `dw-d-api`, `dw-d-api-v2`처럼 바꿔 끼울 수 있습니다.

#### 같은 별칭을 두 컨테이너에

같은 별칭 `api`로 컨테이너를 하나 더 띄웁니다.

```bash
docker run -d --name dw-d-api2 --network dw-d-net --network-alias api alpine:3.20 sleep 900
docker run --rm --network dw-d-net alpine:3.20 sh -c 'nslookup api 2>/dev/null | grep Address; echo ===; for i in 1 2 3 4; do ping -c1 -W1 api | head -1; done'
```

```text
Address:	127.0.0.11:53
Address: 172.28.0.3
Address: 172.28.0.2
===
PING api (172.28.0.3): 56 data bytes
PING api (172.28.0.2): 56 data bytes
PING api (172.28.0.2): 56 data bytes
PING api (172.28.0.2): 56 data bytes
```

- 내장 DNS가 `api`에 대해 IP **두 개**를 모두 돌려줍니다.
- 답하는 순서가 바뀌기도 해서, 단순한 **DNS 라운드 로빈**(돌아가며 나눠 주기) 효과가 납니다. 다만 위 출력처럼 한쪽으로 몰릴 수 있고, 프로그램이 첫 IP를 기억해 두면 계속 한쪽으로만 갑니다. 진짜 부하 분산이 필요하면 nginx 같은 프록시나 오케스트레이터를 씁니다.

```mermaid
flowchart LR
  subgraph net["dw-d-net (172.28.0.0/16)"]
    dns["내장 DNS<br/>127.0.0.11"]
    a1["dw-d-api<br/>별칭 api<br/>172.28.0.2"]
    a2["dw-d-api2<br/>별칭 api<br/>172.28.0.3"]
    cli["클라이언트 컨테이너"]
  end
  cli -->|"api 는 어디?"| dns
  dns -->|"172.28.0.2, 172.28.0.3"| cli
  cli -.-> a1
  cli -.-> a2
```

그림처럼 별칭 하나 뒤에 컨테이너 여러 개가 숨어 있고, 클라이언트는 DNS가 준 목록 중 하나로 갑니다.

다른 네트워크(기본 bridge)에서는 이 별칭이 통하지 않습니다.

```bash
docker run --rm --network bridge alpine:3.20 ping -c1 -W1 api
```

```text
ping: bad address 'api'
```

### 실행 중인 컨테이너를 붙이고 떼기

앞 레슨에서 만든 `dw-d-web`은 기본 bridge에만 붙어 있습니다. **다시 만들지 않고** `dw-d-net`에도 붙입니다.

```bash
docker network connect dw-d-net dw-d-web
docker inspect dw-d-web --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}} {{end}}'
```

```text
bridge=172.17.0.7 dw-d-net=172.28.0.3
```

- 이제 `dw-d-web`은 네트워크 **두 개**에 동시에 붙어 있고, 네트워크마다 IP가 따로 있습니다. 컨테이너 안에서 `ip addr`를 보면 `eth0`, `eth1` 두 장치가 보입니다.
- 이 실행에서는 `dw-d-api2`를 만들기 전이라 `172.28.0.3`을 받았습니다. 순서에 따라 번호는 달라집니다.

`dw-d-net`의 다른 컨테이너에서 이름으로 접속해 봅니다.

```bash
docker run --rm --network dw-d-net alpine:3.20 sh -c 'wget -qO- http://dw-d-web | grep title'
```

```text
<title>Welcome to nginx!</title>
```

네트워크에 누가 붙어 있는지는 `inspect`로 봅니다. 템플릿의 `println`은 줄 바꿈입니다.

```bash
docker network inspect dw-d-net --format '{{range .Containers}}{{.Name}} {{.IPv4Address}}{{println}}{{end}}'
```

```text
dw-d-api 172.28.0.2/16
dw-d-web 172.28.0.3/16
```

이제 떼어 냅니다.

```bash
docker network disconnect dw-d-net dw-d-web
docker run --rm --network dw-d-net alpine:3.20 wget -T 3 -qO- http://dw-d-web
```

```text
wget: bad address 'dw-d-web'
```

떼어 내자마자 `dw-d-net`의 명부에서 빠져 이름이 풀리지 않습니다. `dw-d-web`은 기본 bridge에 여전히 붙어 있으므로 `localhost:9330` 접속은 그대로 됩니다.

`connect`에 쓸 수 있는 주요 옵션:

| 옵션 | 뜻 |
|---|---|
| `--alias api` | 이 네트워크에서만 쓸 별칭을 붙입니다 |
| `--ip 172.28.0.50` | 고정 IP를 줍니다(서브넷을 직접 지정해 만든 네트워크에서만) |

### 앞단 · 뒷단 네트워크 나누기

한 컨테이너를 여러 네트워크에 붙일 수 있다는 점을 이용하면 **DB를 웹 서버에서 떼어 놓는** 구성을 만들 수 있습니다.

```mermaid
flowchart LR
  user["사용자<br/>localhost:9330"]
  subgraph front["dw-d-front 네트워크"]
    proxy["프록시 nginx"]
  end
  subgraph back["dw-d-back 네트워크"]
    app["앱 서버"]
    db[("DB")]
  end
  user -->|"-p 9330:80"| proxy
  proxy -->|"front + back 둘 다 붙은 앱"| app
  app --> db
```

- 프록시는 `dw-d-front`에만, DB는 `dw-d-back`에만 붙입니다.
- 앱 서버는 두 네트워크 모두에 붙여 다리 역할을 합니다.
- 프록시는 DB의 이름을 모르고 닿을 수도 없습니다. 프록시가 뚫려도 DB까지 바로 가지 못하게 한 겹 막는 것입니다.

그림에서 앱 서버만 두 네트워크에 걸쳐 있으므로, 사용자에서 DB까지 가려면 반드시 앱 서버를 거쳐야 합니다. 이런 분리는 Compose에서 `networks:`로 더 간단하게 적습니다.

### 서브넷 · 게이트웨이 · 고정 IP 지정

회사 사내망이나 VPN 대역과 Docker 대역이 겹치면 접속이 이상해질 수 있습니다. 이럴 때는 대역을 직접 고릅니다.

```bash
docker network create --subnet 10.231.0.0/24 --gateway 10.231.0.1 dw-d-net2
docker run --rm --network dw-d-net2 --ip 10.231.0.50 alpine:3.20 ip -4 -o addr show eth0
```

```text
645: eth0    inet 10.231.0.50/24 brd 10.231.0.255 scope global eth0\       valid_lft forever preferred_lft forever
```

- `--subnet`과 `--gateway`로 범위와 출입문 주소를 정했습니다.
- `--ip`로 고정 IP를 줄 수 있는 것은 **서브넷을 직접 지정한 사용자 정의 네트워크**뿐입니다.
- 그래도 컨테이너끼리는 IP보다 **이름 · 별칭**으로 부르는 것을 권합니다. 고정 IP는 외부 방화벽 규칙처럼 IP가 꼭 필요한 경우에만 씁니다.

`--hostname`은 컨테이너 안에서 보이는 호스트 이름을 바꿉니다. DNS 이름(`--name`, 별칭)과는 별개입니다.

```bash
docker run --rm --network dw-d-net2 --hostname cafe-box alpine:3.20 hostname
```

```text
cafe-box
```

::: info 데몬 기본 대역
`docker network create`가 고르는 기본 대역 목록은 데몬 설정(`daemon.json`)의 `default-address-pools`로 바꿀 수 있습니다. 설정 파일을 바꾸면 엔진을 다시 시작해야 하므로, 공용 PC에서는 담당자와 상의한 뒤 바꿉니다. 이 위키에서는 설정을 바꾸지 않았습니다.
:::

### 네트워크 지우기

```bash
docker network rm dw-d-net
```

```text
Error response from daemon: error while removing network: network dw-d-net id 471a1e487daf... has active endpoints
```

아직 붙어 있는 컨테이너(`dw-d-api`, `dw-d-api2`)가 있어서 지워지지 않았습니다(ID는 줄였습니다). **엔드포인트(endpoint)** 는 "네트워크에 꽂힌 컨테이너의 접속 지점"입니다. 컨테이너를 먼저 지우고 네트워크를 지웁니다.

```bash
docker rm -f dw-d-api dw-d-api2
docker network rm dw-d-net dw-d-net2
```

```text
dw-d-api
dw-d-api2
dw-d-net
dw-d-net2
```

::: danger 네트워크 삭제는 이름을 확인하고
`docker network rm`은 되돌릴 수 없습니다. 다른 프로젝트의 Compose 네트워크(`프로젝트명_default`)를 지우면 그 프로젝트를 다시 올릴 때까지 컨테이너끼리 통신이 끊깁니다. 이름이 `dw-d-`로 시작하는지 확인합니다. 쓰지 않는 네트워크를 한꺼번에 지우는 `docker network prune`은 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)에서 설명만 합니다.
:::

### 네트워크 명령 한눈에

| 명령 | 하는 일 |
|---|---|
| `docker network create 이름` | 사용자 정의 bridge 만들기 |
| `docker network ls` | 목록 |
| `docker network inspect 이름` | 대역 · 옵션 · 붙은 컨테이너 보기 |
| `docker network connect 네트워크 컨테이너` | 실행 중인 컨테이너를 붙이기 |
| `docker network disconnect 네트워크 컨테이너` | 떼기 |
| `docker network rm 이름` | 지우기(붙은 컨테이너가 없어야 함) |
| `docker run --network 이름 --network-alias 별칭` | 처음부터 붙여 실행 |

## 자주 하는 실수

### 1. 컨테이너가 붙어 있는 네트워크를 지운다

```text
Error response from daemon: error while removing network: network dw-d-net id 471a1e48... has active endpoints
```

- **원인**: 그 네트워크에 붙은 컨테이너(실행 중이든 멈췄든)가 남아 있습니다.
- **해결**: `docker network inspect dw-d-net`의 `Containers`에서 누가 붙어 있는지 보고, 컨테이너를 지우거나 `docker network disconnect`로 떼어 낸 뒤 다시 지웁니다.

### 2. 같은 이름의 네트워크를 또 만든다

```text
Error response from daemon: network with name dw-d-net2 already exists
```

- **원인**: 네트워크 이름은 한 호스트에서 겹칠 수 없습니다.
- **해결**: `docker network ls --filter name=dw-d-`로 확인하고 그대로 쓰거나 다른 이름을 씁니다. 스크립트에서는 만들기 전에 있는지 먼저 확인합니다.

### 3. 없는 네트워크에 붙인다

```text
docker: Error response from daemon: network dw-d-nope not found.
```

- **원인**: 오타이거나, 아직 `docker network create`를 하지 않았습니다. 기본 bridge와 달리 사용자 정의 네트워크는 **먼저 만들어야** 합니다.
- **해결**: `docker network create dw-d-nope`를 먼저 실행하거나 이름을 고칩니다.

### 4. 다른 네트워크의 컨테이너를 이름으로 부른다

```text
wget: bad address 'dw-d-web'
```

- **원인**: 내장 DNS는 같은 네트워크의 컨테이너만 답합니다. `dw-d-web`이 `dw-d-net`에서 떨어져 있었습니다.
- **해결**: `docker network connect dw-d-net dw-d-web`으로 같은 네트워크에 붙입니다. 어디에 붙었는지는 `docker inspect`의 `NetworkSettings.Networks`로 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 네트워크 만들고 이름으로 ping

`dw-d-cafe` 네트워크를 만들고, 그 안에 `dw-d-barista`(alpine, `sleep 300`)를 띄운 뒤, 다른 컨테이너에서 `ping -c 1 dw-d-barista`가 되는지 확인하세요.

::: details 정답 보기

```bash
docker network create dw-d-cafe
docker run -d --name dw-d-barista --network dw-d-cafe alpine:3.20 sleep 300
docker run --rm --network dw-d-cafe alpine:3.20 ping -c 1 dw-d-barista
```

정리는 문제 5까지 마친 뒤 한꺼번에 합니다.
:::

### 문제 2 ⭐ 내장 DNS 주소

문제 1의 네트워크에서 `/etc/resolv.conf`를 출력하고, 기본 bridge 컨테이너의 것과 비교하세요.

::: details 정답 보기

```bash
docker run --rm --network dw-d-cafe alpine:3.20 cat /etc/resolv.conf
docker run --rm alpine:3.20 cat /etc/resolv.conf
```

사용자 정의 네트워크는 `nameserver 127.0.0.11`(내장 DNS), 기본 bridge는 호스트 쪽 DNS 주소(Docker Desktop에서는 `192.168.65.x`)입니다.
:::

### 문제 3 ⭐⭐ 별칭으로 부르기

`dw-d-cafe`에 nginx를 이름 `dw-d-menu`, 별칭 `menu`로 띄우고, 다른 컨테이너에서 `http://menu`로 접속해 제목을 받아 오세요.

::: details 정답 보기

```bash
docker run -d --name dw-d-menu --network dw-d-cafe --network-alias menu nginx:1.27-alpine
docker run --rm --network dw-d-cafe alpine:3.20 sh -c 'wget -qO- http://menu | grep title'
```
:::

### 문제 4 ⭐⭐ 실행 중에 붙였다 떼기

기본 bridge에 있는 `dw-d-web`을 `dw-d-cafe`에 붙여 이름으로 접속되는지 확인하고, 다시 떼어 접속이 안 되는지 확인하세요.

::: details 정답 보기

```bash
docker network connect dw-d-cafe dw-d-web
docker run --rm --network dw-d-cafe alpine:3.20 sh -c 'wget -qO- http://dw-d-web | grep title'
docker network disconnect dw-d-cafe dw-d-web
docker run --rm --network dw-d-cafe alpine:3.20 wget -T 3 -qO- http://dw-d-web
```

마지막 명령은 `bad address 'dw-d-web'`이 나옵니다.
:::

### 문제 5 ⭐⭐⭐ 정리 순서

문제 1~4에서 만든 자원을 오류 없이 지우는 명령을 순서대로 쓰세요.

::: details 정답 보기

```bash
docker rm -f dw-d-barista dw-d-menu
docker network rm dw-d-cafe
```

네트워크에 붙은 컨테이너를 먼저 지워야 `has active endpoints` 오류가 나지 않습니다. `dw-d-web`은 다음 레슨에서 쓰므로 남겨 두어도 됩니다.
:::

## 확인 퀴즈

1. 사용자 정의 네트워크에서 컨테이너의 `/etc/resolv.conf`에 적히는 DNS 주소는?
2. 내장 DNS가 컨테이너 이름이 아닌 `example.com` 질문을 받으면 어떻게 하나요?
3. 같은 별칭을 컨테이너 두 개에 붙이면 DNS는 무엇을 돌려주나요?
4. `docker network rm`이 `has active endpoints`로 실패하는 이유는?
5. `--ip`로 고정 IP를 줄 수 있는 조건은?

::: details 정답 보기

1. `127.0.0.11`(Docker 내장 DNS)입니다.
2. 같은 네트워크 명부에 없으므로 호스트 쪽 DNS로 넘겨 대신 물어봅니다.
3. 두 컨테이너의 IP를 모두 돌려줍니다(DNS 라운드 로빈).
4. 그 네트워크에 아직 붙어 있는 컨테이너가 있기 때문입니다.
5. `--subnet`을 직접 지정해 만든 사용자 정의 네트워크여야 합니다.
:::

## 정리

- `docker network create`로 만든 사용자 정의 bridge에서는 **컨테이너 이름으로 통신**할 수 있습니다.
- 이름 풀이는 컨테이너 안의 `127.0.0.11` 내장 DNS가 맡고, 모르는 이름은 바깥 DNS로 넘깁니다.
- `--network-alias`로 역할 이름을 붙이고, 같은 별칭을 여러 컨테이너에 주면 IP 목록을 돌려줍니다.
- `docker network connect` · `disconnect`로 실행 중인 컨테이너를 붙이고 뗍니다. 한 컨테이너가 여러 네트워크에 속할 수 있습니다.
- 이름이 통하는 범위는 네트워크입니다. 네트워크를 나눠 앞단과 DB를 분리합니다.
- 네트워크는 붙은 컨테이너를 먼저 지운 뒤 지웁니다.

## 다음 단계

[컨테이너 간 통신 실습: 웹 + DB](./04-container-communication)에서 PostgreSQL과 클라이언트, nginx 프록시를 사용자 정의 네트워크로 엮고, 컨테이너에서 호스트로 나가는 `host.docker.internal`까지 써 봅니다.
