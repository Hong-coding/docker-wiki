---
title: 포트 매핑과 환경 변수
---

# 포트 매핑과 환경 변수

<LessonMeta level="입문" :minutes="45" prev="docker logs · exec · inspect · stats · top · cp로 돌고 있는 컨테이너를 들여다보는 법을 배웠습니다." />

## 이번에 배울 것

- 컨테이너 안의 포트가 왜 밖에서 보이지 않는지, **포트 매핑(port mapping, 포트 공개)** 이 무엇인지
- `-p 9310:80` 형식 읽기: 호스트 포트와 컨테이너 포트
- `-p 127.0.0.1:9311:80`으로 **내 PC에서만** 접속되게 묶기
- `-P`로 무작위 포트 공개, `docker port`로 확인하기
- 포트 충돌 오류(`port is already allocated`)를 직접 재현하고 고치기
- 컨테이너 포트를 잘못 적었을 때의 증상
- **환경 변수(environment variable)** 로 컨테이너에 설정 넘기기: `-e`, `--env-file`
- 이미지에 이미 들어 있는 기본 환경 변수 확인하고 덮어쓰기
- 환경 변수로 nginx 설정을 바꾸는 실습(공식 이미지의 템플릿 기능)
- 비밀번호를 환경 변수로 넘길 때의 주의점

## 먼저 알아 둘 것

- **포트(port)** 는 한 컴퓨터 안에서 여러 프로그램이 네트워크를 나눠 쓰도록 붙인 번호입니다. 주소(IP)가 건물 주소라면 포트는 호수입니다. 웹 서버는 보통 80(HTTP), 443(HTTPS)을 씁니다. 한 주소의 한 포트는 **한 프로그램만** 쓸 수 있습니다.
- **호스트(host)** 는 Docker가 돌아가는 바깥 컴퓨터, 즉 내 PC를 말합니다. 이 위키에서 "호스트 포트"는 내 PC 쪽 포트, "컨테이너 포트"는 컨테이너 안쪽 포트입니다.
- **환경 변수**는 프로그램이 시작할 때 운영체제로부터 받는 `이름=값` 쌍입니다. 프로그램은 코드를 바꾸지 않고도 환경 변수를 읽어 동작을 바꿀 수 있습니다. 예: `TZ=Asia/Seoul`(시간대), `LANG=ko_KR.UTF-8`(언어).
- [들여다보기](./03-logs-exec-inspect)의 `docker inspect --format`과 `docker logs`를 씁니다.
- 요청은 `curl`(PowerShell에서는 `curl.exe`)이나 브라우저로 보냅니다.

## 비유로 이해하기

컨테이너는 **건물 안의 사무실**이고, 포트 매핑은 **건물 대표 전화의 내선 연결**입니다.

- 사무실(컨테이너) 안에는 내선 80번 전화가 있습니다. 하지만 바깥 사람은 이 내선 번호로 직접 걸 수 없습니다. 사무실은 건물 안쪽 사설 회선(Docker 네트워크)에만 연결되어 있기 때문입니다.
- 포트 매핑 `-p 9310:80`은 안내 데스크에 **"대표번호 9310으로 오는 전화는 그 사무실 내선 80으로 돌려 주세요"** 라고 등록하는 것입니다.
- 대표번호 하나에는 사무실 하나만 연결할 수 있습니다. 9310을 이미 다른 사무실에 연결했다면 등록이 거절됩니다(포트 충돌). 하지만 사무실 안의 내선 번호(80)는 사무실마다 같아도 괜찮습니다.
- `127.0.0.1:9311:80`은 **"건물 안에서 거는 전화만 연결"** 이라는 조건을 붙인 것입니다. 건물 밖(다른 PC)에서는 걸어도 연결되지 않습니다.

환경 변수는 **사무실에 붙이는 근무 지시서**입니다. 같은 직원(이미지)이라도 지시서에 "오늘은 9시 개점", "가게 이름은 바다 서점"이라고 적어 주면 그대로 일합니다. 직원을 새로 뽑을(이미지를 새로 만들) 필요가 없습니다.

## 개념 설명

### 컨테이너 포트는 왜 밖에서 안 보이나

01~03 레슨에서 `docker ps`의 `PORTS` 열에 `80/tcp`가 보였습니다. 이것은 "컨테이너 안에서 80번을 쓸 예정"이라는 표시(이미지의 `EXPOSE`)일 뿐, 내 PC에서 접속할 수 있다는 뜻이 아닙니다.

컨테이너는 Docker가 만든 가상 네트워크(기본 `bridge`)에 붙어 `172.17.0.2` 같은 사설 주소를 받습니다. 이 주소는 Docker 내부용이라 PC의 브라우저나 다른 PC에서 바로 찾아갈 수 없습니다(특히 Docker Desktop에서는 컨테이너가 가상 머신 안에 있어서 더 그렇습니다). 그래서 **호스트의 포트 하나를 컨테이너의 포트에 연결**해 줘야 합니다.

