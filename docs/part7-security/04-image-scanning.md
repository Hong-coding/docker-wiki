---
title: 최소 이미지와 취약점 스캔
---

# 최소 이미지와 취약점 스캔

<LessonMeta level="고급" :minutes="45" prev="ENV·ARG에 넣은 시크릿이 history·inspect에 남는 것을 보고, --secret·Compose secrets·.dockerignore로 막았습니다." />

## 이번에 배울 것

- 공격 면적(attack surface)이 무엇이고, 이미지 크기와 어떤 관계인지
- 베이스 이미지 비교: 일반 배포판(debian) · slim · alpine · busybox · distroless
- distroless 이미지의 특징(셸이 없음)과 디버깅하는 법
- 취약점(CVE)과 심각도(CRITICAL·HIGH·MEDIUM·LOW)를 읽는 법
- `docker scout`가 무엇이고 어디까지 로그인 없이 되는지
- **Trivy**로 이미지 취약점 스캔하기, 결과 읽기, CI에서 실패 조건 걸기
- Trivy로 Dockerfile 설정 문제(root 실행, `ENV`의 시크릿) 찾기
- 스캔 결과를 고치는 순서: 베이스 이미지 업데이트 → 패키지 업그레이드 → 더 작은 베이스

## 먼저 알아 둘 것

- [멀티 스테이지 빌드와 이미지 크기 줄이기](../part2-dockerfile/05-multi-stage). 이 레슨의 "최소 이미지"는 멀티 스테이지의 마지막 스테이지에 무엇을 고르느냐의 문제입니다.
- [이미지 태그 · 다이제스트 · 레지스트리](../part1-container/06-tags-registry)의 태그와 다이제스트.
- 앞 레슨들의 `dw-f-` 실습 이미지. 실습 폴더: `C:\docker-practice\security\scan`.
- Trivy는 처음 실행할 때 취약점 데이터베이스(이 위키 실행 시점에 약 140MB)를 내려받습니다. 회사 네트워크에서 막힐 수 있습니다.

### 용어

| 용어 | 뜻 |
|---|---|
| 공격 면적 | 공격자가 이용할 수 있는 것의 총량. 설치된 패키지·셸·열린 포트·권한이 많을수록 넓음 |
| CVE | Common Vulnerabilities and Exposures. 공개된 취약점마다 붙는 번호(예: `CVE-2024-12345`) |
| 심각도(severity) | 취약점이 얼마나 위험한지의 등급. CRITICAL > HIGH > MEDIUM > LOW, 모르면 UNKNOWN |
| SBOM | Software Bill of Materials. 이미지에 들어 있는 패키지와 버전의 목록(부품 명세서) |
| distroless | 앱 실행에 필요한 최소 파일만 담고 셸·패키지 관리자를 뺀 이미지 계열(Google 제공) |

## 비유로 이해하기

이삿짐을 쌀 때 **집 안의 물건을 다 싣는 것**(일반 배포판 이미지)과 **새 집에서 당장 쓸 것만 싣는 것**(최소 이미지)을 생각해 봅니다.

- 짐이 많으면 트럭(저장소·네트워크)도 커지고, 그중 고장 난 물건(취약한 패키지)이 섞여 있을 확률도 커집니다.
- 짐을 줄이면 점검할 것도 줄어듭니다. 공구 상자(셸, `apt`, `curl`)를 빼 두면 도둑이 들어와도 쓸 도구가 없습니다.
- 그래도 고장 난 물건이 있는지는 **목록을 들고 하나씩 확인**해야 압니다. 그 목록 점검이 취약점 스캔입니다. 스캐너는 "이 버전의 이 부품은 리콜 대상"이라는 공개 목록(CVE 데이터베이스)과 내 짐 목록(SBOM)을 맞춰 봅니다.

## 개념 설명

### 베이스 이미지 크기 비교

자주 쓰는 베이스 이미지를 받아 크기를 비교합니다.

```bash
docker pull busybox:1.36
docker pull debian:12-slim
docker pull gcr.io/distroless/static-debian12:nonroot
docker images --format 'table {{.Repository}}:{{.Tag}}\t{{.Size}}'
```

