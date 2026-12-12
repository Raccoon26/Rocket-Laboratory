# DEV-17 M1 2D 공개 후보 감사

## 판정

DEV-17 기술 판정은 **READY_WITH_LIMITATIONS**이며 M1 공개 판정은 **RELEASE_BLOCKED**다. 선행 main `e8c412d0572694b8406f00f16fd8cb8d6e76f199`, DEV-16 PR [#48](https://github.com/Raccoon26/Rocket-Laboratory/pull/48)과 [#49](https://github.com/Raccoon26/Rocket-Laboratory/pull/49)의 병합 및 CI를 확인했다.

119개 요구사항과 49단계 로드맵을 보존했다. 요구사항 판정은 구현 및 검증 29, M1 범위 검증 39, 부분 구현 17, 제한된 환경 12, 미검증 1, 미충족 2, 후속 19개다. CPU-only 2D에서 A–J와 V1–V6의 개별 근거를 대조했다. 로컬 케이스의 3D 초기 요청은 0건이다. 과학 모델은 UNVERIFIED 26개, LIMITED 7개, 제품 GPU 승인 0개다. [요구사항별 근거](M1_REQUIREMENT_AUDIT.md) · [검증 보고서](M1_VALIDATION_REPORT.md)

## 결함과 회귀

- 자료실의 실행 목록 대조가 단방향이어서, 잘못 연결된 교육 링크를 함께 검사하도록 보강했다. 33개 자료와 11개 로컬 목적지, 5개 언어를 검증하는 브라우저 시험을 추가했다.
- 사후 WebM 인코더가 없는 Playwright WebKit에서 WebM을 시도하라는 메시지가 다시 표시됐다. 5개 언어 모두에서 문제와 PNG 대체를 직접 안내한다. 해당 WebKit에 영상 인코더를 추가하지 않았으며 파일·재생의 지원 범위는 호환성 표를 따른다.
- 기존 Rust 68, Vitest 294, Edge Playwright 132개를 통과했다. 신규 Playwright 1개가 통과했다. 선택 시험은 Rust 2 ignore, Vitest 3 skip, Playwright 19 skip이다. DEV-15 영상 단위 시험은 `apps/web/src` 포함 설정으로 실행됐다. 선택 성능 비교 6개를 실행했다. Playwright WebKit 별도 매트릭스의 사후 영상 실패 2개와 Chrome 초기 선택 묶음의 90초 실행 제한은 기본 회귀 개수와 별도로 기록한다.
- Cargo fmt, Clippy, workspace build/test, wasm32, TypeScript, ESLint, WASM 및 두 정적 빌드, 과학 계약 생성물, 오프라인 목록·해시 및 npm audit을 점검했다. 요구사항/로드맵/문서 링크와 Git 공백을 검증한다.

## 실측과 공개 검토

Edge GPU·WebGL 차단 개발 PC의 오프라인 자료실 p95는 242.90 ms(8회)다. 필수 gzip은 루트 527,047 B 및 Pages 527,159 B였다. Standard 4화면 그리기 p95는 0.50 ms, High 0.50 ms, 분석 갱신 51.97 ms, OPFS 로고 8개 저장 418.41 ms였다. 비교 버전, 표본과 임계 조건은 [성능 표](M1_VALIDATION_REPORT.md)에 있다. 저사양 기기, 실제 전화기와 화면 낭독기, 전체 WCAG 2.2 AA 및 독립 원어민 검수는 미검증이다.

다섯 언어 각각 1,134개 키, 누락·보간 불일치 0건이다. 360/640/720/1024/1280px에서 주요 경로의 가로 넘침은 없었다. 360px 자료실 텍스트 200%와 터치 조립 조작을 에뮬레이션했다. Chrome 격리 프로필의 PWA 설치·오프라인 시작 URL과 제거를 확인했다. standalone 실행·운영 앱 갱신은 미검증이다.

운영 Pages는 비활성이다. 필수 헤더·HTTPS·운영 원복·공개 인프라 확인과 사용자 디자인·공개 승인이 남아 있다. [실제 캡처 15장](M1_DESIGN_REVIEW.md) · [공개 차단 항목](M1_RELEASE_CHECKLIST.md) · [브라우저 표](BROWSER_COMPATIBILITY.md) · [비용](DEPLOYMENT.md). DEV-18 착수 조건은 M1 공개 이후다.

## 장시간 표본과 증거 재현

정적 빌드 뒤 `node scripts/m1-soak.mjs`로 격리 브라우저의 120분 목표를 실행한다. 시험 중 브라우저를 닫고 같은 격리 프로필로 다시 연다. 새 실행에서 60.44초 재현 검증은 2회 반복, 오프라인 재시작 1회 및 영상 1회에 성공했다. `RL_M1_SOAK_MINUTES`는 별도의 진단 실행 시간이다. 오프라인 전환 및 업데이트·원복의 개별 시험은 [갱신 회귀](../tests/browser/offline-update.spec.ts)를 따른다. 시험 수와 실제 측정 시간은 GitHub 및 정리 증거와 함께 확정한다.

## GitHub 및 저장 공간

기술 PR의 독립 CI와 브랜치 정책 및 main 동기화 결과를 확인한 뒤 저장소 전용 Cargo와 재생성 산출물을 정리한다. 파일 수·바이트의 동일 범위 계측, Rust 증분 잔존, CI Artifact 수를 이 문서에 확정한다. 사용자 캡처와 필수 근거, 프로젝트·설치 의존성 및 원본 자료를 보존한다.
