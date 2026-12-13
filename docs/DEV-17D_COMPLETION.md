# DEV-17D 실제 검증 환경 판정

**BLOCKED · 공개 경로 비활성 · M1 RELEASE_BLOCKED**. 2026-12-13 JST에 승인된 정적 A 버전을 Cloudflare에 배포했다. 실제 HTTPS 자산과 헤더는 일치했지만 평문 HTTP 요청이 HTTPS로 전환되지 않고 제품 HTML을 `200 OK`로 반환했다. 사용자 시험 시작 전에 검증 Worker의 `workers.dev` 경로와 버전 미리보기를 비활성화했다. [사용자 승인 원문과 범위](https://github.com/Raccoon26/Rocket-Laboratory/pull/56#issuecomment-7673998161) · [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)

## 계정과 배포

| 확인 항목 | 결과 |
| --- | --- |
| 승인 | 2026-12-13 JST 사용자 원문 “해줘”. 지정 계정의 Free, 공개 정적 검증 Worker 1개, 최대 14일, 합성 자료, 수동 배포 및 종료 |
| 계정 | `Rocket-Laboratory`, 로컬 고정 ID와 실제 응답 일치. `rocket-laboratory` 프로필에 지정 계정 1개만 노출 |
| 권한 | `cf` 1.1.0. 처음 일반 Workers 쓰기 권한의 배포는 접근 거부. `Workers Scripts Write`로 다시 승인받아 계정·Workers·청구 읽기와 스크립트 쓰기를 확인한 뒤 배포. 다른 계정이나 권한은 변경 범위 밖 |
| 호스트 | `https://rocket-laboratory-validation.rocket-laboratory.workers.dev`는 **비활성**. 인증서와 정적 파일을 시험할 때만 열었다. |
| 제품 / 사전 준비 | `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720` / `2cbcc2090fd70568109040f393ea8c5394fa3c5f` |
| 제품 A | 전체 파일 78개, 1,708,485 B. 필수 68개, gzip 551,527 B. 집합 SHA-256 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e` |
| Cloudflare 배포 / 버전 | 배포 `caf40646-1e7b-4478-8ced-aeab0b410a8e`, A `8b08db44-f2c7-459e-a920-9a952ed04e9e`. B는 로컬 준비만 완료. |
| 기간 | 배포 직전 2026-12-13 23:32:58 JST 기준으로 최대 종료 2026-12-27 23:32:58 JST를 확정했다. 실제 배포 기록은 2026-12-13 23:33:03 JST다. 2026-12-13 23:35:49 JST까지 외부 차단을 확인해 조기 종료했다. |
| 종료 | 전용 프로필과 Worker 이름·계정 검증 후 `workersDev: false`, `previewUrls: false`인 사전 검증 설정으로 `cf workers triggers deploy --prebuilt`를 실행했다. API의 `subdomain.enabled`와 `subdomain.previews_enabled`가 모두 `false`이고 외부 HTTP·HTTPS·manifest 요청은 404였다. Worker 1개와 A 버전은 계정에 보존했다. |
| 비용 | 전후 대시보드에서 Workers Free $0, CLI 구독 0건, 대시보드 청구서 0건. 과금 사용량은 `No data`였다. 코드 실행 요청 집계와 청구 반영 지연은 미확인이다. |

계정·저장소·제품 코드를 재구성하지 않았다. 배포용 파일 디렉터리는 manifest가 열거한 제품 자산과 두 개의 호스트 메타파일만 포함했다. 기존 추적 설정은 `workersDev: false`를 유지하며, 활성화 승인 범위에서만 로컬 사본의 해당 설정을 바꿨다. 조기 종료 이후 새 승인과 조건 확인 없이 공개 경로를 다시 설정하지 않는다. 내려받은 사본이 있는 경우 사용자의 오프라인 캐시에는 남을 수 있다. [확정 승인서](DEV-17D_ACTIVATION_APPROVAL.md)

## 실제 HTTPS 검증과 차단 근거

- 인증서는 대상 호스트와 일치했고 TLS 1.3으로 접속했다. `/`는 `index.html`과 같은 바이트로 내부 200 응답이었다. 기존 `.html`과 모든 파일 78개는 직접 HTTPS 200이며 리다이렉트 0건, 실제 응답 MIME·크기·SHA-256·캐시 정책이 일치했다. 누락 경로 13개와 설정 메타파일 경로는 대체 HTML 없이 404였다. [실제 파일별 증거](DEV-17D_VALIDATION_ENVIRONMENT.md#실제-https-응답)
- HTTPS 응답이 CSP와 `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `no-referrer`, `nosniff`, Permissions-Policy 및 `noindex, nofollow`를 보냈다. 실제 브라우저 프레임 삽입 차단과 CSP 콘솔은 이번 단계에서 미시험이다.
- `curl`과 Node에서 평문 HTTP 루트가 `Location` 헤더 없이 `200 OK`로 제품 HTML을 반환했다. 브라우저의 HTTPS 우선 기능과 HTTPS 주소 안내만으로 첫 평문 요청을 막을 수 없다. 정적 `_redirects` 소스는 경로를 다루며 스킴 조건을 지원하는 설정을 확인하지 못했다. `Always Use HTTPS`는 사용자 관리 영역의 설정이고 이 기본 주소는 Cloudflare 관리 영역이다. [정적 리다이렉트](https://developers.cloudflare.com/workers/static-assets/redirects/) · [workers.dev 정책](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)
- Miniflare와 달리 실제 Cloudflare 응답은 `CF-Cache-Status`, `Report-To` 및 `NEL`을 추가했다. 이는 호스트의 응답 헤더 관찰이며 브라우저에서 수집되는 리포트나 외부 요청을 실측한 결과는 아니다. 새 주소 프래그먼트와 기존 쿼리의 최초 요청 차이는 기존 합성 로컬 증거를 유지한다. [개인정보 경계](SECURITY_PRIVACY.md#dev-17d-실제-출처의-검증-계획)

## 미실행 항목과 재개 조건

HTTP 전환 실패로 실사용 브라우저 시험, 실제 오프라인 재시작, 실환경 B 갱신 및 A 원복, 실사용 동선의 성능, 모바일·저사양 PC 및 화면 낭독기 시험을 진행하지 않았다. 로컬 A/B와 합성 실험 기록 보존 증거는 유지한다. Cloudflare 루트 환경의 자산 검증과 기존 Windows Chromium Pages 하위 경로 재시작 시간 초과를 별도 추적한다. [로컬 증거](DEV-17D_VALIDATION_ENVIRONMENT.md) · [실기기 양식](DEV-17D_PREPARATION.md#실기기-체크리스트와-결과-양식) · [화면 낭독기 양식](DEV-17D_PREPARATION.md#화면-낭독기-발화-확인)

다시 열기 전 승인 범위에서 호스트가 평문 HTTP를 HTTPS로 전환할 수 있는지 확인하고 같은 자산 경로·헤더·SHA-256 및 종료 절차를 다시 검증한다. 호스트나 서버 코드 범위가 달라지면 변경된 구성을 사용자 승인에 올린다. 기기를 확보하면 승인된 주소에서 합성 예제로 언어·테마, 조립·가상 관제, 독립 실험, 그래프·표, 저장·복원, 오프라인 재실행 및 출력을 확인한다. 현재 검증 주소는 사용자 시험용으로 제공하지 않는다.

DEV-17C의 CPU 제한 입력 p95 115.32 ms와 합산 RSS 증가 470.61 MiB는 기존 목표를 초과한다. 실제 DOM 반영 p95 19.20 ms, Event Timing p95 48 ms, 전용 작업 집합 증가 257.31 MiB와 구분한다. 요구사항 129개, DEV 식별자 49개, 기본 회귀 504개 증거, 다섯 언어별 1,242개 키, 승인 PNG 90장과 CPU f64·저장 계약을 보존했다. 기존 유효성 분류 `UNVERIFIED` 26개, `LIMITED` 7개, 제품 GPU 승인 0개를 유지했다. [DEV-17C 검증](DEV-17C_COMPLETION.md) · [공개 체크리스트](M1_RELEASE_CHECKLIST.md)

## 검증과 작업 공간

파일·배포 증거, 문서 링크, 변경 경계 및 Git 공백을 점검했다. 이 작업의 제품 코드, 디자인, 의존성, 자동 배포 워크플로 및 과학 엔진 변경은 0건이다. 제품 기준의 504개 로컬 회귀와 2시간 시험을 다시 실행할 필요가 없었다. GitHub Foundation은 원래 검증 경로를 사용하며, PR의 현재 HEAD에서 결과를 확인한다. [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)

| 같은 경로의 정리 | 전 파일 / 바이트 | 후 파일 / 바이트 |
| --- | ---: | ---: |
| 배포 명령용 작업 전용 임시 스크립트 | 1 / 10,360 B | 0 / 0 B |
| `.tmp/rl-dev17d-live` 배포 준비 및 HTTP 시험 디렉터리 | 494 / 10,290,715 B | 494 / 10,290,715 B |
| 이전 CLI 임시 경로와 도구 다운로드 캐시 | 228 / 142,990,921 B | 228 / 142,990,921 B |
| 이전 브라우저 테스트 프로필 3개 | 907 / 55,900,201 B | 907 / 55,900,201 B |
| Rust target 및 증분 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

작업 전용 파일 1개·10,360 B를 정리했다. 새 배포 검증 디렉터리의 표준 재귀 삭제는 실행 정책에 의해 차단됐다. 이전 차단 경로, 설치된 도구·의존성, 사용자 프로필·프로젝트와 전용 인증을 보존했다. Rust 캐시는 main 병합·동기화 뒤 정리 대상이다.

## HTTPS 강제 전환 보완

**로컬 후보 검증 완료 · DEV-17D BLOCKED · M1 RELEASE_BLOCKED.** 지정 계정에 읽기 전용으로 조회한 결과 공개 주소·버전 미리보기는 모두 비활성이며 기존 A `8b08db44-f2c7-459e-a920-9a952ed04e9e`가 보존돼 있다. 브라우저를 거치지 않고 `curl` 기본 설정과 프록시를 제외한 요청에서도 비활성 주소의 HTTP·HTTPS가 404였다.

기존 `workers.dev` 정적 구성이 HTTP를 별도로 분기하지 않아 평문 요청도 HTTPS와 동일한 제품 파일로 내부 매핑됐다. `_redirects`는 스킴 조건을 지원하는 설정이 확인되지 않았고 `Always Use HTTPS`는 사용자가 관리하는 영역의 설정이다. 현재 주소에서는 경량 Worker + Static Assets를 한시적 검증 후보로 삼았다. 운영에 사용할 수 있는 기존 관리 도메인이 확보되면 영역에서 HTTPS를 강제하는 정적 전용 방식에 우선순위를 둔다. [네 가지 방식과 비용 비교](DEPLOYMENT.md#dev-17d-https-전환-방식-비교)

`cf` dry run, Miniflare의 HTTP·HTTPS, Chromium 루프백 TLS에서 검증했다. 92개 경로의 GET·HEAD를 합한 184개 HTTP 응답은 본문 없는 308이었고, 추가 4개에서 호스트·헤더 위조, 경로, 이전 쿼리 및 HTTPS 직접 진입을 확인했다. HTTPS는 기존 헤더와 78개 파일의 SHA-256을 유지했다. 오프라인 필수 자산 68개, CPU Worker와 WASM, 브라우저 재시작·합성 프로젝트→A/B 갱신·원복, 파일 출력을 확인했다. 기존 정적 모드 회귀, ESLint, TypeScript, 문서·설계 체크섬과 Git 공백도 확인했다. 제품 테스트·과학·디자인·현지화·로드맵은 기존 기준과 같다. [세부 시험 및 요청량](DEV-17D_VALIDATION_ENVIRONMENT.md#https-전환-후보의-로컬-검증)

후보의 모든 네트워크 요청은 Worker를 호출한다. Free에서는 계정 하루 100,000회와 호출당 CPU 10 ms가 적용된다. 초기 방문 18건, 오프라인 준비 70건, 일반 리로드 표본 2건을 로컬에서 관찰했다. 운영 Cloudflare 한도·CPU·청구는 후보 활성화 뒤 검증할 항목이다. 요금제, 트래픽, 라우팅과 로그 범위가 바뀌므로 [수정된 활성화 승인안](DEV-17D_ACTIVATION_APPROVAL.md#https-전환-후보-재활성화-승인안)에 따라 새 사용자 승인과 실제 주소 검증이 필요하다.

| 같은 경로의 정리 | 전 파일 / 바이트 | 후 파일 / 바이트 |
| --- | ---: | ---: |
| 최종 HTTPS 후보 시험용 Build Output·인증서·브라우저 프로필 및 JSON | 617 / 19,813,724 B | 0 / 0 B |
| 기존 정적 모드 회귀 디렉터리 및 JSON | 612 / 19,790,359 B | 0 / 0 B |
| 이전 배포 디렉터리 `.tmp/rl-dev17d-live` | 494 / 10,290,715 B | 494 / 10,290,715 B |
| 이전 CLI 임시 경로와 도구 다운로드 캐시 | 228 / 142,990,921 B | 228 / 142,990,921 B |
| 이전 브라우저 시험 프로필 3개 | 907 / 55,900,201 B | 907 / 55,900,201 B |
| Rust target 및 증분 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

최종 두 시험 범위에서 1,229개·39,604,083 B를 정리했다. 기존 삭제 차단 경로에는 다시 삭제를 시도하지 않았다. 설치 도구, 사용자 자료, 전용 인증 및 Rust 캐시를 보존했다. GitHub Foundation과 Artifact 수는 PR의 보완 커밋에서 추적한다. [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)
