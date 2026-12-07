---
title: 레지스트리와 서버 배포 흐름
---

# 레지스트리와 서버 배포 흐름

<LessonMeta level="실전" :minutes="50" prev="GitHub Actions 워크플로로 이미지를 빌드·스캔하고 metadata-action이 만든 태그로 GHCR에 푸시하는 구성을 작성했습니다." />

## 이번에 배울 것

- 레지스트리(registry)·저장소(repository)·태그의 관계 다시 보기
- `registry:2`로 **내 PC에 개인 레지스트리** 띄우기
- `docker tag` → `docker push` → `docker pull` 전체 흐름과 레이어 재사용
- 레지스트리 HTTP API(`/v2/_catalog`, `tags/list`)로 무엇이 올라가 있는지 보기
- 태그 전략: semver · git sha · 움직이는 태그(`latest`, `1.4`) · 다이제스트 고정
- 서버 배포 흐름: `docker compose pull` → `docker compose up -d`
- 문제가 생겼을 때 이전 태그로 **롤백**하기
- 운영 레지스트리에 필요한 것(TLS, 인증, 저장소 정리)

::: info 외부 레지스트리에는 푸시하지 않았습니다
이 레슨은 내 PC에 띄운 로컬 레지스트리(`localhost:9370`)로만 실습합니다. Docker Hub·GHCR 같은 외부 레지스트리에 로그인하거나 푸시하지 않았습니다. 외부 레지스트리를 쓰는 방법은 주소와 로그인만 다를 뿐 같은 명령입니다.
:::

## 먼저 알아 둘 것

- [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)의 이미지 이름 구조.
- [Node.js 앱 컨테이너화](./01-node-app)에서 만든 `dw-f-node:1.0.0`. 이 이미지를 레지스트리에 올립니다.
- [환경 변수 · .env 파일](../part5-compose/05-env-profiles)의 변수 치환(`${VAR}`).
- [GitHub Actions로 이미지 빌드 · 푸시](./04-github-actions)의 태그 계산(semver, sha).
- 실습 폴더: `C:\docker-practice\practice\deploy`(macOS·Linux `~/docker-practice/practice/deploy`).

### 이미지 이름 다시 보기

```text
localhost:9370/dw-f/cafe-api:1.0.0
└──────┬─────┘ └─────┬─────┘ └─┬─┘
   레지스트리     저장소 이름    태그
```

- **레지스트리**: 이미지를 보관하는 서버. 생략하면 Docker Hub(`docker.io`).
- **저장소(repository)**: 한 이미지의 여러 버전을 모은 곳. `dw-f/cafe-api`처럼 슬래시로 나눌 수 있습니다.
- **태그**: 저장소 안의 한 버전을 가리키는 **이름표**. 다른 이미지로 옮겨 붙일 수 있습니다.
- **다이제스트**: `sha256:...` 형태의 이미지 내용 해시. 내용이 같으면 같고, 절대 바뀌지 않습니다.

## 비유로 이해하기

레지스트리는 **물류 창고**, 저장소는 **창고 안의 선반**, 태그는 **선반 칸에 붙인 이름표**, 다이제스트는 **상자마다 찍힌 고유 바코드**입니다.

- `docker tag`는 상자에 이름표를 하나 더 붙이는 일입니다. 상자(이미지)를 복사하지 않습니다.
- `docker push`는 상자를 창고로 보내는 일입니다. 창고에 이미 있는 부품(레이어)은 다시 보내지 않습니다.
- 서버의 `docker pull`은 창고에서 이름표로 상자를 찾아오는 일입니다.
- `latest` 같은 이름표는 매번 새 상자로 옮겨 붙습니다. "어제 받은 latest"와 "오늘 받은 latest"가 다른 상자일 수 있습니다. 바코드(다이제스트)나 버전 이름표(`1.0.0`, `sha-3f9c2e1`)는 그렇지 않습니다.
- 롤백은 "어제 쓰던 이름표의 상자를 다시 가져오는 일"입니다. 이름표를 덮어썼다면 어제 상자를 찾을 수 없습니다.

## 개념 설명

### 전체 흐름

