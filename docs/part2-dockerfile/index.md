---
title: 'Part 2. Dockerfile로 이미지 만들기'
---

# Part 2. Dockerfile로 이미지 만들기

Part 1에서는 남이 만든 이미지(nginx, alpine 등)를 받아 실행했습니다. 이 파트에서는 **내 앱을 담은 이미지를 직접 만듭니다.** 이미지를 만드는 레시피가 Dockerfile이고, `docker build`가 그 레시피대로 이미지를 굽습니다. 정적 웹 사이트와 셸 스크립트를 담은 첫 이미지에서 시작해, 실무 Dockerfile에 들어가는 명령어, 컨테이너가 시작하고 멈추는 방식(CMD와 ENTRYPOINT), 빌드를 빠르게 하는 캐시, 이미지를 작게 만드는 멀티 스테이지 빌드, 그리고 BuildKit의 캐시 마운트·시크릿·멀티 플랫폼까지 다룹니다.

모든 레슨은 실제로 빌드하고 실행한 결과를 보여 줍니다. "소스 한 줄 고친 빌드가 14.8초에서 6.0초로", "이미지가 199MB에서 48.2MB로", "`docker stop`이 10.7초 걸리는 이유" 같은 숫자를 직접 재현하며 배웁니다.

## 이 파트가 왜 필요한가요?

- **Docker를 쓰는 일의 대부분은 Dockerfile을 쓰는 일입니다.** 회사 앱을 컨테이너로 옮긴다는 것은 결국 그 앱의 Dockerfile을 쓰는 것입니다.
- **같은 앱이라도 Dockerfile을 어떻게 쓰느냐에 따라** 빌드 시간은 몇 배, 이미지 크기는 수십 배 차이가 납니다. 순서 하나, `.dockerignore` 한 장이 하루에 수십 번 하는 빌드의 속도를 바꿉니다.
- **잘못 쓴 Dockerfile은 사고로 이어집니다.** 비밀번호가 담긴 `.env`가 이미지에 들어가거나, `ARG`로 넘긴 토큰이 `docker history`에 평문으로 남거나, 셸 형식 `CMD` 때문에 앱이 종료 신호를 받지 못해 강제 종료되는 일을 이 파트에서 직접 재현하고 막는 법을 익힙니다.
- 뒤의 Compose(Part 5), 보안(Part 7), 실전(Part 8)은 모두 "직접 만든 이미지"를 전제로 합니다.

## 학습 흐름

```mermaid
flowchart TD
  l1["01 첫 Dockerfile<br/>FROM · RUN · COPY · CMD"] --> l2["02 명령어 자세히<br/>WORKDIR · ENV · ARG · ADD · EXPOSE · USER"]
  l2 --> l3["03 CMD와 ENTRYPOINT<br/>셸 형식 · exec 형식 · PID 1"]
  l3 --> l4["04 레이어와 빌드 캐시<br/>.dockerignore"]
  l4 --> l5["05 멀티 스테이지 빌드<br/>이미지 크기 줄이기"]
  l5 --> l6["06 BuildKit과 buildx<br/>캐시 마운트 · 시크릿 · 멀티 플랫폼"]
  l6 --> next["Part 3 데이터 다루기"]
```

01~03은 Dockerfile을 **쓰는 법**(명령어와 그 동작)이고, 04~06은 Dockerfile을 **잘 쓰는 법**(빠르고, 작고, 안전하게)입니다. 03의 PID 1과 시그널은 운영 중 "컨테이너가 깔끔하게 안 멈춘다"는 문제의 원인이 되므로 건너뛰지 않기를 권합니다. 04의 캐시 규칙은 05·06을 이해하는 바탕이므로 순서대로 봅니다.

## 레슨 목록

<PartLessons dir="part2-dockerfile" />

## 이 파트를 마치면 할 수 있는 것

