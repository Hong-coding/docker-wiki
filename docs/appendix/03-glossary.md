---
title: 용어 사전
---

# 용어 사전

이 위키에 나오는 용어를 모았습니다. 한글 용어는 **가나다순**, 영문 약어·제품 이름은 끝에 **알파벳순**으로 두었습니다. 각 용어 옆의 링크는 그 용어를 자세히 설명한 레슨입니다.

## 용어끼리의 관계

```mermaid
flowchart LR
  df["Dockerfile"] -->|"빌드"| img["이미지<br/>레이어 묶음"]
  img -->|"push · pull"| reg["레지스트리"]
  img -->|"실행"| ctr["컨테이너"]
  ctr --- vol["볼륨"]
  ctr --- net["네트워크"]
  cmp["Compose"] -->|"여러 개 정의"| ctr
```

Dockerfile로 이미지를 빌드하고, 이미지를 레지스트리에 올리고 받으며, 이미지를 실행하면 컨테이너가 됩니다. 컨테이너는 데이터를 볼륨에 두고 네트워크로 서로 통신하며, Compose는 여러 컨테이너를 한 파일로 정의합니다.

## 가

| 용어 | 뜻 | 자세히 |
|---|---|---|
| 가상 머신(VM) | 하이퍼바이저 위에서 운영체제 전체(커널 포함)를 따로 돌리는 가상 컴퓨터. 컨테이너보다 무겁고 격리가 강함 | [가상 머신과 컨테이너의 차이](../part0-start/02-vm-vs-container) |
| 격리 | 컨테이너끼리, 컨테이너와 호스트가 서로의 프로세스·파일·네트워크를 보지 못하게 나누는 것. 리눅스 네임스페이스로 구현 | [컨테이너 보안의 기본](../part7-security/01-security-basics) |
| 다이제스트(digest) | 이미지 내용으로 계산한 `sha256:...` 해시. 내용이 같으면 같고, 태그와 달리 다른 이미지로 옮겨 붙일 수 없음 | [이미지 태그 · 다이제스트](../part1-container/06-tags-registry) |
| 데몬(daemon) | 뒤에서 계속 도는 서버 프로그램. Docker에서는 `dockerd`(Docker Engine) | [Docker 구성](../part0-start/03-docker-architecture) |
| 레이어(layer) | 이미지를 이루는 읽기 전용 파일 시스템 조각. Dockerfile의 `RUN`·`COPY`·`ADD`가 하나씩 만듦 | [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache) |
| 레지스트리(registry) | 이미지를 저장하고 배포하는 서버. Docker Hub, GHCR, 사설 `registry:2` 등 | [이미지 태그 · 레지스트리](../part1-container/06-tags-registry) |
| 레플리카(replica) | 같은 서비스를 몇 개 띄울지의 복제본 하나하나 | [Docker Swarm 맛보기](../part9-orchestration/02-swarm) |
| 로그 드라이버 | 컨테이너 출력을 어디에 어떻게 저장할지 정하는 방식. 기본은 `json-file` | [로그 드라이버와 로그 회전](../part6-operations/01-logging) |
| 리버스 프록시 | 바깥 요청을 받아 뒤쪽 앱에 전달하는 서버. nginx가 대표적 | [nginx 리버스 프록시](../part8-practice/03-nginx-reverse-proxy) |

## 마 ~ 사

| 용어 | 뜻 | 자세히 |
|---|---|---|
| 멀티 스테이지 빌드 | Dockerfile에 `FROM`을 여러 번 써서 빌드 단계와 실행 단계를 나누고 결과물만 최종 이미지에 복사하는 방식 | [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage) |
| 멀티 플랫폼 이미지 | amd64·arm64처럼 여러 CPU 아키텍처용 이미지를 한 이름으로 묶은 것 | [BuildKit과 buildx](../part2-dockerfile/06-buildkit) |
| 바인드 마운트 | 호스트의 특정 폴더·파일을 컨테이너 경로에 그대로 붙이는 것 | [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs) |
| 베이스 이미지 | `FROM`에 적는, 내 이미지의 출발점이 되는 이미지 | [첫 Dockerfile](../part2-dockerfile/01-first-dockerfile) |
| 볼륨(volume) | Docker가 관리하는 저장 공간. 컨테이너를 지워도 남음 | [볼륨](../part3-data/02-volumes) |
| 비루트 사용자 | root(UID 0)가 아닌 사용자로 컨테이너 프로세스를 실행하는 것 | [비루트 사용자](../part7-security/02-non-root) |
| 빌드 인자 | `ARG`로 선언하고 `--build-arg`로 넘기는 빌드 시점 변수 | [명령어 자세히](../part2-dockerfile/02-instructions) |
| 빌드 캐시 | 이전 빌드의 레이어를 재사용해 빌드를 빠르게 하는 기능 | [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache) |
| 빌드 컨텍스트 | `docker build`에 넘기는 폴더. `COPY`가 읽을 수 있는 범위 | [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache) |
| 사용자 정의 네트워크 | `docker network create`로 만든 네트워크. 컨테이너 이름으로 서로 찾을 수 있음(내장 DNS) | [사용자 정의 네트워크](../part4-network/03-user-defined-network) |
| 서비스(service) | Compose·Swarm에서 "이 이미지를 이 설정으로 띄워라"는 단위. 컨테이너 하나 이상이 됨 | [Compose가 왜 필요한가](../part5-compose/01-why-compose) |
| 시그널(signal) | 운영체제가 프로세스에 보내는 신호. SIGTERM(15, 정리 후 종료), SIGKILL(9, 즉시 종료) 등 | [트러블슈팅](../part10-master/01-troubleshooting) |
| 시크릿(secret) | 비밀번호·토큰처럼 이미지·저장소에 남기면 안 되는 값. 빌드 시크릿·Compose 시크릿으로 전달 | [시크릿 관리](../part7-security/03-secrets) |

