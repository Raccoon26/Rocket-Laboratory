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

## DEV-17 M1 운영 및 비용 확인

저장소는 공개이며 `main`이 기본 브랜치다. 권한을 확인한 저장소 응답에서 Pages가 비활성이고 Pages 설정 API와 기본 사이트는 HTTP 404였다. 검증 전용 GitHub Actions workflow가 존재한다. 공개 승인 전에 설정·Visibility 변경, 태그, GitHub Release 및 배포를 실행하지 않는다. 루트와 저장소 아래 경로의 로컬 정적 산출물에서 Worker·WASM MIME, Service Worker scope, HTTPS에 해당하는 localhost 보안 컨텍스트, 직접 진입·리로드·오프라인·이전 캐시 원복을 확인했다. 실제 HTTPS, 도메인 응답, 운영 헤더 및 발행 원복은 미검증이다.

2026-12-12 GitHub 공식 조건 기준 공개 저장소는 GitHub Free의 Pages 대상이다. 발행 사이트 상한 1 GB, 대역폭 월 100 GB 소프트 한도, 일반 빌드 시간당 10회 소프트 한도 및 배포 10분 제한이 적용된다. 표준 GitHub-hosted 공개 CI와 Pages 실행은 무료 조건에 해당한다. GitHub Free의 포함 스토리지는 Artifact 500 MB와 저장소별 캐시 10 GB이며 초과·상위 실행기·별도 서비스의 조건을 구분한다. 공개 저장소 표준 경로에 원격 계산, 영상 렌더링, 계정·DB, 원격 저장·필수 API 또는 유료 도메인이 필요하지 않다. 실제 청구, 트래픽 소진 및 계정 한도는 미검증이다. [GitHub Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [GitHub Actions 과금](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

운영 전 CSP script/worker/connect 및 HTTP 프레이밍·Referrer 정책을 실제 응답과 비교한다. 필수 헤더를 적용할 수 있는 승인된 정적 호스트나 배포 구성을 평가하고 비용 조건을 함께 확인한다. [공개 체크리스트](M1_RELEASE_CHECKLIST.md)

## DEV-17D 검증용 정적 호스트 비교

2026-12-13 JST 공식 문서와 저장소 정적 산출물 기준이다. 저장소의 `has_pages`는 `false`다. 아래의 월 ¥0은 대상 무료 조건을 만족할 때의 계획값이다. 검증 출처의 실제 청구와 응답은 미확인이다.

| 항목 | GitHub Pages | Cloudflare Pages |
| --- | --- | --- |
| 월 운영비와 기본 주소 | 공개 저장소 기준 GitHub Free, `github.io` 기본 주소. 공개 저장소 표준 Actions 검증도 무료 조건에 포함. [Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Actions 과금](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Free와 `pages.dev` 기본 주소에서 정적 파일 서비스만 사용하면 월 고정비 ¥0 후보. 운영자 계정이 필요하다. [정적 요청 요금](https://developers.cloudflare.com/pages/functions/pricing/) · [기본 주소](https://developers.cloudflare.com/pages/get-started/direct-upload/) |
| 요청과 전송량 | 별도 정적 요청 수 할당량은 한도 문서에 명시되지 않는다. 월 100 GB 소프트 대역폭 한도와 서비스 정책 적용. [한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Functions 없이 처리하는 정적 요청은 무료·무제한이다. 공식 Pages 한도에 GitHub와 같은 월 GB 상한은 명시되지 않는다. Functions 호출에는 별도 Workers 한도가 적용된다. [요금](https://developers.cloudflare.com/pages/functions/pricing/) · [한도](https://developers.cloudflare.com/pages/platform/limits/) |
| 빌드·배포·파일 | 배포 시간 10분, 발행 사이트 1 GB. 일반 빌드 시간당 10회 소프트 한도이며 사용자 지정 Actions 발행 워크플로에는 이 빌드 한도 예외가 있다. 일반 Git에 파일을 넣을 때는 100 MiB 제한이 별도로 적용된다. [Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Git 저장 한도](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) | Free Git 빌드 월 500회, 계정 동시 빌드 1개, 20분 제한. 정적 파일당 25 MiB, Free 사이트 최대 20,000개, 대시보드 직접 업로드는 최대 1,000개. 30일 지난 배포는 최근 100개와 현재 배포 등 보존 규칙을 따른다. [한도](https://developers.cloudflare.com/pages/platform/limits/) · [직접 업로드](https://developers.cloudflare.com/pages/get-started/direct-upload/) |
| HTTPS·모바일 공개성 | 기본 `github.io`의 HTTPS를 지원한다. 현재 공개 저장소에서 활성화한 사이트는 인터넷 접근이 가능하다. 모바일에서 직접 진입·재실행은 시험 대상이다. [HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) | 기본 `pages.dev`로 HTTPS 후보를 열 수 있다. Preview 주소도 기본 공개이며 `noindex`는 검색 색인 제어다. Preview Access 설정은 기본 프로젝트 주소까지 보호하지 않는다. [미리보기 접근](https://developers.cloudflare.com/pages/configuration/preview-deployments/) |
| WASM·Worker·SW | 기존 `/Rocket-Laboratory/` 변형을 기준으로 동일 출처 모듈 Worker, `application/wasm`, 같은 하위 경로의 SW scope와 실제 응답을 검증한다. | 루트 변형에서 동일 출처 모듈 Worker와 WASM MIME, SW scope `/`를 검증할 수 있다. 기본 HTML 리다이렉트는 아래 경로 검사를 먼저 통과해야 한다. [정적 라우팅](https://developers.cloudflare.com/pages/configuration/serving-pages/) |
| 보안 헤더·캐시 | 설정 문서에 정적 사용자 지정 응답 헤더 경로가 없고 GitHub 답변도 이를 지원하지 않는다고 설명한다. CSP 프레이밍 지시자는 HTML 메타에 적용되지 않는다. 응답 수준 CSP·Referrer-Policy·프레이밍·MIME 보안·경로별 캐시를 구성해야 하는 본 검증의 단독 호스트로 권장하지 않는다. [설정 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [GitHub 답변](https://github.com/orgs/community/discussions/54257) · [프레이밍 지시자](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) | 정적 디렉터리의 `_headers`로 CSP, Referrer-Policy, 프레이밍, `nosniff`, 캐시 정책 설정이 가능하다. 문서상 정적 자산에는 MIME·ETag 등 기본 응답이 있으며 실제 게이트는 응답 실측이다. [헤더](https://developers.cloudflare.com/pages/configuration/headers/) · [캐시와 응답](https://developers.cloudflare.com/pages/configuration/serving-pages/) |
| 갱신·원복·부담 | 저장소와 Actions를 활용할 수 있다. 원복은 기록한 이전 커밋의 산출물로 재발행하고 브라우저 캐시 선택은 따로 확인한다. [사용자 지정 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) | 별도 프로젝트의 발행·접근·헤더를 관리한다. Pages 기본 배포는 보존된 이전 배포로 원복할 수 있고 Preview 배포는 원복 대상에서 제외된다. 같은 Preview 출처의 버전 반복은 승인 범위에서 A 산출물 재배포 등으로 시험한다. [원복](https://developers.cloudflare.com/pages/configuration/rollbacks/) |

### 현재 빌드의 경로 조건과 추천

루트 빌드에는 파일 78개·1,708,485 B, 오프라인 필수 자산 68개가 있다. 필수 목록에는 `index.html`, `render-check.html`, `vehicle-check.html` 등 HTML 일곱 개가 원래 경로로 명시된다. Service Worker는 필수 파일을 `redirect: "error"`로 받고 응답의 길이·해시를 대조한다. Cloudflare Pages가 기본 제공하는 `.html` → 확장자 없는 주소 리다이렉트가 그대로 적용되면 오프라인 준비가 실패할 수 있다. 문서상 헤더 구성 가능성만으로 호환을 판정하지 않는다. [정적 제공 규칙](https://developers.cloudflare.com/pages/configuration/serving-pages/) · [검증 코드](../scripts/offline-worker.js)

**검증 환경 우선 후보는 Cloudflare Workers Static Assets Free의 정적 자산 전용 프로젝트**다. 서버 스크립트·Functions·DB·유료 계정 없이 제공하는 정적 요청은 무료이고, `_headers`와 `html_handling: none`을 지원한다. 이 옵션에서 필수 `.html`은 그대로 제공하고, 초기 `/`만 동일 출처의 `/index.html`로 내부 200 매핑하는 방안을 검증한다. 승인 후 기본 주소의 HTTP→HTTPS, 인증 없는 모바일 접근, 정확한 경로·MIME·해시·헤더와 오프라인 재실행이 모두 통과해야 사용한다. `workers.dev`는 활성화 시 공개적으로 열릴 수 있고 호스트 기본 브라우저 검사가 적용된다. 후보 주소는 정식 공개 출처와 분리한다. [정적 요금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [HTML 경로](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) · [내부 매핑](https://developers.cloudflare.com/workers/static-assets/redirects/) · [정적 헤더](https://developers.cloudflare.com/workers/static-assets/headers/) · [기본 주소](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

이 구성의 실제 응답이 맞지 않으면 필수 자산 경로를 바꾸거나 리다이렉트 검증을 완화하기 전에 다른 무료 정적 호스트의 응답 수준 헤더와 정확한 경로 제공 능력을 검토한다. 무료 운영 후보는 기본 주소, 정적 트래픽, 포함 사용량, 최소한의 산출물 보존이 전제다. 실제 활성화와 정식 공개의 승인은 각각 필요하다. [DEV-17D 승인 및 시험 순서](DEV-17D_PREPARATION.md#검증-환경-승인-및-시험-순서)

전용 검증 Worker는 Cloudflare CLI 로컬 스키마, Miniflare 및 실제 HTTPS에서 보안 헤더, `/` 내부 200, 확장자를 유지한 직접 URL 및 정확한 404를 검증했다. 78개 응답의 SHA-256·MIME 인벤토리와 로컬 A/B 원복을 보존했다. 실제 Free의 `workers.dev` 환경에서 평문 HTTP가 HTTPS로 전환되지 않아 공개 경로를 비활성화했다. 이 정적 출처를 사용자 실기기 시험에 사용하려면 스킴 전환을 재검증해야 한다. [실제 배포](DEV-17D_COMPLETION.md) · [전용 계정·비용과 실측](DEV-17D_VALIDATION_ENVIRONMENT.md) · [활성화 승인서](DEV-17D_ACTIVATION_APPROVAL.md)

## DEV-17D HTTPS 전환 방식 비교

이전 실제 배포에서 HTTPS 제품 응답은 정상이고 명시한 `http://` 요청은 `200`과 제품 HTML을 반환했다. `curl.exe`와 Node `fetch`가 모두 전환 없는 응답을 얻었다. 공개 경로를 닫은 상태의 후속 `curl.exe -q --noproxy "*"`에서 HTTP·HTTPS가 같은 Cloudflare 엣지 IP의 404를 반환했다. 이 대조는 브라우저의 주소 업그레이드와 `curl` 기본 설정·명시적 프록시 없이 도달할 수 있음을 보여준다. Cloudflare 관리 영역 전체가 언제나 같은 응답을 준다는 뜻은 아니다. 사이트의 HSTS 응답은 일반적으로 HTTPS를 먼저 수신한 뒤 적용되며, Chrome의 HTTPS 우선 설정에는 사용자·브라우저 정책이 관여한다. HTML이나 JavaScript로 전환하면 이미 제품 본문이 평문으로 전송된다. [실제 증거](DEV-17D_COMPLETION.md#실제-https-검증과-차단-근거) · [Chrome 정책](https://blog.google/security/chrome-now-warns-before-insecure-http-connections/) · [TLS와 HSTS](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Transport_Layer_Security)

| 방식 | HTTPS 전환 | 요청 한도와 비용 | 경로·보안 헤더·오프라인 | 장기 판단 |
| --- | --- | --- | --- | --- |
| A. 기존 `workers.dev` 정적 전용 | `_redirects`의 소스는 경로이며 스킴 조건이 없다. `Always Use HTTPS`는 관리하는 영역 설정이고 기본 주소는 Cloudflare 관리 영역이다. 해당 주소에서 적용 가능한 정적 전용 전환 근거를 확인하지 못했다. | Worker 직접 실행 없이 정적 제공 무료·무제한. 제품 A의 기본 주소에서 별도 비용 없음 | `.html` 유지, CSP·MIME·해시 일치. 평문 제품 제공을 차단하지 못함 | 현재 검증 출처에는 부적합. [정적 리다이렉트](https://developers.cloudflare.com/workers/static-assets/redirects/) · [workers.dev 범위](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) |
| B. 전송 보안 Worker + Static Assets | 모든 경로를 `runWorkerFirst: true`로 먼저 검사한다. HTTP 308, HTTPS는 ASSETS에 위임. 로컬 통과, 실제 기본 주소는 별도 승인 후 검증 | 네트워크 요청마다 코드 호출. Free 100,000회/일, CPU 10 ms/호출. Free 유지 시 월 고정비 ¥0 목표 | 원래 `.html`, 루트 내부 매핑, 헤더 및 오프라인 해시를 로컬에서 보존. 한도 소진 시 Worker 우선 요청 429이며 정적 파일로 대체 제공되지 않음 | **한시적 검증 후보.** 대규모 동시 수업이나 장기 운영 구조 결정에는 실제 호출량과 여유 검증 필요. [라우팅 및 바인딩](https://developers.cloudflare.com/workers/static-assets/binding/) · [정적 요청 과금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Workers 한도](https://developers.cloudflare.com/workers/platform/limits/) |
| C. 사용자 관리 도메인 + 정적 전용 | 관리 영역에서 HTTPS 전환 정책을 적용한 후 평문 실제 응답으로 확인 | 정적 직접 제공 무료·무제한 유지 가능. 기존 보유 도메인을 쓰면 새 구매 비용은 없으며 기존 도메인 유지비가 적용될 수 있음 | 같은 정적 라우팅과 헤더를 구성할 수 있다. 출처가 바뀌면 SW 캐시·저장 접근과 가져오기 동선을 다시 검증해야 함 | 서버 코드가 없는 우선 장기 후보. 이번에는 사용할 관리 도메인과 설정 변경 승인을 전제로 삼지 않는다. [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) |
| D. 다른 무료 정적 호스트 | 예를 들어 GitHub Pages는 HTTPS 강제 옵션, Netlify는 무료 HTTPS를 제공한다. 실제 기본 주소별 첫 HTTP 응답은 검증 대상 | Worker Free 코드 한도는 적용되지 않지만 호스트의 요청·대역폭·빌드나 크레딧 제한을 적용한다. GitHub Pages 월 100 GB 소프트 한도, Netlify Free 월 300 크레딧 | GitHub Pages는 필요한 응답 헤더 구성 근거가 부족하다. Cloudflare Pages의 확장자 제거 리다이렉트는 필수 `.html` 무결성 검증과 충돌한다. Netlify는 정적 커스텀 헤더를 제공하며 경로·캐시·SW를 별도 실측해야 함 | 무료 호스트 변경 후보. 별도 출처, 운영 부담과 한도 검토 필요. [GitHub HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) · [GitHub 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Cloudflare Pages 경로](https://developers.cloudflare.com/pages/configuration/serving-pages/) · [Netlify HTTPS](https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/) · [Netlify 한도](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) · [Netlify 헤더](https://docs.netlify.com/manage/routing/headers/) |

방식 B는 정적 파일 요청 자체의 요금과 별도로 Worker 실행이 계정 한도에 잡힌다. Free의 일일 한도는 UTC 00:00에 초기화된다. HTTP에서 자산을 직접 보내는 예외 경로를 두면 전환을 우회할 수 있으므로 경로별 제외 패턴을 사용하지 않는다. 장기 공개에는 서버 코드 없는 정책 또는 동등한 정적 호스트를 우선 재검토한다. [로컬 검증 결과 및 요청량](DEV-17D_VALIDATION_ENVIRONMENT.md#https-전환-후보의-로컬-검증) · [재활성화 승인안](DEV-17D_ACTIVATION_APPROVAL.md#https-전환-후보-재활성화-승인안)
