---
title: 이미지 태그 · 다이제스트 · 레지스트리(Docker Hub)
---

# 이미지 태그 · 다이제스트 · 레지스트리(Docker Hub)

<LessonMeta level="입문" :minutes="45" prev="재시작 정책 no · on-failure · always · unless-stopped의 차이와 docker update --restart를 배웠습니다." />

## 이번에 배울 것

- 이미지 이름의 전체 구조: `docker.io/library/nginx:1.27-alpine`을 레지스트리 · 네임스페이스 · 저장소 · 태그로 나눠 읽기
- **태그(tag)** 는 움직이는 이름표라는 것, `latest`의 함정
- 태그를 어느 수준까지 고정할지(`1`, `1.27`, `1.27.5`, `-alpine`)
- **다이제스트(digest)** 로 이미지를 내용 그대로 고정하기: `@sha256:...`로 pull · run
- `docker pull` 출력 읽기(레이어, Digest, Status)
- `docker image ls --digests`, `docker image inspect`, `docker history`, `docker tag`, `docker image rm`
- 한 태그가 여러 CPU 종류(amd64, arm64)를 담는 **멀티 플랫폼 이미지**와 인덱스 다이제스트
- Docker Hub의 공식 이미지(Docker Official Image)와 검증된 퍼블리셔(Verified Publisher), 받기 전에 확인할 것
- pull 속도 제한(rate limit)이 있다는 것과 확인할 곳

## 먼저 알아 둘 것

- [이미지와 컨테이너](./01-image-and-container)의 레이어 개념과 `docker history`, `docker image ls`를 기억해 둡니다.
- **레지스트리(registry)** 는 이미지를 올리고(push) 내려받는(pull) 서버입니다. 가장 유명한 것이 Docker사의 **Docker Hub**(`docker.io`)이고, GitHub의 GHCR(`ghcr.io`), 클라우드 회사의 레지스트리, 회사 안에 직접 세운 사설 레지스트리도 있습니다.
- **해시(hash)** 는 내용을 넣으면 고정된 길이의 지문이 나오는 계산입니다. 내용이 1바이트만 달라도 지문이 완전히 달라집니다. Docker는 SHA-256 해시(`sha256:` 뒤 64글자)를 씁니다.
- 이 레슨은 `docker pull`로 인터넷에서 이미지를 받습니다. 회사망에서는 프록시 · 방화벽 때문에 막힐 수 있으니, 막히면 네트워크 담당자에게 확인합니다.

## 비유로 이해하기

이미지 이름은 **도서관의 책 위치**와 비슷합니다.

- 레지스트리(`docker.io`)는 **도서관**입니다.
- 네임스페이스(`library`)는 **서가(책장)** 이고, 저장소(`nginx`)는 **책 제목**입니다.
- 태그(`1.27-alpine`)는 **"최신판", "2판" 같은 판 표시 스티커**입니다. 사서는 새 판이 나오면 "최신판" 스티커를 새 책으로 옮겨 붙입니다. 어제 "최신판"으로 빌린 책과 오늘 "최신판"으로 빌린 책이 다를 수 있습니다.
- 다이제스트(`sha256:...`)는 **ISBN**입니다. 정확히 그 책 한 권, 그 인쇄본을 가리킵니다. 스티커를 아무리 옮겨 붙여도 ISBN은 바뀌지 않습니다.

`latest`는 "제일 최근 판"이 아니라 **그냥 `latest`라고 적힌 스티커**일 뿐입니다. 출판사가 붙이기 나름이라, 어떤 책은 최신판에 붙어 있고 어떤 책은 아예 없습니다.

## 개념 설명

### 이미지 이름의 전체 구조

우리가 `nginx:1.27-alpine`이라고 쓴 것은 사실 줄임말입니다. `docker pull`의 마지막 줄에 전체 이름이 나옵니다.

```bash
docker pull alpine:3.20
```

```text
3.20: Pulling from library/alpine
Digest: sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc
Status: Image is up to date for alpine:3.20
docker.io/library/alpine:3.20
```

`alpine:3.20`의 전체 이름은 `docker.io/library/alpine:3.20`입니다.

```mermaid
flowchart LR
  full["docker.io/library/nginx:1.27-alpine"] --> r["레지스트리<br/>docker.io"]
  full --> ns["네임스페이스<br/>library"]
  full --> repo["저장소<br/>nginx"]
  full --> tag["태그<br/>1.27-alpine"]
  r --> rd["생략하면 docker.io (Docker Hub)"]
  ns --> nd["생략하면 library (공식 이미지)"]
  tag --> td["생략하면 latest"]
```

이미지 이름은 레지스트리 · 네임스페이스 · 저장소 · 태그 네 부분으로 나뉩니다. 레지스트리를 생략하면 Docker Hub(`docker.io`), 네임스페이스를 생략하면 공식 이미지 서가 `library`, 태그를 생략하면 `latest`로 채워집니다.

