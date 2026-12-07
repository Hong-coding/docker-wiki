---
title: 환경 변수 · .env 파일 · profiles · override
---

# 환경 변수 · .env 파일 · profiles · override

<LessonMeta level="중급" :minutes="45" prev="depends_on의 condition과 healthcheck(pg_isready)로 DB가 준비된 뒤에 앱을 띄우는 법을 배웠습니다." />

## 이번에 배울 것

- compose.yaml 안에서 변수 쓰기(치환, interpolation): `${VAR}`, `${VAR:-기본값}`, `${VAR:?오류 메시지}`
- **`.env` 파일과 `env_file:`의 차이** — 가장 흔한 혼동을 직접 실측으로 정리
- 값이 겹칠 때 무엇이 이기는지(우선순위)
- profiles로 "필요할 때만 뜨는 서비스" 만들기
- `compose.override.yaml` 자동 병합과 `-f` 여러 파일로 개발·운영 설정 나누기
- 비밀번호를 compose.yaml 밖으로 빼는 기본 방법

## 먼저 알아 둘 것

- `docker run -e KEY=값`, `--env-file`을 써 본 적이 있으면 좋습니다([포트 매핑과 환경 변수](../part1-container/04-ports-env)).
- `docker compose config`로 최종 설정을 보는 법([01 레슨](./01-why-compose))을 계속 씁니다.
- 실습 폴더: `C:\docker-practice\compose\05`(macOS·Linux `~/docker-practice/compose/05`)

## 비유로 이해하기

한빛 카페 체인의 **본사 매뉴얼**(compose.yaml)이 있습니다.

- 매뉴얼에 "오늘의 원두: `[지점 원두]`"처럼 **빈칸**이 있고, 각 지점이 빈칸을 채웁니다. 이것이 **치환**(`${VAR}`)입니다. 빈칸을 채우는 쪽지가 `.env`입니다. 쪽지는 **매뉴얼을 읽는 매니저(Compose)** 만 봅니다.
- 바리스타에게 직접 나눠 주는 **근무 안내문**은 `env_file:`과 `environment:`입니다. 이건 **바리스타(컨테이너)** 가 읽습니다.
- 지점장이 그날 아침 직접 "오늘은 이 원두"라고 말하면(셸 환경 변수) 쪽지보다 우선합니다.
- **profiles**는 "단체 손님 올 때만 출근하는 아르바이트생"입니다.
- **override 파일**은 본사 매뉴얼 위에 붙이는 "우리 지점 추가 규칙" 포스트잇입니다.

핵심은 **누가 읽는가**입니다. `.env`는 Compose가 읽고, `env_file`은 컨테이너가 받습니다.

## 개념 설명

### 두 종류의 "환경 변수"

Compose에서 "환경 변수"라는 말은 두 가지 다른 것을 가리킵니다.

```mermaid
flowchart LR
  shell["셸 환경 변수"] --> interp["① 치환<br/>compose.yaml의 ${VAR} 채우기"]
  dotenv[".env 파일"] --> interp
  interp --> final["최종 설정"]
  envfile["env_file: app.env"] --> cenv["② 컨테이너 환경 변수"]
  envkey["environment:"] --> cenv
  final --> cenv
  cenv --> ctr["컨테이너 안 env"]
```

1. **치환(interpolation)**: compose.yaml에 적힌 `${VAR}` 자리를 채우는 일입니다. 재료는 **셸 환경 변수와 `.env` 파일**입니다. Compose가 파일을 읽는 순간 끝나며, 컨테이너와는 직접 관계가 없습니다.
2. **컨테이너 환경 변수**: 컨테이너 안 프로그램이 `process.env`, `System.getenv()` 등으로 읽는 값입니다. 재료는 **`env_file:`과 `environment:`** 입니다.

`.env`의 값이 컨테이너로 들어가는 길은 **compose.yaml의 `environment:`에서 `${VAR}`로 참조했을 때뿐**입니다. 이걸 직접 확인합니다.

### 실측 준비

```text
C:\docker-practice\compose\05
├─ .env          ← Compose가 치환에 쓰는 파일(자동으로 읽음)
├─ app.env       ← env_file로 컨테이너에 넘기는 파일
└─ compose.yaml
```

