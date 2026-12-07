---
title: Windows · WSL2와 빌드 문제 해결
---

# Windows · WSL2와 빌드 문제 해결

<LessonMeta level="마스터" :minutes="50" prev="진단 5단계(ps -a, logs, inspect, exec, events)와 포트·이름·권한 충돌, 종료 코드로 원인 좁히기를 배웠습니다." />

## 이번에 배울 것

- Docker Desktop(Windows)이 WSL2 가상 머신 안에서 돈다는 구조와, 그 때문에 생기는 문제
- WSL2 메모리 한도와 `.wslconfig`, 가상 디스크(vhdx)가 계속 커지는 이유와 줄이는 방법(설명)
- **CRLF 줄바꿈** 때문에 엔트리포인트 스크립트가 `no such file or directory`로 실패하는 문제(직접 재현)
- shebang이 없는 스크립트의 `exec format error`(직접 재현)와 CPU 아키텍처 불일치
- 빌드 캐시가 기대대로 동작하지 않을 때: `--no-cache`, 캐시가 깨지는 순서
- 빌드 컨텍스트가 너무 클 때: `transferring context` 크기 확인과 `.dockerignore`(직접 재현)
- 회사 네트워크의 프록시·DNS 문제(설명)

## 먼저 알아 둘 것

- [레이어와 빌드 캐시, .dockerignore](../part2-dockerfile/04-layers-cache)에서 배운 "레이어 캐시는 위에서부터 같으면 재사용하고, 한 단계가 바뀌면 그 아래는 모두 다시 만든다"는 규칙
- [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)의 exec 형식
- [정리와 디스크 관리](../part6-operations/04-cleanup-disk)의 `docker system df`

용어 몇 개를 먼저 풉니다.

| 용어 | 뜻 |
|---|---|
| WSL2 | Windows Subsystem for Linux 2. Windows 안에서 진짜 리눅스 커널을 가벼운 가상 머신으로 돌리는 기능 |
| vhdx | Hyper-V 가상 디스크 파일 형식. WSL2의 리눅스 디스크가 이 파일 하나로 저장됨 |
| CRLF / LF | 줄바꿈 문자. Windows는 `\r\n`(CRLF), 리눅스는 `\n`(LF)을 씀 |
| shebang | 스크립트 첫 줄의 `#!/bin/sh` 같은 표시. 이 파일을 어떤 프로그램으로 실행할지 알려 줌 |
| 빌드 컨텍스트 | `docker build`가 빌더에 통째로 보내는 폴더. 보통 마지막 인자 `.` |

## 비유로 이해하기

Windows에서 Docker를 쓰는 것은 **아파트 안에 작은 작업실을 하나 빌려 쓰는 것**과 비슷합니다. 아파트(Windows)와 작업실(WSL2 리눅스 가상 머신)은 문 하나로 이어져 있지만, 전기 계량기(메모리)와 창고(디스크)는 작업실 몫을 따로 떼어 둡니다.

- 작업실에 전기를 너무 많이 주면 아파트가 어두워지고(PC가 느려짐), 너무 적게 주면 작업실 기계가 멈춥니다(컨테이너 OOM).
- 작업실 창고는 물건을 넣으면 커지는데, 물건을 버려도 **벽을 자동으로 줄이지는 않습니다**(vhdx는 줄어들지 않음).
- 아파트에서 쓴 서류를 작업실로 가져가면 서식이 조금 다릅니다(CRLF 줄바꿈). 사람은 못 알아채도 작업실 기계는 읽지 못합니다.

## 개념 설명

### Docker Desktop(Windows)의 구조

```mermaid
flowchart LR
  subgraph win["Windows 11"]
    cli["docker CLI<br/>PowerShell · Git Bash"]
    files["C:\docker-practice<br/>Windows 파일"]
  end
  subgraph wsl["WSL2 가상 머신"]
    eng["Docker Engine<br/>dockerd · containerd"]
    disk[("가상 디스크 vhdx<br/>이미지 · 볼륨 · 빌드 캐시")]
    c1["컨테이너"]
  end
  cli -->|"named pipe"| eng
  eng --> c1
  eng --- disk
  files -->|"바인드 마운트<br/>파일 공유"| c1
```