- 정적 사이트·셸 스크립트·Node.js 앱을 담은 Dockerfile을 쓰고 `docker build -t 이름:태그 .`로 이미지를 만들 수 있습니다.
- 빌드 출력의 `#번호`, `[n/m]`, `CACHED`, `>>>` 오류 표시를 읽고 실패한 줄과 원인을 찾을 수 있습니다.
- `ENV`와 `ARG`, `COPY`와 `ADD`, `CMD`와 `ENTRYPOINT`의 차이를 설명하고 상황에 맞게 고를 수 있습니다.
- `EXPOSE`가 포트를 열지 않는다는 것, `USER`로 비루트 실행을 하는 법을 압니다.
- `docker stop`이 10초 걸리는 원인(셸이 PID 1)을 `ps`로 진단하고 exec 형식과 `exec`로 고칠 수 있습니다.
- 캐시를 살리는 순서와 `.dockerignore`로 빌드 시간·컨텍스트·이미지 크기를 줄이고, 실측으로 효과를 확인할 수 있습니다.
- 멀티 스테이지 빌드와 `--target`으로 빌드 도구를 뺀 작은 실행 이미지를 만들 수 있습니다.
- BuildKit의 캐시 마운트와 시크릿 마운트를 쓰고, 토큰이 `docker history`에 남지 않았는지 확인할 수 있습니다.
- `docker buildx build --platform`으로 다른 CPU용 이미지를 만들고, 기본 드라이버의 멀티 플랫폼 제약을 설명할 수 있습니다.

## 시작하기 전에

- Part 1의 `docker run`, `-p`, `-e`, `--rm`, `docker images`, `docker rmi`를 쓸 수 있어야 합니다.
- **텍스트 편집기**가 필요합니다. VS Code를 권합니다. 메모장은 `Dockerfile.txt`로 저장하거나 줄바꿈을 CRLF로 저장하는 문제가 있습니다(01 레슨에서 실제 오류를 봅니다).
- 04~06 레슨은 `node:22-alpine`(약 168MB)과 npm 패키지를 내려받습니다. 인터넷 연결이 필요하고, 처음 받을 때 시간이 걸립니다. Node.js를 PC에 설치할 필요는 없습니다.
- 이 파트의 실습 이름은 `dw-c-`로 시작합니다(예: 이미지 `dw-c-cafe:1.0`, 컨테이너 `dw-c-cafe-web`). 포트는 9320~9329를 씁니다. 레슨 끝마다 만든 이미지를 지우는 명령을 안내합니다.

## 막힐 때 팁

- **`COPY` 했는데 `not found`가 나와요.** 경로는 Dockerfile 위치가 아니라 **빌드 컨텍스트**(`docker build` 마지막 인자) 기준입니다. 파일 이름 오타와 `.dockerignore`도 확인합니다.
- **스크립트가 분명히 있는데 `exec ...: no such file or directory`가 나와요.** Windows 줄바꿈(CRLF) 문제일 가능성이 큽니다. 편집기에서 LF로 바꿔 저장합니다.
- **Git Bash에서 `/etc/...` 같은 경로가 `C:/Program Files/Git/etc/...`로 바뀌어요.** 명령 앞에 `MSYS_NO_PATHCONV=1`을 붙입니다.
- **고쳤는데 반영이 안 돼요.** 이미지를 다시 빌드하고 컨테이너를 새로 만들었는지 확인합니다. 빌드 출력에서 그 단계가 `CACHED`인지도 봅니다.
- **빌드 로그가 접혀서 `RUN`의 출력이 안 보여요.** `--progress=plain`을 붙입니다. 캐시된 단계는 출력이 없으므로 필요하면 `--no-cache`도 함께 씁니다.
- **출력 숫자(시간, 크기, ID)가 위키와 달라요.** 네트워크, 받은 시점의 베이스 이미지 버전, PC 성능에 따라 달라집니다. 경향(어느 쪽이 빠르고 작은지)이 같으면 정상입니다.

## 다음 단계

[첫 Dockerfile: FROM · RUN · COPY · CMD](./01-first-dockerfile)부터 시작합니다.