```mermaid
flowchart LR
  user["브라우저 / curl<br/>localhost:9310"] --> hp["호스트 포트 9310<br/>(내 PC)"]
  hp -->|"Docker가 전달 (NAT)"| cp["컨테이너 포트 80<br/>dw-b-web 172.17.0.2"]
  other["다른 PC<br/>192.168.0.10:9310"] -.->|"0.0.0.0에 묶었을 때만"| hp
```

PC에서 `localhost:9310`으로 보낸 요청은 Docker가 받아 컨테이너의 80번 포트로 넘겨줍니다. 이렇게 주소와 포트를 바꿔 전달하는 것을 NAT(네트워크 주소 변환)라고 하며, 자세한 원리는 [네트워크 기초](../part4-network/01-network-basics)에서 다룹니다. 점선은 "호스트 포트를 모든 네트워크 카드(`0.0.0.0`)에 열었을 때는 같은 네트워크의 다른 PC에서도 들어올 수 있다"는 뜻입니다.

### -p 호스트포트:컨테이너포트

```bash
docker run -d --name dw-b-web -p 9310:80 nginx:1.27-alpine
```

**왼쪽이 호스트(내 PC), 오른쪽이 컨테이너**입니다. "내 PC의 9310번 → 컨테이너의 80번". 순서를 자주 헷갈리니 "밖:안"으로 외웁니다.

```bash
docker ps --filter name=dw-b- --format 'table {{.Names}}\t{{.Ports}}'
```

```text
NAMES      PORTS
dw-b-web   0.0.0.0:9310->80/tcp
```

`0.0.0.0:9310->80/tcp`는 "호스트의 모든 주소(`0.0.0.0`)의 9310번 TCP 포트를 컨테이너의 80번으로 연결했다"는 뜻입니다. `docker port`로도 확인할 수 있습니다.

```bash
docker port dw-b-web
```

```text
80/tcp -> 0.0.0.0:9310
```

`docker port`는 반대 방향(컨테이너 포트 → 호스트 포트)으로 보여 줍니다. 접속해 봅니다.

::: code-group

```bash [bash]
curl -s http://localhost:9310/ | head -4
```

```powershell [PowerShell]
curl.exe -s http://localhost:9310/ | Select-Object -First 4
```

:::

```text
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
```

nginx 환영 페이지가 왔습니다. 브라우저로 `http://localhost:9310`을 열어도 같은 페이지가 보입니다.

`-p`는 여러 번 쓸 수 있습니다(예: `-p 9310:80 -p 9315:443`). 범위로도 씁니다(예: `-p 9316-9317:8000-8001`). 프로토콜을 지정하려면 `-p 9318:53/udp`처럼 뒤에 붙입니다. 기본은 TCP입니다.

### 0.0.0.0과 127.0.0.1: 누가 접속할 수 있나

호스트 쪽 주소를 생략하면 `0.0.0.0`, 즉 **PC의 모든 네트워크 카드**에 포트를 엽니다. 같은 와이파이 · 사내망의 다른 PC도 `내 PC의 IP:9310`으로 접속할 수 있게 됩니다(Windows 방화벽 설정에 따라 다름). 개발 중인 관리 화면이나 보안을 끈 데이터베이스를 이렇게 열어 두면 위험합니다.

내 PC에서만 접속하게 하려면 앞에 `127.0.0.1:`을 붙입니다.

```bash
docker run -d --name dw-b-local -p 127.0.0.1:9311:80 nginx:1.27-alpine
docker port dw-b-local
```

```text
80/tcp -> 127.0.0.1:9311
```

::: code-group

```bash [bash]
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9311/
```

```powershell [PowerShell]
curl.exe -s -o NUL -w '%{http_code}\n' http://127.0.0.1:9311/
```

:::

```text
200
```

`-w '%{http_code}\n'`은 응답 본문 대신 HTTP 상태 코드만 출력하게 하는 curl 옵션입니다. `200`이면 성공입니다. 이 컨테이너는 다른 PC에서는 접속되지 않습니다(이 위키 환경에서는 다른 PC에서의 접속을 시험하지 않았습니다).

| 형식 | 의미 | 쓸 때 |
|---|---|---|
| `-p 9310:80` | 모든 주소의 9310 → 80 | 다른 PC에서도 접속해야 할 때(서버에서 외부 공개) |
| `-p 127.0.0.1:9311:80` | 이 PC에서만 9311 → 80 | **개발 · 학습의 기본값으로 권장**, DB · 관리 도구 |
| `-p 80` | 호스트의 빈 포트(무작위) → 80 | 포트 번호가 상관없을 때 |
| `-P` (대문자) | 이미지의 `EXPOSE` 포트를 모두 무작위 포트로 | 빠른 시험 |

