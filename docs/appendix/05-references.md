---
title: 참고 자료
---

# 참고 자료

더 깊이 공부할 때 볼 공식 자료를 모았습니다. 공식 문서 사이트는 구조가 자주 바뀌므로, 링크는 **사이트의 첫 화면**처럼 오래 유지되는 주소만 적고, 그 안에서 찾을 문서는 **문서 제목**으로 적었습니다. 사이트 안 검색 창에 제목을 넣으면 찾을 수 있습니다. 작성 시점은 2026-11입니다.

## 어디서 찾을까

```mermaid
flowchart TD
  q["알고 싶은 것"] --> a{"Docker 명령 · 파일 문법"}
  a -->|"예"| d["docs.docker.com<br/>Reference"]
  a -->|"아니오"| b{"특정 이미지 사용법"}
  b -->|"예"| h["hub.docker.com<br/>이미지 페이지"]
  b -->|"아니오"| c{"Windows · WSL2 설정"}
  c -->|"예"| m["learn.microsoft.com<br/>WSL 문서"]
  c -->|"아니오"| k["kubernetes.io · 프로젝트 GitHub"]
```

명령과 파일 문법은 Docker 공식 문서의 Reference, 이미지별 환경 변수·태그는 Docker Hub의 이미지 페이지, WSL2 설정은 Microsoft 문서, 그 밖에 Kubernetes와 각 오픈 소스 프로젝트는 그 프로젝트의 공식 사이트에서 찾습니다.

## Docker 공식 문서

