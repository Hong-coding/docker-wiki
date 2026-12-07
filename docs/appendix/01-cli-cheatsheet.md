---
title: 명령어 치트시트
---

# 명령어 치트시트

자주 쓰는 Docker 명령을 주제별로 모았습니다. 기준 버전은 Docker Engine 25.0 · Compose v2.24 · Buildx 0.12입니다. 예시 이름(`dw-web`, `dw-data`)은 내 환경에 맞게 바꿔 씁니다. 자세한 설명은 각 표 위에 적은 레슨에 있습니다.

::: danger 표시가 붙은 명령
"되돌릴 수 없음" 열에 **위험** 표시가 있는 명령은 컨테이너·데이터·이미지를 지웁니다. 실행 전에 `docker ps -a`, `docker volume ls`, `docker images`로 대상을 확인합니다. 특히 `prune` 계열은 이 PC의 다른 프로젝트 자원까지 지울 수 있습니다.
:::

## 명령의 모양

```mermaid
flowchart LR
  d["docker"] --> obj["대상<br/>container · image · volume<br/>network · compose · buildx · system"]
  obj --> act["동작<br/>ls · inspect · rm · create · prune"]
  act --> opt["옵션 · 이름"]
```

Docker 명령은 `docker 대상 동작 옵션 이름` 모양입니다. 자주 쓰는 것은 짧은 별칭이 있습니다. 예를 들어 `docker container ls`는 `docker ps`, `docker image ls`는 `docker images`, `docker container run`은 `docker run`과 같습니다.

## 정보와 도움말

| 명령 | 하는 일 |
|---|---|
| `docker version` | 클라이언트·서버(엔진) 버전 |
| `docker info` | 엔진 상태, 컨테이너·이미지 수, 저장 드라이버, 메모리 |
| `docker 명령 --help` | 명령의 옵션 목록. 예: `docker run --help` |
| `docker context ls` | 연결할 수 있는 엔진 목록과 현재 선택 |
| `docker login 레지스트리` | 레지스트리 로그인(토큰은 `--password-stdin`으로) |
| `docker logout 레지스트리` | 로그아웃 |

## 컨테이너 실행

자세히: [컨테이너 수명 주기](../part1-container/02-lifecycle), [포트 매핑과 환경 변수](../part1-container/04-ports-env), [재시작 정책](../part1-container/05-restart-policy)

| 명령 | 하는 일 |
|---|---|
| `docker run 이미지` | 컨테이너 만들고 시작(앞에서 실행) |
| `docker run -d --name dw-web 이미지` | 백그라운드 실행, 이름 지정 |
| `docker run --rm 이미지` | 끝나면 컨테이너 자동 삭제 |
| `docker run -it alpine:3.20 sh` | 대화형 셸(입력 연결 + 가상 터미널) |
| `docker run -p 8080:80 이미지` | 호스트 8080 → 컨테이너 80 포트 연결 |
| `docker run -p 127.0.0.1:8080:80 이미지` | 내 PC에서만 접속 가능하게 연결 |
| `docker run -e KEY=값 이미지` | 환경 변수 하나 |
| `docker run --env-file .env 이미지` | 파일의 환경 변수 여러 개 |
| `docker run -v dw-data:/data 이미지` | 이름 있는 볼륨 붙이기 |
| `docker run -v "$(pwd)":/app 이미지` | 현재 폴더 바인드 마운트(bash). PowerShell은 `"${PWD}:/app"` |
| `docker run --mount type=bind,src=경로,dst=/app 이미지` | 바인드 마운트(없는 경로면 오류) |
| `docker run --tmpfs /tmp 이미지` | 메모리 임시 폴더 |
| `docker run --network dw-net 이미지` | 네트워크 지정 |
| `docker run --restart unless-stopped 이미지` | 재시작 정책 |
| `docker run --memory 256m --cpus 0.5 이미지` | 메모리·CPU 한도 |
| `docker run --user 1000:1000 이미지` | 실행 사용자 UID:GID |
| `docker run --read-only 이미지` | 루트 파일 시스템 읽기 전용 |
| `docker run --init 이미지` | 작은 init을 PID 1로(시그널 전달, 좀비 정리) |
| `docker run --entrypoint sh 이미지` | ENTRYPOINT 바꾸기(디버깅) |
| `docker run -w /app 이미지` | 작업 폴더 지정 |
| `docker run --platform linux/amd64 이미지` | 플랫폼 지정 |
| `docker create --name dw-web 이미지` | 만들기만 하고 시작하지 않음 |