| 쓴 이름 | Docker가 이해하는 전체 이름 |
|---|---|
| `nginx` | `docker.io/library/nginx:latest` |
| `nginx:1.27-alpine` | `docker.io/library/nginx:1.27-alpine` |
| `bitnami/redis:7.2` | `docker.io/bitnami/redis:7.2` (사용자 · 조직 네임스페이스) |
| `ghcr.io/hanbit/menu-api:1.0` | GitHub 레지스트리의 `hanbit` 조직 이미지 (가상의 예) |
| `localhost:9319/hanbit/cafe-web:1.0` | 내 PC 9319번 포트에 띄운 레지스트리 (가상의 예) |

- 맨 앞 부분에 **점(`.`)이나 콜론(`:`)이 있거나 `localhost`이면** 레지스트리 주소로 봅니다. 그래서 `ghcr.io/...`, `localhost:9319/...`는 Docker Hub가 아닌 그 주소로 갑니다.
- 저장소 이름은 소문자만 씁니다. 태그는 대소문자 · 숫자 · `.` · `-` · `_`를 쓸 수 있고 128자까지입니다.
- 이미지를 직접 레지스트리에 올리는 실습은 [레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)에서 합니다.

### docker pull 출력 읽기

PC에 없는 작은 이미지를 받아 봅니다. `busybox`는 `ls`, `cat`, `wget` 같은 기본 유닉스 도구 수백 개를 한 실행 파일에 담은 아주 작은 이미지입니다.

```bash
docker pull busybox:1.36-musl
```

```text
1.36-musl: Pulling from library/busybox
05938142326a: Pulling fs layer
05938142326a: Verifying Checksum
05938142326a: Download complete
05938142326a: Pull complete
Digest: sha256:3c6ae8008e2c2eedd141725c30b20d9c36b026eb796688f88205845ef17aa213
Status: Downloaded newer image for busybox:1.36-musl
docker.io/library/busybox:1.36-musl
```

(실제 터미널에서는 진행 막대가 한 줄에서 갱신되며 보입니다.)

| 줄 | 뜻 |
|---|---|
| `Pulling from library/busybox` | Docker Hub의 `library/busybox` 저장소에서 받기 시작 |
| `05938142326a: Pulling fs layer` | 레이어 하나를 받기 시작. busybox는 레이어가 1개 |
| `Verifying Checksum` / `Download complete` | 받은 레이어의 지문(해시)을 확인 |
| `Pull complete` | 레이어를 풀어 저장 완료 |
| `Already exists` | (이번엔 없음) 이미 가진 레이어라 받지 않고 재사용 |
| `Digest: sha256:3c6a...` | 이 태그가 **지금** 가리키는 이미지의 다이제스트 |
| `Status: Downloaded newer image` | 새로 받음. 이미 최신이면 `Image is up to date` |

앞의 `alpine:3.20`처럼 이미 같은 다이제스트를 가지고 있으면 레이어 줄 없이 `Image is up to date`만 나옵니다. `docker pull`은 "태그가 지금 가리키는 다이제스트"를 레지스트리에 물어보고, 내 것과 다를 때만 받습니다.

::: tip What's Next 안내
Docker Desktop에서는 pull 뒤에 `What's Next?`와 함께 `docker scout quickview ...`(취약점 요약) 안내가 나올 수 있습니다. 이 위키에서는 출력에서 뺐습니다. 취약점 스캔은 [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)에서 다룹니다.
:::

```bash
docker image ls busybox
```

```text
REPOSITORY   TAG         IMAGE ID       CREATED       SIZE
busybox      1.36        b116e1550744   3 years ago   4.42MB
busybox      1.36-musl   31ff19244746   3 years ago   1.5MB
```

같은 busybox 1.36이라도 `-musl` 변형(가벼운 C 라이브러리 musl로 빌드)은 1.5MB, 기본(glibc) 변형은 4.42MB입니다. **태그 뒤의 꼬리표가 내용을 바꿉니다.**

### 태그는 움직인다: latest의 함정

태그는 이미지를 만든 쪽이 **언제든 다른 이미지로 옮겨 붙일 수 있는** 이름표입니다. 공식 이미지는 보통 이런 식으로 태그를 붙입니다(nginx 예).

```mermaid
flowchart LR
  t1["1.27.5-alpine"] --> img["이미지 A<br/>sha256:6564..."]
  t2["1.27-alpine"] --> img
  t3["1-alpine"] -.->|"예전엔 A,<br/>새 버전이 나오면 옮겨 감"| img
  t4["latest"] -.->|"훨씬 새 버전을 가리킴"| newer["이미지 Z<br/>더 새로운 nginx"]
```

