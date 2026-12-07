---
title: '이미지와 컨테이너: 붕어빵 틀과 붕어빵'
---

# 이미지와 컨테이너: 붕어빵 틀과 붕어빵

<LessonMeta level="입문" :minutes="30" prev="Part 0에서 컨테이너가 왜 필요한지 배우고, Docker를 설치해 hello-world 컨테이너를 실행했습니다." />

## 이번에 배울 것

- 이미지(image)와 컨테이너(container)가 각각 무엇이고, 둘은 어떤 관계인지
- 이미지가 **읽기 전용 레이어(layer)** 여러 장을 쌓은 것이라는 사실과, 이를 `docker history`·`docker image inspect`로 확인하는 법
- 컨테이너는 이미지 위에 **쓰기 레이어** 한 장을 얹은 것이라는 구조
- 같은 이미지로 만든 컨테이너 두 개가 서로의 파일을 보지 못한다는 것을 실험으로 확인하기
- `docker diff`로 컨테이너가 이미지에서 무엇을 바꿨는지 보기
- 컨테이너를 지우면 그 안에서 만든 파일이 왜 사라지는지
- 이미지와 컨테이너를 가리키는 이름 · ID 읽는 법

## 먼저 알아 둘 것

- Docker Desktop이 켜져 있고 `docker version`에 `Server:` 부분이 나와야 합니다. 설치는 [설치하기](../part0-start/04-install)에 있습니다.
- `docker run hello-world`를 한 번 실행해 봤다면 충분합니다([첫 컨테이너](../part0-start/05-hello-world)).
- 이 레슨은 `nginx:1.27-alpine`과 `alpine:3.20` 이미지를 씁니다. 없으면 처음 `docker run`할 때 자동으로 받습니다(수십 MB, 네트워크에 따라 수십 초).

### 용어 미리 보기

| 용어 | 뜻 |
|---|---|
| 이미지(image) | 프로그램과 그 프로그램이 돌아가는 데 필요한 파일(라이브러리, 설정)을 묶어 둔 **읽기 전용 꾸러미** |
| 컨테이너(container) | 이미지로 만들어 **실제로 실행되는 프로그램 하나**. 자기만의 파일 시스템 · 프로세스 · 네트워크를 가진 격리된 공간 |
| 레이어(layer) | 이미지를 이루는 **한 장의 파일 변경 묶음**. 여러 장이 위로 쌓여 하나의 파일 시스템처럼 보입니다 |
| 쓰기 레이어 | 컨테이너를 만들 때 이미지 맨 위에 얹는, **그 컨테이너 전용의 쓰기 가능한 레이어** |
| 레지스트리(registry) | 이미지를 올리고 내려받는 저장소. 대표가 Docker Hub입니다(06 레슨) |

## 비유로 이해하기

이미지와 컨테이너는 **붕어빵 틀과 붕어빵**입니다.

- **틀(이미지)** 은 하나만 있으면 됩니다. 틀 자체는 먹을 수 없고, 바뀌지도 않습니다. 붕어빵을 몇 개 굽든 틀은 그대로입니다.
- **붕어빵(컨테이너)** 은 틀로 찍어 낸 결과물입니다. 같은 틀로 구워도 하나에는 팥을, 하나에는 슈크림을 넣을 수 있습니다. 한 붕어빵을 베어 먹어도 옆 붕어빵은 멀쩡합니다.
- 붕어빵을 다 먹으면(컨테이너를 지우면) 그 붕어빵에 넣은 속은 함께 사라집니다. 하지만 틀은 남아 있으니 언제든 새로 구울 수 있습니다.

조금 더 정확한 비유를 하나 덧붙이면, 이미지는 **투명 필름 여러 장을 겹쳐 놓은 그림**입니다. 맨 아래 필름에는 운영체제의 기본 파일이, 그 위 필름에는 nginx 프로그램이, 그 위에는 설정 파일이 그려져 있습니다. 위에서 내려다보면 한 장의 그림처럼 보입니다. 컨테이너를 만들면 맨 위에 **아무것도 그려지지 않은 새 필름 한 장**을 올리고, 컨테이너가 쓰는 낙서는 모두 이 맨 위 필름에만 그려집니다. 아래 필름(이미지)은 절대 건드리지 않습니다.

## 개념 설명

### 이미지와 컨테이너의 관계

```mermaid
flowchart LR
  reg["레지스트리<br/>Docker Hub"] -->|"docker pull"| img["이미지<br/>nginx:1.27-alpine<br/>(읽기 전용)"]
  img -->|"docker run"| c1["컨테이너 dw-b-web1"]
  img -->|"docker run"| c2["컨테이너 dw-b-web2"]
  img -->|"docker run"| c3["컨테이너 dw-b-web3"]
```