## 컨테이너 관리

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker ps` | 실행 중인 컨테이너 | |
| `docker ps -a` | 멈춘 것 포함 전체 | |
| `docker ps -a --filter name=dw-` | 이름으로 거르기 | |
| `docker ps --filter status=exited` | 상태로 거르기 | |
| `docker ps --filter publish=8080` | 호스트 포트로 거르기 | |
| `docker ps -q` | ID만 | |
| `docker start dw-web` | 멈춘 컨테이너 시작 | |
| `docker stop dw-web` | SIGTERM → 기본 10초 뒤 SIGKILL | |
| `docker stop -t 30 dw-web` | 유예 시간 30초 | |
| `docker restart dw-web` | 다시 시작 | |
| `docker kill dw-web` | 바로 SIGKILL | |
| `docker pause` / `docker unpause` | 일시 정지·재개 | |
| `docker rename dw-web dw-web-old` | 이름 바꾸기 | |
| `docker update --memory 512m dw-web` | 실행 중 한도 바꾸기 | |
| `docker rm dw-web` | 멈춘 컨테이너 삭제 | 위험 |
| `docker rm -f dw-web` | 실행 중이어도 강제 삭제 | 위험 |
| `docker container prune` | 멈춘 컨테이너 **모두** 삭제 | 위험 |

## 들여다보기

자세히: [들여다보기: logs · exec · inspect · stats](../part1-container/03-logs-exec-inspect), [트러블슈팅](../part10-master/01-troubleshooting)

| 명령 | 하는 일 |
|---|---|
| `docker logs dw-web` | 전체 로그 |
| `docker logs -f --tail 100 dw-web` | 마지막 100줄부터 따라가기 |
| `docker logs --since 10m -t dw-web` | 최근 10분, 시각 표시 |
| `docker exec -it dw-web sh` | 실행 중인 컨테이너에서 셸 |
| `docker exec dw-web env` | 환경 변수 확인 |
| `docker exec -u root dw-web id` | 다른 사용자로 실행 |
| `docker inspect dw-web` | 모든 설정·상태(JSON) |
| `docker port dw-web` | 포트 매핑 |
| `docker top dw-web` | 컨테이너 안 프로세스 |
| `docker stats` | 실시간 CPU·메모리 |
| `docker stats --no-stream` | 한 번만 찍고 끝 |
| `docker diff dw-web` | 이미지 대비 바뀐 파일 |
| `docker cp dw-web:/etc/nginx/nginx.conf .` | 컨테이너 → 호스트 복사 |
| `docker cp ./index.html dw-web:/usr/share/nginx/html/` | 호스트 → 컨테이너 복사 |
| `docker events --filter container=dw-web` | 사건 실시간 보기 |
| `docker events --since 10m --until 0s` | 지난 10분 사건 보고 끝 |
| `docker wait dw-web` | 끝날 때까지 기다렸다 종료 코드 출력 |

### 자주 쓰는 --format 템플릿

템플릿은 Go 템플릿 문법(중괄호 두 쌍)을 씁니다. PowerShell과 bash 모두 큰따옴표로 감싸면 됩니다.

```bash
# 상태 · 종료 코드 · OOM 여부
docker inspect --format "{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}}" dw-web
# 시작 실패 이유
docker inspect --format "{{.State.Error}}" dw-web
# 컨테이너 IP (네트워크별)
docker inspect --format "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}" dw-web
# 마운트 목록
docker inspect --format "{{json .Mounts}}" dw-web
# 재시작 정책
docker inspect --format "{{.HostConfig.RestartPolicy.Name}}" dw-web
# 표 모양 목록
docker ps -a --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
# 이미지 크기
docker images --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}"
# 이미지 플랫폼
docker image inspect --format "{{.Os}}/{{.Architecture}}" alpine:3.20
```

## 이미지

자세히: [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry), [첫 Dockerfile](../part2-dockerfile/01-first-dockerfile)

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker pull nginx:1.27-alpine` | 이미지 받기 | |
| `docker images` | 로컬 이미지 목록 | |
| `docker images --filter reference='dw-*'` | 이름으로 거르기 | |
| `docker images --digests` | 다이제스트 함께 보기 | |
| `docker build -t dw-app:1.0 .` | 현재 폴더로 빌드 | |
| `docker build -f Dockerfile.dev -t dw-app:dev .` | 다른 Dockerfile | |
| `docker build --no-cache -t dw-app:1.0 .` | 캐시 없이 빌드 | |
| `docker build --pull -t dw-app:1.0 .` | 베이스 이미지 새로 받기 | |
| `docker build --progress=plain .` | 단계 출력 전부(디버깅) | |
| `docker build --build-arg VER=1.2 .` | 빌드 인자 | |
| `docker build --target build .` | 멀티 스테이지 중 한 단계까지만 | |
| `docker tag dw-app:1.0 레지스트리/dw-app:1.0` | 태그 붙이기 | |
| `docker push 레지스트리/dw-app:1.0` | 레지스트리에 올리기 | |
| `docker history dw-app:1.0` | 레이어별 명령·크기 | |
| `docker image inspect dw-app:1.0` | 이미지 설정(JSON) | |
| `docker save -o dw-app.tar dw-app:1.0` | 이미지를 파일로 | |
| `docker load -i dw-app.tar` | 파일에서 이미지로 | |
| `docker rmi dw-app:1.0` | 이미지(태그) 삭제 | 위험 |
| `docker image prune` | 이름 없는(dangling) 이미지 삭제 | 위험 |
| `docker image prune -a` | 컨테이너가 안 쓰는 이미지 **모두** 삭제 | 위험 |

