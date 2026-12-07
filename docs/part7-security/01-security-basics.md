---
title: '컨테이너 보안의 기본: 격리의 한계'
---

# 컨테이너 보안의 기본: 격리의 한계

<LessonMeta level="고급" :minutes="35" prev="Part 6에서 로그 회전, 메모리·CPU 제한, 헬스 체크, 디스크 정리, 모니터링으로 컨테이너를 운영하는 법을 배웠습니다." />

## 이번에 배울 것

- 컨테이너가 **무엇으로** 격리되는지: 네임스페이스(namespace), cgroup, capability, seccomp
- 컨테이너와 호스트가 **커널을 공유한다**는 것을 직접 확인하고, 그것이 보안에 주는 의미
- 컨테이너 안의 root가 왜 위험한지
- `--privileged`가 무엇을 풀어 버리는지 실제로 비교하기
- `/var/run/docker.sock`을 컨테이너에 마운트하면 왜 "호스트 전체를 넘겨주는 것"과 같은지
- rootless 모드와 사용자 네임스페이스(userns-remap)가 무엇을 해결하는지

## 먼저 알아 둘 것

- [가상 머신과 컨테이너의 차이](../part0-start/02-vm-vs-container)에서 본 "컨테이너는 격리된 프로세스"라는 그림을 기억합니다.
- [Docker 구성](../part0-start/03-docker-architecture)에서 본 것처럼 `docker` 명령(CLI)은 엔진(dockerd)에게 **API 요청**을 보낼 뿐이고, 실제 일은 엔진이 합니다. 엔진은 호스트에서 root 권한으로 돕니다.
- 이 레슨의 명령은 모두 `alpine:3.20` 이미지 하나로 합니다. 실습 폴더는 필요 없습니다.

### 용어 다섯 개

| 용어 | 뜻 |
|---|---|
| 커널(kernel) | 운영체제의 핵심. 프로세스·메모리·파일·네트워크를 실제로 관리하는 부분 |
| 네임스페이스(namespace) | 프로세스가 "보는 세상"을 나누는 커널 기능. 프로세스 목록·네트워크·파일 시스템·호스트 이름 등을 따로 보이게 함 |
| cgroup(control group) | 프로세스가 "쓰는 양"을 제한하는 커널 기능. `--memory`, `--cpus`가 이것을 씀 |
| capability | root의 권한을 40여 개 조각으로 나눈 것. 예: `CAP_CHOWN`(파일 소유자 바꾸기), `CAP_SYS_ADMIN`(마운트 등 거의 모든 관리 작업) |
| seccomp | 프로세스가 커널에 요청할 수 있는 시스템 호출(system call) 목록을 거르는 필터 |

## 비유로 이해하기

컨테이너는 **한 건물 안의 칸막이 사무실**입니다. 가상 머신은 **따로 지은 건물**입니다.

- 칸막이(네임스페이스) 덕분에 옆 사무실이 보이지 않고, 전기 사용량(cgroup)도 사무실마다 제한할 수 있습니다.
- 하지만 **건물의 뼈대와 배관(커널)은 모두 같이 씁니다.** 배관에 구멍(커널 취약점)이 나면 모든 사무실이 한꺼번에 젖습니다. 따로 지은 건물(가상 머신)은 그렇지 않습니다.
- 각 사무실에 마스터키(root + 모든 capability)를 나눠 주면, 칸막이는 있으나 마나입니다. `--privileged`가 바로 마스터키를 주는 옵션입니다.
- `docker.sock`을 넘겨주는 것은 **건물 관리실의 무전기를 넘겨주는 것**입니다. 무전기 하나로 "새 사무실을 만들고 벽을 허물어라"라고 관리실에 지시할 수 있습니다.

## 개념 설명

### 컨테이너를 감싸는 네 겹의 벽

```mermaid
flowchart TD
  app["컨테이너 안의 프로세스"] --> ns["네임스페이스<br/>보이는 것 나누기"]
  ns --> cg["cgroup<br/>쓰는 양 제한"]
  cg --> cap["capability<br/>root 권한 조각 중 일부만"]
  cap --> sc["seccomp<br/>위험한 시스템 호출 차단"]
  sc --> kernel["호스트 커널<br/>모든 컨테이너가 함께 씀"]
```

