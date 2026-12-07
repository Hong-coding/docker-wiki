---
title: '첫 컨테이너: docker run hello-world 해부'
---

# 첫 컨테이너: docker run hello-world 해부

<LessonMeta level="입문" :minutes="30" prev="WSL2와 Docker Desktop을 설치하고 docker version으로 Client와 Server가 모두 응답하는 것을 확인했습니다." />

## 이번에 배울 것

- `docker run hello-world`로 첫 컨테이너 실행하기
- 출력 메시지 한 줄 한 줄의 뜻: 이미지 찾기 → 받기(pull) → 컨테이너 만들기 → 실행 → 출력 전달
- 실행이 끝난 컨테이너가 **남아 있다**는 것과 `docker ps -a`로 보는 법
- 두 번째 실행은 왜 빠른지(이미지 캐시)
- `hello-world` 이미지 속을 들여다보기: `docker images`, `docker image history`, `docker image inspect`
- 이름 붙여 실행하기(`--name`)와 지우기(`docker rm`), 끝나면 자동으로 지우기(`--rm`)

## 먼저 알아 둘 것

- [설치하기](./04-install)를 마쳐 `docker version`에 `Server:`가 나와야 합니다.
- [Docker 구성](./03-docker-architecture)의 "컨테이너가 만들어지는 순서" 그림을 이 레슨에서 실제 출력과 맞춰 봅니다.
- 이 레슨의 명령은 PowerShell과 Git Bash에서 똑같이 동작합니다.

## 비유로 이해하기

한빛 카페 지점에 처음으로 "시험 주문"을 넣는다고 해 봅니다.

1. 주문 태블릿(CLI)에 "hello-world 한 잔"을 누릅니다.
2. 주방 매니저(엔진)가 냉장고를 열어 봅니다. hello-world 밀키트(이미지)가 없습니다.
3. 본사 창고(Docker Hub)에 주문해 밀키트를 받아 냉장고에 넣습니다.
4. 바리스타(runc)가 밀키트로 한 잔(컨테이너)을 만듭니다. 이 한 잔은 "주방이 잘 돌아갑니다!"라고 적힌 쪽지 한 장입니다.
5. 매니저가 쪽지를 태블릿 화면으로 보내 줍니다.
6. 다 마신 컵(끝난 컨테이너)은 치우라고 하기 전까지 테이블에 남아 있습니다.

다음에 같은 주문을 넣으면 밀키트가 이미 냉장고에 있으므로 3번을 건너뜁니다.

## 개념 설명

### 첫 실행

이 레슨에서는 컨테이너에 `dw-a-hello`라는 이름을 붙여 실행합니다. 이름이 있으면 나중에 찾고 지우기 쉽습니다(이름 규칙은 [이 위키로 공부하는 법](../guide/how-to-study) 참고).

```bash
docker run --name dw-a-hello hello-world
```

```text
Unable to find image 'hello-world:latest' locally
latest: Pulling from library/hello-world
4f55086f7dd0: Pulling fs layer
4f55086f7dd0: Download complete
4f55086f7dd0: Pull complete
Digest: sha256:1e4c05b897a751332ce85c7e9449da2d93514ea2dea6dbb0e2753c9e949b2bfa
Status: Downloaded newer image for hello-world:latest

Hello from Docker!
This message shows that your installation appears to be working correctly.

To generate this message, Docker took the following steps:
 1. The Docker client contacted the Docker daemon.
 2. The Docker daemon pulled the "hello-world" image from the Docker Hub.
    (amd64)
 3. The Docker daemon created a new container from that image which runs the
    executable that produces the output you are currently reading.
 4. The Docker daemon streamed that output to the Docker client, which sent it
    to your terminal.

To try something more ambitious, you can run an Ubuntu container with:
 $ docker run -it ubuntu bash

Share images, automate workflows, and more with a free Docker ID:
 https://hub.docker.com/

For more examples and ideas, visit:
 https://docs.docker.com/get-started/
```

