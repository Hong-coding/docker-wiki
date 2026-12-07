---
title: 학습 로드맵
---

# 학습 로드맵

Docker(도커)는 **프로그램과 그 프로그램이 돌아가는 데 필요한 모든 것(언어 런타임, 라이브러리, 설정)을 하나의 상자(컨테이너)에 담아, 어느 컴퓨터에서나 똑같이 실행하게 해 주는 도구**입니다. "내 PC에서는 되는데 서버에서는 안 돼요"를 없애고, 데이터베이스나 메시지 큐 같은 개발 도구를 명령 한 줄로 띄우고 지울 수 있게 해 줍니다. 이 위키는 Docker라는 이름만 들어 본 사람이 실무에서 이미지를 만들고, 개발 환경을 구성하고, 서버에 배포·운영할 수 있도록 순서대로 짜여 있습니다.

## 이 위키로 할 수 있게 되는 것

1. 컨테이너가 왜 필요한지, 가상 머신과 무엇이 다른지 설명할 수 있습니다.
2. 이미지를 받아 컨테이너를 실행·관찰·중지·삭제하고, 포트·환경 변수·재시작 정책을 다룰 수 있습니다.
3. Dockerfile로 작고 빠르게 빌드되는 이미지를 직접 만들 수 있습니다(레이어 캐시, 멀티 스테이지, BuildKit).
4. 볼륨과 바인드 마운트로 데이터를 지키고, 백업·복원할 수 있습니다.
5. 사용자 정의 네트워크로 컨테이너끼리 이름으로 통신하게 만들 수 있습니다.
6. Docker Compose로 웹 + DB 같은 여러 컨테이너 개발 환경을 파일 하나로 올리고 내릴 수 있습니다.
7. 로그·리소스·헬스 체크·디스크를 관리하고, 비루트 실행·시크릿 관리·취약점 스캔으로 안전하게 운영할 수 있습니다.
8. 실제 Node.js·Spring Boot 앱을 컨테이너화하고 GitHub Actions로 빌드·배포할 수 있습니다.
9. 장애와 오류 메시지를 스스로 진단해 해결하고, Kubernetes로 넘어갈 준비를 할 수 있습니다.

## 전체 흐름

```mermaid
flowchart TD
  p0["Part 0 시작하기"] --> p1["Part 1 이미지와 컨테이너"]
  p1 --> p2["Part 2 Dockerfile"]
  p1 --> p3["Part 3 데이터"]
  p2 --> p4["Part 4 네트워크"]
  p3 --> p4
  p4 --> p5["Part 5 Docker Compose"]
  p5 --> p6["Part 6 운영"]
  p5 --> p7["Part 7 보안"]
  p6 --> p8["Part 8 실전"]
  p7 --> p8
  p8 --> p9["Part 9 오케스트레이션"]
  p8 --> p10["Part 10 마스터 과정"]
  p9 --> p10
```

Part 0~1은 순서대로 봅니다. Part 1을 마친 뒤에는 이미지 만들기(Part 2)와 데이터(Part 3) 중 먼저 볼 것을 고를 수 있고, 네트워크(Part 4)와 Compose(Part 5)에서 다시 모입니다. Part 5 이후에는 운영(Part 6)과 보안(Part 7)을 거쳐 실전(Part 8)으로 갑니다.

```text
Part 0  시작하기          ─ 컨테이너가 필요한 이유, VM과 차이, 엔진·CLI·Desktop·레지스트리, 설치, hello-world
Part 1  이미지와 컨테이너  ─ run·ps·stop·rm, logs·exec·inspect, 포트·환경 변수, 재시작 정책, 태그·다이제스트
Part 2  Dockerfile        ─ FROM·RUN·COPY·CMD, ENTRYPOINT, 레이어와 캐시, .dockerignore, 멀티 스테이지, BuildKit
Part 3  데이터 다루기      ─ 쓰기 레이어, 볼륨, 바인드 마운트, tmpfs, 백업·복원
Part 4  네트워크          ─ IP·포트·NAT, bridge·host·none, 사용자 정의 네트워크와 DNS, 웹 + DB 통신
Part 5  Docker Compose    ─ compose.yaml, up·down, 네트워크·볼륨, depends_on·healthcheck, .env·profiles, 개발 환경
Part 6  운영              ─ 로그 드라이버, 메모리·CPU 제한, 헬스 체크, 정리와 디스크, 모니터링
Part 7  보안              ─ 격리의 한계, 비루트, 시크릿, 최소 이미지와 취약점 스캔
Part 8  실전              ─ Node.js·Spring Boot 컨테이너화, nginx 리버스 프록시, GitHub Actions, 레지스트리 배포
Part 9  오케스트레이션     ─ 왜 필요한가, Swarm 맛보기, Kubernetes로 넘어가는 다리
Part 10 마스터 과정        ─ 트러블슈팅, WSL2·빌드 문제, 오류 메시지 사전, 자가 진단, 다음 단계
부록                     ─ 명령어 치트시트, Dockerfile·Compose 레퍼런스, 용어 사전, FAQ, 참고 자료
```

## 나에게 맞는 시작점

| 지금 나는 | 추천 경로 |
|---|---|
| Docker를 한 번도 안 써 봤다 | Part 0부터 순서대로 전부 |
| `docker run`은 쳐 봤는데 Dockerfile은 모른다 | Part 1-3·1-4 복습 → Part 2 → Part 3 |
| 개발 환경(DB 등)을 컨테이너로 띄우고 싶다 | Part 1 → Part 3 → Part 4 → Part 5 |
| 내 앱을 이미지로 만들어 배포해야 한다 | Part 2 → Part 7 → Part 8 |
| 서버 운영을 맡게 되었다 | Part 6 → Part 7 → Part 10-1·10-3 |
| 다음은 Kubernetes를 배우려 한다 | Part 5 → Part 9 → Part 10-5 |

## 학습 계획 예시

| 기간 | 하루 1시간 기준 |
|---|---|
| 1주차 | Part 0 · Part 1 앞부분 |
| 2주차 | Part 1 나머지 |
| 3주차 | Part 2 |
| 4주차 | Part 3 · Part 4 |
| 5주차 | Part 5 |
| 6주차 | Part 6 |
| 7주차 | Part 7 |
| 8~9주차 | Part 8 |
| 10주차 | Part 9 · Part 10, 부록으로 복습 |

## 공부하는 방법

자세한 내용은 [이 위키로 공부하는 법](./how-to-study)에 있습니다. 핵심만 적으면 이렇습니다.

- **읽기만 하지 말고 반드시 명령을 직접 칩니다.** 출력 한 줄 한 줄이 무엇을 뜻하는지 확인하는 것이 가장 빠른 길입니다.
- **실습 이름에 `dw-` 접두사를 붙이고, 끝나면 내가 만든 것만 지웁니다.** `docker system prune` 같은 전체 정리 명령은 다른 프로젝트의 데이터까지 지울 수 있습니다.
- **오류 메시지를 끝까지 읽습니다.** Docker는 실패 이유를 `Error response from daemon:` 뒤에 그대로 알려 줍니다.
- 마친 레슨은 [진도 체크리스트](./checklist)에 표시합니다.

## 다음 단계

[Part 0. 시작하기](../part0-start/)부터 시작합니다.