## 아 ~ 자

| 용어 | 뜻 | 자세히 |
|---|---|---|
| 엔트리포인트(ENTRYPOINT) | 컨테이너가 시작할 때 항상 실행할 프로그램. `CMD`는 그 기본 인자가 됨 | [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint) |
| 오케스트레이션 | 여러 서버에 컨테이너를 배치·복구·확장하는 일. Swarm, Kubernetes | [오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration) |
| 이미지(image) | 컨테이너를 만들기 위한 읽기 전용 설계도. 레이어와 설정으로 구성 | [이미지와 컨테이너](../part1-container/01-image-and-container) |
| 이미지 스캔 | 이미지 안 패키지의 알려진 취약점(CVE)을 찾는 것. Trivy, Docker Scout | [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning) |
| 재시작 정책 | 컨테이너가 죽거나 엔진이 다시 시작될 때 자동으로 띄울지 정하는 설정. `no`, `on-failure`, `always`, `unless-stopped` | [재시작 정책](../part1-container/05-restart-policy) |
| 종료 코드(exit code) | 프로세스가 끝날 때 돌려주는 0~255 숫자. 0은 정상. 128보다 크면 시그널로 죽음 | [트러블슈팅](../part10-master/01-troubleshooting) |

## 차 ~ 하

| 용어 | 뜻 | 자세히 |
|---|---|---|
| 컨테이너(container) | 이미지로 만든 격리된 프로세스 실행 환경. 쓰기 레이어를 가짐 | [이미지와 컨테이너](../part1-container/01-image-and-container) |
| 컨텍스트(docker context) | CLI가 연결할 엔진의 설정 묶음. `docker context ls`로 확인 | [Docker 구성](../part0-start/03-docker-architecture) |
| 태그(tag) | 이미지 이름 뒤의 `:1.27-alpine` 같은 표시. 다른 이미지로 옮길 수 있는 별칭 | [이미지 태그](../part1-container/06-tags-registry) |
| 포트 매핑(포트 게시) | 호스트 포트를 컨테이너 포트에 연결하는 것. `-p 8080:80` | [포트 매핑과 환경 변수](../part1-container/04-ports-env) |
| 프로필(profiles) | Compose에서 특정 서비스를 `--profile`을 줄 때만 띄우게 하는 기능 | [환경 변수 · profiles](../part5-compose/05-env-profiles) |
| 프로젝트(Compose project) | Compose가 한 번에 관리하는 서비스·네트워크·볼륨 묶음. 이름은 `name:` 또는 폴더 이름 | [Compose 명령](../part5-compose/02-compose-commands) |
| 헬스 체크(health check) | 컨테이너 안 앱이 정상인지 주기적으로 검사하는 명령. `healthy`·`unhealthy` | [헬스 체크](../part6-operations/03-healthcheck) |
| 호스트(host) | 컨테이너가 실제로 도는 컴퓨터(또는 Docker Desktop의 가상 머신) | [Docker 구성](../part0-start/03-docker-architecture) |

## 영문 약어 · 이름 (알파벳순)