이미지는 레지스트리에서 한 번 받아(`docker pull`) PC에 저장해 둡니다. `docker run`을 할 때마다 그 이미지로 **새 컨테이너**가 하나씩 만들어집니다. 이미지 하나로 컨테이너를 몇 개든 만들 수 있고, 컨테이너끼리는 서로 독립적입니다. 이미지가 PC에 없으면 `docker run`이 알아서 먼저 `docker pull`을 합니다.

| 구분 | 이미지 | 컨테이너 |
|---|---|---|
| 성격 | 설계도, 꾸러미 | 실행 중인(또는 실행했던) 프로그램 |
| 바뀌는가 | 바뀌지 않음(읽기 전용) | 안에서 파일을 만들고 고칠 수 있음 |
| 개수 | 보통 하나를 여러 번 재사용 | 실행할 때마다 하나씩 생김 |
| 목록 보기 | `docker image ls` | `docker ps` / `docker ps -a` |
| 지우기 | `docker image rm` | `docker rm` |
| 만드는 법 | `docker pull`로 받거나 `docker build`로 만듦(Part 2) | `docker run` 또는 `docker create` |

### 내 PC에 있는 이미지 보기

```bash
docker image ls nginx
```

```text
REPOSITORY   TAG           IMAGE ID       CREATED         SIZE
nginx        1.27-alpine   6769dc3a703c   19 months ago   48.2MB
```

- `REPOSITORY`: 이미지 이름(저장소 이름). `nginx`는 Docker Hub의 공식 nginx 이미지입니다.
- `TAG`: 같은 이름 안에서 버전 · 변형을 구분하는 이름표. `1.27-alpine`은 "nginx 1.27을 Alpine 리눅스 위에 올린 것"입니다(06 레슨에서 자세히).
- `IMAGE ID`: 이미지 내용으로 계산한 고유 번호의 앞 12자리. PC마다 같은 이미지라면 같은 값이 나옵니다.
- `CREATED`: 이미지가 **만들어진**(빌드된) 시각입니다. 내가 받은 시각이 아닙니다. 그래서 "19 months ago"처럼 오래된 값이 나올 수 있습니다.
- `SIZE`: 압축을 푼 크기입니다.

`docker image ls` 대신 옛 이름인 `docker images`를 써도 같은 결과가 나옵니다. 이름을 빼면 PC의 모든 이미지가 나옵니다.

```bash
docker image ls alpine
```

```text
REPOSITORY   TAG       IMAGE ID       CREATED        SIZE
alpine       3.20      bf8527eb54c3   7 months ago   7.81MB
```

`alpine`은 8MB도 안 되는 아주 작은 리눅스 배포판 이미지입니다. 이 위키에서 "잠깐 리눅스 명령 하나 쳐 볼" 때 자주 씁니다.

### 이미지는 레이어를 쌓은 것

이미지는 통짜 파일 하나가 아니라 **레이어 여러 장**으로 이루어집니다. `docker history`로 레이어를 볼 수 있습니다.

```bash
docker history nginx:1.27-alpine
```

```text
IMAGE          CREATED         CREATED BY                                       SIZE      COMMENT
6769dc3a703c   19 months ago   RUN /bin/sh -c set -x     && apkArch="$(cat …   36.3MB    buildkit.dockerfile.v0
<missing>      19 months ago   ENV NJS_RELEASE=1                                0B        buildkit.dockerfile.v0
<missing>      19 months ago   ENV NJS_VERSION=0.8.10                           0B        buildkit.dockerfile.v0
<missing>      19 months ago   CMD ["nginx" "-g" "daemon off;"]                 0B        buildkit.dockerfile.v0
<missing>      19 months ago   STOPSIGNAL SIGQUIT                               0B        buildkit.dockerfile.v0
<missing>      19 months ago   EXPOSE map[80/tcp:{}]                            0B        buildkit.dockerfile.v0
<missing>      19 months ago   ENTRYPOINT ["/docker-entrypoint.sh"]             0B        buildkit.dockerfile.v0
<missing>      19 months ago   COPY 30-tune-worker-processes.sh /docker-ent…   4.62kB    buildkit.dockerfile.v0
<missing>      19 months ago   COPY 20-envsubst-on-templates.sh /docker-ent…   3.02kB    buildkit.dockerfile.v0
<missing>      19 months ago   COPY 15-local-resolvers.envsh /docker-entryp…   389B      buildkit.dockerfile.v0
<missing>      19 months ago   COPY 10-listen-on-ipv6-by-default.sh /docker…   2.12kB    buildkit.dockerfile.v0
<missing>      19 months ago   COPY docker-entrypoint.sh / # buildkit           1.62kB    buildkit.dockerfile.v0
<missing>      19 months ago   RUN /bin/sh -c set -x     && addgroup -g 101…   4.05MB    buildkit.dockerfile.v0
<missing>      19 months ago   ENV DYNPKG_RELEASE=1                             0B        buildkit.dockerfile.v0
<missing>      19 months ago   ENV PKG_RELEASE=1                                0B        buildkit.dockerfile.v0
<missing>      19 months ago   ENV NGINX_VERSION=1.27.5                         0B        buildkit.dockerfile.v0
<missing>      19 months ago   LABEL maintainer=NGINX Docker Maintainers <d…   0B        buildkit.dockerfile.v0
<missing>      21 months ago   CMD ["/bin/sh"]                                  0B        buildkit.dockerfile.v0
<missing>      21 months ago   ADD alpine-minirootfs-3.21.3-x86_64.tar.gz /…   7.83MB    buildkit.dockerfile.v0
```