컨테이너 안의 프로세스가 커널에 무언가를 요청하면 네 겹의 벽을 지납니다. 네임스페이스는 다른 프로세스·네트워크를 **보지 못하게**, cgroup은 자원을 **많이 쓰지 못하게**, capability는 root라도 **일부 권한만** 쓰게, seccomp는 위험한 시스템 호출을 **아예 못 하게** 막습니다. 그러나 맨 아래의 커널은 하나뿐이고 모든 컨테이너와 호스트가 함께 씁니다. 네 겹의 벽은 모두 같은 커널이 세운 벽이라는 점이 핵심입니다.

### 커널을 공유한다는 증거

컨테이너 안에서 커널 버전을 봅니다.

```bash
docker run --rm alpine:3.20 uname -r
```

```text
5.15.153.1-microsoft-standard-WSL2
```

alpine은 아주 작은 Linux 배포판이지만, 출력된 커널은 alpine의 것이 아니라 **Docker Desktop이 쓰는 WSL2 가상 머신의 커널**입니다. 다른 이미지(`nginx`, `postgres`)로 실행해도 같은 값이 나옵니다. Linux 서버에서 실행하면 서버의 커널 버전(예: `6.8.0-...`)이 나옵니다.

이것이 의미하는 바는 두 가지입니다.

1. 이미지에는 커널이 들어 있지 않습니다. 이미지는 "커널 위에서 돌 파일들"의 묶음입니다.
2. 커널에 취약점이 있으면 **어떤 이미지를 쓰든** 그 취약점의 영향을 받습니다. 컨테이너 탈출(container escape) 취약점 대부분이 커널이나 컨테이너 런타임(runc)의 버그를 이용합니다. 그래서 **호스트 커널과 Docker 엔진을 최신으로 유지하는 것**이 컨테이너 보안의 첫 줄입니다.

::: info 가상 머신과의 차이
가상 머신은 손님 운영체제마다 자기 커널을 따로 돌립니다. 손님 커널이 뚫려도 하이퍼바이저라는 벽이 한 겹 더 있습니다. 그래서 "서로 믿을 수 없는 고객의 코드를 한 서버에서 돌리는" 경우(멀티 테넌트)에는 컨테이너만으로 격리하지 않고 가상 머신이나 gVisor·Kata Containers 같은 샌드박스 런타임을 함께 씁니다. 이 위키 환경에서는 샌드박스 런타임을 실행하지 않았습니다.
:::

### 컨테이너 안의 기본 사용자는 root

```bash
docker run --rm alpine:3.20 id
```

```text
uid=0(root) gid=0(root) groups=0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)
```

`uid=0`은 root입니다. Dockerfile에 `USER`가 없으면 대부분의 이미지는 root로 실행됩니다. 기본 설정(userns-remap을 켜지 않은 상태)에서 **컨테이너 안의 uid 0은 호스트의 uid 0과 같은 번호**입니다. 네임스페이스와 capability가 막아 주고 있을 뿐, 커널이 보기에는 같은 root입니다.

그래서 다음과 같은 일이 생깁니다.

- 호스트 폴더를 바인드 마운트하면, 컨테이너 안의 root가 그 폴더의 root 소유 파일을 고칠 수 있습니다.
- 컨테이너 탈출 취약점이 터지면, 탈출한 프로세스가 **호스트의 root**가 됩니다. 비루트로 실행했다면 탈출해도 일반 사용자에 그칩니다.

비루트로 실행하는 법은 [다음 레슨](./02-non-root)에서 다룹니다.

### root인데도 못 하는 것: capability

컨테이너 안의 root가 할 수 있는 일은 진짜 root보다 적습니다. 먼저 날짜를 바꿔 봅니다.

```bash
docker run --rm alpine:3.20 date -s "2030-01-01"
```

```text
Tue Jan  1 00:00:00 UTC 2030
date: can't set date: Operation not permitted
```

첫 줄은 `date`가 바꾸려던 값을 보여 준 것이고, 실제로는 `Operation not permitted`로 실패했습니다. 시계를 바꾸는 권한(`CAP_SYS_TIME`)이 없기 때문입니다. 컨테이너가 시계를 바꿀 수 있다면 호스트와 모든 컨테이너의 시계가 바뀝니다. 커널이 하나이기 때문입니다.

파일 시스템을 마운트하는 것도 막혀 있습니다.

```bash
docker run --rm alpine:3.20 sh -c 'mount -t tmpfs none /mnt; echo exit=$?'
```

