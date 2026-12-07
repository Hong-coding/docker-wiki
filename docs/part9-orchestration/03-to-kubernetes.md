---
title: Kubernetes로 넘어가는 다리
---

# Kubernetes로 넘어가는 다리

<LessonMeta level="실전" :minutes="45" prev="Docker Swarm으로 레플리카 · 자가 치유 · 스케일 · 롤링 업데이트 · 롤백을 직접 해 보고, docker stack deploy와 Compose의 차이를 배웠습니다." />

## 이번에 배울 것

- Kubernetes(쿠버네티스, 줄여서 K8s)가 무엇이고 어떤 구조로 되어 있는지
- 핵심 객체 여섯 개: **Pod · Deployment · Service · Ingress · ConfigMap · Secret**
- 지금까지 배운 **Compose 개념과의 대응 표**
- Part 5의 한빛 카페 개발 환경을 Kubernetes 매니페스트(manifest, 원하는 상태를 적은 YAML 파일)로 옮기면 어떤 모양인지 읽어 보기
- `kubectl`로 하는 일과 Docker 명령의 대응
- 로컬에서 Kubernetes를 연습하는 방법: kind, minikube, Docker Desktop 내장 Kubernetes
- 다음에 무엇을 공부하면 좋은지

::: info 이 레슨의 매니페스트는 실행하지 않았습니다
이 위키 환경에서는 Kubernetes 클러스터를 켜지 않았고, 이 레슨의 매니페스트와 `kubectl` 명령도 **실행하지 않았습니다.** 다른 레슨과 달리 출력 블록이 없는 이유입니다. 매니페스트는 Kubernetes 공식 문서의 API(`apps/v1`, `v1`, `networking.k8s.io/v1`) 기준으로 썼으며, 실제로 적용해 보려면 아래 "로컬에서 연습하는 방법"의 도구를 직접 설치해야 합니다.
:::

## 먼저 알아 둘 것

- [오케스트레이션이 왜 필요한가](./01-why-orchestration): 선언형, 조정 루프, 자가 치유
- [Docker Swarm 맛보기](./02-swarm): 서비스, 레플리카, 롤링 업데이트
- [실습: 웹 + DB + 관리 도구 개발 환경](../part5-compose/06-dev-environment)의 compose.yaml. 이 레슨에서 Kubernetes로 옮겨 봅니다.

## 비유로 이해하기

Swarm이 **동네 카페 체인의 본사 운영팀**이었다면, Kubernetes는 **대형 프랜차이즈 본사**입니다.

- 하는 일의 본질은 같습니다. "각 지점에 바리스타 3명"이라는 목표를 지키고, 결원이 생기면 채우고, 레시피를 한 지점씩 바꿉니다.
- 다만 부서가 훨씬 세분화되어 있습니다. 인력 배치 부서(Deployment), 대표 전화 부서(Service), 건물 정문 안내 데스크(Ingress), 레시피 문서실(ConfigMap), 금고 관리실(Secret)이 따로 있고, 각 부서에 제출하는 **서식(매니페스트)** 이 정해져 있습니다.
- 서식이 많아 처음에는 복잡하지만, 각 서식이 하나의 일만 하므로 규모가 커져도 무너지지 않습니다.

## 개념 설명

### Kubernetes의 구조

```mermaid
flowchart TD
  kubectl["kubectl<br/>(docker CLI에 해당)"] -->|"매니페스트 적용"| api["API 서버"]
  subgraph cp["컨트롤 플레인"]
    api --> etcd[("etcd<br/>원하는 상태 저장")]
    api --> sch["스케줄러<br/>어느 노드에 둘지"]
    api --> ctl["컨트롤러<br/>조정 루프"]
  end
  sch --> n1
  ctl --> n2
  subgraph n1["워커 노드 1"]
    k1["kubelet"] --> p1["Pod"]
  end
  subgraph n2["워커 노드 2"]
    k2["kubelet"] --> p2["Pod"]
  end
```

