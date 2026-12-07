---
title: 컨테이너 안의 데이터는 왜 사라지나
---

# 컨테이너 안의 데이터는 왜 사라지나

<LessonMeta level="초급" :minutes="30" prev="Part 2에서 Dockerfile 명령어로 이미지를 만들고, 레이어 캐시와 멀티 스테이지 빌드로 작고 빠른 이미지를 만들었습니다." />

## 이번에 배울 것

- 이미지의 **읽기 전용 레이어**와 컨테이너의 **쓰기 가능 레이어**(컨테이너 레이어)
- 컨테이너 안에서 파일을 만들고 고치고 지우면 실제로 어디에 기록되는지(복사 후 쓰기, copy-on-write)
- `docker diff`로 컨테이너가 바꾼 파일 보기, `docker ps -s`로 쓰기 레이어 크기 보기
- 컨테이너를 **멈췄다 켜면 남고, 지우면 사라진다**는 것을 직접 재현하기
- 쓰기 레이어에 데이터를 두면 안 되는 이유 네 가지와 해결책(볼륨 · 바인드 마운트 · tmpfs) 미리 보기

## 먼저 알아 둘 것

- [이미지와 컨테이너](../part1-container/01-image-and-container): 이미지 하나로 컨테이너 여러 개를 만든다는 것
- [컨테이너 수명 주기](../part1-container/02-lifecycle): `docker run -d` · `stop` · `start` · `rm -f`
- [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache): 이미지는 Dockerfile 명령마다 한 층씩 쌓인 레이어의 묶음이라는 것

이 레슨의 실습 이름은 `dw-a-note` 하나입니다. 이미지는 `alpine:3.20`을 씁니다.

## 비유로 이해하기

한빛 카페의 메뉴판을 생각해 봅니다.

- **이미지는 코팅된 인쇄 메뉴판**입니다. 본사에서 찍어 모든 지점에 똑같이 보냅니다. 코팅되어 있어서 아무도 고칠 수 없습니다(읽기 전용).
- **컨테이너의 쓰기 가능 레이어는 메뉴판 위에 덮은 투명 필름**입니다. 지점 직원이 "오늘의 메뉴: 라떼 5000원"을 필름에 마커로 씁니다. "아메리카노 품절"이라고 원래 글씨 위에 X 표시도 합니다. 손님 눈에는 인쇄 메뉴판과 필름이 겹쳐 하나로 보입니다.
- **컨테이너를 멈췄다 켜는 것**은 가게 문을 닫았다 다시 여는 것입니다. 필름은 그대로 메뉴판 위에 있습니다.
- **컨테이너를 지우는 것**은 필름을 떼어 버리는 것입니다. 새 컨테이너는 새 투명 필름을 받으므로, 어제 쓴 "오늘의 메뉴"는 없습니다. 인쇄 메뉴판(이미지)은 처음 그대로입니다.

그러니 오래 남겨야 하는 장부는 필름이 아니라 **따로 둔 장부책(볼륨)** 에 적어야 합니다.

## 개념 설명

### 레이어 구조 다시 보기

```mermaid
flowchart TD
  subgraph ctr["컨테이너 dw-a-note"]
    rw["쓰기 가능 레이어<br/>컨테이너마다 하나 · 읽기 쓰기"]
  end
  subgraph img["이미지 alpine:3.20 · 읽기 전용"]
    l2["레이어 2 · CMD 설정"]
    l1["레이어 1 · Alpine 파일들"]
  end
  rw --> l2 --> l1
  view["컨테이너 안에서 보이는 / 파일 시스템"] -.->|"겹쳐서 하나로 보임"| rw
```

이미지는 읽기 전용 레이어 여러 장으로 되어 있습니다. 컨테이너를 만들면 Docker가 그 위에 **얇은 쓰기 가능 레이어 한 장**을 올립니다. 컨테이너 안의 프로그램은 이 레이어들을 겹친 결과를 하나의 파일 시스템(`/`)으로 봅니다. 이렇게 여러 층을 겹쳐 보여 주는 방식을 **유니언 파일 시스템**이라 하고, Docker의 기본 구현이 **overlay2** 스토리지 드라이버입니다.

같은 이미지로 컨테이너를 열 개 만들어도 이미지 레이어는 **한 벌만** 디스크에 있고, 컨테이너마다 쓰기 레이어만 따로 생깁니다. 그래서 컨테이너가 빠르게 만들어지고 디스크도 적게 씁니다.

