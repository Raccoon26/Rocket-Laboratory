# M1 2D 통합 검증

## 기준선과 기기

DEV-16의 main `e8c412d0572694b8406f00f16fd8cb8d6e76f199`에서 시작했다. 구현 PR #48 및 보고서 PR #49의 병합과 CI 성공을 확인했다. 이전 완료 기록은 [개발 상태](DEV_STATUS.md), 현재 판정은 [119개 요구사항 감사](M1_REQUIREMENT_AUDIT.md)와 [공개 체크리스트](M1_RELEASE_CHECKLIST.md)에 있다.

개발 PC는 Windows 10 Pro 19045, Ryzen 7 4800H 16논리, 39.87 GiB RAM, RTX 2060, 3840×2160, 균형 전원이다. 테스트 앱의 E:는 WD My Passport 2627 USB HDD이며 브라우저 프로필과 임시 디렉터리는 시험별로 격리했다. 실제 저사양 장비나 외장 GPU 분리 조건은 확보하지 못했다. Edge 158.0.4370.61의 headless 세션에서 GPU를 차단했다. Chrome 158.0.8127.108과 비교 엔진의 실제 경로는 [호환성](BROWSER_COMPATIBILITY.md)에 기록한다. Node 24.19.0, Rust 1.94.0, Playwright 1.66.0을 사용했다.

## 통합 동선 A–J

| 동선 | 실행 증거와 경계 |
| --- | --- |
| A 조립 | 빈 기체·예제 불러오기, 다단·부품·위치·회전·색·윤곽, 트리와 슬롯, 실행 취소·재실행, 외형 revision·복제와 6개 관찰 모드를 확인했다. 로컬 래스터 및 저장 왕복은 H와 연결한다. [조립](../tests/browser/assembly-editor.spec.ts) · [표시](../tests/browser/vehicle-view.spec.ts) · [형상](../tests/browser/component-shapes.spec.ts) |
| B 시설 | 12개 타입 등록부, 시설 생성·편집·되돌리기, 환경 프리셋, 가상 관제 준비 시 확정 버전 캡처. [시설 시험](../tests/browser/spaceport.spec.ts) · [시설 문서](SPACEPORT_DESIGNER.md) |
| C 가상 관제 | 순서, 고정·실패·중단, 분리와 전개, 재진입 및 가상 회수·운송. 확정 외형·시설·사건과 별도 독립 과학 기록을 유지했다. [발사](../tests/browser/launch.spec.ts) · [비행](../tests/browser/flight.spec.ts) · [회수](../tests/browser/recovery.spec.ts) |
| D 이력 | 기체 ID, 임무·점검·교체·이전 revision 조회, 다시 열었을 때 중복 집계를 차단한다. [이력](../tests/browser/vehicle-history.spec.ts) · [복원](../tests/browser/project.spec.ts) |
| E 과학 | 정규 SI, 좌표와 참조 프레임, 승인 입력, CPU f64, 적용 경계, 실패·취소와 마지막 유효 표본을 확인했다. [물리 입력](../tests/browser/inputs.spec.ts) · [교육 모델](../tests/browser/education.spec.ts) · [환경](../tests/browser/environment.spec.ts) |
| F 카메라 | 21개 기본 시점, 자동·사용자 시점, 1–4 화면, Low·360px 단일 대체, 카메라 변경 전후 과학 상태 비교. [카메라](../tests/browser/camera.spec.ts) |
| G 분석 | 실제 Worker 표본, 물리량·단위·표·차트를 확인했다. 모델이 다른 기록, 시각 정합성, 공백, 검색과 필터를 구분한다. [분석](../tests/browser/analysis.spec.ts) |
| H 프로젝트 | IndexedDB/OPFS 쓰기·읽기, 원본·이전 세대, 재시작·가져오기·내보내기, 다중 탭 revision, 오래된 writer, 할당 실패와 중단을 검증했다. 24개 프로젝트를 만들고 25번째를 거부한 뒤 다시 열어 마지막 정상 프로젝트를 확인했다. 실제 디스크 고갈은 미수행이다. [저장 경계](PROJECT_STORAGE.md) · [계약](../packages/contracts/src/project.test.ts) · [브라우저](../tests/browser/project.spec.ts) |
| I 재생 및 내보내기 | .rlflight, 시간·배속·구간·전환, 실제 영상 재생, PNG 디코딩, CSV/JSON 원본과 PDF 인쇄를 확인했다. 세부 포맷의 브라우저 범위는 호환성 표에 있다. [재생](../tests/browser/replay.spec.ts) · [코덱](../tests/browser/replay-output.spec.ts) |
| J 오프라인 및 자료실 | 두 정적 경로, 초기 다운로드, 손상·퇴거·MIME·quota, 새 탭·실제 프로필 재시작, 기존 프로젝트 보존, 업데이트 보류·활성화·원복을 검증했다. 자료실 33개 카드와 11개 로컬 예제 목적지, 5개 언어를 대조했다. [오프라인](../tests/browser/offline.spec.ts) · [갱신](../tests/browser/offline-update.spec.ts) · [자료실](../tests/browser/m1-release.spec.ts) |