`Hello from Docker!`가 보이면 설치가 제대로 된 것입니다. 이제 이 출력을 위에서부터 나눠 읽습니다. 레이어 ID(`4f55086f7dd0`)와 다이제스트(`sha256:...`)는 이미지가 새로 올라오면 바뀌므로 내 화면과 다를 수 있습니다.

### 명령 자체 읽기

| 부분 | 뜻 |
|---|---|
| `docker` | Docker CLI |
| `run` | 이미지로 컨테이너를 **만들고 시작**하라(`docker container run`의 줄임) |
| `--name dw-a-hello` | 컨테이너 이름. 생략하면 Docker가 `happy_turing` 같은 무작위 이름을 붙입니다 |
| `hello-world` | 이미지 이름. 태그를 생략했으므로 `hello-world:latest`, 레지스트리를 생략했으므로 `docker.io/library/hello-world:latest` |

### 1부: 이미지 찾기와 받기(pull)

```text
Unable to find image 'hello-world:latest' locally
latest: Pulling from library/hello-world
4f55086f7dd0: Pulling fs layer
4f55086f7dd0: Download complete
4f55086f7dd0: Pull complete
Digest: sha256:1e4c05b897a751332ce85c7e9449da2d93514ea2dea6dbb0e2753c9e949b2bfa
Status: Downloaded newer image for hello-world:latest
```

| 줄 | 뜻 |
|---|---|
| `Unable to find image 'hello-world:latest' locally` | 엔진이 PC(로컬)에서 이미지를 찾지 못했습니다. 오류가 아니라 "받으러 갑니다"라는 안내입니다 |
| `latest: Pulling from library/hello-world` | Docker Hub의 `library/hello-world` 저장소에서 `latest` 태그를 받기 시작합니다 |
| `4f55086f7dd0: Pulling fs layer` → `Download complete` → `Pull complete` | 이미지는 **레이어**(층) 여러 개로 되어 있고, 층마다 받고 풀어 둡니다. hello-world는 층이 하나뿐입니다 |
| `Digest: sha256:...` | 받은 이미지의 **다이제스트**(내용으로 계산한 지문). 내용이 한 글자라도 바뀌면 값이 바뀝니다 |
| `Status: Downloaded newer image ...` | 받기 끝 |

레이어와 다이제스트는 [이미지와 컨테이너](../part1-container/01-image-and-container)와 [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)에서 자세히 다룹니다.

### 2부: 컨테이너가 출력한 메시지

`Hello from Docker!`부터 끝까지는 **컨테이너 안의 프로그램이 출력한 글**입니다. 그 프로그램이 친절하게도 방금 Docker가 한 일을 네 단계로 설명해 줍니다.

| 단계 | 원문 | 뜻 |
|---|---|---|
| 1 | The Docker client contacted the Docker daemon. | CLI가 엔진(dockerd)에 요청을 보냈다 |
| 2 | The Docker daemon pulled the "hello-world" image from the Docker Hub. (amd64) | 엔진이 Docker Hub에서 이미지를 받았다. 이 PC의 CPU 아키텍처(`amd64`)에 맞는 것을 골랐다 |
| 3 | The Docker daemon created a new container from that image which runs the executable ... | 엔진이 이미지로 새 컨테이너를 만들고, 그 안의 실행 파일을 실행했다 |
| 4 | The Docker daemon streamed that output to the Docker client, which sent it to your terminal. | 엔진이 컨테이너의 출력을 CLI로 흘려보냈고, CLI가 터미널에 찍었다 |

이 네 단계를 [Docker 구성](./03-docker-architecture)의 부품과 맞춰 그리면 이렇습니다.

