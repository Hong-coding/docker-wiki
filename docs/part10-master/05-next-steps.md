---
title: 다음 단계
---

# 다음 단계

<LessonMeta level="마스터" :minutes="20" prev="파트별 체크 질문과 실습 과제, 종합 과제로 Part 0부터 Part 9까지 배운 것을 점검했습니다." />

## 이번에 배울 것

- 이 위키를 마친 지금 할 수 있는 것과, 아직 다루지 않은 것
- 다음 공부 길 네 갈래: **Kubernetes**, **클라우드 컨테이너 서비스**, **CI/CD·공급망 보안**, **관측(로그·메트릭)**
- 공부 길을 고르는 기준과 추천 순서
- 관련 자격증의 이름과 성격(세부 조건은 공식 사이트에서 확인)

## 먼저 알아 둘 것

이 레슨에서 소개하는 서비스와 자격증은 **이름과 큰 성격만** 적었습니다. 가격, 시험 범위, 지원 기능은 자주 바뀌므로 공부를 시작하기 전에 반드시 각 공식 사이트에서 확인합니다. 내용은 작성 시점(2026-11) 기준이며, 이 위키 환경에서는 클라우드 서비스와 Kubernetes 클러스터를 실제로 만들지 않았습니다.

새로 나오는 용어를 먼저 풉니다.

| 용어 | 뜻 |
|---|---|
| Kubernetes(쿠버네티스, k8s) | 여러 서버에 걸쳐 컨테이너를 배치·복구·확장하는 오픈 소스 오케스트레이터. CNCF가 관리 |
| CNCF | Cloud Native Computing Foundation. Kubernetes 등 클라우드 네이티브 오픈 소스 프로젝트를 관리하는 재단(Linux Foundation 산하) |
| 매니지드 서비스 | 클라우드 업체가 서버·제어부를 대신 운영해 주는 서비스 |
| 서버리스 컨테이너 | 서버(노드)를 직접 관리하지 않고 컨테이너 이미지만 주면 실행해 주는 방식 |
| IaC | Infrastructure as Code. 서버·네트워크 같은 인프라를 코드(파일)로 정의하고 관리하는 방식 |

## 비유로 이해하기

지금까지는 **식당 한 곳의 주방장**이 되는 법을 배웠습니다. 레시피(Dockerfile)를 쓰고, 요리(컨테이너)를 내고, 주방 여러 칸(Compose)을 한꺼번에 돌리고, 위생(보안)과 재고(디스크)를 관리할 수 있습니다.

다음 단계는 갈래가 나뉩니다.

- **체인점 본부(Kubernetes)**: 여러 지점(서버)에 같은 메뉴를 내보내고, 한 지점이 문을 닫으면 다른 지점에서 대신 내는 법.
- **푸드코트 입점(클라우드 컨테이너 서비스)**: 건물·전기·청소는 건물주(클라우드)가 맡고, 나는 요리만 하는 법.
- **식자재 유통 관리(CI/CD·공급망 보안)**: 재료(이미지)가 어디서 와서 어떻게 검수되어 주방에 들어오는지 자동화하는 법.
- **매장 CCTV와 매출 보고서(관측)**: 무슨 일이 일어나는지 숫자와 기록으로 보는 법.

## 개념 설명

### 이 위키로 할 수 있게 된 것

```mermaid
flowchart LR
  p0["Part 0~1<br/>실행 · 관찰"] --> p2["Part 2<br/>이미지 만들기"]
  p2 --> p3["Part 3~4<br/>데이터 · 네트워크"]
  p3 --> p5["Part 5<br/>Compose"]
  p5 --> p6["Part 6~7<br/>운영 · 보안"]
  p6 --> p8["Part 8<br/>실전 배포"]
  p8 --> p9["Part 9<br/>오케스트레이션 맛보기"]
  p9 --> p10["Part 10<br/>진단 · 해결"]
```

도식은 이 위키의 흐름입니다. 단일 서버에서 컨테이너를 만들고 운영하고 배포하고, 문제가 생기면 스스로 진단하는 데까지 왔습니다.

