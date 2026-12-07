---
title: '시크릿 관리: 이미지에 넣지 않기'
---

# 시크릿 관리: 이미지에 넣지 않기

<LessonMeta level="고급" :minutes="45" prev="USER·--cap-drop·--read-only·no-new-privileges로 실행 중인 컨테이너의 권한을 줄였습니다." />

## 이번에 배울 것

- 시크릿(secret, 비밀번호·API 키·인증서처럼 남에게 보이면 안 되는 값)이 **어디로 새는지**: `docker history`, `docker inspect`, 이미지 레이어
- `ARG`·`ENV`에 넣은 값이 실제로 남는 것을 직접 확인하기
- 빌드할 때 필요한 시크릿: BuildKit `RUN --mount=type=secret`과 `docker build --secret`
- 실행할 때 필요한 시크릿: `--env-file`의 장단점, Compose `secrets`(파일 기반)
- Swarm secrets와 외부 비밀값 보관소가 무엇을 더 해 주는지
- `.dockerignore`로 `.env`가 이미지에 들어가지 않게 막기

## 먼저 알아 둘 것

- [Dockerfile 명령어 자세히](../part2-dockerfile/02-instructions)의 `ARG`(빌드할 때만 쓰는 변수)와 `ENV`(이미지와 컨테이너에 남는 환경 변수).
- [레이어와 빌드 캐시, .dockerignore](../part2-dockerfile/04-layers-cache)의 레이어 개념.
- [BuildKit과 buildx](../part2-dockerfile/06-buildkit). BuildKit은 Docker Engine 23.0부터 기본 빌더이고, 이 위키 환경(Engine 25.0)에서도 기본입니다.
- [환경 변수 · .env 파일 · profiles · override](../part5-compose/05-env-profiles)의 `.env` 파일.
- 실습 폴더: `C:\docker-practice\security\secrets`(macOS·Linux `~/docker-practice/security/secrets`).

::: warning 이 레슨의 비밀값은 모두 가짜입니다
`example-only-password`, `example-only-api-key`는 설명용 예시 값입니다. 실제 비밀번호를 실습 파일에 넣지 않습니다. 그리고 진짜 시크릿을 담은 파일(`.env`, `*.key`, `db_password.txt`)은 **git에 올리지 않습니다**(`.gitignore`에 추가).
:::

## 비유로 이해하기

이미지는 **인쇄해서 여러 곳에 나눠 주는 매뉴얼**입니다. 레지스트리, 동료 PC, CI 서버, 운영 서버로 복사됩니다.

- 매뉴얼에 금고 비밀번호를 적어 두면(`ENV`), 매뉴얼을 받은 모든 사람이 비밀번호를 압니다.
- 3쪽에 적었다가 4쪽에 "3쪽 비밀번호는 무시하세요"라고 써도(뒤 레이어에서 `rm`), 3쪽은 그대로 남아 있습니다. 레이어는 덧붙이기만 됩니다.
- 올바른 방법은 매뉴얼에는 **"비밀번호는 금고 옆 봉투에서 꺼내 쓰세요"** 라고만 적고, 봉투(시크릿)는 **현장에서만** 건네는 것입니다. 빌드 현장에서 건네는 봉투가 `--secret`, 실행 현장에서 건네는 봉투가 Compose·Swarm `secrets`입니다.

## 개념 설명

### 시크릿이 새는 길

```mermaid
flowchart LR
  df["Dockerfile<br/>ARG · ENV · COPY"] --> img["이미지"]
  img --> hist["docker history<br/>빌드 명령 기록"]
  img --> insp["docker inspect<br/>Config.Env"]
  img --> layer["레이어 파일<br/>지워도 이전 레이어에 남음"]
  img --> reg["레지스트리 · CI · 운영 서버로 복사"]
  run["docker run -e · --env-file"] --> cinsp["docker inspect 컨테이너<br/>Config.Env"]
```