```mermaid
sequenceDiagram
  participant U as 사용자 터미널
  participant CLI as docker CLI
  participant D as dockerd
  participant H as Docker Hub
  participant C as containerd와 runc
  participant P as hello 프로세스
  U->>CLI: docker run --name dw-a-hello hello-world
  CLI->>D: 1단계 컨테이너 생성 요청
  D->>D: 로컬에 이미지 없음 확인
  D->>H: 2단계 hello-world latest 요청
  H-->>D: amd64용 레이어 전달
  D->>C: 3단계 컨테이너 생성과 시작
  C->>P: /hello 실행
  P-->>D: 안내 메시지 출력
  D-->>CLI: 4단계 출력 스트림 전달
  CLI-->>U: 화면에 메시지 표시
  P->>P: 출력 후 종료 코드 0
```

사용자가 명령을 치면 CLI가 dockerd에 요청을 보내고(1단계), dockerd는 이미지가 없으므로 Docker Hub에서 이 PC의 아키텍처에 맞는 레이어를 받습니다(2단계). 이어서 containerd와 runc가 컨테이너를 만들어 그 안의 `/hello` 프로그램을 실행하고(3단계), 프로그램의 출력은 dockerd와 CLI를 거쳐 터미널에 나옵니다(4단계). 프로그램은 메시지를 다 찍으면 스스로 끝납니다.

### 3부: 컨테이너는 끝나도 남는다

프로그램이 끝났으니 컨테이너도 사라졌을까요? 실행 중인 컨테이너만 보여 주는 `docker ps`에는 나오지 않지만, `-a`(all, 끝난 것 포함)를 붙이면 보입니다. `--filter name=dw-a-`는 이름에 `dw-a-`가 든 것만 골라 보는 옵션입니다.

```bash
docker ps -a --filter name=dw-a-hello
```

```text
CONTAINER ID   IMAGE         COMMAND    CREATED          STATUS                      PORTS     NAMES
f6f46e3b9d0f   hello-world   "/hello"   19 seconds ago   Exited (0) 10 seconds ago             dw-a-hello
```

| 열 | 값 | 뜻 |
|---|---|---|
| `CONTAINER ID` | `f6f46e3b9d0f` | 컨테이너 ID(앞 12자리). 실행할 때마다 다릅니다 |
| `IMAGE` | `hello-world` | 어떤 이미지로 만들었나 |
| `COMMAND` | `"/hello"` | 컨테이너가 실행한 명령. 이미지에 정해져 있던 기본 명령입니다 |
| `STATUS` | `Exited (0) 10 seconds ago` | **끝남(Exited)**, 종료 코드 `0`(정상 종료) |
| `NAMES` | `dw-a-hello` | 우리가 붙인 이름 |

컨테이너는 **메인 프로그램이 끝나면 같이 끝납니다.** `hello`는 메시지를 찍고 바로 끝나는 프로그램이므로 컨테이너도 곧바로 `Exited` 상태가 되었습니다. 끝난 컨테이너는 지우기 전까지 디스크에 남아 있어, 로그를 다시 보거나(`docker logs dw-a-hello`) 다시 시작할 수 있습니다. 컨테이너의 상태 변화는 [컨테이너 수명 주기](../part1-container/02-lifecycle)에서 다룹니다.

```mermaid
stateDiagram-v2
  [*] --> Created: docker run 생성
  Created --> Running: 시작
  Running --> Exited: /hello 끝남 종료 코드 0
  Exited --> [*]: docker rm
```

`docker run`은 컨테이너를 만들고(Created) 바로 시작합니다(Running). 프로그램이 끝나면 Exited가 되고, `docker rm`으로 지워야 사라집니다.

### 다 쓴 컨테이너 지우기

```bash
docker rm dw-a-hello
```

```text
dw-a-hello
```

지운 컨테이너의 이름이 출력됩니다. 다시 `docker ps -a --filter name=dw-a-hello`를 하면 제목 줄만 남습니다.

