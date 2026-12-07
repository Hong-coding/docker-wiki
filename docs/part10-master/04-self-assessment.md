---
title: 단계별 자가 진단
---

# 단계별 자가 진단

<LessonMeta level="마스터" :minutes="60" prev="오류 문장을 단계별로 읽는 법과 자주 만나는 오류 35개의 원인·해결을 정리했습니다." />

## 이번에 배울 것

- Part 0부터 Part 9까지 **파트별 체크 질문**으로 이해한 것과 아닌 것을 가리기
- 파트별 **실습 과제**로 손이 기억하는지 확인하기
- 결과에 따라 어느 레슨으로 돌아갈지 고르는 법
- 모든 파트를 묶는 **종합 과제** 하나

## 먼저 알아 둘 것

- 정답은 모두 `정답 보기`에 접어 두었습니다. **먼저 말로(또는 종이에) 답을 쓴 뒤** 펼쳐 봅니다. 펼쳐 보고 "아, 알던 거야"라고 느끼는 것은 아는 것이 아닙니다.
- 실습 과제는 이름을 `dw-g-`로 시작하고, 포트는 9380~9399를 씁니다. 과제를 마칠 때마다 만든 것을 지웁니다.
- 컨테이너에 `--memory 256m` 정도를 걸고 실습하면 PC가 느려지는 것을 막을 수 있습니다.

## 비유로 이해하기

운전면허 시험에 필기와 기능 시험이 따로 있는 것과 같습니다. 체크 질문은 **필기**(왜 그런지 말할 수 있나), 실습 과제는 **기능**(실제로 손이 움직이나)입니다. 필기만 통과하면 실전에서 당황하고, 기능만 통과하면 처음 보는 상황에서 응용하지 못합니다. 둘 다 확인합니다.

## 개념 설명

### 진단 결과 읽는 법

```mermaid
flowchart TD
  q["파트별 체크 질문 5개"] --> r{"막힘 없이 답한 수"}
  r -->|"5개"| t["실습 과제로"]
  r -->|"3~4개"| part["틀린 질문의 레슨만 다시"]
  r -->|"0~2개"| all["그 파트 전체 다시"]
  t --> tr{"과제 성공"}
  tr -->|"예"| next["다음 파트"]
  tr -->|"아니오"| dbg["트러블슈팅 순서로 원인 찾기"]
  dbg --> t
```

파트마다 체크 질문 5개를 먼저 풀고, 다 맞혔으면 실습 과제로 넘어갑니다. 한두 개 틀렸으면 그 질문이 가리키는 레슨만, 셋 이상 틀렸으면 파트 전체를 다시 봅니다. 실습 과제가 실패하면 [트러블슈팅](./01-troubleshooting)의 진단 순서로 원인을 찾는 것 자체가 좋은 연습입니다.

### 기록표

아래 표를 복사해 두고 채웁니다.

| 파트 | 체크 질문(5개 중) | 실습 과제 | 다시 볼 레슨 |
|---|---|---|---|
| 0 시작하기 | | | |
| 1 이미지와 컨테이너 | | | |
| 2 Dockerfile | | | |
| 3 데이터 | | | |
| 4 네트워크 | | | |
| 5 Compose | | | |
| 6 운영 | | | |
| 7 보안 | | | |
| 8 실전 | | | |
| 9 오케스트레이션 | | | |

### Part 0. 시작하기

체크 질문

1. "내 PC에서는 되는데 서버에서는 안 돼요"를 컨테이너가 어떻게 줄여 주나요?
2. 가상 머신과 컨테이너의 가장 큰 구조 차이는 무엇인가요?
3. Docker CLI, Docker Engine, Docker Desktop, 레지스트리는 각각 무엇인가요?
4. Windows에서 Docker Desktop이 리눅스 컨테이너를 돌리기 위해 쓰는 것은?
5. `docker run hello-world`를 처음 실행하면 어떤 순서로 일이 일어나나요?

::: details 정답 보기

