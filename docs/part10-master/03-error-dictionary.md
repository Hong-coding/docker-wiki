---
title: 자주 만나는 오류 메시지 사전
---

# 자주 만나는 오류 메시지 사전

<LessonMeta level="마스터" :minutes="60" prev="WSL2 메모리·디스크, CRLF 줄바꿈, exec format error, 빌드 캐시와 빌드 컨텍스트, 프록시·DNS 문제를 배웠습니다." />

## 이번에 배울 것

- 오류 문장을 **어느 단계에서 난 오류인지**(CLI·데몬·런타임·빌드·Compose·앱)로 나눠 읽는 법
- 자주 만나는 오류 문장 30개의 원인과 해결
- 이 위키 환경에서 직접 재현한 오류는 **[재현]** 표시와 함께 실제 문장을 그대로 실었습니다. 표시가 없는 항목은 재현하지 않고 공식 문서와 일반적인 사례를 바탕으로 설명한 것이며, 문장이 Docker 버전에 따라 조금 다를 수 있습니다.

## 먼저 알아 둘 것

이 레슨은 처음부터 끝까지 읽기보다 **찾아보는 사전**으로 씁니다. 브라우저의 페이지 내 검색(Ctrl+F)에 오류 문장의 핵심 낱말(`already in use`, `not found`, `denied`)을 넣어 찾습니다. 진단 순서는 [트러블슈팅](./01-troubleshooting), Windows·빌드 문제의 배경은 [Windows · WSL2와 빌드 문제 해결](./02-wsl2-build-issues)에 있습니다.

## 비유로 이해하기

택배가 오지 않았을 때 "어디서 멈췄는지"를 먼저 확인하는 것과 같습니다. 주문서를 잘못 썼는지(CLI), 물류 센터가 거절했는지(데몬), 배송 기사가 문 앞에서 못 들어갔는지(런타임), 받은 사람이 상자를 열다 다쳤는지(앱)에 따라 연락할 곳이 다릅니다. 오류 문장의 **앞부분**이 그 단계를 알려 줍니다.

## 개념 설명

### 오류 문장의 단계 읽기

```mermaid
flowchart LR
  cli["docker CLI<br/>docker: ... See --help"] --> dmn["Docker 데몬<br/>Error response from daemon"]
  dmn --> rt["런타임 runc<br/>OCI runtime create failed"]
  rt --> app["앱<br/>docker logs에만 보임"]
  bld["빌드 BuildKit<br/>ERROR: failed to solve"] --> dmn
  cmp["Compose<br/>validating · yaml · service"] --> dmn
```

| 문장 앞부분 | 단계 | 뜻 |
|---|---|---|
| `docker: ... See 'docker run --help'.` | CLI | 명령 자체(옵션·이름 형식)가 잘못됨. 엔진까지 가지도 않았거나 엔진의 거절을 CLI가 전달 |
| `error during connect` | CLI → 데몬 연결 | 엔진에 연결조차 못 함 |
| `Error response from daemon:` | 데몬 | 엔진이 요청을 거절함(이름·포트 충돌, 없는 대상 등) |
| `OCI runtime create failed`, `runc create failed` | 런타임 | 컨테이너 프로세스를 띄우는 순간 실패(실행 파일, 권한, 마운트) |
| `ERROR: failed to solve:` | 빌드 | BuildKit이 Dockerfile을 처리하다 실패 |
| `validating ...`, `yaml: line N`, `service "..."` | Compose | compose.yaml 문법·구조 오류 |
| 아무것도 없음, 종료 코드만 | 앱 | `docker logs`와 종료 코드를 봐야 함 |

도식과 표는 문장 앞부분이 단계를 알려 준다는 것을 보여 줍니다. CLI 단계 오류는 명령을 고치고, 데몬 단계는 엔진 안의 상태(이미 있는 이름, 쓰는 포트)를 확인하고, 런타임 단계는 이미지 안의 실행 파일과 마운트를, 빌드 단계는 Dockerfile을, 앱 단계는 로그를 봅니다.

::: tip 마지막 콜론 뒤를 읽습니다
런타임 오류는 `failed to create task ...: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "nosuchcmd": executable file not found in $PATH: unknown`처럼 길게 이어집니다. 앞부분은 "어느 계층을 거쳤는지"일 뿐이고, 진짜 원인은 **뒤쪽**(`executable file not found in $PATH`)에 있습니다.
:::

### 한눈에 보는 목록