Dockerfile에 들어간 값은 이미지의 세 군데(빌드 기록, 설정의 환경 변수, 레이어 파일)에 남고, 이미지는 여러 곳으로 복사됩니다. 실행할 때 `-e`나 `--env-file`로 넘긴 값은 이미지에는 남지 않지만, 컨테이너 설정(`docker inspect`)에는 남습니다. 아래에서 하나씩 확인합니다.

### 나쁜 예: `ARG`와 `ENV`에 비밀값 넣기

실습 폴더에 일부러 잘못된 Dockerfile을 만듭니다.

```dockerfile [Dockerfile.bad]
FROM alpine:3.20
ARG DB_PASSWORD=example-only-password
ENV API_KEY=example-only-api-key
RUN echo "DB 접속 준비: ${DB_PASSWORD}" > /dev/null
CMD ["sh", "-c", "echo 앱 시작"]
```

```bash
docker build -f Dockerfile.bad -t dw-f-secret-bad:1.0 .
```

이제 이미지를 받은 사람이 할 수 있는 일을 해 봅니다. 먼저 빌드 기록입니다.

```bash
docker history --no-trunc --format '{{.CreatedBy}}' dw-f-secret-bad:1.0
```

```text
CMD ["sh" "-c" "echo 앱 시작"]
RUN |1 DB_PASSWORD=example-only-password /bin/sh -c echo "DB 접속 준비: ${DB_PASSWORD}" > /dev/null # buildkit
ENV API_KEY=example-only-api-key
ARG DB_PASSWORD=example-only-password
...
```

(뒤의 alpine 베이스 이미지 기록은 줄였습니다.)

- `ENV API_KEY=...` 줄에 키가 그대로 보입니다.
- `ARG`는 "빌드할 때만 쓰는 변수"인데도, 그 값을 쓴 `RUN` 줄에 `|1 DB_PASSWORD=example-only-password`로 **값이 기록됩니다.**

빌드할 때 `--build-arg`로 넘겨도 마찬가지입니다.

```bash
docker build -f Dockerfile.bad --build-arg DB_PASSWORD=passed-at-build -t dw-f-secret-bad:1.1 .
docker history --no-trunc --format '{{.CreatedBy}}' dw-f-secret-bad:1.1
```

```text
CMD ["sh" "-c" "echo 앱 시작"]
RUN |1 DB_PASSWORD=passed-at-build /bin/sh -c echo "DB 접속 준비: ${DB_PASSWORD}" > /dev/null # buildkit
...
```

명령줄에서 넘긴 값(`passed-at-build`)이 이미지에 박혔습니다. **`--build-arg`는 시크릿을 넘기는 방법이 아닙니다.**

다음은 이미지 설정입니다.

```bash
docker inspect --format '{{json .Config.Env}}' dw-f-secret-bad:1.0
```

```text
["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin","API_KEY=example-only-api-key"]
```

`ENV`는 이미지 설정에 저장되어, 이 이미지로 만든 모든 컨테이너에 그대로 들어갑니다.

::: danger 지워도 남는 레이어
`COPY secret.key /tmp/` 다음에 `RUN rm /tmp/secret.key`를 해도, 파일은 `COPY` 레이어에 그대로 있습니다. `docker save`로 이미지를 tar로 내보내 그 레이어를 풀면 파일을 꺼낼 수 있습니다. 한 번 이미지에 들어간 시크릿은 **이미지를 지우는 것으로 끝나지 않습니다.** 레지스트리와 받은 모든 곳에서 지워야 하고, 현실적으로는 **그 비밀번호·키를 즉시 바꾸는(폐기·재발급) 것**이 유일한 대책입니다.
:::

### 빌드할 때 필요한 시크릿: BuildKit `--secret`

비공개 패키지 저장소의 토큰처럼 **빌드하는 동안만** 필요한 시크릿이 있습니다. BuildKit의 시크릿 마운트는 그 `RUN` 한 줄이 실행되는 동안만 파일을 보여 주고, 레이어에는 남기지 않습니다.

시크릿 파일을 만듭니다(예시 값).

::: code-group

```bash [bash]
printf 'example-only-api-key' > api_key.txt
```