`docker` 명령(CLI)은 Windows에서 돌지만, 실제로 컨테이너를 만드는 엔진은 WSL2 가상 머신 안에 있습니다. 이미지·볼륨·빌드 캐시는 모두 그 가상 머신의 가상 디스크(vhdx 파일) 안에 저장됩니다. Windows 폴더를 바인드 마운트하면 가상 머신 경계를 넘어 파일을 공유하므로, 리눅스 안의 볼륨보다 느리고 권한 표현도 다릅니다.

이 구조에서 세 가지가 따라 나옵니다.

1. 컨테이너가 쓸 수 있는 메모리의 상한은 **WSL2 가상 머신의 메모리**입니다.
2. 이미지를 지워도 Windows의 디스크 여유 공간이 **바로 늘지 않을 수** 있습니다.
3. Windows에서 만든 파일(줄바꿈, 권한)이 리눅스 컨테이너 안에서 다르게 해석됩니다.

### WSL2 메모리와 .wslconfig (설명만)

WSL2 가상 머신은 필요한 만큼 메모리를 가져가고, 상한은 Windows 사용자 폴더의 `.wslconfig` 파일로 정합니다. 설정하지 않으면 Microsoft 문서 기준 기본 상한은 **PC 메모리의 50%** 입니다(예전 WSL 빌드는 80%였고, 버전에 따라 다를 수 있습니다).

```ini [.wslconfig]
# 위치: C:\Users\<사용자>\.wslconfig  (WSL2 전체에 적용)
[wsl2]
memory=8GB        # WSL2 가상 머신 메모리 상한
processors=4      # 쓸 CPU 수
swap=2GB          # 스왑 크기
```

- 파일을 바꾼 뒤에는 WSL을 완전히 껐다 켜야(`wsl --shutdown` 후 Docker Desktop 다시 시작) 적용됩니다.
- **이 설정은 PC의 모든 WSL 배포판과 Docker Desktop에 함께 적용**됩니다. 다른 작업이 Docker·WSL을 쓰는 중에 `wsl --shutdown`을 하면 그 작업이 모두 끊깁니다.
- Docker Desktop의 Settings → Resources 화면은 WSL2 백엔드에서는 메모리를 직접 정하지 않고 `.wslconfig`로 안내합니다(작성 시점 2026-11 기준, Docker Desktop 버전에 따라 화면 구성이 다를 수 있음).

::: warning 이 위키 환경에서는 실행하지 않았습니다
`.wslconfig` 수정과 `wsl --shutdown`은 같은 PC의 다른 작업을 모두 멈추게 하므로 이 레슨에서는 설명만 합니다. 회사 PC라면 바꾸기 전에 IT 담당 부서의 정책을 확인합니다.
:::

메모리 부족이 의심될 때 확인 순서입니다.

1. `docker stats --no-stream`으로 컨테이너별 사용량을 봅니다.
2. `docker info`의 `Total Memory`로 엔진(가상 머신)이 가진 전체 메모리를 봅니다.
3. 컨테이너가 137로 죽으며 `OOMKilled`가 `true`인지 봅니다([트러블슈팅](./01-troubleshooting)).
4. 엔진 자체가 응답하지 않으면(`error during connect`) 가상 머신 전체가 메모리 부족일 수 있습니다. 무거운 컨테이너(DB, JVM)를 줄이고 각 컨테이너에 `--memory`를 겁니다.

```bash
docker info --format "{{.MemTotal}}"
```

```text
8173842432
```

(이 위키 환경의 값입니다. 바이트 단위이며 약 7.6GiB입니다. PC마다 다릅니다.)

### 가상 디스크(vhdx)가 계속 커지는 이유 (설명만)