- **kubectl**(큐브컨트롤): 사람이 쓰는 명령 도구입니다. `docker` CLI의 역할입니다.
- **API 서버**: 모든 요청을 받는 창구입니다.
- **etcd**: 원하는 상태를 저장하는 데이터베이스입니다. Swarm 매니저의 Raft 저장소에 해당합니다.
- **스케줄러**: 새 Pod를 어느 노드에 둘지 정합니다.
- **컨트롤러**: 원하는 상태와 실제 상태를 비교해 맞추는 조정 루프입니다.
- **kubelet**: 각 노드에서 Pod를 실제로 띄우는 일꾼입니다. 컨테이너는 containerd 같은 컨테이너 런타임이 실행합니다.

Docker로 만든 이미지는 Kubernetes에서도 그대로 씁니다. 이미지 형식(OCI 이미지)이 표준이기 때문입니다. 단, Kubernetes 1.24부터는 노드에서 Docker 엔진을 직접 쓰는 방식(dockershim)이 제거되어, 노드의 런타임은 보통 containerd나 CRI-O입니다. **Docker로 빌드한 이미지는 그대로 동작하므로** 개발자 입장에서 달라지는 것은 거의 없습니다.

### 핵심 객체 여섯 개

#### Pod

Pod(파드)는 Kubernetes가 띄우는 **가장 작은 단위**입니다. 컨테이너 1개(가끔 함께 붙어 다녀야 하는 여러 개)와 그 컨테이너가 쓰는 네트워크 주소·저장소를 묶은 것입니다. 같은 Pod 안의 컨테이너는 `localhost`로 서로 통신합니다.

Pod는 **일회용**입니다. 죽으면 같은 Pod가 살아나는 것이 아니라 새 Pod가 만들어지고 IP도 바뀝니다. 그래서 Pod를 직접 만드는 일은 거의 없고, 아래 Deployment가 Pod를 만들고 관리하게 합니다.

#### Deployment

Deployment(디플로이먼트)는 "이 Pod 템플릿으로 레플리카 N개를 유지하라"는 선언입니다. 롤링 업데이트와 롤백도 Deployment가 합니다. Swarm의 **서비스**, Compose의 **서비스 + deploy.replicas**에 해당합니다.

#### Service

Kubernetes의 Service(서비스)는 **Pod 묶음 앞에 붙는 변하지 않는 이름과 주소**입니다. Pod는 계속 바뀌지만 Service 이름(`db`, `web`)은 그대로이고, 그 뒤의 Pod들로 요청을 나눠 줍니다.

::: warning "서비스"라는 말이 다릅니다
Compose와 Swarm의 "서비스"는 **컨테이너를 띄우는 정의**입니다. Kubernetes의 Service는 **네트워크 이름·주소**만 담당하고, 컨테이너를 띄우는 것은 Deployment입니다. Compose의 서비스 하나를 Kubernetes로 옮기면 보통 **Deployment + Service 두 개**가 됩니다.
:::

| Service 종류 | 뜻 | Compose와 비교 |
|---|---|---|
| `ClusterIP`(기본) | 클러스터 안에서만 접근 | `ports` 없이 서비스 이름으로 접근 |
| `NodePort` | 모든 노드의 특정 포트(기본 30000~32767)로 공개 | `ports: "9351:3000"`과 비슷 |
| `LoadBalancer` | 클라우드의 외부 로드 밸런서를 붙여 공개 | (해당 없음) |

#### Ingress

Ingress(인그레스)는 **HTTP 요청을 주소(도메인·경로)에 따라 Service로 나눠 주는 규칙**입니다. `menu.example.com`은 web Service로, `/admin`은 다른 Service로 보내는 식입니다. TLS(HTTPS) 인증서도 여기서 붙입니다. [nginx 리버스 프록시 앞에 두기](../part8-practice/03-nginx-reverse-proxy)에서 nginx 설정 파일로 하던 일을 선언으로 적는 것입니다. Ingress 규칙을 실제로 처리하는 Ingress 컨트롤러(ingress-nginx 등)를 클러스터에 따로 설치해야 동작합니다.

#### ConfigMap

ConfigMap(컨피그맵)은 **비밀이 아닌 설정 값**을 담는 객체입니다. 환경 변수로 넣거나 파일로 마운트합니다. Compose의 `environment:`, `env_file:`, 설정 파일 바인드 마운트에 해당합니다.

#### Secret

