---
title: GitHub Actions로 이미지 빌드 · 푸시
---

# GitHub Actions로 이미지 빌드 · 푸시

<LessonMeta level="실전" :minutes="55" prev="nginx 리버스 프록시를 앱 두 개 앞에 두고 Compose로 묶어 하나의 주소로 서비스했습니다." />

## 이번에 배울 것

- CI(지속적 통합)에서 이미지를 만드는 이유와 전체 흐름
- GitHub Actions 워크플로 파일의 구조: `on` · `jobs` · `steps` · `permissions`
- Docker 공식 액션 네 개의 역할: `setup-buildx-action`, `login-action`, `metadata-action`, `build-push-action`
- GHCR(GitHub Container Registry)에 푸시하기 위한 권한 `packages: write`
- `metadata-action`으로 브랜치·semver·git sha 태그를 자동으로 만들기
- GitHub Actions 캐시(`type=gha`)로 빌드 빠르게 하기
- 풀 리퀘스트에서는 빌드만, `main`과 태그에서만 푸시하기
- 푸시 전에 Trivy로 스캔해 실패시키기

::: warning 이 레슨의 워크플로는 실행하지 않았습니다
이 위키 환경에서는 GitHub Actions를 실행하지 않았습니다. 워크플로 파일은 Docker와 GitHub의 공식 문서를 기준으로 작성했고, 액션 버전(`@v3`, `@v5`, `@v6` 등)은 작성 시점(2026-11)에 널리 쓰이는 메이저 버전입니다. 실제로 쓰기 전에 각 액션 저장소의 README에서 최신 메이저 버전과 입력값을 확인합니다. 실행 결과 화면은 싣지 않았습니다.
:::

## 먼저 알아 둘 것

- [Node.js 앱 컨테이너화](./01-node-app)에서 만든 Dockerfile. 이 레슨의 워크플로는 그 Dockerfile을 빌드합니다.
- [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)의 태그와 레지스트리 주소(`ghcr.io/소유자/이미지`).
- [BuildKit과 buildx](../part2-dockerfile/06-buildkit)의 캐시 내보내기와 멀티 플랫폼.
- [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)의 Trivy `--exit-code`.
- GitHub 저장소를 만들고 커밋·푸시해 본 경험이 있으면 좋습니다.

### 용어

| 용어 | 뜻 |
|---|---|
| CI | Continuous Integration. 코드를 올릴 때마다 자동으로 빌드·테스트하는 것 |
| 워크플로(workflow) | `.github/workflows/*.yml`에 적는 자동화 정의. 어떤 일이 생기면 무엇을 할지 |
| 이벤트(trigger) | 워크플로를 시작하는 일. `push`, `pull_request`, 태그 푸시 등 |
| 잡(job) / 스텝(step) | 잡은 한 대의 실행 머신(runner)에서 도는 작업 묶음, 스텝은 그 안의 한 단계 |
| 액션(action) | 남이 만들어 둔 재사용 스텝. `uses: 소유자/저장소@버전`으로 부름 |
| GHCR | GitHub Container Registry. `ghcr.io` 주소의 이미지 레지스트리 |
| `GITHUB_TOKEN` | 워크플로마다 GitHub이 자동으로 만들어 주는 짧은 수명의 토큰 |

## 비유로 이해하기

지금까지는 **주방장(개발자)이 직접** 도시락을 싸서(빌드) 창고(레지스트리)에 넣었습니다. 사람이 하면 어떤 날은 소스를 빼먹고, 어떤 날은 냉장고의 남은 재료(PC의 로컬 파일)가 섞여 들어갑니다.

GitHub Actions는 **본사의 자동 포장 라인**입니다. 레시피(소스)가 본사에 올라오면, 깨끗한 작업대(새 runner)에서, 정해진 순서(워크플로)대로 포장하고, 포장지에 날짜와 레시피 번호(태그: 버전, git sha)를 찍고, 검수(스캔)를 통과한 것만 창고에 넣습니다. 누가 언제 무엇을 넣었는지 기록도 남습니다.

## 개념 설명

### 전체 흐름

```mermaid
flowchart LR
  dev["개발자<br/>git push · 태그"] --> gh["GitHub 저장소"]
  gh -->|"이벤트"| runner["Actions runner<br/>깨끗한 Linux VM"]
  runner --> s1["checkout"]
  s1 --> s2["buildx 준비"]
  s2 --> s3["GHCR 로그인"]
  s3 --> s4["태그 계산<br/>metadata-action"]
  s4 --> s5["빌드 · 스캔 · 푸시<br/>build-push-action"]
  s5 --> reg["ghcr.io<br/>이미지 저장"]
  reg --> server["서버에서 pull"]
```