vhdx는 **필요할 때 늘어나고 저절로 줄지 않는** 파일입니다. 이미지를 받고, 빌드 캐시가 쌓이고, 볼륨에 데이터를 쓰면 커집니다. 그 뒤 `docker image rm`이나 정리 명령으로 지우면 가상 머신 안에서는 빈 공간이 생기지만, Windows에서 본 vhdx 파일 크기는 그대로입니다.

```mermaid
flowchart LR
  a["이미지 · 캐시 쌓임"] --> b["vhdx 커짐<br/>예: 40GB"]
  b --> c["docker 안에서 정리<br/>빈 공간 생김"]
  c --> d["vhdx 파일은 여전히 40GB"]
  d --> e["압축 작업을 해야<br/>Windows 쪽 공간 회수"]
```

도식처럼 정리를 해도 파일 크기는 줄지 않고, 별도의 압축(compact) 작업을 해야 Windows 디스크가 돌아옵니다.

먼저 **안에서 무엇이 공간을 차지하는지** 읽기 전용 명령으로 확인합니다.

```bash
docker system df
```

```text
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          ...       ...       ...       ...
Containers      ...       ...       ...       ...
Local Volumes   ...       ...       ...       ...
Build Cache     ...       ...       ...       ...
```

(이 PC는 여러 프로젝트가 함께 쓰므로 숫자를 가렸습니다. `RECLAIMABLE`이 지금 지워도 되는 크기의 추정치입니다.)

공간을 되찾는 방법은 아래 순서로 생각합니다.

1. **내 것만 이름으로 지웁니다.** `docker rm`, `docker rmi`, `docker volume rm`에 이름을 줍니다.
2. 빌드 캐시가 크면 기간을 정해 줄입니다. 예: `docker builder prune --filter until=168h`(일주일 넘은 것만). 이 명령도 다른 프로젝트의 캐시를 지울 수 있으므로 혼자 쓰는 PC에서만 씁니다.
3. 그래도 Windows 쪽 디스크가 부족하면 vhdx를 압축합니다. Docker Desktop 버전에 따라 설정 화면의 디스크 관련 메뉴나, WSL을 멈춘 상태에서 PowerShell의 `Optimize-VHD`(Hyper-V 모듈 필요) 또는 `diskpart`의 `compact vdisk`를 씁니다.

::: danger 압축과 전체 정리는 신중하게
vhdx 압축은 WSL과 Docker Desktop을 완전히 멈춘 상태에서 해야 하고, 도중에 실패하면 디스크가 손상될 수 있습니다. 반드시 백업 뒤 공식 문서 절차대로 합니다. `docker system prune -a --volumes`는 쓰지 않는 **모든** 이미지·볼륨을 지우므로 여러 프로젝트를 쓰는 PC에서는 쓰지 않습니다. 이 위키 환경에서는 둘 다 실행하지 않았습니다.
:::

### CRLF 줄바꿈 때문에 스크립트가 실행되지 않음 (직접 재현)

Windows 메모장이나 `core.autocrlf=true`로 받은 Git 저장소의 셸 스크립트는 줄 끝이 CRLF(`\r\n`)일 수 있습니다. 리눅스는 첫 줄 `#!/bin/sh\r`을 "`/bin/sh\r`이라는 프로그램으로 실행하라"로 읽는데, 그런 이름의 파일은 없습니다.

재현용 파일입니다. 스크립트를 일부러 CRLF로 저장했습니다.

```sh [entrypoint.sh (CRLF로 저장됨)]
#!/bin/sh
echo hello
```

```dockerfile [Dockerfile]
FROM alpine:3.20
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]
```

```bash
docker build -t dw-g-crlf:1.0 .
docker run --rm dw-g-crlf:1.0
```

```text
exec /entrypoint.sh: no such file or directory
```

파일은 분명히 있는데 "없다"고 합니다. 이 문장이 CRLF 문제의 대표 증상입니다. 셸로 들어가 첫 줄의 실제 바이트를 보면 확인됩니다.

```bash
docker run --rm --entrypoint sh dw-g-crlf:1.0 -c "head -1 /entrypoint.sh | od -c | head -2"
```