Secret(시크릿)은 **비밀번호·토큰 같은 민감한 값**을 담는 객체입니다. 사용법은 ConfigMap과 비슷하지만 접근 권한을 따로 관리합니다. 주의할 점은, 기본 Secret 값은 **암호화가 아니라 base64 인코딩**일 뿐이라는 것입니다. 저장소 암호화, 접근 권한(RBAC), 외부 비밀 저장소 연동을 함께 갖춰야 안전합니다([시크릿 관리](../part7-security/03-secrets)).

### Compose와의 대응 표

| Compose | Kubernetes | 비고 |
|---|---|---|
| compose.yaml 파일 하나 | 매니페스트 여러 개(또는 `---`로 이은 한 파일) | 객체마다 서식이 따로 |
| 프로젝트(`name:`) | Namespace | 자원을 묶고 이름 충돌을 막음 |
| 서비스(컨테이너 정의) | **Deployment**(+ Pod 템플릿) | 레플리카·롤링 업데이트 담당 |
| 컨테이너 1개 | Pod 1개(안에 컨테이너 1개 이상) | Pod는 일회용 |
| `deploy.replicas` | `spec.replicas` | |
| 서비스 이름 DNS(`db`) | **Service**(ClusterIP) 이름 | `db`, 전체 이름은 `db.네임스페이스.svc.cluster.local` |
| `ports: "9351:3000"` | Service(NodePort/LoadBalancer) 또는 **Ingress** | 로컬 연습은 `kubectl port-forward`를 많이 씀 |
| nginx 리버스 프록시 설정 | **Ingress** + Ingress 컨트롤러 | |
| `environment:`, `env_file:` | **ConfigMap** | |
| `.env`의 비밀번호, `secrets:` | **Secret** | base64일 뿐, 암호화는 별도 설정 |
| 이름 있는 볼륨 | PersistentVolumeClaim(PVC) | 스토리지 클래스가 실제 디스크를 만듦 |
| `healthcheck:` | `livenessProbe` / `readinessProbe` / `startupProbe` | 준비(readiness)와 생존(liveness)을 나눔 |
| `depends_on` | (없음) | 앱 재시도, `initContainers`, readinessProbe로 해결 |
| `deploy.resources.limits` | `resources.limits` / `resources.requests` | requests는 스케줄링 기준 |
| `restart: unless-stopped` | (기본으로 다시 띄움) | Deployment가 항상 레플리카 유지 |
| `profiles` | (없음) | 매니페스트 묶음을 따로 두거나 Kustomize·Helm 사용 |
| `compose.override.yaml` | Kustomize overlay, Helm values | 환경별 차이 관리 |
| `docker compose up -d` | `kubectl apply -f 폴더` | |
| `docker compose down` | `kubectl delete -f 폴더` | |

```mermaid
flowchart LR
  subgraph compose["Compose의 서비스 web 하나"]
    cs["image · replicas · environment · ports · healthcheck"]
  end
  cs --> dep["Deployment<br/>image · replicas · probe"]
  cs --> svc["Service<br/>이름 · 포트"]
  cs --> cm["ConfigMap<br/>일반 설정"]
  cs --> sec["Secret<br/>비밀번호"]
  cs --> ing["Ingress<br/>외부 공개 규칙"]
```

Compose 서비스 하나에 함께 적던 내용이 Kubernetes에서는 역할별 객체 다섯 개로 나뉩니다. 처음에는 파일이 늘어나 번거로워 보이지만, 설정만 바꾸거나 공개 규칙만 바꿀 때 해당 객체 하나만 고치면 됩니다.

### 한빛 카페를 매니페스트로 옮기면

Part 5의 `web`(Node.js) + `db`(PostgreSQL) 구성에서 `web` 쪽만 옮겨 봅니다. **읽기용 예시이며 실행하지 않았습니다.** 이미지 이름 `registry.example.com/hanbit/cafe-web:1.0`은 레지스트리에 올렸다고 가정한 예시입니다(Kubernetes는 빌드하지 않고 레지스트리에서 이미지를 받습니다).

```yaml [k8s/web-config.yaml]
# 일반 설정: Compose의 environment에 해당
apiVersion: v1
kind: ConfigMap
metadata:
  name: web-config
data:
  DB_HOST: db
  DB_NAME: cafe
```