1. 앱과 실행 환경(라이브러리, 런타임 버전, 설정)을 이미지 하나로 묶어, 어디서든 같은 이미지로 실행하게 합니다.
2. 가상 머신은 각자 자기 운영체제 커널을 가진 완전한 컴퓨터를 흉내 내고, 컨테이너는 호스트의 커널을 함께 쓰며 프로세스를 격리합니다. 그래서 컨테이너가 가볍고 빨리 뜹니다.
3. CLI는 명령을 보내는 프로그램, Engine은 실제로 컨테이너를 만드는 서버(데몬), Desktop은 Windows·macOS에서 엔진과 가상 머신·GUI를 묶어 주는 앱, 레지스트리는 이미지를 저장·배포하는 서버(Docker Hub 등)입니다.
4. WSL2(가벼운 리눅스 가상 머신).
5. CLI가 엔진에 요청 → 엔진이 로컬에 이미지가 없음을 확인 → Docker Hub에서 이미지를 받음 → 컨테이너를 만들고 실행 → 출력이 CLI로 전달 → 프로그램이 끝나며 컨테이너 종료.

다시 볼 곳: [컨테이너가 왜 필요한가](../part0-start/01-why-containers), [가상 머신과 컨테이너의 차이](../part0-start/02-vm-vs-container), [Docker 구성](../part0-start/03-docker-architecture), [첫 컨테이너](../part0-start/05-hello-world)
:::

실습 과제 ⭐: `docker version`에서 Client와 Server 버전을 읽고, `docker run --rm hello-world`를 실행한 뒤 `docker ps -a`에 그 컨테이너가 남지 않았는지 확인하세요.

::: details 정답 보기

```bash
docker version
docker run --rm hello-world
docker ps -a --filter ancestor=hello-world
```

`--rm` 덕분에 마지막 명령에 hello-world 컨테이너가 보이지 않습니다(예전에 `--rm` 없이 실행한 것이 있으면 보일 수 있습니다).
:::

### Part 1. 이미지와 컨테이너

체크 질문

1. 이미지와 컨테이너의 관계를 한 문장으로 말해 보세요.
2. `docker stop`과 `docker rm`의 차이는?
3. `-p 9380:80`에서 9380과 80은 각각 무엇인가요?
4. 재시작 정책 `unless-stopped`와 `always`의 차이는?
5. 태그와 다이제스트 중 "정확히 같은 이미지"를 보장하는 것은?

::: details 정답 보기

1. 이미지는 읽기 전용 설계도, 컨테이너는 그 설계도로 만든 실행 중인(또는 멈춘) 인스턴스입니다. 한 이미지로 여러 컨테이너를 만들 수 있습니다.
2. `stop`은 프로세스를 멈추되 컨테이너(파일·설정)는 남기고, `rm`은 컨테이너 자체를 지웁니다.
3. 9380은 호스트 포트, 80은 컨테이너 안 포트입니다.
4. 둘 다 죽으면 다시 살리지만, 사용자가 `docker stop`으로 멈춘 컨테이너를 엔진 재시작 때 `always`는 다시 띄우고 `unless-stopped`는 띄우지 않습니다.
5. 다이제스트(`sha256:...`). 태그는 다른 이미지로 옮겨 붙일 수 있습니다.

다시 볼 곳: [컨테이너 수명 주기](../part1-container/02-lifecycle), [포트 매핑과 환경 변수](../part1-container/04-ports-env), [재시작 정책](../part1-container/05-restart-policy), [이미지 태그 · 다이제스트](../part1-container/06-tags-registry)
:::

실습 과제 ⭐⭐: `nginx:1.27-alpine`으로 `dw-g-p1`을 9386 포트, 환경 변수 `SHOP=hanbit`, 재시작 정책 `unless-stopped`로 띄우고, 세 가지가 제대로 들어갔는지 `docker inspect`와 `docker exec`로 확인한 뒤 지우세요.

::: details 정답 보기

```bash
docker run -d --name dw-g-p1 --memory 256m -p 9386:80 -e SHOP=hanbit --restart unless-stopped nginx:1.27-alpine
docker port dw-g-p1
docker exec dw-g-p1 printenv SHOP
docker inspect --format "{{.HostConfig.RestartPolicy.Name}}" dw-g-p1
docker rm -f dw-g-p1
```

`80/tcp -> 0.0.0.0:9386`, `hanbit`, `unless-stopped`가 나오면 성공입니다.
:::