개발자가 코드를 푸시하면 GitHub이 runner(작업용 가상 머신)를 하나 빌려 워크플로를 실행합니다. runner는 소스를 받고(checkout), buildx를 준비하고, GHCR에 로그인하고, 이번 이미지에 붙일 태그를 계산하고, 빌드해서 푸시합니다. 서버는 그 이미지를 받아 배포합니다(다음 레슨).

### 저장소 구조

```text
hanbit-cafe-api/
├── .github/
│   └── workflows/
│       └── docker-publish.yml   ← 이 레슨에서 쓸 파일
├── .dockerignore
├── Dockerfile
├── package.json
├── package-lock.json
└── server.js
```

워크플로 파일은 반드시 `.github/workflows/` 폴더에 둡니다. 파일 이름은 자유입니다.

### 완성된 워크플로

먼저 전체를 보고, 아래에서 한 덩어리씩 설명합니다.

```yaml [.github/workflows/docker-publish.yml]
name: docker-publish

on:
  push:
    branches: [main]
    tags: ['v*.*.*']
  pull_request:
    branches: [main]

# 같은 브랜치에서 새 실행이 시작되면 이전 실행을 취소한다
concurrency:
  group: docker-${{ github.ref }}
  cancel-in-progress: true

env:
  REGISTRY: ghcr.io
  # ghcr.io/소유자/저장소 형태. 이미지 이름은 소문자여야 한다
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build:
    runs-on: ubuntu-latest
    # GITHUB_TOKEN에 줄 권한: 소스 읽기, 패키지(GHCR) 쓰기
    permissions:
      contents: read
      packages: write

    steps:
      - name: 소스 받기
        uses: actions/checkout@v4

      - name: buildx 준비
        uses: docker/setup-buildx-action@v3

      - name: GHCR 로그인
        # 풀 리퀘스트에서는 푸시하지 않으므로 로그인도 하지 않는다
        if: github.event_name != 'pull_request'
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: 태그와 라벨 계산
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=ref,event=pr
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=sha

      - name: 스캔용으로 먼저 빌드(로컬에만 적재)
        uses: docker/build-push-action@v6
        with:
          context: .
          load: true
          tags: scan-target:ci
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Trivy 스캔(HIGH 이상, 고친 버전 있는 것만 실패)
        run: |
          docker run --rm \
            -v /var/run/docker.sock:/var/run/docker.sock \
            aquasec/trivy:0.76.1 image --scanners vuln \
            --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 \
            scan-target:ci

      - name: 빌드하고 푸시
        uses: docker/build-push-action@v6
        with:
          context: .
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

::: tip 표현식 문법
위 파일에서 달러 기호와 중괄호 두 쌍으로 감싼 부분은 **GitHub Actions 표현식**입니다. 실행할 때 GitHub이 값으로 바꿉니다. 예를 들어 `github.repository`는 `소유자/저장소`로, `secrets.GITHUB_TOKEN`은 자동 발급 토큰으로 바뀝니다. 이 위키 본문에서는 표현식을 코드 블록 안에만 적습니다.
:::

### `on`: 언제 실행하나

```yaml
on:
  push:
    branches: [main]
    tags: ['v*.*.*']
  pull_request:
    branches: [main]
```

| 이벤트 | 예 | 하는 일 |
|---|---|---|
| `main` 브랜치에 push | 머지 | 빌드 → 스캔 → 푸시(태그 `main`, `sha-...`) |
| `v1.2.3` 같은 태그 push | 릴리스 | 빌드 → 스캔 → 푸시(태그 `1.2.3`, `1.2`, `sha-...`) |
| `main` 대상 풀 리퀘스트 | 리뷰 중 | 빌드 → 스캔만, **푸시 안 함** |

풀 리퀘스트에서도 빌드를 돌리는 이유는 "Dockerfile이 깨지지 않았는지, 새 의존성에 취약점이 없는지"를 머지 전에 알기 위해서입니다. 푸시를 하지 않는 이유는, 포크(fork)에서 온 풀 리퀘스트는 신뢰할 수 없는 코드이고, 그런 실행에는 GitHub이 쓰기 권한 토큰을 주지 않기 때문입니다.

### `permissions`: GITHUB_TOKEN의 권한

```yaml
    permissions:
      contents: read
      packages: write