**아래에서 위로** 읽습니다. 이미지가 만들어진 순서가 아래에서 위입니다.

1. 맨 아래 `ADD alpine-minirootfs-3.21.3...` (7.83MB): Alpine 리눅스의 기본 파일 시스템을 깔았습니다. 이 nginx 이미지의 바탕이 Alpine 3.21이라는 것도 여기서 알 수 있습니다.
2. `RUN ... addgroup ...` (4.05MB): nginx를 실행할 사용자 · 그룹을 만들었습니다.
3. `COPY ...` 몇 줄 (수 kB): 시작 스크립트 파일을 복사했습니다.
4. 맨 위 `RUN ... apkArch=...` (36.3MB): nginx 프로그램을 설치했습니다. 용량 대부분이 여기 있습니다.
5. `ENV`, `CMD`, `EXPOSE`, `ENTRYPOINT`처럼 `0B`인 줄은 **파일은 바꾸지 않고 설정(메타데이터)만** 적은 단계입니다. 예를 들어 `CMD ["nginx" "-g" "daemon off;"]`는 "컨테이너를 켜면 이 명령을 실행하라"는 기본값입니다.

`CREATED BY` 열은 그 레이어를 만든 Dockerfile 명령입니다. 다음 파트([첫 Dockerfile](../part2-dockerfile/01-first-dockerfile))에서 이런 이미지를 직접 만들어 봅니다. `<missing>`은 오류가 아니라 "이 단계에는 따로 이미지 ID가 붙어 있지 않다"는 뜻입니다. 레지스트리에서 받은 이미지는 맨 위 한 줄에만 ID가 보이는 것이 정상입니다.

`docker image inspect`로 실제 파일 레이어의 목록(다이제스트)도 볼 수 있습니다. `--format`(출력할 부분만 고르는 템플릿 옵션)은 03 레슨에서 자세히 다룹니다.

```bash
docker image inspect nginx:1.27-alpine --format '{{json .RootFS.Layers}}'
```

```text
["sha256:08000c18d16dadf9553d747a58cf44023423a9ab010aab96cf263d2216b8b350","sha256:d71eae0084c1aa823dd8fb2ecf8604d5c0f4911226c042bb1f8297e819f4b192","sha256:c56f134d380585340a68d0db2f2c170641a1c0ff72ccf2438cf2f693df756a85","sha256:e244aa659f612a80c40dd8645812301e3def6b15ec67b9e486ed2201172b51d1","sha256:b8d7d1d2263425d6044e059b2810017d062d659b9b755241f3747eda77726250","sha256:811a4dbbf4a5309e4390cf655c12db92e1a4304fb9d9731f83e7b02e95a617c6","sha256:947e805a4ac71f68e6703550c0b36c2aa2e554c4fa670ca2da6a25c6d7dccb66","sha256:0d853d50b128aa460b47e7121849463a14b18d4fd976caf5014744aae24d28aa"]
```

`docker history`에서 크기가 0B가 아닌 줄(파일을 바꾼 단계)이 8개였고, 여기서도 `sha256:...`가 8개입니다. 각 값은 레이어 내용으로 계산한 지문입니다. 내용이 1바이트라도 다르면 지문이 완전히 달라지므로, 같은 지문이면 같은 레이어라고 믿을 수 있습니다.

::: tip 레이어를 나눠 두면 좋은 점
다른 이미지가 같은 바탕 레이어(예: 같은 Alpine 레이어)를 쓰면, Docker는 그 레이어를 **한 번만 받고 한 번만 저장**합니다. 이미지를 받을 때 `Already exists`라는 줄이 보이면 이미 가진 레이어를 재사용한 것입니다. 그래서 비슷한 이미지를 여러 개 받아도 디스크가 생각보다 덜 듭니다.
:::

### 컨테이너 = 이미지 레이어 + 쓰기 레이어

컨테이너를 만들면 Docker는 이미지의 레이어들을 그대로 두고, 그 위에 **비어 있는 쓰기 레이어 한 장**을 얹습니다. 컨테이너 안의 프로그램이 보기에는 이 모든 레이어가 겹쳐진 하나의 파일 시스템입니다.

```mermaid
flowchart TB
  subgraph c1["컨테이너 dw-b-web1"]
    w1["쓰기 레이어 (web1 전용)<br/>menu.txt 추가"]
  end
  subgraph c2["컨테이너 dw-b-web2"]
    w2["쓰기 레이어 (web2 전용)<br/>변경 없음"]
  end
  subgraph img["이미지 nginx:1.27-alpine (읽기 전용, 공유)"]
    l3["레이어: nginx 설치 36.3MB"]
    l2["레이어: 사용자 생성 · 스크립트"]
    l1["레이어: Alpine 기본 파일 7.83MB"]
  end
  w1 --> l3
  w2 --> l3
  l3 --> l2
  l2 --> l1
```

