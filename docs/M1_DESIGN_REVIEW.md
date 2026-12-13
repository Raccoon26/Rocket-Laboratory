# M1 디자인 검토

아래는 Windows Edge 158에서 로컬 정적 빌드를 실행한 DEV-17 기술 검토 화면이다. 데스크톱은 1440×1000, 모바일 샘플은 360×820이다. M1 v1 제품 디자인의 공식 기준은 [사용자 승인본](../design/approved/m1-v1/DESIGN_APPROVAL.md)이며 제품 구현 검토는 별도로 기록한다.

- [홈](m1-design/01-home-light.jpg)
- [로켓 만들기 · 다크](m1-design/03-rocket.jpg)
- [부품 및 외형 편집](m1-design/04-shape.jpg)
- [발사장 시설 편집](m1-design/05-spaceport.jpg)
- [가상 관제](m1-design/06-control.jpg)
- [기체 이력](m1-design/07-history.jpg)
- [독립 과학 실험](m1-design/08-experiment.jpg)
- [4화면 카메라](m1-design/09-four-cameras.jpg)
- [과학 분석](m1-design/10-analysis.jpg)
- [기록 재생](m1-design/11-replay.jpg)
- [영상 및 보고서 내보내기](m1-design/12-export.jpg)
- [로컬 프로젝트 관리](m1-design/13-projects.jpg)
- [과학 자료실](m1-design/14-library.jpg)
- [오프라인 설정](m1-design/15-offline.jpg)
- [360px 조립 · 라이트](m1-design/16-mobile.jpg)

## DEV-17B 실제 구현 비교

[브라우저 비교 색인](../design/implementation-review/m1-v1/index.html)에서 공식 승인 PNG와 실제 화면을 동일한 뷰포트·테마별로 열 수 있다. [레이아웃 계측](../design/implementation-review/m1-v1/measurements.json)에는 뷰포트와 장면 위치, 가로 넘침 및 RGB 차이를 기록했다. 화면별 기능 및 남은 차이의 범위는 [DEV-17B 구현 기록](DEV-17B_COMPLETION.md)에 있다.

## DEV-17 기술 검토의 승인 대상

- [기존 화면 흐름](UI_UX_DESIGN.md)과 [디자인 시스템](DESIGN_SYSTEM.md)을 기준으로 기본 동선, 관찰 영역, 복구 안내와 다크·라이트 가독성을 검토한다.
- 공통 상단 메뉴와 일부 검토 화면의 배경이 서로 다른 테마를 사용하는 경우가 있다. 최종 테마 연결과 공개 화면은 사용자 검토에서 결정한다.
- 2D 독립 물리 페이지의 위치와 속력은 선택한 교육 실험에서 관찰한 물체 값이다. 가상 관제의 장면 위치와는 별도이며 하나의 과학 결과로 합산하지 않는다.
- [공개 체크리스트](M1_RELEASE_CHECKLIST.md)에 사용자 디자인 승인과 공개 승인을 각각 남긴다.

## DEV-17B 구현 승인 기록

2026-12-13 JST, 사용자는 PR #53의 제품 커밋 `0efdedc1518c2f12438fceddc6aa749bc2cd87b1`을 조건부 승인했다.

> 진행해줘 로켓 디자인은 나중에 더 현실적으로 바꾸자

기록된 홈 배경, 세부 아이콘과 배치, 일부 비교 탭·표, 가상 로켓 외형의 현실감은 v5.0 2D 교육 UI 리마스터로 이관한다. 기능·과학·데이터 호환성·접근성·실기기·보안·운영 조건은 M1 공개 게이트로 유지한다. 공개 승인은 별도다. [사용자 확인 기록](https://github.com/Raccoon26/Rocket-Laboratory/pull/53#issuecomment-7663893567) · [교육 우선 계획 #55](https://github.com/Raccoon26/Rocket-Laboratory/pull/55)
