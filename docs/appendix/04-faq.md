---
title: 자주 묻는 질문
---

# 자주 묻는 질문

Docker를 배우며 자주 나오는 질문을 주제별로 모았습니다. 답은 짧게 쓰고, 자세한 내용은 링크한 레슨에 있습니다. 라이선스·요금처럼 바뀔 수 있는 내용은 작성 시점(2026-11) 기준이며, 최종 판단은 공식 안내와 담당 부서 확인을 따릅니다.

```mermaid
flowchart LR
  a["설치 · 환경"] --> b["이미지 · 컨테이너"]
  b --> c["데이터 · 네트워크"]
  c --> d["Compose · 운영"]
  d --> e["보안 · 배포"]
```

질문은 설치·환경부터 이미지·컨테이너, 데이터·네트워크, Compose·운영, 보안·배포 순서로 묶었습니다.

## 설치 · 환경

### Q1. Docker Desktop은 무료인가요?

개인 사용, 교육, 비상업 오픈 소스, 그리고 일정 규모 이하의 소규모 사업자는 무료로 쓸 수 있고, 그보다 큰 조직은 유료 구독이 필요하다는 것이 Docker의 구독 정책입니다. 기준(직원 수·매출)과 요금은 바뀔 수 있으므로 Docker 공식 가격 안내를 확인합니다. 회사 PC라면 설치 전에 IT·라이선스 담당 부서에 확인합니다. 리눅스 서버의 Docker Engine 자체는 오픈 소스로 별도입니다.

### Q2. Docker Desktop 없이 Windows에서 Docker를 쓸 수 있나요?

WSL2 안의 리눅스 배포판(예: Ubuntu)에 Docker Engine을 직접 설치해 쓸 수 있습니다. 이때는 그 리눅스 셸 안에서 `docker` 명령을 씁니다. 설치와 업데이트, 시작 설정을 직접 관리해야 합니다. 이 위키는 Docker Desktop 기준으로 실습했습니다. [설치하기](../part0-start/04-install)

### Q3. Mac(Apple Silicon)에서 만든 이미지가 서버에서 안 돌아요.

Apple Silicon은 arm64, 대부분의 서버는 amd64입니다. 서버용은 `docker build --platform linux/amd64`로 빌드하거나, `docker buildx build --platform linux/amd64,linux/arm64`로 두 플랫폼을 함께 만듭니다. 증상은 `exec format error`입니다. [Windows · WSL2와 빌드 문제](../part10-master/02-wsl2-build-issues)

### Q4. Docker를 쓰면 PC가 느려져요.

Docker Desktop은 WSL2 가상 머신에 메모리를 떼어 줍니다. 쓰지 않는 컨테이너를 지우고, 무거운 컨테이너는 한 번에 하나만 띄우고, 컨테이너마다 `--memory`를 겁니다. 가상 머신 전체 상한은 `.wslconfig`로 정합니다(바꾸면 WSL 전체를 재시작해야 함). [리소스 제한](../part6-operations/02-resource-limits)

## 이미지 · 컨테이너

### Q5. `latest` 태그를 쓰면 안 되나요?

`latest`는 "가장 최신"이 보장되는 이름이 아니라 그냥 기본 태그입니다. 언제 무엇을 가리킬지 모르므로 재현성이 떨어집니다. 개발 중 맛보기에는 괜찮지만, Dockerfile의 `FROM`과 배포에는 `nginx:1.27-alpine`처럼 버전 태그를, 더 엄격하게는 다이제스트를 씁니다. [이미지 태그 · 다이제스트](../part1-container/06-tags-registry)

### Q6. 컨테이너 안에 SSH 서버를 깔아야 하나요?

필요 없습니다. 실행 중인 컨테이너에는 `docker exec -it 이름 sh`로 들어갈 수 있습니다. SSH 서버를 넣으면 프로세스가 늘고 공격 면적이 커집니다. 원격 서버라면 서버에 SSH로 접속한 뒤 `docker exec`를 씁니다.

### Q7. 컨테이너 하나에 프로세스를 여러 개 넣어도 되나요?

가능하지만 권하지 않습니다. 컨테이너는 PID 1이 끝나면 끝나므로, 여러 프로세스를 넣으면 하나가 죽어도 알아채기 어렵고 로그·재시작·확장을 따로 할 수 없습니다. 웹과 DB는 각각 컨테이너로 나누고 Compose로 묶습니다. [Compose가 왜 필요한가](../part5-compose/01-why-compose)

### Q8. `docker run -d`로 띄웠는데 바로 꺼져요.

1번 프로세스가 바로 끝났기 때문입니다. `docker ps -a`로 종료 코드를 보고 `docker logs`로 마지막 출력을 봅니다. `alpine` 같은 이미지의 기본 명령은 셸이라 입력이 없으면 바로 끝납니다. [트러블슈팅](../part10-master/01-troubleshooting)

### Q9. 이미지 크기를 줄이려면?

작은 베이스 이미지(`-alpine`, `-slim`, distroless), 멀티 스테이지 빌드, `.dockerignore`, 패키지 캐시를 같은 `RUN`에서 지우기(`apk add --no-cache`)를 씁니다. `docker history`로 어느 레이어가 큰지 봅니다. [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage)

## 데이터 · 네트워크

### Q10. 볼륨과 바인드 마운트 중 무엇을 쓰나요?

DB 데이터처럼 Docker가 관리해도 되는 데이터는 볼륨, 개발 중인 소스 코드·설정 파일처럼 호스트에서 직접 고치는 파일은 바인드 마운트를 씁니다. Windows에서는 Windows 폴더 바인드 마운트가 볼륨보다 느릴 수 있습니다. [볼륨](../part3-data/02-volumes), [바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs)