```powershell [PowerShell]
Set-Content -NoNewline -Encoding ascii api_key.txt 'example-only-api-key'
```

:::

```dockerfile [Dockerfile.good]
# syntax=docker/dockerfile:1
FROM alpine:3.20
# 빌드 중에만 /run/secrets/api_key 로 보이고, 레이어에는 남지 않는다
RUN --mount=type=secret,id=api_key \
    echo "키 길이: $(wc -c < /run/secrets/api_key)" && ls -l /run/secrets/
RUN ls /run/secrets/ 2>&1 || true
CMD ["sh", "-c", "echo 앱 시작"]
```

- 첫 줄 `# syntax=docker/dockerfile:1`은 최신 Dockerfile 문법(프런트엔드)을 쓰겠다는 선언입니다. `RUN --mount`는 Dockerfile 문법 1.2 이상에서 쓸 수 있고, 이 줄이 있으면 빌드할 때 문법 이미지를 받아 옵니다.
- `--mount=type=secret,id=api_key`: `api_key`라는 이름의 시크릿을 `/run/secrets/api_key` 파일로 붙입니다. `target=`으로 경로를 바꿀 수 있습니다.
- 예제에서는 키 값 대신 **길이만** 출력합니다. 빌드 로그에도 시크릿을 찍지 않습니다.

```bash
docker build --progress=plain --no-cache --secret id=api_key,src=api_key.txt -f Dockerfile.good -t dw-f-secret-good:1.0 .
```

```text
...
#8 0.233 키 길이: 20
#8 0.233 total 4
#8 0.233 -r--------    1 root     root            20 Dec  1 02:46 api_key
...
#9 0.368 ls: /run/secrets/: No such file or directory
...
```

(빌드 진행 출력 중 해당 줄만 남기고 줄였습니다.)

- 첫 번째 `RUN`에서는 시크릿 파일이 보입니다(소유자만 읽을 수 있는 `-r--------`).
- 바로 다음 `RUN`에서는 `/run/secrets/` 폴더 자체가 없습니다. 시크릿은 그 한 줄 동안만 있었습니다.

빌드 기록을 확인합니다.

```bash
docker history --no-trunc --format '{{.CreatedBy}}' dw-f-secret-good:1.0
```

```text
CMD ["sh" "-c" "echo 앱 시작"]
RUN /bin/sh -c ls /run/secrets/ 2>&1 || true # buildkit
RUN /bin/sh -c echo "키 길이: $(wc -c < /run/secrets/api_key)" && ls -l /run/secrets/ # buildkit
...
```

명령은 기록되지만 **값은 어디에도 없습니다.**

```mermaid
sequenceDiagram
  participant U as 개발자 PC
  participant B as BuildKit
  participant R as RUN 한 줄
  participant L as 이미지 레이어
  U->>B: docker build --secret id=api_key,src=api_key.txt
  B->>R: /run/secrets/api_key 임시로 붙이기
  R->>R: 토큰으로 비공개 패키지 받기
  R-->>B: 명령 끝
  B->>B: 시크릿 떼기
  B->>L: 결과 파일만 레이어로 저장
```

개발자가 `--secret`으로 넘긴 파일을 BuildKit이 그 `RUN` 한 줄에만 임시로 붙이고, 명령이 끝나면 떼어 낸 뒤 결과만 레이어로 저장합니다. 그래서 레이어와 빌드 기록에는 시크릿이 남지 않습니다.

::: tip 환경 변수에서 시크릿 받기
파일 대신 환경 변수에서 받을 수도 있습니다: `docker build --secret id=api_key,env=API_KEY .` CI에서 시크릿이 환경 변수로 주어질 때 편합니다. Compose 빌드에서는 `build.secrets`로 같은 일을 합니다. 단, `RUN` 안에서 그 값을 파일로 저장하거나 `echo`로 출력하면 레이어나 로그에 남으니, 쓰고 버리는 명령 안에서만 씁니다.
:::

### 실행할 때 필요한 시크릿 1: `--env-file`

DB 비밀번호처럼 **실행 중에** 필요한 시크릿은 이미지 밖에서 넣습니다. 가장 흔한 방법은 환경 변수 파일입니다.