| 번호 | 핵심 낱말 | 분류 | 재현 |
|---|---|---|---|
| 1 | `port is already allocated` | 포트 | 재현 |
| 2 | `ports are not available` | 포트(Windows) | |
| 3 | `The container name ... is already in use` | 이름 | 재현 |
| 4 | `container is running: stop the container before removing` | 삭제 | 재현 |
| 5 | `No such container` | 대상 없음 | 재현 |
| 6 | `container ... is not running` | exec | 재현 |
| 7 | `invalid reference format` | 이름 형식 | 재현 |
| 8 | `manifest unknown` | 이미지 받기 | 재현 |
| 9 | `pull access denied` | 이미지 받기 | 재현 |
| 10 | `toomanyrequests` | 이미지 받기 | |
| 11 | `error during connect` / `Cannot connect to the Docker daemon` | 엔진 연결 | 재현(다른 형태) |
| 12 | `executable file not found in $PATH` | 런타임 | 재현 |
| 13 | `exec: ... permission denied` | 런타임 | 재현 |
| 14 | `exec ... no such file or directory` | 런타임(CRLF) | 재현 |
| 15 | `exec format error` | 런타임 | 재현 |
| 16 | `the input device is not a TTY` | CLI | 재현 |
| 17 | `bind source path does not exist` | 마운트 | 재현 |
| 18 | `Permission denied`(파일 쓰기) | 권한 | 재현 |
| 19 | `Read-only file system` | 권한 | 재현 |
| 20 | `volume is in use` | 볼륨 | 재현 |
| 21 | `network ... not found` | 네트워크 | 재현 |
| 22 | `conflict: unable to remove repository reference` | 이미지 삭제 | 재현 |
| 23 | `failed to read dockerfile` | 빌드 | 재현 |
| 24 | `failed to compute cache key ... not found` | 빌드 | 재현 |
| 25 | `did not complete successfully: exit code` | 빌드 | 재현 |
| 26 | `no configuration file provided` | Compose | 재현 |
| 27 | `Additional property ... is not allowed` | Compose | 재현 |
| 28 | `found character that cannot start any token` | Compose | 재현 |
| 29 | `refers to undefined volume` | Compose | 재현 |
| 30 | `the attribute version is obsolete` | Compose 경고 | |
| 31 | `no space left on device` | 디스크 | |
| 32 | `x509: certificate signed by unknown authority` | 네트워크·인증서 | |
| 33 | `denied: requested access to the resource is denied`(push) | 레지스트리 | |
| 34 | `Empty reply from server` / `Connection refused`(접속) | 앱 바인딩 | 재현 |
| 35 | 종료 코드 137 + `OOMKilled: true` | 메모리 | 재현 |

### 포트·이름·대상

#### 1. port is already allocated [재현]

```text
docker: Error response from daemon: driver failed programming external connectivity on endpoint dw-g-web2 (0dd7826ef7411f7cf61c1042a1ccbcd2dfa7db4570bfe60163d925ff3a5a740d): Bind for 0.0.0.0:9380 failed: port is already allocated.
```

- **원인**: 같은 호스트 포트를 다른 컨테이너가 이미 쓰고 있습니다.
- **해결**: `docker ps --filter publish=9380`으로 주인을 찾아 멈추거나, 다른 호스트 포트를 씁니다. 실패한 컨테이너는 `Created`로 남으니 `docker rm`으로 지웁니다.

#### 2. ports are not available

```text
Error response from daemon: Ports are not available: exposing port TCP 0.0.0.0:9380 -> 0.0.0.0:0: listen tcp 0.0.0.0:9380: bind: ...
```

- **원인**: Docker Desktop이 Windows·macOS 쪽 포트를 열지 못했습니다. 다른 프로그램이 쓰고 있거나, Windows가 예약해 둔 포트 범위(Hyper-V·WSL이 잡아 두는 동적 범위)에 걸렸습니다. 끝부분의 운영체제 메시지가 원인을 말해 줍니다.
- **해결**: `netstat -ano`, `Get-NetTCPConnection -LocalPort 9380`으로 주인을 찾습니다. 예약 범위는 `netsh interface ipv4 show excludedportrange protocol=tcp`로 볼 수 있습니다. 그 범위를 피해 포트를 고릅니다.
- 이 위키 환경에서는 같은 상황(Windows 프로그램이 포트를 쓰는 중)에서 이 오류가 나지 않고 컨테이너가 떴습니다. Docker Desktop 버전과 IPv4·IPv6 바인딩에 따라 다르게 동작합니다.

#### 3. The container name is already in use [재현]