### Q11. 컨테이너에서 내 PC(호스트)의 서비스에 접속하려면?

Docker Desktop에서는 `host.docker.internal`이라는 이름으로 호스트에 접속합니다. 리눅스 Engine에서는 `--add-host host.docker.internal:host-gateway`(Engine 20.10 이후)를 주어 같은 이름을 쓸 수 있습니다. 컨테이너 안의 `localhost`는 컨테이너 자신입니다. [네트워크 기초](../part4-network/01-network-basics)

### Q12. 컨테이너끼리 IP 주소로 통신해도 되나요?

컨테이너 IP는 다시 만들 때마다 바뀔 수 있으므로 이름을 씁니다. 같은 사용자 정의 네트워크(Compose는 자동으로 만들어 줌)에 두면 컨테이너 이름·서비스 이름으로 찾을 수 있습니다. [사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network)

### Q13. DB 포트를 `-p`로 열어야 웹 컨테이너가 접속하나요?

아닙니다. 같은 네트워크의 컨테이너끼리는 포트 매핑 없이 통신합니다. `-p`는 호스트 바깥에서 접속할 때만 필요하며, DB는 열지 않는 편이 안전합니다. 개발 중 DB 도구로 접속해야 하면 `127.0.0.1:5432:5432`처럼 내 PC에서만 열리게 합니다.

## Compose · 운영

### Q14. `docker-compose`와 `docker compose`는 다른가요?

`docker-compose`(하이픈)는 Python으로 만든 v1이고 2023년에 지원이 끝났습니다. `docker compose`(띄어 씀)는 Docker CLI 플러그인인 v2입니다. compose 파일 맨 위의 `version:` 키도 v2에서는 쓰지 않습니다. [Compose 명령](../part5-compose/02-compose-commands)

### Q15. `depends_on`을 줬는데 웹이 DB보다 먼저 연결을 시도해서 실패해요.

기본 `depends_on`은 컨테이너 시작 순서만 맞춥니다. DB에 `healthcheck`를 두고 웹에 `condition: service_healthy`를 줍니다. 그래도 앱은 연결 실패 시 재시도하도록 만드는 것이 좋습니다. [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)

### Q16. 디스크가 가득 찼어요. `docker system prune`을 해도 되나요?

혼자 쓰는 PC에서 무엇이 지워지는지 알고 쓴다면 괜찮지만, 여러 프로젝트를 쓰는 PC에서는 다른 프로젝트의 멈춘 컨테이너·이미지·캐시까지 지울 수 있습니다. 먼저 `docker system df`로 무엇이 큰지 보고, 내 것부터 이름으로 지웁니다. [정리와 디스크 관리](../part6-operations/04-cleanup-disk)

### Q17. 로그가 너무 커져요.

기본 `json-file` 로그 드라이버는 회전하지 않으면 계속 커집니다. `--log-opt max-size=10m --log-opt max-file=3`처럼 걸거나, 엔진 설정(`daemon.json`)에 기본값을 둡니다. 엔진 기본값은 새로 만드는 컨테이너부터 적용됩니다. [로그 드라이버와 로그 회전](../part6-operations/01-logging)

### Q18. 운영 서버에 Compose를 써도 되나요?

서버 한 대에서 몇 개의 컨테이너를 돌리는 규모라면 Compose와 재시작 정책으로 충분한 경우가 많습니다. 여러 서버, 자동 복구·확장, 무중단 배포가 필요해지면 Swarm이나 Kubernetes를 검토합니다. [오케스트레이션이 왜 필요한가](../part9-orchestration/01-why-orchestration)

## 보안 · 배포

### Q19. 비밀번호를 어디에 두나요?

Dockerfile(`ENV`·`ARG`)과 compose.yaml에 적지 않습니다. 실행 시 환경 변수 파일(`.env`, git에 올리지 않음)이나 Compose 시크릿으로 넘기고, 빌드 중 필요한 비밀은 BuildKit 시크릿 마운트로 넘깁니다. 운영에서는 클라우드·오케스트레이터의 시크릿 저장소를 씁니다. [시크릿 관리](../part7-security/03-secrets)

### Q20. 컨테이너를 root로 돌리면 안 되나요?

컨테이너의 root는 격리가 깨지거나 호스트 폴더가 마운트되어 있을 때 호스트에 큰 영향을 줄 수 있습니다. 이미지에 사용자를 만들고 `USER`로 바꿉니다. 참고로 Docker Engine 20.10 이후에는 컨테이너 안에서 비루트 사용자도 80번 같은 1024 미만 포트를 열 수 있게 기본 설정되어 있어, 포트 때문에 root를 고집할 이유는 줄었습니다. [비루트 사용자](../part7-security/02-non-root)

### Q21. 공식 이미지는 믿어도 되나요?

Docker Hub의 Docker Official Images와 검증된 게시자(Verified Publisher) 이미지는 관리 주체가 분명합니다. 그래도 취약점은 있을 수 있으므로 태그를 고정하고 정기적으로 스캔·업데이트합니다. 출처가 불분명한 개인 이미지는 Dockerfile을 확인할 수 없다면 쓰지 않습니다. [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning)

### Q22. 이미지에 들어간 오픈 소스 라이선스는 신경 써야 하나요?

이미지에는 베이스 OS 패키지와 라이브러리가 함께 들어가므로, 이미지를 외부에 배포하거나 제품에 포함하면 라이선스 의무가 생길 수 있습니다. SBOM으로 구성 목록을 뽑아 둘 수 있지만, 의무가 무엇인지에 대한 판단은 이 위키가 확정할 수 없으므로 법무·라이선스 담당 부서에 확인합니다.