저장 계약은 프로젝트 8 MiB, 사이트 예산 64 MiB, 24개 프로젝트, 활성 1개, 청크 1 MiB, .rlproject 9 MiB, .rlflight 2 MiB, 현재·직전 정상 세대를 유지한다. 상한은 계약과 실패 주입의 증거다. 가능한 최대 용량의 현실 프로젝트와 디스크 고갈을 별도 실기기에서 검증할 필요가 있다.

## 과학 검증 V1–V6

| 게이트 | 확인한 범위 | 잔여 범위 |
| --- | --- | --- |
| V1 | 공유 벡터·SI·좌표, 해석해·고정 RK4 수렴·적응 허용 오차, 보존량과 대기 경계 기준. [공통 시험](../crates/contracts/tests/shared_vectors.rs) · [수렴](../crates/numerics/tests/references.rs) · [과학](SCIENTIFIC_VALIDATION.md) | 새 자연현상, 고급 모델 및 제품 GPU 검증 없음 |
| V2 | 시간 및 등록 영역, 비유한 값·오입력, 작업 상한, 취소와 마지막 확정 상태. [경계 시험](../crates/numerics/tests/boundaries.rs) · [교육 시험](../crates/physics/tests/education.rs) | 교육 범위를 넘어선 검증 없음 |
| V3 | 네이티브 대 WASM의 모든 등록 교육 fixture, 같은 입력·설정의 재현성, 지원 브라우저에서 CPU 경로 확인. [WASM 비교](../crates/wasm/src/education.rs) · [교육 E2E](../tests/browser/education.spec.ts) | 장치·브라우저 전체 교차 일치, GPU/3D는 별도 |
| V4 | 품질·카메라·언어·외형·수집에 따른 입력과 종료 결과를 기존 시험으로 대조했다. 저장·재생·출력에서는 원본 실험 표본·시각·순번·revision 및 가상 집계를 보존한다. [과학 비교](../tests/browser/camera.spec.ts) · [조립](../tests/browser/vehicle.spec.ts) · [표본](../tests/browser/analysis.spec.ts) · [내보내기](../tests/browser/replay.spec.ts) | 2D↔3D와 제품 GPU는 후속. 전체 조합의 전수 교차 비교는 미실행 |
| V5 | 중단·복구·quota 주입, 미지원 렌더/영상 대체, 로컬 오프라인 시작 및 작업 반복. [오프라인](../tests/browser/offline-update.spec.ts) · [저장](../tests/browser/project.spec.ts) | 저사양, 실제 모바일·AT, 장시간 결과의 적용 범위는 아래에 명시 |
| V6 | 코드 해시, 도구 버전, 적용 영역과 출처, 판정과 근거 열을 보존한다. [모델 등록부](PHYSICS_MODEL_REGISTRY.md) · [계약](SCIENCE_CONTRACT.md) | 공개 승인, 실기기와 운영 출처 확인 대기 |

공유 fixture `tests/fixtures/science-v1.json` SHA-256은 `d23e5a53ae54619f0b84eea8b47804c5fb2e92222ae89757adddee3db9fc6b0a`, 명세 `packages/contracts/spec/science-v1.json`은 `ada2db6efd696ac922f9176b9b512cacf55f17083c6275295c91bab02329c389`다. 동일 출처의 로컬 Pages 변형에서 단일 승인 질점 입력을 다섯 표시 언어, Low/Standard/High, 1–4 화면, 온라인·오프라인, 수집 켬·끔 및 Canvas 대체 조합으로 실행했다. 다섯 조합에서 정규 입력과 종료 결과가 정확히 같았으며 출력 순번 75, COMPLETED, 교차 출처 격리 false, 외부 요청 0건을 확인했다. Canvas 대체에서는 비활성 품질을 강제로 변경하지 않았다. 허용 오차, 모델 metadata 및 입력·결과 포맷 변경이 없다. 분야 후보 UNVERIFIED 26개, 교육 하위 모델 LIMITED 7개, 제품 GPU 가속 승인 0건이다.