### Part 2. Dockerfile로 이미지 만들기

체크 질문

1. `RUN`과 `CMD`는 각각 언제 실행되나요?
2. `CMD`와 `ENTRYPOINT`를 함께 쓰면 어떻게 동작하나요?
3. 셸 형식 `CMD node app.js`가 exec 형식보다 나쁜 이유 하나는?
4. 레이어 캐시를 살리려면 `COPY package.json`과 `COPY . .`의 순서를 어떻게 하나요?
5. 멀티 스테이지 빌드로 이미지가 작아지는 이유는?

::: details 정답 보기

1. `RUN`은 이미지를 **빌드할 때**, `CMD`는 컨테이너를 **시작할 때** 실행됩니다.
2. `ENTRYPOINT`가 실행할 프로그램, `CMD`가 그 기본 인자가 됩니다. `docker run 이미지 인자`로 주면 `CMD`만 바뀝니다.
3. `/bin/sh -c`가 PID 1이 되어 SIGTERM이 앱에 전달되지 않아 `docker stop`이 10초 기다린 뒤 137로 끝납니다.
4. `package.json`(의존성 정의)을 먼저 복사해 설치하고, `COPY . .`는 그 아래에 둡니다.
5. 컴파일러·빌드 도구가 든 앞 스테이지는 버리고, 실행에 필요한 결과물만 작은 베이스 이미지로 복사하기 때문입니다.

다시 볼 곳: [첫 Dockerfile](../part2-dockerfile/01-first-dockerfile), [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint), [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache), [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage)
:::

실습 과제 ⭐⭐: "한빛 카페" 메뉴판 HTML 한 장을 nginx로 보여 주는 이미지 `dw-g-cafe:1.0`을 만들고, `.dockerignore`로 `*.log`를 빼고, 9387 포트로 띄워 확인하세요.

::: details 정답 보기

```dockerfile [Dockerfile]
FROM nginx:1.27-alpine
COPY index.html /usr/share/nginx/html/index.html
```

```text [.dockerignore]
*.log
```

```bash
docker build -t dw-g-cafe:1.0 .
docker run -d --name dw-g-cafe --memory 256m -p 9387:80 dw-g-cafe:1.0
curl -s http://localhost:9387/
docker rm -f dw-g-cafe && docker rmi dw-g-cafe:1.0
```
:::

### Part 3. 데이터 다루기

체크 질문

1. 컨테이너를 지우면 컨테이너 안에 쓴 파일은 어떻게 되나요?
2. 볼륨과 바인드 마운트는 각각 언제 쓰나요?
3. tmpfs 마운트의 특징은?
4. 빈 볼륨을 이미지에 파일이 있는 경로에 처음 붙이면 어떻게 되나요?
5. 볼륨을 백업하는 대표적인 방법은?

::: details 정답 보기

1. 컨테이너의 쓰기 레이어와 함께 사라집니다.
2. 볼륨은 Docker가 관리하는 저장소로 DB 데이터처럼 컨테이너보다 오래 살아야 하는 데이터에, 바인드 마운트는 호스트의 특정 폴더(소스 코드, 설정 파일)를 그대로 보여 줄 때 씁니다.
3. 메모리에만 저장되어 컨테이너가 멈추면 사라집니다. 임시 파일·민감한 임시 데이터에 씁니다.
4. 이미지의 파일이 볼륨으로 복사됩니다(바인드 마운트는 복사하지 않고 호스트 폴더로 덮습니다).
5. 볼륨과 호스트 폴더를 함께 붙인 임시 컨테이너에서 `tar`로 묶어 호스트 폴더에 저장합니다.

다시 볼 곳: [컨테이너 안의 데이터는 왜 사라지나](../part3-data/01-container-storage), [볼륨](../part3-data/02-volumes), [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs), [볼륨 백업과 복원](../part3-data/04-backup-restore)
:::

실습 과제 ⭐⭐: 볼륨 `dw-g-p3`에 `menu.txt`를 쓰고, 컨테이너를 지운 뒤 새 컨테이너에서 파일이 남아 있는지 확인하고, 볼륨을 `tar`로 백업하세요.

:::: details 정답 보기

::: code-group