```text
REPOSITORY:TAG                              SIZE
debian:12-slim                              74.9MB
alpine:3.20                                 7.81MB
busybox:1.36                                4.42MB
gcr.io/distroless/static-debian12:nonroot   2.11MB
...
```

(다른 이미지 줄은 지웠습니다. 크기는 압축을 푼 디스크 크기입니다.)

| 계열 | 예 | 크기 | 들어 있는 것 | 잘 맞는 경우 |
|---|---|---|---|---|
| 일반 배포판 | `debian:12`, `ubuntu:24.04` | 수십~100MB대 | 셸, 패키지 관리자, 기본 도구 다수 | 빌드 스테이지, 디버깅 |
| slim | `debian:12-slim`, `node:22-slim` | 일반보다 작음 | 셸·`apt`는 있고 문서·잡도구 제거 | glibc가 필요한 앱 |
| alpine | `alpine:3.20`, `node:22-alpine` | 수 MB | musl libc, busybox 셸, `apk` | 대부분의 앱. 단 musl 호환성 확인 |
| busybox | `busybox:1.36` | 수 MB | 셸과 기본 명령만 | 아주 작은 도구 컨테이너 |
| distroless | `gcr.io/distroless/static-debian12` | 수 MB | 인증서·시간대·`/etc/passwd` 정도. **셸 없음** | Go처럼 정적 바이너리, Java·Node 런타임용 변형도 있음 |
| scratch | `FROM scratch` | 0 | 아무것도 없음 | 완전한 정적 바이너리 하나 |

::: warning alpine의 musl
alpine은 표준 C 라이브러리로 glibc 대신 musl을 씁니다. 대부분은 문제없지만, glibc 전용으로 빌드된 네이티브 모듈(일부 Python 휠, Node 네이티브 애드온, 오래된 JDK 등)이 alpine에서 동작하지 않거나 DNS 해석 동작이 다를 수 있습니다. 이럴 때는 `-slim` 이미지를 고릅니다. "무조건 alpine"이 아니라 **앱이 잘 도는 가장 작은 것**을 고릅니다.
:::

### distroless: 셸이 없는 이미지

distroless 이미지에서 셸을 실행해 봅니다.

```bash
docker run --rm gcr.io/distroless/static-debian12:nonroot sh
```

```text
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: exec: "sh": executable file not found in $PATH: unknown.
```

`sh`가 없습니다. 공격자가 앱의 취약점으로 명령 실행에 성공해도 셸·`curl`·`wget`이 없어 다음 단계로 가기 어렵습니다. 태그의 `:nonroot`는 기본 사용자가 비루트라는 뜻입니다.

```bash
docker inspect --format '{{.Config.User}}' gcr.io/distroless/static-debian12:nonroot
```

```text
65532
```

uid 65532(`nonroot`)로 실행됩니다. 앞 레슨에서 말한 "숫자 uid"가 이미 들어 있습니다.

셸이 없으니 디버깅은 어떻게 할까요?

- `:debug` 태그(예: `gcr.io/distroless/static-debian12:debug`)는 busybox 셸이 들어 있는 디버깅용 변형입니다. 운영에는 쓰지 않습니다.
- 실행 중인 컨테이너 옆에 도구 컨테이너를 붙입니다: `docker run --rm -it --pid container:<이름> --network container:<이름> busybox:1.36 sh`. 대상 컨테이너의 프로세스와 네트워크를 함께 보며 진단합니다.
- Docker Desktop의 `docker debug` 명령(Docker Desktop 4.27부터, 유료 구독 기능)도 있습니다. 이 위키 환경에서는 실행하지 않았습니다.

distroless에 앱을 넣는 전형적인 모습은 멀티 스테이지입니다.

```dockerfile [Dockerfile (예: Go 앱)]
# 1단계: 빌드 도구가 있는 이미지에서 정적 바이너리를 만든다
FROM golang:1.23-alpine AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app .

# 2단계: 셸도 패키지 관리자도 없는 이미지에 바이너리만 옮긴다
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
```

