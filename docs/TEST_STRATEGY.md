# 테스트 전략 및 게이트

| 층·실행 단위 | 범위·검증 |
| --- | --- |
| Rust Test / 단위·과학 | 해석해·정해, 차원, 보존, 수렴, 비정상 값, 장기 안정성, 성분 오차 |
| Vitest / 계약 | TS 메시지·버전·과학적 숫자·단위·가져오기·좌표 프레임·복구·마이그레이션 |
| Playwright / Chromium·Firefox·WebKit | 핵심 2D CPU 경로, 장치 미지원·실패, 오프라인 업데이트, 쿼터와 복구, 탈출/이륙 실패 예제, 다국어, 반응형, 키보드·접근성 |
| 실기기 / Safari·Android·iOS·8/4GB PC | 엔진 간 허용 오차, 실제 저장/코덱·화질, 저사양 메모리·가열 구간, 화면 확대·글자 가독성 |
| GPU / GPU 있는 실기기 | CPU 비교, 기기 상실 및 재생성, 견딜 수 있는 workgroup·전송 크기, 오류 및 throughput |
| 렌더러·기록 통합 | 동일 runId·상태/이벤트/시간·기록 이력에서 2D·3D 전환, 재생·변경·취소, 저장 한계 |
| 상태·저장 계약 | 다중 탭, 종료 지점별 복구, 사용자 취소·작업 정리, 장시간 soak, 구버전·손상·미래 버전 |

대상 DEV는 요구사항 ID, 지원 매트릭스와 V1–V6 게이트 중 관련 항목을 완료 보고에 연결한다. PR에서는 영향 경로와 필수 스모크, 공개 후보에서는 전체 범위·실기기·접근성을 실행한다. disabled backend도 분기와 이유를 확인한다. 성능 회귀는 기기·브라우저·전원·기록 크기가 고정된 환경의 이전 기준과 비교한다. 실패와 미실행은 별도 기록한다.

테스트는 소수 Worker로 실행하고 필수 fixture와 재현 증거를 보존한다. 리포트·추적·스크린샷·영상은 실패 조사 필요 범위에서 생성·보존하고 이후 정리한다. 최종 증거는 DEV 보고서 하나에 통합하고 GitHub Actions 보존 정책은 [개발 규칙](../AGENTS.md)을 적용한다.

## DEV-01 기준 검증

한 개 Vitest 파일로 Worker 합성 응답 계약을 판단한다. Rust에서는 합성 ABI 입력과 오버플로 일관성을 확인한다. Playwright는 루트·하위 경로의 정적 HTML/JS, 키보드, GPU/격리 없는 CPU Worker, 실제 WASM 응답·MIME, 같은 출처 전용 요청과 누락 시 재시도를 검증한다. 테스트 작업 디렉터리는 Playwright 종료 시 제거한다.

CI의 단일 표준 Ubuntu 작업은 lockfile 설치·npm audit·타입·lint·단위 테스트·Rust·WASM과 두 웹 빌드·Chromium smoke·Git diff를 실행한다. 전체 PR에 가벼운 동일 검사를 적용해 변경 경로 조건으로 필요한 검사 누락을 방지한다. 자동 실행은 main 대상 PR이고 수동 실행도 지원한다. 새 커밋은 같은 PR의 이전 실행을 취소한다. CI 아티팩트와 캐시 저장은 하지 않는다. [개발 환경](DEVELOPMENT_SETUP.md)

## DEV-02 경계 및 회귀 확인

[공통 fixture](../tests/fixtures/science-v1.json)를 Rust와 TypeScript가 각각 읽는다. 유효 상태·시간·프레임·메시지·입력 값의 JSON 왕복, 오류 코드, 단위 기준값, 중복·역순에서의 순번 유지 여부를 확인한다. Rust 전용에서는 항등식·극값·특이 행렬·변환 및 난점 입력을 검증한다. 기존 Vitest와 Edge/Chromium smoke를 같은 워크플로에서 유지한다. CI는 생성물 변경 검사와 WASM 타깃의 계약 컴파일 검사도 수행한다. 성능 비교를 재현하려면 release에서 rocket-contracts의 science_baseline 예제를 사용한다. [검증 기준](SCIENTIFIC_VALIDATION.md)

## DEV-03 수치 벤치마크와 게이트

기존 99개 회귀에 Rust 해석 기준·경계 테스트를 추가했다. Windows GNU 및 Ubuntu CI는 같은 고정 허용 오차와 종료 규칙을 적용하고 동일 빌드에서 재현성을 확인한다. 기본 브라우저 smoke와 공통 계약 검증도 유지하며 CI에서 WASM 타깃의 numerics 크레이트 컴파일을 추가한다. 합성 입력과 분석식은 장기 재사용 가능한 검증 자료다. 로컬 release 예제는 시간을 측정하고, 정량 성능 기록은 DEV-03 보고서에 통합한다. [기준·테스트](NUMERICAL_ENGINE.md)