```bash [bash]
docker volume create dw-g-p3
docker run --rm -v dw-g-p3:/data alpine:3.20 sh -c "echo americano > /data/menu.txt"
docker run --rm -v dw-g-p3:/data alpine:3.20 cat /data/menu.txt
docker run --rm -v dw-g-p3:/data -v "$(pwd)":/backup alpine:3.20 tar czf /backup/dw-g-p3.tgz -C /data .
docker volume rm dw-g-p3
```

```powershell [PowerShell]
docker volume create dw-g-p3
docker run --rm -v dw-g-p3:/data alpine:3.20 sh -c "echo americano > /data/menu.txt"
docker run --rm -v dw-g-p3:/data alpine:3.20 cat /data/menu.txt
docker run --rm -v dw-g-p3:/data -v "${PWD}:/backup" alpine:3.20 tar czf /backup/dw-g-p3.tgz -C /data .
docker volume rm dw-g-p3
```

:::

`docker volume rm`은 데이터를 지우므로 백업 파일이 생겼는지 먼저 확인합니다.
::::

### Part 4. 네트워크

체크 질문

1. 기본 bridge 네트워크와 사용자 정의 bridge 네트워크의 가장 큰 차이는?
2. `host` 네트워크 드라이버를 쓰면 `-p`가 필요한가요?
3. 컨테이너 안에서 `localhost`는 누구를 가리키나요?
4. 웹 컨테이너가 DB 컨테이너를 부를 때 무엇을 주소로 쓰나요?
5. DB 포트를 호스트에 `-p`로 열지 않아도 웹 컨테이너가 DB에 접속할 수 있나요?

::: details 정답 보기

1. 사용자 정의 네트워크는 내장 DNS로 **컨테이너 이름**으로 서로 찾을 수 있습니다. 기본 bridge는 이름으로 찾을 수 없습니다.
2. 아니요. 컨테이너가 호스트의 네트워크를 그대로 쓰므로 포트 매핑이 의미 없습니다(Docker Desktop에서는 버전·설정에 따라 동작이 제한될 수 있음).
3. 그 컨테이너 자신입니다.
4. 같은 사용자 정의 네트워크에 있는 DB 컨테이너의 이름(Compose면 서비스 이름)과 컨테이너 안 포트(예: 5432).
5. 네. 같은 네트워크 안에서는 포트 매핑 없이 통신합니다. 외부에 DB를 열지 않는 것이 더 안전합니다.

다시 볼 곳: [네트워크 드라이버](../part4-network/02-network-drivers), [사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network), [컨테이너 간 통신 실습](../part4-network/04-container-communication)
:::

실습 과제 ⭐⭐: 네트워크 `dw-g-net`을 만들고, nginx 컨테이너 `dw-g-n1`을 포트 매핑 없이 붙인 뒤, 같은 네트워크의 임시 컨테이너에서 `wget -qO- http://dw-g-n1`로 응답을 받아 보세요.

::: details 정답 보기

```bash
docker network create dw-g-net
docker run -d --name dw-g-n1 --memory 256m --network dw-g-net nginx:1.27-alpine
docker run --rm --network dw-g-net alpine:3.20 wget -qO- http://dw-g-n1 | head -4
docker rm -f dw-g-n1 && docker network rm dw-g-net
```
:::

### Part 5. Docker Compose

체크 질문

1. Compose v2의 명령은 `docker-compose`와 `docker compose` 중 어느 것인가요?
2. `depends_on`만으로는 DB가 "준비됐는지"를 보장하지 못하는 이유와 해결은?
3. `docker compose down`과 `docker compose down -v`의 차이는?
4. `.env` 파일과 `env_file:`의 차이는?
5. `profiles`는 언제 쓰나요?

::: details 정답 보기

1. `docker compose`(플러그인). v1 `docker-compose`는 2023년에 지원이 끝났습니다.
2. 기본 `depends_on`은 컨테이너가 **시작됐는지**만 봅니다. DB에 `healthcheck`를 두고 `condition: service_healthy`로 기다립니다.
3. `-v`는 compose 파일에 선언된 이름 있는 볼륨까지 지웁니다(데이터 삭제).
4. `.env`는 compose 파일 안의 변수 치환(`${VAR}`)에 쓰이고, `env_file:`은 컨테이너 안 환경 변수로 들어갑니다.
5. 관리 도구·디버그 도구처럼 늘 띄울 필요가 없는 서비스를 `--profile`을 줄 때만 띄울 때.

