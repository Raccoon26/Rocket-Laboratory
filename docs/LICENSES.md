# 라이선스 및 재배포

DEV-00은 프로젝트의 공개 라이선스를 새로 지정하지 않는다. 저장소 소스·문서에 대한 라이선스 선택은 소유자의 결정 항목이다. 공개 저장소 접근과 저작권의 재배포 허가는 구분한다.

| 후보 | 상류 라이선스 및 상태 |
| --- | --- |
| React, Vite, Three.js, i18next, Vitest | MIT 후보, 버전·저작권 고지 확인. [React](https://github.com/facebook/react/blob/main/LICENSE), [Vite](https://github.com/vitejs/vite/blob/main/LICENSE), [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE), [i18next](https://github.com/i18next/i18next/blob/master/LICENSE), [Vitest](https://github.com/vitest-dev/vitest/blob/main/LICENSE) |
| TypeScript, Apache ECharts, Playwright | Apache-2.0 후보, NOTICE 여부 및 브라우저 바이너리 별도 확인. [TypeScript](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt), [ECharts](https://github.com/apache/echarts/blob/master/LICENSE), [Playwright](https://github.com/microsoft/playwright/blob/main/LICENSE) |
| Rust 및 표준 라이브러리 | Apache-2.0 또는 MIT 계열, 고정 Rust/WASM 도구·별도 상류 구성과 crate 재검토. [Rust](https://github.com/rust-lang/rust/blob/master/COPYRIGHT) |
| Canvas 2D, Web APIs, WGSL, IndexedDB, OPFS 등 | 브라우저 API 사용. 표준 문서 또는 샘플 코드 복제 시 각 조건 확인 |
| GitHub Actions 및 개별 Action | 서비스 조건과 각 실행 Action의 라이선스 별개. Actions 비용·횟수는 배포 검토 |
| 코덱·컨테이너 다중화 라이브러리·과학 데이터·로고·3D 자산 | 바이너리·코덱/포맷 지원과 재배포 권한을 개별 확인. 사용자가 가져온 자산은 로컬 저장 |

패키지를 설치하기 전 선택 버전의 라이선스·고지·전이 종속성·유지보수 상태를 기록한다. 데이터와 자산에는 출처·수집일·버전·권한·무결성 확인을 포함한다. 필요한 고지와 권리가 확정된 것만 배포한다. 코덱 특허·상용 제약의 결론은 DEV-15/24에서 필요한 검토를 한다.