```text
0000000   #   !   /   b   i   n   /   s   h  \r  \n
0000013
```

`sh` 뒤에 `\r`이 붙어 있습니다.

해결 방법입니다(여러 개를 함께 쓰면 더 안전합니다).

1. **에디터에서 LF로 저장합니다.** VS Code는 오른쪽 아래 `CRLF`를 눌러 `LF`로 바꿉니다.
2. **Git이 셸 스크립트를 항상 LF로 받게** 저장소에 `.gitattributes`를 둡니다.

```ini [.gitattributes]
*.sh text eol=lf
Dockerfile text eol=lf
```

3. 이미지 안에서 한 번 더 고칩니다(최후의 안전장치).

```dockerfile
COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh
```

::: tip CRLF는 다른 증상으로도 나타납니다
스크립트 첫 줄은 무사하고 중간 줄만 CRLF라면 `: not found`, `syntax error: unexpected end of file`, 또는 변수 값 끝에 보이지 않는 `\r`이 붙어 "파일을 찾을 수 없음" 같은 이상한 오류가 납니다. `.env` 파일이 CRLF여도 값 끝에 `\r`이 붙을 수 있습니다. 이상하면 `od -c`나 `cat -A`로 줄 끝을 봅니다.
:::

### shebang이 없는 스크립트: exec format error (직접 재현)

같은 Dockerfile에서 스크립트 첫 줄 `#!/bin/sh`만 빼 봤습니다.

```sh [entrypoint.sh (shebang 없음)]
echo hello
```

```bash
docker build -t dw-g-noshebang:1.0 .
docker run --rm dw-g-noshebang:1.0
```

```text
exec /entrypoint.sh: exec format error
```

커널은 실행 파일의 첫 바이트를 보고 "리눅스 실행 파일(ELF)인가, `#!`로 시작하는 스크립트인가"를 판단합니다. 둘 다 아니면 `exec format error`를 냅니다. 스크립트 첫 줄에 `#!/bin/sh`를 넣거나, `ENTRYPOINT ["sh", "/entrypoint.sh"]`처럼 셸을 직접 지정합니다.

#### 같은 오류의 다른 원인: CPU 아키텍처 불일치

`exec format error`는 **다른 CPU용 실행 파일**을 실행할 때도 납니다. 예를 들어 Apple Silicon(arm64) Mac에서 빌드한 이미지를 amd64 리눅스 서버에서 실행하면 생깁니다. 오류 문장은 Docker 버전에 따라 `exec user process caused: exec format error`처럼 조금 다를 수 있습니다. 이 위키 환경에서는 아키텍처 불일치를 재현하지 않았습니다.

- 이미지의 아키텍처 확인: `docker image inspect`에 템플릿을 주어 OS와 아키텍처를 꺼냅니다(아래 예).
- 서버와 같은 플랫폼으로 빌드: `docker build --platform linux/amd64 ...`
- 여러 플랫폼을 한 번에: `docker buildx build --platform linux/amd64,linux/arm64 ...`([BuildKit과 buildx](../part2-dockerfile/06-buildkit))

```bash
docker image inspect --format "{{.Os}}/{{.Architecture}}" alpine:3.20
```

```text
linux/amd64
```

### 빌드 캐시가 기대대로 동작하지 않을 때

빌드 캐시 문제는 두 방향입니다.

| 증상 | 흔한 원인 | 해결 |
|---|---|---|
| 고쳤는데 **반영이 안 됨** | `RUN apt-get update`나 `RUN git clone`처럼 **명령 글자가 같으면** 결과가 바뀌어도 캐시를 씀 | `--no-cache`, 또는 바뀌는 값을 `ARG`로 넣어 캐시를 깸 |
| 조금 고쳤는데 **매번 전부 다시 빌드** | `COPY . .`를 의존성 설치보다 위에 둠, 빌드 컨텍스트에 매번 바뀌는 파일(로그, `.git`) 포함 | 의존성 파일만 먼저 `COPY`, `.dockerignore` |

#### 캐시가 쓰이는지 확인하기