::: warning 리눅스 서버에서는 방화벽을 건너뛸 수 있습니다
리눅스 서버에서 Docker는 포트를 공개할 때 iptables 규칙을 직접 추가합니다. 그래서 `ufw` 같은 방화벽으로 막아 둔 포트도 `-p 5432:5432`로 공개하면 외부에서 접속되는 경우가 있습니다. 외부에 공개하지 않을 포트는 처음부터 `127.0.0.1:`에 묶는 습관이 가장 확실합니다. (이 위키 환경은 Windows의 Docker Desktop이라 이 동작을 직접 시험하지 않았습니다. Docker 공식 문서의 "Packet filtering and firewalls" 항목을 확인합니다.)
:::

### -P: 무작위 포트

```bash
docker run -d --name dw-b-rand -P nginx:1.27-alpine
docker port dw-b-rand
```

```text
80/tcp -> 0.0.0.0:32770
```

`-P`(대문자)는 이미지에 `EXPOSE`로 적힌 포트(nginx는 80)마다 **호스트의 남는 포트를 Docker가 골라** 연결합니다. 번호는 실행할 때마다 다릅니다(보통 32768 이상). 포트 번호를 미리 정할 수 없어서 고정된 주소가 필요한 서비스에는 쓰지 않고, "일단 띄워서 확인"할 때 씁니다. 실제 번호는 `docker port`로 확인합니다.

```bash
docker rm -f dw-b-rand dw-b-local
```

### 포트 충돌 재현하기

`dw-b-web`이 9310을 쓰고 있는 상태에서, 다른 컨테이너를 같은 호스트 포트로 띄워 봅니다.

```bash
docker run -d --name dw-b-web2 -p 9310:80 nginx:1.27-alpine
```

```text
41c79aa8b41259e0f4d332be569ea71e1677315ccf0eb3c4adcb00bacdf2a427
docker: Error response from daemon: driver failed programming external connectivity on endpoint dw-b-web2 (b083042bd8d0f6ee8ceec9c1da0c45dfb571ebf2ef94d67b94018d7ce1f56300): Bind for 0.0.0.0:9310 failed: port is already allocated.
```

오류 문장의 핵심은 맨 끝 **`Bind for 0.0.0.0:9310 failed: port is already allocated`**, "9310은 이미 할당되었다"입니다. 그런데 첫 줄에 컨테이너 ID가 출력된 것에 주목합니다. 컨테이너는 **만들어졌지만(created) 켜지지 못한** 상태로 남습니다.

```bash
docker ps -a --filter name=dw-b-web2 --format '{{.Status}}'
```

```text
Created
```

이 껍데기 컨테이너가 이름 `dw-b-web2`를 차지하고 있어서, 포트를 바꿔 다시 실행해도 이번에는 이름 충돌이 납니다. 먼저 지웁니다.

```bash
docker rm dw-b-web2
```

해결 방법은 세 가지입니다.

1. **다른 호스트 포트를 씁니다.** `-p 9313:80`. 컨테이너 포트(80)는 그대로 둬도 됩니다. 컨테이너마다 자기만의 네트워크 공간이 있어서 안쪽 80은 몇 개가 겹쳐도 괜찮습니다.
2. **이미 쓰는 쪽을 찾아 멈춥니다.** Docker 컨테이너라면 아래 명령으로 찾습니다.

   ```bash
   docker ps --filter publish=9310
   ```

3. Docker가 아닌 프로그램(로컬에 설치한 웹 서버, DB 등)이 쓰고 있다면 운영체제 명령으로 찾습니다.

::: code-group

```bash [bash]
# macOS · Linux
sudo lsof -i :9310
```

```powershell [PowerShell]
Get-NetTCPConnection -LocalPort 9310 -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess
Get-Process -Id <위에서 나온 OwningProcess>
```

:::

Docker가 아닌 프로그램과 겹칠 때는 오류 문장이 위와 다르게 `ports are not available`, `bind: address already in use` 같은 형태로 나옵니다. 이 위키 환경(Windows)에서 다른 프로그램이 같은 포트를 쓰게 해 시험했을 때는, 두 프로그램이 모두 포트를 연 것처럼 보이고 오류가 나지 않는 경우도 있었습니다. 그러면 요청이 어느 쪽으로 갈지 알 수 없어 더 헷갈립니다. **포트를 정하기 전에 비어 있는지 먼저 확인**하는 것이 가장 확실합니다. 포트 충돌 진단은 [트러블슈팅](../part10-master/01-troubleshooting)에서 더 다룹니다.