```ini [.env]
GREETING=from-dotenv
SHOP=hanbit-cafe
```

```ini [app.env]
GREETING=from-env-file
ONLY_IN_ENV_FILE=yes
```

```yaml [compose.yaml]
name: dw-e-env
services:
  show:
    image: busybox:1.36
    # 컨테이너 안의 환경 변수 중 관심 있는 것만 출력
    command: ["sh", "-c", "env | grep -E 'GREETING|SHOP|ONLY|MODE' | sort"]
    env_file: app.env
    environment:
      GREETING_FROM_COMPOSE: ${GREETING}   # 치환: .env 또는 셸에서 채움
      MODE: ${MODE:-dev}                   # MODE가 없으면 dev
    mem_limit: 32m
```

### 실측 1: .env의 값은 컨테이너에 저절로 들어가지 않습니다

```bash
docker compose run --rm show
```

```text
GREETING=from-env-file
GREETING_FROM_COMPOSE=from-dotenv
MODE=dev
ONLY_IN_ENV_FILE=yes
```

하나씩 봅니다.

| 컨테이너 안 변수 | 값 | 어디서 왔나 |
|---|---|---|
| `GREETING` | `from-env-file` | `env_file: app.env` |
| `GREETING_FROM_COMPOSE` | `from-dotenv` | compose.yaml의 `${GREETING}`을 `.env`로 치환 |
| `MODE` | `dev` | `${MODE:-dev}`의 기본값 |
| `ONLY_IN_ENV_FILE` | `yes` | `app.env` |
| `SHOP` | **(없음)** | `.env`에만 있고 compose.yaml에서 참조하지 않았음 |

`.env`에 적은 `SHOP=hanbit-cafe`는 **컨테이너에 없습니다.** 그리고 `.env`의 `GREETING=from-dotenv`도 컨테이너의 `GREETING`이 되지 않았습니다. 컨테이너의 `GREETING`은 `app.env`에서 왔습니다.

"`.env`에 넣었는데 앱에서 안 보여요"는 대부분 이 때문입니다.

### 실측 2: 셸 환경 변수는 .env보다 우선합니다(치환에서)

셸에서 `GREETING`을 정하고 실행합니다.

::: code-group

```bash [bash]
GREETING=from-shell docker compose run --rm show
```

```powershell [PowerShell]
$env:GREETING = "from-shell"
docker compose run --rm show
Remove-Item Env:GREETING   # 실습 후 지웁니다
```

:::

```text
GREETING=from-env-file
GREETING_FROM_COMPOSE=from-shell
MODE=dev
ONLY_IN_ENV_FILE=yes
```

- `GREETING_FROM_COMPOSE`가 `from-shell`로 바뀌었습니다. **치환에서는 셸 > `.env`** 입니다.
- 컨테이너의 `GREETING`은 여전히 `from-env-file`입니다. 셸 변수는 치환에만 쓰였고, 컨테이너에 직접 들어가지 않았습니다.

`config`로 보면 치환이 끝난 최종 값이 보입니다.

```bash
GREETING=from-shell docker compose config
```

```text
...
    environment:
      GREETING: from-env-file
      GREETING_FROM_COMPOSE: from-shell
      MODE: dev
      ONLY_IN_ENV_FILE: "yes"
    image: busybox:1.36
...
```

`env_file`의 내용도 `environment` 안으로 합쳐져 보입니다. `yes`에 따옴표가 붙은 것은 YAML에서 `yes`가 참/거짓으로 읽히지 않도록 Compose가 문자열로 표시한 것입니다.

### 실측 3: environment는 env_file보다 우선합니다

`environment:`에 `GREETING: from-environment`를 추가하고 실행합니다.

```yaml [compose.yaml 일부]
    environment:
      GREETING_FROM_COMPOSE: ${GREETING}
      MODE: ${MODE:-dev}
      GREETING: from-environment
```

```text
GREETING=from-environment
GREETING_FROM_COMPOSE=from-dotenv
MODE=dev
ONLY_IN_ENV_FILE=yes
```

같은 이름이 `env_file`과 `environment`에 모두 있으면 **`environment`가 이깁니다.**

### 실측 4: run -e는 모든 것보다 우선합니다

```bash
docker compose run --rm -e GREETING=from-run-e show
```