```ini [.env.prod]
DB_USER=cafe
DB_PASSWORD=example-only-password
```

```bash
docker run --rm --env-file .env.prod alpine:3.20 sh -c 'echo user=$DB_USER'
```

```text
user=cafe
```

이미지에는 남지 않으니 `ENV`보다는 훨씬 낫습니다. 그러나 **컨테이너 설정에는 남습니다.**

```bash
docker run -d --name dw-f-envtest --env-file .env.prod alpine:3.20 sleep 60
docker inspect --format '{{json .Config.Env}}' dw-f-envtest
```

```text
["DB_USER=cafe","DB_PASSWORD=example-only-password","PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"]
```

```bash
docker rm -f dw-f-envtest
```

환경 변수 방식의 약점은 다음과 같습니다.

- `docker inspect` 권한이 있는 사람(= `docker` 명령을 쓸 수 있는 사람)은 모두 값을 봅니다.
- 컨테이너 안의 모든 자식 프로세스에 물려지고, `/proc/<PID>/environ`으로 읽을 수 있습니다.
- 오류가 났을 때 환경 변수 전체를 로그에 찍는 라이브러리가 있습니다.

그래도 단순하고 거의 모든 앱이 지원하므로 많이 씁니다. 쓴다면 `.env` 파일 권한을 좁히고(본인만 읽기), git에서 빼고, 로그에 환경 변수를 찍지 않게 합니다.

### 실행할 때 필요한 시크릿 2: Compose `secrets`

Compose의 `secrets`는 시크릿을 **환경 변수가 아니라 파일로** 넣어 줍니다. 앱은 `/run/secrets/<이름>` 파일을 읽습니다.

```yaml [compose.yaml]
name: dw-f-secrets
services:
  app:
    image: alpine:3.20
    command: ["sh", "-c", "ls -l /run/secrets/ && wc -c /run/secrets/db_password && env | grep -c PASSWORD"]
    secrets:
      - db_password
    mem_limit: 256m
secrets:
  db_password:
    file: ./db_password.txt
```

`db_password.txt`에는 `example-only-password` 한 줄을 넣습니다(예시 값). 맨 아래 최상위 `secrets:`가 "어떤 시크릿이 어디 있는지"를 정의하고, 서비스 안의 `secrets:`가 "이 서비스에 어떤 시크릿을 줄지"를 고릅니다.

```bash
docker compose up
```

```text
...
app-1  | total 0
app-1  | -rwxrwxrwx    1 root     root            21 Dec  1 02:46 db_password
app-1  | 21 /run/secrets/db_password
app-1  | 0
app-1 exited with code 1
```

- 시크릿이 `/run/secrets/db_password` 파일로 들어왔습니다(21바이트).
- `env | grep -c PASSWORD`가 `0`입니다. **환경 변수에는 없습니다.** (`grep`이 하나도 못 찾으면 종료 코드 1을 돌려주므로 `exited with code 1`이 나왔습니다. 오류가 아닙니다.)
- 권한이 `-rwxrwxrwx`로 보이는 것은 Windows 폴더의 파일을 바인드 마운트했기 때문입니다. Linux 서버에서는 호스트 파일 권한이 그대로 보이므로 `chmod 600`으로 좁혀 둡니다.

컨테이너 설정을 봅니다.

```bash
docker inspect --format '{{json .Config.Env}}' dw-f-secrets-app-1
docker inspect --format '{{range .Mounts}}{{.Type}} {{.Destination}}{{end}}' dw-f-secrets-app-1
```

```text
["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"]
bind /run/secrets/db_password
```

환경 변수에 비밀번호가 없고, 바인드 마운트 하나만 보입니다. 값은 `inspect`로 보이지 않습니다.

```bash
docker compose down
```