```mermaid
flowchart LR
  dev["빌드 머신 · CI<br/>docker build"] -->|"docker tag"| tagged["localhost:9370/dw-f/cafe-api:1.1.0"]
  tagged -->|"docker push"| reg[("레지스트리<br/>registry:2")]
  reg -->|"docker compose pull"| server["운영 서버"]
  server -->|"docker compose up -d"| run["새 버전 컨테이너"]
  run -.->|"문제 발생"| rb["APP_TAG=1.0.0<br/>up -d 로 롤백"]
  rb -.-> server
```

빌드 머신(또는 CI)이 이미지를 만들어 레지스트리 주소가 들어간 이름으로 태그를 붙이고 푸시합니다. 운영 서버는 그 이미지를 받아(`pull`) 컨테이너를 새로 만듭니다(`up -d`). 문제가 생기면 이전 태그로 바꿔 다시 `up -d` 합니다. 서버에서는 **빌드하지 않습니다.** 빌드한 그 이미지를 그대로 받아 돌리는 것이 "개발·검증한 것과 운영이 같다"를 보장합니다.

### 1단계: 로컬 레지스트리 띄우기

Docker가 공식으로 제공하는 레지스트리 서버 이미지 `registry:2`를 띄웁니다. 데이터는 볼륨에 저장합니다.

```bash
docker volume create dw-f-registry-data
docker run -d --name dw-f-registry --memory 256m -p 127.0.0.1:9370:5000 -v dw-f-registry-data:/var/lib/registry --restart unless-stopped registry:2
```

```text
dw-f-registry-data
9a18f68cdd0740ac51393d67409888415d0b701867615000ce78bb5cfaa4f570
```

- 레지스트리는 컨테이너 안의 5000번 포트에서 듣고, 호스트의 9370으로 연결했습니다. `127.0.0.1`에만 열어 이 PC에서만 접근하게 했습니다.
- 이미지 데이터는 `/var/lib/registry`에 저장되므로 볼륨을 붙여 컨테이너를 다시 만들어도 남게 했습니다.

레지스트리는 HTTP API로 동작합니다. 살아 있는지와 저장소 목록을 확인합니다.

```bash
curl -s localhost:9370/v2/
curl -s localhost:9370/v2/_catalog
```

```text
{}
{"repositories":[]}
```

`/v2/`가 `{}`를 돌려주면 레지스트리 API v2가 동작하는 것입니다. 아직 저장소가 없습니다.

::: tip 왜 HTTP인데 푸시가 되나요?
Docker는 기본적으로 레지스트리와 HTTPS로만 통신합니다. 예외로 `localhost`(`127.0.0.0/8`)의 레지스트리는 HTTP를 허용합니다. 그래서 이 실습은 별도 설정 없이 됩니다. 다른 서버의 레지스트리를 HTTP로 쓰려면 엔진 설정 `insecure-registries`에 등록해야 하는데, 이는 보안상 권하지 않습니다. 운영 레지스트리는 TLS 인증서를 둡니다. 이 위키 환경에서는 엔진 설정을 바꾸지 않았습니다.
:::

### 2단계: tag와 push

레지스트리에 올리려면 이미지 이름이 **레지스트리 주소로 시작해야** 합니다. `docker tag`로 이름표를 하나 더 붙입니다.

```bash
docker tag dw-f-node:1.0.0 localhost:9370/dw-f/cafe-api:1.0.0
docker push localhost:9370/dw-f/cafe-api:1.0.0
```

```text
The push refers to repository [localhost:9370/dw-f/cafe-api]
6aa85c22e5b6: Preparing
25fda0280051: Preparing
...
7382ab1e57b0: Pushed
6aa85c22e5b6: Pushed
f06a70e4735f: Pushed
25fda0280051: Pushed
acb510a1dd0f: Pushed
75f1d9657d88: Pushed
313a78c90b21: Pushed
1.0.0: digest: sha256:398201ce21e9d76e47ee936b02ea16e755f28f01fcef6f9dcc2c3587819f7585 size: 1782
```

(일부 진행 줄을 줄였습니다. 레이어 ID와 다이제스트는 빌드할 때마다 다릅니다.)

- 레이어 7개가 하나씩 올라갔습니다(`Pushed`).
- 마지막 줄의 `digest`가 이 이미지의 다이제스트입니다. 나중에 정확히 이 이미지를 가리킬 때 씁니다.

```bash
curl -s localhost:9370/v2/_catalog
curl -s localhost:9370/v2/dw-f/cafe-api/tags/list
```