```yaml [k8s/web-secret.yaml]
# 비밀 값: 실제로는 이 파일을 git에 올리지 않고
# kubectl create secret 이나 외부 비밀 저장소로 만듭니다
apiVersion: v1
kind: Secret
metadata:
  name: web-secret
type: Opaque
stringData:
  DB_USER: cafe
  DB_PASSWORD: example-only-password
```

```yaml [k8s/web-deployment.yaml]
# 컨테이너 정의와 레플리카: Compose의 services.web
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: registry.example.com/hanbit/cafe-web:1.0
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: web-config
            - secretRef:
                name: web-secret
          resources:
            requests:
              memory: 64Mi
              cpu: 100m
            limits:
              memory: 128Mi
              cpu: 500m
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            periodSeconds: 20
```

```yaml [k8s/web-service.yaml]
# 변하지 않는 이름: Compose의 서비스 이름 DNS
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 3000
```

```yaml [k8s/web-ingress.yaml]
# 외부 공개 규칙: Compose의 ports, nginx 리버스 프록시
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web
spec:
  rules:
    - host: menu.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
```

읽는 요령은 다음과 같습니다.

| 부분 | 뜻 |
|---|---|
| `apiVersion`, `kind` | 어떤 서식(객체 종류)인지. 모든 매니페스트에 있음 |
| `metadata.name` | 객체 이름 |
| `spec` | 원하는 상태 |
| `labels` / `selector` | **라벨로 짝을 짓습니다.** Deployment가 만든 Pod에 `app: web` 라벨이 붙고, Service는 `app: web` 라벨이 붙은 Pod로 요청을 보냅니다 |
| `envFrom` | ConfigMap·Secret의 값을 통째로 환경 변수로 넣기(Compose의 `env_file`과 비슷) |
| `requests` / `limits` | requests는 "최소 이만큼 필요"(스케줄링 기준), limits는 "이 이상 못 씀"(Compose의 `limits`) |
| `Mi`, `100m` | 메모리 단위 MiB, CPU 단위 밀리코어(100m = 0.1코어) |
| `readinessProbe` | 준비가 안 됐으면 Service가 요청을 보내지 않음 |
| `livenessProbe` | 계속 실패하면 컨테이너를 재시작 |

```mermaid
flowchart LR
  user["사용자"] -->|"menu.example.com"| ing["Ingress web"]
  ing --> svc["Service web<br/>selector app=web"]
  svc --> p1["Pod (app=web)"]
  svc --> p2["Pod (app=web)"]
  dep["Deployment web<br/>replicas 2"] -.->|"만들고 유지"| p1
  dep -.-> p2
  cm["ConfigMap"] -.->|"envFrom"| p1
  sec["Secret"] -.->|"envFrom"| p2
```

요청은 Ingress → Service → Pod로 흐릅니다. Pod를 만들고 개수를 지키는 것은 Deployment이고, Service는 라벨(`app=web`)로 Pod를 찾아 요청을 나눠 줍니다. 설정 값은 ConfigMap과 Secret에서 Pod의 환경 변수로 들어갑니다.

`depends_on`은 옮기지 않았습니다. Kubernetes에는 시작 순서 키가 없고, `readinessProbe`와 앱의 DB 재연결로 해결합니다. DB(`db`)는 StatefulSet + PVC로 옮기거나, 운영에서는 클라우드의 관리형 DB를 쓰는 경우가 많아 이 예시에서는 생략했습니다.

### kubectl과 docker 명령 대응

이 위키 환경에서 실행하지 않았습니다. 명령 모양만 비교합니다.