### 컨테이너 포트를 잘못 적으면

호스트 포트는 맞는데 **컨테이너 포트**를 틀리면 어떻게 될까요? nginx는 80에서 기다리는데 8080으로 연결해 봅니다.

```bash
docker run -d --name dw-b-wrong -p 127.0.0.1:9312:8080 nginx:1.27-alpine
curl -sS http://127.0.0.1:9312/
```

```text
curl: (52) Empty reply from server
```

`docker run`은 성공하고 `docker ps`에도 `127.0.0.1:9312->8080/tcp`로 잘 보입니다. 하지만 컨테이너 안 8080에는 아무도 기다리지 않아서 연결이 바로 끊깁니다. PowerShell이나 브라우저에서는 "연결이 재설정되었습니다"(ERR_CONNECTION_RESET)나 "응답 없음"으로 보입니다. **포트 매핑은 됐는데 응답이 없으면 컨테이너 포트부터 의심**합니다. 앱이 실제로 어느 포트에서 기다리는지는 이미지 문서, `docker inspect`의 `Config.ExposedPorts`, 앱 로그로 확인합니다.

```bash
docker rm -f dw-b-wrong
```

::: tip 앱이 127.0.0.1에서만 기다려도 같은 증상
컨테이너 안의 앱이 `127.0.0.1`(컨테이너 자기 자신)에서만 연결을 받도록 설정되어 있으면, 포트 매핑이 맞아도 바깥 요청이 닿지 않아 같은 증상이 납니다. 컨테이너 안의 앱은 `0.0.0.0`에서 기다리게 설정합니다. Node.js, Spring Boot 앱을 컨테이너로 만들 때([Node.js 앱 컨테이너화](../part8-practice/01-node-app)) 자주 만납니다.
:::

### 환경 변수: 이미지의 기본값 확인

이미지에는 만든 사람이 넣어 둔 기본 환경 변수가 있습니다. 컨테이너를 띄우지 않고 이미지에서 바로 확인합니다.

```bash
docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' alpine:3.20
```

```text
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
```

`alpine:3.20`에는 `PATH`(명령을 찾을 폴더 목록) 하나뿐입니다. 컨테이너 안에서는 Docker가 몇 개를 더 넣어 줍니다.

```bash
docker run --rm alpine:3.20 env
```

```text
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
HOSTNAME=c9480d43199b
HOME=/root
```

`HOSTNAME`은 컨테이너 ID 앞 12자리(실행할 때마다 다름), `HOME`은 사용자의 홈 폴더입니다. 03 레슨에서 본 것처럼 `nginx:1.27-alpine`에는 `NGINX_VERSION=1.27.5` 등 여러 개가 들어 있습니다. 어떤 이미지가 어떤 환경 변수를 받는지는 Docker Hub의 이미지 설명 페이지에 정리되어 있는 경우가 많습니다(예: postgres 이미지의 `POSTGRES_PASSWORD`).

### -e: 환경 변수 넘기기

```bash
docker run --rm -e SHOP_NAME="한빛 카페" -e OPEN_HOUR=9 alpine:3.20 sh -c 'echo "$SHOP_NAME opens at $OPEN_HOUR"'
```

```text
한빛 카페 opens at 9
```

- `-e 이름=값`(`--env`)을 원하는 만큼 반복합니다. 값에 공백이 있으면 따옴표로 감쌉니다.
- `sh -c '...'` 안의 `$SHOP_NAME`은 **컨테이너 안의 셸**이 바꿉니다. 바깥 따옴표를 작은따옴표로 써서 내 PC의 셸이 먼저 바꾸지 않게 했습니다. PowerShell에서도 작은따옴표 안의 `$`는 그대로 넘어가므로 같은 명령이 동작합니다.

#### 이미지의 기본값 덮어쓰기

이미지에 이미 있는 이름을 `-e`로 주면 내 값이 이깁니다.

```bash
docker run --rm -e NGINX_VERSION=9.9 nginx:1.27-alpine sh -c 'echo $NGINX_VERSION; nginx -v'
```

```text
9.9
nginx version: nginx/1.27.5
```

(nginx 시작 스크립트 출력은 줄였습니다.) 환경 변수는 `9.9`로 바뀌었지만 nginx 프로그램 자체는 여전히 1.27.5입니다. `NGINX_VERSION`은 이미지를 **만들 때** 어떤 버전을 설치할지 정하는 데 쓰인 값이고, 지금은 기록일 뿐이기 때문입니다. **어떤 환경 변수가 실행할 때 의미가 있는지는 이미지 문서를 봐야 합니다.** 아무 변수나 바꾼다고 동작이 바뀌는 것은 아닙니다.

#### 값 없이 이름만: PC의 환경 변수 넘기기