### 복사 후 쓰기(copy-on-write)

컨테이너 안에서 파일을 다루면 쓰기 레이어에 이렇게 기록됩니다.

| 동작 | 쓰기 레이어에서 일어나는 일 |
|---|---|
| 새 파일 만들기 | 쓰기 레이어에 새 파일이 생김 |
| 이미지에 있던 파일 고치기 | 원본을 쓰기 레이어로 **통째로 복사**한 뒤 복사본을 고침. 이미지 원본은 그대로 |
| 이미지에 있던 파일 지우기 | 쓰기 레이어에 "지워졌음" 표시(화이트아웃 파일)를 남김. 이미지 원본은 그대로 |
| 파일 읽기 | 위 레이어부터 찾아 처음 만난 것을 읽음 |

"고칠 때 비로소 복사한다"고 해서 **복사 후 쓰기(copy-on-write, CoW)** 라고 부릅니다. 큰 파일의 한 글자만 고쳐도 파일 전체가 복사되므로, 쓰기가 많은 데이터(DB 파일, 로그)를 쓰기 레이어에 두면 느리고 공간도 많이 씁니다.

### 실습 1: 컨테이너 안에 파일 만들기

오래 도는 컨테이너가 필요하므로 `sleep 3600`(3600초 동안 잠자기)을 실행하는 alpine 컨테이너를 백그라운드(`-d`)로 띄웁니다. 메모리 한도도 겁니다.

```bash
docker run -d --name dw-a-note --memory 256m alpine:3.20 sleep 3600
```

```text
521f8159ea9520ef78dcc90cca13c833c3160839f8d500436fc5edf0e9d388e3
```

출력은 새 컨테이너의 전체 ID입니다. 실행할 때마다 다릅니다.

컨테이너 안에 한빛 카페 메뉴 파일을 만듭니다. `docker exec`는 실행 중인 컨테이너 안에서 명령을 하나 더 실행합니다.

```bash
docker exec dw-a-note sh -c "mkdir -p /data && echo '아메리카노 4500' > /data/menu.txt && cat /data/menu.txt"
```

```text
아메리카노 4500
```

`/data/menu.txt`는 이미지에 없던 파일이므로 쓰기 레이어에 생겼습니다.

### 실습 2: `docker diff`로 바뀐 것 보기

`docker diff`는 컨테이너의 쓰기 레이어가 이미지와 비교해 무엇을 바꿨는지 보여 줍니다.

```bash
docker diff dw-a-note
```

```text
A /data
A /data/menu.txt
```

| 기호 | 뜻 |
|---|---|
| `A` | Added. 새로 생김 |
| `C` | Changed. 바뀜(폴더 안의 내용이 바뀐 경우 폴더도 `C`) |
| `D` | Deleted. 지워짐 |

이번에는 이미지에 원래 있던 파일을 지우고, 새 설정 파일을 만들고, 메뉴를 하나 더 적어 봅니다.

```bash
docker exec dw-a-note sh -c "echo '라떼 5000' >> /data/menu.txt; rm /etc/motd; echo hi >> /etc/hosts.allow; touch /etc/hanbit.conf"
docker diff dw-a-note
```

```text
C /etc
A /etc/hosts.allow
A /etc/hanbit.conf
D /etc/motd
A /data
A /data/menu.txt
```

- `D /etc/motd`: 이미지에 있던 `/etc/motd`를 지웠습니다. 이미지 레이어의 파일은 그대로 있고, 쓰기 레이어에 "지워졌음" 표시가 생겼습니다.
- `C /etc`: `/etc` 폴더 안의 내용이 바뀌었다는 표시입니다.
- `A /etc/hosts.allow`: 이 이미지에는 `/etc/hosts.allow`가 없었기 때문에 새로 생긴 파일(`A`)로 나옵니다. 이미지에 있던 파일을 고쳤다면 `C`로 나옵니다.

### 실습 3: 쓰기 레이어의 크기

`docker ps -s`(size)는 컨테이너마다 쓰기 레이어 크기를 보여 줍니다. 아래는 실습 1 직후(메뉴 한 줄만 쓴 상태)의 출력입니다.

```bash
docker ps -s --filter name=dw-a-note
```

```text
CONTAINER ID   IMAGE         COMMAND        CREATED          STATUS          PORTS     NAMES       SIZE
521f8159ea95   alpine:3.20   "sleep 3600"   22 seconds ago   Up 17 seconds             dw-a-note   21B (virtual 7.81MB)
```