다시 볼 곳: [Compose 명령](../part5-compose/02-compose-commands), [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck), [환경 변수 · .env 파일 · profiles](../part5-compose/05-env-profiles)
:::

실습 과제 ⭐⭐⭐: 프로젝트 이름 `dw-g-shop`으로 웹(nginx, 9388 포트)과 DB(postgres:15-alpine, 헬스 체크 포함)를 띄우고, 웹이 DB가 healthy가 된 뒤에 뜨게 하세요. 비밀번호는 `.env`로 넘깁니다.

::: details 정답 보기

```ini [.env]
# 예시 값입니다. 실제 비밀번호를 파일에 적어 git에 올리지 않습니다.
POSTGRES_PASSWORD=example-only-password
```

```yaml [compose.yaml]
name: dw-g-shop
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    mem_limit: 768m
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
  web:
    image: nginx:1.27-alpine
    ports:
      - "9388:80"
    mem_limit: 256m
    depends_on:
      db:
        condition: service_healthy
```

```bash
docker compose up -d
docker compose ps
docker compose down
```

`.env`는 `.gitignore`에 넣습니다.
:::

### Part 6. 운영

체크 질문

1. 로그 회전을 하지 않으면 생기는 문제는? json-file 드라이버의 회전 옵션 두 개는?
2. `--memory`를 넘으면 어떻게 되나요?
3. `HEALTHCHECK`가 `unhealthy`가 되면 Docker(단일 엔진)가 컨테이너를 자동으로 재시작하나요?
4. `docker system df`와 `docker system prune`의 차이는?
5. `docker stats`로 볼 수 있는 것은?

::: details 정답 보기

1. 로그 파일이 끝없이 커져 디스크가 가득 찹니다. `max-size`, `max-file`.
2. 커널이 컨테이너 프로세스를 죽이고(OOM), 종료 코드 137, `OOMKilled: true`.
3. 아니요. 상태만 표시합니다. 재시작은 Swarm·Kubernetes 같은 오케스트레이터나 별도 감시 도구가 합니다.
4. `df`는 사용량을 **보기만** 하고, `prune`은 쓰지 않는 자원을 **지웁니다**(다른 프로젝트 것 포함 가능).
5. 컨테이너별 CPU·메모리 사용량과 한도, 네트워크·디스크 입출력, 프로세스 수.

다시 볼 곳: [로그 드라이버와 로그 회전](../part6-operations/01-logging), [리소스 제한](../part6-operations/02-resource-limits), [헬스 체크](../part6-operations/03-healthcheck), [정리와 디스크 관리](../part6-operations/04-cleanup-disk)
:::

실습 과제 ⭐⭐: 로그를 1MB씩 3개까지만 남기고 메모리 128MB로 제한한 nginx 컨테이너 `dw-g-p6`을 띄우고, 두 설정이 들어갔는지 확인하세요.

::: details 정답 보기

```bash
docker run -d --name dw-g-p6 --memory 128m --log-opt max-size=1m --log-opt max-file=3 nginx:1.27-alpine
docker inspect --format "{{.HostConfig.Memory}} {{.HostConfig.LogConfig.Config}}" dw-g-p6
docker stats --no-stream dw-g-p6
docker rm -f dw-g-p6
```

`134217728 map[max-file:3 max-size:1m]`처럼 나오면 성공입니다.
:::

### Part 7. 보안

체크 질문

1. 컨테이너가 root로 돌면 왜 위험한가요?
2. 비밀번호를 `ENV`나 `ARG`로 이미지에 넣으면 안 되는 이유는?
3. 빌드할 때 비밀(예: 사설 저장소 토큰)이 필요하면 무엇을 쓰나요?
4. 최소 이미지(alpine, distroless 등)를 쓰는 보안상 이유는?
5. 이미지 취약점 스캔 도구의 예와 결과를 읽는 기준은?

::: details 정답 보기

