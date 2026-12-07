---
title: 'Part 5. Docker Compose'
---

# Part 5. Docker Compose

지금까지는 컨테이너를 하나씩 `docker run`으로 띄웠습니다. 웹 서버 하나, 데이터베이스 하나, 관리 도구 하나만 있어도 `docker network create`, `docker volume create`, 옵션이 열 개 넘게 붙은 `docker run` 세 줄을 순서대로 쳐야 합니다. 하나라도 빠뜨리면 서로 연결되지 않고, 내일 다시 띄우려면 그 명령을 또 기억해 내야 합니다.

Docker Compose(도커 컴포즈, 여러 컨테이너를 파일 하나로 정의하고 한 번에 다루는 도구)는 이 긴 명령들을 **`compose.yaml` 파일 하나**로 옮겨 적게 해 줍니다. 파일에 "어떤 서비스가 어떤 이미지로, 어떤 포트·볼륨·환경 변수로 떠야 하는지"를 적어 두면 `docker compose up -d` 한 줄로 전부 올라오고, `docker compose down` 한 줄로 전부 내려갑니다.

이 파트에서는 compose.yaml의 구조부터 시작해 자주 쓰는 명령, Compose가 자동으로 만들어 주는 네트워크와 볼륨, 시작 순서를 제대로 맞추는 `depends_on`과 `healthcheck`, 환경 변수·`.env`·profiles·override 파일을 차례로 배우고, 마지막에 웹 + PostgreSQL + Adminer로 이루어진 개발 환경을 직접 만듭니다.

## 이 파트가 왜 필요한가요?

- **실무 개발 환경은 거의 다 Compose입니다.** 새 프로젝트에 합류하면 README에 "`docker compose up -d` 하세요" 한 줄만 있는 경우가 많습니다. 그 파일을 읽고 고칠 줄 알아야 합니다.
- **명령이 문서가 됩니다.** compose.yaml은 git에 함께 올라가므로, 팀원 모두가 같은 설정으로 같은 환경을 띄웁니다. "내 PC에서는 되는데" 문제가 크게 줄어듭니다.
- **시작 순서 문제를 해결합니다.** DB가 아직 준비되지 않았는데 웹 앱이 먼저 붙으려다 죽는 문제는 실무에서 가장 흔한 Compose 질문입니다. 04 레슨에서 제대로 고칩니다.
- **환경 변수 혼동을 끝냅니다.** `.env` 파일과 `env_file:`이 다르게 동작한다는 것을 모르면 "분명히 값을 넣었는데 안 바뀐다"는 문제로 오래 헤맵니다. 05 레슨에서 직접 실측합니다.
- Part 9의 Swarm 스택과 Kubernetes 매니페스트도 Compose의 개념(서비스·네트워크·볼륨)을 그대로 이어받습니다.

## 학습 흐름

```mermaid
flowchart TD
  l1["01 Compose가 왜 필요한가<br/>compose.yaml 구조"] --> l2["02 Compose 명령<br/>up · down · ps · logs · exec · build"]
  l2 --> l3["03 네트워크와 볼륨<br/>프로젝트명_default · 서비스 이름 DNS"]
  l3 --> l4["04 depends_on과 healthcheck<br/>시작 순서 맞추기"]
  l4 --> l5["05 환경 변수 · .env · profiles · override"]
  l5 --> l6["06 실습<br/>웹 + DB + 관리 도구"]
  l6 --> next["Part 6 운영"]
```

01에서 "왜 파일 하나로 옮기는지"와 파일의 뼈대를 익히고, 02에서 그 파일을 다루는 명령을 손에 익힙니다. 03에서는 Part 3·4에서 손으로 만들던 볼륨과 네트워크를 Compose가 어떻게 자동으로 만드는지 보고, 04에서 실무에서 가장 많이 부딪히는 시작 순서 문제를 해결합니다. 05에서 같은 파일을 개발·테스트 환경에 맞게 바꿔 쓰는 방법을 배우고, 06에서 앞의 내용을 모두 합쳐 개발 환경 하나를 처음부터 만듭니다.

## 레슨 목록

<PartLessons dir="part5-compose" />

## 이 파트를 마치면 할 수 있는 것

- 긴 `docker run` 명령 여러 줄을 compose.yaml의 `services`·`networks`·`volumes`로 옮겨 적을 수 있습니다.
- `docker compose up -d`, `down`, `ps`, `logs -f`, `exec`, `run --rm`, `build`, `pull`, `config`, `restart`, `stop`의 차이를 설명하고 상황에 맞게 고를 수 있습니다.
- Compose가 만드는 기본 네트워크(`프로젝트명_default`)와 서비스 이름 DNS로 컨테이너끼리 연결할 수 있습니다.
- `depends_on`의 단순형과 `condition: service_healthy`를 구분하고, PostgreSQL에 `pg_isready` 헬스 체크를 걸 수 있습니다.
- 셸 환경 변수 · `.env` · `env_file` · `environment`가 어디에 어떻게 적용되는지 설명할 수 있습니다.
- profiles와 `compose.override.yaml`, `-f` 여러 파일로 개발·테스트용 설정을 나눌 수 있습니다.

## 시작하기 전에

- [Part 3 데이터 다루기](../part3-data/02-volumes)의 볼륨과 [Part 4 네트워크](../part4-network/03-user-defined-network)의 사용자 정의 네트워크를 먼저 보고 오면 03 레슨이 훨씬 잘 이해됩니다.
- Docker Desktop을 설치했다면 Compose v2가 이미 들어 있습니다. `docker compose version`으로 확인합니다. 이 위키의 기준은 **Docker Compose v2.24.5**입니다.
- YAML(야믈, 들여쓰기로 구조를 나타내는 설정 파일 형식)을 처음 봐도 괜찮습니다. 01 레슨에서 필요한 만큼 설명합니다. 들여쓰기는 **스페이스 2칸**, 탭 금지만 기억합니다.
- 실습 폴더는 `C:\docker-practice\compose`(macOS·Linux는 `~/docker-practice/compose`) 아래에 레슨마다 하위 폴더를 만듭니다.

## 막힐 때 팁

- **설정이 생각대로 안 먹어요.** `docker compose config`를 먼저 칩니다. Compose가 파일·`.env`·override를 모두 합쳐 **실제로 쓰는 최종 설정**을 보여 줍니다. 여기에 없으면 컨테이너에도 없습니다.
- **`no configuration file provided: not found`가 나와요.** compose.yaml이 있는 폴더에서 명령을 치지 않은 것입니다. `cd`로 폴더를 옮기거나 `-f 파일경로`를 붙입니다.
- **고쳤는데 그대로예요.** 이미지를 직접 빌드하는 서비스라면 `docker compose up -d --build`로 다시 빌드해야 합니다. 환경 변수만 바꿨다면 `up -d`가 컨테이너를 다시 만들어 줍니다(`restart`는 다시 만들지 않습니다).
- **다른 프로젝트 컨테이너까지 지워질까 걱정돼요.** `docker compose down`은 **그 프로젝트의 자원만** 지웁니다. 이 위키는 프로젝트 이름을 `name: dw-e-...`로 고정해 다른 것과 섞이지 않게 합니다.

## 다음 단계

[Compose가 왜 필요한가와 compose.yaml 구조](./01-why-compose)부터 시작합니다.