- `21B`: 쓰기 레이어 크기. "아메리카노 4500"과 줄바꿈이 한글 UTF-8로 21바이트입니다.
- `virtual 7.81MB`: 이미지 레이어까지 합친 크기. 이미지 레이어는 다른 컨테이너와 함께 쓰므로 이 컨테이너 몫은 사실 `21B`뿐입니다.

### 실습 4: 쓰기 레이어는 어디에 있나

`docker inspect`의 `GraphDriver` 항목에 레이어 위치가 있습니다. 아래는 중괄호 두 쌍 템플릿으로 해당 부분만 꺼내고, 64자리 레이어 ID는 `<ID>`로 줄인 출력입니다.

```bash
docker inspect dw-a-note --format "{{.GraphDriver.Name}}"
docker inspect dw-a-note --format "{{json .GraphDriver.Data}}"
```

```text
overlay2
{"LowerDir":"/var/lib/docker/overlay2/<ID>-init/diff:/var/lib/docker/overlay2/<ID>/diff"
"MergedDir":"/var/lib/docker/overlay2/<ID>/merged"
"UpperDir":"/var/lib/docker/overlay2/<ID>/diff"
"WorkDir":"/var/lib/docker/overlay2/<ID>/work"}
```

(읽기 쉽도록 쉼표 자리에서 줄을 나눴습니다.)

| 항목 | 뜻 |
|---|---|
| `LowerDir` | 아래층들. 이미지 레이어(읽기 전용) |
| `UpperDir` | 위층. **이 컨테이너의 쓰기 가능 레이어** |
| `MergedDir` | 위아래를 겹친 결과. 컨테이너 안에서 `/`로 보이는 곳 |
| `WorkDir` | overlay2가 내부 작업용으로 쓰는 폴더 |

이 경로들은 Docker 엔진 쪽 파일 시스템의 경로입니다. Docker Desktop에서는 WSL2 VM 안에 있으므로 Windows 탐색기에서 바로 열리지 않습니다. **이 폴더를 직접 고치지 않습니다.** 엔진이 관리하는 곳을 손대면 컨테이너가 깨질 수 있습니다.

### 실습 5: 멈췄다 켜면 남는다

```bash
docker stop dw-a-note
docker start dw-a-note
docker exec dw-a-note cat /data/menu.txt
```

```text
dw-a-note
dw-a-note
아메리카노 4500
```

`stop`은 컨테이너의 프로세스를 끝낼 뿐, 쓰기 레이어는 지우지 않습니다. 다시 `start`하면 같은 쓰기 레이어로 이어서 실행되므로 파일이 그대로 있습니다. `stop`에 몇 초 걸리는 이유는 [컨테이너 수명 주기](../part1-container/02-lifecycle)에서 다룹니다.

### 실습 6: 지우면 사라진다

이제 컨테이너를 지우고, **같은 이름 · 같은 이미지로** 새로 만듭니다.

```bash
docker rm -f dw-a-note
docker run -d --name dw-a-note --memory 256m alpine:3.20 sleep 3600
docker exec dw-a-note cat /data/menu.txt
docker exec dw-a-note ls /etc/motd
```

```text
dw-a-note
(새 컨테이너 ID)
cat: can't open '/data/menu.txt': No such file or directory
/etc/motd
```

::: danger `docker rm -f`는 쓰기 레이어를 함께 지웁니다
`-f`는 실행 중인 컨테이너도 강제로 멈추고 지웁니다. 쓰기 레이어에 있던 파일은 되살릴 수 없습니다. 지우기 전에 남겨야 할 데이터가 볼륨에 있는지 확인합니다.
:::

- `/data/menu.txt`가 없습니다. 메뉴를 적어 둔 쓰기 레이어가 컨테이너와 함께 지워졌습니다.
- 지웠던 `/etc/motd`는 **다시 있습니다.** 새 컨테이너는 이미지의 처음 상태에 새 쓰기 레이어를 얹어 시작하기 때문입니다. 이름이 같아도 완전히 다른 컨테이너입니다.

```mermaid
stateDiagram-v2
  [*] --> Running: docker run 새 쓰기 레이어
  Running --> Stopped: docker stop 레이어 유지
  Stopped --> Running: docker start 같은 레이어
  Running --> Removed: docker rm -f 레이어 삭제
  Stopped --> Removed: docker rm 레이어 삭제
  Removed --> [*]
```