- 아래 세 칸(이미지 레이어)은 **두 컨테이너가 함께 씁니다.** 디스크에는 한 벌만 있습니다.
- 맨 위 쓰기 레이어는 **컨테이너마다 따로** 있습니다. `dw-b-web1`이 만든 파일은 `dw-b-web1`의 쓰기 레이어에만 저장됩니다.
- 컨테이너가 이미지에 있던 파일을 고치면, 원본은 그대로 두고 **그 파일을 쓰기 레이어로 복사한 뒤 복사본을 고칩니다.** 이것을 "쓰기 시 복사(copy-on-write)"라고 부릅니다. 이미지가 절대 바뀌지 않는 이유입니다.
- 파일을 지우면 아래 레이어의 파일을 실제로 지우는 대신, 쓰기 레이어에 "이 파일은 없는 것으로 본다"는 표시를 남깁니다.

이 겹쳐 보이게 하는 방식을 **유니온 파일 시스템(union file system)** 이라고 하고, Docker Desktop과 최근 리눅스에서는 `overlay2`라는 저장 드라이버가 이 일을 합니다.

### 실험 1: 같은 이미지로 컨테이너 두 개 만들기

정말 그런지 확인해 봅니다. 같은 이미지로 컨테이너 두 개를 띄웁니다.

```bash
docker run -d --name dw-b-web1 nginx:1.27-alpine
docker run -d --name dw-b-web2 nginx:1.27-alpine
```

```text
ac7e77bc2c8711e6d9500d0c0c553f9d1549329e9eecdd0ce1d9460c09c86a7e
9fa1dc7bb742d3cc4fffe92ac5702e43b691b5c9e6718d2fdd6c558aac5b7e4d
```

- `-d`(detach)는 "뒤에서 실행하고 터미널은 바로 돌려줘"라는 뜻입니다. nginx는 계속 떠 있는 웹 서버이므로 `-d`가 없으면 터미널이 nginx 로그에 붙잡힙니다.
- `--name`은 컨테이너 이름입니다. 이름을 주지 않으면 Docker가 `happy_turing` 같은 무작위 이름을 붙입니다.
- 출력된 64자리 값이 **컨테이너 ID**입니다. 실행할 때마다 달라집니다.

::: info 메모리 한도
이 위키의 실습 환경에서는 PC 메모리를 아끼려고 실제로는 `--memory 256m`을 붙여 실행했습니다(예: `docker run -d --name dw-b-web1 --memory 256m nginx:1.27-alpine`). 붙여도 안 붙여도 출력은 같습니다. 메모리 한도는 [리소스 제한](../part6-operations/02-resource-limits)에서 다룹니다.
:::

```bash
docker ps --filter name=dw-b-
```

```text
CONTAINER ID   IMAGE               COMMAND                   CREATED          STATUS          PORTS     NAMES
9fa1dc7bb742   nginx:1.27-alpine   "/docker-entrypoint.…"   14 seconds ago   Up 9 seconds    80/tcp    dw-b-web2
ac7e77bc2c87   nginx:1.27-alpine   "/docker-entrypoint.…"   33 seconds ago   Up 23 seconds   80/tcp    dw-b-web1
```

두 컨테이너 모두 같은 `IMAGE`(nginx:1.27-alpine)에서 나왔지만 `CONTAINER ID`와 `NAMES`가 다릅니다. `--filter name=dw-b-`는 이름에 `dw-b-`가 들어간 것만 보여 달라는 조건입니다. 다른 컨테이너가 많이 떠 있는 PC에서 내 것만 골라 볼 때 씁니다.

### 실험 2: 한쪽에만 파일 만들기

`dw-b-web1` 안에 파일을 하나 만듭니다. `docker exec`는 "이미 돌고 있는 컨테이너 안에서 명령 하나를 실행"합니다(03 레슨에서 자세히).

```bash
docker exec dw-b-web1 sh -c 'echo "hanbit cafe" > /usr/share/nginx/html/menu.txt'
docker exec dw-b-web1 cat /usr/share/nginx/html/menu.txt
```

```text
hanbit cafe
```

같은 경로를 `dw-b-web2`에서 읽어 봅니다.

```bash
docker exec dw-b-web2 cat /usr/share/nginx/html/menu.txt
```

```text
cat: can't open '/usr/share/nginx/html/menu.txt': No such file or directory
```

`dw-b-web1`에서 만든 파일은 `dw-b-web1`의 쓰기 레이어에만 있으므로 `dw-b-web2`에서는 보이지 않습니다. 같은 이미지에서 나왔어도 **파일 시스템은 서로 독립**입니다.

### 실험 3: docker diff로 쓰기 레이어 들여다보기