(Go 앱 예시는 형태만 보여 주며, 이 위키 환경에서는 빌드하지 않았습니다.) Java는 `gcr.io/distroless/java21-debian12`, Node.js는 `gcr.io/distroless/nodejs22-debian12` 같은 런타임 변형을 씁니다. 사용 가능한 태그는 distroless 저장소의 문서에서 확인합니다.

### 취약점 스캔의 원리

```mermaid
flowchart LR
  img["이미지"] --> sbom["패키지 목록 추출<br/>OS 패키지 · 언어 라이브러리"]
  db["취약점 DB<br/>CVE · 배포판 보안 공지"] --> match["버전 비교"]
  sbom --> match
  match --> report["보고서<br/>CVE · 심각도 · 고친 버전"]
  report --> act{"조치"}
  act -->|"고친 버전 있음"| up["베이스 이미지 · 패키지 업데이트"]
  act -->|"고친 버전 없음"| risk["영향 분석 · 예외 기록 · 다른 베이스 검토"]
```

스캐너는 이미지 안의 패키지 목록(apk·apt 데이터베이스, `package-lock.json`, `pom.xml`에서 나온 jar 등)을 뽑고, 취약점 데이터베이스의 "이 패키지의 이 버전 이하는 취약"이라는 정보와 맞춰 봅니다. 결과에 "고친 버전(Fixed Version)"이 있으면 업데이트로 해결하고, 없으면 실제로 영향이 있는지 분석해 예외로 기록하거나 다른 베이스를 검토합니다. 스캐너는 **알려진(공개된) 취약점만** 찾는다는 점을 기억합니다. 0건이 "안전하다"는 뜻은 아닙니다.

### `docker scout`

`docker scout`는 Docker가 만든 이미지 분석 도구로, Docker Desktop 4.17 이후 CLI 플러그인으로 들어 있습니다. 이 위키 환경에는 v1.4.1이 설치되어 있습니다.

```bash
docker scout version
```

```text
...
version: v1.4.1 (go1.21.6 - windows/amd64)
git commit: 8f8fca49ab253bee1898098cdba37d9362a1ad1d
```

(앞의 로고 그림은 줄였습니다.) 로그인 없이 분석을 시도합니다.

```bash
docker scout quickview alpine:3.20
```

```text
...
by running docker login.
Using a limited-scope PAT grants better security and is required for organizations
using SSO. Learn more at https://docs.docker.com/go/access-tokens/

You can also log in using Docker Desktop.
```

(앞부분을 줄였습니다.) 작성 시점(2026-11) 기준 이 환경의 `docker scout` 분석 명령(`quickview`, `cves`)은 Docker 계정 로그인을 요구했습니다. 이 위키는 실제 계정으로 로그인하지 않으므로 `docker scout` 분석은 실행하지 않았습니다. 로그인하면 `docker scout quickview 이미지`로 심각도별 개수와 베이스 이미지 추천을, `docker scout cves 이미지`로 CVE 목록을 봅니다. 개인·조직 계정의 요금제에 따라 쓸 수 있는 범위가 다르므로 공식 문서를 확인합니다.

### Trivy로 스캔하기

Trivy는 Aqua Security가 만든 오픈 소스 스캐너입니다. 설치하지 않고 **Trivy 이미지를 컨테이너로 실행**해 씁니다. 로컬 이미지를 스캔하려면 Trivy 컨테이너가 Docker 엔진에 물어봐야 하므로 `docker.sock`을 마운트합니다.

::: warning 여기서 docker.sock을 마운트하는 이유
[격리의 한계](./01-security-basics)에서 `docker.sock` 마운트는 호스트 root를 넘기는 것과 같다고 했습니다. 여기서는 **공식 Trivy 이미지를 버전 고정(`0.76.1`)으로, 실행 후 바로 지우는(`--rm`)** 조건으로 씁니다. 출처를 모르는 이미지에는 이렇게 하지 않습니다. 소켓 없이 스캔하려면 `docker save`로 이미지를 tar 파일로 만든 뒤 `trivy image --input 파일.tar`로 스캔할 수 있습니다.
:::

취약점 데이터베이스를 매번 받지 않도록 캐시용 볼륨(`dw-f-trivy-cache`)을 붙이고, 메모리 한도를 겁니다.