```text
docker: Error response from daemon: Conflict. The container name "/dw-g-web1" is already in use by container "6f362d8570a857068337de0bb07c944323963e9bc2043df13cf87e13953ef74c". You have to remove (or rename) that container to be able to reuse that name.
See 'docker run --help'.
```

- **원인**: 같은 이름의 컨테이너가 있습니다. **멈춘 컨테이너도** 이름을 차지합니다.
- **해결**: `docker rm dw-g-web1` 또는 `docker rename`. 다음부터는 `--rm`을 씁니다.

#### 4. container is running: stop the container before removing [재현]

```text
Error response from daemon: cannot remove container "/dw-g-web1": container is running: stop the container before removing or force remove
```

- **원인**: 실행 중인 컨테이너를 `docker rm`했습니다.
- **해결**: `docker stop` 후 `docker rm`, 또는 `docker rm -f`(강제, 되돌릴 수 없음).

#### 5. No such container [재현]

```text
Error response from daemon: No such container: dw-g-nope
```

- **원인**: 이름 오타, 이미 지운 컨테이너(`--rm`으로 실행해서 끝나자마자 지워짐), Compose가 붙인 실제 이름(`프로젝트-서비스-1`)과 다른 이름 사용.
- **해결**: `docker ps -a`로 실제 이름을 확인합니다. Compose라면 `docker compose logs 서비스이름`처럼 서비스 이름을 씁니다.

#### 6. container is not running [재현]

```text
Error response from daemon: container dc2148d288958b2d792b174047993d6e92d6adac06c69d58d73a48a1f6b1d02d is not running
```

- **원인**: 멈춘 컨테이너에 `docker exec`를 했습니다.
- **해결**: 먼저 `docker logs`로 왜 멈췄는지 봅니다. 파일을 보고 싶으면 같은 이미지로 `docker run --rm -it --entrypoint sh <이미지>`를 띄웁니다.

### 이미지 이름과 받기

#### 7. invalid reference format [재현]

```text
docker: invalid reference format: repository name (library/dw-g-Web) must be lowercase.
See 'docker run --help'.
```

- **원인**: 이미지 이름에 대문자, 공백, 잘못된 기호가 있습니다. 변수가 비어 `:1.0`만 남은 경우(`docker run $IMAGE:1.0`)에도 같은 계열 오류가 납니다.
- **해결**: 저장소 이름은 소문자·숫자·`-`·`_`·`.`·`/`만 씁니다. 스크립트라면 변수 값이 비지 않았는지 확인합니다.

#### 8. manifest unknown [재현]

```text
Error response from daemon: manifest for alpine:9.99 not found: manifest unknown: manifest unknown
```

- **원인**: 저장소는 있는데 **그 태그가 없습니다**. 오타, 삭제된 태그, 내 CPU 아키텍처용 이미지가 없는 경우도 있습니다.
- **해결**: Docker Hub 페이지나 레지스트리에서 태그 목록을 확인합니다. [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)를 봅니다.

#### 9. pull access denied [재현]

```text
Error response from daemon: pull access denied for dw-g-nothing, repository does not exist or may require 'docker login': denied: requested access to the resource is denied
```

- **원인**: 저장소가 없거나, 비공개 저장소인데 로그인하지 않았습니다. 로컬에서 빌드한 이미지 이름을 오타 내면 Docker가 Docker Hub에서 찾으려다 이 오류를 냅니다.
- **해결**: `docker images`로 로컬 이름을 확인하고, 비공개 저장소라면 `docker login 레지스트리주소`. 비밀번호 대신 액세스 토큰을 `--password-stdin`으로 넘깁니다.

#### 10. toomanyrequests

```text
toomanyrequests: You have reached your pull rate limit. ...
```

- **원인**: Docker Hub의 익명·무료 계정 이미지 받기 횟수 제한에 걸렸습니다. 사무실처럼 여러 PC가 공인 IP 하나를 함께 쓰면 금방 걸립니다. 제한 수치는 Docker 정책에 따라 바뀌므로 공식 문서(Docker Hub usage and limits)에서 확인합니다.
- **해결**: `docker login`으로 로그인해 계정 한도를 쓰고, 사내 미러·프록시 레지스트리를 두며, CI에서 같은 이미지를 반복해 받지 않도록 캐시합니다. 이 위키 환경에서는 재현하지 않았습니다.

### 엔진 연결

#### 11. error during connect / Cannot connect to the Docker daemon [재현(다른 형태)]

이 위키 환경에서는 엔진을 끌 수 없어서, 아무것도 없는 주소로 접속을 시도해 같은 계열 오류를 재현했습니다.

```bash
docker -H tcp://127.0.0.1:9399 ps
```