`docker diff`는 컨테이너의 쓰기 레이어에 무엇이 쌓였는지, 즉 **이미지와 비교해 무엇이 바뀌었는지** 보여 줍니다.

```bash
docker diff dw-b-web1
```

```text
C /usr
C /usr/share
C /usr/share/nginx
C /usr/share/nginx/html
A /usr/share/nginx/html/menu.txt
C /run
A /run/nginx.pid
C /var
C /var/cache
C /var/cache/nginx
A /var/cache/nginx/fastcgi_temp
A /var/cache/nginx/proxy_temp
A /var/cache/nginx/scgi_temp
A /var/cache/nginx/uwsgi_temp
A /var/cache/nginx/client_temp
C /etc
C /etc/nginx
C /etc/nginx/conf.d
C /etc/nginx/conf.d/default.conf
```

| 기호 | 뜻 |
|---|---|
| `A` | Added. 새로 생긴 파일 · 폴더 |
| `C` | Changed. 바뀐 파일 · 폴더(안의 내용이 바뀐 폴더도 `C`) |
| `D` | Deleted. 지워진 파일 · 폴더 |

- `A /usr/share/nginx/html/menu.txt`: 방금 만든 파일입니다.
- `A /run/nginx.pid`, `A /var/cache/nginx/...`: nginx가 켜지면서 스스로 만든 파일입니다.
- `C /etc/nginx/conf.d/default.conf`: nginx 이미지의 시작 스크립트가 IPv6 설정을 켜려고 설정 파일을 고쳤습니다. 원본은 이미지에 그대로 있고, 고친 사본이 쓰기 레이어에 있습니다.

`dw-b-web2`도 봅니다.

```bash
docker diff dw-b-web2
```

```text
C /etc
C /etc/nginx
C /etc/nginx/conf.d
C /etc/nginx/conf.d/default.conf
C /run
A /run/nginx.pid
C /var
C /var/cache
C /var/cache/nginx
A /var/cache/nginx/proxy_temp
A /var/cache/nginx/scgi_temp
A /var/cache/nginx/uwsgi_temp
A /var/cache/nginx/client_temp
A /var/cache/nginx/fastcgi_temp
```

nginx가 스스로 만든 파일만 있고 `menu.txt`는 없습니다. (줄 순서는 실행할 때마다 조금 달라질 수 있습니다.)

### 쓰기 레이어의 크기 보기

`docker ps -s`(`--size`)는 컨테이너마다 쓰기 레이어 크기를 보여 줍니다.

```bash
docker ps -s --filter name=dw-b-
```

```text
CONTAINER ID   IMAGE               COMMAND                   CREATED              STATUS              PORTS     NAMES       SIZE
9fa1dc7bb742   nginx:1.27-alpine   "/docker-entrypoint.…"   About a minute ago   Up About a minute   80/tcp    dw-b-web2   1.09kB (virtual 48.2MB)
ac7e77bc2c87   nginx:1.27-alpine   "/docker-entrypoint.…"   About a minute ago   Up About a minute   80/tcp    dw-b-web1   1.11kB (virtual 48.2MB)
```

- 앞 숫자(`1.09kB`, `1.11kB`)가 **쓰기 레이어만의 크기**입니다. `dw-b-web1`은 `menu.txt`(12바이트) 때문에 조금 더 큽니다.
- `virtual 48.2MB`는 이미지 크기까지 더한 값입니다. 하지만 이미지 부분은 두 컨테이너가 공유하므로, 컨테이너 두 개가 디스크를 96MB 쓰는 것이 아니라 **약 48MB + 2kB**만 씁니다.

컨테이너를 100개 띄워도 이미지는 한 벌이라는 것, 이것이 컨테이너가 가상 머신보다 가볍고 빨리 뜨는 이유 중 하나입니다([가상 머신과 컨테이너의 차이](../part0-start/02-vm-vs-container)).

### 실험 4: 컨테이너를 지우면 쓰기 레이어도 사라진다

두 컨테이너를 지우고, 같은 이름으로 다시 만들어 봅니다.

::: danger 되돌릴 수 없습니다
`docker rm -f`는 돌고 있는 컨테이너를 강제로 멈추고 지웁니다. 쓰기 레이어에 있던 파일은 복구할 수 없습니다. 지울 이름이 맞는지 확인하고 실행합니다.
:::

```bash
docker rm -f dw-b-web1 dw-b-web2
```

```text
dw-b-web1
dw-b-web2
```

```bash
docker run -d --name dw-b-web1 nginx:1.27-alpine
docker exec dw-b-web1 cat /usr/share/nginx/html/menu.txt
```

```text
cat: can't open '/usr/share/nginx/html/menu.txt': No such file or directory
```