```

GHCR에 푸시하려면 `GITHUB_TOKEN`에 **`packages: write`** 권한이 있어야 합니다. 이 블록이 없으면 저장소·조직 설정의 기본 권한이 적용되는데, 최근 기본값은 읽기 전용인 경우가 많아 푸시할 때 `denied: permission_denied` 같은 오류가 납니다. 반대로 필요 없는 권한(`contents: write` 등)은 주지 않습니다. 워크플로 안의 스텝(남이 만든 액션 포함)이 모두 이 토큰을 쓸 수 있기 때문입니다.

::: info GITHUB_TOKEN과 개인 토큰
GHCR은 `GITHUB_TOKEN`으로 로그인할 수 있어 별도 비밀값을 등록할 필요가 없습니다. Docker Hub나 사내 레지스트리처럼 다른 곳에 푸시하려면 저장소 설정의 Secrets에 토큰을 등록하고 `secrets.REGISTRY_TOKEN` 같은 이름으로 참조합니다. 토큰은 워크플로 파일에 직접 쓰지 않으며, 가능하면 푸시 권한만 있는 토큰을 만듭니다.
:::

### `setup-buildx-action`과 `login-action`

- `docker/setup-buildx-action`: runner에 BuildKit 빌더(docker-container 드라이버)를 만듭니다. GitHub Actions 캐시 내보내기(`type=gha`)와 멀티 플랫폼 빌드는 이 빌더가 있어야 합니다.
- `docker/login-action`: `docker login`을 대신 해 줍니다. `password`에 넘긴 토큰은 로그에 `***`로 가려집니다. 풀 리퀘스트에서는 `if:` 조건으로 건너뜁니다.

### `metadata-action`: 태그 자동 계산

태그를 손으로 정하면 실수가 생깁니다. `docker/metadata-action`은 이벤트에 따라 태그 목록을 계산해 다음 스텝에 넘겨 줍니다(`id: meta`로 이름을 붙이고, 뒤에서 `steps.meta.outputs.tags`로 받습니다).

```yaml
          tags: |
            type=ref,event=branch
            type=ref,event=pr
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=sha
```

공식 문서 기준으로 이벤트별로 만들어지는 태그는 다음과 같습니다(저장소가 `hanbit/cafe-api`라고 가정).

| 이벤트 | 만들어지는 태그 |
|---|---|
| `main`에 push(커밋 `a1b2c3d...`) | `ghcr.io/hanbit/cafe-api:main`, `ghcr.io/hanbit/cafe-api:sha-a1b2c3d` |
| 태그 `v1.4.2` push | `...:1.4.2`, `...:1.4`, `...:sha-a1b2c3d` (기본 설정이면 `latest`도) |
| 풀 리퀘스트 #15 | `...:pr-15` (푸시는 하지 않음) |

- `type=semver`는 `v1.4.2` 태그에서 `v`를 떼고 `1.4.2`, `1.4`를 만듭니다. `1.4`는 "1.4 계열의 최신 패치"를 가리키는 움직이는 태그입니다.
- `type=sha`는 커밋 해시 앞 7자리로 `sha-a1b2c3d`를 만듭니다. **절대 움직이지 않는 태그**라서 "이 이미지가 어떤 커밋으로 만들어졌는지" 추적하고 롤백할 때 씁니다.
- 라벨(`labels` 출력)에는 OCI 표준 라벨(`org.opencontainers.image.source`, `revision`, `created` 등)이 들어갑니다. GHCR은 `source` 라벨을 보고 이미지를 저장소에 연결합니다.

태그 전략은 [레지스트리와 서버 배포 흐름](./05-registry-deploy)에서 더 자세히 다룹니다.

### `build-push-action`: 빌드와 푸시

```yaml
      - name: 빌드하고 푸시
        uses: docker/build-push-action@v6
        with:
          context: .
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

| 입력 | 뜻 |
|---|---|
| `context` | 빌드 컨텍스트. `.`이면 checkout한 저장소 루트 |
| `push` | 푸시 여부. 풀 리퀘스트가 아닐 때만 참 |
| `tags`, `labels` | metadata-action이 계산한 값 |
| `cache-from` / `cache-to: type=gha` | 레이어 캐시를 GitHub Actions 캐시 저장소에 저장·재사용. `mode=max`는 중간 스테이지 레이어까지 저장 |
| `platforms` | (선택) `linux/amd64,linux/arm64`처럼 여러 CPU용으로 빌드. QEMU 준비 액션(`docker/setup-qemu-action`)이 함께 필요 |
| `load` | 빌드 결과를 runner의 Docker에 적재(스캔 등 다음 스텝에서 쓰려고) |