`-e 이름`처럼 값을 빼면 **내 PC(docker 명령을 실행한 셸)의 같은 이름 변수 값**을 넘깁니다.

::: code-group

```bash [bash]
export OPEN_HOUR=11
docker run --rm -e OPEN_HOUR alpine:3.20 sh -c 'echo "OPEN_HOUR=$OPEN_HOUR"'
```

```powershell [PowerShell]
$env:OPEN_HOUR = "11"
docker run --rm -e OPEN_HOUR alpine:3.20 sh -c 'echo "OPEN_HOUR=$OPEN_HOUR"'
```

:::

```text
OPEN_HOUR=11
```

명령 기록(히스토리)에 값이 남지 않으므로, 비밀 값을 넘길 때 `-e DB_PASSWORD=실제값`보다 낫습니다. PC에 그 변수가 없으면 컨테이너에도 넘어가지 않습니다.

### --env-file: 파일로 한꺼번에

변수가 많으면 파일로 관리합니다. 실습 폴더에 `shop.env`를 만듭니다.

```ini [shop.env]
SHOP_NAME=바다 서점
OPEN_HOUR=10
# 주석은 무시됩니다
DB_PASSWORD=example-only-password
```

```bash
docker run --rm --env-file shop.env alpine:3.20 sh -c 'echo "$SHOP_NAME / $OPEN_HOUR / $DB_PASSWORD"'
```

```text
바다 서점 / 10 / example-only-password
```

`--env-file`의 규칙은 셸 스크립트와 조금 다릅니다.

- 한 줄에 `이름=값` 하나. `#`으로 시작하는 줄은 주석입니다.
- **따옴표를 벗기지 않습니다.** `GREETING="hello"`라고 쓰면 값이 따옴표까지 포함한 `"hello"`가 됩니다.

```ini [q.env]
GREETING="hello"
```

```bash
docker run --rm --env-file q.env alpine:3.20 sh -c 'echo "[$GREETING]"'
```

```text
["hello"]
```

  값에 공백이 있어도 따옴표 없이 그대로 씁니다(`SHOP_NAME=바다 서점`). Compose의 `.env` 파일은 따옴표를 처리하는 등 규칙이 조금 다르므로 [환경 변수 · .env 파일](../part5-compose/05-env-profiles)에서 따로 봅니다.
- `-e`와 `--env-file`을 함께 쓰면 `-e`로 준 값이 우선합니다.
- 파일을 Windows 메모장으로 만들었다면 **UTF-8**로 저장합니다. 다른 인코딩이면 한글이 깨집니다.

### 실습: 환경 변수와 포트로 nginx 설정 바꾸기

공식 nginx 이미지는 시작할 때 `/etc/nginx/templates/` 폴더의 `*.template` 파일 안의 `${변수}`를 환경 변수 값으로 바꿔 `/etc/nginx/conf.d/`에 설정 파일로 만들어 줍니다(이미지 문서의 "Using environment variables in nginx configuration" 기능, nginx 공식 이미지 1.19부터). 앞 레슨에서 봤던 시작 메시지 `20-envsubst-on-templates.sh`가 이 일을 합니다. 이 기능으로 **포트 번호와 가게 이름을 환경 변수로** 정해 봅니다.

```mermaid
flowchart LR
  env["환경 변수<br/>NGINX_PORT=8080<br/>SHOP_NAME=hanbit-market"] --> sh["시작 스크립트<br/>20-envsubst-on-templates.sh"]
  tpl["templates/default.conf.template<br/>listen 변수"] --> sh
  sh --> conf["conf.d/default.conf<br/>listen 8080"]
  conf --> ng["nginx 8080 대기"]
  p["-p 127.0.0.1:9314:8080"] --> ng
```

환경 변수와 템플릿 파일이 시작 스크립트에서 합쳐져 실제 설정 파일이 되고, nginx는 그 설정대로 8080에서 기다립니다. 그래서 포트 매핑의 컨테이너 쪽도 8080으로 맞춰야 합니다.

실습 폴더 안에 `templates` 폴더를 만들고 템플릿 파일을 넣습니다.

```nginx [templates/default.conf.template]
server {
    listen       ${NGINX_PORT};
    server_name  localhost;
    location / {
        default_type text/plain;
        return 200 "${SHOP_NAME} 메뉴판입니다\n";
    }
}
```

컨테이너를 **만들기만** 하고(`create`), 템플릿 폴더를 넣은 뒤(`cp`), 켭니다(`start`). 시작 스크립트가 켜질 때 템플릿을 읽으므로 켜기 전에 넣어야 합니다.

```bash
docker create --name dw-b-tmpl -p 127.0.0.1:9314:8080 -e NGINX_PORT=8080 -e SHOP_NAME=hanbit-market nginx:1.27-alpine
docker cp templates dw-b-tmpl:/etc/nginx/templates
docker start dw-b-tmpl
curl -s http://127.0.0.1:9314/
```