## 성능과 빌드

버전별 루트 정적 후보를 같은 Windows/Edge 158, GPU 차단, 동일 fixture와 Playwright 단일 워커로 연속 측정했다. DEV-15 main `b40fa5b`와 DEV-17 후보는 별도 프로필·로컬 출처를 사용했다. 고정된 순서의 소규모 비교이고 백그라운드에 다른 검증이 있었다.

| 비교 항목 | DEV-15 재측정 평균 / 중앙 / p95 / 최대 | DEV-17 평균 / 중앙 / p95 / 최대 | 표본 |
| --- | ---: | ---: | ---: |
| 분석 화면 갱신, 2 rAF 포함 | 44.72 / 41.97 / 55.60 / 55.60 ms | 46.28 / 47.98 / 51.97 / 51.97 ms | 각 6 |
| Standard 4화면 그리기 | 0.80 / 0.80 / 1.10 / 3.00 ms | 0.42 / 0.40 / 0.50 / 0.50 ms | 각 36 |
| High 4화면 그리기 | 0.94 / 0.40 / 0.90 / 16.40 ms | 0.61 / 0.30 / 0.50 / 11.50 ms | 각 36 |
| OPFS 8개 로고 저장 | 430.62 / 412.17 / 538.28 / 538.28 ms | 384.73 / 368.87 / 418.41 / 418.41 ms | 각 3 |
| OPFS 8개 로고 다시 열기 | 1472.53 / 1479.15 / 1546.55 / 1546.55 ms | 1656.29 / 1656.14 / 1827.40 / 1827.40 ms | 각 3 |

이전 DEV-15/16 p95는 그래프 49.27/60.62 ms, Standard 4화면 0.50/1.00 ms, High 4화면 0.40/0.50 ms, OPFS 쓰기 374.69/388.33 ms였다. 이번 그래프와 그리기의 p95는 DEV-16 이내다. High p95 1.90 ms는 이번 표본에서 재현하지 않았고 양쪽 최대값에 짧은 급증이 있었다. 실행 순서를 뒤집은 두 번째 짝 비교에서 이전→후보 p95는 분석 50.34→51.95 ms, Standard 0.40→0.50 ms, High 0.60→0.80 ms, OPFS 쓰기 345.94→357.13 ms와 다시 열기 1449.91→1524.96 ms였다. 두 번의 다시 열기에서 후보가 길었고 차이는 75–281 ms였다. 각 테스트의 표본은 3개이고 측정 경로는 페이지 리로드·UI 열기·로컬 복원을 포함한다. 두 버전의 저장 엔진은 동일하며 앱 셸·주소·업데이트 잠금 변경이 있다. 어떤 구간이 차이를 만들었는지는 별도 추적 사항이다.

128개 부품과 48개 시설의 4화면 Standard 브라우저 프레임 간격 p95는 18.00 ms였다. UI 카메라 선택 후 2 rAF까지 32.47–41.01 ms, 4화면 High Canvas 합계 23,552,000 B, 해제 후 0 B였다. 강제 GC 후 카메라 페이지 JS 힙 4,477,048→4,564,136 B, OPFS 시험 2,313,736→5,827,720 B였다. 이는 브라우저 총 RSS, WASM 선형 메모리 또는 저사양 결과와 별도다. 독립 Edge 단일 탭에서 프로세스 Working Set 합계는 빈 탭 364,126,208 B, 실험 498,683,904 B, 4화면 492,650,496 B, 재생 열기 522,805,248 B, 빈 탭 복귀 495,165,440 B였다. 샘플 최고 증가량 158,679,040 B는 공유 페이지를 포함할 수 있는 시점 합계이며 실기기 저사양 목표 판정에 사용하지 않는다.