runner는 매번 새 가상 머신이라 로컬 빌드 캐시가 없습니다. `type=gha` 캐시가 없으면 `npm ci`·Maven 의존성 받기가 매번 처음부터 돌아 빌드가 느려집니다.

### 스캔 후 푸시

```mermaid
sequenceDiagram
  participant R as runner
  participant B as BuildKit
  participant T as Trivy
  participant G as GHCR
  R->>B: 빌드(load) scan-target:ci
  B-->>R: 로컬 이미지
  R->>T: HIGH 이상 스캔
  alt 취약점 있음
    T-->>R: exit 1
    Note over R: 잡 실패, 푸시 안 함
  else 통과
    T-->>R: exit 0
    R->>B: 같은 내용으로 빌드(캐시) + 푸시
    B->>G: 이미지 업로드
  end
```

워크플로는 먼저 이미지를 runner 안에만 만들어(`load: true`) Trivy로 스캔합니다. 고친 버전이 있는 HIGH 이상 취약점이 있으면 `--exit-code 1`로 잡이 실패하고, 푸시 스텝까지 가지 않습니다. 통과하면 두 번째 빌드는 캐시를 그대로 써서 빠르게 끝나고 레지스트리로 푸시됩니다. "검사하지 않은 이미지는 레지스트리에 올라가지 않는다"는 규칙을 자동으로 지키는 구조입니다.

스캔 스텝은 [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)에서 쓴 것과 같은 `aquasec/trivy:0.76.1` 컨테이너 명령입니다. Aqua Security가 제공하는 Trivy 전용 액션도 있으니 팀 기준에 맞춰 고릅니다.

### 결과 확인과 사용

워크플로가 성공하면 저장소 화면 오른쪽의 Packages에 이미지가 보입니다. GHCR 패키지는 처음에 비공개(private)로 만들어집니다. 서버에서 받으려면 그 서버에서 `docker login ghcr.io`(읽기 권한 토큰)를 하거나, 패키지 설정에서 공개로 바꿉니다. 회사 코드라면 공개로 바꾸지 않습니다.

```bash
docker pull ghcr.io/hanbit/cafe-api:1.4.2
```

(가상 저장소 이름의 예시이며, 이 위키 환경에서는 GHCR에 푸시·풀하지 않았습니다.)

## 자주 하는 실수

### 1. `permissions`를 빼서 푸시 거부

```text
denied: permission_denied: write_package
```

(GHCR 푸시 권한이 없을 때 보고되는 형태의 예시입니다. 이 위키 환경에서는 실행하지 않았습니다.)

- **원인**: `GITHUB_TOKEN`에 `packages: write`가 없습니다.
- **해결**: 잡에 `permissions: packages: write`를 넣습니다. 조직 설정에서 Actions의 패키지 쓰기를 막아 두었다면 조직 관리자에게 확인합니다.

### 2. 이미지 이름에 대문자

```text
invalid reference format: repository name must be lowercase
```

- **원인**: 저장소 소유자나 이름에 대문자가 있으면 `github.repository` 값을 그대로 이미지 이름으로 쓸 때 문제가 됩니다. 이미지 이름은 소문자만 됩니다.
- **해결**: `metadata-action`은 이미지 이름을 소문자로 바꿔 주므로, 태그는 직접 조립하지 말고 `steps.meta.outputs.tags`를 씁니다. 직접 만들어야 하면 셸 스텝에서 소문자로 바꿔 환경 변수로 넘깁니다.

### 3. 매번 빌드가 처음부터 돔

- **원인**: runner는 매번 새 머신이라 로컬 캐시가 없습니다. `cache-from`/`cache-to`를 설정하지 않았거나, `setup-buildx-action` 없이 기본 `docker` 드라이버로 빌드해 `type=gha` 캐시를 내보내지 못했습니다.
- **해결**: `setup-buildx-action`을 넣고 `cache-from: type=gha`, `cache-to: type=gha,mode=max`를 설정합니다. Dockerfile의 레이어 순서(의존성 먼저)도 캐시 효율에 큰 영향을 줍니다.