::: info 파일 기반 Compose secrets의 정체
위 출력처럼 Compose(Swarm이 아닌 단일 호스트)의 파일 기반 시크릿은 **호스트 파일을 읽기 전용 바인드 마운트한 것**입니다. 암호화되지 않고, 호스트에서 그 파일을 읽을 수 있는 사람은 값을 봅니다. 그래도 "환경 변수로 새지 않는다", "앱이 파일로 읽는 습관이 들어 Swarm·Kubernetes로 옮기기 쉽다"는 장점이 있습니다.
:::

공식 이미지 상당수(postgres, mysql, mariadb 등)는 `_FILE`로 끝나는 환경 변수를 지원합니다. 예를 들어 postgres는 `POSTGRES_PASSWORD_FILE=/run/secrets/db_password`처럼 **파일 경로**를 주면 그 파일에서 비밀번호를 읽습니다. 직접 만드는 앱도 같은 규칙(값 또는 `_FILE` 경로)을 지원하면 좋습니다.

```yaml [compose.yaml (postgres 예)]
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password
secrets:
  db_password:
    file: ./db_password.txt
```

### Swarm secrets와 외부 보관소

여러 서버에서 돌리는 환경에서는 시크릿을 파일로 서버마다 복사하는 것부터가 문제입니다.

| 방법 | 저장 위치 | 특징 |
|---|---|---|
| `--env-file` | 호스트의 평문 파일 → 환경 변수 | 단순. `inspect`·`/proc`에 보임 |
| Compose `secrets`(file) | 호스트의 평문 파일 → 컨테이너 파일 | 환경 변수로 안 샘. 호스트 파일은 평문 |
| Swarm secrets | Swarm 관리 노드의 암호화된 저장소(Raft) | `docker secret create`로 등록, 필요한 서비스의 컨테이너에만 메모리(tmpfs) 파일로 전달 |
| 외부 보관소 | HashiCorp Vault, 클라우드 Secret Manager 등 | 접근 기록·교체 주기·권한 관리. 앱이나 초기화 컨테이너가 시작할 때 받아 옴 |

Swarm secrets는 `docker secret create db_password ./db_password.txt`로 등록하고, 서비스에 `--secret db_password`로 붙이면 `/run/secrets/db_password`로 보입니다. 앱 쪽 코드는 Compose secrets와 똑같습니다. Swarm 실습은 [Docker Swarm 맛보기](../part9-orchestration/02-swarm)에서 다루며, 이 레슨에서는 Swarm secrets를 실행하지 않았습니다. Kubernetes에도 같은 개념(Secret)이 있습니다.

어떤 보관소를 쓸지는 회사·고객사의 보안 기준에 따라 정해지는 경우가 많으므로, 운영 환경에서는 보안 담당 부서의 기준을 먼저 확인합니다.

### `.dockerignore`로 `.env` 막기

가장 흔한 사고는 Dockerfile에 시크릿을 적는 것이 아니라 **`COPY . .`가 `.env`를 함께 복사하는 것**입니다. 실습 폴더 전체를 복사하는 Dockerfile을 만듭니다.

```dockerfile [Dockerfile.copy]
FROM alpine:3.20
WORKDIR /app
COPY . .
CMD ["ls", "-a", "/app"]
```

```bash
docker build -f Dockerfile.copy -t dw-f-copyall:1.0 .
docker run --rm dw-f-copyall:1.0
```

```text
.
..
.env.prod
Dockerfile.bad
Dockerfile.copy
Dockerfile.good
api_key.txt
compose.yaml
db_password.txt
```

`.env.prod`, `api_key.txt`, `db_password.txt`가 모두 이미지에 들어갔습니다. 이 이미지를 레지스트리에 올리면 시크릿이 함께 나갑니다.

같은 폴더에 `.dockerignore`를 만듭니다.

```text [.dockerignore]
.env*
*.txt
Dockerfile*
compose.yaml
```

```bash
docker build -f Dockerfile.copy -t dw-f-copyall:1.1 .
docker run --rm dw-f-copyall:1.1
```

```text
.
..
.dockerignore
```

시크릿 파일이 빌드 컨텍스트(빌드할 때 엔진으로 보내는 파일 묶음)에서 빠져 이미지에 들어가지 않았습니다. `.dockerignore` 자신은 무시 목록에 없어서 복사되었습니다(넣어도 됩니다).

