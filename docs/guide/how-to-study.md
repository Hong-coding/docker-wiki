---
title: 이 위키로 공부하는 법
---

# 이 위키로 공부하는 법

## 레슨은 모두 같은 순서로 되어 있습니다

| 순서 | 하는 일 |
|---|---|
| 이번에 배울 것 | 레슨을 마치면 할 수 있게 되는 것 |
| 먼저 알아 둘 것 | 앞에서 배워 와야 하는 것 |
| 비유로 이해하기 | 일상의 비유로 핵심 잡기 |
| 개념 설명 | 명령 → 실제 출력 → 해설 순서로 하나씩 |
| 자주 하는 실수 | 실제 오류 메시지 → 원인 → 해결 |
| 직접 해 보기 | 연습 문제(⭐ 기초 / ⭐⭐ 응용 / ⭐⭐⭐ 도전)와 접어 둔 정답 |
| 확인 퀴즈 | 개념을 확인하는 짧은 질문 |
| 정리 · 다음 단계 | 핵심 요약과 다음 레슨 |

## 실습 환경

이 위키의 모든 명령은 아래 환경에서 실제로 실행한 결과입니다. 설치 방법은 [설치하기](../part0-start/04-install)에서 처음부터 설명합니다.

| 항목 | 값 |
|---|---|
| 운영체제 | Windows 11 + WSL2 (macOS·Linux 차이는 본문에 표시) |
| Docker | Docker Desktop, Docker Engine 25.0.3 |
| Compose | Docker Compose v2.24.5 (`docker compose` 명령) |
| Buildx | v0.12.1 (BuildKit) |
| 셸 | PowerShell 5.1 / Git Bash. 둘이 다른 명령은 둘 다 적습니다 |
| 실습 폴더 | Windows `C:\docker-practice`, macOS·Linux `~/docker-practice` |

::: tip 버전이 달라도 괜찮습니다
Docker는 하위 호환을 잘 지키는 편이라, 더 새로운 버전에서도 이 위키의 명령은 대부분 그대로 동작합니다. 출력 모양이 조금 다르거나 기능이 추가된 부분이 있으면 공식 문서의 릴리스 노트를 확인합니다. 버전마다 달라지는 기능은 본문에서 지원 버전을 밝힙니다.
:::

## 화면 보는 법

터미널에 입력하는 명령은 이렇게 보여 줍니다. PowerShell과 bash에서 똑같이 동작하면 `bash` 블록 하나만 씁니다.

```bash
docker run --rm hello-world
```

PowerShell과 bash에서 다르게 써야 하는 명령은 탭으로 나눠 보여 줍니다.

::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/work alpine ls /work
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/work" alpine ls /work
```

:::

명령의 출력은 바로 아래 `text` 블록에 보여 줍니다. 길면 `...`로 줄였습니다.

```text
Hello from Docker!
This message shows that your installation appears to be working correctly.
...
```

## 출력이 조금 다를 수 있습니다

다음 값은 실행할 때마다, PC마다 달라서 똑같지 않아도 정상입니다.

- 컨테이너 ID(`3f2a9c1b7d4e` 같은 12자리), 이미지 ID, 다이제스트(`sha256:...`)
- 이름을 주지 않았을 때 Docker가 붙이는 무작위 이름(`happy_turing` 같은 것)
- 생성 시각, 실행 시간, 이미지를 받는 속도와 진행 표시
- 컨테이너 IP 주소(`172.17.0.2` 등)

## 실습 이름 규칙과 정리

이 위키의 실습은 컨테이너·이미지·볼륨·네트워크 이름 앞에 **`dw-`(docker wiki의 머리글자)** 를 붙입니다(예: `dw-cafe-web`, `dw-cafe-data`). 이름만 보고도 "위키 실습에서 만든 것"인지 알 수 있고, 실습이 끝나면 **내가 만든 것만** 이름으로 골라 지울 수 있습니다.

```bash
docker rm -f dw-cafe-web            # 컨테이너 지우기
docker volume rm dw-cafe-data       # 볼륨 지우기 (데이터가 사라집니다)
docker network rm dw-cafe-net       # 네트워크 지우기
```

::: danger 전체 정리 명령은 함부로 쓰지 않습니다
`docker system prune`, `docker volume prune`, `docker image prune -a`는 **이 실습과 상관없는 다른 프로젝트의 컨테이너·이미지·데이터까지** 지울 수 있습니다. 회사 PC나 여러 프로젝트를 함께 쓰는 PC에서는 무엇이 지워지는지 [정리와 디스크 관리](../part6-operations/04-cleanup-disk)에서 먼저 확인합니다.
:::

## 자원을 아껴 씁니다

Docker Desktop은 PC 메모리의 일부를 떼어 Docker 전용 가상 머신에 줍니다. 컨테이너를 많이 띄우면 PC 전체가 느려지거나 Docker 엔진이 멈출 수 있습니다.

- 실습이 끝난 컨테이너는 바로 지웁니다(`--rm` 옵션을 쓰면 끝날 때 자동으로 지워집니다).
- 무거운 이미지(데이터베이스, JDK 등)는 한 번에 하나씩 띄웁니다.
- 필요하면 `--memory 256m`처럼 메모리 한도를 걸어 실습합니다. 자세한 내용은 [리소스 제한](../part6-operations/02-resource-limits)에 있습니다.

## 막혔을 때

1. 오류 메시지를 **끝까지** 읽습니다. `Error response from daemon:` 뒤에 원인이 그대로 적혀 있는 경우가 대부분입니다.
2. 컨테이너가 바로 꺼지면 `docker logs <컨테이너 이름>`으로 마지막 출력을 봅니다.
3. [자주 만나는 오류 메시지 사전](../part10-master/03-error-dictionary)에서 오류 문장으로 찾아봅니다.
4. [트러블슈팅](../part10-master/01-troubleshooting)의 진단 순서를 따라갑니다.