```text
error during connect: Get "http://127.0.0.1:9399/v1.24/containers/json": dial tcp 127.0.0.1:9399: connectex: No connection could be made because the target machine actively refused it.
```

Docker Desktop이 꺼진 Windows에서는 주로 `open //./pipe/docker_engine: The system cannot find the file specified` 형태가, 리눅스에서는 `Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?` 형태가 나옵니다.

- **원인**: Docker Desktop이 꺼져 있거나 아직 시작 중, 리눅스에서 `dockerd` 서비스가 멈춤, `DOCKER_HOST` 환경 변수나 `docker context`가 엉뚱한 곳을 가리킴, 리눅스에서 `docker` 그룹 권한이 없음(`permission denied while trying to connect to the Docker daemon socket`).
- **해결**: Docker Desktop 상태를 확인하고, `docker context ls`로 현재 컨텍스트를, `echo $DOCKER_HOST`(PowerShell은 `$env:DOCKER_HOST`)로 환경 변수를 확인합니다. 리눅스 권한 문제는 사용자를 `docker` 그룹에 넣되, 그 그룹은 사실상 root 권한과 같다는 점을 알고 씁니다.

### 런타임(컨테이너 시작)

#### 12. executable file not found in $PATH [재현]

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "nosuchcmd": executable file not found in $PATH: unknown.
```

- **원인**: 실행할 프로그램이 이미지에 없습니다. alpine에서 `bash`, slim 이미지에서 `curl`, 명령 오타가 흔합니다. `CMD ["npm start"]`처럼 exec 형식에서 명령과 인자를 한 문자열에 넣어도 `"npm start"`라는 이름의 파일을 찾다 실패합니다.
- **해결**: `sh` 사용, 필요한 패키지 설치, exec 형식은 `["npm", "start"]`처럼 나눠 씁니다. 종료 코드 127.

#### 13. exec: ... permission denied [재현]

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "/etc/hosts": permission denied: unknown.
```

- **원인**: 실행 권한이 없는 파일(또는 폴더)을 실행하려 했습니다. Windows에서 복사한 스크립트는 실행 권한이 없을 수 있습니다.
- **해결**: Dockerfile에 `RUN chmod +x 파일` 또는 `COPY --chmod=755`. 종료 코드 126.

#### 14. exec ... no such file or directory [재현]

```text
exec /entrypoint.sh: no such file or directory
```

- **원인**: 파일이 있는데도 나온다면 CRLF 줄바꿈(shebang이 `/bin/sh\r`), 또는 shebang의 인터프리터(`/bin/bash`)가 이미지에 없음, 또는 glibc용 바이너리를 musl 기반 alpine에서 실행(필요한 로더가 없음).
- **해결**: LF로 저장, `.gitattributes`에 `*.sh text eol=lf`, 필요하면 `RUN sed -i 's/\r$//' 파일`. 자세한 재현은 [Windows · WSL2와 빌드 문제 해결](./02-wsl2-build-issues).

#### 15. exec format error [재현]

```text
exec /entrypoint.sh: exec format error
```

- **원인**: 스크립트에 shebang이 없음, 또는 다른 CPU 아키텍처(arm64·amd64)용 실행 파일.
- **해결**: 첫 줄에 `#!/bin/sh`, 또는 `--platform`을 맞춰 다시 빌드합니다.

#### 16. the input device is not a TTY [재현]

```text
the input device is not a TTY.  If you are using mintty, try prefixing the command with 'winpty'
```

- **원인**: `-t`(가상 터미널 할당)를 줬는데 명령을 실행한 곳이 터미널이 아닙니다. 스크립트·CI·파이프, 그리고 Windows의 Git Bash(mintty)에서 자주 봅니다.
- **해결**: 스크립트·CI에서는 `-it`를 빼거나 `-i`만 씁니다. Git Bash에서 대화형으로 쓰려면 메시지대로 `winpty docker run -it ...`를 쓰거나 PowerShell·Windows Terminal을 씁니다.

### 마운트·권한·볼륨·네트워크

#### 17. bind source path does not exist [재현]

```text
docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /dw-g-nope.
See 'docker run --help'.
```

- **원인**: `--mount type=bind`의 호스트 경로가 없습니다. 오타, 상대 경로를 쓴 경우, PowerShell에서 `$(pwd)` 같은 bash 문법을 쓴 경우가 흔합니다.
- **해결**: 절대 경로를 쓰고, bash는 `"$(pwd)"`, PowerShell은 `"${PWD}"`. `-v`는 없는 경로를 빈 폴더로 만들어 버리므로 오히려 실수를 숨깁니다.