## DEV-04 회귀 게이트

기존 과학 계약·Rust·Vitest·브라우저 테스트를 유지한다. Rust all-features로 실제 ABI의 분할·연속 등가 및 취소 경계를, 정적 브라우저에서는 기본 실행·사건·오차·유휴 응답·Worker 복구·메시지 순서·Transferable·격리 Pool과 SIMD 대조를 시험한다. 별도 추적, 영상, 스크린샷과 CI Artifact를 생성하지 않는다. 측정치를 콘솔에 추가할 때만 `RL_CPU_BENCH=1`을 사용한다.

## DEV-04A 검증 게이트

Vitest의 모의 장치는 중복 요청, 제한, 초기화·WGSL·파이프라인·검증 실패, 손실·늦은 결과·복구·버퍼 정리를 재현한다. Playwright 기본 실행은 GPU 비활성, CPU 회귀, 루트·하위 경로 및 지연 로딩을 확인한다. 설치 브라우저의 실제 WebGPU 진단은 `RL_REAL_WEBGPU=1`과 `npm run test:browser -- -g "real WebGPU"`로 별도 실행한다. CI는 모의·CPU 검증을 실행하고 실기기 검사로 집계하지 않는다. DEV 종료 후 정리 범위는 [개발 규칙](../AGENTS.md)을 따른다.

## DEV-04B GPU 기준 시험

Vitest는 정밀도·경계·한도·오류·자원 정리·시간 초과·세대·CPU 대체를 모의 장치로 확인한다. 기본 Playwright는 GPU 비활성 환경에서 정적 지연 로딩과 CPU 대체를 검증한다. 별도 실기기 합성 시험은 `RL_REAL_WEBGPU=1`과 `npm run test:browser -- -g "compares real WebGPU"`로 실행한다. 실기기 시험은 GPU Worker 취소·재실행과 네 경로의 결과 및 전체 시간을 비교한다.

## DEV-04C 관리자 회귀

모의 실행기로 모드, 콜드 비용, 장치 세대, 우선순위, 큐·동시성, 중복·취소·시한, 대체와 검증 실패를 확인한다. 기본 브라우저 테스트에는 GPU 차단과 CPU 전용 로딩 경계를 포함한다. 별도 실기기 경로는 `RL_REAL_WEBGPU=1`에서 `npm run test:browser -- -g "real compute manager"`로 실행한다. [측정 및 검증 범위](DEV-04C_COMPLETION.md)

## DEV-04D 연산 기반 게이트

기본 테스트는 제품의 무승인 가속 차단, 모의 손실과 단일 대체, 성능 표본·변동·초기화·만료·세대 규칙을 검사한다. `RL_ELIGIBILITY_MEASURE=1`의 선택 실행은 실제 시간 측정에 쓰며 물리 GPU 시험에는 `RL_REAL_WEBGPU=1`도 필요하다. 아래 테스트를 기존 브라우저 채널에서 실행하고 그동안 다른 브라우저 시험과 Rust 컴파일은 중단한다.

```powershell
$env:RL_ELIGIBILITY_MEASURE='1'
$env:RL_REAL_WEBGPU='1'
$env:RL_BROWSER_HEADED='1'
$env:RL_BROWSER_CHANNEL='msedge'
npm.cmd run test:browser -- tests/browser/compute-eligibility.spec.ts
```

[검증 표본과 해석](DEV-04D_COMPLETION.md)

## DEV-05 모델과 Worker 회귀

Rust 기준 시험은 해석해·보존량·수렴·경계·오류를 검사한다. ABI 시험은 같은 교육 문제의 연속 네이티브 실행과 분할 결과, 출력 science-v1 및 작업량을 대조한다. Playwright는 루트와 하위 경로의 실제 WASM, 취소와 재개, 단독 CPU 동작을 확인한다. 대표 부하의 선택 측정은 `RL_DEV05_TIMING=1`로 실행한다. [검증 조건](DEV-05_COMPLETION.md)

## DEV-06 환경 모델 검증

Rust의 공식 표·독립 좌표·대기층 경계·가상 입력·ABI 검증과 실제 브라우저의 동일 데이터 대조를 유지한다. Playwright는 루트와 하위 경로에서 외부·GPU 자산 요청 0건과 기존 CPU 교육 적분을 검사한다. 로컬 대표 타이밍은 `RL_DEV06_TIMING=1`에서 같은 시험의 선택 표본만 기록한다. 환경 조회 시험은 물리 적분 및 GPU 시험에 추가한다. [검증 기준](ENVIRONMENT_PHYSICS.md)