이름이 같아도 **새로 만든 컨테이너는 새 쓰기 레이어**를 받습니다. 이전 컨테이너의 `menu.txt`는 컨테이너와 함께 사라졌습니다. 이것이 "컨테이너는 언제든 버리고 다시 만들 수 있는 것"으로 다루는 이유이고, 동시에 데이터베이스 파일처럼 **남겨야 하는 데이터는 컨테이너 밖(볼륨)에 둬야** 하는 이유입니다. 볼륨은 [컨테이너 안의 데이터는 왜 사라지나](../part3-data/01-container-storage)에서 다룹니다.

::: tip 껐다 켜는 것은 괜찮습니다
지우는 것(`docker rm`)과 끄는 것(`docker stop`)은 다릅니다. 컨테이너를 끄기만 하면 쓰기 레이어는 남아 있어서, 다시 켰을 때(`docker start`) 파일이 그대로 있습니다. 02 레슨에서 확인합니다.
:::

실습한 컨테이너를 정리합니다.

```bash
docker rm -f dw-b-web1
```

### 이미지가 하는 일: 기본 명령 담기

이미지에는 파일만 있는 것이 아니라 **"컨테이너를 켜면 무엇을 실행할지"** 같은 설정도 들어 있습니다. 앞의 `docker history`에서 본 `CMD ["nginx" "-g" "daemon off;"]`가 그것입니다. `docker run` 뒤에 명령을 붙이면 이 기본값 대신 그 명령을 실행합니다.

```bash
docker run --rm nginx:1.27-alpine nginx -v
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
nginx version: nginx/1.27.5
```

- `--rm`은 "컨테이너가 끝나면 자동으로 지워 줘"입니다. 한 번 확인하고 버릴 컨테이너에 붙입니다.
- 웹 서버를 띄우는 대신 `nginx -v`(버전 출력)만 실행하고 끝났습니다. 마지막 줄이 nginx 버전 `1.27.5`입니다.
- 앞의 `/docker-entrypoint.sh: ...` 줄들은 nginx 이미지의 **시작 스크립트(ENTRYPOINT)** 가 남긴 것입니다. nginx 이미지는 어떤 명령을 주든 먼저 이 스크립트를 거칩니다. ENTRYPOINT와 CMD의 관계는 [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)에서 배웁니다.

Alpine 이미지 안이 정말 Alpine 리눅스인지도 봅니다.

```bash
docker run --rm alpine:3.20 cat /etc/os-release
```

```text
NAME="Alpine Linux"
ID=alpine
VERSION_ID=3.20.10
PRETTY_NAME="Alpine Linux v3.20"
HOME_URL="https://alpinelinux.org/"
BUG_REPORT_URL="https://gitlab.alpinelinux.org/alpine/aports/-/issues"
```

Windows PC에서 실행했는데도 Alpine 리눅스의 파일이 보입니다. 이미지가 운영체제의 **사용자 영역 파일**(명령어, 라이브러리, 설정)을 통째로 담고 있기 때문입니다. 커널(운영체제의 핵심)은 담지 않고 Docker Desktop의 리눅스 가상 머신 커널을 함께 씁니다. 태그는 `3.20`인데 `VERSION_ID`가 `3.20.10`인 것은 `3.20` 태그가 3.20 계열의 최신 패치를 가리키기 때문입니다(06 레슨).

### 이름과 ID로 가리키기

명령에서 이미지와 컨테이너를 가리키는 방법은 여러 가지입니다.

| 대상 | 가리키는 방법 | 예 |
|---|---|---|
| 이미지 | 이름:태그 | `nginx:1.27-alpine` |
| 이미지 | 이미지 ID(앞 몇 글자만 써도 됨) | `6769dc3a703c`, `6769` |
| 이미지 | 이름@다이제스트 | `nginx@sha256:...` (06 레슨) |
| 컨테이너 | 이름 | `dw-b-web1` |
| 컨테이너 | 컨테이너 ID(겹치지 않을 만큼 앞 몇 글자) | `ac7e77bc2c87`, `ac7e` |

컨테이너는 **이름을 붙여 이름으로 부르는 습관**을 들이면 실수가 줄어듭니다. ID 앞 몇 글자로 부르는 것은 편하지만, 다른 프로젝트 컨테이너와 섞여 있으면 엉뚱한 것을 지울 수 있습니다.

## 자주 하는 실수

### 1. 컨테이너가 쓰는 이미지를 지우려고 할 때

```text
Error response from daemon: conflict: unable to remove repository reference "nginx:1.27-alpine" (must force) - container 6f362d8570a8 is using its referenced image 6769dc3a703c
```

- **원인**: 이 이미지로 만든 컨테이너가 아직 남아 있습니다(꺼져 있어도 남아 있으면 해당). 컨테이너는 이미지 레이어 위에 쓰기 레이어를 얹은 것이라, 아래 레이어를 지울 수 없습니다.
- **해결**: 메시지에 나온 컨테이너 ID(`6f362d8570a8`, 실행할 때마다 다름)를 `docker ps -a`에서 찾아, **내가 만든 컨테이너가 맞는지 확인한 뒤** 그 컨테이너를 먼저 지우고 이미지를 지웁니다. `-f`로 강제 삭제하는 것은 권하지 않습니다. 다른 사람·다른 프로젝트가 쓰는 컨테이너일 수 있습니다.