```text
GREETING=from-run-e
GREETING_FROM_COMPOSE=from-dotenv
MODE=dev
ONLY_IN_ENV_FILE=yes
```

이 실측은 3번의 `GREETING: from-environment`를 넣기 전에 했습니다. 명령줄의 `-e`가 `env_file`을 이겼습니다(`environment`보다도 우선합니다).

### 우선순위 정리

```mermaid
flowchart TD
  subgraph a["① 치환 (${VAR} 채우기)"]
    a1["셸 환경 변수"] --> a2[".env 파일"] --> a3["${VAR:-기본값}의 기본값"]
  end
  subgraph b["② 컨테이너 환경 변수"]
    b1["run -e / exec -e"] --> b2["environment:"] --> b3["env_file:"] --> b4["이미지의 ENV"]
  end
```

위에 있을수록 우선합니다. ①과 ②는 **별개의 단계**입니다. ①이 먼저 끝나 compose.yaml이 완성되고, 그 결과로 ②가 정해집니다.

| 질문 | 답 |
|---|---|
| `.env`는 누가 읽나? | Compose(치환용). compose.yaml과 같은 폴더(프로젝트 폴더)에 있으면 자동으로 읽음 |
| `.env` 값이 컨테이너에 들어가나? | compose.yaml에서 `${VAR}`로 참조해야만 |
| `env_file:`은 누가 읽나? | 컨테이너에 넘길 값. 파일 전체가 그대로 들어감 |
| `env_file:` 값으로 `${VAR}`를 채울 수 있나? | 없음. 치환에는 쓰이지 않음 |
| 다른 `.env`를 쓰려면? | `docker compose --env-file .env.test up -d` |

::: tip 같은 파일을 둘 다로 쓰는 경우
`env_file: .env`처럼 `.env`를 `env_file`로도 지정하는 프로젝트가 많습니다. 그러면 `.env`가 치환에도 쓰이고 컨테이너에도 통째로 들어갑니다. 편하지만 "이 값이 어느 경로로 들어갔는지" 헷갈리기 쉬우므로, 처음에는 역할을 나눠 쓰는 것을 권합니다.
:::

### 치환 문법

| 문법 | 뜻 |
|---|---|
| `${VAR}` | 값. 없으면 빈 문자열 + 경고 |
| `${VAR:-기본값}` | 없거나 비어 있으면 기본값 |
| `${VAR-기본값}` | 없을 때만 기본값(빈 값은 그대로 둠) |
| `${VAR:?메시지}` | 없거나 비어 있으면 **오류로 멈춤** |
| `$$` | 달러 기호 자체(컨테이너 안 셸 변수에 쓸 때) |

값이 없는 변수를 쓰면 경고가 납니다. 포트를 `"${WEB_PORT}:80"`으로 적고 `WEB_PORT`를 정하지 않은 경우입니다.

```bash
docker compose config
```

```text
time="2026-12-01T11:48:03+09:00" level=warning msg="The \"WEB_PORT\" variable is not set. Defaulting to a blank string."
...
```

빈 문자열로 채우고 계속 진행하므로, 엉뚱한 설정으로 뜰 수 있습니다. **꼭 있어야 하는 값은 `:?`로 막습니다.**

```yaml
    environment:
      DB_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD를 .env에 넣으세요}
```

```text
Error while interpolating services.show.environment.DB_PASSWORD: required variable DB_PASSWORD is missing a value: DB_PASSWORD를 .env에 넣으세요
```

컨테이너를 만들기 전에 멈추므로, 비밀번호 없이 DB가 뜨는 사고를 막습니다.

### 비밀번호를 compose.yaml 밖으로

지금까지 예제에서 `POSTGRES_PASSWORD: example-only-password`를 compose.yaml에 직접 썼습니다. 실제 프로젝트에서는 이렇게 바꿉니다.

```yaml [compose.yaml]
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD를 .env에 넣으세요}
```

```ini [.env (git에 올리지 않음)]
DB_PASSWORD=example-only-password
```

```ini [.env.example (git에 올림)]
DB_PASSWORD=
```

```text [.gitignore]
.env
```