```text
mount: permission denied (are you root?)
exit=1
```

root인데 "root가 맞냐"고 묻는 재미있는 오류입니다. 마운트에 필요한 `CAP_SYS_ADMIN`이 없어서입니다.

컨테이너가 실제로 가진 capability를 봅니다. `/proc/self/status`에는 현재 프로세스의 권한이 16진수 비트로 적혀 있습니다.

```bash
docker run --rm alpine:3.20 grep -E 'CapEff|NoNewPrivs|Seccomp' /proc/self/status
```

```text
CapEff:	00000000a80425fb
NoNewPrivs:	0
Seccomp:	2
Seccomp_filters:	1
```

- `CapEff`: 지금 쓸 수 있는(effective) capability 비트.
- `NoNewPrivs: 0`: 실행 중에 권한을 더 얻는 것(setuid 프로그램 등)이 막혀 있지 않다는 뜻. 다음 레슨에서 1로 바꿉니다.
- `Seccomp: 2`: seccomp 필터 모드가 켜져 있다는 뜻(0 꺼짐, 1 엄격 모드, 2 필터 모드). Docker의 기본 seccomp 프로필이 위험한 시스템 호출 수십 개를 막습니다.

16진수를 이름으로 바꿔 봅니다. `capsh`는 alpine에 기본으로 없으므로 `libcap` 패키지를 설치합니다(인터넷 필요).

```bash
docker run --rm alpine:3.20 sh -c 'apk add -q libcap >/dev/null 2>&1; capsh --decode=00000000a80425fb'
```

```text
0x00000000a80425fb=cap_chown,cap_dac_override,cap_fowner,cap_fsetid,cap_kill,cap_setgid,cap_setuid,cap_setpcap,cap_net_bind_service,cap_net_raw,cap_sys_chroot,cap_mknod,cap_audit_write,cap_setfcap
```

Docker가 기본으로 주는 capability는 이 **14개**입니다. Linux의 capability는 40개가 넘으므로, 기본 상태에서도 `cap_sys_admin`(마운트), `cap_sys_time`(시계), `cap_sys_module`(커널 모듈 적재), `cap_net_admin`(네트워크 설정), `cap_sys_ptrace`(다른 프로세스 들여다보기) 같은 위험한 권한은 빠져 있습니다. 반대로 말하면 14개는 **남아 있으므로**, 다음 레슨에서 필요 없는 것을 더 뺍니다.

### `--privileged`: 마스터키를 주는 옵션

같은 명령을 `--privileged`로 실행해 비교합니다.

```bash
docker run --rm --privileged alpine:3.20 grep -E 'CapEff' /proc/self/status
```

```text
CapEff:	000001ffffffffff
```

모든 비트가 켜졌습니다. capability 전부를 받은 것입니다. 막혀 있던 마운트도 됩니다.

```bash
docker run --rm --privileged alpine:3.20 sh -c 'mount -t tmpfs none /mnt && echo mounted'
```

```text
mounted
```

장치 파일(`/dev`)의 개수도 비교합니다.

```bash
docker run --rm alpine:3.20 sh -c 'ls /dev | wc -l'
docker run --rm --privileged alpine:3.20 sh -c 'ls /dev | wc -l'
```

```text
15
153
```

기본 컨테이너는 `/dev/null`, `/dev/zero` 같은 장치 15개만 봅니다. `--privileged`는 호스트(여기서는 WSL2 가상 머신)의 장치 153개를 모두 봅니다. 그중에는 디스크와 루프 장치도 있습니다.

```bash
docker run --rm --privileged alpine:3.20 sh -c 'ls /dev | grep -E "^sd|^loop" | head -5'
```

```text
loop-control
loop0
loop1
loop2
loop3
```

디스크 장치가 보이고 마운트 권한이 있으면, 컨테이너 안에서 **호스트 디스크를 마운트해 아무 파일이나 읽고 쓸 수 있습니다.** 이 위키에서는 실제로 호스트 디스크를 마운트하지 않았습니다. 이렇게 할 수 있다는 것만으로 `--privileged`가 "격리를 끄는 옵션"이라는 것을 알 수 있습니다.