| 할 수 있는 것 | 아직 다루지 않은 것 |
|---|---|
| Dockerfile로 작고 안전한 이미지 만들기 | 여러 서버 클러스터의 실제 운영 |
| Compose로 개발 환경 구성 | 자동 확장(오토스케일링), 서비스 메시 |
| 로그·리소스·헬스 체크 설정 | 중앙 로그 수집, 메트릭 대시보드 구축 |
| 레지스트리와 CI로 이미지 배포 흐름 이해 | 클라우드 계정·권한(IAM) 설계, IaC |
| 오류 메시지로 원인 찾기 | 컨테이너 런타임 내부(cgroups·namespaces) 깊이 |

### 갈래 1. Kubernetes

Docker Compose와 Swarm으로 "원하는 상태를 파일로 적으면 맞춰 준다"는 감각을 익혔다면, Kubernetes는 그 감각을 훨씬 넓은 범위로 키운 것입니다. 현재 컨테이너 오케스트레이션의 사실상 표준으로 널리 쓰입니다.

공부 순서 추천입니다.

1. **개념**: Pod, Deployment, Service, ConfigMap, Secret, PersistentVolumeClaim, Ingress, Namespace. [Kubernetes로 넘어가는 다리](../part9-orchestration/03-to-kubernetes)에서 Compose와 대응시킨 표를 다시 봅니다.
2. **로컬 클러스터**: PC에서 작은 클러스터를 띄웁니다. 선택지로 Docker Desktop에 들어 있는 Kubernetes 기능, kind(Kubernetes in Docker), minikube, k3d 등이 있습니다. 모두 Docker 위에서 돌 수 있어 지금까지 배운 지식이 그대로 쓰입니다.
3. **kubectl**: Kubernetes의 명령줄 도구입니다. `kubectl get`, `describe`, `logs`, `exec`는 이 위키의 `docker ps`, `inspect`, `logs`, `exec`와 역할이 거의 같습니다.
4. **패키지 관리**: Helm(차트로 여러 리소스를 묶어 설치)과 Kustomize(환경별 설정 덮어쓰기). Compose의 override·profiles와 비슷한 고민을 해결합니다.
5. **운영**: 프로브(readiness·liveness), 리소스 요청·한도, 롤링 업데이트, HPA(수평 자동 확장).

| 이 위키에서 배운 것 | Kubernetes에서 비슷한 것 |
|---|---|
| `docker run` 컨테이너 | Pod |
| Compose 서비스 + `deploy.replicas` | Deployment |
| 사용자 정의 네트워크의 이름 찾기 | Service + 클러스터 DNS |
| `HEALTHCHECK` | readinessProbe · livenessProbe |
| `--memory`, `--cpus` | resources.requests · limits |
| 볼륨 | PersistentVolume · PersistentVolumeClaim |
| `.env`, 시크릿 | ConfigMap · Secret |
| `docker logs`, `docker exec` | `kubectl logs`, `kubectl exec` |

::: tip 트러블슈팅 습관은 그대로 갑니다
Kubernetes에서도 진단 순서는 같습니다. `kubectl get pods`(상태) → `kubectl logs`(마지막 출력) → `kubectl describe pod`(이벤트·종료 이유, `OOMKilled` 포함) → `kubectl exec`(안에서 확인) → `kubectl get events`(시간순 기록). Part 10에서 익힌 종료 코드 표도 그대로 씁니다.
:::

### 갈래 2. 클라우드 컨테이너 서비스

클라우드 업체는 컨테이너를 실행하는 방법을 여러 층으로 제공합니다. 아래로 갈수록 내가 관리할 것이 줄고, 대신 세부 조정 범위도 줄어듭니다.

```mermaid
flowchart TD
  vm["가상 서버 + Docker 직접 설치<br/>모든 것을 내가 관리"] --> k8s["매니지드 Kubernetes<br/>제어부는 클라우드가 관리"]
  k8s --> orch["업체 고유 컨테이너 오케스트레이션<br/>클러스터 개념은 있음"]
  orch --> sl["서버리스 컨테이너<br/>이미지만 주면 실행"]
```

도식은 위에서 아래로 갈수록 클라우드가 대신 관리하는 범위가 넓어진다는 뜻입니다.

| 층 | AWS | Microsoft Azure | Google Cloud |
|---|---|---|---|
| 매니지드 Kubernetes | Amazon EKS | Azure Kubernetes Service(AKS) | Google Kubernetes Engine(GKE) |
| 업체 고유 오케스트레이션 | Amazon ECS | | |
| 서버리스 컨테이너 | AWS Fargate(ECS·EKS와 함께 사용), AWS App Runner | Azure Container Apps, Azure Container Instances | Cloud Run |
| 이미지 레지스트리 | Amazon ECR | Azure Container Registry(ACR) | Artifact Registry |