```text
{"repositories":["dw-f/cafe-api"]}
{"name":"dw-f/cafe-api","tags":["1.0.0"]}
```

### 3단계: 새 버전 올리기와 레이어 재사용

메뉴에 바닐라라테를 추가한 새 버전을 만들었다고 합시다(`server.js`의 메뉴 배열에 한 줄 추가). 이번에는 빌드할 때부터 레지스트리 이름으로 태그를 붙이고, git 커밋 해시 태그도 함께 붙입니다.

```bash
docker build -t localhost:9370/dw-f/cafe-api:1.1.0 .
docker tag localhost:9370/dw-f/cafe-api:1.1.0 localhost:9370/dw-f/cafe-api:sha-3f9c2e1
docker push localhost:9370/dw-f/cafe-api:1.1.0
```

```text
The push refers to repository [localhost:9370/dw-f/cafe-api]
...
7382ab1e57b0: Layer already exists
25fda0280051: Layer already exists
313a78c90b21: Layer already exists
acb510a1dd0f: Layer already exists
f06a70e4735f: Layer already exists
75f1d9657d88: Layer already exists
7dcc2bc0c71f: Pushed
1.1.0: digest: sha256:4626123ec028657108d5b1a081258501ba34bba494f817abbdfa15795c0caf0e size: 1782
```

`sha-3f9c2e1`은 이 위키에서 예로 든 커밋 해시입니다(실제로는 `git rev-parse --short HEAD`의 값). 레이어 7개 중 **6개는 `Layer already exists`** 이고, `server.js`가 들어 있는 레이어 하나만 새로 올라갔습니다. 베이스 이미지와 `node_modules` 레이어는 1.0.0과 같기 때문입니다. [Node.js 앱](./01-node-app)에서 의존성을 소스보다 먼저 복사한 효과가 여기서도 나타납니다.

```bash
docker push localhost:9370/dw-f/cafe-api:sha-3f9c2e1
curl -s localhost:9370/v2/dw-f/cafe-api/tags/list
```

```text
...
sha-3f9c2e1: digest: sha256:4626123ec028657108d5b1a081258501ba34bba494f817abbdfa15795c0caf0e size: 1782
{"name":"dw-f/cafe-api","tags":["1.1.0","1.0.0","sha-3f9c2e1"]}
```

`1.1.0`과 `sha-3f9c2e1`의 다이제스트가 같습니다. **같은 이미지에 이름표가 두 개** 붙은 것입니다. 두 번째 푸시는 레이어를 하나도 다시 보내지 않았습니다.

```mermaid
flowchart TB
  subgraph reg["레지스트리 저장소 dw-f/cafe-api"]
    t1["태그 1.0.0"] --> m1["매니페스트<br/>sha256:3982..."]
    t2["태그 1.1.0"] --> m2["매니페스트<br/>sha256:4626..."]
    t3["태그 sha-3f9c2e1"] --> m2
    m1 --> shared["공유 레이어 6개<br/>alpine · node · node_modules"]
    m2 --> shared
    m1 --> la["앱 레이어 v1.0.0"]
    m2 --> lb["앱 레이어 v1.1.0"]
  end
```

레지스트리 안에서 태그는 매니페스트(이미지를 이루는 레이어 목록)를 가리키는 이름표이고, 매니페스트의 해시가 다이제스트입니다. `1.1.0`과 `sha-3f9c2e1`은 같은 매니페스트를 가리킵니다. 두 버전의 매니페스트는 레이어 6개를 함께 쓰고, 앱 레이어만 다릅니다. 그래서 저장 공간과 전송량이 적게 듭니다.

### 4단계: pull로 받아 오기

이 PC의 레지스트리 이름표를 지우고 다시 받아 봅니다(실제로는 다른 서버에서 받는 상황입니다).

```bash
docker rmi localhost:9370/dw-f/cafe-api:1.0.0 localhost:9370/dw-f/cafe-api:1.1.0 localhost:9370/dw-f/cafe-api:sha-3f9c2e1
docker pull localhost:9370/dw-f/cafe-api:1.0.0
```