#### 18. Permission denied (파일 쓰기) [재현]

```text
touch: /data/a.txt: Permission denied
```

- **원인**: 비루트 사용자(UID 1000 등)로 root 소유 폴더(새 볼륨, 리눅스 호스트 폴더)에 씁니다.
- **해결**: 이미지에서 `chown`해 두거나, 볼륨 주인을 한 번 바꾸거나, 호스트 폴더 주인을 컨테이너 UID에 맞춥니다. `chmod 777`은 피합니다. [트러블슈팅](./01-troubleshooting)의 권한 절을 봅니다.

#### 19. Read-only file system [재현]

```text
touch: /site/b.txt: Read-only file system
```

- **원인**: `:ro`로 붙인 마운트나 `--read-only` 컨테이너의 루트 파일 시스템에 쓰려 했습니다.
- **해결**: 쓰기 경로를 볼륨이나 `--tmpfs /tmp`로 따로 줍니다. 의도하지 않았다면 `:ro`를 뺍니다.

#### 20. volume is in use [재현]

```text
Error response from daemon: remove dw-g-data: volume is in use - [cee1eb64c155e63d2c50d2cf854a009fad4c40ae6aa22a4d4ac5b41d030412bd]
```

- **원인**: 그 볼륨을 쓰는 컨테이너가 있습니다. **멈춘 컨테이너도** 볼륨을 잡고 있습니다. 대괄호 안이 그 컨테이너 ID입니다.
- **해결**: `docker ps -a --filter volume=dw-g-data`로 컨테이너를 찾아 지운 뒤 볼륨을 지웁니다.

::: danger
`docker volume rm`은 데이터를 되돌릴 수 없게 지웁니다. 필요하면 먼저 [볼륨 백업과 복원](../part3-data/04-backup-restore)을 합니다.
:::

#### 21. network ... not found [재현]

```text
Error response from daemon: network dw-g-net not found
```

- **원인**: 네트워크 이름 오타, 아직 만들지 않음, Compose가 붙인 실제 이름(`프로젝트_네트워크`)과 다름.
- **해결**: `docker network ls`로 실제 이름을 확인하고 `docker network create`로 만듭니다.

#### 22. conflict: unable to remove repository reference [재현]

```text
Error response from daemon: conflict: unable to remove repository reference "dw-g-crlf:1.0" (must force) - container e94175ac5db8 is using its referenced image 24aa9d88db52
```

- **원인**: 그 이미지로 만든 컨테이너(멈춘 것 포함)가 남아 있습니다.
- **해결**: 메시지에 나온 컨테이너를 먼저 지우고 이미지를 지웁니다. `-f`로 강제할 수 있지만 남은 컨테이너가 이름 없는 이미지를 가리키게 되어 헷갈립니다.

### 빌드

#### 23. failed to read dockerfile [재현]

```text
ERROR: failed to solve: failed to read dockerfile: open Dockerfile: no such file or directory
```

- **원인**: 빌드 컨텍스트 폴더에 `Dockerfile`이 없습니다. 이름이 `dockerfile`(소문자, 리눅스는 대소문자 구분), `Dockerfile.txt`(메모장이 붙인 확장자), 다른 이름(`Dockerfile.dev`)인 경우도 있습니다.
- **해결**: `-f 경로/Dockerfile.dev`로 파일을 지정하거나 이름을 바로잡습니다.

#### 24. failed to compute cache key ... not found [재현]

```text
ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref 8be559d7-6eae-4849-baa8-419ae42d4c51::snsexlcdnas5vfeyinqijt4gp: "/nope.txt": not found
```

- **원인**: `COPY`·`ADD`할 파일이 빌드 컨텍스트에 없습니다. `.dockerignore`가 빼고 있거나, 컨텍스트 밖의 파일(`COPY ../x`)을 가리키는 경우가 흔합니다.
- **해결**: 경로는 **빌드 컨텍스트 기준**입니다. `.dockerignore`를 확인하고, 필요한 파일이 컨텍스트 안에 오도록 빌드 위치를 바꿉니다.

#### 25. did not complete successfully: exit code [재현]

```text
ERROR: failed to solve: process "/bin/sh -c apk add --no-cache nosuchpkg-dw" did not complete successfully: exit code: 1
```

- **원인**: `RUN` 명령이 실패했습니다. 이 문장 자체는 결과일 뿐이고, 원인은 **바로 위에 찍힌 그 명령의 출력**에 있습니다(패키지 이름 오타, 네트워크·프록시, 테스트 실패 등).
- **해결**: `--progress=plain`으로 빌드해 전체 출력을 보고, 같은 베이스 이미지로 `docker run --rm -it alpine:3.20 sh`를 띄워 명령을 손으로 실행해 봅니다.