사이트: [https://docs.docker.com/](https://docs.docker.com/)

| 찾을 것 | 문서 위치(제목) | 이 위키의 관련 레슨 |
|---|---|---|
| 모든 `docker` 명령과 옵션 | Reference → CLI reference | [명령어 치트시트](./01-cli-cheatsheet) |
| Dockerfile 명령어 전체 | Reference → Dockerfile reference | [Dockerfile · Compose 레퍼런스 요약](./02-dockerfile-compose-reference) |
| compose.yaml 키 전체 | Reference → Compose file reference | [Dockerfile · Compose 레퍼런스 요약](./02-dockerfile-compose-reference) |
| 설치 방법 | Get Docker, Docker Desktop → Install, Docker Engine → Install | [설치하기](../part0-start/04-install) |
| Docker Desktop의 WSL2 백엔드 | Docker Desktop → WSL | [Windows · WSL2와 빌드 문제](../part10-master/02-wsl2-build-issues) |
| 빌드·BuildKit·캐시·멀티 플랫폼 | Build(Docker Build) 문서 | [BuildKit과 buildx](../part2-dockerfile/06-buildkit) |
| Dockerfile 작성 모범 사례 | Building best practices | [레이어와 빌드 캐시](../part2-dockerfile/04-layers-cache) |
| 볼륨·바인드 마운트·tmpfs | Engine → Storage | [볼륨](../part3-data/02-volumes) |
| 네트워크 드라이버 | Engine → Networking | [네트워크 드라이버](../part4-network/02-network-drivers) |
| Compose 사용법 | Docker Compose 문서 | [Compose 명령](../part5-compose/02-compose-commands) |
| 로그 드라이버 | Engine → Logging | [로그 드라이버와 로그 회전](../part6-operations/01-logging) |
| 리소스 제한 | Engine → Containers → Resource constraints | [리소스 제한](../part6-operations/02-resource-limits) |
| 정리(prune) | Engine → Prune unused Docker objects | [정리와 디스크 관리](../part6-operations/04-cleanup-disk) |
| 보안 | Engine → Security | [컨테이너 보안의 기본](../part7-security/01-security-basics) |
| 빌드 시크릿 | Build → Build secrets | [시크릿 관리](../part7-security/03-secrets) |
| Docker Scout | Docker Scout 문서 | [최소 이미지와 취약점 스캔](../part7-security/04-image-scanning) |
| Swarm 모드 | Engine → Swarm mode | [Docker Swarm 맛보기](../part9-orchestration/02-swarm) |
| 새 기능·바뀐 동작 | Release notes(Engine, Desktop, Compose, Buildx 각각) | [다음 단계](../part10-master/05-next-steps) |

::: tip 버전 확인 습관
공식 문서는 항상 최신 버전 기준입니다. 이 위키의 기준(Engine 25.0 · Compose v2.24 · Buildx 0.12)보다 새 기능이 문서에 보이면 Release notes에서 언제 추가됐는지 확인합니다.
:::

## 이미지와 레지스트리

| 자료 | 주소 | 볼 것 |
|---|---|---|
| Docker Hub | [https://hub.docker.com/](https://hub.docker.com/) | 공식 이미지 페이지의 태그 목록, 환경 변수, 볼륨 경로, 실행 예. 이 위키에서 쓴 `nginx`, `postgres`, `node`, `redis`, `eclipse-temurin`, `maven`, `alpine`, `busybox`, `registry` 모두 공식 이미지 페이지가 있습니다 |

## 표준과 오픈 소스 프로젝트

| 자료 | 주소 | 볼 것 |
|---|---|---|
| Open Container Initiative | [https://opencontainers.org/](https://opencontainers.org/) | 이미지·런타임 표준(OCI) |
| Moby 프로젝트(Docker Engine의 오픈 소스) | [https://github.com/moby/moby](https://github.com/moby/moby) | 엔진 소스와 이슈 |
| BuildKit | [https://github.com/moby/buildkit](https://github.com/moby/buildkit) | 빌드 엔진의 기능·이슈 |
| Docker Compose | [https://github.com/docker/compose](https://github.com/docker/compose) | Compose v2 릴리스·이슈 |
| Trivy | [https://github.com/aquasecurity/trivy](https://github.com/aquasecurity/trivy) | 취약점 스캐너 사용법 |

## Windows · WSL2

| 자료 | 주소 | 볼 것 |
|---|---|---|
| Microsoft WSL 문서 | [https://learn.microsoft.com/windows/wsl/](https://learn.microsoft.com/windows/wsl/) | 설치, 고급 설정(`.wslconfig`의 `memory`·`processors`·`swap`), 디스크 공간 관리 |

`.wslconfig` 변경과 `wsl --shutdown`은 PC의 모든 WSL 배포판과 Docker Desktop에 영향을 줍니다. 회사 PC라면 정책을 먼저 확인합니다.

## Kubernetes와 클라우드 네이티브

| 자료 | 주소 | 볼 것 |
|---|---|---|
| Kubernetes 공식 문서 | [https://kubernetes.io/docs/](https://kubernetes.io/docs/) | Concepts, Tutorials, kubectl 레퍼런스 |
| CNCF | [https://www.cncf.io/](https://www.cncf.io/) | 클라우드 네이티브 프로젝트 목록, 자격증(KCNA·CKAD·CKA·CKS) 안내 링크 |
| kind | [https://kind.sigs.k8s.io/](https://kind.sigs.k8s.io/) | Docker 위에 로컬 Kubernetes 클러스터 만들기 |

## 이 위키의 관련 문서

- [자주 만나는 오류 메시지 사전](../part10-master/03-error-dictionary): 오류 문장으로 찾기
- [트러블슈팅](../part10-master/01-troubleshooting): 진단 순서
- [용어 사전](./03-glossary): 낱말 뜻
- [자주 묻는 질문](./04-faq): 짧은 질문과 답

::: info 외부 자료를 볼 때
블로그·질문 사이트의 답은 버전이 오래됐거나 보안상 위험한 방법(`chmod 777`, `--privileged`, 인증서 검증 끄기)을 권하는 경우가 있습니다. 공식 문서와 비교해 보고, 출처가 불분명한 스크립트나 이미지는 내용을 확인하기 전에 실행하지 않습니다.
:::