`--progress=plain`을 주면 단계마다 `CACHED` 여부가 글로 나옵니다.

```bash
docker build --progress=plain -t dw-g-big:1.0 .
```

```text
#4 [1/2] FROM docker.io/library/alpine:3.20
#4 CACHED
#6 [2/2] COPY app.txt /
#6 CACHED
```

(필요한 줄만 골랐습니다.)

#### --no-cache로 처음부터 다시 빌드하기

```bash
docker build --no-cache --progress=plain -t dw-g-big:1.0 .
```

```text
#4 [1/2] FROM docker.io/library/alpine:3.20
#4 CACHED
#6 [2/2] COPY app.txt /
```

`--no-cache`를 줘도 `FROM` 줄의 베이스 이미지는 이미 받은 것을 씁니다(`CACHED`로 보임). 베이스 이미지까지 새로 받고 싶으면 `--pull`을 함께 줍니다. `COPY` 단계에는 `CACHED`가 없어 새로 실행된 것을 알 수 있습니다.

```mermaid
flowchart TD
  s1["FROM alpine:3.20"] --> s2["RUN apk add ..."]
  s2 --> s3["COPY package.json"]
  s3 --> s4["RUN npm ci"]
  s4 --> s5["COPY . ."]
  s5 --> s6["CMD"]
  ch["소스 코드 수정"] -.->|"여기서부터 다시"| s5
  ch2["package.json 수정"] -.->|"여기서부터 다시"| s3
```

캐시는 위에서 아래로 내려가다 **처음 바뀐 단계부터** 아래 모두를 다시 만듭니다. 자주 바뀌는 소스 복사를 아래에 두면, 소스만 바꿀 때는 의존성 설치(`npm ci`)를 건너뜁니다.

::: tip --no-cache는 진단 도구입니다
"캐시 때문인가?"가 의심될 때 한 번 `--no-cache`로 빌드해 결과가 달라지는지 봅니다. 늘 `--no-cache`로 빌드하면 빌드가 느려지므로, 원인을 찾은 뒤에는 Dockerfile 순서를 고치는 것이 정답입니다.
:::

### 빌드 컨텍스트가 너무 클 때 (직접 재현)

`docker build .`의 `.`(빌드 컨텍스트) 안에 있는 파일은 `.dockerignore`로 빼지 않는 한 빌더로 전송됩니다. 60MB짜리 쓸모없는 파일(`dump.bin`)이 있는 폴더에서 `COPY . /app`으로 빌드해 봤습니다.

```bash
docker build --progress=plain -t dw-g-big:1.0 . 2>&1 | grep "transferring context"
```

```text
#3 transferring context: 2B done
#5 transferring context: 60.01MB 3.0s done
```

`#3`은 `.dockerignore` 파일을 읽는 단계이고, `#5`가 실제 빌드 컨텍스트입니다. 60MB를 보내느라 3초가 걸렸습니다. `.dockerignore`에 한 줄을 넣고 다시 빌드합니다.

```text [.dockerignore]
dump.bin
```

```text
#3 transferring context: 49B done
#4 transferring context: 104B 0.0s done
```

전송량이 104바이트로 줄었습니다. 실무에서 자주 빼는 것들입니다.

```text [.dockerignore]
.git
node_modules
target
build
*.log
.env
*.bin
```

`.env`처럼 비밀이 담긴 파일은 크기와 상관없이 빼야 이미지에 들어가지 않습니다([시크릿 관리](../part7-security/03-secrets)).

::: info BuildKit은 필요한 파일만 보냅니다
Engine 23.0부터 기본 빌더인 BuildKit은 예전 빌더처럼 컨텍스트 전체를 미리 묶어 보내지 않고, Dockerfile이 실제로 참조하는 파일 위주로 보냅니다. 위 실험에서 `COPY app.txt /`처럼 파일 하나만 복사할 때는 `dump.bin`이 있어도 전송량이 수십 바이트였습니다. `COPY . .`처럼 폴더 전체를 복사하면 모두 보내므로 `.dockerignore`가 여전히 중요합니다.
:::

