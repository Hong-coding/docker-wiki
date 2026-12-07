---
title: 'Part 9. 확장: 오케스트레이션'
---

# Part 9. 확장: 오케스트레이션

지금까지 배운 Docker와 Compose는 모두 **서버 한 대** 위의 이야기였습니다. 서비스가 커지면 서버 한 대로는 부족해지고, 서버가 고장 나면 서비스도 함께 멈춥니다. 컨테이너를 여러 서버에 나눠 띄우고, 죽으면 다시 살리고, 새 버전을 서비스 중단 없이 조금씩 바꿔 넣는 일을 사람이 손으로 하기는 어렵습니다. 이 일을 대신하는 도구를 오케스트레이터(orchestrator, 여러 컨테이너를 지휘하는 관리자)라고 합니다.

이 파트는 오케스트레이션을 **깊이 배우는 곳이 아니라, 문을 열어 보는 곳**입니다. 먼저 왜 필요한지를 그림으로 잡고, Docker에 들어 있는 오케스트레이터인 **Docker Swarm**을 PC 한 대에서 직접 켜서 복제·자가 치유·스케일·롤링 업데이트·롤백을 맛봅니다. 마지막으로 업계 표준인 **Kubernetes**의 핵심 개념을 지금까지 배운 Compose 개념과 짝지어, 다음 공부로 넘어갈 다리를 놓습니다.

## 이 파트가 왜 필요한가요?

- **"Compose로 운영해도 되나요?"라는 질문에 답할 수 있어야 합니다.** 서버 한 대, 작은 서비스라면 Compose로 충분할 때도 많습니다. 언제 오케스트레이터가 필요해지는지 기준을 알면 과한 설계도, 모자란 설계도 피할 수 있습니다.
- **채용 공고와 실무 대화의 절반은 Kubernetes입니다.** Pod, Deployment, Service, Ingress 같은 낱말을 처음 들었을 때 Compose의 무엇과 비슷한지 떠올릴 수 있으면 학습 속도가 크게 빨라집니다.
- **선언형(declarative) 사고방식을 익힙니다.** "컨테이너 3개를 띄워라"가 아니라 "컨테이너가 항상 3개 있어야 한다"라고 적어 두면 시스템이 그 상태를 지킵니다. Swarm과 Kubernetes 모두 이 생각 위에 서 있습니다.

## 학습 흐름

```mermaid
flowchart TD
  l1["01 오케스트레이션이 왜 필요한가<br/>여러 서버 · 자가 치유 · 롤링 업데이트 · 스케일"] --> l2["02 Docker Swarm 맛보기<br/>service · scale · update · rollback · stack"]
  l2 --> l3["03 Kubernetes로 넘어가는 다리<br/>Compose 개념과 대응 표"]
  l3 --> next["Part 10 마스터 과정"]
```

01에서 서버 한 대 운영의 한계와 오케스트레이터가 해 주는 일 네 가지를 정리합니다. 02에서는 Docker Desktop에서 Swarm을 잠깐 켜고, 컨테이너를 지워도 다시 살아나는 모습, 개수를 늘리고 줄이는 모습, 버전을 하나씩 바꾸고 되돌리는 모습을 직접 봅니다. 03에서는 Kubernetes의 기본 객체를 Compose 낱말로 번역해 보고, 로컬에서 Kubernetes를 연습하는 방법(kind, minikube 등)을 소개합니다.

## 레슨 목록

<PartLessons dir="part9-orchestration" />

## 이 파트를 마치면 할 수 있는 것

- 오케스트레이터가 해 주는 일(스케줄링, 자가 치유, 스케일, 롤링 업데이트, 서비스 디스커버리)을 설명할 수 있습니다.
- Compose와 Swarm, Kubernetes를 언제 고르는지 상황별 기준을 말할 수 있습니다.
- `docker swarm init`으로 단일 노드 Swarm을 만들고, `docker service create --replicas`, `scale`, `update`, `rollback`을 실행한 뒤 `docker swarm leave --force`로 되돌릴 수 있습니다.
- `docker stack deploy`가 compose 파일을 Swarm에 배포한다는 것과, Compose와 달라지는 점(`build` 미지원, `depends_on` 무시)을 설명할 수 있습니다.
- Pod · Deployment · Service · Ingress · ConfigMap · Secret을 Compose의 개념과 짝지어 설명하고, 간단한 매니페스트를 읽을 수 있습니다.

## 시작하기 전에

- [Part 5 Docker Compose](../part5-compose/01-why-compose)를 마쳤다고 가정합니다. 특히 `services`, `deploy.resources`, healthcheck 개념을 계속 씁니다.
- 02 레슨은 Docker 엔진을 **Swarm 모드로 바꿨다가 되돌립니다.** 회사 PC나 다른 사람과 함께 쓰는 Docker 환경이라면, 이미 Swarm을 쓰고 있지 않은지 `docker info`로 먼저 확인하는 절차를 꼭 따릅니다.
- 03 레슨의 Kubernetes 매니페스트는 **읽기용**입니다. 이 위키 환경에서는 Kubernetes 클러스터를 켜지 않았고 매니페스트도 실행하지 않았습니다. 직접 해 보려면 레슨에서 소개하는 도구를 설치해야 합니다.

## 막힐 때 팁

- **`This node is already part of a swarm`이 나와요.** 이미 Swarm 모드입니다. 누가, 왜 켰는지 모르면 `leave`하지 말고 그대로 둔 채 읽기만 합니다. 다른 사람의 서비스가 함께 사라질 수 있습니다.
- **Swarm을 계속 배워야 하나요?** 새로 시작하는 큰 프로젝트는 대부분 Kubernetes나 클라우드의 관리형 컨테이너 서비스를 고릅니다. Swarm은 "오케스트레이션이 무엇인지 몸으로 느끼는 가장 짧은 길"로 쓰는 것을 권합니다.
- **Kubernetes 용어가 너무 많아요.** 03 레슨의 대응 표 한 장만 기억합니다. 나머지 객체는 대부분 이 여섯 개의 변형이거나 보조입니다.

## 다음 단계

[오케스트레이션이 왜 필요한가](./01-why-orchestration)부터 시작합니다.