```mermaid
flowchart TD
  folder["프로젝트 폴더<br/>소스 · .env · 키 파일"] --> ign{".dockerignore"}
  ign -->|"제외"| out[".env · *.key · .git"]
  ign -->|"통과"| ctx["빌드 컨텍스트"]
  ctx -->|"COPY . ."| img["이미지"]
  out -.->|"실행할 때만"| run["--env-file · secrets"]
```

`.dockerignore`는 폴더의 파일이 빌드 컨텍스트로 들어가기 전에 거르는 체입니다. 시크릿 파일은 체에 걸려 이미지로 가지 않고, 필요한 경우 실행할 때 `--env-file`이나 `secrets`로만 컨테이너에 전달됩니다.

실무에서 기본으로 넣는 `.dockerignore` 항목:

```text [.dockerignore]
.git
.env
.env.*
*.pem
*.key
node_modules
target
```

`COPY . .` 대신 `COPY src/ ./src/`처럼 **필요한 것만 골라 복사하는 것**이 더 안전합니다. `.dockerignore`는 그물이고, 골라 복사하기는 애초에 그물에 걸릴 일을 없애는 방법입니다.

### 어떤 방법을 고를까

| 상황 | 권장 |
|---|---|
| 빌드 중 비공개 저장소 토큰 | `RUN --mount=type=secret` + `docker build --secret` |
| 개발 PC에서 DB 비밀번호 | `.env` + `--env-file` 또는 Compose `env_file`, git 제외 |
| 단일 서버 운영 | Compose `secrets`(file) + 파일 권한 600 + 앱이 `_FILE` 지원 |
| 여러 서버·오케스트레이션 | Swarm secrets, Kubernetes Secret, 외부 보관소 |
| 어떤 경우든 금지 | Dockerfile `ENV`·`ARG`·`COPY`로 시크릿 넣기, 이미지에 `.env` 포함 |

## 자주 하는 실수

### 1. `--build-arg`로 비밀번호를 넘김

```text
RUN |1 DB_PASSWORD=passed-at-build /bin/sh -c echo "DB 접속 준비: ${DB_PASSWORD}" > /dev/null # buildkit
```

- **원인**: `ARG` 값은 그 값을 쓴 `RUN` 줄의 기록에 남습니다.
- **해결**: 빌드에 필요한 시크릿은 `--secret`으로 넘기고, 이미 이미지에 들어간 값은 즉시 교체(재발급)합니다.

### 2. `RUN --mount=type=secret`에서 파일이 없다고 나옴

```text
cat: can't open '/run/secrets/api_key': No such file or directory
```

(위 메시지는 `docker build`에 `--secret`을 빼먹었을 때 나오는 형태의 예시입니다.)

- **원인**: 빌드 명령에 `--secret id=api_key,src=...`를 주지 않았거나, Dockerfile의 `id`와 이름이 다릅니다. 시크릿이 없으면 BuildKit은 기본적으로 오류 없이 파일만 빼고 진행합니다.
- **해결**: `id`를 맞추고, 반드시 필요한 시크릿이면 `--mount=type=secret,id=api_key,required=true`로 적어 없을 때 빌드가 바로 실패하게 합니다.

### 3. `RUN rm`으로 지웠으니 괜찮다고 생각

- **원인**: `COPY` 레이어에 파일이 남아 있습니다. 이후 레이어의 삭제는 "보이지 않게" 표시할 뿐입니다.
- **해결**: 시크릿 파일을 `COPY`하지 않습니다. 이미 올라간 이미지는 레지스트리에서 지우고, 시크릿을 교체합니다.

### 4. `COPY . .`로 `.env`가 이미지에 들어감

```text
.env.prod
api_key.txt
```

- **원인**: `.dockerignore`가 없거나 시크릿 파일 패턴이 빠졌습니다.
- **해결**: `.dockerignore`에 `.env*`, `*.key`, `*.pem` 등을 넣고, 필요한 폴더만 골라 `COPY`합니다. 빌드한 이미지에서 `ls -a`로 한 번 확인합니다.

