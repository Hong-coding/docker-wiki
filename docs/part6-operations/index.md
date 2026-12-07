---
title: 'Part 6. 운영'
---

# Part 6. 운영

지금까지는 컨테이너를 **띄우는** 법을 배웠습니다. 이 파트는 띄운 컨테이너를 며칠, 몇 달 동안 **문제없이 돌리는** 법을 다룹니다. 개발 PC에서는 아무 문제 없던 컨테이너가 서버에서 몇 주 뒤 디스크를 가득 채우거나, 메모리를 다 먹어 옆 서비스까지 멈추게 하거나, 프로세스는 살아 있는데 아무 요청에도 답하지 않는 일은 생각보다 흔합니다.

로그가 디스크를 채우지 않게 하는 **로그 회전**, 컨테이너 하나가 호스트 자원을 독차지하지 못하게 하는 **리소스 제한**과 OOM, "살아 있지만 고장 난" 상태를 알아차리는 **헬스 체크**, 쌓여 가는 이미지 · 볼륨 · 빌드 캐시를 다른 프로젝트를 건드리지 않고 정리하는 **디스크 관리**, 그리고 이 모든 것을 지켜보는 **모니터링**을 차례로 배웁니다.

모든 실습은 실제로 실행해 옮겼습니다. 단, 여러 프로젝트가 함께 쓰는 PC를 망가뜨릴 수 있는 명령(`prune` 계열, 데몬 설정 변경, WSL 재시작)은 **설명만** 하고 실행하지 않았습니다. 실습 이름은 `dw-d-`로 시작합니다.

## 이 파트가 왜 필요한가요?

- **기본값은 운영용이 아닙니다.** 로그는 기본으로 크기 제한이 없고, 메모리 · CPU도 기본으로 제한이 없습니다. 아무 설정 없이 서버에 올리면 시간이 지나 반드시 문제가 납니다.
- **"137로 죽었어요"를 설명할 수 있어야 합니다.** 종료 코드 137, `OOMKilled`, `unhealthy` 같은 신호를 읽을 줄 알아야 장애 원인을 찾을 수 있습니다.
- **정리 명령 하나로 남의 데이터를 지울 수 있습니다.** `docker system prune --volumes`가 무엇을 지우는지 모르고 실행하면, 같은 서버의 다른 팀 DB 볼륨까지 사라질 수 있습니다.
- **Windows · WSL2 특유의 문제**: 이미지를 지워도 C 드라이브가 늘지 않는 이유를 알아야 엉뚱한 곳을 헤매지 않습니다.
- 이 파트의 내용은 Compose(`logging:`, `mem_limit`, `healthcheck:`)와 오케스트레이터(Swarm · Kubernetes)에서 그대로 다시 쓰입니다.

## 학습 흐름

```mermaid
flowchart TD
  l1["01 로그 드라이버와 로그 회전<br/>json-file · local · max-size"] --> l2["02 리소스 제한<br/>memory · cpus · OOM"]
  l2 --> l3["03 헬스 체크<br/>starting · healthy · unhealthy"]
  l3 --> l4["04 정리와 디스크 관리<br/>df · prune · 이름 기반 정리"]
  l4 --> l5["05 모니터링<br/>stats · events · cAdvisor"]
  l5 --> next["Part 7 보안"]
```

01~03은 컨테이너 **하나**를 건강하게 돌리는 설정(로그 · 자원 · 상태 검사)이고, 04는 호스트 **전체**의 디스크를 관리하는 법, 05는 앞에서 배운 신호(OOM, 종료 코드, 헬스 상태)를 **지켜보고 알림을 만드는** 법입니다. 05 레슨이 02 · 03의 OOM과 헬스 상태를 이벤트로 다시 보므로 순서대로 보는 것을 권합니다.

## 레슨 목록

<PartLessons dir="part6-operations" />

## 이 파트를 마치면 할 수 있는 것

- 컨테이너 로그가 어디에 어떤 형식으로 쌓이는지 설명하고, `--log-opt max-size` · `max-file`로 로그 회전을 설정할 수 있습니다.
- `--memory` · `--memory-swap` · `--cpus` · `--pids-limit`으로 자원을 제한하고, OOM Kill을 `OOMKilled`와 종료 코드 137로 판별할 수 있습니다.
- `docker stats`로 사용량을 보고 `docker update`로 실행 중에 한도를 바꿀 수 있습니다.
- `HEALTHCHECK` · `--health-cmd`로 헬스 체크를 걸고, `State.Health` 기록에서 실패 원인을 찾을 수 있습니다.
- `docker system df`로 디스크 사용을 읽고, 각 `prune`이 지우는 범위를 설명하며, 이름 · 라벨로 내 자원만 안전하게 정리할 수 있습니다.
- `docker events`로 OOM · 비정상 종료 · 헬스 상태 변화를 찾고, cAdvisor · Prometheus · Grafana 구조를 설명할 수 있습니다.

## 시작하기 전에

- [Part 1](../part1-container/03-logs-exec-inspect)의 `logs` · `inspect` · `stats`와 [Part 5](../part5-compose/04-depends-healthcheck)의 Compose 헬스 체크를 알고 있으면 좋습니다.
- OOM 실습은 반드시 `--memory 32m --memory-swap 32m`처럼 **작은 한도를 건 상태로만** 합니다. 한도 없이 메모리를 먹는 명령을 실행하면 Docker Desktop 전체가 멈출 수 있습니다.
- 이 파트에서 `daemon.json` 수정, Docker Desktop 재시작, `wsl --shutdown`, `prune`은 **읽기만** 합니다. 회사 PC나 공용 서버에서 실제로 할 때는 담당자와 상의합니다.
- Git Bash를 쓴다면 `export MSYS_NO_PATHCONV=1`을 먼저 실행해 두면 `docker exec 컨테이너 rm /usr/...` 같은 컨테이너 경로가 Windows 경로로 바뀌는 문제를 피할 수 있습니다.

## 막힐 때 팁

- **컨테이너가 137로 죽어요.** `docker inspect 컨테이너`의 `State.OOMKilled`를 먼저 봅니다. `true`면 메모리 한도 문제, `false`면 `docker kill`이나 `stop` 시간 초과일 수 있습니다.
- **`docker logs`가 너무 오래 걸려요.** `--tail 100`이나 `--since 10m`을 붙입니다.
- **unhealthy인데 재시작이 안 돼요.** 단독 컨테이너는 헬스 상태를 표시만 합니다. 정상 동작입니다.
- **디스크를 정리했는데 C 드라이브가 그대로예요.** Docker Desktop(WSL2)의 가상 디스크는 자동으로 줄지 않습니다. 04 레슨의 설명을 봅니다.
- **`docker events`가 아무것도 안 보여요.** `--since`에 시간대 없는 시각을 넣었는지 확인합니다. `--since 10m`처럼 상대 시간을 씁니다.
- 오류 문장으로 찾고 싶으면 [자주 만나는 오류 메시지 사전](../part10-master/03-error-dictionary)을 봅니다.

## 다음 단계

[로그 드라이버와 로그 회전](./01-logging)부터 시작합니다.