```mermaid
flowchart LR
  subgraph def["기본 컨테이너"]
    d1["capability 14개"]
    d2["/dev 장치 15개"]
    d3["mount 불가"]
  end
  subgraph priv["--privileged 컨테이너"]
    p1["capability 전부"]
    p2["호스트 장치 전부"]
    p3["mount 가능"]
  end
  priv -->|"호스트 디스크 마운트"| host["호스트 파일 시스템"]
```

왼쪽 기본 컨테이너는 capability 14개, 장치 15개만 받고 마운트를 못 합니다. 오른쪽 `--privileged` 컨테이너는 모든 capability와 호스트 장치를 받고 마운트도 할 수 있으므로, 호스트 파일 시스템에 바로 닿을 수 있습니다.

::: danger `--privileged`는 운영에서 쓰지 않습니다
`--privileged`는 Docker 안에서 Docker를 돌리는 것(Docker-in-Docker)이나 하드웨어 장치를 다루는 특수한 경우에만 씁니다. 인터넷 예제에 붙어 있다고 그대로 복사하지 않습니다. 장치 하나가 필요하면 `--device /dev/장치이름`, 권한 하나가 필요하면 `--cap-add SYS_TIME`처럼 **필요한 것만 골라** 줍니다.
:::

### `docker.sock` 마운트: 엔진을 넘겨주는 일