### 4. 시크릿을 워크플로 파일이나 로그에 노출

```yaml
# 나쁜 예: 토큰을 파일에 직접 씀
password: ghp_example-only-not-a-real-token
```

- **원인**: 워크플로 파일은 저장소에 커밋되므로 저장소를 볼 수 있는 모든 사람이 봅니다.
- **해결**: Secrets에 등록하고 `secrets.이름`으로 참조합니다. `run:` 스텝에서 토큰을 `echo`하지 않습니다. GitHub은 등록된 시크릿 값을 로그에서 가려 주지만, 변형(base64 등)한 값까지 가려 주지는 않습니다.

### 5. `latest`만 푸시해 무엇이 배포됐는지 모름

- **원인**: 태그를 `latest` 하나만 쓰면 덮어쓰기 때문에, 서버에서 돌고 있는 이미지가 어떤 커밋인지, 어제 버전이 무엇이었는지 알 수 없습니다.
- **해결**: `type=sha`(불변)와 `type=semver`(릴리스) 태그를 함께 푸시하고, 서버 배포에는 불변 태그를 씁니다.

## 직접 해 보기

이 레슨의 문제는 워크플로 파일을 **읽고 쓰는** 연습입니다. 본인 GitHub 저장소에서 실행해 보는 것은 선택이며, 실행할 때는 저장소의 공개 범위와 조직 정책을 먼저 확인합니다.

### 문제 1 ⭐ 이벤트 읽기

다음 `on` 설정에서 워크플로가 실행되는 경우를 모두 적어 보세요.

```yaml
on:
  push:
    branches: [main, 'release/**']
    tags: ['v*']
  workflow_dispatch:
```

::: details 정답 보기

- `main` 브랜치에 push될 때
- `release/1.0`, `release/2026-12` 같은 `release/` 아래 브랜치에 push될 때
- `v`로 시작하는 태그(`v1.0.0`, `v2` 등)가 push될 때
- `workflow_dispatch`: GitHub 화면의 Actions 탭에서 사람이 "Run workflow" 버튼을 눌렀을 때

풀 리퀘스트에서는 실행되지 않습니다.
:::

### 문제 2 ⭐ 태그 예측

위 레슨의 `metadata-action` 설정(`branch`, `pr`, `semver` 두 개, `sha`)으로 저장소 `hanbit/cafe-api`에 태그 `v2.0.1`을 푸시했습니다(커밋 해시 `9f8e7d6...`). 만들어지는 태그를 예측해 보세요.

::: details 정답 보기

```text
ghcr.io/hanbit/cafe-api:2.0.1
ghcr.io/hanbit/cafe-api:2.0
ghcr.io/hanbit/cafe-api:sha-9f8e7d6
ghcr.io/hanbit/cafe-api:latest
```

`latest`는 metadata-action의 기본 설정(`flavor`의 `latest=auto`)에 따라 semver 태그 이벤트에서 함께 붙습니다. 붙이지 않으려면 `flavor: latest=false`를 줍니다. 정확한 동작은 metadata-action 문서를 기준으로 확인합니다.
:::

### 문제 3 ⭐⭐ 최소 권한으로 고치기

다음 잡 설정의 문제를 찾아 고쳐 보세요.

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    permissions: write-all
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: hanbit-bot
          password: example-only-token-value
```

::: details 정답 보기

1. `permissions: write-all`은 모든 권한을 줍니다. 필요한 것만 줍니다.
2. 비밀번호를 파일에 직접 썼습니다. GHCR은 `GITHUB_TOKEN`을 씁니다.

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
```

이미 커밋된 토큰 값이 진짜였다면 즉시 폐기하고 새로 발급합니다.
:::

### 문제 4 ⭐⭐ 멀티 플랫폼 추가

위 워크플로를 `linux/amd64`와 `linux/arm64` 두 플랫폼용 이미지를 만들도록 고쳐 보세요. 어떤 스텝을 추가하고 어떤 입력을 바꿔야 하나요?

::: details 정답 보기

buildx 준비 전에 QEMU(다른 CPU 명령어를 흉내 내는 에뮬레이터) 준비 스텝을 넣고, 푸시 스텝에 `platforms`를 줍니다.