```text
Untagged: localhost:9370/dw-f/cafe-api:1.0.0
Untagged: localhost:9370/dw-f/cafe-api@sha256:398201ce21e9d76e47ee936b02ea16e755f28f01fcef6f9dcc2c3587819f7585
Untagged: localhost:9370/dw-f/cafe-api:1.1.0
...
Digest: sha256:398201ce21e9d76e47ee936b02ea16e755f28f01fcef6f9dcc2c3587819f7585
Status: Downloaded newer image for localhost:9370/dw-f/cafe-api:1.0.0
localhost:9370/dw-f/cafe-api:1.0.0
```

(일부 줄을 줄였습니다. `docker scout` 안내 문구도 나오는데 무시해도 됩니다.) `Untagged`는 이름표만 떼었다는 뜻입니다. 같은 이미지를 `dw-f-node:1.0.0`이라는 이름표가 아직 가리키고 있어 레이어는 지워지지 않았고, 그래서 pull이 금방 끝났습니다. 받은 이미지의 다이제스트가 푸시할 때와 **같다**는 것이 핵심입니다. 어느 서버에서 받든 같은 내용입니다.

### 5단계: 서버 배포 흐름

운영 서버에는 소스 없이 compose.yaml과 `.env`만 둡니다.

```yaml [compose.yaml]
name: dw-f-deploy
services:
  api:
    image: localhost:9370/dw-f/cafe-api:${APP_TAG:?APP_TAG를 지정하세요}
    ports:
      - "127.0.0.1:9371:3000"
    environment:
      APP_NAME: cafe-prod
    mem_limit: 256m
    restart: unless-stopped
```

```ini [.env]
APP_TAG=1.0.0
```

- `build:`가 없습니다. 서버는 이미지를 **받기만** 합니다.
- `${APP_TAG:?메시지}`는 `APP_TAG`가 비어 있으면 오류를 내고 멈추라는 뜻입니다. 실수로 태그 없이(`latest`로) 배포되는 것을 막습니다.
- 배포할 버전은 `.env`의 `APP_TAG` 한 줄로 정합니다.

`APP_TAG`가 없을 때의 동작부터 확인합니다(`.env`를 잠시 치운 상태).

```bash
docker compose config
```

```text
Error while interpolating services.api.image: required variable APP_TAG is missing a value: APP_TAG를 지정하세요
```

`.env`를 되돌리고 배포합니다.

```bash
docker compose pull
docker compose up -d
curl -s localhost:9371/menu
```

```text
 api Pulling 
 api Pulled 
 Container dw-f-deploy-api-1  Starting
 Container dw-f-deploy-api-1  Started
[{"id":1,"name":"아메리카노","price":3000},{"id":2,"name":"카페라테","price":3500}]
```

`pull`을 `up`과 따로 하는 이유는, 받는 데 시간이 걸려도 **기존 컨테이너는 계속 서비스하게** 하기 위해서입니다. 받기가 끝난 뒤 `up -d`는 컨테이너만 바꾸므로 중단 시간이 짧습니다. 받기에 실패하면 `up`을 하지 않으면 되니 기존 버전이 그대로 돕니다.

### 6단계: 새 버전 배포

`.env`를 `APP_TAG=1.1.0`으로 바꾸고 같은 두 명령을 실행합니다.

```bash
docker compose pull
docker compose up -d
curl -s localhost:9371/menu
docker compose images
```

```text
 7746b99766a3 Already exists 
 api Pulled 
 Container dw-f-deploy-api-1  Recreated
 Container dw-f-deploy-api-1  Starting
 Container dw-f-deploy-api-1  Started
[{"id":1,"name":"아메리카노","price":3000},{"id":2,"name":"카페라테","price":3500},{"id":3,"name":"바닐라라테","price":4000}]
CONTAINER           REPOSITORY                     TAG                 IMAGE ID            SIZE
dw-f-deploy-api-1   localhost:9370/dw-f/cafe-api   1.1.0               a5bf289dc540        170MB
```

(pull 출력 일부를 줄였습니다.) 이미 있는 레이어는 `Already exists`로 건너뛰고, Compose가 이미지가 바뀐 것을 알아채 컨테이너를 다시 만들었습니다(`Recreated`). 바닐라라테가 메뉴에 나타났습니다.

### 7단계: 롤백

1.1.0에 문제가 있다고 합시다. `.env`를 `APP_TAG=1.0.0`으로 되돌리고 `up -d`만 하면 됩니다. 1.0.0 이미지는 서버에 이미 있으므로 pull도 필요 없습니다.

```bash
docker compose up -d
curl -s localhost:9371/menu
```