- `.env`는 `.gitignore`에 넣어 **git에 올리지 않습니다.**
- 대신 값을 비운 `.env.example`을 올려, 새 팀원이 복사해 채우게 합니다.
- 운영 환경의 비밀번호는 환경 변수 파일보다 더 안전한 방법(Docker secrets, 클라우드 비밀 저장소)을 씁니다. [시크릿 관리: 이미지에 넣지 않기](../part7-security/03-secrets)에서 다룹니다.

::: warning 환경 변수도 완벽히 숨겨지지는 않습니다
컨테이너 환경 변수는 `docker inspect`로 누구나 볼 수 있고, `docker compose config` 출력에도 그대로 나옵니다. config 출력을 메신저나 이슈에 붙일 때는 비밀번호를 가립니다.
:::

### profiles: 필요할 때만 뜨는 서비스

DB 관리 도구나 테스트 데이터 넣기처럼 **항상 필요하지는 않은 서비스**에 `profiles`를 붙입니다.

```yaml [compose.yaml]
name: dw-e-prof
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "${WEB_PORT}:80"
    mem_limit: 64m
  adminer:
    image: adminer:4
    ports:
      - "9350:8080"
    profiles: [tools]      # tools 프로필을 켤 때만
    mem_limit: 64m
  seed:
    image: busybox:1.36
    command: ["echo", "seed done"]
    profiles: [setup]      # setup 프로필을 켤 때만
    mem_limit: 32m
```

```bash
WEB_PORT=9349 docker compose config --services
```

```text
web
```

```bash
WEB_PORT=9349 docker compose --profile tools config --services
```

```text
web
adminer
```

- `profiles`가 없는 서비스(`web`)는 항상 켜집니다.
- `profiles`가 있는 서비스는 `--profile 이름`을 줄 때만 켜집니다. 여러 개는 `--profile tools --profile setup`.
- 환경 변수 `COMPOSE_PROFILES=tools`로도 켤 수 있습니다.
- **서비스 이름을 직접 지정하면** 프로필과 상관없이 실행됩니다.

```bash
docker compose run --rm seed
```

```text
seed done
```

```mermaid
flowchart LR
  up1["docker compose up -d"] --> w1["web"]
  up2["docker compose --profile tools up -d"] --> w2["web"]
  up2 --> ad["adminer"]
  run["docker compose run --rm seed"] --> sd["seed (이름 지정)"]
```

프로필 없이 올리면 `web`만, `--profile tools`를 주면 `web`과 `adminer`가 뜹니다. `seed`처럼 이름을 직접 부르면 프로필이 꺼져 있어도 실행됩니다.

::: info 내릴 때도 프로필을 줍니다
`--profile tools`로 올린 `adminer`는 프로필 없이 `docker compose down`을 하면 남아 있을 수 있습니다. 올릴 때와 같은 `--profile`을 붙여 내립니다.
:::

### compose.override.yaml: 자동으로 덧붙는 파일

Compose는 `compose.yaml`과 **같은 폴더에 `compose.override.yaml`이 있으면 자동으로 함께 읽어 합칩니다.** 옛 이름 `docker-compose.override.yml`도 됩니다.

```yaml [compose.override.yaml]
services:
  web:
    environment:
      MODE: dev
```

```bash
WEB_PORT=9349 docker compose config
```

```text
...
    environment:
      MODE: dev
...
```

`compose.yaml`에는 없던 `MODE: dev`가 붙었습니다. 보통 이렇게 씁니다.

| 파일 | 내용 | git |
|---|---|---|
| `compose.yaml` | 모든 환경에 공통인 기본 설정 | 올림 |
| `compose.override.yaml` | 개발용 추가(소스 바인드 마운트, 디버그 포트, 관리 도구) | 팀 방침에 따라 |
| `compose.prod.yaml` | 운영용 추가(재시작 정책, 리소스 한도) | 올림 |

### -f로 여러 파일 합치기

`-f`를 쓰면 **override 자동 읽기가 꺼지고**, 적은 파일만 적은 순서대로 합칩니다. 뒤 파일이 앞 파일을 덮어씁니다.

```yaml [compose.prod.yaml]
services:
  web:
    environment:
      MODE: prod
    restart: unless-stopped
```

```bash
WEB_PORT=9349 docker compose -f compose.yaml -f compose.prod.yaml config
```