::: danger `docker rm`은 되돌릴 수 없습니다
지운 컨테이너와 그 안에서 만든 파일은 되살릴 수 없습니다. hello-world는 남길 것이 없지만, 데이터가 든 컨테이너를 지우기 전에는 [데이터 다루기](../part3-data/01-container-storage)에서 배우는 볼륨을 쓰고 있는지 확인합니다. 지울 때는 이름을 정확히 적고, 모든 컨테이너를 한 번에 지우는 명령은 쓰지 않습니다.
:::

### 두 번째 실행: 받기 단계가 없다

이번에는 `--rm`을 붙여, 끝나면 컨테이너를 **자동으로 지우게** 합니다. 출력 앞부분만 봅니다.

```bash
docker run --rm hello-world
```

```text

Hello from Docker!
This message shows that your installation appears to be working correctly.
...
```

`Unable to find image ...`와 `Pulling ...` 줄이 사라지고 바로 메시지가 나왔습니다. 이미지가 이미 PC에 있기 때문입니다. 한 번 받은 이미지는 지우기 전까지 다시 받지 않습니다(태그가 같으면 레지스트리에 새 버전이 올라와도 자동으로 받지 않습니다. 새로 받으려면 `docker pull hello-world`를 실행합니다).

`--rm`으로 실행했으므로 `docker ps -a`에 남지 않습니다. 실습에서는 `--rm`을 적극적으로 씁니다.

### hello-world 이미지 들여다보기

받은 이미지 목록에서 hello-world만 봅니다.

```bash
docker images hello-world
```

```text
REPOSITORY    TAG       IMAGE ID       CREATED        SIZE
hello-world   latest    e2ac70e7319a   8 months ago   10.1kB
```

- `SIZE`가 **10.1kB**입니다. 사진 한 장보다 작습니다. 운영체제 파일 없이, 메시지를 찍는 작은 실행 파일 하나만 들어 있기 때문입니다.
- `CREATED`는 내가 받은 시각이 아니라 이미지가 **만들어진** 시각입니다.

이미지가 어떻게 만들어졌는지 층별 기록을 봅니다.

```bash
docker image history hello-world
```

```text
IMAGE          CREATED        CREATED BY                SIZE      COMMENT
e2ac70e7319a   8 months ago   CMD ["/hello"]            0B        buildkit.dockerfile.v0
<missing>      8 months ago   COPY hello / # buildkit   10.1kB    buildkit.dockerfile.v0
```

아래에서 위로 읽습니다.

1. `COPY hello /`: `hello`라는 실행 파일 하나를 이미지의 `/`(루트)에 복사했습니다. 10.1kB가 전부 이 파일입니다.
2. `CMD ["/hello"]`: 컨테이너를 시작하면 기본으로 `/hello`를 실행하라고 정했습니다. 크기 0B, 설정만 바꾼 층입니다. `docker ps -a`의 `COMMAND "/hello"`가 여기서 왔습니다.

즉 hello-world 이미지의 Dockerfile은 사실상 두 줄짜리입니다. `FROM scratch`(아무것도 없는 빈 이미지에서 시작) 위에 이 두 줄을 얹은 모양입니다. Dockerfile은 [첫 Dockerfile](../part2-dockerfile/01-first-dockerfile)에서 직접 써 봅니다. `<missing>`은 오류가 아니라, 이 층이 내 PC에서 빌드된 것이 아니라서 따로 ID가 없다는 뜻입니다.

이미지의 플랫폼과 기본 명령을 `docker image inspect`로 확인합니다. `--format`에는 중괄호 두 쌍으로 감싼 Go 템플릿을 써서 원하는 값만 꺼냅니다.

```bash
docker image inspect hello-world --format "{{.Os}}/{{.Architecture}} {{.Config.Cmd}} {{.Size}}"
```

```text
linux/amd64 [/hello] 10072
```