| 하고 싶은 일 | Docker / Compose | kubectl |
|---|---|---|
| 원하는 상태 적용 | `docker compose up -d` | `kubectl apply -f k8s/` |
| 목록 보기 | `docker compose ps` | `kubectl get pods`, `kubectl get deploy,svc` |
| 자세히 보기 | `docker inspect` | `kubectl describe pod 이름` |
| 로그 | `docker compose logs -f web` | `kubectl logs -f deploy/web` |
| 안에서 명령 | `docker compose exec web sh` | `kubectl exec -it deploy/web -- sh` |
| 개수 바꾸기 | `docker service scale web=3` | `kubectl scale deploy/web --replicas=3` |
| 이미지 바꾸기 | `docker service update --image` | `kubectl set image deploy/web web=이미지:태그` |
| 업데이트 진행 보기 | `docker service ps` | `kubectl rollout status deploy/web` |
| 롤백 | `docker service rollback` | `kubectl rollout undo deploy/web` |
| 내 PC에서 접속 | `ports: "9351:3000"` | `kubectl port-forward svc/web 9355:80` |
| 지우기 | `docker compose down` | `kubectl delete -f k8s/` |

Swarm의 `rollback`과 달리 `kubectl rollout undo`는 리비전 기록이 남아 있어 `--to-revision=번호`로 여러 단계 이전으로도 돌아갈 수 있습니다.

### 로컬에서 Kubernetes를 연습하는 방법

| 도구 | 방식 | 특징 |
|---|---|---|
| kind (Kubernetes IN Docker) | Docker 컨테이너를 Kubernetes 노드로 씀 | 가볍고 빠름. 여러 노드 클러스터도 컨테이너로 흉내. CI에서 많이 씀 |
| minikube | 가상 머신 또는 컨테이너 하나에 클러스터 | 대시보드·애드온(ingress 등)을 켜기 쉬움. 입문 자료가 많음 |
| k3d / k3s | 가벼운 배포판 k3s를 Docker에서 실행 | 자원이 적게 듦 |
| Docker Desktop 내장 Kubernetes | Docker Desktop 설정에서 켜는 단일 노드 클러스터 | 설치가 따로 필요 없음. 대신 Docker Desktop 설정 변경과 메모리 사용이 늘어남 |

이 위키 환경에서는 어느 것도 설치하거나 켜지 않았습니다. Docker Desktop 내장 Kubernetes는 **Settings → Kubernetes → Enable Kubernetes**에서 켜는 방식인데, Docker Desktop 설정을 바꾸고 엔진을 다시 시작하며 상시 메모리를 더 쓰므로, 다른 실습과 함께 쓰는 PC라면 켜기 전에 남은 메모리와 다른 작업에 미치는 영향을 먼저 따져 봅니다. kind는 Docker 컨테이너로만 동작하므로, 다 쓰고 클러스터를 지우면 깨끗하게 정리되어 연습용으로 권할 만합니다.

kind로 시작하는 흐름은 대략 이렇습니다(공식 문서 기준, 이 위키 환경에서 실행하지 않음).

```bash
kind create cluster --name dw-e-practice
kubectl cluster-info --context kind-dw-e-practice
kubectl apply -f k8s/
kubectl get pods
kind delete cluster --name dw-e-practice
```

kind 클러스터 안에서는 내 PC의 Docker 이미지가 바로 보이지 않으므로, 로컬 이미지를 쓰려면 `kind load docker-image 이미지:태그`로 넣어 줍니다. 설치 방법과 버전별 차이는 kind·minikube 공식 문서를 확인합니다.

::: tip 처음 공부 순서 추천
① kind나 minikube로 클러스터 만들기 → ② Deployment + Service를 `kubectl apply`하고 `port-forward`로 접속 → ③ `kubectl scale`, `set image`, `rollout undo`로 이 위키의 Swarm 실습을 그대로 반복 → ④ ConfigMap·Secret·Probe 붙이기 → ⑤ Ingress 컨트롤러 설치 → ⑥ Helm 또는 Kustomize로 환경별 설정 관리. Swarm에서 한 실습을 Kubernetes로 다시 하면 개념이 그대로 겹쳐 빠르게 익힐 수 있습니다.
:::

### Compose 파일을 자동으로 바꿔 주는 도구

Kompose처럼 compose 파일을 Kubernetes 매니페스트로 바꿔 주는 도구가 있습니다. 처음 모양을 잡는 데는 도움이 되지만, 결과물에는 Probe·requests·Ingress 같은 Kubernetes다운 설정이 빠지거나 어색하게 들어가는 경우가 많습니다. 변환 결과를 그대로 쓰지 말고 위의 대응 표를 보며 손으로 다듬는 것을 권합니다. (외부 도구를 쓸 때는 출처와 라이선스를 확인합니다.)