한 이미지에 태그 여러 개가 함께 붙습니다. 가장 구체적인 `1.27.5-alpine`은 거의 움직이지 않지만, `1.27-alpine`은 1.27.x의 새 패치가 나오면, `1-alpine`과 `latest`는 새 버전이 나올 때마다 다른 이미지로 옮겨 갑니다. 점선은 "지금은 다른 곳을 가리키거나 곧 옮겨 갈 수 있다"는 뜻입니다.

실제로 이 위키를 쓰는 시점(2026-12)에 레지스트리를 조회해 봤습니다. `docker buildx imagetools inspect`는 이미지를 받지 않고 레지스트리에 있는 정보만 읽는 명령입니다.

```bash
docker buildx imagetools inspect alpine:latest
```

```text
Name:      docker.io/library/alpine:latest
MediaType: application/vnd.oci.image.index.v1+json
Digest:    sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
...
    org.opencontainers.image.version:         3.24.4
...
```

(중간을 줄였습니다.) 이 시점의 `alpine:latest`는 **Alpine 3.24.4**였습니다. 이 위키가 쓰는 `alpine:3.20`과 네 단계나 차이 납니다. 같은 방법으로 `nginx:latest`를 조회하면 버전 표시가 `1.31.10`이었고, 우리가 쓰는 `nginx:1.27-alpine`(1.27.5)과 다릅니다. 이 숫자들은 **조회한 날의 값**이며 여러분이 볼 때는 또 바뀌어 있을 것입니다. 바로 그것이 요점입니다.

`latest`를 쓰면 생기는 일:

- **어제와 오늘이 다릅니다.** 개발 PC에서 3개월 전에 받은 `latest`와 새 서버에서 오늘 받은 `latest`가 다른 버전이라 "내 PC에서는 되는데"가 다시 생깁니다([컨테이너가 왜 필요한가](../part0-start/01-why-containers)에서 없애려던 바로 그 문제).
- **PC에 이미 있으면 새로 받지 않습니다.** `docker run nginx`는 PC에 `nginx:latest`가 있으면 레지스트리에 묻지 않고 그대로 씁니다. 그래서 같은 `latest`라도 PC마다 다른 이미지를 쓰고 있을 수 있습니다.
- **어떤 버전인지 이름만 봐서는 모릅니다.** 문제가 생겼을 때 "어느 버전으로 되돌리지?"에 답할 수 없습니다.
- **`latest`가 없는 이미지도 있습니다.** 태그를 생략했다가 `manifest unknown` 오류를 만나기도 합니다.

::: warning 운영에서는 latest를 쓰지 않습니다
학습 중 잠깐 시험할 때 말고는 태그를 항상 적습니다. Dockerfile의 `FROM`, compose.yaml의 `image:`, 배포 스크립트 모두 마찬가지입니다.
:::

### 태그를 어디까지 고정할까

| 태그 예 | 움직이는 범위 | 장점 | 단점 |
|---|---|---|---|
| `nginx:latest` | 모든 버전 | 늘 최신 | 언제 무엇이 바뀔지 모름 |
| `nginx:1-alpine` | 1.x 안에서 | 기능 추가를 자동으로 받음 | 동작이 바뀔 수 있음 |
| `nginx:1.27-alpine` | 1.27.x 패치만 | 보안 패치를 받으면서 동작은 거의 그대로 | 패치 사이에도 미세한 차이 가능 |
| `nginx:1.27.5-alpine` | 거의 안 움직임 | 버전이 분명 | 바탕 OS 보안 패치로 다시 빌드되면 내용이 바뀔 수는 있음 |
| `nginx@sha256:...` | 절대 안 움직임 | 완전히 같은 내용 보장 | 보안 패치를 받으려면 직접 바꿔야 함 |

이 위키는 학습용이라 `nginx:1.27-alpine`, `alpine:3.20`처럼 **부 버전(minor)까지** 고정합니다. 실무에서는 팀 규칙에 따라 정하되, 최소한 부 버전까지 적고 배포 기록에는 다이제스트를 남기는 방식이 흔합니다.

꼬리표(suffix)의 뜻도 알아 둡니다. 이미지마다 다르니 Docker Hub 설명 페이지의 "Supported tags"를 확인합니다.

| 꼬리표 | 뜻 |
|---|---|
| `-alpine` | Alpine 리눅스 바탕. 작음. C 라이브러리가 musl이라 일부 프로그램과 호환 문제가 있을 수 있음 |
| `-slim` | 데비안 바탕에서 불필요한 파일을 뺀 것 |
| `-bookworm`, `-bullseye` | 데비안 버전 이름(12, 11) |
| `-jre`, `-jdk` | (자바 이미지) 실행 환경만 / 개발 도구 포함 |
| `-musl`, `-glibc` | (busybox) 어떤 C 라이브러리로 빌드했는지 |

### 다이제스트: 내용으로 고정하기