### Compose

#### 26. no configuration file provided: not found [재현]

```text
no configuration file provided: not found
```

- **원인**: 현재 폴더(와 상위 폴더)에 `compose.yaml`·`compose.yml`·`docker-compose.yaml`·`docker-compose.yml`이 없습니다.
- **해결**: compose 파일이 있는 폴더로 이동하거나 `-f 경로/compose.yaml`을 줍니다.

#### 27. Additional property ... is not allowed [재현]

```text
validating C:\docker-practice\...\compose.yaml: services.web Additional property prots is not allowed
```

- **원인**: 키 이름 오타(`prots`), 또는 들여쓰기가 틀려 키가 엉뚱한 위치에 들어감.
- **해결**: `docker compose config`로 미리 검사합니다. 위치(`services.web`)와 키 이름이 함께 나오므로 그곳을 고칩니다.

#### 28. found character that cannot start any token [재현]

```text
yaml: line 4: found character that cannot start any token
```

- **원인**: YAML 들여쓰기에 **탭**을 썼습니다. YAML은 스페이스만 허용합니다.
- **해결**: 에디터에서 탭을 스페이스(2칸)로 바꿉니다. 줄 번호가 함께 나오니 그 줄을 봅니다.

#### 29. refers to undefined volume [재현]

```text
service "web" refers to undefined volume dw-g-cdata: invalid compose project
```

- **원인**: 서비스에서 이름 있는 볼륨을 썼는데 최상위 `volumes:`에 선언하지 않았습니다.
- **해결**: 파일 끝에 최상위 `volumes:` 아래 `dw-g-cdata:`를 추가합니다. 바인드 마운트를 의도했다면 `./data:/data`처럼 `./`로 시작하는 경로를 씁니다.

#### 30. the attribute version is obsolete

```text
WARN[0000] ...compose.yaml: the attribute `version` is obsolete, it will be ignored, please remove it to avoid potential confusion
```

- **원인**: compose 파일 맨 위의 `version: "3.8"` 같은 키입니다. Compose v2는 이 키를 쓰지 않습니다.
- **해결**: `version:` 줄을 지웁니다. 이 경고는 이 위키의 기준 버전(Compose v2.24.5)에서는 나오지 않았고 그보다 새로운 Compose v2에서 나옵니다. 경고일 뿐 실행은 됩니다.

### 디스크·인증서·레지스트리·접속

#### 31. no space left on device

- **원인**: Docker의 저장 공간(리눅스는 `/var/lib/docker`가 있는 디스크, Docker Desktop은 가상 디스크)이 가득 찼습니다. 빌드 중, 이미지 받기 중, 컨테이너 로그가 끝없이 쌓일 때 납니다.
- **해결**: `docker system df`로 무엇이 큰지 보고, 내 것부터 이름으로 지웁니다. 로그가 원인이면 [로그 회전](../part6-operations/01-logging)을 설정합니다. 전체 정리 명령은 다른 프로젝트의 자원도 지우므로 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)를 먼저 읽습니다. 이 위키 환경에서는 재현하지 않았습니다.

#### 32. x509: certificate signed by unknown authority

- **원인**: 회사 프록시·보안 장비가 HTTPS를 가로채 사내 인증서로 다시 서명했거나, 사설 레지스트리가 자체 서명 인증서를 씁니다.
- **해결**: 사내 루트 인증서를 Docker(엔진)와 이미지 안(빌드 시 `RUN`의 패키지 설치용)에 각각 신뢰하도록 추가합니다. 방법은 IT 담당 부서의 안내를 따릅니다. 검증을 끄는 `insecure-registries`는 테스트용 로컬 레지스트리 외에는 쓰지 않습니다. 이 위키 환경에서는 재현하지 않았습니다.

#### 33. denied: requested access to the resource is denied (push)

- **원인**: 로그인하지 않았거나, 내 계정·조직이 아닌 저장소 이름으로 push했습니다. Docker Hub는 `계정이름/저장소` 형식이어야 합니다.
- **해결**: `docker tag`로 `계정이름/저장소:태그`를 붙이고 `docker login` 후 push합니다. 토큰 권한(읽기 전용 토큰인지)도 확인합니다. 이 위키는 외부 레지스트리에 push하지 않으므로 재현하지 않았습니다. [레지스트리와 서버 배포 흐름](../part8-practice/05-registry-deploy)을 봅니다.