```text
 Container dw-f-deploy-api-1  Starting
 Container dw-f-deploy-api-1  Started
[{"id":1,"name":"아메리카노","price":3000},{"id":2,"name":"카페라테","price":3500}]
```

이 위키 환경에서 롤백은 약 2.5초 걸렸습니다(bash `time`으로 측정). 빌드를 다시 할 필요가 없고, 이미지가 서버에 남아 있으면 네트워크도 필요 없습니다. 이것이 **태그를 덮어쓰지 않는 버전 태그**를 쓰는 이유입니다.

```mermaid
sequenceDiagram
  participant O as 운영자
  participant S as 서버(compose)
  participant R as 레지스트리
  O->>S: .env APP_TAG=1.1.0
  O->>S: docker compose pull
  S->>R: 1.1.0 요청
  R-->>S: 바뀐 레이어만 전송
  O->>S: docker compose up -d
  S->>S: 1.0.0 컨테이너 교체, 1.1.0 시작
  Note over O,S: 장애 발견
  O->>S: .env APP_TAG=1.0.0
  O->>S: docker compose up -d
  S->>S: 서버에 남은 1.0.0으로 즉시 교체
```

운영자는 `.env`의 태그를 바꾸고 `pull` → `up -d`로 배포합니다. 장애가 나면 태그를 이전 값으로 되돌리고 `up -d`만 하면, 서버에 남아 있는 이전 이미지로 바로 교체됩니다. 배포한 태그 기록(언제 어떤 `APP_TAG`였는지)을 남겨 두면 롤백할 곳을 바로 알 수 있습니다.

```bash
docker compose down
```

::: warning 단일 서버 배포의 한계
`up -d`로 컨테이너를 바꾸는 순간 몇 초간 응답하지 못합니다. 무중단이 필요하면 [nginx 리버스 프록시](./03-nginx-reverse-proxy) 뒤에 같은 앱을 두 개 두고 하나씩 바꾸거나, Swarm·Kubernetes의 롤링 업데이트를 씁니다([오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration)). 또 DB 스키마를 바꾸는 배포는 이미지 롤백만으로 되돌아가지 않으므로, 스키마 변경은 이전 버전과 호환되게 나눠서 배포합니다.
:::

### 태그 전략

| 태그 | 예 | 움직이나? | 쓰는 곳 |
|---|---|---|---|
| semver 정식 | `1.4.2` | 원칙상 안 움직임(덮어쓰지 않는 규칙 필요) | 릴리스, 운영 배포 |
| semver 부분 | `1.4`, `1` | 움직임(그 계열의 최신) | "1.4 계열 최신 패치를 쓰겠다"는 사용자 |
| git sha | `sha-3f9c2e1` | 안 움직임 | 어떤 커밋인지 추적, 스테이징 배포, 롤백 |
| 브랜치 | `main`, `develop` | 움직임 | 개발 서버 최신 |
| `latest` | `latest` | 움직임 | 로컬 시험용. **운영 배포에 쓰지 않음** |
| 다이제스트 | `@sha256:3982...` | 절대 안 움직임 | 가장 엄격한 고정(보안 감사, 재현) |

다이제스트로 고정하는 방법입니다.

```bash
docker inspect --format '{{index .RepoDigests 0}}' localhost:9370/dw-f/cafe-api:1.0.0
```

```text
localhost:9370/dw-f/cafe-api@sha256:398201ce21e9d76e47ee936b02ea16e755f28f01fcef6f9dcc2c3587819f7585
```

compose.yaml의 `image:`에 이 값을 그대로 쓰면, 누가 레지스트리의 `1.0.0` 태그를 다른 이미지로 덮어써도 서버는 정확히 그 이미지만 받습니다. 태그와 다이제스트를 함께 쓸 수도 있습니다(`이름:1.0.0@sha256:...`, 이때는 다이제스트가 우선).

실무에서 많이 쓰는 조합은 다음과 같습니다.

1. CI가 모든 `main` 커밋을 `sha-xxxxxxx`와 `main` 태그로 푸시 → 개발·스테이징 서버는 `sha-` 태그로 배포.
2. 릴리스할 때 git 태그 `v1.4.2`를 만들면 CI가 `1.4.2`, `1.4` 태그로 푸시 → 운영 서버는 `1.4.2`로 배포.
3. 레지스트리에서 정식 버전 태그는 덮어쓰지 못하게 설정(태그 불변 기능을 제공하는 레지스트리가 많습니다).