## 볼륨

자세히: [볼륨](../part3-data/02-volumes), [볼륨 백업과 복원](../part3-data/04-backup-restore)

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker volume create dw-data` | 볼륨 만들기 | |
| `docker volume ls` | 목록 | |
| `docker volume ls --filter name=dw-` | 이름으로 거르기 | |
| `docker volume inspect dw-data` | 위치·드라이버 | |
| `docker ps -a --filter volume=dw-data` | 이 볼륨을 쓰는 컨테이너 | |
| `docker volume rm dw-data` | 볼륨 삭제(데이터 삭제) | 위험 |
| `docker volume prune` | 안 쓰는 볼륨 삭제 | 위험 |

백업과 복원(현재 폴더에 `tar` 파일로):

::: code-group

```bash [bash]
docker run --rm -v dw-data:/data -v "$(pwd)":/backup alpine:3.20 tar czf /backup/dw-data.tgz -C /data .
docker run --rm -v dw-data:/data -v "$(pwd)":/backup alpine:3.20 tar xzf /backup/dw-data.tgz -C /data
```

```powershell [PowerShell]
docker run --rm -v dw-data:/data -v "${PWD}:/backup" alpine:3.20 tar czf /backup/dw-data.tgz -C /data .
docker run --rm -v dw-data:/data -v "${PWD}:/backup" alpine:3.20 tar xzf /backup/dw-data.tgz -C /data
```

:::

## 네트워크

자세히: [네트워크 드라이버](../part4-network/02-network-drivers), [사용자 정의 네트워크와 내장 DNS](../part4-network/03-user-defined-network)

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker network ls` | 목록 | |
| `docker network create dw-net` | bridge 네트워크 만들기 | |
| `docker network create --subnet 172.30.0.0/24 dw-net` | 대역 지정 | |
| `docker network inspect dw-net` | 연결된 컨테이너·IP | |
| `docker network connect dw-net dw-web` | 실행 중 컨테이너 연결 | |
| `docker network disconnect dw-net dw-web` | 연결 끊기 | |
| `docker run --network host 이미지` | 호스트 네트워크 사용 | |
| `docker run --network none 이미지` | 네트워크 없음 | |
| `docker run --network container:dw-web 이미지` | 다른 컨테이너의 네트워크 공유(디버깅) | |
| `docker network rm dw-net` | 삭제 | 위험 |
| `docker network prune` | 안 쓰는 네트워크 삭제 | 위험 |

## Docker Compose (v2)

자세히: [Compose 명령](../part5-compose/02-compose-commands), [환경 변수 · .env 파일 · profiles](../part5-compose/05-env-profiles)