- `linux/amd64`: Linux용, amd64(인텔 · AMD 64비트) CPU용 이미지입니다. 출력 메시지 2단계의 `(amd64)`와 같습니다. Apple Silicon Mac이면 `linux/arm64`가 나옵니다. Docker Hub의 hello-world는 여러 플랫폼용을 한 이름 아래 묶어 두고, 엔진이 내 PC에 맞는 것을 골라 받습니다.
- `[/hello]`: 기본 명령.
- `10072`: 바이트 단위 크기(약 10.1kB).

### 정리: hello-world가 증명한 것

`Hello from Docker!` 한 줄은 이 모든 것이 동작한다는 증거입니다.

```mermaid
flowchart LR
  a["CLI가 엔진에<br/>연결됨"] --> b["엔진이 인터넷으로<br/>Docker Hub에 접속"]
  b --> c["이미지를 받아<br/>저장함"]
  c --> d["containerd · runc가<br/>컨테이너를 만듦"]
  d --> e["컨테이너 출력이<br/>터미널까지 옴"]
```

CLI와 엔진의 연결, 엔진의 인터넷(레지스트리) 접속, 이미지 저장, 컨테이너 생성과 실행, 출력 전달까지 다섯 고리가 모두 이어져야 메시지가 보입니다. 그래서 hello-world는 설치 확인용으로 가장 먼저 실행하는 이미지입니다. 어느 단계에서 실패했는지는 오류 메시지로 구분할 수 있습니다(아래 "자주 하는 실수").

## 자주 하는 실수

### 1. 명령 이름을 잘못 쳤다

```bash
docker rn hello-world
```

```text
docker: 'rn' is not a docker command.
See 'docker --help'
```

- **원인**: `run`을 `rn`으로 잘못 쳤습니다. CLI가 엔진에 요청을 보내기 전에 스스로 거른 오류입니다.
- **해결**: `docker --help`로 명령 목록을 보고 철자를 고칩니다.

### 2. 이미지 이름을 잘못 쳤다

```bash
docker run hello-wrld
```

```text
Unable to find image 'hello-wrld:latest' locally
docker: Error response from daemon: pull access denied for hello-wrld, repository does not exist or may require 'docker login': denied: requested access to the resource is denied.
See 'docker run --help'.
```

- **원인**: `hello-wrld`라는 저장소는 Docker Hub에 없습니다. 레지스트리는 보안상 "없는 저장소"와 "권한이 없는 비공개 저장소"를 구분해 알려 주지 않으므로, 메시지가 "없거나 로그인이 필요하다"고 두 가지를 함께 말합니다.
- **해결**: 먼저 이미지 이름과 태그의 철자를 확인합니다. Docker Hub 웹 사이트에서 이름을 검색해 봅니다. 회사 비공개 레지스트리의 이미지라면 그때 `docker login`이 필요합니다.

### 3. 엔진이 꺼져 있다

```text
error during connect: Get "http://%2F%2F.%2Fpipe%2Fdw_not_running/v1.24/containers/json": open //./pipe/dw_not_running: The system cannot find the file specified.
```

- **원인**: 1단계(CLI → 엔진 연결)에서 실패했습니다. Docker Desktop이 꺼져 있거나 아직 시작 중입니다. (없는 파이프를 가리켜 재현한 출력이며, 실제로는 `docker_engine` 같은 파이프 이름이 나옵니다.)
- **해결**: Docker Desktop을 켜고 "Engine running"이 될 때까지 기다립니다.

### 4. 같은 이름으로 또 실행했다

```text
docker: Error response from daemon: Conflict. The container name "/dw-a-hello" is already in use by container "f6f46e3b9d0f...". You have to remove (or rename) that container to be able to reuse that name.
```