::: code-group

```bash [bash]
docker run --rm --memory 768m \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v dw-f-trivy-cache:/root/.cache/ \
  aquasec/trivy:0.76.1 image --scanners vuln alpine:3.20
```

```powershell [PowerShell]
docker run --rm --memory 768m `
  -v //var/run/docker.sock:/var/run/docker.sock `
  -v dw-f-trivy-cache:/root/.cache/ `
  aquasec/trivy:0.76.1 image --scanners vuln alpine:3.20
```

:::

Git Bash에서 실행할 때는 경로가 Windows 경로로 바뀌지 않도록 `MSYS_NO_PATHCONV=1`을 먼저 설정했습니다. PowerShell에서는 소켓 경로를 `//var/run/docker.sock`처럼 슬래시 두 개로 시작합니다.

```text
2026-12-01T02:49:32Z	INFO	[vulndb] Need to update DB
2026-12-01T02:49:32Z	INFO	[vulndb] Downloading vulnerability DB...
2026-12-01T02:49:32Z	INFO	[vulndb] Downloading artifact...	repo="mirror.gcr.io/aquasec/trivy-db:2"
...
2026-12-01T02:49:45Z	INFO	[vulndb] Artifact successfully downloaded	repo="mirror.gcr.io/aquasec/trivy-db:2"
2026-12-01T02:49:45Z	INFO	Detected OS	family="alpine" version="3.20.10"
2026-12-01T02:49:45Z	INFO	[alpine] Detecting vulnerabilities...	os_version="3.20" repository="3.20" pkg_num=14
2026-12-01T02:49:45Z	WARN	This OS version is no longer supported by the distribution	family="alpine" version="3.20.10"
2026-12-01T02:49:45Z	WARN	The vulnerability detection may be insufficient because security updates are not provided

Report Summary

┌──────────────────────────────┬────────┬─────────────────┐
│            Target            │  Type  │ Vulnerabilities │
├──────────────────────────────┼────────┼─────────────────┤
│ alpine:3.20 (alpine 3.20.10) │ alpine │        2        │
└──────────────────────────────┴────────┴─────────────────┘
...
alpine:3.20 (alpine 3.20.10)
============================
Total: 2 (UNKNOWN: 0, LOW: 0, MEDIUM: 0, HIGH: 2, CRITICAL: 0)

┌────────────┬─────────────────┬──────────┬────────┬───────────────────┬───────────────┬──────────────────────────────────────────────────────────────┐
│  Library   │  Vulnerability  │ Severity │ Status │ Installed Version │ Fixed Version │                            Title                             │
├────────────┼─────────────────┼──────────┼────────┼───────────────────┼───────────────┼──────────────────────────────────────────────────────────────┤
│ musl       │ CVE-2026-107891 │ HIGH     │ fixed  │ 1.2.5-r3          │ 1.2.5-r4      │ musl: musl: Arbitrary code execution via integer overflow in │
│            │                 │          │        │                   │               │ regcomp                                                      │
...
│ musl-utils │                 │          │        │                   │               │                                                              │
└────────────┴─────────────────┴──────────┴────────┴───────────────────┴───────────────┴──────────────────────────────────────────────────────────────┘
```

(데이터베이스 다운로드 진행 표시와 일부 줄을 줄였습니다.)

::: info 스캔 결과 숫자는 작성 시점 값입니다
위 결과(취약점 2건, CVE 번호, 고친 버전)는 **2026-12-01에 실행한 결과**입니다. 취약점 데이터베이스는 매일 갱신되므로, 같은 이미지를 다른 날 스캔하면 숫자와 목록이 달라지는 것이 정상입니다. 이 위키 환경에서는 데이터베이스 다운로드(약 140MB)가 13초 정도 걸렸고, 두 번째 실행부터는 캐시 볼륨 덕분에 다시 받지 않았습니다.
:::

결과를 읽어 봅니다.

