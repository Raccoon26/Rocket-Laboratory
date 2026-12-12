# DEV-02 수학·SI·공통 과학 계약

## 코드와 명세

[science-v1.json](../packages/contracts/spec/science-v1.json)이 필드 구조, 버전, 열거값, 한도와 단위표를 소유한다. node scripts/generate-science-contract.mjs로 Rust wire 타입·SI 표와 TypeScript 타입을 갱신한다. CI의 --check가 변경되지 않은 생성물을 확인한다. Rust 형상 검사는 Serde의 타입과 미지 필드 거부를 사용하고 TypeScript는 같은 구조 명세를 읽는다. 양쪽에서 작성하는 의미 검증은 [공통 fixture](../tests/fixtures/science-v1.json)로 대조한다.

| 경계 | 정상 진입점 |
| --- | --- |
| Rust 수학·단위 | rocket_math와 rocket_math::units |
| Rust 데이터 | rocket_contracts의 from_json / to_json과 직접 구성 값의 validate |
| TypeScript 계약 | @rocket-laboratory/contracts/science의 parse / decode / encode, @rocket-laboratory/contracts/units |
| DEV-01 smoke | @rocket-laboratory/contracts 기본 export와 기존 UI·WASM 연결 경로를 유지 |

## f64 연산과 차원

Vector2/3과 행 우선 Matrix2/3, 내적·외적·전치·곱·역행렬, 사원수 회전·합성·역, 방향과 점의 변환을 지원한다. 성분은 CPU f64다. 정규화는 최대 절댓값으로 먼저 스케일을 조정한다. 행렬 역행렬은 부분 피벗으로 계산하고, 전역 스케일로 나눈 피벗에 사용자가 전달한 절대·상대 한도를 적용한다. 안전한 나눗셈, 범위 검사, 선형 보간과 모집단 평균·분산을 제공하고 특이·비유한·표현 범위 오류는 반환값으로 보고한다.