```text
hanbit-market 메뉴판입니다
```

(PowerShell에서는 `curl.exe`로 바꿔 실행합니다.) 로그와 만들어진 설정 파일을 확인합니다.

```bash
docker logs dw-b-tmpl 2>&1 | grep envsubst
docker exec dw-b-tmpl cat /etc/nginx/conf.d/default.conf
```

```text
/docker-entrypoint.sh: Launching /docker-entrypoint.d/20-envsubst-on-templates.sh
20-envsubst-on-templates.sh: Running envsubst on /etc/nginx/templates/default.conf.template to /etc/nginx/conf.d/default.conf
server {
    listen       8080;
    server_name  localhost;
    location / {
        default_type text/plain;
        return 200 "hanbit-market 메뉴판입니다\n";
    }
}
```

`${NGINX_PORT}`가 `8080`으로, `${SHOP_NAME}`이 `hanbit-market`으로 바뀌었습니다. 같은 이미지 · 같은 템플릿으로 `SHOP_NAME`만 바꿔 여러 가게용 컨테이너를 띄울 수 있습니다. 실제로는 `docker cp` 대신 바인드 마운트(`-v`)로 템플릿 폴더를 연결하는 것이 보통입니다([바인드 마운트와 tmpfs](../part3-data/03-bind-mount-tmpfs)).

```bash
docker rm -f dw-b-tmpl
```

::: info 실습 경로
이 레슨의 파일(`shop.env`, `q.env`, `templates/`)은 실습 폴더 `C:\docker-practice\part1`(macOS · Linux는 `~/docker-practice/part1`)에서 만들고 명령도 그 폴더에서 실행했습니다.
:::

### 환경 변수와 비밀번호

환경 변수는 편하지만 **비밀을 담기에 안전한 곳은 아닙니다.**

```bash
docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' <컨테이너>
```

위 명령 한 줄이면 `docker` 명령을 쓸 수 있는 누구나 컨테이너의 환경 변수 값을 그대로 볼 수 있습니다(03 레슨). `-e DB_PASSWORD=...`로 넘긴 값은 셸 명령 기록에도 남습니다.

::: danger 비밀번호를 하드코딩하지 않습니다
- 이 위키의 `example-only-password`는 예시 값입니다. 실제 비밀번호를 명령 · 문서 · 스크립트에 적지 않습니다.
- Dockerfile의 `ENV`에 비밀번호를 넣으면 **이미지 안에 영구히** 남아 이미지를 받은 모든 사람이 볼 수 있습니다(Part 2).
- 비밀 값이 담긴 `.env` · `*.env` 파일은 git에 올리지 않습니다(`.gitignore`에 추가).
- 학습 단계에서는 `--env-file`(git 제외) 또는 값 없는 `-e 이름`을 쓰고, 운영에서는 시크릿 기능을 씁니다. 자세한 방법은 [시크릿 관리](../part7-security/03-secrets)에서 다룹니다.
:::

이 레슨에서 쓴 컨테이너를 정리합니다.

```bash
docker rm -f dw-b-web
```

## 자주 하는 실수

### 1. 호스트 포트가 이미 쓰임

```text
docker: Error response from daemon: driver failed programming external connectivity on endpoint dw-b-web2 (b083042b...): Bind for 0.0.0.0:9310 failed: port is already allocated.
```

- **원인**: 다른 컨테이너가 같은 호스트 포트(9310)를 이미 공개했습니다.
- **해결**: `docker ps --filter publish=9310`으로 누가 쓰는지 찾습니다. 다른 호스트 포트를 쓰거나 기존 컨테이너를 멈춥니다. 실패한 컨테이너가 `Created`로 남아 이름을 차지하므로 `docker rm`으로 지우고 다시 실행합니다.

### 2. 포트 순서를 거꾸로 씀

```text
curl: (52) Empty reply from server
```

- **원인**: `-p 80:9310`처럼 "안:밖"으로 적었거나, 컨테이너 포트를 틀렸습니다(nginx는 80인데 8080으로 연결). 매핑은 생겼지만 그 컨테이너 포트에서 아무도 기다리지 않습니다. 호스트 80번이 다른 프로그램과 겹치면 포트 충돌 오류도 납니다.
- **해결**: `-p 밖:안` 순서를 확인하고, 앱이 기다리는 포트를 이미지 문서나 아래 명령(이미지의 `EXPOSE` 값)으로 확인합니다.

  ```bash
  docker image inspect --format '{{json .Config.ExposedPorts}}' nginx:1.27-alpine
  ```

  ```text
  {"80/tcp":{}}
  ```