## 자주 하는 실수

이 레슨은 실행하지 않았으므로, 아래 메시지는 Kubernetes를 처음 쓸 때 흔히 만나는 상태 이름(공식 문서·`kubectl get pods`의 STATUS 칸 기준)입니다.

### 1. ImagePullBackOff / ErrImagePull

`kubectl get pods`의 STATUS가 `ImagePullBackOff`입니다.

- **원인**: 노드가 이미지를 받지 못했습니다. 내 PC에서만 빌드하고 레지스트리에 올리지 않았거나, 태그 오타, 비공개 레지스트리 인증 정보가 없습니다.
- **해결**: 이미지를 레지스트리에 올리고 태그를 확인합니다. kind라면 `kind load docker-image`. 비공개 레지스트리는 `imagePullSecrets`를 설정합니다.

### 2. CrashLoopBackOff

STATUS가 `CrashLoopBackOff`이고 RESTARTS 숫자가 계속 늘어납니다.

- **원인**: 컨테이너가 시작하자마자 죽고, Kubernetes가 점점 간격을 늘려 다시 띄우는 중입니다. 환경 변수 누락, DB 연결 실패, 잘못된 명령 등.
- **해결**: `kubectl logs pod이름 --previous`로 죽기 직전 로그를 봅니다. Docker의 `docker logs`와 같은 접근입니다([트러블슈팅](../part10-master/01-troubleshooting)).

### 3. Service로 접속이 안 됨

Pod는 Running인데 Service 이름으로 접속하면 응답이 없습니다.

- **원인**: Service의 `selector` 라벨과 Pod의 라벨이 다릅니다(`app: web` vs `app: cafe-web`). 또는 `targetPort`가 컨테이너 포트와 다릅니다.
- **해결**: `kubectl get endpoints web`(또는 EndpointSlice)로 Service 뒤에 Pod가 붙어 있는지 확인합니다. 비어 있으면 라벨부터 봅니다.

### 4. OOMKilled

`kubectl describe pod`에 `Reason: OOMKilled`가 보입니다.

- **원인**: `resources.limits.memory`를 넘었습니다. Docker에서 `--memory` 한도를 넘었을 때와 같습니다(종료 코드 137).
- **해결**: 실제 사용량을 보고 한도를 조정하거나 앱의 메모리 설정(JVM 힙 등)을 한도에 맞춥니다([리소스 제한](../part6-operations/02-resource-limits)).

## 직접 해 보기

클러스터 없이 할 수 있는 "읽고 옮기기" 연습입니다.

### 문제 1 ⭐

다음 Compose 키를 Kubernetes의 어떤 객체(또는 필드)로 옮기는지 쓰세요: `deploy.replicas`, `environment`, `healthcheck`, 서비스 이름 DNS, `ports`

::: details 정답 보기
`deploy.replicas` → Deployment의 `spec.replicas`, `environment` → ConfigMap(+ `env`/`envFrom`), `healthcheck` → `readinessProbe`/`livenessProbe`, 서비스 이름 DNS → Service, `ports` → Service(NodePort/LoadBalancer) 또는 Ingress, 로컬 연습은 `kubectl port-forward`.
:::

### 문제 2 ⭐

Compose의 서비스 하나를 Kubernetes로 옮기면 최소 어떤 객체 두 개가 필요한가요? 각각의 역할은?

::: details 정답 보기
Deployment(Pod를 만들고 레플리카·업데이트 관리)와 Service(변하지 않는 이름·주소로 Pod에 요청을 나눔)입니다.
:::

### 문제 3 ⭐⭐

`web-deployment.yaml`의 Pod 라벨을 `app: cafe-web`으로 바꿨는데 Service는 그대로 `selector: app: web`입니다. 어떤 일이 생기고 어떻게 고치나요?

::: details 정답 보기
Service가 짝지을 Pod를 찾지 못해 요청을 보낼 곳이 없습니다(Endpoints가 빔). Service의 `selector`를 `app: cafe-web`으로 맞추거나 Pod 라벨을 되돌립니다. Deployment의 `selector.matchLabels`와 템플릿 라벨도 서로 같아야 합니다.
:::

