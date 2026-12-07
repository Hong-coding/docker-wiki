---
title: 문서 작성 규칙
---

# 문서 작성 규칙

이 위키의 모든 레슨은 같은 뼈대를 따릅니다. 새 문서를 쓰거나 고칠 때 이 규칙을 지켜 주세요.

## 독자

- **Docker라는 이름만 들어 본 사람**이 기준입니다. 터미널(명령 프롬프트)을 열어 명령을 한 줄 쳐 본 적이 있으면 충분합니다.
- 처음 나오는 용어는 그 자리에서 풀어 씁니다. 예: "이미지(image, 컨테이너를 만들기 위한 읽기 전용 설계도)"
- "당연히", "간단히", "쉽게" 같은 말은 쓰지 않습니다.
- 예시 이름은 가상의 이름을 씁니다. 예: "한빛 카페", "한빛 마켓", "바다 서점"

## 레슨 뼈대

```md
---
title: 레슨 제목
---

# 레슨 제목

<LessonMeta level="입문" :minutes="40" prev="이전 레슨에서 배운 것 한 줄" />

## 이번에 배울 것
## 먼저 알아 둘 것
## 비유로 이해하기
## 개념 설명
## 자주 하는 실수
## 직접 해 보기
## 확인 퀴즈
## 정리
## 다음 단계
```