다이제스트는 이미지의 **매니페스트(manifest, 이미지가 어떤 레이어와 설정으로 이루어졌는지 적은 목록)** 를 SHA-256으로 계산한 값입니다. 내용에서 계산되므로, 같은 다이제스트는 언제 어디서 받든 **바이트 하나까지 같은 이미지**입니다.

PC에 있는 이미지의 다이제스트를 봅니다.

```bash
docker image ls busybox --digests
```

```text
REPOSITORY   TAG         DIGEST                                                                    IMAGE ID       CREATED       SIZE
busybox      1.36        sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662   b116e1550744   3 years ago   4.42MB
busybox      1.36-musl   sha256:3c6ae8008e2c2eedd141725c30b20d9c36b026eb796688f88205845ef17aa213   31ff19244746   3 years ago   1.5MB
```

`inspect`로 보면 저장소 이름과 함께 나옵니다.

```bash
docker image inspect --format '{{json .RepoDigests}}' busybox:1.36 nginx:1.27-alpine alpine:3.20
```

```text
["busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662"]
["nginx@sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10"]
["alpine@sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc"]
```

::: info IMAGE ID와 다이제스트는 다릅니다
`IMAGE ID`(`b116e1550744`)는 내 PC에 저장된 이미지 설정의 지문이고, `DIGEST`(`sha256:73aa...`)는 레지스트리에 올라간 매니페스트의 지문입니다. 둘 다 내용에서 계산하지만 계산 대상이 달라 값이 다릅니다. **레지스트리에서 받을 때 쓰는 것은 다이제스트**입니다. 직접 빌드만 하고 레지스트리에 올리지 않은 이미지는 다이제스트가 `<none>`으로 나옵니다.
:::

#### 다이제스트로 받고 실행하기

태그 자리에 `@sha256:...`를 씁니다.

```bash
docker pull busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662
```

```text
docker.io/library/busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662: Pulling from library/busybox
Digest: sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662
Status: Image is up to date for busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662
docker.io/library/busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662
```

이미 같은 내용을 가지고 있어서 `up to date`입니다. `run`에도 그대로 씁니다.

```bash
docker run --rm busybox@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662 busybox
```

```text
BusyBox v1.36.1 (2023-05-18 22:34:17 UTC) multi-call binary.
...
```

(도움말 첫 줄만 옮겼습니다.) 태그와 다이제스트를 함께 쓸 수도 있습니다: `busybox:1.36@sha256:73aa...`. 이때 Docker는 **다이제스트만 보고** 받으며 태그는 사람이 읽기 위한 메모 역할입니다. Dockerfile의 `FROM`이나 compose.yaml의 `image:`에 이 형식을 쓰면 "버전도 읽히고 내용도 고정"됩니다.

다이제스트를 고정하면 보안 패치가 나와도 자동으로 받지 않습니다. 그래서 다이제스트를 고정한 경우에는 주기적으로 새 다이제스트로 올리는 작업(사람이 하거나 Dependabot · Renovate 같은 도구로 자동 제안)이 함께 필요합니다.

### 멀티 플랫폼 이미지와 인덱스

같은 `busybox:1.36` 태그로 Intel · AMD PC(amd64)에서도, Apple 실리콘 Mac · 라즈베리 파이(arm64)에서도 실행됩니다. 하나의 태그가 **여러 CPU용 이미지를 묶은 목록(인덱스, index)** 을 가리키기 때문입니다.

```bash
docker buildx imagetools inspect busybox:1.36
```

```text
Name:      docker.io/library/busybox:1.36
MediaType: application/vnd.oci.image.index.v1+json
Digest:    sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662
           
Manifests: 
  Name:        docker.io/library/busybox:1.36@sha256:b7f3d86d6e84fc17718c48bcde1450807faa2d56704205c697b4bd5df7b9e29f
  MediaType:   application/vnd.oci.image.manifest.v1+json
  Platform:    linux/amd64
  Annotations: 
    ...
    org.opencontainers.image.version:         1.36.1-glibc
    ...
  Name:        docker.io/library/busybox:1.36@sha256:89ac95482c5fefb46a0d3470431760940c36e9c0ff0c40e9e5c259091a26b1e3
  MediaType:   application/vnd.oci.image.manifest.v1+json
  Platform:    unknown/unknown
  ...
  Name:        docker.io/library/busybox:1.36@sha256:71b0cbca78cef3413c843ed16136b822b6deefc6dea540f0f77b0e39eb991dc5
  MediaType:   application/vnd.oci.image.manifest.v1+json
  Platform:    linux/arm/v5
...
```

(일부 줄과 나머지 플랫폼 목록을 줄였습니다.)