(빈칸은 그 층에 딱 대응하는 대표 서비스를 이 표에 적지 않았다는 뜻입니다. 서비스 이름과 구성은 바뀔 수 있으므로 각 업체의 공식 문서를 확인합니다.)

어느 서비스를 고르든 공통으로 필요한 것은 이 위키에서 배운 것들입니다.

- 작은 이미지와 고정된 태그·다이제스트([이미지 태그 · 다이제스트](../part1-container/06-tags-registry))
- `0.0.0.0`에서 듣는 앱, 환경 변수로 받는 설정([포트 매핑과 환경 변수](../part1-container/04-ports-env))
- 헬스 체크 경로([헬스 체크](../part6-operations/03-healthcheck))
- SIGTERM에 정상 종료하는 앱([CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint))
- 비루트 실행과 시크릿 분리([보안](../part7-security/01-security-basics))

::: warning 클라우드는 비용이 듭니다
클라우드 서비스는 사용한 만큼 요금이 나옵니다. 연습용 계정을 만들 때는 예산 알림을 걸고, 실습이 끝나면 만든 자원을 모두 지웁니다. 회사 계정으로 실습할 때는 담당 부서의 정책과 권한을 먼저 확인합니다.
:::

### 갈래 3. CI/CD와 공급망 보안

[GitHub Actions로 이미지 빌드 · 푸시](../part8-practice/04-github-actions)에서 맛본 흐름을 깊게 파는 갈래입니다.

- **CI/CD 도구**: GitHub Actions, GitLab CI/CD, Jenkins 등. 빌드 캐시를 레지스트리나 CI 캐시에 저장하는 법(`docker buildx`의 캐시 내보내기)을 익힙니다.
- **GitOps**: 배포할 상태를 git 저장소에 두고 도구가 클러스터를 그 상태로 맞추는 방식. Argo CD, Flux가 대표적입니다.
- **공급망 보안**: 이미지가 누가, 어떤 소스로, 어떤 의존성으로 만들었는지 증명하는 것. SBOM(소프트웨어 구성 목록), 이미지 서명(Sigstore의 cosign 등), 빌드 증명(provenance)을 공부합니다. `docker buildx build`의 `--sbom`, `--provenance` 옵션이 출발점입니다(BuildKit·Buildx 버전에 따라 지원 범위가 다르므로 공식 문서 확인).

### 갈래 4. 관측(Observability)

[모니터링](../part6-operations/05-monitoring)에서 `docker stats`와 `docker events`를 봤다면, 다음은 여러 서버의 정보를 한곳에 모으는 것입니다.

- **메트릭**: Prometheus(수집·저장), Grafana(대시보드), cAdvisor(컨테이너 메트릭 수집)
- **로그**: 컨테이너 로그를 중앙으로 모으는 Fluent Bit·Fluentd, 저장·검색하는 Elasticsearch·OpenSearch·Loki
- **추적**: 요청 하나가 여러 서비스를 거치는 길을 보는 분산 추적. OpenTelemetry가 표준으로 자리 잡고 있습니다.

### 어느 갈래부터 갈까

```mermaid
flowchart TD
  s["지금 상황"] --> q1{"회사 서비스가<br/>이미 Kubernetes인가"}
  q1 -->|"예"| k["갈래 1 Kubernetes"]
  q1 -->|"아니오"| q2{"클라우드에 배포할 계획"}
  q2 -->|"예"| c["갈래 2 클라우드<br/>서버리스 컨테이너부터"]
  q2 -->|"아니오"| q3{"배포를 자주 손으로 하나"}
  q3 -->|"예"| ci["갈래 3 CI/CD"]
  q3 -->|"아니오"| o["갈래 4 관측<br/>또는 갈래 1 기초"]
```

일하는 곳이 이미 Kubernetes를 쓰면 Kubernetes부터, 클라우드 배포를 앞두고 있으면 가장 단순한 서버리스 컨테이너부터, 배포를 손으로 반복하고 있다면 CI/CD부터 시작합니다. 딱히 정해진 것이 없다면 관측이나 Kubernetes 기초가 무난합니다.

