# Docker 마스터 위키

Docker를 전혀 모르는 사람이 실무 수준(이미지 제작·개발 환경 구성·배포·운영·장애 대응)까지 익히도록 만든 한국어 학습 위키입니다. [VitePress](https://vitepress.dev/)로 만들었고, 도식은 [Mermaid](https://mermaid.js.org/)로 그립니다.

- 사이트: https://hong-coding.github.io/docker-wiki/
- 기준 버전: Docker Engine 25.0 · Docker Compose v2.24 · Buildx 0.12 (Docker Desktop, Windows 11 + WSL2). 버전에 따라 달라지는 기능은 본문에 지원 버전을 표시합니다.

## 구성

| 경로 | 내용 |
|---|---|
| `docs/guide/` | 학습 로드맵, 전체 목차, 공부하는 법, 진도 체크리스트, 문서 작성 규칙 |
| `docs/part0-start/` ~ `docs/part10-master/` | 파트별 레슨 (입문 → 마스터) |
| `docs/appendix/` | 명령어 치트시트, Dockerfile·Compose 레퍼런스, 용어 사전, FAQ, 참고 자료 |
| `docs/.vitepress/curriculum.mts` | **커리큘럼 단일 정의.** 사이드바·목차·파트 소개 표·진도 체크리스트가 모두 여기서 만들어집니다 |
| `docs/.vitepress/theme/` | 테마 확장과 컴포넌트(LessonMeta, CurriculumToc, PartLessons, ProgressChecklist, Mermaid) |
| `scripts/fix-frontmatter.mjs` | frontmatter `title`의 콜론 등을 따옴표로 감싸 주는 스크립트 |

| 파트 | 주제 |
|---|---|
| Part 0 | 시작하기: 컨테이너가 필요한 이유, VM과 차이, Docker 구성, 설치, hello-world |
| Part 1 | 이미지와 컨테이너: 수명 주기, logs·exec·inspect, 포트·환경 변수, 재시작 정책, 태그·다이제스트 |
| Part 2 | Dockerfile: 명령어, CMD·ENTRYPOINT, 레이어와 캐시, 멀티 스테이지, BuildKit |
| Part 3 | 데이터: 볼륨, 바인드 마운트, tmpfs, 백업·복원 |
| Part 4 | 네트워크: bridge·host·none, 사용자 정의 네트워크와 DNS, 컨테이너 간 통신 |
| Part 5 | Docker Compose: 명령, 네트워크·볼륨, depends_on·healthcheck, .env·profiles, 개발 환경 실습 |
| Part 6 | 운영: 로그, 리소스 제한, 헬스 체크, 정리와 디스크, 모니터링 |
| Part 7 | 보안: 격리의 한계, 비루트, 시크릿, 최소 이미지와 취약점 스캔 |
| Part 8 | 실전: Node.js·Spring Boot 컨테이너화, nginx 리버스 프록시, GitHub Actions, 레지스트리 배포 |
| Part 9 | 확장: 오케스트레이션, Swarm, Kubernetes로 넘어가는 다리 |
| Part 10 | 마스터: 트러블슈팅, WSL2·빌드 문제, 오류 메시지 사전, 자가 진단, 다음 단계 |

레슨을 추가·이동할 때는 마크다운 파일을 만들고 `curriculum.mts`에 한 줄을 추가합니다. 작성 규칙은 `docs/guide/writing-guide.md`에 있습니다.

## 로컬에서 실행

Node.js 20 이상이 필요합니다(Node 24에서 확인).

```bash
npm ci
npm run dev          # http://localhost:5185
```

## 빌드

```bash
npm run fix:frontmatter   # title의 콜론 등 YAML 특수문자를 따옴표로 감쌉니다
npm run build             # 결과: docs/.vitepress/dist
npm run preview           # 빌드 결과 미리 보기 (http://localhost:5185)
```

하위 경로(예: GitHub Pages의 `/docker-wiki/`)에 올릴 때는 `WIKI_BASE` 환경 변수로 base를 지정합니다.

```bash
WIKI_BASE=/docker-wiki/ npm run build
```

## Docker로 상시 띄우기

멀티 스테이지 빌드로 위키를 빌드한 뒤 nginx로 정적 파일을 서비스합니다.

```bash
docker compose up -d --build   # http://localhost:8095
docker compose down
```

## GitHub Pages 배포

`main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 빌드해 GitHub Pages에 배포합니다. 저장소 설정의 Pages 소스는 **GitHub Actions**여야 합니다. 수동 실행은 다음과 같습니다.

```bash
gh workflow run deploy.yml
```

## Mermaid 도식

펜스 언어를 `mermaid`로 쓰면 됩니다. `config.mts`의 markdown-it 설정이 펜스를 `<Mermaid>` 컴포넌트로 바꾸고, 컴포넌트가 브라우저에서만 mermaid를 불러와 그립니다(SSR 빌드 중에는 원문을 출력). 다크 모드로 바꾸면 다시 그립니다. 라벨은 큰따옴표로 감싸는 등 작성 규칙은 `docs/guide/writing-guide.md`를 봅니다.

## 실습할 때 주의

- 실습 자원 이름에는 `dw-` 접두사를 붙이고, 끝나면 그 이름만 골라 지웁니다. `docker system prune`·`docker volume prune` 같은 전체 정리 명령은 다른 프로젝트의 컨테이너·데이터까지 지울 수 있으니 무엇이 지워지는지 확인한 뒤에만 씁니다.
- 예제의 비밀번호(`example-only-password` 등)는 예시 값입니다. 실제 비밀번호·토큰은 Dockerfile·compose.yaml·저장소에 하드코딩하지 말고 환경 변수 파일(git 제외)이나 시크릿으로 넘기세요.
- Docker Desktop을 회사에서 쓸 때의 라이선스 조건은 이 위키가 판단할 수 없으므로 담당 부서에 확인하세요.