```mermaid
flowchart TD
  tag["태그 busybox:1.36"] --> idx["인덱스<br/>sha256:73aa..."]
  idx --> m1["linux/amd64 이미지<br/>sha256:b7f3..."]
  idx --> m2["linux/arm/v5 이미지<br/>sha256:71b0..."]
  idx --> m3["linux/arm64 등<br/>다른 플랫폼"]
  idx --> att["증명 정보(attestation)<br/>Platform: unknown/unknown"]
```

태그는 인덱스를 가리키고, 인덱스 안에 플랫폼별 이미지가 들어 있습니다. `docker pull`은 내 PC의 플랫폼(이 위키 환경은 `linux/amd64`)에 맞는 이미지를 골라 받습니다. `unknown/unknown`은 이미지가 어떻게 빌드되었는지 기록한 증명 정보(빌드 출처, SBOM)로, 실행용 이미지가 아닙니다.

- `docker image ls --digests`에 나오는 다이제스트(`73aa...`)는 **인덱스의 다이제스트**입니다. 이것으로 고정하면 어느 플랫폼에서든 "그 시점의 그 묶음"을 받습니다.
- 플랫폼별 다이제스트(`b7f3...`)로 고정하면 그 CPU용 이미지 하나만 가리킵니다. 다른 CPU의 PC에서는 실행되지 않으므로 보통은 인덱스 다이제스트를 씁니다.
- 멀티 플랫폼 이미지를 직접 만드는 법은 [BuildKit과 buildx](../part2-dockerfile/06-buildkit)에서 다룹니다.

### docker tag: 이름표 더 붙이기

`docker tag`는 이미지를 복사하지 않고 **이름표만 하나 더 붙입니다.**

```bash
docker tag nginx:1.27-alpine dw-b-cafe-web:1.0
docker tag nginx:1.27-alpine localhost:9319/hanbit/dw-b-cafe-web:1.0
docker image ls --filter reference='dw-b-*'
docker image ls --filter reference='localhost:9319/*/*'
```

```text
REPOSITORY      TAG       IMAGE ID       CREATED         SIZE
dw-b-cafe-web   1.0       6769dc3a703c   19 months ago   48.2MB
REPOSITORY                            TAG       IMAGE ID       CREATED         SIZE
localhost:9319/hanbit/dw-b-cafe-web   1.0       6769dc3a703c   19 months ago   48.2MB
```

세 이름(`nginx:1.27-alpine`, `dw-b-cafe-web:1.0`, `localhost:9319/hanbit/dw-b-cafe-web:1.0`)의 `IMAGE ID`가 모두 `6769dc3a703c`로 같습니다. 디스크에는 48MB가 한 벌만 있습니다. 레지스트리 주소가 들어간 이름표는 "이 이미지를 그 레지스트리에 올릴 준비"이며, 실제 push는 [레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)에서 합니다. `--filter reference=`는 이름 패턴으로 이미지를 고르는 조건입니다.

### docker image rm: 이름표 떼기와 실제 삭제

```bash
docker image rm dw-b-cafe-web:1.0 localhost:9319/hanbit/dw-b-cafe-web:1.0
```

```text
Untagged: dw-b-cafe-web:1.0
Untagged: localhost:9319/hanbit/dw-b-cafe-web:1.0
```

`Untagged`는 **이름표만 뗐다**는 뜻입니다. 같은 이미지에 `nginx:1.27-alpine` 이름표가 아직 붙어 있으므로 레이어는 지워지지 않았습니다.

```bash
docker image ls nginx
```

```text
REPOSITORY   TAG           IMAGE ID       CREATED         SIZE
nginx        1.27-alpine   6769dc3a703c   19 months ago   48.2MB
```

마지막 이름표까지 떼면 그제야 `Deleted: sha256:...` 줄들이 나오며 레이어가 지워집니다. 단, 그 이미지로 만든 컨테이너가 남아 있으면 01 레슨에서 본 `conflict: unable to remove repository reference` 오류로 거절됩니다.

::: danger 이미지 삭제 전에 확인
`docker image rm`은 이름으로 지정한 이미지만 지웁니다. `docker image rm -f`(강제), `docker image prune -a`(쓰지 않는 이미지 전부)는 다른 프로젝트의 이미지까지 지울 수 있으니 무엇이 지워지는지 확인한 뒤 씁니다. 정리 방법은 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)에서 다룹니다.
:::

### docker history로 이미지 출처 짐작하기

01 레슨에서 본 `docker history`는 태그만으로 알 수 없는 정보를 줍니다. 예를 들어 `nginx:1.27-alpine`의 맨 아래 줄 `ADD alpine-minirootfs-3.21.3-x86_64.tar.gz`에서 바탕이 Alpine 3.21.3이라는 것을 알 수 있었습니다. 잘린 명령까지 다 보려면 `--no-trunc`를 붙입니다.

```bash
docker history --no-trunc --format '{{.CreatedBy}}' busybox:1.36-musl
```