- **원인**: 끝난(`Exited`) 컨테이너도 이름을 계속 차지합니다. 첫 실행 후 `docker rm`을 하지 않고 같은 `--name`으로 다시 실행했습니다. (컨테이너 ID 뒷부분은 줄였습니다. 이 오류는 [컨테이너 수명 주기](../part1-container/02-lifecycle)에서 직접 재현합니다.)
- **해결**: `docker rm dw-a-hello`로 이전 컨테이너를 지우고 다시 실행합니다. 일회성 실행이라면 처음부터 `--rm`을 붙입니다.

### 5. 회사 네트워크에서 받기가 멈춘다

```text
Unable to find image 'hello-world:latest' locally
docker: Error response from daemon: Get "https://registry-1.docker.io/v2/": net/http: request canceled while waiting for connection
```

- **원인**: 2단계(엔진 → Docker Hub)에서 실패했습니다. 방화벽 · 프록시가 접속을 막고 있습니다. (이 위키 환경에서는 재현하지 않았습니다.)
- **해결**: [설치하기](./04-install)의 "회사 네트워크" 항목처럼 프록시 설정이나 사내 레지스트리 사용을 담당 부서에 확인합니다.

## 직접 해 보기

### 문제 1 ⭐ 첫 컨테이너

`docker run --name dw-a-hello hello-world`를 실행하고, 출력에서 "이미지를 받는 부분"과 "컨테이너가 출력한 부분"의 경계를 찾아 보세요. 확인한 뒤 컨테이너를 지웁니다.

::: details 정답 보기
`Status: Downloaded newer image for hello-world:latest`까지가 엔진이 이미지를 받으며 보여 준 부분이고, 빈 줄 다음의 `Hello from Docker!`부터가 컨테이너 안의 `/hello` 프로그램이 출력한 부분입니다. 이미 이미지가 있으면 앞부분 없이 바로 메시지가 나옵니다.

```bash
docker rm dw-a-hello
```
:::

### 문제 2 ⭐ 끝난 컨테이너 찾기

`--rm` 없이, 이름 없이 `docker run hello-world`를 실행한 뒤 `docker ps`와 `docker ps -a`의 차이를 확인해 보세요. Docker가 붙인 이름은 무엇인가요?

::: details 정답 보기
`docker ps`에는 아무것도 없고, `docker ps -a`에는 `Exited (0)` 상태의 컨테이너가 보입니다. `NAMES` 열에 `happy_turing`처럼 형용사_과학자이름 모양의 무작위 이름이 붙어 있습니다. 실행할 때마다 다릅니다. 다 봤으면 그 이름으로 `docker rm 무작위이름`을 실행해 지웁니다. 이런 일이 쌓이지 않도록 일회성 실행에는 `--rm`을 붙입니다.
:::

### 문제 3 ⭐⭐ 로그 다시 보기

`docker run --name dw-a-hello hello-world`로 실행한 뒤, 컨테이너가 끝난 상태에서 `docker logs dw-a-hello`를 실행해 보세요. 무엇이 나오나요? 확인한 뒤 지웁니다.

::: details 정답 보기
처음 실행할 때 화면에 나왔던 `Hello from Docker!` 메시지가 다시 나옵니다. 컨테이너의 출력은 엔진이 기록해 두므로, 컨테이너가 끝난 뒤에도 지우기 전까지는 다시 볼 수 있습니다. 이미지를 받는 부분(`Pulling ...`)은 엔진이 CLI에 보여 준 것이라 로그에 없습니다.

```bash
docker logs dw-a-hello
docker rm dw-a-hello
```
:::

### 문제 4 ⭐⭐ 종료 코드 확인

`docker run --rm alpine:3.20 sh -c "exit 3"`을 실행한 뒤 바로 종료 코드를 확인해 보세요. bash는 `echo $?`, PowerShell은 `$LASTEXITCODE`입니다.

:::: details 정답 보기
::: code-group

```bash [bash]
docker run --rm alpine:3.20 sh -c "exit 3"
echo $?
```

```powershell [PowerShell]
docker run --rm alpine:3.20 sh -c "exit 3"
$LASTEXITCODE
```