### 문제 4 ⭐⭐

Part 5 개발 환경의 `adminer` 서비스(`profiles: [tools]`, `127.0.0.1:9352`)를 Kubernetes에서 비슷하게 쓰려면 어떻게 하는 것이 좋을까요?

::: details 정답 보기
Deployment와 ClusterIP Service로만 만들고(외부 공개 Ingress 없음), 필요할 때 `kubectl port-forward svc/adminer 9352:8080`으로 내 PC에서만 접속합니다. 평소에는 `replicas: 0`으로 두거나 별도 매니페스트 묶음으로 분리해 필요할 때만 적용합니다.
:::

### 문제 5 ⭐⭐⭐

Part 5의 `db` 서비스(postgres:15-alpine, 이름 있는 볼륨, `pg_isready` 헬스 체크)를 Kubernetes로 옮길 때 고려할 점을 세 가지 이상 쓰세요.

::: details 정답 보기
① 데이터 보존: 이름 있는 볼륨 대신 PersistentVolumeClaim, 상태가 있는 앱은 Deployment보다 StatefulSet을 씁니다. ② 비밀번호: `POSTGRES_PASSWORD`는 Secret으로, git에 올리지 않습니다. ③ 헬스 체크: `pg_isready`를 `exec` 방식의 readinessProbe로 옮깁니다. ④ 노출: ClusterIP Service만 두고 외부에 열지 않습니다. ⑤ 운영에서는 백업·복구·고가용성을 직접 감당하기보다 클라우드의 관리형 DB를 검토합니다. ⑥ `requests`/`limits`로 메모리를 지정합니다.
:::

## 확인 퀴즈

1. Pod를 직접 만들지 않고 Deployment로 만드는 이유는 무엇인가요?
2. Compose의 "서비스"와 Kubernetes의 Service는 어떻게 다른가요?
3. Kubernetes Secret의 기본 저장 방식에서 주의할 점은?
4. `readinessProbe`와 `livenessProbe`의 차이는?
5. Docker로 빌드한 이미지를 Kubernetes에서 쓸 수 있나요?

::: details 정답 보기
1. Pod는 일회용이라 죽으면 다시 살아나지 않습니다. Deployment가 원하는 개수를 유지하고 롤링 업데이트·롤백을 해 줍니다.
2. Compose의 서비스는 컨테이너 정의 전체이고, Kubernetes Service는 Pod 묶음 앞의 변하지 않는 이름·주소(네트워크)만 담당합니다.
3. 기본값은 base64 인코딩일 뿐 암호화가 아닙니다. 저장소 암호화·접근 권한·외부 비밀 저장소를 함께 써야 합니다.
4. readiness는 "요청을 받을 준비가 됐나"(아니면 Service가 요청을 보내지 않음), liveness는 "살아 있나"(계속 실패하면 재시작)입니다.
5. 쓸 수 있습니다. 이미지 형식이 OCI 표준이고, 레지스트리에 올리면 노드의 런타임(containerd 등)이 받아 실행합니다.
:::

## 정리

- Kubernetes도 Swarm처럼 선언형 오케스트레이터이고, 역할별 객체로 원하는 상태를 적습니다.
- Compose 서비스 하나는 보통 **Deployment + Service**, 설정은 **ConfigMap**, 비밀은 **Secret**, 외부 공개는 **Ingress**로 옮깁니다.
- 객체끼리는 라벨과 selector로 짝을 짓습니다. `depends_on`은 없고, Probe와 앱 재시도로 해결합니다.
- 로컬 연습은 kind·minikube·k3d, 또는 Docker Desktop 내장 Kubernetes(설정 변경·메모리 증가 주의)로 합니다.
- Swarm에서 한 실습(scale · update · rollback)을 kubectl로 다시 해 보는 것이 가장 빠른 다리입니다.

## 다음 단계

Part 9를 마쳤습니다. 이제 지금까지 배운 것을 바탕으로 장애를 스스로 진단하고 고치는 법을 익힙니다. [Part 10 마스터 과정](../part10-master/01-troubleshooting)의 트러블슈팅부터 시작합니다.