이 이미지가 무엇을 바탕으로 무엇을 넣었는지 확인하는 습관은 이미지를 고를 때 도움이 됩니다(이미지를 만든 쪽이 정보를 지웠을 수도 있으므로 완전한 근거는 아닙니다).

### Docker Hub: 믿을 수 있는 이미지 고르기

Docker Hub에는 누구나 이미지를 올릴 수 있습니다. 이름이 그럴듯하다고 믿으면 안 되고, 다음 표시를 확인합니다.

| 표시 | 뜻 | 이름 모양 |
|---|---|---|
| **Docker Official Image** | Docker사가 관리하는 공식 이미지 프로그램. 보안 업데이트와 모범 사례를 따름 | `nginx`, `alpine`, `postgres` (네임스페이스 없음 = `library/`) |
| **Verified Publisher** | Docker사가 확인한 회사가 직접 올린 이미지 | `회사명/제품명` 형태 |
| **Sponsored OSS** | Docker사가 후원하는 오픈소스 프로젝트 이미지 | `프로젝트/이미지` |
| 표시 없음 | 개인 · 일반 조직이 올린 이미지 | `아무개/이미지` |

명령으로도 공식 이미지만 찾아볼 수 있습니다.

```bash
docker search --filter is-official=true --limit 3 nginx
```

```text
NAME      DESCRIPTION                STARS     OFFICIAL
nginx     Official build of Nginx.   21438     [OK]
```

`OFFICIAL`이 `[OK]`이면 공식 이미지입니다(별 수는 조회 시점마다 다름). 웹에서는 `hub.docker.com`의 이미지 페이지에 배지가 붙어 있습니다.

이미지를 받기 전에 확인할 것:

1. **공식 · 검증 표시**가 있는지, 이름 철자가 맞는지(`ngnix`처럼 비슷한 이름의 가짜 이미지가 있을 수 있습니다).
2. **최근에 업데이트**되었는지. 몇 년 동안 갱신이 없으면 알려진 취약점을 그대로 안고 있을 가능성이 큽니다.
3. **소스(Dockerfile)를 공개**하는지. 공식 이미지는 GitHub의 docker-library 저장소에 Dockerfile이 공개되어 있습니다.
4. **라이선스.** 이미지 안의 소프트웨어마다 라이선스가 있습니다. 회사에서 쓰거나 재배포할 때의 판단은 이 위키가 확정할 수 없으므로 담당 부서에 확인합니다.
5. 출처가 불분명한 이미지는 쓰지 않거나, 취약점 스캔([최소 이미지와 취약점 스캔](../part7-security/04-image-scanning))을 거칩니다.

### pull 속도 제한

Docker Hub는 일정 시간 동안 받을 수 있는 횟수에 **제한(rate limit)** 을 둡니다. 로그인하지 않은 사용자, 무료 계정, 유료 구독마다 한도가 다르고, 로그인하지 않으면 IP 주소 단위로 세기 때문에 회사처럼 여러 사람이 같은 IP를 쓰면 금방 한도에 닿을 수 있습니다. 한도를 넘으면 `toomanyrequests: You have reached your pull rate limit` 같은 오류가 납니다(이 위키 환경에서는 한도에 닿지 않아 직접 보지 못했습니다).

구체적인 한도 수치와 세는 방식은 여러 번 바뀌어 왔으므로 이 위키에서는 숫자를 적지 않습니다. **작성 시점에 Docker 공식 문서의 "Docker Hub usage and limits"(사용량과 제한) 페이지를 확인**합니다. 한도에 자주 닿는다면 다음을 검토합니다.

- `docker login`으로 로그인해서 받기(계정 단위로 셈)
- 이미 받은 이미지를 재사용하고 `latest` 대신 고정 태그를 써서 불필요한 pull 줄이기
- 회사 안에 미러 · 캐시 레지스트리(pull-through cache)를 두기
- CI에서는 레지스트리 캐시를 쓰기([GitHub Actions로 이미지 빌드 · 푸시](../part8-practice/04-github-actions))

## 자주 하는 실수

### 1. 없는 태그

```text
Error response from daemon: manifest for nginx:1.27-alpne not found: manifest unknown: manifest unknown
```

- **원인**: 태그 오타(`alpne`)이거나, 그 이미지에 그 태그가 없습니다. 태그를 생략했는데 그 이미지에 `latest`가 없을 때도 같은 오류가 납니다.
- **해결**: Docker Hub 이미지 페이지의 Tags 탭이나 "Supported tags" 목록에서 정확한 태그를 확인합니다. `docker buildx imagetools inspect <이미지:태그>`로 레지스트리에 있는지 받지 않고 확인할 수도 있습니다.

### 2. 저장소가 없거나 권한이 없음

```text
Error response from daemon: pull access denied for dw-b-nosuch/thing, repository does not exist or may require 'docker login': denied: requested access to the resource is denied
```

