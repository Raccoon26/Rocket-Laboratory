# 정적 배포와 비용

기본 후보는 기존 공개 저장소의 GitHub Pages + GitHub Actions 표준 러너다. Vite의 저장소 하위 base에 맞춰 정적 파일, WASM Content-Type, Worker 및 SW scope, 새로 고침 경로, 캐시와 HTTPS를 검증한다. 페이지는 앱 셸 + 해시/정적 라우팅 후보를 두고, 직접 URL의 오프라인/새로 고침을 검증한다. 서버 기능·DB·물리·영상 서비스는 사용하지 않는다.

| 배포 판단 | 확인·실패 경로 |
| --- | --- |
| 월 ¥0 인프라 | 공개 저장소·기본 주소·무료 할당량·아티팩트 최소 보존을 조건으로 한다. 도메인·유료 CI·과도한 대역폭은 별도 비용이며 공개 전 재확인 |
| 필수 2D | 기본 단일 CPU Worker에 교차 출처 격리 요구 없음. Pages에서 WASM·SW·CSP 경로를 확인 |
| 교차 출처 격리 또는 필수 헤더 | 호스트가 COOP/COEP를 보장하지 않으면 WASM 멀티스레드 비활성. 필수 보안 헤더를 충족하지 못하면 커스텀 헤더 가능한 정적 호스트를 비용·정책 재검토 |
| 버전 발행 및 원복 | 게이트 통과 버전의 해시 자산과 manifest를 함께 발행. 문제 시 이전 버전 재배포 후 데이터나 캐시 갱신 충돌 확인 |

DEV-00은 호스트 변경·배포를 수행하지 않는다. 새 원격 또는 유료 계정은 범위 밖이다. [GitHub Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Pages 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Actions 과금](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