```yaml
      - name: QEMU 준비
        uses: docker/setup-qemu-action@v3

      - name: buildx 준비
        uses: docker/setup-buildx-action@v3

      # ... 로그인, 메타데이터 ...

      - name: 빌드하고 푸시
        uses: docker/build-push-action@v6
        with:
          context: .
          platforms: linux/amd64,linux/arm64
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

여러 플랫폼 이미지는 `load: true`로 runner의 Docker에 한 번에 적재할 수 없으므로, 스캔 스텝은 amd64 하나만 `load`해서 스캔하는 식으로 나눕니다. QEMU 에뮬레이션은 느리므로 arm64 빌드 시간이 크게 늘 수 있습니다.
:::

### 문제 5 ⭐⭐⭐ Spring Boot 앱용으로 바꾸기

[Spring Boot 앱 컨테이너화](./02-spring-boot-app)의 Dockerfile이 저장소의 `api/` 폴더에 있다고 합니다. 위 워크플로에서 바꿔야 할 곳과, `api/` 폴더가 바뀔 때만 워크플로가 실행되게 하는 방법을 적어 보세요.

::: details 정답 보기

```yaml
on:
  push:
    branches: [main]
    tags: ['v*.*.*']
    paths:
      - 'api/**'
      - '.github/workflows/docker-publish.yml'
  pull_request:
    branches: [main]
    paths:
      - 'api/**'
```

빌드 스텝의 `context: .`를 `context: api`로 바꿉니다(Dockerfile이 `api/Dockerfile`에 있으면 그대로 찾습니다). `paths` 필터로 `api/` 아래나 워크플로 파일이 바뀔 때만 실행합니다. 단, 태그 push 이벤트에는 `paths` 필터가 적용되지 않는다는 점에 주의합니다(GitHub 문서 기준). Maven 빌드는 메모리를 많이 쓰지만 GitHub 호스팅 runner는 메모리가 넉넉한 편이라 보통 문제가 되지 않습니다.
:::

## 확인 퀴즈

1. GHCR에 푸시하려면 `GITHUB_TOKEN`에 어떤 권한이 필요한가요?
2. 풀 리퀘스트에서 빌드는 하되 푸시는 하지 않는 이유 두 가지는?
3. `metadata-action`의 `type=sha` 태그는 왜 롤백에 유용한가요?
4. `cache-from: type=gha`가 없으면 어떤 문제가 생기나요?
5. 스캔 스텝을 푸시 스텝보다 앞에 두는 이유는?

::: details 정답 보기

1. `packages: write`입니다(소스를 받으려면 `contents: read`도 필요합니다).
2. 리뷰 전의 코드로 만든 이미지가 레지스트리에 올라가지 않게 하려고, 그리고 포크에서 온 풀 리퀘스트처럼 신뢰할 수 없는 코드가 쓰기 권한 토큰을 쓰지 못하게 하려고입니다.
3. 커밋마다 다르고 덮어쓰지 않는 불변 태그라서, 어떤 커밋의 이미지인지 정확히 알 수 있고 그 태그로 다시 배포하면 그대로 돌아갈 수 있기 때문입니다.
4. runner가 매번 새 머신이라 이전 레이어 캐시가 없어, 의존성 설치를 포함한 모든 단계가 매번 처음부터 실행되어 느려집니다.
5. 취약점이 있는 이미지가 레지스트리에 올라가 서버로 배포되기 전에 막기 위해서입니다.
:::

## 정리

- 워크플로는 `.github/workflows/`에 두고, `on`으로 언제, `jobs.steps`로 무엇을 할지 적습니다. 이 위키에서는 실행하지 않고 공식 문서 기준으로 작성했습니다.
- Docker 공식 액션 네 개: `setup-buildx-action`(빌더), `login-action`(로그인), `metadata-action`(태그·라벨), `build-push-action`(빌드·푸시).
- GHCR 푸시는 `GITHUB_TOKEN` + `permissions: packages: write`. 다른 레지스트리 토큰은 Secrets에 두고 이름으로만 참조합니다.
- 태그는 `semver`(릴리스)와 `sha`(불변)를 함께 만들고, `type=gha` 캐시로 빌드 시간을 줄입니다.
- 풀 리퀘스트는 빌드·스캔만, `main`과 릴리스 태그에서만 스캔 통과 후 푸시합니다.

## 다음 단계

[레지스트리와 서버 배포 흐름](./05-registry-deploy)에서 로컬 레지스트리를 띄워 tag → push → pull을 직접 해 보고, 서버에서 새 버전 배포와 롤백을 실습합니다.