### 3. localhost로 접속이 안 됨 (포트 매핑 없음)

```text
curl: (7) Failed to connect to localhost port 9310 after 2227 ms: Couldn't connect to server
```

- **원인**: `-p` 없이 실행했습니다. `docker ps`의 `PORTS`에 `80/tcp`만 있고 `->`가 없습니다. 위 메시지는 9310번에 아무것도 연결되지 않았을 때 실제로 난 오류입니다.
- **해결**: 컨테이너를 지우고 `-p`를 붙여 다시 만듭니다. **이미 만든 컨테이너에는 포트 매핑을 추가할 수 없습니다**(재생성 필요).

### 4. env 파일의 따옴표가 값에 들어감

```text
["hello"]
```

- **원인**: `--env-file`은 따옴표를 벗기지 않습니다. `GREETING="hello"`의 값은 `"hello"`(따옴표 포함)입니다. 비밀번호에 따옴표가 섞여 인증이 실패하는 원인이 되기도 합니다.
- **해결**: `--env-file` 파일에는 `GREETING=hello`처럼 따옴표 없이 씁니다.

### 5. 환경 변수를 바꿨는데 반영이 안 됨

- **원인**: 환경 변수는 컨테이너를 **만들 때** 정해집니다. `docker restart`나 `docker start`로는 바뀌지 않습니다.
- **해결**: 컨테이너를 지우고 새 값으로 다시 만듭니다(`docker rm -f` → `docker run -e ...`). Compose에서는 파일을 고치고 `docker compose up -d`를 하면 다시 만들어 줍니다.

## 직접 해 보기

### 문제 1 ⭐ 두 가게, 두 포트

`nginx:1.27-alpine`으로 `dw-b-shop1`(호스트 9315), `dw-b-shop2`(호스트 9316) 두 컨테이너를 내 PC에서만 접속되게 띄우고, 둘 다 응답하는지 확인한 뒤 지우세요.

::: details 정답 보기
```bash
docker run -d --name dw-b-shop1 -p 127.0.0.1:9315:80 nginx:1.27-alpine
docker run -d --name dw-b-shop2 -p 127.0.0.1:9316:80 nginx:1.27-alpine
docker ps --filter name=dw-b-shop --format '{{.Names}} {{.Ports}}'
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9315/
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9316/
docker rm -f dw-b-shop1 dw-b-shop2
```

두 컨테이너 모두 안쪽은 80이지만 호스트 포트가 달라 충돌하지 않습니다. 둘 다 `200`이 나옵니다(PowerShell에서는 `curl.exe`, `-o NUL`).
:::

### 문제 2 ⭐ 무작위 포트 찾기

`-P`로 nginx를 띄우고, `docker port`로 실제 포트를 알아낸 뒤 그 포트로 접속해 보세요.

::: details 정답 보기
```bash
docker run -d --name dw-b-q2 -P nginx:1.27-alpine
docker port dw-b-q2 80
```

`0.0.0.0:32770` 같은 값이 나옵니다(번호는 매번 다름). `http://localhost:32770`으로 접속합니다. `docker port <컨테이너> 80`처럼 컨테이너 포트를 주면 그 포트의 매핑만 보여 줍니다. 확인 후 `docker rm -f dw-b-q2`. `-P`는 `0.0.0.0`에 열리므로 학습이 끝나면 바로 지웁니다.
:::

### 문제 3 ⭐⭐ 시간대 바꾸기

`alpine:3.20`에서 `date`를 실행하면 UTC 시각이 나옵니다. 환경 변수 `TZ`로 한국 시각이 나오게 해 보세요. 힌트: Alpine은 시간대 데이터가 기본으로 없어서 `TZ=Asia/Seoul`이 바로 먹지 않을 수 있습니다. POSIX 형식 `TZ=KST-9`를 써 봅니다.

::: details 정답 보기
```bash
docker run --rm alpine:3.20 date
docker run --rm -e TZ=KST-9 alpine:3.20 date
```

이 위키 환경에서는 `Tue Dec  1 02:23:31 UTC 2026`과 `Tue Dec  1 11:23:34 KST 2026`이 나왔습니다. `-e TZ=Asia/Seoul`로 해 보면 여전히 `UTC`로 나옵니다. `KST-9`는 "이름은 KST, UTC보다 9시간 빠름"이라는 POSIX 표기입니다(부호가 반대인 것에 주의). `Asia/Seoul` 같은 지역 이름을 쓰려면 이미지에 `tzdata` 패키지가 있어야 하며, 이미지를 직접 만들 때 넣는 법은 Part 2에서 배웁니다.
:::

### 문제 4 ⭐⭐ env 파일과 -e 우선순위

`shop.env`(이 레슨의 파일)를 쓰면서 `OPEN_HOUR`만 `-e OPEN_HOUR=8`로 덮어써 보세요. 어느 값이 이기나요?