### 5. 시크릿을 로그로 확인하려고 출력

- **원인**: "값이 제대로 들어왔나" 보려고 `echo $DB_PASSWORD`나 환경 변수 전체 출력을 남겼습니다. 빌드 로그·CI 로그·컨테이너 로그는 여러 사람이 봅니다.
- **해결**: 값 대신 **길이나 존재 여부**만 출력합니다(`wc -c`, `test -s`). CI는 시크릿을 로그에서 가려 주지만, 변형된 값(base64 등)까지 가려 주지는 않습니다.

## 직접 해 보기

### 문제 1 ⭐ 이미지에 남은 값 찾기

`dw-f-secret-bad:1.0` 이미지에서 `API_KEY` 값을 두 가지 방법(`history`, `inspect`)으로 찾아 보세요.

::: details 정답 보기

```bash
docker history --no-trunc --format '{{.CreatedBy}}' dw-f-secret-bad:1.0
docker inspect --format '{{json .Config.Env}}' dw-f-secret-bad:1.0
```

`ENV API_KEY=example-only-api-key` 줄과 `Config.Env`의 `"API_KEY=example-only-api-key"`에서 보입니다. 이미지를 받은 누구나 이 명령으로 값을 읽을 수 있습니다.
:::

### 문제 2 ⭐ .dockerignore 만들기

`.env`, `.env.local`, `secrets/` 폴더, `*.pem` 파일, `.git` 폴더를 빌드 컨텍스트에서 빼는 `.dockerignore`를 써 보세요.

::: details 정답 보기

```text [.dockerignore]
.git
.env
.env.*
secrets/
*.pem
```

`.env.*`는 `.env.local`, `.env.prod`를 모두 잡습니다. 빌드 후 `docker run --rm 이미지 ls -a /app`으로 빠졌는지 확인합니다.
:::

### 문제 3 ⭐⭐ 빌드 시크릿으로 바꾸기

아래 Dockerfile을 BuildKit 시크릿을 쓰도록 고치고, 빌드 명령도 써 보세요. 토큰은 `token.txt` 파일에 있습니다.

```dockerfile
FROM alpine:3.20
ARG NPM_TOKEN
RUN echo "//registry.example.com/:_authToken=${NPM_TOKEN}" > /root/.npmrc && echo "패키지 설치" && rm /root/.npmrc
```

::: details 정답 보기

```dockerfile [Dockerfile]
# syntax=docker/dockerfile:1
FROM alpine:3.20
# 토큰은 이 RUN 동안만 파일로 보이고, .npmrc도 같은 줄에서 지워 레이어에 남지 않는다
RUN --mount=type=secret,id=npm_token,required=true \
    echo "//registry.example.com/:_authToken=$(cat /run/secrets/npm_token)" > /root/.npmrc \
 && echo "패키지 설치" \
 && rm /root/.npmrc
```

```bash
docker build --secret id=npm_token,src=token.txt -t dw-f-npm:1.0 .
```

`ARG`가 사라져 빌드 기록에 토큰이 남지 않습니다. `.npmrc`를 만들고 지우는 일을 **같은 `RUN` 안에서** 하므로 레이어에도 남지 않습니다. 실제 npm 프로젝트라면 `--mount=type=secret,id=npm_token,target=/root/.npmrc`처럼 `.npmrc` 파일 자체를 시크릿으로 붙이는 방법이 더 깔끔합니다. 다 쓰면 `docker rmi dw-f-npm:1.0`.
:::

### 문제 4 ⭐⭐ Compose secrets로 옮기기

다음 compose.yaml을 Compose `secrets`(파일 기반)를 쓰도록 고쳐 보세요. postgres는 `POSTGRES_PASSWORD_FILE`을 지원합니다.

```yaml
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: example-only-password
```

::: details 정답 보기

```yaml [compose.yaml]
name: dw-f-pg
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password
    mem_limit: 768m
secrets:
  db_password:
    file: ./db_password.txt
```

