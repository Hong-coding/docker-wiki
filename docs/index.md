---
layout: home

hero:
  name: Docker 마스터 위키
  text: 컨테이너를 처음부터 실무까지
  tagline: Docker라는 이름만 들어 봤어도 괜찮습니다. 컨테이너가 왜 필요한지부터 이미지·컨테이너, Dockerfile, 볼륨과 네트워크, Docker Compose, 운영과 보안, 실제 앱 컨테이너화와 CI/CD, 오케스트레이션, 트러블슈팅까지 순서대로 따라오면 실무에서 직접 만들고 운영할 수 있게 됩니다.
  image:
    src: /favicon.svg
    alt: Docker
  actions:
    - theme: brand
      text: 처음이라면 여기서 시작
      link: /guide/roadmap
    - theme: alt
      text: 전체 목차
      link: /guide/toc
    - theme: alt
      text: 명령어 치트시트
      link: /appendix/01-cli-cheatsheet

features:
  - icon: 🌱
    title: 완전 처음부터
    details: '"내 PC에서는 되는데"가 왜 생기는지, 가상 머신과 무엇이 다른지부터 시작합니다. 처음 나오는 용어는 그 자리에서 풀어 설명합니다.'
  - icon: 🧪
    title: 실제 명령과 출력
    details: 모든 명령은 Docker Engine 25 · Compose v2에서 실제로 실행한 결과입니다. PowerShell과 bash가 다른 명령은 둘 다 적었습니다.
  - icon: 🧱
    title: 좋은 이미지 만들기
    details: 레이어 캐시를 살리는 Dockerfile 순서, 멀티 스테이지 빌드, BuildKit 캐시·시크릿으로 작고 빠르고 안전한 이미지를 만듭니다.
  - icon: 🗺️
    title: 도식으로 이해
    details: 이미지·컨테이너·레이어, 네트워크, 볼륨, Compose 구성, 빌드 흐름, CI/CD를 Mermaid 도식으로 보여 줍니다.
  - icon: 🛡️
    title: 운영과 보안
    details: 로그 회전, 메모리·CPU 제한, 헬스 체크, 안전한 정리, 비루트 실행, 시크릿 관리, 취약점 스캔까지 다룹니다.
  - icon: 🚀
    title: 실전과 장애 대응
    details: Node.js·Spring Boot 앱 컨테이너화, nginx 리버스 프록시, GitHub Actions 배포, 오류 메시지 사전과 트러블슈팅을 다룹니다.
---