Compose v2는 `docker compose`(띄어 씀)입니다. v1의 `docker-compose`는 2023년에 지원이 끝났습니다.

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker compose up -d` | 모든 서비스 백그라운드 실행 | |
| `docker compose up -d --build` | 이미지 다시 빌드 후 실행 | |
| `docker compose up -d web` | 한 서비스만(의존 서비스 포함) | |
| `docker compose -p dw-shop up -d` | 프로젝트 이름 지정 | |
| `docker compose -f compose.yaml -f compose.prod.yaml up -d` | 파일 여러 개 합치기 | |
| `docker compose --profile tools up -d` | 프로필 서비스 포함 | |
| `docker compose ps` | 서비스 상태 | |
| `docker compose logs -f web` | 서비스 로그 따라가기 | |
| `docker compose exec web sh` | 서비스 컨테이너에서 셸 | |
| `docker compose run --rm web 명령` | 일회성 컨테이너로 명령 | |
| `docker compose build` | 이미지 빌드 | |
| `docker compose pull` | 이미지 받기 | |
| `docker compose config` | 합쳐진 최종 설정 출력·검사 | |
| `docker compose restart web` | 다시 시작 | |
| `docker compose stop` / `start` | 멈춤·시작(컨테이너 유지) | |
| `docker compose top` | 서비스별 프로세스 | |
| `docker compose ls` | 실행 중인 Compose 프로젝트 목록 | |
| `docker compose down` | 컨테이너·네트워크 삭제(볼륨 유지) | 위험 |
| `docker compose down -v` | 이름 있는 볼륨까지 삭제 | 위험 |
| `docker compose down --rmi local` | 빌드한 이미지까지 삭제 | 위험 |

## Buildx · BuildKit

자세히: [BuildKit과 buildx](../part2-dockerfile/06-buildkit). BuildKit은 Engine 23.0부터 기본 빌더입니다.

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker buildx version` | 버전 | |
| `docker buildx ls` | 빌더 목록 | |
| `docker buildx create --name dw-builder --use` | 새 빌더(멀티 플랫폼용) 만들고 선택 | |
| `docker buildx build --platform linux/amd64,linux/arm64 -t 이미지 --push .` | 여러 플랫폼 빌드 후 push | |
| `docker buildx build --load -t 이미지 .` | 결과를 로컬 이미지로 | |
| `docker buildx build --secret id=npmrc,src=.npmrc .` | 빌드 시크릿 전달 | |
| `docker buildx build --cache-to type=registry,ref=... --cache-from type=registry,ref=... .` | 캐시를 레지스트리에 저장·재사용 | |
| `docker buildx imagetools inspect 이미지` | 원격 이미지의 플랫폼별 매니페스트 | |
| `docker buildx du` | 빌드 캐시 사용량 | |
| `docker buildx rm dw-builder` | 빌더 삭제 | 위험 |
| `docker builder prune --filter until=168h` | 일주일 넘은 빌드 캐시 삭제 | 위험 |

## system · 정리

자세히: [정리와 디스크 관리](../part6-operations/04-cleanup-disk)

| 명령 | 하는 일 | 되돌릴 수 없음 |
|---|---|---|
| `docker system df` | 이미지·컨테이너·볼륨·캐시 사용량(읽기 전용) | |
| `docker system df -v` | 항목별 자세히 | |
| `docker system info` | `docker info`와 같음 | |
| `docker system events` | `docker events`와 같음 | |
| `docker system prune` | 멈춘 컨테이너·안 쓰는 네트워크·dangling 이미지·빌드 캐시 삭제 | 위험 |
| `docker system prune -a --volumes` | 안 쓰는 이미지·볼륨까지 **모두** 삭제 | 위험 |

::: danger 여러 프로젝트를 쓰는 PC라면
`prune` 계열은 "지금 쓰지 않는" 자원을 지웁니다. 잠시 멈춰 둔 다른 프로젝트의 컨테이너·볼륨도 "쓰지 않는" 것으로 봅니다. 내 것만 이름으로 지우는 습관을 들입니다.

```bash
docker ps -a --filter name=dw- --format "{{.Names}}"     # 지울 대상 확인
docker rm -f dw-web dw-db                                 # 이름으로 지우기
```
:::

## 셸별 차이 한눈에

| 하고 싶은 것 | bash | PowerShell |
|---|---|---|
| 현재 폴더 | `"$(pwd)"` | `"${PWD}"` |
| 줄 이어 쓰기 | 줄 끝 `\` | 줄 끝 백틱 |
| 환경 변수 읽기 | `$HOME`, `$DOCKER_HOST` | `$env:USERPROFILE`, `$env:DOCKER_HOST` |
| 출력 거르기 | `docker ps \| grep web` | `docker ps \| Select-String web` |
| curl | `curl` | `curl.exe`(그냥 `curl`은 `Invoke-WebRequest` 별칭) |
| 대화형 `-it`(Git Bash) | `winpty docker run -it ...` | 그대로 `docker run -it ...` |