`docker` 명령은 엔진에게 API 요청을 보냅니다. Linux에서는 그 통로가 `/var/run/docker.sock`이라는 유닉스 소켓 파일입니다. 모니터링 도구, CI 에이전트, 리버스 프록시(Traefik 등) 예제에서 이 파일을 컨테이너에 마운트하는 경우를 자주 봅니다.

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock alpine:3.20 sh -c 'apk add -q curl >/dev/null 2>&1; ls -l /var/run/docker.sock; curl -s --unix-socket /var/run/docker.sock http://localhost/version | head -c 120; echo'
```

```text
srw-rw----    1 root     root             0 Nov 27 06:55 /var/run/docker.sock
{"Platform":{"Name":"Docker Desktop 4.27.2 (137060)"},"Components":[{"Name":"Engine","Version":"25.0.3","Details":{"Api
```

컨테이너 안에서 `curl` 하나로 **Docker 엔진 API에 직접 말을 걸었고 응답을 받았습니다.** `/version` 대신 `/containers/create`를 부르면 컨테이너를 새로 만들 수 있습니다. 예를 들어 "호스트의 `/`를 마운트한 `--privileged` 컨테이너를 만들어라"라고 요청하면, 그 컨테이너는 호스트 전체를 손에 넣습니다. 이 위키에서는 실제로 그런 컨테이너를 만들지 않았습니다.

```mermaid
sequenceDiagram
  participant A as 공격자 코드(컨테이너 안)
  participant S as docker.sock
  participant D as Docker 엔진(호스트 root)
  participant H as 호스트
  A->>S: 컨테이너 생성 요청(호스트 / 마운트, privileged)
  S->>D: API 요청 전달
  D->>H: 새 컨테이너 실행(root 권한)
  H-->>A: 호스트 파일 시스템 전체 접근
```

컨테이너 안의 코드가 소켓을 통해 엔진에 요청하면, root로 도는 엔진이 대신 실행해 줍니다. 엔진은 요청이 어디서 왔는지 따지지 않습니다. 그래서 **`docker.sock`에 접근할 수 있다 = 호스트 root**라고 봅니다. 호스트에서 사용자를 `docker` 그룹에 넣는 것도 같은 이유로 root 권한을 주는 것과 같습니다.

꼭 필요하다면 다음을 검토합니다.

- 읽기만 필요하면 `docker.sock`을 직접 주지 말고, 허용한 API만 통과시키는 프록시(socket proxy)를 앞에 둡니다.
- `:ro`로 마운트해도 소켓은 **읽기 전용이 되지 않습니다.** 소켓은 파일 내용이 아니라 통신 통로라서, 읽기 전용 마운트로도 API 요청을 보낼 수 있습니다.
- 그 컨테이너 이미지를 누가 만들었는지, 어떤 API를 부르는지 확인합니다.

### rootless 모드와 사용자 네임스페이스

"엔진이 root로 돈다"는 문제를 줄이는 방법이 두 가지 있습니다.

| 방법 | 무엇을 바꾸나 | 장점 | 제약 |
|---|---|---|---|
| userns-remap | 엔진은 root 그대로, 컨테이너 안의 uid 0을 호스트의 높은 번호 uid(예: 100000)로 바꿔 매핑 | 컨테이너 root가 탈출해도 호스트에서는 권한 없는 사용자 | 볼륨 권한이 복잡해짐, `--privileged` 등 일부 기능과 함께 못 씀 |
| rootless 모드 | **엔진 자체를 일반 사용자로** 실행 | 엔진이 뚫려도 그 사용자 권한까지만 | 1024 미만 포트 바인딩, 일부 네트워크·저장 드라이버, cgroup 제한 등에 제약 |

rootless 모드는 Docker Engine 19.03에서 실험 기능으로 나왔고 20.10부터 정식 기능입니다. Linux 서버에서 `dockerd-rootless-setuptool.sh install`로 설정합니다. Docker Desktop은 엔진을 따로 격리된 가상 머신 안에서 돌리므로 구조가 다르고, 이 위키 환경(Docker Desktop)에서는 rootless 모드와 userns-remap을 설정하지 않았습니다. 자세한 설정과 제약은 Docker 공식 문서의 "Rootless mode" 페이지를 기준으로 확인합니다.

Podman처럼 처음부터 rootless를 기본으로 하는 다른 컨테이너 엔진도 있습니다.

### 보안 설정이 어디에 적용되나

```mermaid
flowchart TD
  host["호스트 · 커널 업데이트"] --> engine["Docker 엔진<br/>rootless · userns-remap · 소켓 접근 제한"]
  engine --> image["이미지<br/>최소 베이스 · 비루트 USER · 시크릿 제외 · 스캔"]
  image --> run["실행 옵션<br/>cap-drop · read-only · no-new-privileges · 메모리 제한"]
  run --> app["앱 코드<br/>입력 검증 · 인증"]
```

보안은 한 곳에서 끝나지 않습니다. 맨 위의 호스트와 엔진은 운영 담당이, 이미지와 실행 옵션은 개발자가, 맨 아래 앱 코드는 다시 개발자가 챙깁니다. 한 겹이 뚫려도 다음 겹이 막도록 여러 겹을 두는 것을 **심층 방어(defense in depth)** 라고 합니다. 이 파트의 나머지 레슨은 가운데 두 칸(이미지, 실행 옵션)을 다룹니다.

## 자주 하는 실수

### 1. "컨테이너니까 안전하다"고 보고 root로 아무거나 실행

```text
uid=0(root) gid=0(root) groups=0(root),...
```

- **원인**: 컨테이너 격리를 가상 머신 수준의 경계로 오해했습니다. 기본 설정에서 컨테이너 root는 호스트 root와 같은 uid 0이고, 커널을 공유합니다.
- **해결**: 이미지에 `USER`를 넣어 비루트로 실행하고([비루트 사용자와 권한 줄이기](./02-non-root)), 엔진과 호스트 커널을 최신으로 유지합니다. 믿을 수 없는 코드를 돌릴 때는 가상 머신이나 샌드박스 런타임을 함께 씁니다.

### 2. 마운트가 안 된다고 `--privileged`를 붙임

```text
mount: permission denied (are you root?)
```

- **원인**: `CAP_SYS_ADMIN`이 없어서 생긴 오류인데, 가장 넓은 옵션으로 해결하려 했습니다.
- **해결**: 먼저 "컨테이너 안에서 정말 마운트를 해야 하는가"를 묻습니다. 대부분은 `docker run -v`, `--tmpfs`, `--mount`로 **바깥에서** 마운트해 주면 됩니다. 정말 필요하면 `--cap-add SYS_ADMIN`처럼 좁게 주고, 그 이유를 주석으로 남깁니다.

### 3. `docker.sock`을 `:ro`로 마운트하면 안전하다고 생각

```bash
docker run -v /var/run/docker.sock:/var/run/docker.sock:ro some-monitoring-tool
```

- **원인**: `:ro`는 파일 내용을 쓰지 못하게 할 뿐, 소켓으로 API 요청을 보내는 것은 막지 못합니다.
- **해결**: 소켓을 주지 않는 방법을 먼저 찾고, 필요하면 허용 API만 통과시키는 소켓 프록시를 둡니다. 그 컨테이너는 "호스트 root를 가진 것"으로 취급해 출처를 확인합니다.

### 4. 시계가 틀렸다고 컨테이너 안에서 `date -s`

```text
date: can't set date: Operation not permitted
```

- **원인**: 컨테이너는 호스트 커널의 시계를 함께 씁니다. 바꾸는 권한(`CAP_SYS_TIME`)은 기본으로 없습니다.
- **해결**: 호스트의 시간 동기화(NTP)를 고칩니다. 시간대(time zone)만 다르면 `TZ=Asia/Seoul` 환경 변수나 `/etc/localtime` 마운트로 바꿉니다. 시간대와 시계 자체는 다른 문제입니다.

## 직접 해 보기

### 문제 1 ⭐ 커널 버전 비교

`alpine:3.20`과 `nginx:1.27-alpine` 두 이미지로 `uname -r`을 실행해 결과를 비교하고, 같은 값이 나오는 이유를 한 문장으로 적어 보세요.

::: details 정답 보기

```bash
docker run --rm alpine:3.20 uname -r
docker run --rm nginx:1.27-alpine uname -r
```

```text
5.15.153.1-microsoft-standard-WSL2
5.15.153.1-microsoft-standard-WSL2
```

두 컨테이너 모두 호스트(여기서는 WSL2 가상 머신)의 커널을 함께 쓰기 때문에 같은 값이 나옵니다. 이미지에는 커널이 들어 있지 않습니다.
:::

### 문제 2 ⭐ 나는 누구인가

`alpine:3.20` 컨테이너 안의 사용자와 `nginx:1.27-alpine` 컨테이너의 메인 프로세스 사용자를 각각 확인해 보세요. 힌트: nginx는 `docker run -d`로 띄운 뒤 `docker exec ... ps`를 씁니다.

::: details 정답 보기

```bash
docker run --rm alpine:3.20 id
docker run -d --name dw-f-ngx nginx:1.27-alpine
docker exec dw-f-ngx ps -o user,pid,args
docker rm -f dw-f-ngx
```

alpine은 `uid=0(root)`입니다. nginx는 마스터 프로세스(PID 1)가 root로, 요청을 처리하는 워커 프로세스가 `nginx` 사용자로 돕니다. 공식 nginx 이미지는 80번 포트를 열고 설정을 읽기 위해 마스터를 root로 시작합니다. 비루트로만 돌리고 싶으면 `nginxinc/nginx-unprivileged` 같은 별도 이미지를 씁니다.
:::

::: danger
`docker rm -f`는 실행 중인 컨테이너를 바로 지웁니다. 이름이 `dw-f-`로 시작하는 내 실습 컨테이너인지 확인하고 씁니다.
:::

### 문제 3 ⭐⭐ capability 하나만 더 주기

기본 컨테이너에서 `date -s "2030-01-01"`이 실패하는 것을 확인했습니다. `--privileged` 없이, 필요한 capability 하나만 더해서 이 명령이 성공하게 하려면 어떤 옵션을 붙여야 할까요? 실제로 실행하지는 말고 답만 적어 보세요(실행하면 Docker Desktop 가상 머신 전체의 시계가 바뀝니다).

::: details 정답 보기

`--cap-add SYS_TIME`입니다. Docker 옵션에서는 `CAP_` 접두사를 빼고 씁니다.

```bash
# 실행하지 않습니다: 호스트(가상 머신) 시계가 실제로 바뀝니다
docker run --rm --cap-add SYS_TIME alpine:3.20 date -s "2030-01-01"
```

시계는 커널 하나에 하나뿐이므로 이 명령이 성공하면 **모든 컨테이너와 호스트의 시계가** 바뀝니다. capability 하나도 이만큼 영향이 큽니다.
:::

### 문제 4 ⭐⭐ privileged 비교표 만들기

기본 컨테이너와 `--privileged` 컨테이너에서 다음 세 가지를 확인해 표로 정리해 보세요: `CapEff` 값, `/dev` 장치 개수, `mount -t tmpfs none /mnt` 성공 여부.

::: details 정답 보기

```bash
docker run --rm alpine:3.20 sh -c 'grep CapEff /proc/self/status; ls /dev | wc -l; mount -t tmpfs none /mnt && echo mounted'
docker run --rm --privileged alpine:3.20 sh -c 'grep CapEff /proc/self/status; ls /dev | wc -l; mount -t tmpfs none /mnt && echo mounted'
```

| 항목 | 기본 | `--privileged` |
|---|---|---|
| CapEff | `00000000a80425fb` (14개) | `000001ffffffffff` (전부) |
| `/dev` 개수 | 15 | 153 (이 위키 환경) |
| mount | `permission denied` | `mounted` |

장치 개수는 호스트에 따라 다릅니다.
:::

### 문제 5 ⭐⭐⭐ docker.sock 위험 설명하기

팀 동료가 "로그 수집 컨테이너가 다른 컨테이너 이름을 알아야 해서 `-v /var/run/docker.sock:/var/run/docker.sock:ro`를 붙였는데, 읽기 전용이니 괜찮죠?"라고 묻습니다. 무엇이 문제인지, 대안은 무엇인지 3~4문장으로 답해 보세요.

::: details 정답 보기

`:ro`는 소켓 파일의 내용을 쓰지 못하게 할 뿐, 소켓을 통해 엔진 API를 부르는 것은 막지 못합니다. 그 컨테이너는 컨테이너 생성·삭제를 포함해 엔진에 무엇이든 요청할 수 있고, 엔진은 호스트 root로 돌기 때문에 사실상 호스트 root를 가진 것과 같습니다. 대안으로 컨테이너 목록 조회처럼 필요한 API만 통과시키는 소켓 프록시를 앞에 두거나, 로그 드라이버(Part 6)로 엔진이 직접 로그를 내보내게 해 소켓 마운트 자체를 없앱니다. 어쩔 수 없이 쓸 때는 이미지 출처와 버전을 고정하고 그 컨테이너를 "호스트 root 권한"으로 취급해 관리합니다.
:::

## 확인 퀴즈

1. 컨테이너 안에서 `uname -r`의 결과는 어디의 커널 버전인가요?
2. Docker가 기본으로 컨테이너에 주는 capability는 몇 개이고, `CAP_SYS_ADMIN`은 그중에 들어 있나요?
3. `--privileged`가 풀어 주는 것 세 가지를 말해 보세요.
4. "`docker.sock`에 접근할 수 있으면 호스트 root와 같다"는 말의 이유는?
5. rootless 모드와 userns-remap의 가장 큰 차이는?

::: details 정답 보기

1. 호스트의 커널입니다(Docker Desktop이면 그 Linux 가상 머신의 커널). 이미지에는 커널이 없습니다.
2. 14개이고, `CAP_SYS_ADMIN`은 들어 있지 않습니다. 그래서 컨테이너 안에서 `mount`가 실패합니다.
3. 모든 capability, 호스트의 모든 장치(`/dev`), 그리고 마운트 같은 관리 작업입니다. 공식 문서 기준으로 seccomp·AppArmor 같은 추가 제한도 풀립니다(Docker Desktop 환경에서는 `/proc/self/status`의 Seccomp 값이 그대로 2로 보였습니다. 가상 머신 구성 때문으로 보이며, 이 차이는 확인하지 못했습니다).
4. 엔진은 호스트에서 root로 돌고 요청한 쪽을 가리지 않으므로, 소켓으로 "호스트 `/`를 마운트한 컨테이너를 만들어라" 같은 요청을 보내면 호스트 전체에 접근할 수 있기 때문입니다.
5. userns-remap은 엔진은 root로 두고 컨테이너의 uid만 바꿔 매핑합니다. rootless 모드는 엔진 자체를 일반 사용자로 실행합니다.
:::

## 정리

- 컨테이너는 네임스페이스·cgroup·capability·seccomp로 격리된 **프로세스**이고, 모든 컨테이너가 호스트 커널 하나를 함께 씁니다.
- 기본 설정에서 컨테이너 안의 root는 호스트와 같은 uid 0입니다. capability 14개로 줄여 놓았을 뿐입니다.
- `--privileged`는 모든 capability와 호스트 장치를 넘겨 격리를 사실상 끕니다. 필요한 권한만 `--cap-add`, `--device`로 줍니다.
- `docker.sock` 마운트는 `:ro`라도 엔진 API를 통째로 넘기는 것이므로 호스트 root와 같습니다.
- rootless 모드·userns-remap은 엔진 쪽에서 피해 범위를 줄이고, 호스트·엔진 업데이트가 첫 번째 방어선입니다.

## 다음 단계

[비루트 사용자와 권한 줄이기](./02-non-root)에서 `USER`, `--user`, `--cap-drop ALL`, `--read-only`로 이 레슨에서 본 기본 권한을 실제로 줄여 봅니다.