### 자격증

자격증은 공부 범위를 정해 주는 지도로 쓸모가 있습니다. 아래는 이름과 성격만 적었습니다. 시험 방식·비용·유효 기간·범위는 바뀌므로 공식 사이트에서 확인합니다.

| 이름 | 주관 | 성격 |
|---|---|---|
| KCNA (Kubernetes and Cloud Native Associate) | CNCF · Linux Foundation | 클라우드 네이티브·Kubernetes 입문 개념 |
| CKAD (Certified Kubernetes Application Developer) | CNCF · Linux Foundation | Kubernetes 위에서 앱을 배포·설정하는 실기 |
| CKA (Certified Kubernetes Administrator) | CNCF · Linux Foundation | 클러스터 운영·관리 실기 |
| CKS (Certified Kubernetes Security Specialist) | CNCF · Linux Foundation | Kubernetes 보안 실기 |

이 밖에 각 클라우드 업체(AWS, Microsoft Azure, Google Cloud)도 자체 자격증 과정을 운영합니다. Docker 자체 자격증(Docker Certified Associate)은 운영 주체와 현재 응시 가능 여부를 이 위키에서 확인하지 못했으므로, 관심이 있으면 공식 안내를 직접 확인합니다.

::: info 자격증보다 먼저
면접이나 실무에서 더 설득력 있는 것은 **직접 만든 결과물**입니다. 이 위키의 Part 8 실습을 내 앱으로 바꿔 Dockerfile·compose.yaml·CI 워크플로를 저장소에 정리해 두면 좋은 포트폴리오가 됩니다. 이때 비밀번호·토큰·사내 주소가 저장소에 들어가지 않았는지 꼭 확인합니다.
:::

### 꾸준히 볼 곳

- Docker 공식 문서(docs.docker.com)의 릴리스 노트: Engine·Compose·Buildx·Desktop의 새 기능과 바뀐 동작
- 사용하는 공식 이미지의 Docker Hub 페이지: 태그 정책, 환경 변수, 지원 종료 안내
- Kubernetes 공식 문서(kubernetes.io)의 튜토리얼

자세한 목록은 부록의 [참고 자료](../appendix/05-references)에 모았습니다.

## 자주 하는 실수

### 1. Docker 기초 없이 Kubernetes부터 시작함

```text
Back-off restarting failed container
```

- **원인**: Kubernetes에서 Pod가 계속 재시작하는 흔한 메시지인데, 컨테이너 자체(이미지·명령·포트·종료 코드)를 진단하는 법을 모르면 원인을 찾지 못합니다.
- **해결**: 같은 이미지를 `docker run`으로 먼저 띄워 문제를 좁힙니다. 이 위키의 Part 1·2·10이 그대로 쓰입니다.

### 2. 클라우드 자원을 지우지 않음

- **증상**: 실습 뒤 한 달 후 요금 청구서를 받습니다.
- **원인**: 로드 밸런서, 디스크, 레지스트리 저장 공간처럼 컨테이너를 지워도 남는 자원이 있습니다.
- **해결**: 실습용 자원에 공통 태그·이름 규칙(이 위키의 `dw-`처럼)을 붙이고, 예산 알림을 걸고, 끝날 때 목록을 확인합니다.

### 3. 도구 목록만 늘림

- **증상**: Helm, Argo CD, Prometheus, 서비스 메시를 모두 설치했는데 무엇이 문제인지 설명하지 못합니다.
- **원인**: 해결할 문제보다 도구를 먼저 골랐습니다.
- **해결**: "지금 무엇이 불편한가"를 한 문장으로 적고, 그것을 푸는 도구 하나만 붙입니다.

## 직접 해 보기

### 문제 1 ⭐ 내 공부 길 정하기

위 "어느 갈래부터 갈까" 흐름도를 따라가 내 갈래를 고르고, 그 이유를 두 문장으로 적어 보세요.

::: details 정답 보기
정답은 사람마다 다릅니다. 예: "회사 서비스가 이미 EKS에서 돌고 있어서 Kubernetes부터 공부한다. 우선 kind로 로컬 클러스터를 띄우고 kubectl 진단 명령을 익힌다."
:::

### 문제 2 ⭐ 대응표 채우기