#### 34. Empty reply from server / Connection refused [재현]

```text
curl: (52) Empty reply from server
```

- **원인**: 포트 매핑은 있지만 앱이 컨테이너 안에서 `127.0.0.1`에만 묶여 있거나, 매핑한 컨테이너 포트와 앱의 실제 포트가 다르거나, 앱이 아직 시작 중입니다. `Connection refused`는 호스트 포트에 아무것도 연결되지 않았을 때 주로 봅니다.
- **해결**: `docker port <이름>`으로 매핑을, `docker exec <이름> netstat -tln`으로 앱이 듣는 주소·포트를 봅니다. 앱을 `0.0.0.0`에서 듣게 합니다.

#### 35. 종료 코드 137 + OOMKilled true [재현]

```text
Status=exited ExitCode=137 OOMKilled=true
```

- **원인**: 메모리 한도(`--memory`, Compose의 `mem_limit`·`deploy.resources.limits.memory`)를 넘었습니다. 화면에는 오류 문장이 없습니다.
- **해결**: 한도를 올리거나 앱의 메모리 사용을 줄입니다. JVM은 `-XX:MaxRAMPercentage`로 힙을 컨테이너 한도에 맞춥니다. [리소스 제한](../part6-operations/02-resource-limits)을 봅니다.

### 사전에 없는 오류를 만났을 때

1. 문장 앞부분으로 단계(CLI·데몬·런타임·빌드·Compose·앱)를 정합니다.
2. 마지막 콜론 뒤의 핵심 문장을 따옴표로 묶어 검색합니다. 컨테이너 ID·경로·시각처럼 내 환경에만 있는 부분은 빼고 검색합니다.
3. 공식 문서(docs.docker.com)와 해당 이미지의 Docker Hub 페이지, 앱의 공식 문서를 먼저 봅니다.
4. 남에게 물을 때는 명령, 전체 오류 문장, `docker version`, 운영체제를 함께 적습니다. 이때 호스트 이름·사용자 이름·사내 주소·토큰은 가립니다.

```mermaid
flowchart TD
  e["처음 보는 오류"] --> s1["단계 정하기<br/>앞부분 읽기"]
  s1 --> s2["핵심 문장 추출<br/>ID · 경로 제거"]
  s2 --> s3["공식 문서 · 이미지 문서 검색"]
  s3 --> s4{"해결됨"}
  s4 -->|"아니오"| s5["재현 최소화<br/>명령 · 버전 · OS 정리"]
  s5 --> s6["질문하기<br/>민감 정보 가림"]
  s4 -->|"예"| s7["메모 남기기<br/>현상 · 원인 · 조치"]
```

처음 보는 오류는 단계를 정하고, 핵심 문장만 뽑아 공식 문서부터 찾고, 그래도 안 되면 재현 과정을 최소로 줄여 민감 정보를 가린 채 질문합니다. 해결했으면 메모를 남깁니다.

## 자주 하는 실수

### 1. 오류 문장의 첫 줄만 보고 검색함

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: ...
```

- **원인**: 앞부분은 거의 모든 런타임 오류에 똑같이 붙습니다. 검색 결과가 수천 개라 원인을 못 찾습니다.
- **해결**: 끝부분(`executable file not found in $PATH`, `permission denied`)으로 검색합니다.

### 2. 컨테이너 ID·경로까지 넣어 검색함

```text
... is already in use by container "6f362d8570a8..."
```

- **원인**: ID는 내 PC에만 있는 값이라 검색이 되지 않습니다.
- **해결**: `"is already in use by container"`처럼 고정된 부분만 따옴표로 검색합니다.

### 3. 오류 문장을 그대로 사내 밖에 붙여 넣음

```text
validating C:\Users\<실제 이름>\...\compose.yaml: ...
```

- **원인**: 경로·호스트 이름·사내 레지스트리 주소·토큰이 함께 공개됩니다.
- **해결**: 외부 검색·질문 전에 사용자 이름, 경로, 사내 주소, 토큰을 `...`이나 예시 값으로 가립니다.

## 직접 해 보기

### 문제 1 ⭐ 단계 맞히기

다음 오류는 각각 어느 단계(CLI·데몬·런타임·빌드·Compose·앱)의 오류인가요?

1. `docker: invalid reference format: repository name ... must be lowercase.`
2. `ERROR: failed to solve: failed to read dockerfile`
3. `OCI runtime create failed: ... executable file not found in $PATH`
4. `yaml: line 4: found character that cannot start any token`
5. 종료 코드 1, `docker logs`에 `Error: Cannot find module 'express'`

::: details 정답 보기

1. CLI(이름 형식) 2. 빌드 3. 런타임 4. Compose 5. 앱
:::

### 문제 2 ⭐ 오류 세 개 재현하기

`dw-g-` 이름으로 `invalid reference format`, `No such container`, `manifest unknown`을 직접 내 보세요.

::: details 정답 보기

```bash
docker run --rm dw-g-Web:1.0          # invalid reference format
docker logs dw-g-nope                 # No such container
docker pull alpine:9.99               # manifest unknown
```
:::

### 문제 3 ⭐⭐ Compose 오류 세 개

빈 폴더에 아래 `compose.yaml`을 만들고 `docker compose config`로 오류를 확인한 뒤 모두 고치세요.

```yaml [compose.yaml]
name: dw-g-q3
services:
  web:
    image: nginx:1.27-alpine
    prots:
      - "9395:80"
    volumes:
      - dw-g-q3data:/usr/share/nginx/html