- `Detected OS ... version="3.20.10"`: 이미지 안의 배포판과 버전을 알아냈습니다. `pkg_num=14`는 OS 패키지 14개를 검사했다는 뜻입니다.
- `WARN This OS version is no longer supported by the distribution`: **alpine 3.20은 이미 배포판의 지원이 끝났다**는 경고입니다. 지원이 끝난 배포판은 보안 패치가 더 나오지 않으므로, 스캔 결과가 적게 나와도 안심할 수 없습니다. 이 위키는 실습 이미지 고정을 위해 `alpine:3.20`을 쓰지만, 실제 프로젝트에서는 지원 중인 최신 버전으로 올립니다.
- 표의 열: `Library`(패키지), `Vulnerability`(CVE 번호), `Severity`(심각도), `Status`(`fixed`면 고친 버전이 나와 있음), `Installed Version`(지금 버전), `Fixed Version`(고쳐진 버전), `Title`(요약과 상세 링크).
- `musl` `1.2.5-r3`에 HIGH 취약점이 있고 `1.2.5-r4`에서 고쳐졌다는 뜻입니다.

### 다른 베이스와 비교

같은 방법으로 다른 베이스 이미지를 스캔해 요약 줄만 봅니다. `-q`는 진행 로그를 숨기고, `--skip-db-update`는 이미 받은 데이터베이스를 그대로 씁니다.

```bash
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln debian:12-slim
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln gcr.io/distroless/static-debian12:nonroot
```

```text
│ debian:12-slim (debian 12.15) │ debian │       254       │
Total: 254 (UNKNOWN: 15, LOW: 91, MEDIUM: 109, HIGH: 38, CRITICAL: 1)
...
│ gcr.io/distroless/static-debian12:nonroot (debian 12.15) │ debian │        4        │
Total: 4 (UNKNOWN: 4, LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0)
```

(요약 줄만 남겼습니다. 숫자는 2026-12-01 기준입니다.)

| 이미지 | 크기 | 취약점(작성 시점) |
|---|---|---|
| `debian:12-slim` | 74.9MB | 254 (CRITICAL 1, HIGH 38) |
| `alpine:3.20` | 7.81MB | 2 (HIGH 2) |
| `gcr.io/distroless/static-debian12:nonroot` | 2.11MB | 4 (UNKNOWN 4) |

같은 debian 12 기반이라도 slim(254건)과 distroless(4건)의 차이가 큽니다. 패키지가 적으면 취약점도 적습니다. 단, debian의 LOW·UNKNOWN 상당수는 debian 보안팀이 "영향이 작아 고치지 않음"으로 분류한 것이라 숫자만으로 위험을 판단하지는 않습니다. **CRITICAL·HIGH 중 고친 버전이 있는 것**부터 봅니다.

### 고치기: 패키지 업그레이드

alpine의 두 건은 고친 버전이 있었습니다. 베이스 이미지 새 버전이 나올 때까지 기다리지 않고 빌드할 때 업그레이드할 수 있습니다.

```dockerfile [Dockerfile]
FROM alpine:3.20
# 베이스 이미지 이후 나온 보안 패치를 반영한다
RUN apk upgrade --no-cache
```

```bash
docker build -t dw-f-alpine-patched:1.0 .
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln dw-f-alpine-patched:1.0
```

```text
│ dw-f-alpine-patched:1.0 (alpine 3.20.10) │ alpine │        0        │
```

0건이 되었습니다. 다만 지원이 끝난 배포판이라는 경고는 그대로이므로, 근본적인 해결은 지원 중인 베이스(`alpine` 최신 안정 버전)로 올리는 것입니다.

```mermaid
flowchart TD
  s["스캔 결과에 CRITICAL · HIGH"] --> f{"Fixed Version 있음?"}
  f -->|"예"| b{"베이스 이미지 새 버전에 반영?"}
  b -->|"예"| u1["FROM 태그 올리고 다시 빌드"]
  b -->|"아직"| u2["RUN apk upgrade / apt-get upgrade"]
  f -->|"아니요"| a{"앱이 그 기능을 쓰나?"}
  a -->|"아니요"| ig["근거와 기한을 적어 예외 처리"]
  a -->|"예 또는 모름"| m["더 작은 베이스 검토 · 완화 조치"]
```

