import { defineConfig, type DefaultTheme } from 'vitepress'
import { curriculum } from './curriculum.mts'

// GitHub Pages(프로젝트 페이지)에 올릴 때는 /저장소이름/ 아래에서 서비스되므로 base를 환경 변수로 받습니다.
const base = process.env.WIKI_BASE ?? '/'

// 커리큘럼 정의에서 사이드바를 만들어, 문서 목록을 한 곳(curriculum.mts)에서만 관리합니다.
const curriculumSidebar: DefaultTheme.SidebarItem[] = curriculum.map((part) => ({
  text: part.dir === 'appendix' ? part.title : `Part ${part.no}. ${part.title}`,
  collapsed: part.no > 1,
  items: [
    { text: '📌 파트 소개', link: `/${part.dir}/` },
    ...part.lessons.map((lesson, i) => ({
      text: `${part.dir === 'appendix' ? '' : `${part.no}-${i + 1}. `}${lesson.title}`,
      link: `/${part.dir}/${lesson.slug}`,
    })),
  ],
}))

export default defineConfig({
  lang: 'ko-KR',
  title: 'Docker 마스터 위키',
  description: 'Docker를 처음부터 실무 수준까지 마스터하는 학습 위키',
  base,
  cleanUrls: true,
  lastUpdated: true,
  head: [['link', { rel: 'icon', href: `${base}favicon.svg` }]],
  markdown: {
    lineNumbers: true,
    // ```mermaid 펜스를 Mermaid 컴포넌트로 바꿉니다. 원문은 encodeURIComponent로 인코딩해
    // 속성에 넣으므로 꺾쇠·중괄호가 있어도 Vue 템플릿으로 해석되지 않습니다.
    config: (md) => {
      const fence = md.renderer.rules.fence!
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx]
        if (token.info.trim() === 'mermaid') {
          return `<Mermaid code="${encodeURIComponent(token.content)}" />\n`
        }
        return fence(tokens, idx, options, env, self)
      }
    },
  },
  // 로컬 검색 인덱스가 한 청크에 들어가 500kB를 넘을 수 있으므로 경고 기준만 올립니다.
  vite: {
    build: { chunkSizeWarningLimit: 4000 },
    // mermaid는 의존성이 많아 개발 서버에서 미리 묶어 두면 첫 로딩이 빨라집니다.
    optimizeDeps: { include: ['mermaid'] },
  },
  themeConfig: {
    logo: '/favicon.svg',
    nav: [
      { text: '학습 가이드', link: '/guide/roadmap' },
      { text: '전체 목차', link: '/guide/toc' },
      { text: '명령어 치트시트', link: '/appendix/01-cli-cheatsheet' },
      { text: '용어 사전', link: '/appendix/03-glossary' },
    ],
    sidebar: [
      {
        text: '학습 가이드',
        items: [
          { text: '학습 로드맵', link: '/guide/roadmap' },
          { text: '전체 목차', link: '/guide/toc' },
          { text: '이 위키로 공부하는 법', link: '/guide/how-to-study' },
          { text: '진도 체크리스트', link: '/guide/checklist' },
          { text: '문서 작성 규칙', link: '/guide/writing-guide' },
        ],
      },
      ...curriculumSidebar,
    ],
    outline: { level: [2, 3], label: '이 페이지 목차' },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '검색', buttonAriaLabel: '검색' },
          modal: {
            noResultsText: '결과가 없습니다',
            resetButtonTitle: '지우기',
            footer: { selectText: '선택', navigateText: '이동', closeText: '닫기' },
          },
        },
      },
    },
    docFooter: { prev: '이전 레슨', next: '다음 레슨' },
    lastUpdated: { text: '마지막 수정' },
    darkModeSwitchLabel: '다크 모드',
    sidebarMenuLabel: '메뉴',
    returnToTopLabel: '맨 위로',
    editLink: {
      pattern: 'https://github.com/Hong-coding/docker-wiki/edit/main/docs/:path',
      text: 'GitHub에서 이 페이지 고치기',
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/Hong-coding/docker-wiki' }],
    footer: { message: 'Docker Engine 25 · Compose v2 기준 (버전 차이는 본문에 표시)', copyright: 'Docker 마스터 위키' },
  },
})