```

::: details 정답 보기

`prots` → `ports`로 고치고, 최상위 `volumes:`를 추가합니다.

```yaml [compose.yaml]
name: dw-g-q3
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "9395:80"
    volumes:
      - dw-g-q3data:/usr/share/nginx/html
volumes:
  dw-g-q3data:
```

`docker compose config`가 오류 없이 정리된 설정을 출력하면 성공입니다.
:::

### 문제 4 ⭐⭐ 지워지지 않는 볼륨

볼륨 `dw-g-q4`가 `volume is in use`로 지워지지 않습니다. 그 볼륨을 쓰는 컨테이너를 찾는 명령을 쓰세요.

::: details 정답 보기

```bash
docker ps -a --filter volume=dw-g-q4 --format "{{.Names}} {{.Status}}"
```

찾은 컨테이너를 지운 뒤 `docker volume rm dw-g-q4`.
:::

### 문제 5 ⭐⭐⭐ 빌드 실패 원인 찾기

`ERROR: failed to solve: process "/bin/sh -c npm ci" did not complete successfully: exit code: 1`이 났습니다. 원인을 찾기 위한 순서를 세 단계로 쓰세요.

::: details 정답 보기

1. `docker build --progress=plain ...`으로 전체 출력을 보고 `npm ci`가 낸 마지막 오류를 읽습니다.
2. `package-lock.json`이 컨텍스트에 있는지, `.dockerignore`가 빼고 있지 않은지 봅니다(`npm ci`는 lock 파일이 필수).
3. 같은 베이스 이미지(`node:22-alpine`)로 셸을 띄워 `npm ci`를 손으로 실행해 봅니다. 네트워크 오류라면 프록시 빌드 인자를 확인합니다.
:::

## 확인 퀴즈

1. `Error response from daemon:`으로 시작하는 오류는 어느 쪽이 거절한 것인가요?
2. 런타임 오류에서 진짜 원인은 문장의 어디에 있나요?
3. `manifest unknown`과 `pull access denied`의 차이는?
4. `exec /entrypoint.sh: no such file or directory`인데 파일이 있습니다. 의심할 것 하나는?
5. 오류를 외부에 질문할 때 가려야 하는 것 세 가지는?

::: details 정답 보기

1. Docker 데몬(엔진)이 요청을 거절한 것입니다.
2. 마지막 콜론 뒤쪽(예: `executable file not found in $PATH`)입니다.
3. `manifest unknown`은 저장소는 있지만 태그가 없음, `pull access denied`는 저장소가 없거나 접근 권한이 없음입니다.
4. CRLF 줄바꿈(또는 shebang의 인터프리터가 이미지에 없음).
5. 사용자 이름·경로, 호스트 이름·사내 주소, 토큰·비밀번호(그 밖에 회사·고객사 이름).
:::

## 정리

- 오류 문장의 앞부분은 단계(CLI·데몬·런타임·빌드·Compose)를, 마지막 콜론 뒤는 진짜 원인을 알려 줍니다.
- 포트·이름 충돌은 데몬, 실행 파일·권한은 런타임(종료 코드 126·127), CRLF·shebang은 `exec` 오류로 나타납니다.
- 빌드 오류는 `--progress=plain`으로 위쪽 출력을 보고, Compose 오류는 `docker compose config`로 미리 잡습니다.
- 오류가 없는 종료(137 + OOMKilled)는 `docker inspect`로 확인합니다.
- 외부에 질문할 때는 민감 정보를 가립니다.

## 다음 단계

[단계별 자가 진단](./04-self-assessment)에서 파트별 질문과 실습 과제로 지금까지 배운 것을 점검합니다.