질점 CPU Worker 준비 warm p95 28.60 ms(8회), 워커 생성 16.20 ms, WASM fetch 10.40 ms 및 인스턴스화 1.60 ms, 실행 9.70 ms, dispose 1.00 ms였다. 실제 교육 사례에서 WASM 선형 메모리 1,245,184 B를 관찰했다. 기존 기록 버퍼·Worker 동시성 제한을 유지한다. 350 MiB 추가 RSS 및 실제 저사양 Low 30 FPS·입력 p95 100 ms 목표 판정은 대기 중이다.

| 빌드 | 파일 | 정적 전체 | 필수 캐시 파일 | 필수 gzip 합계 |
| --- | ---: | ---: | ---: | ---: |
| 루트 | 78 | 1,610,892 B | 68 | 527,047 B |
| Pages | 78 | 1,613,052 B | 68 | 527,159 B |

두 목록의 개별 SHA-256과 길이를 다시 검증했다. 두 변형의 필수 gzip 합계는 3 MiB 이하다. 현지화 5개 언어를 포함한다. 별도 GPU 진단 페이지 선택을 제외한 핵심 경로의 3D 자산 초기 요청은 0건이다.

Edge에서 오프라인 자료실을 한 번 준비한 뒤 8번 열었고 p95 242.90 ms, 캐시 무결성 상태 확인 229.50 ms, 불필요 앱 버전 정리 150.56 ms였다. 360, 640, 720, 1024, 1280px에서 주요 진입점의 가로 넘침이 없었고, 자료실 360px 텍스트 200%도 넘치지 않았다. 격리 프로필의 터치 에뮬레이션에서 오프라인 부품 트리에 단을 추가했다.

## 미디어, 접근성 및 현지화

Chrome에서 실시간 VP8 720p 및 H.264 480p·720p의 출력과 재생을 확인했다. 사후 VP8 854×480/24 fps는 11 프레임, 0.458333초로 971.79 ms에 생성됐다. 1280×720/30 fps는 13 프레임, 0.433333초로 922.62 ms에 생성됐다. 영상은 끝까지 재생했고 PNG 1280×720을 디코딩했다. CSV와 JSON의 권위 표본·시간 및 원본 기록을 대조했고 인쇄 PDF 92,166 B를 생성했다. 코덱 미지원과 취소, 실패 후 복귀는 독립 시험이다. Windows의 Playwright Firefox 162는 사후 VP8이 동작했다. Playwright WebKit 27.2는 VideoEncoder가 없었으며 두 사후 WebM 시험이 실패했다. 같은 화면에서 이를 안내하고 PNG 25,097 B가 저장되는 대체 경로를 확인했다. 최초 안내가 WebM을 재권유하던 문제는 5개 언어에서 바로잡았다.

