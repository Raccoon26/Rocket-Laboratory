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

## DEV-01 채택 항목

React·React DOM, Vite, Vitest, ESLint, typescript-eslint와 타입 정의는 MIT, TypeScript와 Playwright는 Apache-2.0이다. 프로젝트 자체 라이선스는 계속 소유자 결정 사항이다. npm lockfile의 라이선스 선언에는 MIT·Apache-2.0·BlueOak-1.0.0·BSD-2-Clause·BSD-3-Clause·ISC·MPL-2.0이 있다. MPL 항목은 Lightning CSS 계열 빌드 도구/플랫폼 바이너리이며 애플리케이션의 배포 JS 의존성이 아니다. Rust 외부 crate 의존은 없다. 공개 릴리스 전에 실제 배포물의 라이선스·고지와 재배포 조건을 확인한다.

npm 감사는 알려진 레지스트리 종속성 권고를 대상으로 한다. 네임스페이스가 프로젝트 로컬인 4개 패키지는 npm에 배포할 수 없도록 private이며 런타임은 React 계열과 로컬 패키지만 사용한다. 개발 도구·브라우저 바이너리·Actions는 정적 배포와 분리한다. [설치 버전과 검증](DEVELOPMENT_SETUP.md)

## DEV-02 Rust 직렬화 의존성

계약 경계에 Serde와 serde_json을 추가해 직접 JSON 파서·직렬화 형식을 유지하는 부담을 줄였다. serde_json은 float_roundtrip을 사용한다. Serde·serde_json은 MIT 또는 Apache-2.0이고, 고정된 전이 항목은 MIT 또는 Apache-2.0 계열이며 memchr는 Unlicense 또는 MIT, unicode-ident는 Unicode-3.0 고지를 추가로 요구한다. Cargo metadata의 버전·라이선스 선언을 확인했다. 수학 crate와 기존 브라우저 smoke 런타임에는 새 의존성이 없다. [Serde](https://github.com/serde-rs/serde) · [Serde JSON](https://github.com/serde-rs/json)

## DEV-06 과학 자료

U.S. Standard Atmosphere 1976은 NASA NTRS 레코드에 미국 정부 저작물이며 공개 사용이 허용되는 것으로 표시되어 있다. Table I의 온도·압력·밀도 수치 5행만 독립 기준으로 보존한다. NGA·EPSG의 수치 정의와 예제, IERS의 프레임 구분과 NASA 설명을 인용하며 원문 PDF, 그림, 웹페이지 및 EPSG 데이터베이스는 자산으로 배포하지 않는다. 새 외부 라이브러리는 추가하지 않았고 기존 워크스페이스의 Serde를 직접 참조한다. [NTRS 권한 표시](https://ntrs.nasa.gov/citations/19770009539) · [행과 문서 출처](ENVIRONMENT_PHYSICS.md)