| 용어 | 뜻 | 자세히 |
|---|---|---|
| bridge | 기본 네트워크 드라이버. 호스트 안 가상 스위치에 컨테이너를 연결 | [네트워크 드라이버](../part4-network/02-network-drivers) |
| BuildKit | Docker의 새 빌드 엔진. Engine 23.0부터 기본. 병렬 빌드·캐시 마운트·시크릿 지원 | [BuildKit과 buildx](../part2-dockerfile/06-buildkit) |
| Buildx | BuildKit 기능을 쓰는 CLI 플러그인(`docker buildx`) | [BuildKit과 buildx](../part2-dockerfile/06-buildkit) |
| cgroups | 리눅스 커널 기능. 프로세스 묶음의 CPU·메모리 사용량을 제한 | [리소스 제한](../part6-operations/02-resource-limits) |
| CI/CD | 지속적 통합·지속적 배포. 코드가 바뀌면 자동으로 빌드·테스트·배포 | [GitHub Actions](../part8-practice/04-github-actions) |
| CLI | 명령줄 인터페이스. `docker` 명령 프로그램 | [Docker 구성](../part0-start/03-docker-architecture) |
| CMD | 컨테이너 시작 명령(또는 ENTRYPOINT의 기본 인자)을 정하는 Dockerfile 명령 | [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint) |
| CNCF | Cloud Native Computing Foundation. Kubernetes 등을 관리하는 재단 | [다음 단계](../part10-master/05-next-steps) |
| containerd | Docker Engine 아래에서 컨테이너 수명 주기를 관리하는 런타임 | [Docker 구성](../part0-start/03-docker-architecture) |
| CRLF / LF | 줄바꿈 문자. Windows는 CRLF(`\r\n`), 리눅스는 LF(`\n`) | [Windows · WSL2와 빌드 문제](../part10-master/02-wsl2-build-issues) |
| CVE | 공개된 보안 취약점에 붙는 식별 번호 | [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning) |
| dangling 이미지 | 태그가 떨어져 `<none>`으로 남은 이미지 | [정리와 디스크 관리](../part6-operations/04-cleanup-disk) |
| DNS | 이름을 IP 주소로 바꿔 주는 시스템. Docker는 사용자 정의 네트워크에 내장 DNS를 둠 | [사용자 정의 네트워크](../part4-network/03-user-defined-network) |
| Docker Desktop | Windows·macOS(·Linux)에서 엔진·가상 머신·GUI를 묶어 주는 앱 | [설치하기](../part0-start/04-install) |
| Docker Hub | Docker의 공개 레지스트리 | [이미지 태그 · 레지스트리](../part1-container/06-tags-registry) |
| GHCR | GitHub Container Registry. GitHub의 컨테이너 레지스트리 | [GitHub Actions](../part8-practice/04-github-actions) |
| host 네트워크 | 컨테이너가 호스트의 네트워크를 그대로 쓰는 드라이버 | [네트워크 드라이버](../part4-network/02-network-drivers) |
| Kubernetes(k8s) | 여러 서버에 컨테이너를 배치·관리하는 오케스트레이터 | [Kubernetes로 넘어가는 다리](../part9-orchestration/03-to-kubernetes) |
| NAT | 주소 변환. 컨테이너의 사설 IP를 호스트 IP로 바꿔 밖과 통신 | [네트워크 기초](../part4-network/01-network-basics) |
| namespace | 리눅스 커널 기능. 프로세스·네트워크·파일 시스템 등을 컨테이너별로 나눠 보이게 함 | [컨테이너 보안의 기본](../part7-security/01-security-basics) |
| none 네트워크 | 네트워크가 없는(루프백만 있는) 드라이버 | [네트워크 드라이버](../part4-network/02-network-drivers) |
| OCI | Open Container Initiative. 이미지 형식·런타임 표준. Docker 이미지는 OCI 호환 런타임에서 실행 가능 | [Kubernetes로 넘어가는 다리](../part9-orchestration/03-to-kubernetes) |
| OOM | Out Of Memory. 메모리 한도를 넘어 커널이 프로세스를 죽임. 종료 코드 137, `OOMKilled: true` | [리소스 제한](../part6-operations/02-resource-limits) |
| PID 1 | 컨테이너 안 첫 프로세스. 이것이 끝나면 컨테이너도 끝남 | [트러블슈팅](../part10-master/01-troubleshooting) |
| runc | OCI 표준 저수준 런타임. 실제로 컨테이너 프로세스를 만듦 | [Docker 구성](../part0-start/03-docker-architecture) |
| SBOM | 소프트웨어 구성 목록. 이미지 안 패키지와 버전 목록 | [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning) |
| shebang | 스크립트 첫 줄 `#!/bin/sh`. 실행할 인터프리터 지정 | [Windows · WSL2와 빌드 문제](../part10-master/02-wsl2-build-issues) |
| Swarm | Docker 내장 오케스트레이션 모드 | [Docker Swarm 맛보기](../part9-orchestration/02-swarm) |
| tmpfs | 메모리에만 저장되는 임시 파일 시스템 마운트 | [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs) |
| UID / GID | 리눅스 사용자·그룹 번호. 파일 권한은 이름이 아니라 번호로 판단 | [비루트 사용자](../part7-security/02-non-root) |
| vhdx | WSL2 리눅스 디스크가 저장되는 가상 디스크 파일. 저절로 줄지 않음 | [Windows · WSL2와 빌드 문제](../part10-master/02-wsl2-build-issues) |
| WSL2 | Windows Subsystem for Linux 2. Windows에서 리눅스 커널을 가벼운 가상 머신으로 실행 | [설치하기](../part0-start/04-install) |
