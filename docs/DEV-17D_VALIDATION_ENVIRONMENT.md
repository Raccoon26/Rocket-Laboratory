# DEV-17D Cloudflare 검증 환경 사전 검증

2026-12-13 JST의 로컬 사전 판정은 **READY_WITH_LIMITATIONS**였고 정적 전용 실환경은 HTTP 전환 실패로 조기 종료해 당시 **BLOCKED**였다. 미병합 DEV-17C 제품 기준 `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720`을 사용했다. 이전 문서 기준은 `fffe782ad54e16e6748c93877724fed463a1c866`이다. 2026-12-14 JST Secure-A/B의 실제 HTTPS 전환과 오프라인 갱신·원복을 검증해 현재 **READY_WITH_LIMITATIONS**다. M1은 `RELEASE_BLOCKED`다. [실환경 응답](#실환경-secure-a와-secure-b-응답) · [실제 배포 판정](DEV-17D_COMPLETION.md) · [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56) · [활성화 승인서](DEV-17D_ACTIVATION_APPROVAL.md)

## 전용 계정 및 비용

후속 사용자 승인 이후 지정 프로필로 계정 1개와 실제 계정명·ID, `Workers Scripts Write`, 구독 0건을 확인했다. Worker는 배포 전 0개, 비활성화 후 지정 Worker 1개였다. 대시보드에서 Workers Free, 청구서 없음, 과금 화면 `No data`, `rocket-laboratory.workers.dev` 하위 도메인을 확인했다. `No data`는 사용량 0을 증명하지 않는다. [활성화 승인서](DEV-17D_ACTIVATION_APPROVAL.md)

사용자 지정 계정은 `Rocket-Laboratory`이며 검증 후보는 `rocket-laboratory-validation`, 향후 운영 후보는 `rocket-laboratory-production`이다. Account ID는 프로젝트의 Git 무시 경로 `.tmp/rl-dev17d-account.json`에 `accountId` 필드로 고정했다. 설정은 ID의 SHA-256을 대조하고 다른 ID 또는 상충하는 `CLOUDFLARE_ACCOUNT_ID` 입력에서 실패한다. 빌드 출력의 계정 ID 및 리소스 이름도 대조한다. 실제 변경 범위는 검증 Worker 1개와 그 공개 경로에 한정했다. [계정 규칙](../AGENTS.md#cloudflare-전용-계정-운영) · [계정 고정 구성](../deploy/cloudflare/cloudflare.config.ts)

공식 Cloudflare CLI `cf` 1.1.0은 이 프로젝트에서만 사용했다. 최초 로컬 준비 당시 인증 프로필이 없었으며 이후 해당 계정 전용 프로필이 등록됐다. 계정의 실제 이름·ID, 접근 범위, Workers Free와 구독·청구, 하위 도메인, 검증 Worker 상태는 후속 증거에 기록했다. [공식 CLI 인증](https://developers.cloudflare.com/cf/get-started/)

조회는 지정 계정만 읽을 수 있는 전용 인증을 사용한다. 하위 도메인에는 `Workers Metadata Read-Only`를 사용할 수 있다. 계정명·ID, 대상 Worker 조회, 하위 도메인과 청구 상태는 각각 허용된 조회 범위에서 확인한다. 권한이 닿지 않는 청구·요금제 항목은 해당 권한을 가진 전용 계정 관리자 화면에서 확인한다. 다른 Cloudflare 계정 선택, 공용 기본 프로필 변경과 광역 Global API Key 사용은 금지한다. [Workers 하위 도메인 조회](https://developers.cloudflare.com/api/workers/subdomains/methods/get/) · [API 토큰 정책](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)

| 항목 | 2026-12-13 확인한 공식 조건 |
| --- | --- |
| 정적 자산 및 월 고정비 | 직접 제공되는 정적 요청은 무료·무제한이며 별도 정적 저장 비용이 없다. 무료 플랜·기본 주소·유료 서비스 미사용 조건에서 월 ¥0 목표다. 실제 계정 청구는 미검증. [Cloudflare 정적 자산 과금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |
| Worker 코드 실행 한도 | Workers Free에서는 코드 요청 하루 100,000건, 호출 CPU 10 ms, 계정당 Worker 100개. 정적 전용 구성에 사용자 서버 코드와 바인딩이 없다. [Cloudflare 한도](https://developers.cloudflare.com/workers/platform/limits/) |
| 정적 파일 및 버전 | Free는 버전당 정적 파일 20,000개, 파일당 25 MiB. 버전 기본 보존 30일, 최신 100개 및 배포 중인 버전 보존 예외와 원복 가능 버전 조건을 적용한다. 후보의 가장 큰 파일은 WASM 574,461 B다. [Cloudflare 한도](https://developers.cloudflare.com/workers/platform/limits/) |
| 기본 주소 | `workers.dev` 기본 주소 후보. 기존 하위 도메인과 실제 주소는 전용 인증 후 확인한다. 활성화한 주소는 인터넷 공개 접근 후보이며 `noindex`는 접근을 제한하지 않는다. [Cloudflare 기본 주소](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |

GitHub Pages는 비활성 상태를 유지한다. Cloudflare Pages는 헤더 구성 가능성이 있으나 기존 `.html` 리다이렉트와 제품의 `redirect: "error"` 계약을 대조해야 하는 대체 후보다. [호스트 비교](DEPLOYMENT.md#dev-17d-검증용-정적-호스트-비교)

## 로컬 호스트 및 브라우저 검증

| 항목 | 관찰 결과 |
| --- | --- |
| 구현과 CLI 스키마 | 기존 `dist/root` 제품 빌드로 `cf deploy … --dry-run` 성공. CLI 출력의 계정·Worker·라우팅 정책과 80개 디렉터리 파일의 바이트를 대조했다. 사용자 Worker 엔트리포인트, 바인딩, `workers.dev` 및 버전 미리보기는 구성에서 비활성이다. `_headers`·`_redirects`는 제공되지 않는 구성 메타파일이다. [CLI 명령](https://developers.cloudflare.com/cf/projects/) · [정적 설정](https://developers.cloudflare.com/workers/static-assets/) |
| 응답 | 공식 Miniflare 5.20261208.1. `/`는 `index.html`의 동일 바이트로 내부 200 매핑하고 모든 기존 `.html`과 파일의 직접 응답은 200이다. 오프라인 목록 68개를 포함한 78개에서 MIME·바이트·SHA-256 일치, 리다이렉트 0건. 없는 자산·직접 별칭·설정 경로 13개는 HTML 없이 404다. [라우팅](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) · [내부 매핑](https://developers.cloudflare.com/workers/static-assets/redirects/) |
| 헤더·캐시 | 모든 파일과 `/`에서 CSP, 프레이밍 `DENY`, `no-referrer`, `nosniff`, 카메라·마이크·위치 제한 및 `noindex, nofollow` 확인. 해시된 `/assets/`는 1년 `immutable`, SW와 버전 manifest는 `no-cache`, HTML과 기타 기본 자산은 `max-age=0` 재검증이다. [정적 헤더](https://developers.cloudflare.com/workers/static-assets/headers/) |
| 클라이언트 | Windows Chromium 160.0.8195.19, GPU 비활성. CPU Worker와 WASM 실행, Canvas, PNG·CSV 및 VP8 WebM 파일 생성, 인쇄 호출과 Canvas 도표 로드 확인. CSP 위반·외부 요청 0건. 실제 프린터/PDF 열기와 Safari의 CSP·코덱은 별도 검증이다. |
| 버전과 저장 | 제품 후보 A에 68개를 오프라인 준비해 SW scope `/` 확인. B의 `index.html` 누락을 모의해 A 보존 후 정상 B 검증·전환. 기존 A 탭을 보존하고 브라우저를 끝낸 뒤 같은 임시 프로필로 오프라인 재시작했다. 복원한 합성 프로젝트의 실험 기록이 A에서 만든 기록과 동일했다. 로컬 앱 A 원복과 호스트 manifest A 복귀를 각각 확인했다. B는 HTML의 버전 메타와 manifest만 바꾼 합성 후보이며 제품 코드·수치는 동일하다. |
| 개인정보 | SW가 제어하기 전 합성 이전 북마크에서 `?project=…`가 접수된 요청 1건, 새 프래그먼트 및 리로드에서 식별 쿼리 0건, 전체 리퍼러 0건. 브라우저가 첫 로드 후 주소를 정리해도 최초 요청은 호스트에 도달한다. 실제 주소를 복사할 때 새 프래그먼트 링크로 교체하고 이전 링크·로그의 보관 경계를 검토한다. [URL 프래그먼트](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) · [프로젝트 주소 경계](SECURITY_PRIVACY.md#dev-17d-실제-출처의-검증-계획) |

CSP에서 CPU WASM에 필요한 `wasm-unsafe-eval`은 `script-src`에만 사용한다. `data:`는 인쇄 시 그리는 Canvas 도표를 로드하는 `img-src`에 한정한다. Blob 자원은 이미지와 미디어에 한정하며 Worker와 SW는 동일 출처만 허용한다. 초기 시험에서 `data:`를 제외했을 때 인쇄 도표가 로드되지 않아 이미지 지시자를 보완했다. localhost는 브라우저가 허용하는 보안 컨텍스트다. 실제 인증서, 엣지 응답, HTTPS 전환, 실제 프레임 차단과 기기별 호환성은 승인된 출처에서 확인한다. [CSP 스크립트](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) · [CSP Worker](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src) · [보안 컨텍스트](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)

### 재현

정상 절차로 생성한 루트 산출물 `dist/root`와 Playwright Chromium이 필요하다. 별도 도구 경로에 고정 버전 `npm install --prefix .tmp/rl-dev17d-tools --cache .tmp/rl-dev17d-tools/npm-cache --no-save --no-package-lock --no-audit --no-fund node@24.22.0 cf@1.1.0 miniflare@5.20261208.1`을 설치한다. 사용자가 지정한 ID만 프로젝트의 Git 무시 파일에 넣는다. Windows에서는 `.tmp/rl-dev17d-tools/node_modules/node/bin/node.exe scripts/check-cloudflare-validation.mjs`를 실행한다. 검증 스크립트는 loopback과 `--dry-run`으로 시험하고 임시 정적 A/B, 브라우저 프로필과 CLI 출력을 정리한 뒤 JSON으로 결과를 내보낸다. [로컬 검증 코드](../scripts/check-cloudflare-validation.mjs)

## 빌드 자산 증거

제품 후보 A의 전체 78개 파일은 **1,708,485 B**이다. 필수 오프라인 68개의 합산 gzip **551,527 B**는 3 MiB 예산 이내다. 빌드 SHA-256은 경로 정렬된 `[경로, 바이트, 파일 SHA-256]` 배열의 UTF-8 압축 없는 JSON SHA-256이며 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e`다. A manifest 버전은 `65e2c6ee0f6a240d693667a60ec5b1ca14e57ad44c9dc86c9520f40f5011040f`, 합성 B 빌드 다이제스트는 `ecd284cf9619bcbf3f827446df7c26a52d8d90cb1923cd2344165e76ba3904b5`다. `rl-sw.js`와 `offline-release.json`은 오프라인 준비에 사용하는 부트스트랩이며 68개 캐시 목록 밖이다. 승인 PNG·비교 이미지·개발 문서·테스트·인증·브라우저 프로필·실사용 프로젝트와 실험 자료는 빌드 자산 범위에 없다.

| 상대 경로 | 실제 MIME | 바이트 | SHA-256 | 필수 캐시 | HTTP | 리다이렉트 |
| --- | --- | ---: | --- | --- | ---: | --- |
| `assets/analysis-details-Ci4I-EKC.js` | `text/javascript; charset=utf-8` | 35,560 | `1739ca0f7827ebe52ad0ef8e117f795505bc5823db78ca5257a44773053b47bb` | 예 | 200 | 없음 |
| `assets/analysis-panel-BC1QVS0o.js` | `text/javascript; charset=utf-8` | 19,676 | `fd439d54920671bd8ef9daba2d13723eb607e1edca30c662632f4ef48bfcdaaf` | 예 | 200 | 없음 |
| `assets/analysis-panel-D-d5ljg1.css` | `text/css; charset=utf-8` | 1,193 | `f822ab3ee8fa1da715ba0367d9fbc6952f62bf1a0967a5db4dab503e3c6e2929` | 예 | 200 | 없음 |
| `assets/browser-DWVVxzlL.js` | `text/javascript; charset=utf-8` | 18,140 | `31de64b9928b785b0f3e48c968271e2069670fd650068ed097f4a8da28ed6dad` | — | 200 | 없음 |
| `assets/camera-BS7Dho6I.js` | `text/javascript; charset=utf-8` | 6,560 | `f1ecf79bcd473f8a29906c35229edda850b2611bc52f5b966b9bc35b91a673cd` | 예 | 200 | 없음 |
| `assets/camera-targets-BeLj2r54.js` | `text/javascript; charset=utf-8` | 1,470 | `429eccb41286fdcb7fb0e2f1970a604ec664511ba663041b9e65baea4bfa61b1` | 예 | 200 | 없음 |
| `assets/camera-workspace-8xEtQHTa.css` | `text/css; charset=utf-8` | 750 | `88e83c6968897ee7271961c95f602ccebf96d3a4bdd03c65a5386d1276505e4b` | 예 | 200 | 없음 |
| `assets/camera-workspace-l10puOm_.js` | `text/javascript; charset=utf-8` | 11,555 | `ea16429b69878d6c88882d5114548ad6a87832a3b84f262b67146cc6711cce5d` | 예 | 200 | 없음 |
| `assets/canvas-D7zMAiSz.js` | `text/javascript; charset=utf-8` | 28,350 | `c6eeb74136589b3e3e20ae723060bc1c74bf3ef7649eb24805512143bfe46426` | 예 | 200 | 없음 |
| `assets/compute-client-BdUsQF5s.js` | `text/javascript; charset=utf-8` | 3,625 | `346c317b9942057026934773768173385a36233c0a111f4407f360058c3f90ca` | — | 200 | 없음 |
| `assets/compute.worker-BZeIpP9c.js` | `text/javascript; charset=utf-8` | 15,495 | `6c83c5bb0d50f0e05970e21ce3f747f3af4648f890a7f2bd14be07498e37e7dd` | — | 200 | 없음 |
| `assets/cpu-BT9CY7H_.js` | `text/javascript; charset=utf-8` | 7,101 | `5a9472e5dea4b3ea6dacc2655c80f2063828713bcd7b042e2eef6fd542443353` | 예 | 200 | 없음 |
| `assets/cpu-check-C5GHBz2u.js` | `text/javascript; charset=utf-8` | 179 | `9b9a6499f89bdb1a3b4c121bbb9b3745b2b5aa1327db8d78ad977a60c22d8079` | 예 | 200 | 없음 |
| `assets/cpu-client-D_YJD1-J.js` | `text/javascript; charset=utf-8` | 7,640 | `1f7d45337032667ba8355692eb4ea0e4b5957c515af8e497f776601cf7fe58fb` | 예 | 200 | 없음 |
| `assets/cpu.worker-BNk1Lxug.js` | `text/javascript; charset=utf-8` | 30,685 | `2414a13874005ade9c9414fbe468d861f739c283365e2b591aa50220fc2693cb` | 예 | 200 | 없음 |
| `assets/diagnostic-page-ZMqzgUMW.js` | `text/javascript; charset=utf-8` | 576 | `3714cb6372c52587bcea867aa0a5e083aa14a0e7a142e8db35f5f184498cc11f` | 예 | 200 | 없음 |
| `assets/engine-Bgv0HI7T.wasm` | `application/wasm` | 574,461 | `2ff6d692b9bab2c774c197b1ba9b5502a435a89a74ed606b74043a7569c1c35e` | 예 | 200 | 없음 |
| `assets/engine-education-Dh-obmrk.js` | `text/javascript; charset=utf-8` | 18,458 | `25a0632bb7a86ac17d946e3f6f9ae54b184ec21f97b1a284bbe7ecef2187edac` | 예 | 200 | 없음 |
| `assets/experiment-catalog-BpFhMOO0.js` | `text/javascript; charset=utf-8` | 5,121 | `5dd58aa33228ce4ef7539e26f7c8482fd182534d4c6bd17fd209abc7d92d78e2` | 예 | 200 | 없음 |
| `assets/experiment-review-h28lLEjB.js` | `text/javascript; charset=utf-8` | 11,278 | `26101cef95cd34feb377bca86cf95c424198311975b2a546c9daecd5ac32992b` | 예 | 200 | 없음 |
| `assets/experiments-C4zcqV6S.js` | `text/javascript; charset=utf-8` | 19,860 | `633edbd98a912ae2f04ef65d3885e8a3590bccc83bdd53eb480a12782b661cd2` | 예 | 200 | 없음 |
| `assets/foundation-CN3pYSzs.wasm` | `application/wasm` | 131 | `5294a79e1afb9d74d4ec9aff47ea08506f4c8ada421513d947f0fe689c470ec5` | 예 | 200 | 없음 |
| `assets/foundation-client-CVENoIk9.js` | `text/javascript; charset=utf-8` | 660 | `692a744fda7d1ba58565243ebdef875c873d889f0fbe27c7703809c714942fc7` | 예 | 200 | 없음 |
| `assets/foundation.worker-61TAYCVC.js` | `text/javascript; charset=utf-8` | 472 | `9409443452ac2ad6631d0b8402886dd0c2a5594bb0f933e63c15850653fce668` | 예 | 200 | 없음 |
| `assets/gpu-check-CrnripJY.js` | `text/javascript; charset=utf-8` | 1,717 | `0910561b9d95d5c4e234b1feff11ab81afbf172209ae69582ffa90c586860ab0` | — | 200 | 없음 |
| `assets/index-CqhYsDK3.js` | `text/javascript; charset=utf-8` | 6,133 | `05077ecaf7b658d361b8bf158e37de4f44dada0c961bba3033ee2ed6e34bb306` | 예 | 200 | 없음 |
| `assets/input-check-BUCmUs5I.css` | `text/css; charset=utf-8` | 3,912 | `f88e6efd0521d5ed96ec5d0464c70dce019cdc19afd6fb57f7b7db39c05c3010` | 예 | 200 | 없음 |
| `assets/input-check-DWisFxEo.js` | `text/javascript; charset=utf-8` | 10,703 | `78ccbbc4868fab50b1e5b59cf54b9613cc014ab6a0f585cc80e88cfe53034238` | 예 | 200 | 없음 |
| `assets/input-draft-CUpCd_Av.css` | `text/css; charset=utf-8` | 334 | `b00b682c2d239732e37caaaef2af4f35c1162aa40311752a25db439488b66144` | 예 | 200 | 없음 |
| `assets/input-draft-_7dDG0Yj.js` | `text/javascript; charset=utf-8` | 3,645 | `d78cf64c53702a8705c95987048fd58c262e2e42bae8f662bb1300b81fec4f2c` | 예 | 200 | 없음 |
| `assets/inputs-B096aAZt.js` | `text/javascript; charset=utf-8` | 22,445 | `6827f9087097fbae3bdbd79e150ac00ea789e1e79aaec1c1f0d37a1bfee74e9d` | 예 | 200 | 없음 |
| `assets/inputs-C8pErZAV.js` | `text/javascript; charset=utf-8` | 11,614 | `e46b086a7bf0ee98aad3758f8447c5fa93d6e7f043e7ea7c63e79339b33159d8` | 예 | 200 | 없음 |
| `assets/inspect.worker-C6AJDut8.js` | `text/javascript; charset=utf-8` | 8,370 | `d380e9cf30ba2a3e4444df70d72665854bd5786aa525224fd33d9d7e449778e4` | — | 200 | 없음 |
| `assets/kernel-simd-EydbXJtn.wasm` | `application/wasm` | 17,154 | `3fc1b3bb97ed444289f3b3b019d187332e83b7998ac72bdd23f52e3ecbc806b9` | — | 200 | 없음 |
| `assets/launch-check-CferXtRU.js` | `text/javascript; charset=utf-8` | 532 | `c7dcb723c5df342357ec72631d27582ebff46f9e85955e4bc0764c04daff4832` | 예 | 200 | 없음 |
| `assets/launch-review-BErg-gAu.js` | `text/javascript; charset=utf-8` | 33,209 | `cc5900fe9d654c18a860fe294bbb993d865136069a3703723667d3dfe7abc14f` | 예 | 200 | 없음 |
| `assets/launch-review-t4AR20h8.css` | `text/css; charset=utf-8` | 2,373 | `63c8173bd8a4cc54160febb4afefbe6022dc49807024418454488c15ad786729` | 예 | 200 | 없음 |
| `assets/preload-helper-DdBB-4Xk.js` | `text/javascript; charset=utf-8` | 1,717 | `62071cf06e38e777396120fa124a1405ee36caea586d91981f3cc4f29fcea031` | 예 | 200 | 없음 |
| `assets/project-library-D7qHjuF5.css` | `text/css; charset=utf-8` | 524 | `4e8eaf5cbec5ef776bc44db7d77453b057536200911b305a24a767e7857e778b` | 예 | 200 | 없음 |
| `assets/project-library-qyl_K6va.js` | `text/javascript; charset=utf-8` | 137,018 | `6acb001a2111f84b13a2d5fc94dc68ab107c20e37c8b4a64942efaf5f8941aba` | 예 | 200 | 없음 |
| `assets/render-check-C1DZlat2.js` | `text/javascript; charset=utf-8` | 376 | `10fc34a8b7c0b79322cf4c3c14ea289b264a2f7067baccdee70d00f72eceb5a4` | 예 | 200 | 없음 |
| `assets/render-check-DYbuSrAn.css` | `text/css; charset=utf-8` | 3,440 | `6cfa8320a6629f3b03b44f90d0b4974d2f4c95095685889b14b4d9fdcfd8e30a` | 예 | 200 | 없음 |
| `assets/render-check-sBvvsd6E.js` | `text/javascript; charset=utf-8` | 21,030 | `8477c3e6c59919b6ddd4e3d16a557485f24dcbba697412a0e911c2f0af032ff1` | 예 | 200 | 없음 |
| `assets/render-experiment-BFYLn7D0.js` | `text/javascript; charset=utf-8` | 2,433 | `a8ba66194a913a59585640401ace472b30f9d7c50e7709a82ff7ea51757831f9` | 예 | 200 | 없음 |
| `assets/replay-media-C7yEjKTZ.css` | `text/css; charset=utf-8` | 6,167 | `330e7a96ed0676b05a8d7fc04807f87a515f4156c493ac6546fd38b694154cc7` | 예 | 200 | 없음 |
| `assets/replay-media-CSPT1aaG.js` | `text/javascript; charset=utf-8` | 17,054 | `a2f29ea951c3d333bcb12ead651ef56f9c94c4bc883935ff5792642b01998138` | 예 | 200 | 없음 |
| `assets/replay-panel-CEHu_nWn.js` | `text/javascript; charset=utf-8` | 29,299 | `c9ca53dae662032a4fa472836357a5c415f9f06ea26b234e4fd4380312290f3d` | 예 | 200 | 없음 |
| `assets/rolldown-runtime-DRW34idl.js` | `text/javascript; charset=utf-8` | 299 | `8739228c365a1e470365d6f0c662977553b7b5c500f8c08a7d4bf34457510027` | 예 | 200 | 없음 |
| `assets/scene-B0-bxwr8.js` | `text/javascript; charset=utf-8` | 1,481 | `29e109298d8959f01d76a844314fb52e5cec7845b7a1a789d4e0b475a1784e3a` | 예 | 200 | 없음 |
| `assets/science-library-BNLZk0TB.css` | `text/css; charset=utf-8` | 1,079 | `385078c35a0c22d17de292518b29bb2f30c370c31193836d9ae4072cb3b9502b` | 예 | 200 | 없음 |
| `assets/science-library-WgQprglL.js` | `text/javascript; charset=utf-8` | 36,237 | `883df6cd1df1c94d361e1a1b60ae832c24a049361068c09b24e8c2f1c8569401` | 예 | 200 | 없음 |
| `assets/science-link-DKb5I7mA.js` | `text/javascript; charset=utf-8` | 7,593 | `d77f4d8328ca1ce4adfb48c78ee80022eb80af4789ac82dcb2f4829307b2f2a3` | 예 | 200 | 없음 |
| `assets/science-link-panel-CS4qbLX_.js` | `text/javascript; charset=utf-8` | 7,694 | `e36ee5aa4e58ded6ff86e11fa040df66cb11b63d8219eeb4018a3d22205bc075` | 예 | 200 | 없음 |
| `assets/science-link-panel-IoT4_pvB.css` | `text/css; charset=utf-8` | 1,630 | `69b46091f14cd3677cfdee081c414f075167d71b80e09f3c91f2230ffae6a3af` | 예 | 200 | 없음 |
| `assets/site-shell-C3wa1ICw.css` | `text/css; charset=utf-8` | 27,943 | `eec1b962e6ae4d02318e50ff42588da583d4ff97a6a53d91333d1a654814ba12` | 예 | 200 | 없음 |
| `assets/site-shell-CIA3VwB2.js` | `text/javascript; charset=utf-8` | 284,309 | `06d3566dcf18e00f5c7a96b037dab6f671c1b4441ad338913450e1152d8b40f7` | 예 | 200 | 없음 |
| `assets/style-BHIpw6L9.css` | `text/css; charset=utf-8` | 321 | `105a8f250fc912a2bd18dc8e408d641e20eaa483101f16530121ceed9428518f` | 예 | 200 | 없음 |
| `assets/synthetic-BHTmz_jr.js` | `text/javascript; charset=utf-8` | 932 | `f1fa3b566ffe17eb1431d5c5f6bd8105c7933888ee7b2b78dd9a71670361df44` | 예 | 200 | 없음 |
| `assets/use-vehicle-history-BPv_dE2A.js` | `text/javascript; charset=utf-8` | 21,719 | `a29efd2a2d4d7c37849092364e316767d33b905370fe7e1c0344e43739683b23` | 예 | 200 | 없음 |
| `assets/vehicle-check-BgUdBhJS.js` | `text/javascript; charset=utf-8` | 72,016 | `087179944c970fb5ad150499dbeaa6a135dcbcd90a4fe7e83c224bc5afe80c89` | 예 | 200 | 없음 |
| `assets/vehicle-check-Dq19Pezy.css` | `text/css; charset=utf-8` | 5,632 | `13d1a4b53a4669d2d557ad7250fed51731d87397e8a91ef680163e12efd1f049` | 예 | 200 | 없음 |
| `assets/vehicle-history-B_IX7pRj.js` | `text/javascript; charset=utf-8` | 6,840 | `66cad52f3a431f1ba97397cb65ee9bb432a8f347bf1136f74d89eb80882f27bf` | 예 | 200 | 없음 |
| `assets/vehicle-history-panel-BABRx4F4.js` | `text/javascript; charset=utf-8` | 13,302 | `edded7c846975416584befe7cb3bd2207e3e25ba03c3cf8f7f1872d8ebb2a7e2` | 예 | 200 | 없음 |
| `assets/vehicle-history-panel-CNBF1V5K.css` | `text/css; charset=utf-8` | 1,515 | `f0d03f950bfda2e118b68141acc7b17453c8450c802a78968a075fe4c6a5a0bf` | 예 | 200 | 없음 |
| `assets/webgpu-BHkMhZp2.js` | `text/javascript; charset=utf-8` | 8,758 | `2a6bfefebdeef8c10fc9ca8debda4718d250f5f4bd410ccab6d7740d8932c9ee` | — | 200 | 없음 |
| `cpu-check.html` | `text/html; charset=utf-8` | 1,251 | `e008e4ab4c032d592869da8743b64e7b25a735940fc4305e80c9790079af8de2` | 예 | 200 | 없음 |
| `gpu-check.html` | `text/html; charset=utf-8` | 1,104 | `332ac390e28710dacc5315230eeca537b8e8107df28ee8ceae81ce8925a73f3a` | — | 200 | 없음 |
| `icon-192.png` | `image/png` | 1,155 | `9221a865eb4ed0197fbbfb71c7d8bd0f7dd508f7c43b6d1d9c1b09e440354dfd` | 예 | 200 | 없음 |
| `icon-512.png` | `image/png` | 3,947 | `50ce48052e0ff00547a2bcc5387bc562b0d59c79be0d3c318c0463693879f984` | 예 | 200 | 없음 |
| `index.html` | `text/html; charset=utf-8` | 1,491 | `182bc61099608ae1331c013c5322ceae0b390183661ca5a268f96279d29b4d36` | 예 | 200 | 없음 |
| `input-check.html` | `text/html; charset=utf-8` | 1,547 | `4bffa658bb9d6f0794987811fa39abfe64079f8922aae6bfdfd3d4019e0422a6` | 예 | 200 | 없음 |
| `launch-check.html` | `text/html; charset=utf-8` | 2,602 | `241fe8e747d7f0650e0c98ad415d675f15da64eae5ee5699168ac5d5066f4f14` | 예 | 200 | 없음 |
| `offline-release.json` | `application/json` | 13,914 | `e973f160221fcf3ebef75ef46b84244b92211a4ecddfb14d1678c6805f68ddf5` | — | 200 | 없음 |
| `render-check.html` | `text/html; charset=utf-8` | 2,409 | `093ae4515e304cf7b8e0306e4a5439608e023ddb47f3ec44f2c0f1f974024235` | 예 | 200 | 없음 |
| `rl-sw.js` | `text/javascript; charset=utf-8` | 15,808 | `5718a2fa109b22deaf7e506dbd123a072c880575041b7ffdc69a7b406a0a9be1` | — | 200 | 없음 |
| `rocket.webmanifest` | `application/manifest+json` | 341 | `4e74100b2f22b42343c0f5a6e939e48088bb649f9124c25941fb187d29006abd` | 예 | 200 | 없음 |
| `science-library.html` | `text/html; charset=utf-8` | 1,344 | `a800d21e65865a248ba2c975671a175cd6bc44d4a9458a6928071edf2ac6ba4a` | 예 | 200 | 없음 |
| `vehicle-check.html` | `text/html; charset=utf-8` | 2,077 | `d6e21029ff5a4e534634ed07a9fc9cbe8dbbc802a8cd08740fb80ccfa52c10b7` | 예 | 200 | 없음 |

## 회귀 및 작업 공간

기존 오프라인 브라우저 테스트 11개 중 10개 통과. Windows Playwright Chromium에서 기존 `/Rocket-Laboratory/` 하위 빌드의 영구 프로필 시험은 오프라인 준비 화면이 `idle`로 돌아오는 상태에서 시간 초과했고, 전체 Chromium으로 단독 재현했다. 기존 비교 브라우저 Edge 159.0.4402.55에서는 같은 하위 경로 시험이 통과했다. 두 정적 변형의 manifest 파일 해시는 일치했다. Cloudflare 루트의 신규 Chromium 영구 프로필 시험은 별도로 통과했다. 기존 Chromium 하위 경로의 원인은 미확정이며 이번 단계에서는 제품 코드나 기존 시험을 수정하지 않았다. 504개 기본 회귀·선택 계측 3개와 기존 장시간 증거는 제품 기준 기록에서 확인한다. [DEV-17C 증거](DEV-17C_COMPLETION.md#dev-17c-성능-및-안정성-보완)

로컬 검사에서 지정 계정 허용·누락 및 불일치 거부 3건, 변경된 문서 링크·앵커 30건, 승인 디자인 PNG 90장 및 체크섬 120건, 요구사항 129개와 DEV 식별자 49개를 확인했다. ESLint 및 Git 공백 검사를 통과했다. 기존 다섯 언어의 1,242개 키, 26개 `UNVERIFIED`·7개 `LIMITED`와 GPU 승인 0건, `.rlproject v2`·`.rlflight v1` 계약은 제품 기준과 동일하다. 최신 Foundation 결과는 PR의 해당 커밋 검사를 따른다.

| 동일 경로 정리 전후 | 전 파일 / 바이트 | 후 파일 / 바이트 |
| --- | ---: | ---: |
| 최종 A/B·CLI·임시 프로필 실행 경로와 인벤토리 변환용 JSON | 615 / 19,787,426 B | 0 / 0 B |
| 초기 CLI 확인용 `.tmp/rl-dev17d-cli-probe` | 9 / 5,203 B | 9 / 5,203 B |
| 추가 도구 다운로드 캐시 `.tmp/rl-dev17d-tools/npm-cache` | 219 / 142,985,718 B | 219 / 142,985,718 B |
| 이전 내레이터 및 중단된 반복 프로필 3개 | 907 / 55,900,201 B | 907 / 55,900,201 B |
| Rust target 및 증분 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

확인한 확보량은 **615개·19,787,426 B**다. 초기 CLI 임시 경로와 다운로드 캐시의 표준 재귀 삭제는 실행 정책에서 거부됐다. 앞선 DEV의 차단 경로는 [기존 기록](DEV-17C_COMPLETION.md#보완-작업의-생성물)을 유지했다. 설치된 로컬 검증 도구, Git 무시 계정 설정, 제품 루트·하위 빌드, Rust 캐시와 사용자 파일은 보존했다. Rust 캐시의 마지막 정리는 필수 게이트와 main 병합·동기화 뒤에 진행한다.

## 실제 HTTPS 응답

A 배포 직후 외부에서 확인했다. TLS 1.3, 신뢰된 인증서와 호스트 일치, 루트 내부 200, 원래 HTML 주소와 78개 응답의 MIME·바이트·SHA-256 및 캐시를 검증했다. 실제 MIME의 기본값에는 로컬 Miniflare에서 관찰한 일부 UTF-8 매개변수가 없었다. HTTPS 정적 헤더는 일치했다. 평문 HTTP에서 제품 HTML이 리다이렉트 없이 200을 반환한 결과는 실패다. 외부 사용자 시험 전 공개 경로를 비활성화했다. [실제 배포 판정](DEV-17D_COMPLETION.md)

| 상대 경로 | 실제 HTTPS MIME | 바이트 | SHA-256 | HTTP 상태 | 리다이렉트 | 필수 캐시 | Cache-Control |
| --- | --- | ---: | --- | ---: | --- | --- | --- |
| `assets/analysis-details-Ci4I-EKC.js` | `text/javascript` | 35,560 | `1739ca0f7827ebe52ad0ef8e117f795505bc5823db78ca5257a44773053b47bb` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/analysis-panel-BC1QVS0o.js` | `text/javascript` | 19,676 | `fd439d54920671bd8ef9daba2d13723eb607e1edca30c662632f4ef48bfcdaaf` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/analysis-panel-D-d5ljg1.css` | `text/css` | 1,193 | `f822ab3ee8fa1da715ba0367d9fbc6952f62bf1a0967a5db4dab503e3c6e2929` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/browser-DWVVxzlL.js` | `text/javascript` | 18,140 | `31de64b9928b785b0f3e48c968271e2069670fd650068ed097f4a8da28ed6dad` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/camera-BS7Dho6I.js` | `text/javascript` | 6,560 | `f1ecf79bcd473f8a29906c35229edda850b2611bc52f5b966b9bc35b91a673cd` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/camera-targets-BeLj2r54.js` | `text/javascript` | 1,470 | `429eccb41286fdcb7fb0e2f1970a604ec664511ba663041b9e65baea4bfa61b1` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/camera-workspace-8xEtQHTa.css` | `text/css` | 750 | `88e83c6968897ee7271961c95f602ccebf96d3a4bdd03c65a5386d1276505e4b` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/camera-workspace-l10puOm_.js` | `text/javascript` | 11,555 | `ea16429b69878d6c88882d5114548ad6a87832a3b84f262b67146cc6711cce5d` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/canvas-D7zMAiSz.js` | `text/javascript` | 28,350 | `c6eeb74136589b3e3e20ae723060bc1c74bf3ef7649eb24805512143bfe46426` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/compute-client-BdUsQF5s.js` | `text/javascript` | 3,625 | `346c317b9942057026934773768173385a36233c0a111f4407f360058c3f90ca` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/compute.worker-BZeIpP9c.js` | `text/javascript` | 15,495 | `6c83c5bb0d50f0e05970e21ce3f747f3af4648f890a7f2bd14be07498e37e7dd` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/cpu-BT9CY7H_.js` | `text/javascript` | 7,101 | `5a9472e5dea4b3ea6dacc2655c80f2063828713bcd7b042e2eef6fd542443353` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/cpu-check-C5GHBz2u.js` | `text/javascript` | 179 | `9b9a6499f89bdb1a3b4c121bbb9b3745b2b5aa1327db8d78ad977a60c22d8079` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/cpu-client-D_YJD1-J.js` | `text/javascript` | 7,640 | `1f7d45337032667ba8355692eb4ea0e4b5957c515af8e497f776601cf7fe58fb` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/cpu.worker-BNk1Lxug.js` | `text/javascript` | 30,685 | `2414a13874005ade9c9414fbe468d861f739c283365e2b591aa50220fc2693cb` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/diagnostic-page-ZMqzgUMW.js` | `text/javascript` | 576 | `3714cb6372c52587bcea867aa0a5e083aa14a0e7a142e8db35f5f184498cc11f` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/engine-Bgv0HI7T.wasm` | `application/wasm` | 574,461 | `2ff6d692b9bab2c774c197b1ba9b5502a435a89a74ed606b74043a7569c1c35e` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/engine-education-Dh-obmrk.js` | `text/javascript` | 18,458 | `25a0632bb7a86ac17d946e3f6f9ae54b184ec21f97b1a284bbe7ecef2187edac` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/experiment-catalog-BpFhMOO0.js` | `text/javascript` | 5,121 | `5dd58aa33228ce4ef7539e26f7c8482fd182534d4c6bd17fd209abc7d92d78e2` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/experiment-review-h28lLEjB.js` | `text/javascript` | 11,278 | `26101cef95cd34feb377bca86cf95c424198311975b2a546c9daecd5ac32992b` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/experiments-C4zcqV6S.js` | `text/javascript` | 19,860 | `633edbd98a912ae2f04ef65d3885e8a3590bccc83bdd53eb480a12782b661cd2` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/foundation-CN3pYSzs.wasm` | `application/wasm` | 131 | `5294a79e1afb9d74d4ec9aff47ea08506f4c8ada421513d947f0fe689c470ec5` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/foundation-client-CVENoIk9.js` | `text/javascript` | 660 | `692a744fda7d1ba58565243ebdef875c873d889f0fbe27c7703809c714942fc7` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/foundation.worker-61TAYCVC.js` | `text/javascript` | 472 | `9409443452ac2ad6631d0b8402886dd0c2a5594bb0f933e63c15850653fce668` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/gpu-check-CrnripJY.js` | `text/javascript` | 1,717 | `0910561b9d95d5c4e234b1feff11ab81afbf172209ae69582ffa90c586860ab0` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/index-CqhYsDK3.js` | `text/javascript` | 6,133 | `05077ecaf7b658d361b8bf158e37de4f44dada0c961bba3033ee2ed6e34bb306` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/input-check-BUCmUs5I.css` | `text/css` | 3,912 | `f88e6efd0521d5ed96ec5d0464c70dce019cdc19afd6fb57f7b7db39c05c3010` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/input-check-DWisFxEo.js` | `text/javascript` | 10,703 | `78ccbbc4868fab50b1e5b59cf54b9613cc014ab6a0f585cc80e88cfe53034238` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/input-draft-CUpCd_Av.css` | `text/css` | 334 | `b00b682c2d239732e37caaaef2af4f35c1162aa40311752a25db439488b66144` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/input-draft-_7dDG0Yj.js` | `text/javascript` | 3,645 | `d78cf64c53702a8705c95987048fd58c262e2e42bae8f662bb1300b81fec4f2c` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/inputs-B096aAZt.js` | `text/javascript` | 22,445 | `6827f9087097fbae3bdbd79e150ac00ea789e1e79aaec1c1f0d37a1bfee74e9d` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/inputs-C8pErZAV.js` | `text/javascript` | 11,614 | `e46b086a7bf0ee98aad3758f8447c5fa93d6e7f043e7ea7c63e79339b33159d8` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/inspect.worker-C6AJDut8.js` | `text/javascript` | 8,370 | `d380e9cf30ba2a3e4444df70d72665854bd5786aa525224fd33d9d7e449778e4` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/kernel-simd-EydbXJtn.wasm` | `application/wasm` | 17,154 | `3fc1b3bb97ed444289f3b3b019d187332e83b7998ac72bdd23f52e3ecbc806b9` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `assets/launch-check-CferXtRU.js` | `text/javascript` | 532 | `c7dcb723c5df342357ec72631d27582ebff46f9e85955e4bc0764c04daff4832` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/launch-review-BErg-gAu.js` | `text/javascript` | 33,209 | `cc5900fe9d654c18a860fe294bbb993d865136069a3703723667d3dfe7abc14f` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/launch-review-t4AR20h8.css` | `text/css` | 2,373 | `63c8173bd8a4cc54160febb4afefbe6022dc49807024418454488c15ad786729` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/preload-helper-DdBB-4Xk.js` | `text/javascript` | 1,717 | `62071cf06e38e777396120fa124a1405ee36caea586d91981f3cc4f29fcea031` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/project-library-D7qHjuF5.css` | `text/css` | 524 | `4e8eaf5cbec5ef776bc44db7d77453b057536200911b305a24a767e7857e778b` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/project-library-qyl_K6va.js` | `text/javascript` | 137,018 | `6acb001a2111f84b13a2d5fc94dc68ab107c20e37c8b4a64942efaf5f8941aba` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/render-check-C1DZlat2.js` | `text/javascript` | 376 | `10fc34a8b7c0b79322cf4c3c14ea289b264a2f7067baccdee70d00f72eceb5a4` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/render-check-DYbuSrAn.css` | `text/css` | 3,440 | `6cfa8320a6629f3b03b44f90d0b4974d2f4c95095685889b14b4d9fdcfd8e30a` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/render-check-sBvvsd6E.js` | `text/javascript` | 21,030 | `8477c3e6c59919b6ddd4e3d16a557485f24dcbba697412a0e911c2f0af032ff1` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/render-experiment-BFYLn7D0.js` | `text/javascript` | 2,433 | `a8ba66194a913a59585640401ace472b30f9d7c50e7709a82ff7ea51757831f9` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/replay-media-C7yEjKTZ.css` | `text/css` | 6,167 | `330e7a96ed0676b05a8d7fc04807f87a515f4156c493ac6546fd38b694154cc7` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/replay-media-CSPT1aaG.js` | `text/javascript` | 17,054 | `a2f29ea951c3d333bcb12ead651ef56f9c94c4bc883935ff5792642b01998138` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/replay-panel-CEHu_nWn.js` | `text/javascript` | 29,299 | `c9ca53dae662032a4fa472836357a5c415f9f06ea26b234e4fd4380312290f3d` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/rolldown-runtime-DRW34idl.js` | `text/javascript` | 299 | `8739228c365a1e470365d6f0c662977553b7b5c500f8c08a7d4bf34457510027` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/scene-B0-bxwr8.js` | `text/javascript` | 1,481 | `29e109298d8959f01d76a844314fb52e5cec7845b7a1a789d4e0b475a1784e3a` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/science-library-BNLZk0TB.css` | `text/css` | 1,079 | `385078c35a0c22d17de292518b29bb2f30c370c31193836d9ae4072cb3b9502b` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/science-library-WgQprglL.js` | `text/javascript` | 36,237 | `883df6cd1df1c94d361e1a1b60ae832c24a049361068c09b24e8c2f1c8569401` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/science-link-DKb5I7mA.js` | `text/javascript` | 7,593 | `d77f4d8328ca1ce4adfb48c78ee80022eb80af4789ac82dcb2f4829307b2f2a3` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/science-link-panel-CS4qbLX_.js` | `text/javascript` | 7,694 | `e36ee5aa4e58ded6ff86e11fa040df66cb11b63d8219eeb4018a3d22205bc075` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/science-link-panel-IoT4_pvB.css` | `text/css` | 1,630 | `69b46091f14cd3677cfdee081c414f075167d71b80e09f3c91f2230ffae6a3af` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/site-shell-C3wa1ICw.css` | `text/css` | 27,943 | `eec1b962e6ae4d02318e50ff42588da583d4ff97a6a53d91333d1a654814ba12` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/site-shell-CIA3VwB2.js` | `text/javascript` | 284,309 | `06d3566dcf18e00f5c7a96b037dab6f671c1b4441ad338913450e1152d8b40f7` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/style-BHIpw6L9.css` | `text/css` | 321 | `105a8f250fc912a2bd18dc8e408d641e20eaa483101f16530121ceed9428518f` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/synthetic-BHTmz_jr.js` | `text/javascript` | 932 | `f1fa3b566ffe17eb1431d5c5f6bd8105c7933888ee7b2b78dd9a71670361df44` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/use-vehicle-history-BPv_dE2A.js` | `text/javascript` | 21,719 | `a29efd2a2d4d7c37849092364e316767d33b905370fe7e1c0344e43739683b23` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/vehicle-check-BgUdBhJS.js` | `text/javascript` | 72,016 | `087179944c970fb5ad150499dbeaa6a135dcbcd90a4fe7e83c224bc5afe80c89` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/vehicle-check-Dq19Pezy.css` | `text/css` | 5,632 | `13d1a4b53a4669d2d557ad7250fed51731d87397e8a91ef680163e12efd1f049` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/vehicle-history-B_IX7pRj.js` | `text/javascript` | 6,840 | `66cad52f3a431f1ba97397cb65ee9bb432a8f347bf1136f74d89eb80882f27bf` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/vehicle-history-panel-BABRx4F4.js` | `text/javascript` | 13,302 | `edded7c846975416584befe7cb3bd2207e3e25ba03c3cf8f7f1872d8ebb2a7e2` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/vehicle-history-panel-CNBF1V5K.css` | `text/css` | 1,515 | `f0d03f950bfda2e118b68141acc7b17453c8450c802a78968a075fe4c6a5a0bf` | 200 | 없음 | 예 | `public, max-age=31536000, immutable` |
| `assets/webgpu-BHkMhZp2.js` | `text/javascript` | 8,758 | `2a6bfefebdeef8c10fc9ca8debda4718d250f5f4bd410ccab6d7740d8932c9ee` | 200 | 없음 | — | `public, max-age=31536000, immutable` |
| `cpu-check.html` | `text/html` | 1,251 | `e008e4ab4c032d592869da8743b64e7b25a735940fc4305e80c9790079af8de2` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `gpu-check.html` | `text/html` | 1,104 | `332ac390e28710dacc5315230eeca537b8e8107df28ee8ceae81ce8925a73f3a` | 200 | 없음 | — | `public, max-age=0, must-revalidate` |
| `icon-192.png` | `image/png` | 1,155 | `9221a865eb4ed0197fbbfb71c7d8bd0f7dd508f7c43b6d1d9c1b09e440354dfd` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `icon-512.png` | `image/png` | 3,947 | `50ce48052e0ff00547a2bcc5387bc562b0d59c79be0d3c318c0463693879f984` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `index.html` | `text/html` | 1,491 | `182bc61099608ae1331c013c5322ceae0b390183661ca5a268f96279d29b4d36` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `input-check.html` | `text/html` | 1,547 | `4bffa658bb9d6f0794987811fa39abfe64079f8922aae6bfdfd3d4019e0422a6` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `launch-check.html` | `text/html` | 2,602 | `241fe8e747d7f0650e0c98ad415d675f15da64eae5ee5699168ac5d5066f4f14` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `offline-release.json` | `application/json` | 13,914 | `e973f160221fcf3ebef75ef46b84244b92211a4ecddfb14d1678c6805f68ddf5` | 200 | 없음 | — | `no-cache` |
| `render-check.html` | `text/html` | 2,409 | `093ae4515e304cf7b8e0306e4a5439608e023ddb47f3ec44f2c0f1f974024235` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `rl-sw.js` | `text/javascript` | 15,808 | `5718a2fa109b22deaf7e506dbd123a072c880575041b7ffdc69a7b406a0a9be1` | 200 | 없음 | — | `no-cache` |
| `rocket.webmanifest` | `application/manifest+json` | 341 | `4e74100b2f22b42343c0f5a6e939e48088bb649f9124c25941fb187d29006abd` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `science-library.html` | `text/html` | 1,344 | `a800d21e65865a248ba2c975671a175cd6bc44d4a9458a6928071edf2ac6ba4a` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |
| `vehicle-check.html` | `text/html` | 2,077 | `d6e21029ff5a4e534634ed07a9fc9cbe8dbbc802a8cd08740fb80ccfa52c10b7` | 200 | 없음 | 예 | `public, max-age=0, must-revalidate` |

존재하지 않는 경로와 비공개 설정은 아래와 같이 응답했다.

| 상대 경로 | HTTPS 상태 | MIME | 본문 바이트 |
| --- | ---: | --- | ---: |
| `missing` | 404 | 없음 | 0 |
| `missing.html` | 404 | 없음 | 0 |
| `assets/missing.js` | 404 | 없음 | 0 |
| `assets/missing.css` | 404 | 없음 | 0 |
| `assets/missing.wasm` | 404 | 없음 | 0 |
| `assets/missing.worker.js` | 404 | 없음 | 0 |
| `vehicle-check` | 404 | 없음 | 0 |
| `index` | 404 | 없음 | 0 |
| `_headers` | 404 | 없음 | 0 |
| `_redirects` | 404 | 없음 | 0 |
| `cloudflare.config.ts` | 404 | 없음 | 0 |
| `.git/config` | 404 | 없음 | 0 |
| `docs/DEPLOYMENT.md` | 404 | 없음 | 0 |

## HTTPS 전환 후보의 로컬 검증

`cf` 1.1.0의 프로그램 설정과 Build Output 작성 도구를 기존 로컬 설치에서 사용했다. 기존 정적 설정은 보존했고 [HTTPS 후보 설정](../deploy/cloudflare/https-validation.config.ts)과 [전송 검사 모듈](../deploy/cloudflare/https-gate.mjs)을 분리했다. 후보 Build Output은 검증용 Worker 하나, `ASSETS` 바인딩 하나, 공개 주소·미리보기 비활성으로 고정한다. 제품 자산 디렉터리에는 78개 파일과 기존 호스트 메타파일 2개만 놓고 Worker 모듈은 별도 번들에 넣었다. `cf deploy --prebuilt --dry-run --no-provision`이 이 출력을 통과했다. [CLI dry run 계약](https://developers.cloudflare.com/cf/projects/)

| 검증 | 결과 |
| --- | --- |
| Miniflare HTTP | 92개 경로에서 GET·HEAD 모두 본문 없는 308과 같은 호스트의 HTTPS `Location`. 전체 자산 78개·루트 1개·누락/메타 13개를 포함한 184개 응답을 확인했다. |
| 안전 경계 | 추가 4개 검사에서 `//`로 시작하는 경로의 외부 호스트 전환 방지, 이전 `project` 쿼리의 프래그먼트 전환, 승인 밖 호스트 421, HTTPS 전환 루프 없음 확인. `X-Forwarded-Proto`, `X-Forwarded-Host` 및 `CF-Visitor` 헤더로 스킴과 호스트 결정을 우회할 수 없었다. |
| Miniflare HTTPS | 루트 내부 매핑, 모든 `.html`, 78개 MIME·바이트·SHA-256, 필수 68개 리다이렉트 0건, 13개 누락 404, CSP·프레이밍·리퍼러·MIME·권한·색인·캐시 헤더 일치. 합성 B의 78개 자산도 동일 검사를 통과했다. [기준 인벤토리](#빌드-자산-증거) |
| 제품 A 보존 | 파일 78개·1,708,485 B, 필수 오프라인 68개·gzip 551,527 B. SHA-256 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e`. 합성 B 다이제스트 `ecd284cf9619bcbf3f827446df7c26a52d8d90cb1923cd2344165e76ba3904b5`. |
| Chromium | Windows Chromium 160.0.8195.19에서 루프백 TLS로 이용했다. CPU WASM과 Worker, SW scope `/`, 68개 오프라인 캐시, 브라우저 종료·오프라인 재시작, 오프라인 자료실과 합성 프로젝트 복원을 검증했다. 누락 파일로 B 준비 실패 시 A를 유지했고 정상 A→B→A에서 저장 기록과 출력 순번 75가 같은 것을 확인했다. CSP 위반·외부 앱 요청 0건, PNG·CSV·VP8 WebM 및 인쇄 호출 확인. |
| 기존 정적 경로 | 작업 전부터 있던 검증 명령의 기본 경로도 별도로 통과했다. 기존 정적 CLI dry run, 자산 78개·필수 68개, 로컬 브라우저 재시작·갱신·원복을 확인했다. |

Miniflare에는 같은 호스트의 HTTP와 HTTPS 요청 URL을 직접 디스패치했다. Chromium은 임시 루프백 인증서 키만 지정한 별도 프로필에서 HTTPS로 접속했고, 로컬 시험 서버는 동일 요청 경로를 Miniflare의 후보에 전달했다. Cloudflare 외부 주소의 TLS, 요청 URL 프로토콜, 실제 과금 및 헤더는 후보 배포 뒤의 검증 항목이다. 실제 배포는 수행하지 않았다.

### 요청량과 무료 한도

최종 단일 Chromium 표본에서 초기 홈 진입 때 호스트 요청 18건, 일반 리로드 표본 2건, 처음 오프라인 준비 동작 70건을 관찰했다. 오프라인 준비에는 필수 파일 68개와 제어 요청이 들어간다. 최초 진입과 오프라인 준비를 합하면 해당 관찰 조건에서 약 88건이다. 같은 조건에서 30명이 약 2,640건, 1,000명이 약 88,000건이므로 개발·실험 화면, 다른 탭, 봇, 재시도와 같은 계정의 기타 호출을 고려하면 1,000명 수준은 안전한 요금제 여유를 보장하기 어렵다. 브라우저 캐시와 오프라인 캐시에서 끝난 처리는 엣지에 요청하지 않는다. 실제 엣지 호출량과 호출당 CPU 시간을 측정하지 않았다.

모든 HTTP·HTTPS 네트워크 요청이 검사 Worker를 먼저 실행한다. Free 한도는 계정당 100,000회/일과 CPU 10 ms/호출이며 한도 초과 Worker 우선 요청은 429로 종료된다. 같은 호스트에서 일부 파일을 코드 실행 범위 밖으로 빼면 그 파일의 HTTP 제공을 막을 수 없다. Free 조건과 기본 도메인 사용 시 월 고정비 ¥0를 목표로 하고 이 구성을 장기 표준으로 확정하지 않는다. [공식 한도](https://developers.cloudflare.com/workers/platform/limits/) · [정적 파일 과금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [대안 비교](DEPLOYMENT.md#dev-17d-https-전환-방식-비교)

재현은 프로젝트에서 이전에 고정한 `cf` 1.1.0과 Miniflare 5.20261208.1, OpenSSL, 루트 A 빌드와 Chromium을 사용한다. Windows에서는 `.tmp/rl-dev17d-tools/node_modules/node/bin/node.exe scripts/check-cloudflare-validation.mjs --https-gate`를 실행한다. 명령은 실제 업로드 없이 종료하며 루프백 인증서·브라우저 프로필·Build Output을 작업 전용 경로에서 정리한다. [검증 코드](../scripts/check-cloudflare-validation.mjs)

## 실환경 Secure-A와 Secure-B 응답

2026-12-14 JST 평문 HTTP는 브라우저와 프록시를 거치지 않고 Cloudflare 주소에 직접 요청했다. 각 판정은 92개 경로의 GET·HEAD와 고정 호스트·헤더 위조·합성 구형 쿼리 검사를 포함한다. HTTPS는 루트의 내부 매핑과 모든 파일의 200·MIME·크기·SHA-256·캐시를 같은 기준으로 대조했다.

| 안정화한 실환경 | 전체 시험 JST | HTTP 308 / 검사 | 직접 HTTPS 자산 | 누락·비공개 404 | 필수 오프라인 gzip |
| --- | --- | ---: | ---: | ---: | ---: |
| Secure-A | 00:28:05.863 | 187/187 | 78/78, 리다이렉트 0 | 13/13 | 68개 / 551,527 B |
| Secure-B | 00:28:38.272 | 187/187 | 78/78, 리다이렉트 0 | 13/13 | 68개 / 551,525 B |
| 원복 Secure-A | 00:29:11.423 | 187/187 | 78/78, 리다이렉트 0 | 13/13 | 68개 / 551,527 B |

Secure-A 1,708,485 B, 집합 SHA-256 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e`는 [기존 A의 파일별 인벤토리](#빌드-자산-증거)와 동일하다. Secure-B 1,708,486 B, 집합 SHA-256 `ecd284cf9619bcbf3f827446df7c26a52d8d90cb1923cd2344165e76ba3904b5`는 나머지 69개 파일을 같은 바이트로 제공했다. 합성 B에서 달라진 파일은 앱 버전 메타데이터가 포함된 HTML 8개와 manifest 1개다.

| Secure-B 파일 | 바이트 | 실제 HTTPS 응답 SHA-256 |
| --- | ---: | --- |
| `cpu-check.html` | 1,251 | `dce1dd558f114b32fc8c935e582c50d8b35bca71c044846513af6b748c9504bb` |
| `gpu-check.html` | 1,104 | `6b601eb48aa8c878e64f228d48f2de45a2281a9f91e2c2e204dd7092e266e540` |
| `index.html` | 1,491 | `a28653acc63a704e3b1c0faa77f3ac3fb204984bb060cfc0d72a8d63ffa6feb8` |
| `input-check.html` | 1,547 | `fcbc40d6680e598333cf532f109982fa867ffbe27c4f254c8a7c184257e4ffcf` |
| `launch-check.html` | 2,602 | `c04134022918bcd800dbb2572613f87a2e08ed51c22f586c6ebfb27848cc806d` |
| `offline-release.json` | 13,915 | `531da2df63533664d0da63656a372b476fc1dccfc688497ec610437ed8beb2fb` |
| `render-check.html` | 2,409 | `7907940fe1d7fe0ed020201d8f6839037efbe8deef1b3401cb03a73e9b408fda` |
| `science-library.html` | 1,344 | `4fdddc534112d10723af3e28466fee2997744aa386d6dc48115b7e96963895c9` |
| `vehicle-check.html` | 2,077 | `b04af7f6e28c39db2d32ea775411f23f90e514f1fdc74f6413a033108e3a967c` |

현재 제공 버전과 초기 전파 과도기, 브라우저·오프라인·사용량 및 실기기 미검증 항목은 완료 보고서에 연결한다. [실환경 배포 판정](DEV-17D_COMPLETION.md#2026-12-14-실환경-재검증)