스캔 결과에 높은 심각도가 있으면 먼저 고친 버전이 있는지 봅니다. 있으면 베이스 이미지 태그를 올리거나 빌드 중 패키지 업그레이드로 반영합니다. 없으면 앱이 그 취약한 기능을 실제로 쓰는지 판단해, 쓰지 않으면 근거와 기한을 적어 예외로 두고, 쓰거나 모르면 더 작은 베이스로 바꾸거나 다른 완화 조치를 찾습니다.

### CI에서 실패 조건 걸기

스캔은 사람이 가끔 돌리는 것보다 **빌드할 때마다 자동으로** 돌리는 것이 효과적입니다. `--exit-code 1`을 주면 조건에 맞는 취약점이 있을 때 종료 코드 1을 돌려주어 CI가 실패합니다.

```bash
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln --severity HIGH,CRITICAL --exit-code 1 alpine:3.20
echo "exit=$?"
```

```text
...
exit=1
```

(표 출력은 줄였습니다. PowerShell에서는 `echo "exit=$LASTEXITCODE"`.)

| 옵션 | 뜻 |
|---|---|
| `--severity HIGH,CRITICAL` | 이 심각도만 보고 |
| `--exit-code 1` | 보고할 것이 있으면 종료 코드 1 |
| `--ignore-unfixed` | 고친 버전이 없는 취약점은 빼기(조치할 수 있는 것만 실패 조건으로) |
| `--format json` / `--format sarif` | 다른 도구가 읽을 형식으로 출력 |
| `.trivyignore` 파일 | 검토 끝난 CVE 번호를 적어 제외(이유와 기한을 주석으로) |

GitHub Actions에서 쓰는 방법은 [GitHub Actions로 이미지 빌드 · 푸시](../part8-practice/04-github-actions)에서 이어서 봅니다.

### Dockerfile 설정 검사

Trivy는 이미지뿐 아니라 Dockerfile·compose 파일의 **설정 실수**도 찾습니다. 앞 레슨에서 만든 시크릿 실습 폴더를 검사해 봅니다.

::: code-group

```bash [bash]
docker run --rm --memory 768m -v "$(pwd)":/src -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 config -q /src
```

```powershell [PowerShell]
docker run --rm --memory 768m -v "${PWD}:/src" -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 config -q /src
```

:::

```text
│ Dockerfile.bad  │ dockerfile │         4         │
│ Dockerfile.copy │ dockerfile │         2         │
│ Dockerfile.good │ dockerfile │         2         │
...
Dockerfile.bad (dockerfile)
...
DS-0002 (HIGH): Specify at least 1 USER command in Dockerfile with non-root user as argument
...
DS-0026 (LOW): Add HEALTHCHECK instruction in your Dockerfile
...
DS-0031 (CRITICAL): Possible exposure of secret env "API_KEY" in ENV
 Dockerfile.bad:3
...
DS-0031 (CRITICAL): Possible exposure of secret env "DB_PASSWORD" in ARG
 Dockerfile.bad:2
...
```

(일부 줄만 남겼습니다.) 앞 레슨에서 직접 확인한 문제(비루트 사용자 없음, `ENV`·`ARG`의 시크릿)를 자동으로 찾아 줍니다. 이미지 스캔이 "들어간 부품"을 본다면, 설정 검사는 "조립 방법"을 봅니다.

## 자주 하는 실수

### 1. 취약점 데이터베이스를 받지 못함

```text
FATAL	Fatal error	init error: DB error: failed to download vulnerability DB: ...
```

(위 메시지는 데이터베이스를 받을 수 없을 때 나오는 형태의 예시이며, 이 위키 환경에서는 다운로드에 성공했습니다.)

- **원인**: 회사 프록시·방화벽이 데이터베이스 저장소(`mirror.gcr.io` 등)를 막았거나, 네트워크가 없습니다.
- **해결**: 프록시 환경 변수(`HTTPS_PROXY`)를 넘기거나, 사내 미러를 `--db-repository`로 지정합니다. 네트워크 정책은 담당 부서에 확인합니다. 한 번 받은 뒤에는 캐시 볼륨과 `--skip-db-update`로 다시 받지 않을 수 있지만, 오래된 데이터베이스로는 새 취약점을 못 찾습니다.