차원 지수 순서는 [길이, 질량, 시간, 전류, 열역학적 온도, 물질량, 광도]다. 내부 기준 단위는 m·kg·s·A·K·mol·cd이며, 유도 단위에는 면적·부피·속도·가속도·힘·압력·에너지·전력·밀도·각도·각속도·주파수와 열용량·비열·열전도율·열유속을 포함한다. SI 기준은 [BIPM SI Brochure](https://www.bipm.org/en/publications/si-brochure)다.

단위표의 배율과 오프셋에 대해 SI는 (표시값 + shift) × scale이다. 절대 온도의 절대영도 경계와 온도차를 검증하고, 절대온도 − 절대온도는 온도차로 반환한다. 각도와 순수비, 각속도와 주파수는 같은 차원 지수를 갖지만 물리량 종류를 별도로 확인한다. 일반 곱·나눗셈 API는 선형 종류를 대상으로 한다. 등록되지 않은 단위·불일치 차원·무한 또는 0으로 떨어지는 비영점 변환은 오류를 반환한다.

## 좌표와 시간

FrameDefinition에는 ID, 원점, 선택 기준 프레임, 방향을 가진 세 축, 오른손성과 m 표기가 있다. 축 순열과 부호를 검사한다. FrameTransform은 양쪽 프레임 ID, 버전, epoch ID·시간 척도 및 적용 시각, m 평행이동, 단위 사원수 [w,x,y,z]를 담는다. 열벡터 점에는 R·p+t, 방향에는 R·v를 사용한다. 시간 의존 프레임의 속도 수송항, 지구 회전 자료와 지구 모델은 해당 DEV에 속한다. 화면 투영·카메라 좌표는 이 물리 변환이나 상태에 기록하지 않는다.

SimulationTime은 상대 SI 초, epoch ID, 척도 태그(simulation, TAI, TT, UTC), 버전, 유효 구간의 개방·폐쇄 경계, 출력 및 이벤트 순번을 담는다. 태그와 ID는 소속 기준을 표시한다. 실제 척도 간 변환이나 윤초 데이터는 포함하지 않는다. PlaybackTime은 독립적인 0 이상의 재생 초를 갖는다. 브라우저 시계·렌더 프레임은 과학 시간과 별도다.

## 과학 상태·입력·메시지

ScienceState는 버전, 상태·실행 ID, 선택적인 물체 ID, 상태 순번, 시각, 프레임과 3D 위치·속도를 담는다. 자세와 각속도, 모델별 확장, 진단은 선택이다. 위치 m·속도 m/s는 의무다. 존재하는 회전 데이터에 rad 또는 rad/s 메타데이터를 요구한다. 확장은 최대 8개 모델과 모델당 16개 고유 키로 제한하며 값은 유한 수, 불리언, UTF-8 256바이트 이하 문자열이다. 중첩된 임의 객체는 받지 않는다. 모델의 규약상 검증 상태 값은 엔진의 과학 검증 결과와 구분한다.

InputField는 ID·현지화 키, 정규 SI 단위와 차원, 표시 단위 목록, 유한 기본값, 범위의 경계 정책, 오류·경고 코드, 모델 ID와 검증 상태를 담는다. 수치형 값을 표시 단위에서 SI로 변환한 후 범위를 확인한다. 문자열 해석·로케일·현장별 조합 제약은 DEV-07에서 다룬다.

메시지는 protocolVersion, runId, commandId, seq와 타입 구분자가 있는 body를 가진다. init·shutdown 요청과 initialized(기능 목록)·snapshot·terminated·error 응답을 지원한다. 상태와 엔벨로프의 runId를 대조한다. 실행·방향별 순번 검사는 증가 순서만 수락하며 중복·역순·잘못된 실행을 구분한다. 요청 commandId는 재사용할 수 없고 응답에서는 같은 식별자로 요청에 상관된 여러 응답을 보낼 수 있다. 거부한 값은 마지막 승인 순번을 변경하지 않는다. 실제 스케줄러·실행 수명 주기·재시도 저장 정책은 후속 단계다.

v1 이전과 이후 버전은 지원하지 않는 버전으로 거부한다. DEV-01 연결 점검은 별도 형식으로 계속 사용한다. JSON 경계는 64 KiB, ID는 ASCII 64자, 카운터는 0~2⁵³−1이다. 선택 필드는 생략하고 null은 거부한다. 알 수 없는 필드·중복 JSON 필드·비유한 수를 거부한다. IEEE binary64를 사용하고 JSON 객체의 키 순서·정수 표기와 부동소수점 표기는 wire 의미에 포함하지 않는다. 부호 있는 0은 공통 wire에서 수학적 0으로 취급한다. 배열 순서는 보존한다. [Serde JSON float_roundtrip](https://docs.rs/serde_json/latest/serde_json/)

## DEV-04 CPU 실행 봉투

기존 science-v1 및 생성 타입은 그대로 사용한다. `packages/contracts/src/cpu.ts`의 v2 명령·응답은 합성 실행 설정, 기능 진단, 작업량, 요청형 스냅샷 및 구조화 오류를 감싼다. 실행 ID와 명령 ID를 분리하고 양방향 순번을 검사한다. 스냅샷 본문은 science-v1 규칙으로 다시 검증한다. [전이 및 버전 정책](WASM_WORKER_ARCHITECTURE.md)

## DEV-05 교육 상태

교육 Worker의 `Snapshot.education`은 생략 가능한 v2 확장으로 모델 ID·버전, 선택 동반 물체, 성분별 오차 추정과 작업 관측값을 포함한다. 기존 합성 응답은 같은 형식을 유지한다. 3차원 위치·속도와 회전은 기존 science-v1 값이며 Rust가 정규 SI와 유효성을 확인한다. 두 물체의 시간·프레임·순번·실행 ID는 함께 검사한다. [데이터 경계](CLASSICAL_PHYSICS.md)

## DEV-06 독립 환경 메시지

환경 v1은 별도 모듈 `@rocket-laboratory/contracts/environment`에서 `{version, body}`로 입력하고 `{kind, sample}`로 응답한다. CPU v2의 추가 명령 `environment`는 기존 요청 식별자·순번·오류 구조를 사용한다. 공통 `SimulationTime`·`FrameDefinition`·`FrameTransform`은 생성된 science-v1 계약을 그대로 사용한다. 선택되지 않은 입력과 추가 필드는 거부하며 버전 불일치는 `UNSUPPORTED_VERSION`이다. Rust·TypeScript 경계를 실제 브라우저에서 같은 과학 기준으로 검사한다. [모델별 메타데이터](ENVIRONMENT_PHYSICS.md)

## DEV-07 스냅샷

입력 v1 스냅샷은 science-v1의 InputField, 단위 및 Fault를 재사용한다. 메타데이터 조회와 독립 검증을 CPU v2의 선택 명령으로 추가했다. 중복·누락·모델 불일치·버전·SI 단위·조합 오류를 WASM 진입점에서 검사한다. [경계 상세](PHYSICS_INPUT_SYSTEM.md)

## DEV-08 렌더링 소비자

`RenderSnapshot`은 공통 `ScienceState`와 교육 사건 참조를 읽기 전용으로 전달한다. 좌표계·runId·시간·출력 순번·사건 순번이 맞지 않으면 Canvas의 승인 상태는 유지된다. 화면 단위는 CSS 픽셀이며 `FrameTransform`의 과학 좌표 변환과 구분한다. [투영과 계약](RENDER_2D.md)

## 승인된 입력 참조

독립 링크의 PhysicsProfile은 CPU v2 Worker가 수락한 InputSnapshot v1의 불변 사본을 보유한다. 연결 실험은 실행 직전에 같은 Worker로 다시 검증한다. ScienceState와 수치 계산 결과는 기존 CPU f64 계약을 사용한다. [실험 연결 계약](SCIENCE_INPUT_LINK.md) · [검증 기록](DEV-09D_COMPLETION.md)

## DEV-13 읽기 전용 분석

CPU v2의 승인 입력이 있는 교육 실행에서는 기존 `snapshot` 응답을 실행 중에도 선택적으로 받는다. 작업 묶음의 크기, 적분기, 공차, 결과와 ScienceState 원본은 동일하다. 분석 데이터는 단위를 표시용으로 변환하고 호환성이 확인된 원본 과학 시간으로 비교한다. 카메라 좌표 및 가상 사건 시각은 별도 표시 자료다. [계약과 비교 범위](TELEMETRY_ANALYSIS.md)