1. 격리가 뚫리거나 잘못 마운트된 호스트 폴더가 있으면 호스트에 root 권한으로 영향을 줄 수 있습니다.
2. `docker history`·`docker inspect`로 누구나 볼 수 있고, 이미지를 지우기 전까지 레이어에 남습니다.
3. BuildKit의 시크릿 마운트(`RUN --mount=type=secret`)와 `docker build --secret`.
4. 들어 있는 패키지가 적어 취약점·공격 도구가 적습니다.
5. Trivy, Docker Scout 등. 심각도(CRITICAL·HIGH)와 고친 버전이 있는지(Fixed Version)를 먼저 봅니다.

다시 볼 곳: [비루트 사용자](../part7-security/02-non-root), [시크릿 관리](../part7-security/03-secrets), [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)
:::

실습 과제 ⭐⭐: `alpine:3.20` 기반으로 UID 10001 사용자로 도는 이미지 `dw-g-user:1.0`을 만들고, `id` 결과로 확인하세요.

::: details 정답 보기

```dockerfile [Dockerfile]
FROM alpine:3.20
RUN adduser -D -u 10001 app
USER app
CMD ["id"]
```

```bash
docker build -t dw-g-user:1.0 .
docker run --rm dw-g-user:1.0
docker rmi dw-g-user:1.0
```

`uid=10001(app) gid=10001(app) groups=10001(app)`가 나오면 성공입니다.
:::

### Part 8. 실전

체크 질문

1. Node.js 이미지에서 `npm ci`를 쓰는 이유는?
2. Spring Boot 이미지를 멀티 스테이지로 만들 때 각 스테이지의 베이스 이미지는?
3. nginx 리버스 프록시를 앞에 두는 이유 두 가지는?
4. CI에서 레지스트리 토큰은 어디에 두나요?
5. 서버 배포에서 `latest` 태그 대신 무엇을 쓰는 것이 좋은가요?

::: details 정답 보기

1. lock 파일 그대로 정확히 같은 버전을 설치하고, lock 파일과 맞지 않으면 실패해 재현성을 보장합니다.
2. 빌드는 JDK와 빌드 도구가 든 이미지(예: `maven:3.9-eclipse-temurin-21-alpine`), 실행은 JRE 이미지(예: `eclipse-temurin:21-jre-alpine`).
3. TLS 종료·정적 파일 제공·여러 앱을 경로·도메인으로 나누기·앱 포트를 외부에 직접 열지 않기 등.
4. CI 서비스의 시크릿 저장소(예: GitHub Actions의 리포지토리 시크릿 `REGISTRY_TOKEN`)에 두고, 파일에 적지 않습니다.
5. 버전 태그(`1.4.2`)나 커밋 해시 태그, 더 엄격하게는 다이제스트.

다시 볼 곳: [Node.js 앱 컨테이너화](../part8-practice/01-node-app), [Spring Boot 앱 컨테이너화](../part8-practice/02-spring-boot-app), [nginx 리버스 프록시](../part8-practice/03-nginx-reverse-proxy), [GitHub Actions](../part8-practice/04-github-actions), [레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)
:::

실습 과제 ⭐⭐⭐: "바다 서점" 정적 페이지를 nginx 컨테이너 `dw-g-book`(포트 매핑 없음)로 띄우고, 그 앞에 리버스 프록시 nginx `dw-g-proxy`(9389 포트)를 같은 네트워크에 두어 `http://localhost:9389`로 서점 페이지가 보이게 하세요.

:::: details 정답 보기

```nginx [proxy.conf]
server {
    listen 80;
    location / {
        proxy_pass http://dw-g-book:80;
        proxy_set_header Host $host;
    }
}
```

::: code-group

```bash [bash]
docker network create dw-g-pnet
docker run -d --name dw-g-book --memory 256m --network dw-g-pnet nginx:1.27-alpine
docker run -d --name dw-g-proxy --memory 256m --network dw-g-pnet -p 9389:80 \
  -v "$(pwd)/proxy.conf":/etc/nginx/conf.d/default.conf:ro nginx:1.27-alpine
curl -s http://localhost:9389 | head -4
docker rm -f dw-g-proxy dw-g-book && docker network rm dw-g-pnet
```