`db_password.txt`는 `.gitignore`와 `.dockerignore`에 넣고, Linux 서버에서는 `chmod 600`으로 권한을 좁힙니다. `docker inspect`의 `Config.Env`에 비밀번호 대신 파일 경로만 보이는지 확인합니다.
:::

### 문제 5 ⭐⭐⭐ 사고 대응 순서

동료가 `ENV DB_PASSWORD=...`(실제 비밀번호)가 들어간 이미지를 사내 레지스트리에 올렸고, 그 이미지가 이미 운영 서버 두 대에 배포되었습니다. 해야 할 일을 순서대로 적어 보세요.

::: details 정답 보기

1. **비밀번호를 즉시 바꿉니다**(DB 계정 비밀번호 교체). 이미지가 어디까지 복사됐는지 모르므로 가장 먼저 합니다.
2. Dockerfile에서 `ENV`를 빼고 실행 시 시크릿(Compose secrets, `--env-file` 등)으로 바꾼 새 이미지를 빌드합니다.
3. 새 이미지를 새 태그로 올리고, 운영 서버 두 대에 새 비밀번호와 함께 다시 배포합니다.
4. 레지스트리에서 문제 이미지 태그를 지우고, 운영 서버·CI 캐시의 옛 이미지도 지웁니다.
5. DB 접속 기록을 확인해 유출된 비밀번호로 접속한 흔적이 있는지 봅니다. 회사 보안 사고 절차가 있으면 그에 따라 보고합니다.
6. 재발 방지: `.dockerignore`, 시크릿 스캔(CI에서 이미지·코드의 시크릿 탐지), 리뷰 체크리스트에 "`ENV`·`ARG`에 시크릿 금지"를 넣습니다.
:::

## 확인 퀴즈

1. `ARG`로 넘긴 값은 이미지의 어디에 남을 수 있나요?
2. `--env-file`로 넘긴 비밀번호는 이미지에 남나요? `docker inspect`로 보이나요?
3. Compose 파일 기반 `secrets`는 컨테이너 안에 어떤 형태로 들어가나요?
4. `RUN --mount=type=secret`이 레이어에 시크릿을 남기지 않는 이유는?
5. `.dockerignore`가 막는 사고는 무엇인가요?

::: details 정답 보기

1. 그 `ARG`를 사용한 `RUN` 줄의 빌드 기록(`docker history`)에 `|1 이름=값` 형태로 남습니다.
2. 이미지에는 남지 않지만, 컨테이너 설정(`docker inspect`의 `Config.Env`)에는 그대로 보입니다.
3. `/run/secrets/<이름>` 파일로 들어갑니다(단일 호스트 Compose에서는 읽기 전용 바인드 마운트). 환경 변수에는 들어가지 않습니다.
4. 시크릿을 그 `RUN` 명령이 실행되는 동안만 임시로 붙였다가 떼고, 결과 파일만 레이어로 저장하기 때문입니다.
5. `COPY . .` 같은 명령으로 `.env`, 키 파일, `.git` 등이 빌드 컨텍스트를 거쳐 이미지에 들어가는 사고를 막습니다.
:::

## 정리

- `ENV`·`ARG`·`COPY`로 넣은 시크릿은 `docker history`·`docker inspect`·레이어에 남고, 이미지와 함께 퍼집니다. 넣었다면 지우기보다 **교체**가 먼저입니다.
- 빌드 시크릿은 `RUN --mount=type=secret` + `docker build --secret`으로 그 한 줄에만 붙입니다.
- `--env-file`은 이미지에는 안 남지만 `inspect`에 보입니다. Compose `secrets`는 파일로 넣어 환경 변수로 새지 않게 합니다.
- 여러 서버에서는 Swarm secrets, Kubernetes Secret, 외부 보관소를 씁니다.
- `.dockerignore`에 `.env*`, 키 파일, `.git`을 넣고 필요한 파일만 골라 `COPY`합니다.

## 다음 단계

[최소 이미지와 취약점 스캔](./04-image-scanning)에서 이미지에 들어가는 것 자체를 줄이고, Trivy로 남은 취약점을 찾아봅니다.