## DEV-07 검증

Vitest의 전각·지수·범위·단위 왕복, Rust 생성자와 환경 계약, Playwright의 키보드·IME·가상 행 오류 초점·두 정적 경로 및 CPU Worker 재검증을 함께 실행한다. 선택 실측 `RL_DEV07_TIMING=1`은 별도 판정 기준 없이 성능 표본을 기록한다. [검증 기록](DEV-07_COMPLETION.md)

## DEV-08 렌더러 검증

Vitest는 독립 좌표 및 축척, 상태·프레임 순번, 버퍼·그리드 상한을 확인한다. Playwright는 GPU API 차단 상태, 양 정적 경로, Canvas 실패·좁은 화면·키보드·해제 및 실제 Worker 결과를 확인한다. opt-in 계측은 DEV-08 보고서에 통합한다. [검증 기록](DEV-08_COMPLETION.md)

## DEV-09 조립과 과학 결과 분리

Vitest에서 엄격한 스키마·중복/순환·상한·직렬화 및 revision·기록 불변을 검증한다. Playwright에서 양 정적 경로·CPU 전용·다섯 언어·Canvas/DOM·과학 결과를 대조한다. 선택 계측은 `RL_DEV09_TIMING=1`의 조립 시험에 기록한다. [검증 기록](DEV-09_COMPLETION.md)

DEV-09A 외형 회귀는 등록부·v1/v2 왕복·유효하지 않은 입력·revision·과거 기록을 검사한다. 브라우저는 루트 및 하위 경로, 다섯 언어의 편집 유지, 360px 키보드/Canvas 대체, 외형 편집 전후 CPU 결과, 요청 범위를 확인한다. [성능 시험과 실행 기록](DEV-09A_COMPLETION.md)

DEV-09B는 트리·슬롯·복제·이력의 원자성, 리비전 보호와 한도를 검사한다. 브라우저에서 드래그와 직접 편집, 언어·테마, Canvas 대체와 기존 과학 결과를 확인한다. 성능 시험은 `RL_DEV09B_TIMING=1`로 별도 실행한다. [검증 결과](DEV-09B_COMPLETION.md)

DEV-09C는 버전·문자열·참조·데이터 상한, 복제·삭제·실행 취소, 언어와 Canvas 대체, 기존 CPU 결과를 검사한다. 성능은 `RL_DEV09C_TIMING=1`에서 등록부·검증·응답·조립 렌더링을 각각 측정한다. [검증 결과](DEV-09C_COMPLETION.md)

## 승인 입력 연결 회귀

연결 문서의 경계·참조·이력은 Vitest에서, 실제 CPU Worker 등록부와 승인·2D 결과·언어·접근성 경로는 Playwright에서 확인한다. 기본 회귀에는 opt-in 성능 계측을 포함하지 않는다. [실험 연결 계약](SCIENCE_INPUT_LINK.md) · [검증 기록](DEV-09D_COMPLETION.md)

## 통합 관찰 검증

단위 시험은 관찰 계약과 데이터 보존을 담당한다. Playwright는 Canvas 픽셀의 보기 전환·외관 복원과, 기본·고급 상태, 실제 CPU 승인·같은 실험 결과 및 360px 대체 화면을 확인한다. [관찰 계약](VEHICLE_VIEW_MODES.md) · [검증 기록](DEV-09E_COMPLETION.md)

## 가상 발사 회귀

Vitest에서 장면 순서와 세션 중복·과거 명령·자원 한도를 검사한다. Playwright에서 루트·하위 경로의 Canvas 렌더링, 화면 시계, 실패·취소·중지, 입력 및 기록 보존과 사용자 환경을 확인한다. [장면 계약](LAUNCH_VISUALIZATION.md) · [검증 기록](DEV-10_COMPLETION.md)

## 시설과 관제 회귀

Vitest는 시설 네임스페이스·버전·범위·이력 및 가상 사건 한도를 검증한다. Playwright는 드래그·숫자 편집, 이전 장면, 수동 보류와 탭 복귀, 360px 및 과학 기록 보호를 검사한다. [시설 계약](SPACEPORT_DESIGNER.md) · [가상 관제](MISSION_CONTROL.md)

## DEV-14 로컬 기록 회귀

실제 IndexedDB·OPFS, 별도 브라우저 프로필 재시작, 두 탭의 revision 충돌 및 파일 왕복을 시험한다. 격리된 브라우저 컨텍스트에서 quota 응답·거부, 트랜잭션 중단 및 세대 손상을 주입해 기존 기록 보존을 확인한다. [검증과 성능](DEV-14_COMPLETION.md)