```text
...
    environment:
      MODE: prod
--
    restart: unless-stopped
...
```

`compose.override.yaml`의 `MODE: dev`가 아니라 `compose.prod.yaml`의 `MODE: prod`가 들어갔습니다. `-f`로 파일을 지정했기 때문에 override 파일은 읽지 않았습니다.

```mermaid
flowchart LR
  subgraph auto["-f 없음"]
    b1["compose.yaml"] --> m1["합친 설정"]
    o1["compose.override.yaml"] --> m1
  end
  subgraph manual["-f 두 개"]
    b2["compose.yaml"] --> m2["합친 설정"]
    p2["compose.prod.yaml"] --> m2
  end
```

`-f`가 없으면 기본 파일 + override 파일, `-f`가 있으면 지정한 파일만 순서대로 합칩니다.

합치는 규칙은 대략 이렇습니다.

| 키 종류 | 합치는 방식 |
|---|---|
| 값 하나(`image`, `command`, `restart`) | 뒤 파일 값으로 바꿈 |
| 맵(`environment`, `labels`) | 키별로 합침, 같은 키는 뒤 파일이 이김 |
| `ports`, `expose` | 두 파일 값을 **합침**(덮어쓰지 않음) |
| `volumes` | 컨테이너 쪽 경로가 같으면 뒤 파일이 이김, 다르면 합침 |

`ports`가 합쳐진다는 점이 자주 함정이 됩니다. 운영 파일에서 개발용 포트를 "덮어써서 없애려" 해도 없어지지 않습니다. 그래서 개발 전용 포트는 기본 파일이 아니라 override 파일에 둡니다. 결과가 헷갈리면 항상 `config`로 확인합니다.

::: tip 파일을 매번 적기 귀찮다면
환경 변수 `COMPOSE_FILE`에 파일 목록을 적어 둘 수 있습니다. 구분자는 Windows가 `;`, macOS·Linux가 `:`입니다. 예: `COMPOSE_FILE=compose.yaml:compose.prod.yaml`. 이 값을 `.env`에 넣어 둘 수도 있습니다.
:::

## 자주 하는 실수

### 1. .env에 넣었는데 컨테이너에 없음

컨테이너에서 `env`를 쳐도 `.env`에 적은 `SHOP`이 보이지 않습니다(오류 메시지 없음).

- **원인**: `.env`는 compose.yaml 치환용입니다. 컨테이너에는 `environment:`에서 참조하거나 `env_file:`로 지정한 값만 들어갑니다.
- **해결**: `environment: SHOP: ${SHOP}`처럼 참조하거나 `env_file:`을 씁니다. `docker compose config`로 최종 environment를 확인합니다.

### 2. 변수 미설정 경고

```text
level=warning msg="The \"WEB_PORT\" variable is not set. Defaulting to a blank string."
```

- **원인**: `${WEB_PORT}`를 채울 값이 셸에도 `.env`에도 없습니다. 다른 폴더에서 명령을 쳐서 `.env`를 못 읽은 경우도 많습니다.
- **해결**: `.env`에 값을 넣거나 `${WEB_PORT:-9349}`처럼 기본값을 둡니다. 필수 값은 `:?`로 막습니다.

### 3. 필수 변수 누락

```text
Error while interpolating services.show.environment.DB_PASSWORD: required variable DB_PASSWORD is missing a value: DB_PASSWORD를 .env에 넣으세요
```

- **원인**: `:?`로 필수 지정한 변수가 없습니다. 의도한 동작입니다.
- **해결**: `.env.example`을 `.env`로 복사해 값을 채웁니다.

### 4. 셸에 남은 변수 때문에 .env가 안 먹음

`.env`를 고쳤는데 `config` 결과가 예전 값입니다(오류 없음).

- **원인**: 예전에 PowerShell에서 `$env:GREETING = ...`을 해 둔 것이 아직 남아 있습니다. 셸 변수가 `.env`보다 우선합니다.
- **해결**: PowerShell은 `Remove-Item Env:GREETING`, bash는 `unset GREETING`으로 지우거나 새 터미널을 엽니다.

## 직접 해 보기

### 문제 1 ⭐