### 운영 레지스트리에 필요한 것

이 실습의 `registry:2`는 학습용 최소 구성입니다. 운영에서는 다음이 필요합니다.

| 항목 | 이유 | 방법 |
|---|---|---|
| TLS | 이미지와 로그인 정보를 암호화 | 인증서를 붙이거나 앞에 리버스 프록시 |
| 인증 | 아무나 푸시·풀하지 못하게 | `registry:2`의 htpasswd 인증, 또는 토큰 인증 서버 |
| 저장소 정리 | 오래된 이미지가 디스크를 채움 | 태그 삭제 API + 가비지 컬렉션(`registry garbage-collect`). 삭제 기능은 기본 꺼짐 |
| 백업 | 레지스트리를 잃으면 롤백 불가 | 볼륨 백업 또는 S3 같은 오브젝트 스토리지 사용 |
| 취약점 스캔·서명 | 배포 전 검사, 위조 방지 | Harbor 같은 레지스트리 제품, 이미지 서명 도구 |

직접 운영하기 부담스러우면 GHCR, Docker Hub, 클라우드 레지스트리(AWS ECR, Azure ACR, Google Artifact Registry) 같은 관리형 서비스를 씁니다. 사내 레지스트리 정책(어디에 올려도 되는지)은 담당 부서에 확인합니다. 이 위키 환경에서는 TLS·인증 구성을 실습하지 않았습니다.

### 정리하기

실습 레지스트리와 이미지를 지웁니다.

::: danger 되돌릴 수 없는 정리
`docker rm -f`는 레지스트리 컨테이너를, `docker volume rm`은 레지스트리에 올린 모든 이미지 데이터를 지웁니다. `dw-f-`로 시작하는 실습 자원인지 확인하고 실행합니다.
:::

```bash
docker rm -f dw-f-registry
docker volume rm dw-f-registry-data
docker rmi localhost:9370/dw-f/cafe-api:1.0.0 localhost:9370/dw-f/cafe-api:1.1.0
```

## 자주 하는 실수

### 1. 레지스트리 주소 없이 push

```text
denied: requested access to the resource is denied
```

(형태 예시입니다. `docker push dw-f-node:1.0.0`처럼 주소 없이 푸시하면 Docker Hub의 `library/` 아래로 올리려다 거부됩니다. 이 위키 환경에서는 Docker Hub에 푸시를 시도하지 않았습니다.)

- **원인**: 이미지 이름에 레지스트리 주소가 없으면 Docker Hub로 갑니다.
- **해결**: `docker tag`로 `레지스트리주소/저장소:태그` 이름을 붙인 뒤 그 이름으로 푸시합니다.

### 2. 없는 태그를 pull

```text
Error response from daemon: manifest for localhost:9370/dw-f/cafe-api:9.9.9 not found: manifest unknown: manifest unknown
```

- **원인**: 그 태그가 레지스트리에 없습니다. 오타이거나 CI가 아직 푸시하지 않았습니다.
- **해결**: `curl -s 레지스트리/v2/저장소/tags/list`나 레지스트리 웹 화면에서 태그 목록을 확인합니다.

### 3. 다른 서버의 HTTP 레지스트리에 푸시

```text
http: server gave HTTP response to HTTPS client
```

(형태 예시입니다. `localhost`가 아닌 주소의 HTTP 레지스트리를 쓸 때 나는 오류입니다.)

- **원인**: Docker는 `localhost` 외의 레지스트리와 HTTPS로만 통신합니다.
- **해결**: 레지스트리에 TLS 인증서를 둡니다. `insecure-registries` 설정은 시험 환경에서만, 그 위험을 이해하고 씁니다.

### 4. 태그 변수 없이 배포되어 엉뚱한 버전이 뜸

```text
Error while interpolating services.api.image: required variable APP_TAG is missing a value: APP_TAG를 지정하세요
```

- **원인**: `.env`를 빠뜨렸습니다. `${APP_TAG}`만 썼다면 빈 값으로 치환되어 잘못된 이름(태그 없음 → `latest`)으로 받으려 했을 것입니다.
- **해결**: `${APP_TAG:?메시지}`로 필수 변수를 표시해 이렇게 일찍 실패하게 합니다.