### 프록시·DNS 문제 (설명만)

회사 네트워크에서는 인터넷으로 나가는 길이 프록시(proxy, 대신 접속해 주는 중계 서버)로만 열려 있거나, 사내 DNS만 써야 하는 경우가 많습니다. 이때 Docker가 접속하는 곳이 세 군데라는 점을 구분해야 합니다.

```mermaid
flowchart LR
  eng["Docker Engine"] -->|"1 docker pull"| reg["레지스트리<br/>Docker Hub 등"]
  bld["빌드 중 RUN"] -->|"2 apk · npm · mvn"| pkg["패키지 저장소"]
  app["실행 중 컨테이너"] -->|"3 앱의 외부 호출"| api["외부 API"]
```

1. **`docker pull`**: 엔진이 레지스트리에 접속합니다. Docker Desktop은 설정의 Proxies 화면(또는 Windows 시스템 프록시)을 따릅니다. 리눅스 엔진은 systemd 서비스 설정이나 `daemon.json`의 프록시 설정을 씁니다.
2. **빌드 중 `RUN`**: 빌드 컨테이너 안에서 접속합니다. `docker build --build-arg HTTP_PROXY=... --build-arg HTTPS_PROXY=...`로 넘깁니다. `HTTP_PROXY` 같은 이름은 Docker가 미리 정해 둔 빌드 인자라 Dockerfile에 `ARG`가 없어도 쓸 수 있고, 빌드 기록에 남지 않습니다.
3. **실행 중 컨테이너**: `docker run -e HTTPS_PROXY=...`로 넘기거나, 클라이언트 설정 파일(`~/.docker/config.json`의 `proxies`)로 기본값을 줍니다.

자주 보이는 증상입니다.

| 증상 | 의심 |
|---|---|
| `docker pull`에서 `i/o timeout`, `TLS handshake timeout` | 엔진의 프록시 설정 |
| 빌드의 `RUN apk add`에서 `temporary error (try again later)`, `Could not resolve host` | 빌드 인자로 프록시를 안 넘김, DNS |
| `x509: certificate signed by unknown authority` | 회사 프록시가 HTTPS를 다시 서명함. 사내 루트 인증서를 신뢰 목록에 추가 |
| 사내 주소만 안 찾아짐 | 컨테이너의 DNS 서버. `docker run --dns`, `daemon.json`의 `dns` |

::: warning 이 위키 환경에서는 프록시를 재현하지 않았습니다
프록시 주소·계정은 회사마다 다르고, 계정이 들어간 프록시 주소(`http://아이디:비밀번호@...`)를 Dockerfile이나 compose.yaml에 적으면 이미지와 저장소에 비밀이 남습니다. 프록시 계정은 환경 변수나 Docker Desktop 설정으로만 넘기고, 사내 인증서 설치는 IT 담당 부서의 안내를 따릅니다.
:::

DNS가 의심될 때 가장 빠른 확인은 컨테이너 안에서 이름을 찾아보는 것입니다.

```bash
docker run --rm alpine:3.20 nslookup registry-1.docker.io
```

```text
Server:		192.168.65.7
Address:	192.168.65.7:53

Non-authoritative answer:
Name:	registry-1.docker.io
Address: ...
```

`Server`는 Docker Desktop이 컨테이너에 넣어 주는 내부 DNS 주소이고, 받은 IP는 때마다 달라 줄였습니다(일부 줄도 줄였습니다).

이름이 안 찾아지면 DNS, 찾아지는데 접속이 안 되면 방화벽·프록시 쪽입니다.

## 자주 하는 실수

### 1. 파일이 있는데 no such file or directory

```text
exec /entrypoint.sh: no such file or directory
```

- **원인**: 스크립트가 CRLF로 저장되어 shebang이 `/bin/sh\r`로 읽힙니다. 또는 shebang의 셸(예: `#!/bin/bash`)이 이미지에 없습니다(alpine에는 bash가 없음).
- **해결**: LF로 저장하고 `.gitattributes`에 `*.sh text eol=lf`를 둡니다. bash가 필요하면 `RUN apk add --no-cache bash`를 하거나 `#!/bin/sh`로 바꿉니다.

