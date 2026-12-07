// 학습 커리큘럼 단일 정의 파일
// 사이드바·목차·파트 소개 표·진도 체크리스트가 모두 이 파일을 기준으로 만들어지므로, 문서를 추가·이동할 때는 여기만 고칩니다.

export interface Lesson {
  /** 파일 이름(확장자 제외). 예: '01-why-containers' */
  slug: string
  title: string
  /** 예상 학습 시간(분) */
  minutes: number
}

export interface Part {
  /** 폴더 이름. 예: 'part0-start' */
  dir: string
  no: number
  title: string
  /** 이 파트를 마치면 할 수 있게 되는 것 */
  goal: string
  level: '입문' | '초급' | '중급' | '고급' | '실전' | '마스터'
  lessons: Lesson[]
}

export const curriculum: Part[] = [
  {
    dir: 'part0-start',
    no: 0,
    title: '시작하기',
    goal: '컨테이너가 왜 필요한지, 가상 머신과 무엇이 다른지 설명하고, Docker를 설치해 첫 컨테이너를 실행한다.',
    level: '입문',
    lessons: [
      { slug: '01-why-containers', title: '컨테이너가 왜 필요한가: "내 PC에서는 되는데"', minutes: 30 },
      { slug: '02-vm-vs-container', title: '가상 머신과 컨테이너의 차이', minutes: 30 },
      { slug: '03-docker-architecture', title: 'Docker 구성: 엔진 · CLI · Desktop · 레지스트리', minutes: 35 },
      { slug: '04-install', title: '설치하기: Windows(WSL2) · macOS · Linux', minutes: 45 },
      { slug: '05-hello-world', title: '첫 컨테이너: docker run hello-world 해부', minutes: 30 },
    ],
  },
  {
    dir: 'part1-container',
    no: 1,
    title: '이미지와 컨테이너',
    goal: '이미지를 받아 컨테이너를 실행·관찰·중지·삭제하고, 포트·환경 변수·재시작 정책을 다루며, 태그와 다이제스트로 이미지를 정확히 가리킨다.',
    level: '입문',
    lessons: [
      { slug: '01-image-and-container', title: '이미지와 컨테이너: 붕어빵 틀과 붕어빵', minutes: 30 },
      { slug: '02-lifecycle', title: '컨테이너 수명 주기: run · ps · stop · start · rm', minutes: 45 },
      { slug: '03-logs-exec-inspect', title: '들여다보기: logs · exec · inspect · stats', minutes: 45 },
      { slug: '04-ports-env', title: '포트 매핑과 환경 변수', minutes: 45 },
      { slug: '05-restart-policy', title: '재시작 정책과 자동 실행', minutes: 30 },
      { slug: '06-tags-registry', title: '이미지 태그 · 다이제스트 · 레지스트리(Docker Hub)', minutes: 45 },
    ],
  },
  {
    dir: 'part2-dockerfile',
    no: 2,
    title: 'Dockerfile로 이미지 만들기',
    goal: 'Dockerfile 명령어로 직접 이미지를 만들고, 레이어 캐시를 살리는 순서로 쓰며, 멀티 스테이지 빌드로 작고 빠른 이미지를 만든다.',
    level: '초급',
    lessons: [
      { slug: '01-first-dockerfile', title: '첫 Dockerfile: FROM · RUN · COPY · CMD', minutes: 45 },
      { slug: '02-instructions', title: '명령어 자세히: WORKDIR · ENV · ARG · ADD · EXPOSE · USER', minutes: 50 },
      { slug: '03-cmd-entrypoint', title: 'CMD와 ENTRYPOINT: 셸 형식과 exec 형식', minutes: 45 },
      { slug: '04-layers-cache', title: '레이어와 빌드 캐시, .dockerignore', minutes: 50 },
      { slug: '05-multi-stage', title: '멀티 스테이지 빌드와 이미지 크기 줄이기', minutes: 50 },
      { slug: '06-buildkit', title: 'BuildKit과 buildx: 캐시 마운트 · 시크릿 · 멀티 플랫폼', minutes: 50 },
    ],
  },
  {
    dir: 'part3-data',
    no: 3,
    title: '데이터 다루기',
    goal: '컨테이너를 지워도 남는 데이터를 볼륨·바인드 마운트로 관리하고, tmpfs를 구분해 쓰며, 볼륨을 백업·복원한다.',
    level: '초급',
    lessons: [
      { slug: '01-container-storage', title: '컨테이너 안의 데이터는 왜 사라지나', minutes: 30 },
      { slug: '02-volumes', title: '볼륨: 만들기 · 붙이기 · 살펴보기', minutes: 45 },
      { slug: '03-bind-mount-tmpfs', title: '바인드 마운트와 tmpfs', minutes: 45 },
      { slug: '04-backup-restore', title: '볼륨 백업과 복원', minutes: 40 },
    ],
  },
  {
    dir: 'part4-network',
    no: 4,
    title: '네트워크',
    goal: 'bridge·host·none 네트워크의 차이를 설명하고, 사용자 정의 네트워크에서 컨테이너 이름으로 서로 통신하게 만든다.',
    level: '중급',
    lessons: [
      { slug: '01-network-basics', title: '컨테이너 네트워크 기초: IP · 포트 · NAT', minutes: 40 },
      { slug: '02-network-drivers', title: '네트워크 드라이버: bridge · host · none', minutes: 40 },
      { slug: '03-user-defined-network', title: '사용자 정의 네트워크와 내장 DNS', minutes: 45 },
      { slug: '04-container-communication', title: '컨테이너 간 통신 실습: 웹 + DB', minutes: 45 },
    ],
  },
  {
    dir: 'part5-compose',
    no: 5,
    title: 'Docker Compose',
    goal: '여러 컨테이너로 이루어진 개발 환경을 compose.yaml 하나로 정의해 한 번에 올리고 내리며, 헬스 체크·프로필·환경 파일로 다듬는다.',
    level: '중급',
    lessons: [
      { slug: '01-why-compose', title: 'Compose가 왜 필요한가와 compose.yaml 구조', minutes: 35 },
      { slug: '02-compose-commands', title: 'Compose 명령: up · down · ps · logs · exec · build', minutes: 45 },
      { slug: '03-networks-volumes', title: 'Compose의 네트워크와 볼륨', minutes: 40 },
      { slug: '04-depends-healthcheck', title: 'depends_on과 healthcheck: 시작 순서 제대로 맞추기', minutes: 45 },
      { slug: '05-env-profiles', title: '환경 변수 · .env 파일 · profiles · override', minutes: 45 },
      { slug: '06-dev-environment', title: '실습: 웹 + DB + 관리 도구 개발 환경 만들기', minutes: 60 },
    ],
  },
  {
    dir: 'part6-operations',
    no: 6,
    title: '운영',
    goal: '로그 드라이버와 로그 회전을 설정하고, 메모리·CPU를 제한하며, 헬스 체크로 상태를 감시하고, 디스크를 안전하게 정리한다.',
    level: '고급',
    lessons: [
      { slug: '01-logging', title: '로그 드라이버와 로그 회전', minutes: 40 },
      { slug: '02-resource-limits', title: '리소스 제한: 메모리 · CPU · OOM', minutes: 45 },
      { slug: '03-healthcheck', title: '헬스 체크로 상태 감시하기', minutes: 35 },
      { slug: '04-cleanup-disk', title: '정리와 디스크 관리: df · prune', minutes: 40 },
      { slug: '05-monitoring', title: '모니터링: stats · events · 메트릭 수집 맛보기', minutes: 35 },
    ],
  },
  {
    dir: 'part7-security',
    no: 7,
    title: '보안',
    goal: '비루트 사용자로 실행하고, 시크릿을 이미지에 넣지 않으며, 최소 이미지와 취약점 스캔으로 공격 면적을 줄인다.',
    level: '고급',
    lessons: [
      { slug: '01-security-basics', title: '컨테이너 보안의 기본: 격리의 한계', minutes: 35 },
      { slug: '02-non-root', title: '비루트 사용자와 권한 줄이기', minutes: 45 },
      { slug: '03-secrets', title: '시크릿 관리: 이미지에 넣지 않기', minutes: 45 },
      { slug: '04-image-scanning', title: '최소 이미지와 취약점 스캔', minutes: 45 },
    ],
  },
  {
    dir: 'part8-practice',
    no: 8,
    title: '실전',
    goal: 'Node.js와 Spring Boot 앱을 컨테이너로 만들고, nginx 리버스 프록시를 앞에 두며, GitHub Actions로 이미지를 빌드해 레지스트리에 배포한다.',
    level: '실전',
    lessons: [
      { slug: '01-node-app', title: 'Node.js 앱 컨테이너화', minutes: 60 },
      { slug: '02-spring-boot-app', title: 'Spring Boot(Java) 앱 컨테이너화', minutes: 60 },
      { slug: '03-nginx-reverse-proxy', title: 'nginx 리버스 프록시 앞에 두기', minutes: 50 },
      { slug: '04-github-actions', title: 'GitHub Actions로 이미지 빌드 · 푸시', minutes: 55 },
      { slug: '05-registry-deploy', title: '레지스트리와 서버 배포 흐름', minutes: 50 },
    ],
  },
  {
    dir: 'part9-orchestration',
    no: 9,
    title: '확장: 오케스트레이션',
    goal: '여러 서버에 컨테이너를 나눠 띄울 때 필요한 것이 무엇인지 설명하고, Swarm을 맛보며 Kubernetes로 넘어갈 다리를 놓는다.',
    level: '실전',
    lessons: [
      { slug: '01-why-orchestration', title: '오케스트레이션이 왜 필요한가', minutes: 30 },
      { slug: '02-swarm', title: 'Docker Swarm 맛보기', minutes: 45 },
      { slug: '03-to-kubernetes', title: 'Kubernetes로 넘어가는 다리', minutes: 45 },
    ],
  },
  {
    dir: 'part10-master',
    no: 10,
    title: '마스터 과정',
    goal: '포트 충돌·권한·WSL2 메모리·빌드 캐시 같은 장애를 스스로 진단해 고치고, 오류 메시지를 읽어 원인을 찾으며, 다음 공부 길을 고른다.',
    level: '마스터',
    lessons: [
      { slug: '01-troubleshooting', title: '트러블슈팅: 포트 충돌 · 권한 · 컨테이너가 바로 죽을 때', minutes: 60 },
      { slug: '02-wsl2-build-issues', title: 'Windows · WSL2와 빌드 문제 해결', minutes: 50 },
      { slug: '03-error-dictionary', title: '자주 만나는 오류 메시지 사전', minutes: 60 },
      { slug: '04-self-assessment', title: '단계별 자가 진단', minutes: 60 },
      { slug: '05-next-steps', title: '다음 단계', minutes: 20 },
    ],
  },
  {
    dir: 'appendix',
    no: 11,
    title: '부록',
    goal: '명령어와 문법, 용어를 빠르게 찾아본다.',
    level: '입문',
    lessons: [
      { slug: '01-cli-cheatsheet', title: '명령어 치트시트', minutes: 0 },
      { slug: '02-dockerfile-compose-reference', title: 'Dockerfile · Compose 레퍼런스 요약', minutes: 0 },
      { slug: '03-glossary', title: '용어 사전', minutes: 0 },
      { slug: '04-faq', title: '자주 묻는 질문', minutes: 0 },
      { slug: '05-references', title: '참고 자료', minutes: 0 },
    ],
  },
]