### 5. `latest`로 배포해 롤백할 곳이 없음

- **원인**: 매 배포가 `latest`를 덮어써, 어제 버전이 무엇인지, 그 이미지가 어디 있는지 모릅니다.
- **해결**: 버전 태그 또는 sha 태그로 배포하고, 배포 기록(날짜, 태그, 다이제스트)을 남깁니다.

## 직접 해 보기

### 문제 1 ⭐ 태그 목록 보기

레지스트리를 띄우고 `dw-f-node:1.0.0`을 `localhost:9370/dw-f/hello:0.1.0`과 `localhost:9370/dw-f/hello:0.1`로 푸시한 뒤, 레지스트리 API로 태그 목록을 확인해 보세요.

::: details 정답 보기

```bash
docker tag dw-f-node:1.0.0 localhost:9370/dw-f/hello:0.1.0
docker tag dw-f-node:1.0.0 localhost:9370/dw-f/hello:0.1
docker push localhost:9370/dw-f/hello:0.1.0
docker push localhost:9370/dw-f/hello:0.1
curl -s localhost:9370/v2/dw-f/hello/tags/list
```

`{"name":"dw-f/hello","tags":["0.1","0.1.0"]}`처럼 나옵니다(순서는 다를 수 있음). 두 번째 푸시는 레이어가 모두 `Layer already exists`입니다. 다 쓰면 `docker rmi`로 두 이름표를 지웁니다.
:::

### 문제 2 ⭐ 다이제스트 비교

`localhost:9370/dw-f/cafe-api:1.1.0`과 `:sha-3f9c2e1`의 다이제스트가 같은지 확인하는 방법을 두 가지 써 보세요.

::: details 정답 보기

1. 푸시 출력의 `digest:` 줄을 비교합니다.
2. 받은 뒤 `docker inspect`로 비교합니다.

```bash
docker pull localhost:9370/dw-f/cafe-api:1.1.0
docker pull localhost:9370/dw-f/cafe-api:sha-3f9c2e1
docker images --digests --filter reference='localhost:9370/dw-f/cafe-api'
```

`DIGEST` 열이 같으면 같은 이미지입니다.
:::

### 문제 3 ⭐⭐ 다이제스트로 배포

compose.yaml이 태그 대신 다이제스트로 이미지를 고정하도록 바꿔 보세요. `APP_TAG` 대신 `APP_DIGEST` 변수를 씁니다.

::: details 정답 보기

```yaml [compose.yaml]
name: dw-f-deploy
services:
  api:
    image: localhost:9370/dw-f/cafe-api@${APP_DIGEST:?APP_DIGEST를 지정하세요}
    ports:
      - "127.0.0.1:9371:3000"
    mem_limit: 256m
```

```ini [.env]
APP_DIGEST=sha256:398201ce21e9d76e47ee936b02ea16e755f28f01fcef6f9dcc2c3587819f7585
```

누가 레지스트리의 태그를 덮어써도 서버는 정확히 이 이미지만 받습니다. 대신 사람이 읽기 어려우므로 배포 기록에 태그와 다이제스트를 함께 남깁니다.
:::

### 문제 4 ⭐⭐ 배포 스크립트

서버에서 `./deploy.sh 1.1.0`처럼 실행하면 `.env`의 태그를 바꾸고, pull에 성공했을 때만 `up -d`를 하고, 마지막에 배포 기록을 `deploy.log`에 남기는 bash 스크립트를 써 보세요.

::: details 정답 보기

```bash [deploy.sh]
#!/usr/bin/env bash
# 사용법: ./deploy.sh 1.1.0
set -euo pipefail

TAG="${1:?배포할 태그를 지정하세요}"
PREV="$(grep '^APP_TAG=' .env | cut -d= -f2 || true)"

echo "APP_TAG=${TAG}" > .env

# 받기에 실패하면 set -e 때문에 여기서 멈추고 기존 컨테이너는 그대로 돈다
if ! docker compose pull; then
  echo "APP_TAG=${PREV}" > .env
  echo "pull 실패: ${TAG}, ${PREV} 유지" >&2
  exit 1
fi

docker compose up -d
echo "$(date '+%Y-%m-%d %H:%M:%S') ${PREV} -> ${TAG}" >> deploy.log
```