- 개념 설명은 소제목(###)으로 잘게 나누고, **명령 → 실제 출력 → 해설** 순서를 지킵니다.
- 자주 하는 실수는 "실제 오류 메시지 → 원인 → 해결" 3개 이상.
- 직접 해 보기는 4~6문제, 난이도 ⭐ / ⭐⭐ / ⭐⭐⭐, 각 문제 아래 `::: details 정답 보기`로 정답을 접어 둡니다.
- 확인 퀴즈 3~5문항(정답은 `::: details`로 접기), 정리 3~7줄.

## 코드 블록 규칙

- 터미널 명령은 셸에 따라 블록 언어를 나눕니다.
  - Windows PowerShell은 `powershell`, macOS·Linux·WSL·Git Bash는 `bash` 블록에 씁니다.
  - 두 셸에서 똑같이 동작하는 명령은 `bash` 블록 하나만 씁니다(예: `docker ps`).
  - 줄 바꿈 이어 쓰기(bash `\`, PowerShell 백틱), 현재 폴더(bash `$(pwd)`, PowerShell `${PWD}`), 환경 변수(`$HOME` / `$env:USERPROFILE`)처럼 **다른 부분이 있으면 두 블록을 모두** 씁니다. VitePress의 코드 그룹으로 탭을 만들어 보여 줍니다.

````md
::: code-group

```bash [bash]
docker run --rm -v "$(pwd)":/work alpine ls /work
```

```powershell [PowerShell]
docker run --rm -v "${PWD}:/work" alpine ls /work
```

:::
````

- 명령의 출력은 바로 아래 `text` 블록에 씁니다. 길면 `...`로 줄이고, 줄였다고 본문에 적습니다.
- 파일은 내용에 맞는 언어를 씁니다: `dockerfile`(Dockerfile), `yaml`(compose.yaml, GitHub Actions), `nginx`(nginx 설정), `js`·`ts`·`java`(앱 코드), `ini`(.env 파일).
- 파일 블록에는 VitePress 문법으로 제목을 붙입니다. 예: 펜스 첫 줄을 `dockerfile [Dockerfile]`처럼 씁니다.

## Mermaid 도식 규칙

구조·흐름·배치는 그림 대신 [Mermaid](https://mermaid.js.org/) 코드로 그립니다. 펜스 언어를 `mermaid`로 적으면 이 위키의 테마가 브라우저에서 그림으로 바꿔 그리고, 다크 모드로 바꾸면 다시 그립니다.

````md
```mermaid
flowchart LR
  df["Dockerfile"] -->|"docker build"| img["이미지"]
  img -->|"docker run"| ctr["컨테이너"]
```
````

1. **노드 이름(라벨)은 큰따옴표로 감쌉니다.** 한글, 공백, 괄호, 점, 슬래시, `_`, `:` 가 들어가면 따옴표 없이는 문법 오류가 납니다. 예: `img["nginx:1.27-alpine"]`
2. **노드 ID는 영문·숫자로 짧게** 짓고(`img`, `c1`, `net`), 한글은 라벨에만 씁니다.
3. 화살표 라벨도 `-->|"라벨"|` 처럼 따옴표로 감쌉니다.
   - **예외: `sequenceDiagram`에서는 따옴표를 쓰지 않습니다.** participant 별칭(`participant C as 클라이언트`)과 메시지(`C->>D: 이미지 요청`)에 따옴표를 넣으면 따옴표가 화면에 그대로 보입니다. 메시지에 `;`·`#`·`:`를 더 넣지 않도록 주의합니다.
4. 큰따옴표 자체가 필요하면 `#quot;`로 씁니다. 꺾쇠는 `#lt;`, `#gt;`로 씁니다.
5. 색을 직접 지정하지 않습니다(`style`, `classDef` 금지). 라이트·다크 테마가 자동으로 색을 맞춥니다.
6. 한 도식에 노드는 15개 안쪽으로 둡니다. 더 많으면 도식을 둘로 나눕니다.
7. 주로 쓰는 종류: 흐름은 `flowchart LR`/`TD`, 요청 순서는 `sequenceDiagram`, 컨테이너 상태 변화는 `stateDiagram-v2`, 호스트 안의 네트워크·컨테이너 배치는 `flowchart` + `subgraph`.
8. 도식 바로 아래에 도식이 말하는 내용을 글로 한 번 더 씁니다. 검색과 화면 낭독기는 그림을 읽지 못합니다.

## 마크다운 작성 시 주의 (VitePress 빌드 오류 방지)

1. **본문에서 꺾쇠(`<`, `>`)가 들어간 표현은 반드시 인라인 코드로 감쌉니다.** 맨글자로 쓰면 HTML 태그로 해석됩니다. 예: `<이미지 이름>`
2. **이중 중괄호는 펜스 코드 블록 안에만 씁니다.** 인라인 코드 안에 써도 빌드가 깨지거나 조용히 계산되어 사라집니다. `docker inspect --format`, `docker ps --format`의 Go 템플릿, GitHub Actions의 표현식에 특히 주의합니다. 본문에서 가리킬 때는 "중괄호 두 쌍으로 감싼 템플릿"처럼 말로 씁니다.
3. 표 셀 안의 `|`(파이프)는 `\|`로 씁니다. 인라인 코드 안이어도 마찬가지입니다(예: `docker ps \| grep web`).
4. 강조 박스는 `::: tip`, `::: warning`, `::: danger`, `::: info`. 되돌릴 수 없는 명령(`docker rm -f`, `docker volume rm`, `docker system prune`, `docker compose down -v`, `docker image prune -a`)에는 반드시 `::: danger`를 붙입니다.
5. frontmatter `title`에 콜론(`:`)이 있으면 작은따옴표로 감쌉니다(`npm run fix:frontmatter`가 자동으로 고칩니다).
6. 내부 링크는 상대 경로, `.md` 생략. 없는 페이지로 링크하면 빌드가 실패합니다.

## 출력 · 보안 규칙

- 명령은 **실제로 실행해 본 것만** 쓰고, 출력은 실제 출력을 옮깁니다. 컨테이너 ID, 이미지 ID, 다이제스트, 생성 시각, 무작위 컨테이너 이름(`happy_turing` 같은 것)은 실행할 때마다 달라진다고 알려 줍니다.
- 기준 버전은 **Docker Engine 25.0 · Docker Compose v2.24 · Buildx 0.12 (Docker Desktop, Windows 11 + WSL2)** 입니다. 버전에 따라 달라지는 기능은 "Engine 23.0부터 BuildKit 기본", "Compose v2부터 `docker compose`"처럼 지원 버전을 밝힙니다.
- 비밀번호·토큰은 예시 값(`example-only-password`, `<토큰>`)으로 쓰고, **Dockerfile이나 compose.yaml에 하드코딩하지 말고 환경 변수 파일·시크릿으로 넘기라는** 안내를 붙입니다. `.env` 파일은 git에 올리지 않습니다.
- 실제 IP·사용자 이름·컴퓨터 이름·회사·고객사 이름은 쓰지 않습니다. 호스트는 `localhost`, `server01`, `192.168.0.10` 같은 예시로 쓰고, 경로는 `C:\docker-practice`, `~/docker-practice`처럼 씁니다. `docker info`·`docker inspect` 출력에 나오는 호스트 이름·ID·경로는 가립니다.