### 2. 로컬 이미지를 찾지 못함

```text
unable to find the specified image "dw-f-alpine-patched:1.0" in ["docker" "containerd" "podman" "remote"]
```

(형태 예시입니다.)

- **원인**: Trivy 컨테이너에 `docker.sock`을 마운트하지 않아 로컬 이미지를 볼 수 없고, 원격 레지스트리에도 없습니다.
- **해결**: `-v /var/run/docker.sock:/var/run/docker.sock`을 붙이거나, `docker save -o image.tar 이미지`로 내보낸 뒤 `--input`으로 스캔합니다.

### 3. 0건이면 안전하다고 판단

```text
WARN	This OS version is no longer supported by the distribution	family="alpine" version="3.20.10"
```

- **원인**: 스캐너는 공개된 취약점만 찾습니다. 지원이 끝난 배포판은 새 취약점이 생겨도 데이터베이스에 반영되지 않을 수 있습니다.
- **해결**: 경고도 함께 읽습니다. 지원 중인 베이스를 쓰고, 앱 코드 자체의 취약점(입력 검증 등)은 별도로 점검합니다.

### 4. distroless 컨테이너에 `docker exec ... sh`가 안 됨

```text
exec: "sh": executable file not found in $PATH: unknown.
```

- **원인**: distroless에는 셸이 없습니다. 의도된 동작입니다.
- **해결**: `:debug` 태그로 잠깐 띄우거나, `--pid container:이름 --network container:이름`으로 busybox 같은 도구 컨테이너를 옆에 붙여 진단합니다.

### 5. 스캔에서 걸린 패키지를 `RUN apk del`로 지움

- **원인**: 뒤 레이어에서 지워도 앞 레이어에 패키지가 남고, 스캐너에 따라 여전히 잡히며 이미지 크기도 줄지 않습니다. 의존 관계로 앱이 깨질 수도 있습니다.
- **해결**: 업그레이드로 고치거나, 멀티 스테이지로 그 패키지가 아예 없는 최종 스테이지를 만듭니다.

## 직접 해 보기

### 문제 1 ⭐ 크기 비교

`alpine:3.20`, `busybox:1.36`, `debian:12-slim`의 크기를 `docker images`로 비교하고 가장 작은 순서로 적어 보세요.

::: details 정답 보기

```bash
docker images --format 'table {{.Repository}}:{{.Tag}}\t{{.Size}}' --filter reference=alpine:3.20 --filter reference=busybox:1.36 --filter reference=debian:12-slim
```

이 위키 환경 기준 busybox(4.42MB) < alpine(7.81MB) < debian slim(74.9MB)입니다.
:::

### 문제 2 ⭐ 심각도 거르기

`alpine:3.20`을 스캔하되 CRITICAL만 보이게 하려면 어떤 옵션을 쓰나요? 실행해서 결과 개수를 확인해 보세요.

::: details 정답 보기

```bash
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln --severity CRITICAL alpine:3.20
```

작성 시점에는 HIGH 2건만 있었으므로 CRITICAL은 0건이었습니다. 실행하는 날짜에 따라 다를 수 있습니다.
:::

### 문제 3 ⭐⭐ 내 이미지 스캔

앞 레슨에서 만든 `dw-f-nonroot:1.1`을 스캔하고, `alpine:3.20`과 결과가 같은지 다른지, 그 이유를 설명해 보세요.

::: details 정답 보기

```bash
docker run --rm --memory 768m -v /var/run/docker.sock:/var/run/docker.sock -v dw-f-trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image -q --skip-db-update --scanners vuln dw-f-nonroot:1.1
```

`dw-f-nonroot:1.1`은 `alpine:3.20` 위에 사용자와 셸 스크립트만 더했고 패키지를 설치하지 않았으므로, 베이스와 같은 결과(작성 시점 HIGH 2건)가 나옵니다. **내 이미지의 취약점 대부분은 베이스 이미지에서 온다**는 것을 보여 줍니다.
:::

### 문제 4 ⭐⭐ CI 실패 조건 설계

"고친 버전이 있는 HIGH 이상 취약점이 있으면 빌드 실패"라는 규칙을 Trivy 옵션으로 표현해 보세요.