- **원인**: 저장소 이름이 틀렸거나, 비공개 저장소라 로그인이 필요합니다. Docker는 보안상 "없음"과 "권한 없음"을 구분해 주지 않습니다. 레지스트리 주소를 빼먹어 Docker Hub로 가 버린 경우(예: 사내 레지스트리 이미지인데 `hanbit/menu-api`만 씀)도 흔합니다.
- **해결**: 이름 철자와 레지스트리 주소를 확인합니다. 비공개 이미지라면 해당 레지스트리에 `docker login <레지스트리 주소>`로 로그인합니다(비밀번호 대신 액세스 토큰을 쓰고, 토큰을 스크립트에 하드코딩하지 않습니다).

### 3. 이미 지운 이름표를 또 지움

```text
Error response from daemon: No such image: dw-b-cafe-web:1.0
```

- **원인**: 그 이름표가 이미 없습니다(이미 `Untagged` 됨).
- **해결**: `docker image ls`로 남은 이름을 확인합니다. 같은 `IMAGE ID`에 다른 이름표가 남아 있으면 이미지 자체는 아직 디스크에 있습니다.

### 4. latest를 썼더니 서버마다 버전이 다름

- **원인**: 각 서버가 `latest`를 받은 시점이 달라 서로 다른 이미지를 가지고 있습니다. `docker run`은 PC에 같은 태그가 있으면 새로 받지 않습니다.
- **해결**: `docker image ls --digests`로 서버마다 다이제스트를 비교해 원인을 확인하고, 태그를 버전으로 고정하거나 다이제스트로 고정합니다. 꼭 최신으로 맞춰야 하면 `docker pull`을 먼저 한 뒤 컨테이너를 다시 만듭니다.

### 5. pull 속도 제한

```text
toomanyrequests: You have reached your pull rate limit.
```

- **원인**: Docker Hub의 pull 한도를 넘었습니다(이 메시지는 공식 문서 기준 예시이며 이 위키 환경에서는 재현하지 않았습니다. 실제 문구는 시점에 따라 조금 다를 수 있습니다).
- **해결**: 시간이 지나면 풀립니다. 자주 닿으면 로그인, 미러 레지스트리, 캐시 활용을 검토하고, 현재 한도는 공식 문서에서 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 전체 이름 쓰기

다음 이름을 Docker가 이해하는 전체 이름(레지스트리/네임스페이스/저장소:태그)으로 바꿔 쓰세요: `redis`, `redis:7-alpine`, `bitnami/redis:7.2`, `ghcr.io/hanbit/menu-api`.

::: details 정답 보기
- `redis` → `docker.io/library/redis:latest`
- `redis:7-alpine` → `docker.io/library/redis:7-alpine`
- `bitnami/redis:7.2` → `docker.io/bitnami/redis:7.2`
- `ghcr.io/hanbit/menu-api` → `ghcr.io/hanbit/menu-api:latest` (레지스트리는 `ghcr.io`, 태그 생략 시 `latest`)
:::

### 문제 2 ⭐ 다이제스트 찾기

PC에 있는 `alpine:3.20`의 다이제스트를 두 가지 명령으로 찾아보세요.

::: details 정답 보기
```bash
docker image ls alpine --digests
docker image inspect --format '{{json .RepoDigests}}' alpine:3.20
```

이 위키 환경에서는 `sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc`였습니다. 여러분이 받은 시점에 따라 다를 수 있습니다. `alpine:3.20` 태그에 새 패치가 나오면 다이제스트도 바뀝니다.
:::

### 문제 3 ⭐⭐ 내 PC와 레지스트리 비교

PC의 `alpine:3.20` 다이제스트와, 레지스트리에서 지금 `alpine:3.20` 태그가 가리키는 다이제스트를 비교하세요. 다르면 무슨 뜻인가요?

::: details 정답 보기
```bash
docker image ls alpine --digests
docker buildx imagetools inspect alpine:3.20
```

두 번째 명령 출력의 세 번째 줄 `Digest:`와 비교합니다. 이 위키 작성 시점에는 둘 다 `sha256:d9e853e8...`로 같았습니다. **다르다면** 내가 받은 뒤 태그가 새 이미지로 옮겨 갔다는 뜻입니다(보통 보안 패치). `docker pull alpine:3.20`을 하면 새 이미지를 받고, 예전 이미지는 이름표 없는 `<none>` 이미지로 남습니다.
:::

### 문제 4 ⭐⭐ 이름표 붙이고 떼기

`busybox:1.36-musl`에 `dw-b-tools:1.0`과 `dw-b-tools:stable` 두 이름표를 붙이고, 세 이름의 `IMAGE ID`가 같은지 확인한 뒤 내가 붙인 두 이름표만 떼세요. 원래 이미지가 남아 있는지도 확인합니다.