`.env`에 `SHOP=hanbit-cafe`가 있습니다. 컨테이너 안에서 `SHOP_NAME`이라는 이름으로 이 값을 보려면 compose.yaml에 무엇을 적어야 하나요?

::: details 정답 보기

```yaml
    environment:
      SHOP_NAME: ${SHOP}
```
:::

### 문제 2 ⭐

`MODE: ${MODE:-dev}`에서 셸에 `MODE=prod`를 주고 실행하면 컨테이너의 `MODE`는 무엇인가요? 셸에도 `.env`에도 없으면요?

::: details 정답 보기
셸에 주면 `prod`, 아무 데도 없으면 기본값 `dev`입니다.
:::

### 문제 3 ⭐⭐

`env_file: app.env`의 `GREETING=from-env-file`과 `environment: GREETING: from-environment`가 같이 있으면 컨테이너의 값은? `docker compose run --rm -e GREETING=x show`로 실행하면요?

::: details 정답 보기
`from-environment`입니다(environment > env_file). `-e`를 주면 `x`입니다(run -e가 가장 우선).
:::

### 문제 4 ⭐⭐

`adminer`를 `tools` 프로필로 묶었습니다. `adminer`까지 함께 올리고, 다 쓴 뒤 함께 내리는 명령을 쓰세요(`WEB_PORT=9349`).

:::: details 정답 보기

::: code-group

```bash [bash]
WEB_PORT=9349 docker compose --profile tools up -d
WEB_PORT=9349 docker compose --profile tools down
```

```powershell [PowerShell]
$env:WEB_PORT = "9349"
docker compose --profile tools up -d
docker compose --profile tools down
```

:::

::::

### 문제 5 ⭐⭐⭐

개발에서는 `web`에 바인드 마운트 `./html:/usr/share/nginx/html:ro`를 쓰고, 운영에서는 쓰지 않으며 `restart: unless-stopped`를 주려 합니다. 파일을 어떻게 나누고 각각 어떤 명령으로 올리나요?

::: details 정답 보기
공통은 `compose.yaml`(이미지·포트), 개발 추가는 `compose.override.yaml`(바인드 마운트), 운영 추가는 `compose.prod.yaml`(restart)에 둡니다. 개발: `docker compose up -d`(override 자동 포함). 운영: `docker compose -f compose.yaml -f compose.prod.yaml up -d`(override 제외). 결과는 각각 `config`로 확인합니다.
:::

## 확인 퀴즈

1. `.env` 파일은 누가, 무엇에 쓰나요?
2. 치환에서 셸 환경 변수와 `.env` 중 무엇이 우선인가요?
3. `env_file`과 `environment`에 같은 키가 있으면 무엇이 이기나요?
4. `-f`를 쓰면 `compose.override.yaml`은 어떻게 되나요?
5. `${DB_PASSWORD:?...}`는 어떤 효과가 있나요?

::: details 정답 보기
1. Compose가 compose.yaml의 `${VAR}`를 채우는(치환) 데 씁니다. 컨테이너에 저절로 들어가지 않습니다.
2. 셸 환경 변수입니다.
3. `environment`입니다.
4. 자동으로 읽지 않습니다. 필요하면 `-f`로 직접 적어야 합니다.
5. 값이 없거나 비어 있으면 오류 메시지를 내고 실행을 멈춥니다.
:::

## 정리

- "환경 변수"는 두 단계입니다: ① compose.yaml 치환(셸 > `.env` > 기본값), ② 컨테이너 환경 변수(`run -e` > `environment` > `env_file` > 이미지 `ENV`).
- `.env`는 Compose가 읽고, `env_file`은 컨테이너가 받습니다. `.env` 값은 `${VAR}`로 참조해야만 컨테이너에 들어갑니다.
- 필수 값은 `${VAR:?메시지}`로 막고, 비밀번호는 `.env`(git 제외)로 뺍니다.
- profiles로 관리 도구·초기화 작업을 필요할 때만 띄웁니다.
- `compose.override.yaml`은 자동 병합, `-f`는 지정한 파일만 순서대로 병합합니다. 헷갈리면 `config`.

## 다음 단계

지금까지 배운 것을 모두 합쳐 실제 개발 환경을 만듭니다. [실습: 웹 + DB + 관리 도구 개발 환경 만들기](./06-dev-environment)로 갑니다.