::: details 정답 보기

```bash
trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 이미지
```

`--ignore-unfixed`로 지금 고칠 수 없는 것은 빼고, 조치할 수 있는 높은 심각도만 실패 조건으로 삼습니다. 컨테이너로 실행할 때는 앞에 `docker run --rm ... aquasec/trivy:0.76.1`을 붙입니다.
:::

### 문제 5 ⭐⭐⭐ 설정 검사 통과시키기

`Dockerfile.bad`를 Trivy `config` 검사에서 HIGH·CRITICAL이 나오지 않도록 고쳐 보세요.

::: details 정답 보기

```dockerfile [Dockerfile.fixed]
FROM alpine:3.20
RUN addgroup -S -g 10001 cafe && adduser -S -u 10001 -G cafe cafe
USER 10001:10001
HEALTHCHECK --interval=30s CMD ["true"]
CMD ["sh", "-c", "echo 앱 시작"]
```

`ARG DB_PASSWORD`와 `ENV API_KEY`를 지우고(실행 시 시크릿으로 받기), `USER`를 추가하면 HIGH·CRITICAL이 사라집니다. `HEALTHCHECK`는 LOW 항목이며, 실제 앱에서는 의미 있는 검사 명령을 씁니다. 이 파일만 따로 검사하려면 파일 하나만 있는 폴더를 마운트하거나 `config` 대상 경로를 그 파일로 줍니다.
:::

## 확인 퀴즈

1. 이미지가 작을수록 취약점이 적은 경향이 있는 이유는?
2. distroless 이미지에서 `docker exec 이름 sh`가 실패하는 이유와 대신 쓰는 진단 방법은?
3. Trivy 결과의 `Fixed Version` 열이 비어 있으면 무엇을 뜻하나요?
4. `--exit-code 1`은 CI에서 어떤 역할을 하나요?
5. 같은 이미지를 어제와 오늘 스캔한 결과가 다른 이유는?

::: details 정답 보기

1. 들어 있는 패키지가 적어서 취약점이 있을 수 있는 부품 자체가 적기 때문입니다.
2. 셸이 없기 때문입니다. `:debug` 변형을 쓰거나, `--pid container:이름 --network container:이름`으로 도구 컨테이너를 붙여 진단합니다.
3. 아직 고친 버전이 나오지 않았다는 뜻입니다. 업데이트로 해결할 수 없으므로 영향 분석·예외 처리·다른 베이스 검토를 합니다.
4. 조건에 맞는 취약점이 있으면 종료 코드 1을 돌려주어 파이프라인을 실패시킵니다.
5. 취약점 데이터베이스가 매일 갱신되어 새 CVE가 추가되거나 심각도·고친 버전 정보가 바뀌기 때문입니다.
:::

## 정리

- 공격 면적을 줄이는 가장 쉬운 방법은 **들어가는 것을 줄이는 것**입니다. 앱이 잘 도는 가장 작은 베이스(alpine·slim·distroless)를 고릅니다.
- distroless는 셸이 없어 공격자의 다음 단계를 어렵게 하지만, 디버깅 방법을 미리 정해 둡니다.
- `docker scout`는 Docker Desktop에 들어 있지만 분석에는 로그인이 필요했고, 이 위키는 Trivy 컨테이너(`aquasec/trivy:0.76.1`)로 스캔했습니다.
- 결과는 CRITICAL·HIGH 중 고친 버전이 있는 것부터 베이스 업데이트·패키지 업그레이드로 고칩니다. 지원 종료 경고도 읽습니다.
- `--severity`, `--ignore-unfixed`, `--exit-code`로 CI 실패 조건을 만들고, `trivy config`로 Dockerfile 실수도 찾습니다. 스캔 숫자는 날짜마다 달라집니다.

## 다음 단계

보안 파트를 마쳤습니다. [Part 8 실전](../part8-practice/)의 첫 레슨 [Node.js 앱 컨테이너화](../part8-practice/01-node-app)에서 이 파트의 습관(비루트, 시크릿 분리, 최소 이미지)을 실제 앱 Dockerfile에 적용합니다.