::: details 정답 보기
```bash
docker run --rm --env-file shop.env -e OPEN_HOUR=8 alpine:3.20 sh -c 'echo "$SHOP_NAME / $OPEN_HOUR"'
```

`바다 서점 / 8`이 나옵니다. `-e`로 직접 준 값이 `--env-file`보다 우선합니다. 공통 설정은 파일에, 이번에만 바꿀 값은 `-e`로 주는 식으로 씁니다.
:::

### 문제 5 ⭐⭐⭐ 포트 하나로 가게 이름 바꿔 띄우기

이 레슨의 템플릿 실습을 응용해, `SHOP_NAME=badaseojeom`, 컨테이너 포트 `9000`, 호스트 포트 `9317`(127.0.0.1에만)로 띄우고 응답을 확인하세요. 컨테이너 포트를 바꿀 때 함께 바꿔야 하는 곳 두 군데는 어디인가요?

::: details 정답 보기
```bash
docker create --name dw-b-q5 -p 127.0.0.1:9317:9000 -e NGINX_PORT=9000 -e SHOP_NAME=badaseojeom nginx:1.27-alpine
docker cp templates dw-b-q5:/etc/nginx/templates
docker start dw-b-q5
curl -s http://127.0.0.1:9317/
docker rm -f dw-b-q5
```

`badaseojeom 메뉴판입니다`가 나옵니다. 함께 바꿔야 하는 곳은 ① nginx가 기다리는 포트를 정하는 환경 변수 `NGINX_PORT=9000`과 ② 포트 매핑의 컨테이너 쪽 `-p ...:9000`입니다. 둘이 어긋나면 "자주 하는 실수 2"처럼 `Empty reply from server`가 납니다.
:::

## 확인 퀴즈

1. `-p 9310:80`에서 9310과 80은 각각 어느 쪽 포트인가요?
2. `-p 9310:80`과 `-p 127.0.0.1:9310:80`의 차이는?
3. 포트 충돌로 `docker run`이 실패한 뒤 포트만 바꿔 같은 이름으로 다시 실행했더니 이름 충돌이 났습니다. 왜일까요?
4. 이미 돌고 있는 컨테이너의 환경 변수를 바꾸려면 어떻게 하나요?
5. 비밀번호를 `-e DB_PASSWORD=...`로 넘길 때 값이 노출될 수 있는 곳 두 군데는?

::: details 정답 보기
1. 9310은 호스트(내 PC) 포트, 80은 컨테이너 포트입니다. "밖:안"입니다.
2. 앞은 PC의 모든 네트워크 주소에 열려 다른 PC에서도 접속될 수 있고, 뒤는 이 PC 안에서만 접속됩니다.
3. 실패한 컨테이너가 `Created` 상태로 남아 이름을 차지하고 있기 때문입니다. `docker rm`으로 지우고 다시 실행합니다.
4. 바꿀 수 없습니다. 컨테이너를 지우고 새 값으로 다시 만듭니다.
5. 셸 명령 기록(히스토리)과 `docker inspect` 출력(`Config.Env`)입니다. 프로세스 목록에서 보일 수도 있습니다.
:::

## 정리

- 컨테이너 포트는 그대로는 밖에서 보이지 않습니다. `-p 호스트:컨테이너`("밖:안")로 연결합니다.
- 개발 · 학습에서는 `-p 127.0.0.1:포트:포트`로 내 PC에만 여는 것을 기본으로 합니다.
- `docker port`, `docker ps`의 `PORTS`로 매핑을 확인하고, 충돌하면 `docker ps --filter publish=포트`로 범인을 찾습니다. 실패한 컨테이너는 `Created`로 남으니 지웁니다.
- 매핑이 있는데 응답이 없으면 컨테이너 포트(앱이 기다리는 포트)를 의심합니다.
- `-e`, `--env-file`로 설정을 넘기고, `-e`가 우선합니다. env 파일은 따옴표를 벗기지 않습니다.
- 포트 매핑과 환경 변수는 컨테이너를 만들 때 정해지며, 바꾸려면 다시 만들어야 합니다.
- 환경 변수의 값은 `inspect`로 누구나 볼 수 있으니 비밀번호는 하드코딩하지 않고 시크릿으로 넘깁니다.

## 다음 단계

이제 컨테이너를 서비스처럼 쓸 수 있게 되었습니다. 그런데 PC를 재부팅하거나 앱이 죽으면 컨테이너는 꺼진 채로 남습니다. 다음 레슨에서 Docker가 컨테이너를 알아서 다시 켜 주게 하는 법을 배웁니다. [재시작 정책과 자동 실행](./05-restart-policy)으로 넘어갑니다.