쓰기 레이어는 `docker run`으로 컨테이너가 만들어질 때 생기고, `stop`과 `start` 사이에는 유지되며, `docker rm`으로 컨테이너가 지워질 때 함께 사라집니다.

실습이 끝났으니 지웁니다.

```bash
docker rm -f dw-a-note
```

### 데이터를 쓰기 레이어에 두면 안 되는 이유

1. **컨테이너와 수명이 같습니다.** 이미지를 새 버전으로 바꾸거나 설정(포트, 환경 변수)을 바꾸려면 컨테이너를 다시 만들어야 하는데, 그때 데이터가 사라집니다.
2. **꺼내기 어렵습니다.** 쓰기 레이어는 엔진 내부 경로에 있어 다른 컨테이너나 호스트에서 쓰기 불편합니다(`docker cp`로 하나씩 꺼낼 수는 있습니다).
3. **느립니다.** 복사 후 쓰기와 overlay2를 거치므로, 쓰기가 많은 DB에는 성능이 떨어집니다.
4. **여러 컨테이너가 나눠 쓸 수 없습니다.** 쓰기 레이어는 컨테이너마다 따로입니다.

### 해결책 미리 보기: 세 가지 마운트

컨테이너의 특정 폴더를 쓰기 레이어 대신 **바깥 저장 공간**에 연결하는 것을 **마운트(mount)** 라고 합니다. Docker는 세 가지를 제공합니다.

```mermaid
flowchart LR
  subgraph c["컨테이너"]
    p1["/var/lib/postgresql/data"]
    p2["/usr/share/nginx/html"]
    p3["/tmp/cache"]
  end
  p1 -->|"볼륨"| v["Docker가 관리하는 저장 공간"]
  p2 -->|"바인드 마운트"| h["호스트의 폴더<br/>C:\docker-practice\site"]
  p3 -->|"tmpfs"| m["메모리"]
```

컨테이너 안의 폴더마다 연결 방식을 고를 수 있습니다. DB 데이터 폴더는 Docker가 관리하는 **볼륨**에, 웹 파일 폴더는 내 PC의 폴더를 그대로 붙이는 **바인드 마운트**에, 금방 버려도 되는 임시 폴더는 메모리에만 두는 **tmpfs**에 연결하는 식입니다.

| 방식 | 저장 위치 | 컨테이너 삭제 후 | 대표 용도 | 배우는 곳 |
|---|---|---|---|---|
| 볼륨 | Docker가 관리하는 영역 | 남음 | DB 데이터, 운영 데이터 | [볼륨](./02-volumes) |
| 바인드 마운트 | 호스트의 내가 고른 폴더 | 남음(원래 내 폴더) | 개발 중 소스 코드, 설정 파일 | [바인드 마운트와 tmpfs](./03-bind-mount-tmpfs) |
| tmpfs | 호스트 메모리 | 사라짐(멈추기만 해도) | 임시 파일, 민감한 임시 데이터 | [바인드 마운트와 tmpfs](./03-bind-mount-tmpfs) |

### 덤: 읽기 전용 컨테이너

반대로 "컨테이너가 쓰기 레이어에 아무것도 쓰지 못하게" 막을 수도 있습니다. `--read-only` 옵션입니다.

```bash
docker run --rm --memory 256m --read-only alpine:3.20 sh -c "echo x > /tmp/a"
```

```text
sh: can't create /tmp/a: Read-only file system
```

쓰기 레이어가 읽기 전용이 되어 `/tmp`에도 쓸 수 없습니다. 보안을 높이는 방법으로 쓰며, 꼭 써야 하는 폴더만 볼륨이나 tmpfs로 따로 열어 줍니다. [비루트 사용자와 권한 줄이기](../part7-security/02-non-root)에서 다시 다룹니다.

## 자주 하는 실수

### 1. 컨테이너를 다시 만들었더니 파일이 없다

```text
cat: can't open '/data/menu.txt': No such file or directory
```

- **원인**: 데이터를 쓰기 레이어에 두었고, `docker rm` 후 새 컨테이너를 만들었습니다. 이름이 같아도 새 컨테이너는 새 쓰기 레이어로 시작합니다.
- **해결**: 남겨야 할 폴더(`/data`)를 볼륨에 연결합니다(`-v dw-a-cafe-data:/data`). 이미 지운 쓰기 레이어는 되살릴 수 없으므로, 앞으로를 위해 처음부터 볼륨을 붙입니다.

### 2. 읽기 전용으로 실행했더니 프로그램이 시작하지 못한다

```text
sh: can't create /tmp/a: Read-only file system
```