::: details 정답 보기
```bash
docker tag busybox:1.36-musl dw-b-tools:1.0
docker tag busybox:1.36-musl dw-b-tools:stable
docker image ls --filter reference='dw-b-tools'
docker image ls busybox
docker image rm dw-b-tools:1.0 dw-b-tools:stable
docker image ls busybox
```

세 이름 모두 같은 `IMAGE ID`(이 위키에서는 `31ff19244746`)입니다. `image rm`은 `Untagged:` 두 줄만 출력하고, `busybox:1.36-musl`은 그대로 남습니다.
:::

### 문제 5 ⭐⭐⭐ 태그 + 다이제스트로 고정해 실행하기

`busybox:1.36`을 **태그와 다이제스트를 함께 적은 형식**으로 실행해 `busybox | head -1`로 버전을 출력하세요. 그리고 이 형식을 Dockerfile의 `FROM`에 쓴다면 어떤 장단점이 있는지 설명하세요.

::: details 정답 보기
```bash
docker run --rm busybox:1.36@sha256:73aaf090f3d85aa34ee199857f03fa3a95c8ede2ffd4cc2cdb5b94e566b11662 sh -c 'busybox | head -1'
```

`BusyBox v1.36.1 (2023-05-18 22:34:17 UTC) multi-call binary.`이 나옵니다(다이제스트는 여러분 PC의 `docker image ls busybox --digests` 값으로 바꿉니다).

- 장점: 사람은 태그로 버전을 읽고, Docker는 다이제스트로 **완전히 같은 내용**을 받습니다. 언제 어디서 빌드해도 바탕 이미지가 같습니다.
- 단점: 태그에 보안 패치가 나와도 자동으로 받지 않습니다. 정기적으로 다이제스트를 갱신하는 절차(사람 또는 Renovate · Dependabot 같은 도구)가 필요합니다. 또 태그와 다이제스트가 서로 맞지 않게 적혀 있어도 Docker는 다이제스트만 따르므로, 갱신할 때 둘을 함께 고칩니다.
:::

## 확인 퀴즈

1. `nginx`라고만 쓰면 Docker는 어떤 전체 이름으로 이해하나요?
2. 태그와 다이제스트 중 "절대 다른 내용을 가리키지 않는" 것은?
3. `docker image rm`의 출력이 `Untagged:`만 있고 `Deleted:`가 없으면 무슨 뜻인가요?
4. 하나의 태그로 amd64와 arm64 PC에서 모두 실행되는 이유는?
5. Docker Hub에서 공식 이미지임을 확인하는 방법 두 가지는?

::: details 정답 보기
1. `docker.io/library/nginx:latest`입니다.
2. 다이제스트입니다. 내용에서 계산한 지문이라 내용이 바뀌면 값도 바뀝니다. 태그는 다른 이미지로 옮겨 붙일 수 있습니다.
3. 이름표만 떼었고, 같은 이미지에 다른 이름표가 남아 있어서 실제 레이어는 지워지지 않았다는 뜻입니다.
4. 태그가 여러 플랫폼용 이미지를 묶은 인덱스를 가리키고, `docker pull`이 내 PC의 플랫폼에 맞는 것을 골라 받기 때문입니다.
5. Docker Hub 페이지의 "Docker Official Image" 배지, `docker search --filter is-official=true`의 `[OK]` 표시. 네임스페이스 없이 `library/` 아래에 있는 것도 단서입니다.
:::

## 정리

- 이미지 이름은 `레지스트리/네임스페이스/저장소:태그`이고, 생략하면 `docker.io`, `library`, `latest`로 채워집니다.
- 태그는 옮겨 붙일 수 있는 이름표입니다. `latest`는 "최신"이 보장되지 않으며 운영에서는 쓰지 않습니다. 최소한 부 버전까지 고정합니다.
- 다이제스트(`@sha256:...`)는 내용의 지문이라 완전히 같은 이미지를 보장합니다. 대신 보안 패치를 받으려면 직접 갱신해야 합니다.
- 한 태그는 여러 플랫폼 이미지를 묶은 인덱스를 가리킬 수 있습니다.
- `docker tag`는 이름표만 더 붙이고, `docker image rm`은 이름표를 떼며 마지막 이름표가 떨어질 때 실제로 지웁니다.
- Docker Hub에서는 공식 · 검증 배지와 최근 업데이트를 확인하고, pull 한도는 공식 문서에서 현재 값을 확인합니다.

## 다음 단계

Part 1을 마쳤습니다. 이제 남이 만든 이미지를 받아 실행하고, 관찰하고, 포트 · 환경 변수 · 재시작 정책을 걸고, 정확한 버전으로 고정할 수 있습니다. 다음 파트에서는 **내 앱을 담은 이미지를 직접 만드는 법**을 배웁니다. Part 2의 [첫 Dockerfile: FROM · RUN · COPY · CMD](../part2-dockerfile/01-first-dockerfile)로 넘어갑니다.