### 2. 컨테이너 안에서 만든 파일이 사라졌을 때

```text
cat: can't open '/usr/share/nginx/html/menu.txt': No such file or directory
```

- **원인**: 파일을 만든 컨테이너를 지우고(`docker rm`) 같은 이름으로 새로 만들었습니다. 새 컨테이너는 빈 쓰기 레이어로 시작합니다. `docker run`을 다시 한 것도 "새 컨테이너 만들기"입니다.
- **해결**: 껐다 켜기만 할 때는 `docker stop` / `docker start`를 씁니다. 남겨야 하는 데이터는 처음부터 볼륨이나 바인드 마운트에 둡니다([볼륨](../part3-data/02-volumes)).

### 3. 같은 이름으로 다시 만들려고 할 때

```text
docker: Error response from daemon: Conflict. The container name "/dw-b-web1" is already in use by container "c0ecba6d3abf...". You have to remove (or rename) that container to be able to reuse that name.
```

- **원인**: 컨테이너 이름은 PC 안에서 하나뿐이어야 합니다. 꺼진 컨테이너도 이름을 계속 차지합니다.
- **해결**: 이전 컨테이너가 필요 없으면 `docker rm dw-b-web1`로 지우고 다시 실행합니다. 필요하면 `docker start dw-b-web1`로 그 컨테이너를 다시 켭니다. (이 오류는 02 레슨에서 직접 재현합니다.)

### 4. "이미지를 고쳤는데 컨테이너에 반영이 안 돼요"

- **원인**: 컨테이너는 **만들어지는 순간의 이미지**를 바탕으로 합니다. 이미지를 새로 받거나 새로 빌드해도 이미 있는 컨테이너는 옛 이미지 레이어를 계속 씁니다.
- **해결**: 컨테이너를 지우고 새 이미지로 다시 만듭니다(`docker rm -f` → `docker run`). Compose에서는 `docker compose up -d`가 이 일을 대신합니다([Compose 명령](../part5-compose/02-compose-commands)).

## 직접 해 보기

### 문제 1 ⭐ 이미지 목록과 크기

`docker image ls`로 PC에 있는 `alpine:3.20`과 `nginx:1.27-alpine`의 크기를 확인하고, 둘의 크기 차이가 대략 어디서 오는지 `docker history`로 찾아보세요.

::: details 정답 보기
```bash
docker image ls alpine
docker image ls nginx
docker history nginx:1.27-alpine
```

`alpine:3.20`은 약 7.8MB, `nginx:1.27-alpine`은 약 48MB입니다. `docker history`의 맨 아래 Alpine 기본 레이어(약 7.8MB) 위에 nginx를 설치한 `RUN` 레이어(약 36MB)와 사용자 생성 레이어(약 4MB)가 더해져 커졌습니다.
:::

### 문제 2 ⭐ --rm으로 한 번 쓰고 버리기

`alpine:3.20`으로 `uname -a`를 실행하고 끝나면 자동으로 지워지게 해 보세요. 실행 뒤 `docker ps -a`에 그 컨테이너가 남아 있는지 확인합니다.

::: details 정답 보기
```bash
docker run --rm alpine:3.20 uname -a
docker ps -a --filter ancestor=alpine:3.20
```

`uname -a`가 리눅스 커널 정보를 한 줄 출력하고 컨테이너가 끝납니다. `--rm` 덕분에 `docker ps -a`에 남지 않습니다. (`--filter ancestor=`는 "이 이미지로 만든 컨테이너만"이라는 조건입니다. 다른 실습에서 만든 alpine 컨테이너가 보일 수는 있습니다.)
:::

### 문제 3 ⭐⭐ 쓰기 레이어에 파일 지우기 기록하기

`dw-b-diff`라는 이름으로 `nginx:1.27-alpine` 컨테이너를 띄우고, 컨테이너 안에서 `/usr/share/nginx/html/50x.html` 파일을 지운 뒤 `docker diff`로 어떻게 기록되는지 확인하세요. 같은 이미지로 띄운 다른 컨테이너에서는 그 파일이 있는지도 확인합니다.

::: details 정답 보기
```bash
docker run -d --name dw-b-diff nginx:1.27-alpine
docker exec dw-b-diff rm /usr/share/nginx/html/50x.html
docker diff dw-b-diff
docker run --rm nginx:1.27-alpine ls /usr/share/nginx/html
docker rm -f dw-b-diff
```

`docker diff`에 `D /usr/share/nginx/html/50x.html` 줄이 나옵니다. 이미지 레이어의 파일은 그대로이고 쓰기 레이어에 "지워짐" 표시만 남은 것이므로, 새로 만든 컨테이너의 `ls`에는 `50x.html`과 `index.html`이 그대로 보입니다.
:::