- **원인**: `--read-only`로 실행하면 쓰기 레이어 전체가 읽기 전용입니다. 대부분의 프로그램은 `/tmp`나 자기 데이터 폴더에 무언가를 씁니다.
- **해결**: 쓰기가 필요한 폴더만 따로 엽니다. 임시 폴더는 `--tmpfs /tmp`, 데이터 폴더는 볼륨으로 연결합니다.

### 3. 컨테이너 안에서 큰 파일을 만들어 디스크가 가득 찼다

```text
CONTAINER ID   IMAGE         ...   NAMES       SIZE
...            alpine:3.20   ...   dw-a-note   2.1GB (virtual 2.11GB)
```

- **원인**: 로그나 덤프 파일을 컨테이너 안에 계속 쓰면 쓰기 레이어가 커집니다. 쓰기 레이어는 Docker 디스크(Docker Desktop에서는 WSL2 VM의 가상 디스크)를 씁니다. (이 출력은 형태를 보여 주는 예시이며, 이 위키 환경에서 큰 파일을 실제로 만들지는 않았습니다.)
- **해결**: `docker ps -s`로 크기가 큰 컨테이너를 찾고, 큰 데이터는 볼륨이나 바인드 마운트로 옮깁니다. 디스크 관리는 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)에서 다룹니다.

### 4. `docker diff`에 아무것도 안 나온다

```bash
docker diff dw-a-note
```

```text

```

- **원인**: 컨테이너가 이미지와 다른 파일을 하나도 만들지 않았거나, 바꾼 파일이 **볼륨 · 바인드 마운트 안**에 있습니다. `docker diff`는 쓰기 레이어만 비교하므로 마운트된 폴더의 변화는 보여 주지 않습니다.
- **해결**: 마운트 여부는 `docker inspect`의 `Mounts` 항목으로 확인합니다. 마운트 안에 쓴 데이터가 안전하게 바깥에 저장되고 있다는 뜻이므로, 오히려 바라던 결과일 수 있습니다.

## 직접 해 보기

모든 문제는 `dw-a-` 이름을 쓰고, 끝나면 컨테이너를 지웁니다.

### 문제 1 ⭐ 쓰기 레이어 관찰

`dw-a-note` 컨테이너를 띄우고 `/data/order.txt`에 "한빛 라떼 2잔"을 쓴 뒤, `docker diff`와 `docker ps -s`로 변화를 확인해 보세요.

::: details 정답 보기
```bash
docker run -d --name dw-a-note --memory 256m alpine:3.20 sleep 3600
docker exec dw-a-note sh -c "mkdir -p /data && echo '한빛 라떼 2잔' > /data/order.txt"
docker diff dw-a-note
docker ps -s --filter name=dw-a-note
docker rm -f dw-a-note
```

`docker diff`에 `A /data`, `A /data/order.txt`가 나오고, `docker ps -s`의 `SIZE`가 수십 바이트로 나옵니다.
:::

### 문제 2 ⭐ 멈춤과 삭제의 차이

문제 1의 파일을 만든 뒤 `stop` → `start` 했을 때와, `rm -f` → `run` 했을 때 각각 파일이 남는지 확인해 보세요.

::: details 정답 보기
`stop` → `start` 후에는 `docker exec dw-a-note cat /data/order.txt`가 내용을 보여 줍니다. `rm -f` → `run` 후에는 `No such file or directory`가 나옵니다. 멈춤은 쓰기 레이어를 유지하고, 삭제는 쓰기 레이어를 함께 지웁니다.
:::

### 문제 3 ⭐⭐ 이미지 파일 고치기

alpine 이미지에 있는 `/etc/alpine-release` 파일의 내용을 컨테이너 안에서 바꾼 뒤 `docker diff`에 어떻게 나오는지, 그리고 **같은 이미지로 만든 다른 컨테이너**에서 그 파일이 바뀌었는지 확인해 보세요.

::: details 정답 보기
```bash
docker run -d --name dw-a-note --memory 256m alpine:3.20 sleep 3600
docker exec dw-a-note sh -c "echo hanbit > /etc/alpine-release"
docker diff dw-a-note
docker run --rm alpine:3.20 cat /etc/alpine-release
docker rm -f dw-a-note
```