:::

`3`이 나옵니다. `docker run`은 컨테이너 메인 프로그램의 종료 코드를 그대로 돌려줍니다. hello-world의 `Exited (0)`은 0번, 즉 정상 종료였다는 뜻입니다. 스크립트에서 이 값으로 성공 · 실패를 판단할 수 있습니다.
::::

### 문제 5 ⭐⭐⭐ 이미지 정체 밝히기

`docker image history`와 `docker image inspect`로 `alpine:3.20` 이미지의 층 수, 크기, 기본 명령, 플랫폼을 알아내고 hello-world와 비교해 보세요.

::: details 정답 보기
```bash
docker image history alpine:3.20
docker image inspect alpine:3.20 --format "{{.Os}}/{{.Architecture}} {{.Config.Cmd}} {{.Size}}"
```

alpine은 파일 층(`ADD alpine-minirootfs-... /`)과 기본 명령 층(`CMD ["/bin/sh"]`)으로 되어 있고, 크기는 약 7.8MB, 기본 명령은 `/bin/sh`, 플랫폼은 이 위키 환경에서 `linux/amd64`입니다. hello-world(실행 파일 하나, 10.1kB)와 달리 셸 · 패키지 관리자 같은 Linux 사용자 영역 파일이 들어 있어서 `sh`, `ls`, `cat` 같은 명령을 컨테이너 안에서 실행할 수 있습니다. 층의 정확한 내용과 크기는 받은 시점에 따라 조금 다릅니다.
:::

## 확인 퀴즈

1. `Unable to find image 'hello-world:latest' locally`는 오류인가요?
2. hello-world 컨테이너가 실행 직후 `Exited` 상태가 되는 이유는 무엇인가요?
3. 같은 이미지로 두 번째 실행했을 때 `Pulling` 줄이 나오지 않는 이유는 무엇인가요?
4. `--rm` 옵션은 무엇을 하나요?
5. `pull access denied ... repository does not exist or may require 'docker login'` 오류가 났을 때 가장 먼저 확인할 것은 무엇인가요?

::: details 정답 보기
1. 아닙니다. PC에 이미지가 없어서 레지스트리에서 받겠다는 안내입니다.
2. 컨테이너는 메인 프로그램이 끝나면 같이 끝나는데, `/hello`는 메시지를 출력하고 바로 끝나는 프로그램이기 때문입니다.
3. 이미지가 이미 PC에 저장되어 있기 때문입니다. 새로 받으려면 `docker pull`을 직접 실행합니다.
4. 컨테이너가 끝나면 자동으로 지웁니다. 끝난 컨테이너가 쌓이지 않습니다.
5. 이미지 이름과 태그의 철자입니다. 비공개 저장소라면 그다음에 로그인 여부를 확인합니다.
:::

## 정리

- `docker run hello-world`는 **CLI → 엔진 → 레지스트리 → containerd · runc → 출력 전달**의 모든 고리를 한 번에 확인합니다.
- 처음에는 이미지를 받고(pull), 다음부터는 PC에 저장된 이미지를 씁니다.
- 컨테이너는 메인 프로그램이 끝나면 `Exited`가 되고, **지우기 전까지 남습니다.** `docker ps -a`로 보고 `docker rm`으로 지웁니다.
- 일회성 실행에는 `--rm`을 붙이고, 오래 쓸 컨테이너에는 `--name`으로 이름을 붙입니다.
- `docker image history`와 `docker image inspect`로 이미지의 층 · 기본 명령 · 플랫폼을 볼 수 있습니다.

## 다음 단계

Part 0을 마쳤습니다. [이미지와 컨테이너: 붕어빵 틀과 붕어빵](../part1-container/01-image-and-container)에서 이미지와 컨테이너의 관계를 더 깊이 보고, 오래 도는 컨테이너를 다루기 시작합니다.