```powershell [PowerShell]
docker network create dw-g-pnet
docker run -d --name dw-g-book --memory 256m --network dw-g-pnet nginx:1.27-alpine
docker run -d --name dw-g-proxy --memory 256m --network dw-g-pnet -p 9389:80 `
  -v "${PWD}/proxy.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
curl.exe -s http://localhost:9389
docker rm -f dw-g-proxy dw-g-book; docker network rm dw-g-pnet
```

:::

서점 페이지 대신 기본 nginx 화면이 보이면 성공의 첫 단계입니다. 서점 HTML을 `dw-g-book`에 바인드 마운트해 바꿔 보세요.
::::

### Part 9. 확장: 오케스트레이션

체크 질문

1. 컨테이너 한 대짜리 서버에서는 없던, 여러 서버일 때 필요한 기능 세 가지는?
2. Swarm의 서비스(service)와 컨테이너의 관계는?
3. Swarm에서 레플리카 수를 바꾸는 명령은?
4. Kubernetes에서 Docker Compose의 서비스에 가까운 개념 두 가지는?
5. Kubernetes 클러스터에서 Docker로 만든 이미지를 그대로 쓸 수 있나요?

::: details 정답 보기

1. 여러 서버에 컨테이너 배치(스케줄링), 죽은 컨테이너 자동 복구, 서버 사이의 서비스 찾기와 부하 분산, 무중단 배포(롤링 업데이트) 등.
2. 서비스는 "이 이미지로 N개를 유지하라"는 원하는 상태이고, 실제 컨테이너(태스크)는 Swarm이 그 상태에 맞게 만들고 지웁니다.
3. `docker service scale 서비스=개수` 또는 `docker service update --replicas`.
4. Deployment(몇 개를 어떤 이미지로 유지할지)와 Service(이름으로 찾고 부하 분산).
5. 네. Docker가 만든 이미지는 OCI 표준 형식이라 containerd 등 다른 런타임에서도 실행됩니다.

다시 볼 곳: [오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration), [Docker Swarm 맛보기](../part9-orchestration/02-swarm), [Kubernetes로 넘어가는 다리](../part9-orchestration/03-to-kubernetes)
:::

실습 과제 ⭐: Part 5의 `dw-g-shop` compose 파일을 보고, Kubernetes로 옮긴다면 어떤 오브젝트(Deployment, Service, Secret, PersistentVolumeClaim 등)가 몇 개 필요할지 종이에 적어 보세요.

::: details 정답 보기

예시 답: web Deployment 1, web Service 1(외부 노출용), db는 StatefulSet(또는 Deployment) 1, db Service 1(내부용), 비밀번호 Secret 1, DB 데이터 PersistentVolumeClaim 1. 헬스 체크는 readinessProbe·livenessProbe로 옮깁니다. 정답이 하나로 정해진 문제는 아닙니다.
:::

### 종합 과제 ⭐⭐⭐: 한빛 마켓 장애 대응 훈련

아래 compose 파일에는 일부러 넣은 문제가 다섯 개 있습니다. `docker compose config`와 `up`, 진단 5단계로 모두 찾아 고치세요. 프로젝트 이름은 `dw-g-market`, 포트는 9390입니다.

```yaml [compose.yaml]
version: "3.8"
name: dw-g-market
services:
  web:
    image: nginx:1.27-Alpine
    prots:
      - "9390:80"
    depends_on:
      - db
  db:
    image: postgres:15-alpine
    mem_limit: 32m
    volumes:
      - dw-g-market-data:/var/lib/postgresql/data
```

::: details 정답 보기

1. `version:` 줄: Compose v2에서 쓰지 않습니다(새 버전에서는 경고). 지웁니다.
2. `nginx:1.27-Alpine`: 이미지 이름에 대문자 → `invalid reference format`. `nginx:1.27-alpine`.
3. `prots` → `ports`(`Additional property prots is not allowed`).
4. 최상위 `volumes:`에 `dw-g-market-data:` 선언이 없음(`refers to undefined volume`).
5. db에 `POSTGRES_PASSWORD`가 없어 바로 종료(로그에 안내 문장이 나옴), 그리고 `mem_limit: 32m`은 PostgreSQL에 너무 작아 OOM이 날 수 있음. 비밀번호는 `.env`로 넘기고 메모리는 `256m` 이상으로 올립니다. 시작 순서를 제대로 맞추려면 db에 `healthcheck`, web에 `condition: service_healthy`를 넣습니다.

끝나면 `docker compose down -v`로 정리합니다(볼륨이 지워지므로 실습용인지 확인).
:::

```mermaid
flowchart LR
  c["compose config<br/>문법 오류 1~4"] --> u["compose up -d"]
  u --> p["compose ps<br/>db Exited"]
  p --> l["compose logs db<br/>비밀번호 없음"]
  l --> i["inspect<br/>OOMKilled 확인"]
  i --> f["수정 후 다시 up"]