`docker diff`에 `C /etc`와 `C /etc/alpine-release`가 나옵니다(이미지에 있던 파일을 고쳤으므로 `C`). 다른 컨테이너에서는 원래 값(이 위키 환경에서는 `3.20.10`)이 그대로 나옵니다. 고친 내용은 `dw-a-note`의 쓰기 레이어에 복사본으로만 있고, 이미지 원본은 바뀌지 않았기 때문입니다(복사 후 쓰기).
:::

### 문제 4 ⭐⭐ 쓰기 레이어에서 파일 꺼내기

컨테이너를 지우기 전에 `/data/order.txt`를 내 PC로 꺼내 보세요. 힌트: `docker cp`.

:::: details 정답 보기
::: code-group

```bash [bash]
docker cp dw-a-note:/data/order.txt ./order.txt
cat ./order.txt
```

```powershell [PowerShell]
docker cp dw-a-note:/data/order.txt .\order.txt
Get-Content .\order.txt -Encoding UTF8
```

:::

`docker cp 컨테이너:경로 내PC경로` 형식으로 쓰기 레이어의 파일을 꺼낼 수 있습니다. 끝난 컨테이너에서도 됩니다. 하지만 매번 손으로 꺼내야 하므로 근본 해결은 볼륨입니다. Git Bash에서는 `MSYS_NO_PATHCONV=1`을 붙여야 컨테이너 쪽 경로가 바뀌지 않습니다.
::::

### 문제 5 ⭐⭐⭐ 읽기 전용 컨테이너에서 임시 폴더만 열기

`--read-only`로 실행하되 `/tmp`에는 쓸 수 있게 만들어 보세요.

::: details 정답 보기
```bash
docker run --rm --memory 256m --read-only --tmpfs /tmp alpine:3.20 sh -c "echo ok > /tmp/a && cat /tmp/a; touch /etc/x"
```

`ok`가 출력되고, `/etc/x`를 만들려는 마지막 명령은 `touch: /etc/x: Read-only file system`으로 실패합니다. `/tmp`만 메모리(tmpfs)에 연결되어 쓸 수 있고, 나머지는 읽기 전용입니다. tmpfs는 [바인드 마운트와 tmpfs](./03-bind-mount-tmpfs)에서 자세히 다룹니다.
:::

## 확인 퀴즈

1. 같은 이미지로 컨테이너 세 개를 만들면 이미지 레이어는 디스크에 몇 벌 있나요?
2. 이미지에 있던 파일을 컨테이너 안에서 고치면 이미지 원본은 어떻게 되나요?
3. `docker stop` 후 `docker start`하면 컨테이너 안에서 만든 파일은 남나요? `docker rm` 후 같은 이름으로 `docker run`하면요?
4. `docker diff`의 `A`, `C`, `D`는 각각 무엇을 뜻하나요?
5. DB 데이터를 쓰기 레이어에 두면 안 되는 이유 두 가지를 말해 보세요.

::: details 정답 보기
1. 한 벌입니다. 컨테이너마다 쓰기 레이어만 따로 생깁니다.
2. 그대로입니다. 파일이 쓰기 레이어로 복사되고 복사본이 고쳐집니다(복사 후 쓰기).
3. `stop` · `start`에서는 남고, `rm` 후 새로 `run`하면 사라집니다.
4. `A`는 새로 생김, `C`는 바뀜, `D`는 지워짐입니다.
5. 컨테이너를 다시 만들 때(이미지 업그레이드, 설정 변경) 데이터가 사라지고, 복사 후 쓰기 때문에 쓰기 성능이 떨어지며, 다른 컨테이너와 나눠 쓰거나 꺼내기 어렵습니다. 이 중 두 가지면 정답입니다.
:::

## 정리

- 컨테이너 = 이미지의 **읽기 전용 레이어** + 컨테이너마다 하나인 **쓰기 가능 레이어**(overlay2로 겹쳐 보임).
- 파일을 고치면 쓰기 레이어로 **복사한 뒤 고치고**(copy-on-write), 지우면 "지워짐" 표시만 남깁니다.
- `docker diff`로 바뀐 파일을, `docker ps -s`로 쓰기 레이어 크기를 봅니다.
- 쓰기 레이어는 `stop`/`start`에는 남고 **`rm`과 함께 사라집니다.**
- 남겨야 할 데이터는 **볼륨 · 바인드 마운트**에, 버려도 될 임시 데이터는 **tmpfs**에 둡니다.

## 다음 단계

[볼륨: 만들기 · 붙이기 · 살펴보기](./02-volumes)에서 컨테이너를 지워도 남는 저장 공간을 만들고, PostgreSQL의 데이터를 지켜 봅니다.
