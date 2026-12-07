---
title: 'Part 8. 실전'
---

# Part 8. 실전

지금까지 배운 것을 **실제 앱**에 모두 적용하는 파트입니다. 작은 Node.js API와 Spring Boot(Java) API를 처음부터 컨테이너로 만들고, 그 앞에 nginx 리버스 프록시를 세우고, GitHub Actions로 이미지를 자동 빌드하는 워크플로를 쓰고, 마지막으로 레지스트리에 올려 서버에 배포·롤백하는 흐름까지 이어 봅니다.

예제는 "한빛 카페"의 메뉴 API입니다. 기능은 단순하게 두고, 대신 **운영에 올릴 수 있는 Dockerfile**을 만드는 데 집중합니다. 의존성 고정(`package-lock.json`, `npm ci`, Maven), 멀티 스테이지 빌드, 비루트 사용자, 종료 신호(SIGTERM) 처리, JVM 메모리 설정, 헬스 체크, 태그 전략처럼 실무에서 반드시 묻는 것들이 하나씩 등장합니다.

이 파트의 레슨은 앞 파트의 거의 모든 내용을 씁니다. 막히면 해당 파트로 돌아가 확인하고 오는 것을 권합니다.

## 이 파트가 왜 필요한가요?

- **튜토리얼 Dockerfile과 운영 Dockerfile은 다릅니다.** `FROM node` + `COPY . .` + `npm install` + `CMD npm start`는 돌아가긴 하지만, 이미지가 크고, 빌드가 느리고, root로 돌고, `docker stop`에 10초씩 걸립니다. 이 차이를 직접 겪어 봐야 고칠 수 있습니다.
- **언어마다 함정이 다릅니다.** Node.js는 PID 1과 신호, Java는 JVM이 컨테이너 메모리 한도를 어떻게 보는지가 핵심입니다.
- **컨테이너는 혼자 서비스되지 않습니다.** 실제 서비스는 앞에 리버스 프록시가 있고, 이미지는 CI에서 만들어져 레지스트리를 거쳐 서버로 갑니다. 이 흐름 전체를 한 번 이어 봐야 각 부분의 역할이 보입니다.
- **배포만큼 롤백이 중요합니다.** 태그 전략이 없으면 "어제 버전으로 돌려라"가 불가능해집니다.

## 학습 흐름

```mermaid
flowchart LR
  l1["01 Node.js 앱<br/>npm ci · 비루트 · SIGTERM"] --> l3["03 nginx 리버스 프록시<br/>앱 2개 앞에 nginx"]
  l2["02 Spring Boot 앱<br/>Maven 빌드 · JRE · 메모리"] --> l3
  l3 --> l4["04 GitHub Actions<br/>빌드 · 태그 · 푸시"]
  l4 --> l5["05 레지스트리와 배포<br/>push · pull · 롤백"]
  l5 --> next["Part 9 오케스트레이션"]
```

01과 02는 서로 독립적이어서 익숙한 언어부터 봐도 됩니다. 03은 01에서 만든 Node.js 이미지를 두 개 띄워 그 앞에 nginx를 둡니다. 04는 만든 Dockerfile을 GitHub Actions가 자동으로 빌드·푸시하게 하는 워크플로를 쓰고, 05는 로컬 레지스트리에 이미지를 올렸다 받아 서버 배포와 롤백 흐름을 실습합니다. 마지막으로 Part 9에서 이 흐름을 여러 서버로 넓힙니다.

## 레슨 목록

<PartLessons dir="part8-practice" />

## 이 파트를 마치면 할 수 있는 것

- Node.js 앱을 `npm ci`·멀티 스테이지·비루트 `node` 사용자·exec 형식 `CMD`로 컨테이너화하고, SIGTERM을 받아 우아하게 종료하게 만들 수 있습니다.
- Spring Boot 앱을 Maven 빌드 스테이지(의존성 캐시 마운트)와 JRE 실행 스테이지로 나눠 빌드하고, `-XX:MaxRAMPercentage`로 JVM 메모리를 컨테이너 한도에 맞출 수 있습니다.
- nginx를 리버스 프록시로 두고 `proxy_pass`·프록시 헤더로 여러 앱에 요청을 나눠 줄 수 있습니다.
- GitHub Actions 워크플로로 이미지를 빌드하고, 메타데이터 액션으로 태그를 만들고, GHCR에 푸시하는 구성을 읽고 쓸 수 있습니다.
- 레지스트리에 이미지를 tag → push → pull 하고, 서버에서 `docker compose pull` → `up -d`로 배포하고, 이전 태그로 롤백할 수 있습니다.

## 시작하기 전에

- [멀티 스테이지 빌드](../part2-dockerfile/05-multi-stage), [BuildKit과 buildx](../part2-dockerfile/06-buildkit)의 캐시 마운트, [CMD와 ENTRYPOINT](../part2-dockerfile/03-cmd-entrypoint)의 exec 형식을 기억합니다.
- [Compose 명령](../part5-compose/02-compose-commands)과 [depends_on과 healthcheck](../part5-compose/04-depends-healthcheck)를 씁니다.
- [Part 7 보안](../part7-security/)의 비루트·시크릿·최소 이미지 습관을 그대로 적용합니다.
- Node.js나 Java를 PC에 설치할 필요는 **없습니다.** 빌드는 모두 컨테이너 안에서 합니다. 단, 의존성(npm 패키지, Maven 라이브러리)을 인터넷에서 받습니다.
- 02 레슨의 Maven 빌드는 메모리를 많이 씁니다. 다른 무거운 컨테이너(DB 등)를 내리고 실습합니다.
- 실습 폴더는 Windows `C:\docker-practice\practice`, macOS·Linux `~/docker-practice/practice`입니다. 이 파트의 이름은 모두 `dw-f-`로 시작합니다.

## 막힐 때 팁

- **의존성 다운로드가 실패해요.** 회사 네트워크에서는 npm·Maven 저장소가 막혀 있거나 사내 미러를 써야 할 수 있습니다. 프록시·미러 설정은 담당 부서에 확인합니다.
- **빌드는 되는데 접속이 안 돼요.** 앱이 `127.0.0.1`이 아니라 `0.0.0.0`(모든 주소)에서 듣는지, `-p` 포트가 앱 포트와 맞는지 먼저 봅니다.
- **Java 컨테이너가 갑자기 꺼져요(종료 코드 137).** 메모리 한도를 넘어 OOM으로 죽은 것입니다. 02 레슨의 `MaxRAMPercentage` 부분과 [리소스 제한](../part6-operations/02-resource-limits)을 봅니다.
- **GitHub Actions 워크플로를 실행해 보고 싶어요.** 04 레슨의 워크플로는 이 위키 환경에서 실행하지 않았습니다. 본인 GitHub 저장소에서 실행할 때는 저장소 설정과 권한을 먼저 확인합니다.

## 다음 단계

[Node.js 앱 컨테이너화](./01-node-app)부터 시작합니다.