Compose의 `depends_on` + `healthcheck` 조합은 Kubernetes에서 무엇으로 대신하나요?

::: details 정답 보기
Kubernetes에는 Compose의 `depends_on` 같은 시작 순서 지정이 기본으로 없습니다. 각 컨테이너에 readinessProbe를 두어 준비된 Pod에만 트래픽이 가게 하고, 앱이 의존 서비스 연결 실패 시 재시도하게 만듭니다. 꼭 순서가 필요하면 initContainer로 기다리게 하기도 합니다.
:::

### 문제 3 ⭐⭐ 클라우드로 옮길 준비 점검

내 앱 이미지가 서버리스 컨테이너 서비스에서 잘 돌려면 확인할 것 다섯 가지를 적어 보세요.

::: details 정답 보기

1. 앱이 `0.0.0.0`과 환경 변수로 받은 포트(많은 서비스가 `PORT` 환경 변수를 줌)에서 듣는가
2. 설정·비밀을 환경 변수나 시크릿으로 받는가(이미지 안에 없음)
3. 컨테이너 안 파일에 데이터를 저장하지 않는가(사라질 수 있음)
4. SIGTERM을 받으면 정상 종료하는가
5. 이미지 아키텍처가 서비스와 맞는가(`linux/amd64` 등), 이미지가 작고 태그가 고정됐는가
:::

### 문제 4 ⭐⭐⭐ 포트폴리오 저장소 만들기

Part 8에서 만든 앱 하나를 골라 `Dockerfile`, `.dockerignore`, `compose.yaml`, CI 워크플로, README로 구성된 저장소를 만든다고 할 때, 올리기 전에 확인할 것을 체크리스트로 쓰세요.

::: details 정답 보기

- `.env`, 키 파일, 토큰이 커밋되지 않았는가(`.gitignore` 확인, git 기록까지)
- Dockerfile·compose.yaml에 비밀번호가 하드코딩되지 않았는가(예시 값과 안내만)
- 사내 주소·회사명·실제 사용자 이름·경로가 없는가
- 베이스 이미지 태그가 고정됐는가, 비루트 사용자로 도는가
- README에 실행 방법(`docker compose up -d`)과 정리 방법이 있는가
- 사용한 외부 라이브러리·이미지의 라이선스 확인이 필요한 부분은 담당 부서에 확인했는가
:::

## 확인 퀴즈

1. Kubernetes에서 `docker inspect`의 `State`(종료 코드, OOMKilled)를 보려면 어떤 명령을 쓰나요?
2. 서버리스 컨테이너 서비스의 장점과 단점 하나씩은?
3. 공급망 보안에서 SBOM은 무엇인가요?
4. 클라우드 실습 비용을 막는 습관 두 가지는?

::: details 정답 보기

1. `kubectl describe pod <이름>`(Last State, Reason, Exit Code가 나옵니다).
2. 장점: 서버·클러스터를 관리하지 않아도 됨. 단점: 세부 설정(네트워크, 실행 시간, 지원 기능)의 자유도가 낮고, 업체마다 방식이 달라 옮기기 번거로울 수 있음.
3. 이미지(소프트웨어) 안에 들어 있는 패키지·라이브러리와 버전의 목록입니다.
4. 예산 알림 설정, 실습 자원에 이름 규칙·태그를 붙이고 끝날 때 모두 지우기.
:::

## 정리

- 이 위키로 단일 서버에서 컨테이너를 만들고 운영·배포·진단하는 힘을 갖췄습니다.
- 다음 갈래는 Kubernetes, 클라우드 컨테이너 서비스, CI/CD·공급망 보안, 관측입니다.
- 어느 갈래든 작은 이미지, `0.0.0.0` 바인딩, 환경 변수 설정, 헬스 체크, SIGTERM 처리, 비루트·시크릿 분리가 기본입니다.
- 진단 순서(상태 → 로그 → 상세 → 안에서 확인 → 이벤트)는 Kubernetes에서도 그대로 씁니다.
- 서비스·자격증의 세부 조건은 공식 사이트에서 확인합니다.

## 다음 단계

필요할 때 찾아보는 [부록](../appendix/)으로 이동합니다. 명령이 생각나지 않으면 [명령어 치트시트](../appendix/01-cli-cheatsheet), 용어가 헷갈리면 [용어 사전](../appendix/03-glossary)을 봅니다.