### 문제 4 ⭐⭐ 쓰기 레이어 크기 키워 보기

`dw-b-big` 컨테이너(alpine:3.20, `sleep 300`)를 띄우고 안에서 약 10MB 파일을 만든 뒤, `docker ps -s`로 쓰기 레이어 크기가 어떻게 바뀌는지 확인하세요.

::: details 정답 보기
```bash
docker run -d --name dw-b-big alpine:3.20 sleep 300
docker ps -s --filter name=dw-b-big
docker exec dw-b-big dd if=/dev/zero of=/tmp/big.bin bs=1M count=10
docker ps -s --filter name=dw-b-big
docker rm -f dw-b-big
```

처음에는 `SIZE`가 `0B (virtual 7.81MB)` 근처이고, 파일을 만든 뒤에는 앞 숫자가 약 `10.5MB`로 커집니다. `virtual` 값도 그만큼 커집니다. 이미지 크기(약 7.8MB)는 그대로입니다. 컨테이너 안에 큰 파일을 계속 쓰면 쓰기 레이어가 커져 PC 디스크를 차지한다는 것을 알 수 있습니다.
:::

### 문제 5 ⭐⭐⭐ 바탕 이미지 버전 알아내기

`nginx:1.27-alpine` 이미지가 Alpine 몇 버전 위에 만들어졌는지 두 가지 방법으로 알아내 보세요. 하나는 이미지를 실행하지 않고, 하나는 실행해서 확인합니다.

::: details 정답 보기
실행하지 않는 방법은 `docker history`의 맨 아래 줄입니다. `ADD alpine-minirootfs-3.21.3-x86_64.tar.gz`라고 보입니다. 잘린 글자까지 다 보려면 `--no-trunc`를 붙입니다.

```bash
docker history --no-trunc nginx:1.27-alpine
```

실행해서 확인하는 방법은 컨테이너 안의 `/etc/alpine-release`를 읽는 것입니다.

```bash
docker run --rm --entrypoint cat nginx:1.27-alpine /etc/alpine-release
```

`3.21.3`이 나옵니다. `--entrypoint cat`은 nginx 이미지의 시작 스크립트 대신 `cat`을 실행하라는 뜻이라, 위에서 본 `/docker-entrypoint.sh` 메시지 없이 결과만 나옵니다. `nginx:1.27-alpine`이라는 태그에 Alpine 버전이 적혀 있지 않으므로, 바탕 버전이 중요하면 이렇게 직접 확인해야 합니다.
:::

## 확인 퀴즈

1. 이미지와 컨테이너 중 읽기 전용인 것은 무엇인가요?
2. 같은 이미지로 만든 컨테이너 A에서 만든 파일이 컨테이너 B에서 보이지 않는 이유는 무엇인가요?
3. `docker diff` 출력의 `A`, `C`, `D`는 각각 무엇을 뜻하나요?
4. 컨테이너 10개를 같은 48MB 이미지로 만들었습니다. 디스크를 대략 얼마나 쓸까요?
5. 컨테이너를 `docker rm`으로 지운 뒤 같은 이름으로 `docker run`하면 이전 파일이 남아 있을까요?

::: details 정답 보기
1. 이미지입니다. 컨테이너는 이미지 위에 쓰기 레이어를 얹어 파일을 만들고 고칠 수 있습니다.
2. 쓰기 레이어가 컨테이너마다 따로 있기 때문입니다. 이미지 레이어만 공유합니다.
3. `A`는 추가된 것, `C`는 바뀐 것, `D`는 지워진 것입니다.
4. 이미지 48MB 한 벌 + 컨테이너마다 쓰기 레이어(보통 몇 kB~몇 MB)입니다. 480MB가 아닙니다.
5. 남아 있지 않습니다. 새 컨테이너는 빈 쓰기 레이어로 시작합니다.
:::

## 정리

- 이미지는 읽기 전용 레이어를 쌓은 설계도이고, 컨테이너는 그 위에 쓰기 레이어 한 장을 얹어 실행한 것입니다.
- 이미지 레이어는 여러 컨테이너가 공유하고, 쓰기 레이어는 컨테이너마다 하나씩입니다.
- 컨테이너가 이미지의 파일을 고치면 쓰기 레이어에 사본을 만들어 고칩니다(copy-on-write). 이미지는 바뀌지 않습니다.
- `docker history`는 이미지의 레이어를, `docker diff`는 컨테이너의 쓰기 레이어 변경을, `docker ps -s`는 쓰기 레이어 크기를 보여 줍니다.
- 컨테이너를 지우면 쓰기 레이어도 사라집니다. 남겨야 할 데이터는 볼륨에 둡니다.

## 다음 단계

컨테이너를 만들고 지우는 것을 해 봤으니, 다음은 컨테이너가 태어나서 사라질 때까지 거치는 상태와 그 상태를 바꾸는 명령을 하나씩 봅니다. [컨테이너 수명 주기: run · ps · stop · start · rm](./02-lifecycle)으로 넘어갑니다.