공통 카탈로그는 5개 언어 각 1,134개, 누락과 보간 차이 0건이다. 앱에 기술 코드·모델 ID·정규 단위를 유지한다. 조립·관제·과학 기록·오프라인·자료실의 360px, 키보드 동선, 접근성 이름, 오류·상태, 움직임 감소와 Canvas/표 대체를 시험했다. 실제 화면 낭독기와 모바일 하드웨어, 각 언어 독립 원어민 교정, 전체 대비·포커스·IME 행렬, WCAG 전체 적합성은 미검증이다. [현지화 시험](../packages/i18n/src/messages.test.ts) · [디자인 검토](M1_DESIGN_REVIEW.md) · [WCAG 2.2 리플로우](https://www.w3.org/WAI/WCAG22/Understanding/reflow)

## 보안과 운영

핵심 시나리오에서 외부 사용자 데이터 요청과 3D 요청은 0건이었다. 파일 검사와 과부하·복구는 계약 및 모의 오류의 범위다. 새 프로젝트 주소는 프래그먼트를 사용한다. 기존 주소의 예외, CSP 및 운영 헤더는 [보안 및 프라이버시](SECURITY_PRIVACY.md)에 기록했다. [배포](DEPLOYMENT.md)에는 Pages 비활성, 실제 공개 및 비용 조건을 정리했다.

Chrome의 격리 설치에서는 CDP의 설치 수행과 아이콘·scope·시작 URL, standalone 창, 오프라인 프로젝트 복원을 확인했다. 로컬 호스트의 앱 fixture의 버전과 파일 해시를 갱신해 앱 갱신을 준비하고 열린 창을 유지한 채 새 창에 적용한 뒤 되돌렸다. 실제 운영 출처의 설치·브라우저 설치 선택 UI 확인은 대기다. [Chrome DevTools Protocol](https://chromedevtools.github.io/devtools-protocol/tot/PWA/)

## 반복 안정성

별도 저장 프로필에서 조립·실험·카메라 전환·재생·영상 생성과 프로젝트 쓰기/다시 열기를 반복하고 주기적으로 브라우저를 종료한 뒤 오프라인으로 다시 시작하는 개발 PC 표본이다. 업데이트 및 원복은 전용 브라우저 회귀로 확인했다. 초기 후보는 7,200.379초 동안 150회를, 최종 후보는 1,800.388초 동안 38회를 완료했다. 각 반복에서 CPU Worker 1개가 초기화됐다. 초기 후보는 영상 생성 38회와 오프라인 재시작 25회, 최종 후보는 영상 생성 10회와 오프라인 재시작 7회에 성공했다. 예기치 않은 외부 요청이나 브라우저 페이지 오류는 없었다. 범위와 메모리는 [완료 보고서](DEV-17_COMPLETION.md)에 있다.

## DEV-17C 초기 DEV-17B 기반 후보

초기 검증 커밋 `1250ac6`에서 사용자 조건부 승인을 받은 DEV-17B 제품을 다시 시험했다. Edge 159에서 기본 Playwright 141건, 전체 기본 503건을 통과했다. Chrome 158에서 별도 6건, 설치된 Firefox 162에서 하위 경로의 CPU 실험·재생 및 루트의 연결 차단 자료실을 확인했다. 사용자 프로젝트와 과학 계약은 기존 형식으로 회귀를 통과했다. [기기·회귀·과학 증거](DEV-17C_COMPLETION.md)

20개 화면, 9개 폭, 5개 언어, 두 테마의 1,800개 뷰포트 조합과 360px/200% 텍스트 100개에서 가로 넘침은 0건이다. 키보드, 접근성 이름, 상태 안내, 390×844 모의 터치, 포커스 복원, 움직임 감소, Canvas DOM과 그래프 표 대체를 확인했다. 실기기 터치·IME, 화면 낭독기·Safari 및 WCAG 전체 검증은 대기다. [접근성과 언어](DEV-17C_COMPLETION.md#기능-과학-및-접근성)

Edge의 필수 gzip은 루트 551,799 B 및 하위 경로 551,885 B로 3 MiB 이하다. 개발 PC 오프라인 시작 p95 90.40 ms, 그래프 42.04 ms, Standard·High 4화면 그리기 0.50·0.60 ms였다. 합산 RSS는 빈 탭 대비 500,178,944 B로 목표치를 넘었다. CPU 4× 제한에서 한정된 Low 관제 표본 평균은 30 FPS 부근, 시작 입력 p95는 126.68 ms였다. [성능과 빌드](DEV-17C_COMPLETION.md#성능과-빌드)

이 최종 후보를 120분 0.490초 동안 반복해 149회 조립·실험·저장·복원·재생, 영상 38회, 오프라인 재시작 25회를 확인했다. 예상 밖 요청·페이지 오류는 0건이다. 실기기·운영 증거 및 별도 공개 승인은 [M1 게이트](M1_RELEASE_CHECKLIST.md)에 남아 있다.

## DEV-17C 성능 및 안정성 보완

현재 보완 기준 `8f1c6b7`의 기본 회귀는 **504개**이며 선택 계측 **3개**를 별도로 통과했다. 120분 0.892초·150회와 단일 탭 30분·58회의 실측을 보존한다. [기준 Foundation CI](https://github.com/Raccoon26/Rocket-Laboratory/actions/runs/49077396433) · [운영 검증 사전 준비](DEV-17D_PREPARATION.md)

관제 상태 갱신을 격리하고 재생·내보내기에서 닫힌 실험 화면의 자원을 해제했다. 비교 표본의 관제 DOM 반영 p95는 44.70 → 19.20 ms, 기존 종단 방식은 151.27 → 115.32 ms였다. 합산 RSS 증가는 470.61 MiB로 목표를 여전히 초과했다. 단일 탭 30분에서 실험 58회와 영상 15회를 반복했다. 최초 재생 창 표시와 장시간 새 표본은 [보완 검증](DEV-17C_COMPLETION.md#dev-17c-성능-및-안정성-보완)에 기록했다.
