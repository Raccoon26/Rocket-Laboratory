# 정적 배포와 비용

기본 후보는 기존 공개 저장소의 GitHub Pages + GitHub Actions 표준 러너다. Vite의 저장소 하위 base에 맞춰 정적 파일, WASM Content-Type, Worker 및 SW scope, 새로 고침 경로, 캐시와 HTTPS를 검증한다. 페이지는 앱 셸 + 해시/정적 라우팅 후보를 두고, 직접 URL의 오프라인/새로 고침을 검증한다. 서버 기능·DB·물리·영상 서비스는 사용하지 않는다.

| 배포 판단 | 확인·실패 경로 |
| --- | --- |
| 월 ¥0 인프라 | 공개 저장소·기본 주소·무료 할당량·아티팩트 최소 보존을 조건으로 한다. 도메인·유료 CI·과도한 대역폭은 별도 비용이며 공개 전 재확인 |
| 필수 2D | 기본 단일 CPU Worker에 교차 출처 격리 요구 없음. Pages에서 WASM·SW·CSP 경로를 확인 |
| 교차 출처 격리 또는 필수 헤더 | 호스트가 COOP/COEP를 보장하지 않으면 WASM 멀티스레드 비활성. 필수 보안 헤더를 충족하지 못하면 커스텀 헤더 가능한 정적 호스트를 비용·정책 재검토 |
| 버전 발행 및 원복 | 게이트 통과 버전의 해시 자산과 manifest를 함께 발행. 문제 시 이전 버전 재배포 후 데이터나 캐시 갱신 충돌 확인 |

DEV-00은 호스트 변경·배포를 수행하지 않는다. 새 원격 또는 유료 계정은 범위 밖이다. [GitHub Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Pages 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Actions 과금](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## DEV-01 정적 경로 검증

Vite의 root와 pages 산출물을 동일한 로컬 정적 서버에서 /와 /Rocket-Laboratory/에 제공한다. 둘 다 해시 기반 JS·CSS·Worker·WASM을 제공하고 WASM MIME을 확인한다. 인증·API나 서버 계산이 없다. COOP/COEP 없이도 단일 Worker를 실행한다. 나중에 Service Worker는 각 BASE_URL 아래에 배치하고 그 디렉터리 scope를 사용한다. 실제 Pages 응답 헤더와 Service Worker 설치·오프라인 갱신은 이후 단계의 검증 범위다.

워크플로는 검증 전용이며 표준 Ubuntu 러너 1개, 실행 최대 15분, 임시 Chromium 하나를 사용한다. 빌드나 브라우저 자료를 업로드하지 않는다. 작은 현재 프로젝트는 CI 캐시를 생략하고, 향후 절약한 러너 시간과 저장량을 확인한 뒤 npm 다운로드 캐시에만 단일 lockfile 키 도입을 검토한다. [GitHub Actions 캐시](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)

## DEV-04 검증용 정적 진입점

개발 빌드의 `cpu-check.html`이 기본 루트 및 저장소 하위 경로에서 동일 출처의 해시된 Worker·WASM을 로드한다. 로컬 검증 서버의 `?isolated=1` 경로에서만 문서에 COOP/COEP를 설정한다. 공개 배포의 자산 목록은 배포 단계에서 확정하고, 헤더를 제어하지 못하는 정적 호스트에서는 기본 단일 Worker를 사용한다. [격리 설정](WASM_WORKER_ARCHITECTURE.md)

## DEV-16 빌드 발행 단위

루트와 Pages 변형마다 `rl-sw.js`, `offline-release.json`, 해시 자산, 웹 manifest와 PNG 아이콘을 한 배포 단위로 제공한다. 브라우저가 현재·이전 앱을 로컬에 보유하고 다음 페이지부터 검증한 버전을 선택한다. 업데이트 목록과 Service Worker는 네트워크에서 변경을 확인한다. 공개 GitHub Pages와 운영 응답 헤더는 DEV-17 검증이다. [오프라인 아키텍처](OFFLINE_ARCHITECTURE.md)