롤백은 `./deploy.sh 1.0.0`으로 같은 스크립트를 씁니다. `.env`에 다른 변수도 있다면 한 줄만 바꾸도록 `sed`를 씁니다. (이 스크립트는 형태를 보여 주는 정답이며, 이 위키 환경에서는 실행하지 않았습니다.)
:::

### 문제 5 ⭐⭐⭐ 배포 흐름 설계

GitHub Actions([04 레슨](./04-github-actions))로 GHCR에 이미지를 푸시하고, 운영 서버 한 대에 배포하는 전체 흐름을 단계별로 적어 보세요. 서버가 GHCR에서 받기 위해 필요한 것, 태그 선택, 롤백 방법을 포함합니다.

::: details 정답 보기

1. 개발자가 `main`에 머지 → CI가 빌드·스캔 후 `ghcr.io/소유자/cafe-api:sha-xxxxxxx`와 `:main` 푸시 → 스테이징 서버가 `sha-` 태그로 배포해 검증.
2. 릴리스할 때 git 태그 `v1.1.0` 푸시 → CI가 `:1.1.0`, `:1.1` 푸시.
3. 운영 서버에는 읽기 전용 권한의 토큰으로 한 번 `docker login ghcr.io`를 해 둡니다(토큰은 서버의 보안 저장소에 두고, 저장소에 커밋하지 않습니다).
4. 운영 서버에서 `.env`의 `APP_TAG=1.1.0` → `docker compose pull` → `docker compose up -d` → 헬스 체크 확인 → 배포 기록 남김.
5. 문제가 생기면 `.env`를 이전 태그(`1.0.0`)로 되돌리고 `docker compose up -d`.
6. 오래된 태그는 레지스트리 보존 정책으로 정리하되, 최근 몇 개 릴리스는 롤백용으로 남깁니다.

이 위키 환경에서는 GHCR와 원격 서버를 쓰지 않았으므로 흐름만 설계합니다.
:::

## 확인 퀴즈

1. `docker tag`는 이미지를 복사하나요?
2. 1.1.0을 푸시할 때 레이어 대부분이 `Layer already exists`였던 이유는?
3. 서버에서 `docker compose pull`과 `up -d`를 나눠 실행하는 이유는?
4. `${APP_TAG:?메시지}` 문법이 막아 주는 사고는?
5. 운영 배포에 `latest` 대신 버전·sha 태그나 다이제스트를 쓰는 이유는?

::: details 정답 보기

1. 아닙니다. 같은 이미지에 이름표를 하나 더 붙일 뿐입니다(이미지 ID가 같음).
2. 베이스 이미지와 `node_modules` 레이어가 1.0.0과 같아 레지스트리에 이미 있었고, 바뀐 앱 레이어 하나만 새로 보냈기 때문입니다.
3. 받는 동안에도 기존 컨테이너가 계속 서비스하게 하고, 받기가 실패하면 교체하지 않기 위해서입니다.
4. 태그 변수를 빠뜨려 빈 태그(사실상 `latest`)나 잘못된 이미지로 배포되는 사고를 일찍 실패시켜 막습니다.
5. `latest`는 덮어써져 무엇이 배포됐는지 알 수 없고 이전 버전으로 돌아갈 수 없습니다. 고정된 태그·다이제스트는 재현과 롤백이 가능합니다.
:::

## 정리

- 이미지 이름은 `레지스트리/저장소:태그`이고, 태그는 이름표, 다이제스트는 바뀌지 않는 내용 해시입니다.
- `registry:2`로 로컬 레지스트리를 띄워 tag → push → pull을 실습했고, 바뀐 레이어만 전송되는 것을 확인했습니다.
- 서버는 빌드하지 않고 compose.yaml + `.env`(`APP_TAG`)만으로 `pull` → `up -d` 배포, 태그를 되돌려 `up -d` 롤백합니다.
- 태그는 semver(릴리스)·sha(추적)·다이제스트(엄격 고정)를 쓰고, 운영에 `latest`를 쓰지 않습니다.
- 운영 레지스트리는 TLS·인증·정리·백업이 필요하고, 외부 레지스트리 푸시는 같은 명령에 주소와 로그인만 다릅니다.

## 다음 단계

실전 파트를 마쳤습니다. [Part 9 확장: 오케스트레이션](../part9-orchestration/)의 [오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration)에서 이 배포 흐름을 서버 여러 대로 넓힐 때 무엇이 필요한지 봅니다.