### 2. exec format error

```text
exec /entrypoint.sh: exec format error
```

- **원인**: 스크립트에 shebang이 없거나, 다른 CPU 아키텍처용 실행 파일입니다.
- **해결**: 첫 줄에 `#!/bin/sh`. 아키텍처라면 `--platform linux/amd64`로 다시 빌드합니다.

### 3. 소스를 고쳤는데 이미지에 반영되지 않음

```text
#6 [2/2] COPY app.txt /
#6 CACHED
```

- **원인**: 실제로는 다른 폴더를 빌드 컨텍스트로 줬거나, `.dockerignore`가 그 파일을 빼고 있거나, 컨테이너를 새 이미지로 다시 만들지 않았습니다(옛 컨테이너를 `start`만 함).
- **해결**: 빌드 명령의 마지막 경로를 확인하고, `--no-cache`로 한 번 비교하고, 컨테이너를 지우고 새 이미지로 다시 `run`합니다. Compose라면 `docker compose up -d --build`.

### 4. 빌드가 시작부터 오래 걸림

```text
#5 transferring context: 60.01MB 3.0s done
```

- **원인**: `node_modules`, `.git`, 빌드 결과물, 덤프 파일이 컨텍스트에 들어 있습니다.
- **해결**: `.dockerignore`를 만들고, 컨텍스트를 프로젝트 루트가 아닌 필요한 폴더로 좁힙니다.

### 5. 이미지를 지웠는데 C 드라이브가 그대로

- **원인**: WSL2 vhdx 파일은 저절로 줄지 않습니다.
- **해결**: `docker system df`로 안쪽 사용량부터 확인하고, 필요하면 공식 문서 절차에 따라 백업 후 압축합니다.

## 직접 해 보기

### 문제 1 ⭐ CRLF 재현하기

`printf`로 CRLF 스크립트를 만들어 `dw-g-q1:1.0` 이미지를 빌드하고 `no such file or directory`를 확인하세요. 그다음 Dockerfile에 `sed`를 넣어 고치세요.

::: details 정답 보기

```bash
mkdir -p ~/docker-practice/dw-g-q1 && cd ~/docker-practice/dw-g-q1
printf '#!/bin/sh\r\necho hello\r\n' > entrypoint.sh
cat > Dockerfile <<'EOF'
FROM alpine:3.20
COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]
EOF
docker build -t dw-g-q1:1.0 .
docker run --rm dw-g-q1:1.0
docker rmi dw-g-q1:1.0
```

`sed` 줄이 없을 때는 `no such file or directory`, 있을 때는 `hello`가 나옵니다. (bash 기준. PowerShell에서는 VS Code로 파일을 만들고 줄 끝을 `CRLF`로 바꿔 저장해도 됩니다.)
:::

### 문제 2 ⭐ 컨텍스트 크기 재기

아무 프로젝트 폴더에서 `docker build --progress=plain`을 실행해 `transferring context` 크기를 확인하고, `.dockerignore`를 추가해 줄여 보세요.

::: details 정답 보기

```bash
docker build --progress=plain -t dw-g-q2:1.0 . 2>&1 | grep "transferring context"
```

`.dockerignore`에 `.git`, `node_modules`, `target`, `*.log`를 넣고 다시 실행하면 숫자가 줄어듭니다. 끝나면 `docker rmi dw-g-q2:1.0`.
:::

### 문제 3 ⭐⭐ 캐시 순서 고치기

아래 Dockerfile은 `index.js`만 고쳐도 `npm ci`를 매번 다시 실행합니다. 순서를 고치세요.

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm ci
CMD ["node", "index.js"]
```

::: details 정답 보기

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["node", "index.js"]
```

의존성 정의 파일만 먼저 복사해 설치하고, 자주 바뀌는 소스는 그 아래에서 복사합니다. `.dockerignore`에 `node_modules`도 넣습니다.
:::

