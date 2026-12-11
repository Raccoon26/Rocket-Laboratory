# DEV-01 완료 보고서

## 범위 및 진입

DEV-01 로컬 검증은 PASS다. 기반 앱, 재현 가능한 도구체인과 CI를 검증 범위로 삼았다. DEV-02 착수는 DEV-01 PR의 CI 통과와 main 반영을 확인한 뒤 가능하다. PR의 최종 결과와 커밋은 GitHub와 작업 종료 보고에서 확인한다. [Foundation checks 실행 이력](https://github.com/Raccoon26/Rocket-Laboratory/actions/workflows/foundation.yml)

선행 DEV-00 [PR #1](https://github.com/Raccoon26/Rocket-Laboratory/pull/1)은 필요한 검토·권한을 확인한 뒤 Ready로 전환하고 일반 병합했다. 동기화한 main의 14797499ea60a531a2acbb55efa3b3e7667f3187에서 dev/dev-01-project-foundation을 시작했다. 작업 전 미커밋 변경은 없었다.

## 개발 PC와 도구

| 항목 | 실제 확인 |
| --- | --- |
| OS | Windows 11 Home 64비트, 10.0.26300 빌드 26300 |
| CPU | Intel Core 3 N350, 논리 프로세서 8개 |
| RAM | 8,247,107,584바이트(7.68 GiB 보고값) |
| GPU | Intel Graphics, 드라이버 32.0.101.6733 |
| 저장소 드라이브 | 시작 시 C: 여유 31,888,154,624바이트(29.70 GiB) |
| Node/npm | 로컬 기존 24.19.0 및 11.17.0. CI와 권장 Node 24.24.0 지정 |
| Rust | 설치된 Rust/Cargo 1.94.0 고정 경로 재사용, rustfmt 1.8.0-stable 및 Clippy 0.1.94 |
| Rust 타깃 | 기본 x86_64-pc-windows-msvc와 추가 wasm32-unknown-unknown, 로컬 네이티브 검증용 x86_64-pc-windows-gnu |
| Git | 2.56.0.windows.3, GitHub CLI 2.103.0 |
| 브라우저 | 설치된 Edge 158.0.4370.61 및 Chrome 158.0.8127.109 확인. 실제 로컬 smoke는 Edge |

별도 브라우저 바이너리나 MSVC 도구는 내려받지 않았다. MSVC Clippy는 통과했고 MSVC 네이티브 링크는 link.exe 부재로 실행되지 않았다. 공식 MinGW 구성 요소를 SHA-256으로 확인하고 Rust의 기존 LLD를 사용해 Windows GNU 네이티브 빌드와 테스트를 통과했다. 기존 전역 Node 설정과 Git 설정은 유지했다.

## 구축 결과 및 실행 기록

apps/web과 npm 패키지 contracts·sim-worker·i18n, 후속 패키지 경계, Cargo 워크스페이스 math·physics·wasm, 공통 테스트·스크립트·CI 경로를 구축했다. 점검 화면의 단일 액션만 Worker를 지연 로딩하고 합성 정수 연산으로 연결을 검증한다. npm 전이 의존성은 package-lock.json, Rust 구성은 Cargo.lock과 도구체인 파일로 재현한다. React 계열이 유일한 외부 런타임 의존성이다. [구조](ARCHITECTURE.md) · [도구와 선정 근거](DEVELOPMENT_SETUP.md)

| 검증 | 결과 |
| --- | --- |
| npm lockfile 설치, npm audit | PASS · npm ci로 144개 패키지 설치, 알려진 npm 의존성 권고 0건 |
| Vite 개발 서버 | PASS · loopback의 HTML 및 TSX 응답 모두 200 |
| TypeScript strict·ESLint | PASS · 타입 검사와 lint 성공, 금지 GPU 가져오기 검증에서 의도된 lint 오류 확인 |
| Vitest | PASS · 8개 |
| Cargo Workspace·fmt·Clippy | PASS · crate 3개 인식, 포매팅, 기본 MSVC 환경에서 경고 없이 정적 검사 |
| 로컬 Rust 네이티브 | PASS · Windows GNU/LLD 빌드 및 테스트 2개. 먼저 시도한 MSVC·별도 GCC 링크 실패는 위의 경로로 해결 |
| 최소 WASM 및 정적 빌드 | PASS · wasm32-unknown-unknown release 모듈 129바이트, 루트와 저장소 하위 경로 각각 산출물 6개 |
| Playwright | PASS · 설치된 Edge에서 3개. 루트·하위 경로와 누락 실패 및 재시도 검증 |
| 외부 요청·GPU·교차 출처 격리 | PASS · smoke에서 외부 요청 0건. GPU 비활성·COOP/COEP 헤더 없는 조건에서 단일 Worker 사용 |
| 필수 문서·추적·Git | PASS · 기존 요구사항 81개 및 원래 검증 행 유지, 모델 후보 26개 및 UNVERIFIED 유지, 링크·공백·변경 범위 검사 |

웹 정적 산출물은 루트 **223,456바이트**, 하위 경로 **223,546바이트**였다. 메인 JS는 Vite 기준 gzip 약 69.5 kB이다. WASM 및 두 웹 빌드에 21.24초, GNU 네이티브 빌드와 첫 성공 테스트에 각각 0.88초와 2.43초가 걸렸다. Vite 개발 서버 시작부터 첫 HTML·모듈 확인까지 1.62초, Node 프로세스 단일 시점 RSS는 115,531,776바이트(110.18 MiB)였다. Edge 첫 성공 실행은 npm 명령 포함 24.01초였다. 작업 PC의 단일 관찰이며 제품 로딩 시간·브라우저 피크 RSS·4GB 기준으로 사용하지 않는다.

## 라이선스·CI와 미검증 범위

라이선스는 직접 및 lockfile 선언을 확인했다. MPL-2.0 항목은 배포 JS에 포함되지 않는 Lightning CSS 빌드 계열이다. 프로젝트 자체 라이선스와 릴리스 배포 고지는 미확정이다. 소스에 토큰·외부 CDN·API를 도입하지 않았다. npm audit의 범위는 의존성 권고이며 Node 및 브라우저 실행 파일은 별도 버전 관리 대상이다. [라이선스](LICENSES.md) · [보안](SECURITY_PRIVACY.md)

CI는 읽기 전용 권한의 Ubuntu 표준 러너 1개와 headless Chromium 1개를 사용한다. 15분 제한과 이전 실행 취소가 적용된다. CI 캐시와 업로드 아티팩트를 생성하지 않는다. 원격 실행은 커밋·푸시·PR 이후에 확인한다.

실제 Pages 배포, Service Worker 설치, Firefox/Safari/모바일 호환성, WebGPU, 4GB 제품 성능은 미실행이다. 사용자 디자인 검토 전까지 제품 UI 구현은 후속 단계에 둔다. DEV-02 수학·단위·상태 및 이후 물리·렌더링 기능은 이번 변경 범위 밖이다. [위험](RISK_REGISTER.md)

## 저장 공간 정리

파일 길이 합계를 측정했다. .git 및 디렉터리 링크를 제외하고 외부 캐시는 따로 집계한다. 완료 보고서의 최종 길이를 양쪽 소스 집계에 동일하게 반영했다. 시작 작업 트리는 파일 32개, 107,628바이트였다.

| 구분 | 정리 직전 파일 / 바이트 | 정리 직후 파일 / 바이트 |
| --- | ---: | ---: |
| 소스·문서·설정·lockfile | 81 / 239,159 | 81 / 239,159 |
| 작업 트리 npm 의존성과 Vite 캐시 | 3,666 / 119,858,892 | 3,666 / 119,858,892 |
| Rust 빌드 캐시·네이티브 산출물 | 291 / 14,400,806 | 127 / 432,555 |
| 웹 정적 빌드 및 생성 WASM | 13 / 447,131 | 0 / 0 |
| 테스트 임시 도구와 검증 경로 | 60 / 39,528,802 | 0 / 0 |
| 외부 npm 캐시 | 689 / 372,927,968 | 689 / 372,927,968 |
| 외부 rustup 1.94.0 도구 및 타깃 | 284 / 837,409,103 | 284 / 837,409,103 |
| 외부 Playwright 브라우저 캐시 | 0 / 0 | 0 / 0 |
| **작업 트리 합계** | **4,111 / 174,474,790** | **3,874 / 120,530,606** |

로컬 정적 웹 빌드, WASM의 생성 복사본, GNU 검증용 테스트 바이너리·링크 임시 파일과 MinGW 다운로드·추출물을 제거했다. 테스트 스크린샷·영상·추적 로그와 CI Artifact는 생성하지 않았다. Playwright가 종료할 때 검증용 경로를 정리했다. 소스, lockfile, 문서, 테스트, npm 의존성 및 재사용 가능한 Rust/WASM 캐시를 보존했다. 외부 도구 경로의 기존 파일은 정리 대상에서 제외했다.