```

종합 과제의 진단 흐름입니다. 먼저 `config`로 문법 오류를 모두 잡고, 띄운 뒤 `ps`로 죽은 서비스를 찾고, `logs`와 `inspect`로 원인을 확인한 뒤 고쳐 다시 올립니다.

## 자주 하는 실수

### 1. 정답부터 펼쳐 봄

- **증상**: 모든 질문을 "안다"고 체크했는데 실습 과제에서 막힙니다.
- **원인**: 정답을 읽고 이해한 것을 스스로 떠올린 것으로 착각했습니다.
- **해결**: 답을 먼저 쓰고, 정답과 비교해 빠진 낱말에 밑줄을 긋습니다.

### 2. 실습 과제 뒤에 정리하지 않음

```text
docker: Error response from daemon: Conflict. The container name "/dw-g-p1" is already in use by container "...".
```

- **원인**: 앞 과제의 컨테이너가 남아 있습니다.
- **해결**: 과제마다 마지막 정리 명령까지 실행하고, `docker ps -a --filter name=dw-g-`로 확인합니다.

### 3. 무거운 컨테이너를 여러 개 띄워 PC가 멈춤

```text
error during connect: ...
```

- **원인**: DB·JVM 컨테이너를 동시에 여러 개 띄워 Docker Desktop의 메모리가 부족해졌습니다.
- **해결**: 무거운 컨테이너는 한 번에 하나만, 모두 `--memory`(Compose는 `mem_limit`)를 겁니다.

## 직접 해 보기

이 레슨 자체가 연습 문제 모음입니다. 위 파트별 실습 과제 중 아래 순서로 4~6개를 고릅니다.

1. ⭐ Part 0 과제
2. ⭐⭐ Part 1·2·3 과제 중 두 개
3. ⭐⭐ Part 4·6·7 과제 중 하나
4. ⭐⭐⭐ Part 5 또는 Part 8 과제
5. ⭐⭐⭐ 종합 과제

::: details 정답 보기
각 과제 아래의 `정답 보기`를 봅니다. 정답과 명령이 달라도 결과(출력, 상태)가 같으면 맞습니다.
:::

## 확인 퀴즈

1. 체크 질문 5개 중 2개를 틀렸습니다. 무엇을 다시 보나요?
2. 실습 과제가 실패했을 때 가장 먼저 할 일은?
3. 실습 과제 후 내가 만든 것만 확인하는 명령은?

::: details 정답 보기

1. 틀린 질문 아래 "다시 볼 곳"에 있는 레슨만 다시 봅니다.
2. [트러블슈팅](./01-troubleshooting)의 진단 5단계(`ps -a`부터)를 따릅니다.
3. `docker ps -a --filter name=dw-g-`, `docker volume ls --filter name=dw-g-`, `docker network ls --filter name=dw-g-`, `docker images --filter reference=dw-g-*`.
:::

## 정리

- 체크 질문(필기)과 실습 과제(기능)를 함께 봐야 실력을 제대로 잴 수 있습니다.
- 틀린 질문은 "다시 볼 곳"의 레슨으로 돌아가고, 실패한 과제는 진단 5단계로 원인을 찾습니다.
- 종합 과제는 문법(`config`) → 상태(`ps`) → 원인(`logs`·`inspect`) 순으로 풉니다.
- 과제마다 내가 만든 `dw-g-` 자원만 정리합니다.

## 다음 단계

[다음 단계](./05-next-steps)에서 Kubernetes, 클라우드 컨테이너 서비스, 자격증 등 이후 공부 길을 고릅니다.