### 문제 4 ⭐⭐ 아키텍처 확인

`alpine:3.20`, `nginx:1.27-alpine`의 OS·아키텍처를 템플릿으로 출력하세요.

::: details 정답 보기

```bash
docker image inspect --format "{{.RepoTags}} {{.Os}}/{{.Architecture}}" alpine:3.20 nginx:1.27-alpine
```

이 위키 환경에서는 둘 다 `linux/amd64`입니다. Apple Silicon Mac에서는 `linux/arm64`가 나옵니다.
:::

### 문제 5 ⭐⭐⭐ 회사 프록시 뒤에서 빌드하기

사내 프록시 `http://proxy.example.local:3128`을 거쳐야 `RUN apk add`가 되는 환경입니다. Dockerfile을 고치지 않고 빌드하는 명령을 쓰고, 프록시 주소를 Dockerfile에 `ENV`로 적으면 안 되는 이유를 쓰세요.

::: details 정답 보기

```bash
docker build --build-arg HTTP_PROXY=http://proxy.example.local:3128 \
             --build-arg HTTPS_PROXY=http://proxy.example.local:3128 \
             -t dw-g-q5:1.0 .
```

`ENV`로 적으면 이미지에 영구히 남아, 프록시가 없는 운영 환경에서도 그 주소로 나가려다 실패하고, 계정이 들어 있으면 이미지를 받는 누구나 볼 수 있습니다. `HTTP_PROXY`·`HTTPS_PROXY`·`NO_PROXY`는 미리 정의된 빌드 인자라서 `ARG` 선언 없이 쓸 수 있고 이미지 기록에 남지 않습니다. 이 명령은 이 위키 환경에서 실행하지 않았습니다.
:::

## 확인 퀴즈

1. 파일이 분명히 있는데 `exec /entrypoint.sh: no such file or directory`가 납니다. 가장 먼저 의심할 것 두 가지는?
2. `exec format error`의 원인 두 가지는?
3. Docker 안에서 이미지를 지웠는데 Windows 디스크 여유 공간이 그대로인 이유는?
4. `--no-cache`를 줬는데도 `FROM` 단계가 `CACHED`로 나옵니다. 베이스 이미지도 새로 받으려면?
5. `.dockerignore`에 `.env`를 넣어야 하는 이유는 크기 말고 무엇인가요?

::: details 정답 보기

1. CRLF 줄바꿈, shebang에 적힌 셸(bash 등)이 이미지에 없음.
2. shebang이 없는 스크립트, 다른 CPU 아키텍처용 실행 파일.
3. WSL2의 가상 디스크(vhdx)는 늘어나기만 하고 저절로 줄지 않기 때문입니다.
4. `--pull`을 함께 줍니다.
5. 비밀(비밀번호·토큰)이 `COPY . .`로 이미지에 들어가 이미지를 받는 누구나 볼 수 있게 되는 것을 막기 위해서입니다.
:::

## 정리

- Docker Desktop(Windows)의 엔진은 WSL2 가상 머신 안에서 돌고, 메모리 상한은 `.wslconfig`, 저장 공간은 vhdx 파일 하나입니다.
- `.wslconfig` 수정·`wsl --shutdown`·vhdx 압축은 PC 전체에 영향을 주므로 계획하고 합니다.
- `no such file or directory`인데 파일이 있으면 CRLF, `exec format error`면 shebang이나 아키텍처를 봅니다.
- 캐시 문제는 `--progress=plain`으로 `CACHED`를 보고, `--no-cache`로 비교한 뒤 Dockerfile 순서를 고칩니다.
- `transferring context` 크기를 확인하고 `.dockerignore`로 줄입니다.
- 프록시는 엔진·빌드·실행 세 곳을 따로 설정하고, 주소·계정을 이미지에 넣지 않습니다.

## 다음 단계

[자주 만나는 오류 메시지 사전](./03-error-dictionary)에서 지금까지 만난 오류를 포함해 자주 보는 오류 문장을 찾아보기 좋게 정리합니다.
