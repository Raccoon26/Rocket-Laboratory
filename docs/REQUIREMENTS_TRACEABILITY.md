# Rocket Laboratory 요구사항 추적표

표의 검증은 각 DEV에 배정된 시험·감사 계획이다. DEV-00의 실제 문서 검증은 [완료 보고서](DEV-00_COMPLETION.md)에 기록한다. 교차 규칙은 이후 모든 관련 DEV에 적용하며 표의 DEV는 최초 적용 또는 주요 재검증 단계를 가리킨다.

[요구사항 목록](REQUIREMENTS.md) · [단계별 완료 기준](ROADMAP.md) · [DEV-17 M1 119개 요구사항 실제 감사](M1_REQUIREMENT_AUDIT.md)

DEV-17B 보완 검증은 `RL-03-OFFLINE`, `RL-03-ACCURACY`, `RL-03-PRIVACY` 및 UI·접근성·저장 관련 교차 규칙을 재검토한다. 실제 기능 및 화면별 차이와 배포 게이트는 [DEV-17B 구현 기록](DEV-17B_COMPLETION.md)에 연결한다.

DEV-17C의 기기·접근성·성능·안정성 증거는 `RL-03-HARDWARE`, `RL-13-RESPONSIVE`, `RL-14-RESOURCES`, `RL-14-TARGETS`, `RL-18-ROBUSTNESS`, `RL-18-PERSISTENCE`와 [M1 감사](M1_REQUIREMENT_AUDIT.md#dev-17c-증거와-교육-우선-추적)에 연결한다. 관제 입력과 재생 자원 해제는 [DEV-17C 보완 결과](DEV-17C_COMPLETION.md#dev-17c-성능-및-안정성-보완)에 연결한다.

DEV-17D 사전 준비의 호스트·비용·로컬 데이터·실기기 계획은 `RL-03-ZERO`, `RL-03-OFFLINE`, `RL-03-PRIVACY`, `RL-13-RESPONSIVE`, `RL-14-TARGETS`에 연결한다. [사전 준비](DEV-17D_PREPARATION.md)

DEV-17E는 기존 DEV-17의 M1 사용성 보완 제안이다. 직접 조작과 가상 발사 진입에는 `RL-07-VEHICLE`, `RL-09-LAUNCH`, `RL-13-UX`를, 표시 수준과 사용자 동선 검증에는 `RL-13-RESPONSIVE`, `RL-16-LANGUAGES`, `RL-V5-LEARNER-LEVELS`를 연결한다. 저장 패널에서 조립·발사·실험으로 가는 주소의 결함은 `RL-03-PRIVACY`, `RL-12-STORAGE`에서 추적한다. 단계·요구사항 수와 공개 조건을 유지하며 구현은 사용자 디자인 검토 뒤 결정한다. [감사 및 변경 제안](DEV-17E_USABILITY_AUDIT.md#로드맵과-추적표-제안)

2차 시안은 그림 중심 조립과 가상 발사, 20개 화면의 반응형·테마·표시 수준을 검토한다. 별도로 저장 패널의 세 링크, 루트·하위 경로, 새 주소 및 구형 북마크의 실제 검증 범위를 지정했다. [2차 시안과 P0 검증 계획](DEV-17E_DESIGN_REVIEW.md#p0-저장-패널-링크-수정-계획)

## 1. 작업 디렉터리

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-01-REPO | DEV-00 | Git과 파일 목록 확인 | 지정 루트와 시작 기준선·권한을 기록한다 |
| RL-01-PRESERVE | DEV-00 | 기준선과 변경 목록 비교 | 사용자 작업 손실과 저장소 이동·신규 원격이 없다 |

## 2. 프로젝트 정의

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-02-PURPOSE | DEV-00, DEV-11, DEV-13 | 명세 대조 및 사용자 동선 검증 | 가상 임무와 독립 교육 분석 각각의 동선을 검증한다. [DEV-13](DEV-13_COMPLETION.md) |
| RL-02-SCOPE | DEV-00, DEV-31 | 공개 기능·UI 감사 | 민간 교육 용도 안에서만 제공한다 |

## 3. 절대 준수 사항

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-03-WEB | DEV-04, DEV-08, DEV-15 | 오프라인 및 네트워크 테스트 | CPU 2D에서 가져온 기록, 영상 및 내보내기 대체 경로를 로컬 실행한다. 오프라인 재시작은 DEV-16이다. [DEV-15 검증](DEV-15_COMPLETION.md) |
| RL-03-ZERO | DEV-01, DEV-16, DEV-17 | 클린 프로필과 배포 비용 확인 | 로컬 정적 빌드와 공개 인프라 비용 가정을 구분한다. [DEV-16](DEV-16_COMPLETION.md) |
| RL-03-OFFLINE | DEV-16 | 버전별 자산 무결성·연결 차단·새 탭·재시작 | 필수 2D 앱과 로컬 기록의 새 탭 및 재시작을 검증한다. [DEV-16](DEV-16_COMPLETION.md) |
| RL-03-2D-FIRST | DEV-17, DEV-18, DEV-23 | 마일스톤 의존성·통합 검증 | M1 단독 2D, M2 2D 교육 완성 및 착수 승인, M3 공통 상태 전환을 각각 검증한다 |
| RL-03-HARDWARE | DEV-04, DEV-04D, DEV-17, DEV-25 | CPU-only 및 GPU 실기기 시험 | GPU 안정성과 무관하게 핵심 CPU 실행 가능 |
| RL-03-ACCURACY | DEV-03, DEV-17, DEV-25 | 표시 품질 변경 전후 비교 | DEV-13 수집 활성화 전후 승인 입력·결과 동등성을 검증했다. [DEV-13](DEV-13_COMPLETION.md) |
| RL-03-PRIVACY | DEV-14, DEV-16, DEV-17 | 오프라인 및 요청 검사 | 프로젝트 프래그먼트와 앱 캐시의 정적 요청 범위를 확인한다. [DEV-14 저장](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) |
| RL-03-CLAIMS | DEV-03, DEV-05, DEV-31 | 버전과 검증 근거 감사 | 미검증 범위가 명시되고 검증 완료로 표시되지 않는다 |

## 4. 물리 엔진

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-04-MODULES | DEV-02, DEV-03, DEV-30 | 인터페이스 및 모듈 주입 시험 | 기존 모델 변경 없이 적격 모듈을 등록한다 |
| RL-04-MECHANICS | DEV-05, DEV-11, DEV-29 | 등록부 PM-01~05의 기준 비교 | 모든 분야의 버전·적용 범위·검증 상태가 공개된다 |
| RL-04-FLOW | DEV-06, DEV-11, DEV-26 | 등록부 PM-06~10의 기준 비교 | 단계별 승인 영역과 한계가 기록된다 |
| RL-04-MATTER | DEV-26, DEV-27 | 등록부 PM-11~13의 독립 자료·수지 비교 | 물성 범위와 보존 근거가 연결된다 |
| RL-04-FIELDS | DEV-06, DEV-28 | 등록부 PM-14~17의 기준 비교 | 필드·환경의 적용 조건과 진단을 표시한다 |
| RL-04-ADVANCED | DEV-26, DEV-27, DEV-29, DEV-30 | 등록부 PM-18~21 및 연구 한계 검토 | 모델별 단계·과학적 적용 영역과 근거를 기록한다 |
| RL-04-RELATIVITY | DEV-03, DEV-29, DEV-30 | 등록부 PM-22~24 해석 기준·수렴 검증 | 적용 범위와 한계해·예외를 기록한다 |
| RL-04-COUPLING | DEV-30 | 등록부 PM-25~26 표본·수지 검증 | 연성·불확실성 가정과 허용 범위가 공개된다 |
| RL-04-CATEGORIES | DEV-00, DEV-31 | 분류와 상태 독립 점검 | 지원 분야 전체에 분류 및 상태가 있다 |
| RL-04-BASIS | DEV-03, DEV-06, DEV-31 | 참조 목록과 게이트 감사 | 의도한 교육 용도와 출처·증거가 버전으로 연결된다 |

## 5. CPU·GPU 하이브리드

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-05-SPLIT | DEV-04, DEV-04A, DEV-04B | 업무 분리·장치 탐지 검증 | 권위 상태와 CPU 단독 경로가 유지된다 |
| RL-05-PRECISION | DEV-04D, DEV-25 | CPU/GPU의 범위와 실패 테스트 | 정밀도 필요한 연산은 CPU, 부적격 GPU 작업은 격리된다 |
| RL-05-MODES | DEV-04C, DEV-23 | 모드 행렬 시험 | 기기 선택과 2D/3D 선택이 독립이고 실제 경로가 표시된다 |
| RL-05-GPU-FALLBACK | DEV-04A, DEV-04C, DEV-08, DEV-23 | 장치 상실 및 API 차단 주입 | CPU+2D 경로가 권위 상태를 유지한다 |
| RL-05-WASM | DEV-01, DEV-04, DEV-04A, DEV-18 | 기능성 스모크와 기능 차단 | 후보마다 적격 검증과 대체 경로를 기록한다 |

## 6. 공통 엔진과 렌더링

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-06-STATE | DEV-02, DEV-04, DEV-08, DEV-18 | 스냅샷과 시간 검증 | 두 렌더러가 동일 Worker 계약을 소비한다 |
| RL-06-VIEW2D | DEV-08, DEV-10, DEV-11, DEV-12 | GPU 차단 상태에서 각 투영과 장면 검사 | DEV-12에서 CPU 2D 다중 화면, 기존 직교 투영, 부분 실패와 Canvas 대체를 검증했다. [증거](DEV-12_COMPLETION.md) |
| RL-06-VIEW3D | DEV-18, DEV-19, DEV-20, DEV-21, DEV-22 | 기기별 시각·자산·카메라 시험 | 지원 기기에서 모든 요구 장면과 품질 조절이 설명된다 |
| RL-06-SWITCH | DEV-23 | 전환·전환 실패·시퀀스 비교 | 전환 전후 같은 runId, 시간 순서 및 기록 내용이다 |
| RL-06-ASSETS | DEV-18, DEV-23 | 초기 2D 네트워크와 SW manifest 검사 | 3D 자산·모듈 요청 0건 |

## 7. 가상 기체 커스터마이징

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-07-VEHICLE | DEV-09, DEV-19 | 외형 항목별 편집·복제·왕복 | 두 렌더러에서 같은 디자인이 유지된다 |
| RL-07-VEHICLE-BOUNDARY | DEV-02, DEV-09, DEV-19 | 외형 변경 후 물리 입력 비교 | 물리 입력 암묵 변경과 금지 도구가 없다. DEV-09E에서 관찰과 편집 모드를 바꾼 뒤 승인 입력과 CPU 결과 동등성을 재검사했다. [증거](DEV-09E_COMPLETION.md) |

## 8. 사용자 물리값

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-08-NUMERIC | DEV-07, DEV-16 | 언어별 정상·경계 입력 | 소수·지수·전각과 정규 SI, 온도차·각속도 검사를 연결한다. [DEV-16](DEV-16_COMPLETION.md) |
| RL-08-FIELD | DEV-07 | 필드 계약·시각·접근성 시험 | 지원 필드가 메타데이터와 오류 메시지를 가진다 |
| RL-08-UNITS | DEV-02, DEV-06, DEV-07 | 프로필 분리와 차원 왕복 | 저장값·범위를 유지한 표시 변환 |
| RL-08-REJECT | DEV-07 | UI·Worker 오류 및 범위 밖 테스트 | 유효하지 않은 조건은 실행되지 않는다 |

## 9. 지상 발사와 비행

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-09-LAUNCH | DEV-10, DEV-11, DEV-21 | 사건 출처와 화면 타임라인 일치 | DEV-10의 고정 가상 장면, 순서, 실패와 종료 이유를 검증했다. [증거](DEV-10_COMPLETION.md) |
| RL-09-FIDELITY | DEV-10, DEV-11, DEV-21 | 이탈 실패·중지·상승 분기, 결과 불변성 점검 | 확정 외형을 캡처하고 가상 사건과 독립 과학 입력·결과를 분리했다. [증거](DEV-10_COMPLETION.md) |

## 10. 카메라

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-10-PRESETS | DEV-12, DEV-22 | 시점별 표시와 2D 평면 대체 검사 | 웹에서 21개 기본 시점, 사용자 프리셋 및 평면 대체를 검증한다. 고급 3D는 DEV-22에서 검증한다. [증거](DEV-12_COMPLETION.md) |
| RL-10-ISOLATION | DEV-12, DEV-15, DEV-22, DEV-23 | 카메라·재생·녹화 전후 기록과 참조 비교 | 웹 관찰 전후의 기록·표본·임무 집계를 비교한다. [DEV-12 카메라](DEV-12_COMPLETION.md) · [DEV-15 재생](DEV-15_COMPLETION.md) |

## 11. 녹화와 영상

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-11-MEDIA | DEV-15, DEV-24 | 짧은 영상과 PNG 디코딩 | Canvas 실시간 녹화, 기록 기반 영상 및 PNG를 기기에서 확인한다. [DEV-15 검증](DEV-15_COMPLETION.md) |
| RL-11-REPLAY | DEV-15, DEV-24 | 시간 탐색·경계·속도 시험 | 원래 과학 표본, 기록 공백, 가상 사건과 카메라 전환을 확인한다. [DEV-15 검증](DEV-15_COMPLETION.md) |
| RL-11-RECORD-RECOVERY | DEV-14, DEV-15, DEV-24 | 강제 종료·quota·취소 주입 | 원본을 유지하고 미완성 영상의 인코더·스트림·버퍼를 해제한다. [DEV-14 저장](DEV-14_COMPLETION.md) · [DEV-15 출력](DEV-15_COMPLETION.md) |
| RL-11-CODECS | DEV-15, DEV-24 | 크기·FPS·코덱별 실제 출력·재생 시험 | 480p·24 fps와 720p·30 fps의 지원 조합을 확인한다. 상위 해상도는 확장 검증에서 다룬다. [DEV-15 실측](DEV-15_COMPLETION.md) |

## 12. 분석과 저장

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-12-TELEMETRY | DEV-13 | 그래프·표·이벤트의 데이터 대조 | 웹 교육 표본과 표·그래프를 검증했다. [DEV-13](DEV-13_COMPLETION.md) |
| RL-12-COMPARE | DEV-13, DEV-14, DEV-30 | 버전 고정 실험·기준·변환 분석 | 단위·시간 정합성과 과학 기록 비교를 검증했다. 웹 영속 기록을 검증했고 확장 검증은 후속 단계다. [DEV-13](DEV-13_COMPLETION.md) [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |
| RL-12-FORMATS | DEV-14, DEV-15, DEV-24 | 포맷별 왕복 또는 실제 브라우저 파일 평가 | 프로젝트·실험 파일, CSV·JSON·PDF 인쇄 및 영상의 버전·대체 경로를 명시한다. [DEV-14 파일](DEV-14_COMPLETION.md) · [DEV-15 출력](DEV-15_COMPLETION.md) |
| RL-12-STORAGE | DEV-14 | 장시간·오류·용량·다중 writer 시험 | 부분 실패에도 마지막 확정 데이터와 복구 경로가 유지된다 [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |

## 13. UI/UX

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-13-UX | DEV-00, DEV-07, DEV-08, DEV-09E, DEV-17 | 와이어프레임·단위 가독성 검토 | 주 화면이 핵심 조작과 관찰을 우선한다. DEV-09E는 기본·고급 모드, 키보드 전환, 360px 및 다섯 언어를 검증했다. [증거](DEV-09E_COMPLETION.md) · [DEV-17B 제품 화면](DEV-17B_COMPLETION.md) |
| RL-13-RESPONSIVE | DEV-00, DEV-08, DEV-16, DEV-17 | 대비·리플로우·보조 기기 및 기기 검토 | 오프라인과 자료실의 키보드·리플로우를 기존 화면과 함께 검증한다. [DEV-16](DEV-16_COMPLETION.md) · [DEV-17B 제품 화면](DEV-17B_COMPLETION.md) |
| RL-13-VISUAL-RESTRAINT | DEV-00, DEV-17, DEV-25 | 화면 디자인·효과·표 데이터 검토 | 실험에 필요한 정보와 출처가 보이는 상태를 유지한다 |
| RL-13-WIREFRAMES | DEV-00, DEV-01 | 8개 화면·토큰과 검토 시점 대조 | 사용자가 실제 UI 구현 전에 방향을 볼 수 있다 |

## 14. 저사양

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-14-TOOLING | DEV-01, DEV-17 | 8GB PC 네이티브 증분과 제한된 테스트 | 특수 장비 없이 개발 기본 경로가 동작한다 |
| RL-14-RESOURCES | DEV-04, DEV-14, DEV-17, DEV-23 | 큐·상한·취소 및 네트워크·저장 시험 | 청크·동시 작업 및 자산 양이 제한된다 [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |
| RL-14-TARGETS | DEV-17, DEV-25 | 실기기와 기준 패키지 측정 | 측정 조건과 목표의 달성 여부가 기록된다 |
| RL-14-POWER | DEV-04A, DEV-14, DEV-17, DEV-25 | 장시간·저전력·중단 시나리오 | 표시/부하 조절과 복구가 과학 기준을 지킨다 [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |

## 15. 기술 스택

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-15-STACK | DEV-00, DEV-01, DEV-17, DEV-18, DEV-24 | 후보 표 및 채택 시 버전별 점검 | 채택 근거·비용·대체 기능이 기록된다 |
| RL-15-DEPENDENCIES | DEV-01, DEV-14, DEV-15, DEV-17 | 의존성·기능 차단 경로 검사 | 기존 저장·2D·보고서는 선택 코덱 차단 조건에서도 접근할 수 있다. [DEV-14 저장](DEV-14_COMPLETION.md) · [DEV-15 출력](DEV-15_COMPLETION.md) |

## 16. 현지화

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-16-LANGUAGES | DEV-16 | 키 커버리지·오프라인 언어 전환·CJK | 다섯 언어를 앱과 함께 보유하고 로컬 선택 상태를 유지한다. [DEV-16](DEV-16_COMPLETION.md) |
| RL-16-I18N | DEV-07, DEV-16 | 지역별 입력·표시 및 포맷 왕복 | 언어 변경 전후의 정규 SI·계산 결과를 비교한다. [DEV-16](DEV-16_COMPLETION.md) |

## 17. 개발 로드맵

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-17-PHASES | DEV-00 | 전체 단계와 합격·선행 관계 점검 | 각 DEV에 고유 완료 조건과 의존이 있다 |
| RL-17-CONTINUOUS | DEV-00, DEV-31 | 로드맵과 DEV 증거 대조 | 개발 단계마다 관련 품질 증거를 남긴다 |

## 18. 과학 검증과 품질

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-18-SCIENCE-GATES | DEV-03, DEV-05, DEV-17, DEV-31 | V1~V3 기준 및 참조 기록 | 기준과 범위가 검토되고 결과가 통과한다 |
| RL-18-PARITY | DEV-04D, DEV-17, DEV-23, DEV-25 | V3~V4 교차 실행 | 지원 경로별 검증 결과를 보존한다 |
| RL-18-ROBUSTNESS | DEV-04, DEV-07, DEV-14, DEV-16, DEV-17 | V2·V5 실패 시나리오 | 버전 준비 취소, 캐시 퇴거, 손상 및 용량 오류를 확인한다. [DEV-14 저장](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) |
| RL-18-PERSISTENCE | DEV-14, DEV-16, DEV-17 | 구버전과 로컬 렌더·단위 시험 | 앱 버전 전환·원복과 프로젝트 데이터 보존을 대조한다. [DEV-14 저장](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) |
| RL-18-VALIDATION-STATE | DEV-00, DEV-03, DEV-31 | 모델 상태와 증거·기준 변경 검토 | 확인된 범위 안에서만 검증 상태를 승격한다 |

## 19. 설계 산출물

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-19-DELIVER | DEV-00 | 파일 인벤토리와 변경 검증 | 필수 파일 모두 존재하고 문서 책임이 분리된다 |
| RL-19-TRACE | DEV-00 | ID 양방향 대조 | 모든 요구사항에 같은 ID의 검증 행이 존재한다 |

## 20. Git과 완료 절차

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-20-BRANCH | DEV-00 | 브랜치와 기준선 비교 | 요청 브랜치 새 변경만 반영 |
| RL-20-COMMIT | DEV-00 | 스테이징 감사와 기록 확인 | 감사 대상과 커밋 내용이 일치한다 |
| RL-20-PR | DEV-00 | 원격 기준선·권한·PR 확인 | 가능 시 push·PR, 블로커는 현 상태로 기록 |
| RL-20-MERGE | DEV-00 | 저장소·PR의 게이트 및 병합 결과 확인 | 조건과 권한을 확인한 경로만 사용하며 상태를 보고 |

## 21. 완료 조건

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-21-COMPLETE | DEV-00 | 완료 기준 체크리스트와 근거 | 문서 단계의 요구사항 감사와 변경 범위가 확인된다 |

## 22. 완료 보고

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-22-REPORT | DEV-00 | 최종 보고와 파일 검증 | 필수 항목·미실행·Git 상태·다음 단계가 기재된다 |

## 23. 테스트 산출물과 저장 공간

| 요구사항 ID | DEV | 검증 방법 | 완료 조건 |
| --- | --- | --- | --- |
| RL-23-NO-REPEAT | DEV-00, DEV-01, DEV-31 | 재실행 사유·파일 인벤토리 대조 | 합리적 사유가 있고 보고·산출물 중복이 없다 |
| RL-23-RETAIN | 모든 DEV | 보존 항목·Git 변경 확인 | 검증 증거, 설치 의존성·도구체인 및 사용자 작업이 보존된다 |
| RL-23-ARTIFACTS | 모든 DEV | ignore 테스트와 CI 절차 검토 | 필수 Artifact와 필요한 캐시만 유지한다 |
| RL-23-DISK | 모든 DEV | 필수 검증·병합 후 동일 범위의 파일 수·바이트 비교 | 프로젝트 빌드 캐시를 제거하고 삭제·보존 내역을 수치로 기록한다 |

## DEV-01 검증 증거

| 기존 요구사항 ID | 확인한 DEV-01 범위 | 후속 검증 |
| --- | --- | --- |
| RL-03-ZERO, RL-03-PRIVACY | 루트와 저장소 하위 경로에서 상태 페이지의 같은 출처 자산만 요청 | 계정 없는 전체 2D, 오프라인·로컬 데이터 흐름 |
| RL-05-WASM, RL-14-TOOLING | 고정 Cargo/npm 워크스페이스, CPU Worker/WASM smoke 및 병렬도 제한 | SIMD·멀티코어·WebGPU·실기기 |
| RL-13-WIREFRAMES | 개발 점검 화면만 제공, 실제 UI의 검토 조건 유지 | 사용자 디자인 검토 및 제품 화면 검증 |
| RL-15-STACK, RL-15-DEPENDENCIES | 버전·라이선스·lockfile·CI와 GPU 비의존 기반 경로 점검 | 2D 핵심 기능과 선택 기술의 호환성 |
| RL-20-MERGE | 현행 승인·병합 절차 및 금지 규칙을 AGENTS.md에 반영 | 각 DEV의 원격 상태·권한에 같은 절차 적용 |
| RL-23-NO-REPEAT, RL-23-RETAIN, RL-23-ARTIFACTS, RL-23-DISK | 제한 테스트·증거 보존·일회성 임시 경로와 전후 저장량 | 이후 DEV에 동일 정책 적용 |

기존 81개 ID와 각각의 검증·완료 조건은 유지한다. 표의 결과는 기반 구축 범위에 해당한다. [DEV-01 완료 보고서](DEV-01_COMPLETION.md)

## DEV-02 검증 증거

| 기존 요구사항 ID | DEV-02 구현 및 검증 | 후속 범위 |
| --- | --- | --- |
| RL-04-MODULES, RL-05-PRECISION, RL-06-STATE | 의존성 없는 CPU f64 수학, 공통 3D 상태/시간/프레임, 합성 강체 변환 왕복과 wire 정밀도 | V&V가 필요한 모델·적분기·렌더러 |
| RL-08-UNITS, RL-08-REJECT, RL-08-FIELD | SI 카탈로그·차원·절대온도 및 온도차·입력 메타데이터, 표현 범위와 비유한 값 거부 | 가상·지구 환경과 지역별 UI |
| RL-12-COMPARE, RL-12-STORAGE, RL-18-PERSISTENCE | 상태·메시지·순번·버전 공통 계약, 구조·범위·옵션·중복 검증과 JSON 왕복 | 분석, 파일 포맷, 지속 저장·마이그레이션 |
| RL-18-SCIENCE-GATES, RL-18-VALIDATION-STATE, RL-23-DISK | 수학 기준·공통 fixture·기기 실측과 정리 내역, 기존 모델 검증 상태 보존 | 모델·CPU/GPU 검증 및 제품 실측 |

기존 81개 ID와 검증 계획을 유지했다. [DEV-02 검증 기록](DEV-02_COMPLETION.md)

## DEV-03 검증 증거

| 기존 요구사항 ID | DEV-03 구현 및 검증 | 후속 범위 |
| --- | --- | --- |
| RL-03-ACCURACY, RL-04-MODULES, RL-05-PRECISION | CPU f64 고정·적응 적분기, 성분별 오차·콜백 경계와 입력 검증 | 모델과 실제 병렬 계산 |
| RL-04-BASIS, RL-18-SCIENCE-GATES | 독립 해석해·보존량·고정 4차 수렴과 적응 국소 제어 비교 | 실제 모델 제한과 V&V |
| RL-06-STATE, RL-18-ROBUSTNESS | 공통 시간의 범위, 사건, 실패 및 취소·작업량 검사 | Worker 실행·출력·저장 |
| RL-18-VALIDATION-STATE, RL-23-DISK | 후보 26개의 검증 상태 보존, 수치 시험과 산출물 전후 측정 | 후속 도메인 증거 |

기존 81개 ID와 검증 계획을 유지했다. [DEV-03 검증 기록](DEV-03_COMPLETION.md)

## DEV-04 검증 증거

| 요구사항 | DEV-04 증거 | 남은 적용 범위 |
| --- | --- | --- |
| RL-03-WEB, RL-03-HARDWARE | GPU 미사용, 비격리 정적 루트·하위 경로의 Worker f64 | 공개 2D와 오프라인·내보내기 |
| RL-05-SPLIT, RL-05-WASM | 독립된 Scalar/SIMD 자산, SAB 프로브, 격리 Pool과 Scalar 대체 | GPU 및 실제 제품 자원 행렬 |
| RL-06-STATE | 기존 science-v1 스냅샷, 재개 후 시간·상태·순번 비교 | 렌더러 두 경로 |
| RL-14-RESOURCES, RL-18-ROBUSTNESS | 분할, 승인 상태, 취소·실패·재초기화, 버퍼·Worker 상한 | 제품 부하 및 장시간 검증 |
| RL-18-PARITY | 네이티브·WASM의 합성 결과와 Scalar/SIMD/Pool 비교 | GPU 및 공개 모델의 전체 교차 검증 |

[DEV-04 완료 보고서](DEV-04_COMPLETION.md)

## DEV-04A 검증 증거

| 요구사항 | 이번 단계 증거 | 후속 검증 |
| --- | --- | --- |
| RL-03-HARDWARE, RL-05-SPLIT, RL-05-GPU-FALLBACK | GPU 부재·거부·손실 상황의 독립 CPU f64 Worker | 승인된 실제 GPU 작업의 대체 |
| RL-05-WASM, RL-14-POWER | Secure Context·어댑터·기능·제한·장치·전력 선호 옵션 및 실제 장치 관측 | 다기기 장시간·발열·전력 실측 |
| RL-05-PRECISION, RL-18-PARITY, RL-18-ROBUSTNESS | 고정 정수 참조, 시간 제한, 세대 격리, 버퍼 정리 및 CPU 기준 유지 | 과학·성능 적격성, GPU 병렬 및 혼합 판단 |
| RL-23-RETAIN, RL-23-ARTIFACTS, RL-23-DISK | 개발 중 캐시 활용 및 필수 검증·병합 후 프로젝트 전용 캐시 정리 절차 | 이후 DEV에 상시 적용 |

[DEV-04A 완료 보고서](DEV-04A_COMPLETION.md)

## DEV-04B 검증 증거

| 요구사항 | 이번 단계 증거 | 후속 검증 |
| --- | --- | --- |
| RL-03-HARDWARE, RL-05-SPLIT, RL-05-GPU-FALLBACK | 고정 WGSL 및 독립 CPU Worker, GPU 부재·실패 시 합성 CPU 대체 | 제품 작업의 자동 분배·대체 |
| RL-05-PRECISION, RL-18-PARITY, RL-18-ROBUSTNESS | f64 CPU 참조, f32 오차·한도 및 작업 무효화, Edge·Chrome 가속 표본 | 제품 수준 과학 및 성능 승인 |
| RL-14-RESOURCES, RL-23-DISK | 자원 한도, 병합 후 Rust·정적 산출물 확인 및 정리 계획 | 장시간 제품 자원 실측 |

[DEV-04B 완료 보고서](DEV-04B_COMPLETION.md)

## DEV-04C 검증 증거

| 요구사항 | 이번 단계 증거 | 후속 검증 |
| --- | --- | --- |
| RL-05-MODES, RL-05-SPLIT, RL-03-HARDWARE | 네 정책, f64 우선, 무승인 GPU 비활성, 실기기 합성 Hybrid | 실제 제품 UI 연결 |
| RL-05-PRECISION, RL-05-GPU-FALLBACK, RL-18-PARITY | CPU 재검증, 적격성 범위와 세대 검사, 실패 시 한 번의 CPU 재실행 | DEV-04D 과학·성능 승인 |
| RL-14-RESOURCES, RL-18-ROBUSTNESS, RL-23-DISK | 제한 큐·자원 예약, 순번, 취소·시한·중복 방지, 병합 후 정리 계획 | 장시간 부하 및 제품 배치 |

[DEV-04C 완료 보고서](DEV-04C_COMPLETION.md)

## DEV-04D 검증 증거

| 요구사항 | 이 단계 검증 | 후속 범위 |
| --- | --- | --- |
| RL-03-HARDWARE, RL-05-PRECISION, RL-18-PARITY | CPU Scalar·SIMD·독립 Pool f64와 GPU f32의 독립 참조, 기존 수치해석 | 장치·브라우저 및 커널별 승인 |
| RL-05-MODES, RL-05-GPU-FALLBACK | 제품 네 모드의 무승인 Scalar, 진단 Hybrid, 모의 장치 손실·취소·대체 | 제품 모델별 정확성 및 성능 측정 |
| RL-03-HARDWARE, RL-05-PRECISION | 실기기 짝지은 전체 시간, 만료·스키마·범위·세대 조건, CPU 단독 경로와 외부 요청 0건 | 4 GiB 실기기 및 공유 메모리 WASM 스레드 별도 검증 |

[DEV-04D 완료 보고서](DEV-04D_COMPLETION.md)

## DEV-05 검증 증거

| 요구사항 | 이 단계 증거 | 다음 검증 범위 |
| --- | --- | --- |
| RL-03-CLAIMS, RL-04-MECHANICS, RL-18-SCIENCE-GATES | PM-01~04 교육 모델의 개별 버전 및 LIMITED 등급, 해석해·보존·수렴·오류 기준 | 연성, 지구 환경, 모델별 적용 범위 |
| RL-05-PRECISION, RL-18-PARITY | 네이티브 Rust와 실 브라우저 f64 WASM, 기존 CPU·GPU 합성 회귀 | 새 GPU 커널별 별도 승인 |

[모델 승인 근거와 완료 보고서](DEV-05_COMPLETION.md)

## DEV-06 검증 증거

| 요구사항 | 검증 범위 | 후속 범위 |
| --- | --- | --- |
| RL-03-CLAIMS, RL-04-BASIS, RL-18-SCIENCE-GATES, RL-18-VALIDATION-STATE | 1976 표준 대기와 WGS84의 독립 기준, 폐구간·층 경계·세부 LIMITED | 상층, 실측 대기 및 실제 지구 자세 |
| RL-06-STATE, RL-08-UNITS, RL-08-REJECT, RL-08-FIELD | 고도 기준과 SI 온도·기압·밀도, 공통 시간·프레임, 가상 프로필 오류 검증 | 편집 UI, 지속 저장 |
| RL-03-PRIVACY, RL-05-PRECISION, RL-18-PARITY, RL-18-ROBUSTNESS | 로컬 CPU 네이티브·WASM, 적분과 별도 유휴 조회, 외부·GPU 자산 요청 0건, ABI 상한 | 브라우저 및 기기 조합 확대 |
| RL-23-RETAIN, RL-23-DISK | 원본 최소 데이터 보존과 병합 후 프로젝트 빌드 저장 공간 검증 | 후속 DEV 동일 정책 |

[검증과 잔여 범위](DEV-06_COMPLETION.md)

## DEV-07 검증 증거

| 기존 요구사항 | 이번 단계 검증 | 후속 범위 |
| --- | --- | --- |
| RL-08-UNITS, RL-08-REJECT, RL-08-FIELD | SI, 단위 종류, 숫자 및 필드 메타데이터, 경계, 복합 입력 재검증 | 사용자 승인 제품 UI 및 새 물리 모델 |
| RL-16-I18N | 브라우저 선호 언어, 영어 대체, 로컬 수동 선택과 고정 SI 입력 | 제품 전역 용어 및 오프라인 언어 팩 |
| RL-05-PRECISION, RL-06-STATE, RL-18-ROBUSTNESS | 공통 f64 입력과 변경 불가능한 실행 스냅샷, Worker 직접 입력 거부 | 저장·복원·후속 플랫폼 |
| RL-03-PRIVACY, RL-18-PARITY | CPU 로컬 Worker 및 네이티브, 외부 요청·GPU 자산 없는 두 정적 경로 | 공개 오프라인 및 기기 조합 |
| RL-13-WIREFRAMES, RL-23-DISK | 검토용 입력 화면, 검증 뒤 생성 산출물 정리 | 제품 디자인 검토 및 후속 저장 |

[입력·접근성·저장 검증](DEV-07_COMPLETION.md)

## v4.0 추가 요구사항 추적

각 행의 검증 조건에 더해 [공통 과학 게이트](SCIENTIFIC_VALIDATION.md), [자원 예산](PERFORMANCE_BUDGET.md), [접근성 게이트](UI_UX_DESIGN.md), [로컬 보안 정책](SECURITY_PRIVACY.md)을 적용한다. 계획 상태의 증거는 설계와 선행 기록으로 제한되며 검증은 담당 DEV에서 추가한다.

| 요구사항 ID | 플랫폼 | 담당 | 선행 | 완료 및 검증 조건 | 상태 · 증거 |
| --- | --- | --- | --- | --- | --- |
| RL-V4-2D-CONTRACT | web·desktop | DEV-08 | DEV-04·DEV-07 | run·프레임·시간·이벤트 경계와 CPU 입력·승인점 동등성을 대조한다. | 구현 · [검증 기록](DEV-08_COMPLETION.md) |
| RL-V4-2D-PROJECTION | web·desktop | DEV-08 | DEV-02·DEV-07 | 독립 좌표와 길이 기준, 비유한 값, 높은 DPR, 넓고 좁은 화면을 대조한다. | 구현 · [검증 기록](DEV-08_COMPLETION.md) |
| RL-V4-2D-REVIEW | web | DEV-08 | DEV-04·DEV-07 | Canvas 실패와 GPU API 차단, 360 px, 로컬 경로 두 가지, 외부 요청 0건을 시험한다. | 구현 · [검증 기록](DEV-08_COMPLETION.md) |
| RL-V4-2D-BUDGET | web·desktop | DEV-08 | DEV-04·DEV-07 | 화질 간 과학 결과 동등성과 실제 프레임 비용, 해제 뒤 버퍼·예약 작업을 대조한다. | 구현 · [검증 기록](DEV-08_COMPLETION.md) |
| RL-V4-VEHICLE-TREE | web·desktop | DEV-09 | DEV-08 | 외형 변경의 물리 입력 불변성, 참조·순환·길이 상한 및 버전 판별을 검사한다. | 구현 · [검증 기록](DEV-09_COMPLETION.md) |
| RL-V4-VEHICLE-PARTS | web·desktop | DEV-09A | DEV-09 | 부품 분류의 완전성, 이름·설명·재질·색상·로고의 크기 및 파일 검증을 확인한다. | 검증 · 24개 항목, 예제 로고 참조와 키보드 편집. 로고 파일 검증은 DEV-14에 기록했다. [증거](DEV-09A_COMPLETION.md) [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |
| RL-V4-VEHICLE-SHAPE | web·desktop | DEV-09A | DEV-09 | 동일 외형의 2D/3D 스키마 및 렌더 상한과 물리 설정 불변성을 검증한다. | 검증 · 2D와 공통 외형 데이터, CPU 동등성. 3D 표시는 DEV-19. [증거](DEV-09A_COMPLETION.md) |
| RL-V4-VEHICLE-STAGES | web·desktop | DEV-09B | DEV-09A | 드래그와 키보드 동등성, 단계별 독립 편집, 되돌리기 이력 메모리 상한을 확인한다. | 검증 · 웹 2D 트리·슬롯·배치, 키보드·드래그와 제한된 이력. 설치형 검증은 후속 단계. [증거](DEV-09B_COMPLETION.md) |
| RL-V4-VEHICLE-PRESETS | web·desktop | DEV-09C | DEV-09B | 프리셋 별 모델 ID·버전·범위·가정·검증 상태와 가상 분류의 표시를 확인한다. | 검증 · 웹 버전형 교육 분류·출처·적용 범위와 개별 엔진 설정. [증거](DEV-09C_COMPLETION.md) |
| RL-V4-VEHICLE-INPUT | web·desktop | DEV-09D | DEV-07·DEV-09C | 무효 연결·범위 이탈 오류, 승인 입력 불변성과 키보드 오류 탐색을 확인한다. | 검증 · 웹 독립 프로필 6개, CPU 재검증·명시적 연결·해제, SI 및 과거 기록 불변성, 2D 결과와 오류 포커스. Desktop 검증은 후속 범위다. [계약](SCIENCE_INPUT_LINK.md) · [증거](DEV-09D_COMPLETION.md) |
| RL-V4-VEHICLE-VIEWS | web·desktop | DEV-09E | DEV-09D | 시각 효과 표기, 실험으로 검증된 물리량만 표시, 모드별 입력·출력 일치와 메모리 상한을 검사한다. | 검증 · 웹 외형 6개 모드, 승인 질량·힘 입력 및 온도 조회 안내, 모드 전환과 원본·과학 입력 불변성. [계약](VEHICLE_VIEW_MODES.md) · [증거](DEV-09E_COMPLETION.md) |
| RL-V4-FACILITY-CATALOG | web·desktop | DEV-10A | DEV-10·DEV-09E | 시설 등록부, 해안·평원·사막·주야·구름·안개·비·눈의 시각 표현, 편집 접근성과 상한을 검증한다. | 웹 12종과 시설 디자인 v1, 환경 조합, 드래그와 숫자 편집 검증. 수증기는 DEV-10 장식 효과를 유지한다. 급수 운용 및 고품질 3D는 후속 범위다. [계약](SPACEPORT_DESIGNER.md) · [증거](DEV-10A_COMPLETION.md) |
| RL-V4-MISSION-CONTROL | web·desktop | DEV-10A | DEV-10·DEV-09E | 실패 분기와 마지막 유효 상태 보존, 키보드 제어와 상태 알림을 검증한다. | 웹 가상 준비 확인·카운트다운·보류·재개·중지·취소, 표시 오류 대체와 세션 기록을 검증했다. 영구 저장·영상·고급 카메라의 지원 상태를 안내한다. [계약](MISSION_CONTROL.md) · [증거](DEV-10A_COMPLETION.md) |
| RL-V4-FLIGHT-EVENTS | web·desktop | DEV-11 | DEV-10A | 가상 시나리오 사건과 모델 사건의 출처, 시각 효과의 별도 표시 및 시간 순서를 검증한다. | 웹 가상 대기권·우주, 보조 로켓·단·덮개 분리, 탑재체 및 태양광 전개 사건 v1. 재진입·회수는 DEV-11A, 공통 3D 표시는 DEV-21 범위다. [관제 계약](MISSION_CONTROL.md) · [증거](DEV-11_COMPLETION.md) |
| RL-V4-RECOVERY-SCENES | web·desktop | DEV-11A | DEV-11 | 전개·접촉·회수와 성공·실패·중단의 장면 및 기록을 대조한다. | 웹의 재진입·육상·착함·착수·활주로·포획·낙하산·운송과 가상 실패를 검증한다. [설계](RECOVERY_AND_REUSE.md) · [증거](DEV-11A_COMPLETION.md) |
| RL-V4-RECOVERY-PARTS | web·desktop | DEV-11A | DEV-09E·DEV-11 | 부품의 개수·위치·각도·재질·전개 변경과 과학 입력 불변을 확인한다. | 웹에서 확정 외형과 위치를 재사용하고 대표 부품과 지정 시설의 ID를 사건에 남긴다. [설계](RECOVERY_AND_REUSE.md) · [증거](DEV-11A_COMPLETION.md) |
| RL-V4-RECOVERY-HISTORY | web·desktop | DEV-11B | DEV-11A | 과거 임무 입력·결과의 불변성 및 기체 revision 보존을 확인한다. 영구 저장은 DEV-14에서 검증했다. | 웹 세션의 기체 ID·임무·재사용 집계·점검·정비·교체·독립 실험 참조와 한도를 검증한다. [설계](RECOVERY_AND_REUSE.md) · [증거](DEV-11B_COMPLETION.md) [DEV-14 웹 저장 검증](DEV-14_COMPLETION.md) |
| RL-V4-LAB-MODELS | web·desktop | DEV-26~DEV-30 | M1·DEV-05·DEV-06·DEV-07 | 모델별 ID·버전·SI·출처·가정·유효 범위·독립 참조·오차·보존량·검증 상태를 연결한다. | 계획 · [설계](PHYSICS_MODEL_REGISTRY.md) |
| RL-V4-LAB-EFFECTS | web·desktop | DEV-30 | DEV-26~DEV-29 | 검증된 개별 또는 결합 범위만 실행하며 가상 조건의 표현과 기준 대비 차이를 확인한다. | 계획 · [설계](PHYSICS_ENGINE.md) |
| RL-V4-ANALYSIS-COMPARE | web·desktop | DEV-13 | DEV-11B·DEV-12 | 시간·단위·좌표계 정합성과 서로 다른 조건의 표시, 표와 그래프의 동등한 접근 경로를 확인한다. | 웹 기술 검토 · [DEV-13 증거](DEV-13_COMPLETION.md) |
| RL-V4-ANALYSIS-REPORT | web·desktop | DEV-15 | DEV-13·DEV-14 | 메타데이터 보존, 설치/브라우저별 형식 감지, 메모리 및 출력이 로컬에서 유지되는지 시험한다. | 웹 CSV·JSON·인쇄 경로 · [DEV-15 검증](DEV-15_COMPLETION.md) · [DEV-17B 제품 화면](DEV-17B_COMPLETION.md) |
| RL-V4-SCIENCE-LIBRARY | web·desktop | DEV-16·DEV-31 | DEV-13·DEV-15 | 자료 링크·버전과 다국어·오프라인 제공, 등록부와 사용 상태 일치를 검증한다. | 웹 자료실 · [DEV-16](DEV-16_COMPLETION.md) · [자료실](SCIENCE_LIBRARY.md) |
| RL-V4-CAMERA-PRESETS | web·desktop | DEV-12 | DEV-08·DEV-11A | 카메라 변경 전후 동일 과학 상태·시간·기록과 키보드 조작을 확인한다. | 웹 · DEV-12 직교 카메라와 키보드·과학 상태 독립성 검증. Desktop 검증 대기. [증거](DEV-12_COMPLETION.md) |
| RL-V4-CAMERA-MULTI | web·desktop | DEV-12·DEV-25·DEV-35 | DEV-12·DEV-23 | 동시성·디스플레이·입력 장치별 자원 상한과 단일 화면 대체를 확인한다. | 웹 · DEV-12 최대 4개, 총 픽셀 상한, Low와 좁은 화면 대체 검증. 실기기 성능과 별도 창은 후속 검증. [증거](DEV-12_COMPLETION.md) |
| RL-V4-RECORD-2D | web·desktop | DEV-15 | DEV-12·DEV-14 | 기록·재생 시간 분리, 로컬 출력과 실제 재생 가능한 형식 감지, 실패 시 원본 보존을 검증한다. | 웹 기록 재생·영상·PNG · [DEV-15 검증](DEV-15_COMPLETION.md) · [DEV-17B 제품 화면](DEV-17B_COMPLETION.md) |
| RL-V4-RECORD-3D | web·desktop | DEV-24 | DEV-15·DEV-23 | 가용 코덱·해상도별 시험, GPU 메모리/장치 손실 및 원본 과학 기록 보존을 확인한다. | 계획 · [설계](RECORDING_EXPORT.md) |
| RL-V4-GRAPHICS-BACKEND | web·desktop | DEV-18·DEV-23 | M2·사용자 착수 승인 | 기능·실기기·시각 회귀·장치 손실/복구를 확인하고 그래픽 GPU 지원을 연산 적격성과 별도로 판정한다. | 계획 · [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-VEHICLE | web·desktop | DEV-19 | DEV-09E·DEV-18 | 2D/3D 버전·식별·외형 데이터 일치와 자산 예산을 검증한다. | DEV-09E 공통 관찰 계약, DEV-19 고품질 3D 검증 예정. [설계](RENDERING_ARCHITECTURE.md) · [관찰 계약](VEHICLE_VIEW_MODES.md) |
| RL-V4-GRAPHICS-WORLD | web·desktop | DEV-20 | DEV-18 | LOD·거리 기반 품질·컬링·인스턴싱·캐시와 좌표 원점 이동이 과학 값을 바꾸지 않는지 확인한다. | 계획 · [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-EVENTS | web·desktop | DEV-21 | DEV-11A·DEV-19·DEV-20 | 2D/3D 사건 일치, 효과의 과학 출처 표기와 유무에 따른 상태 동등성을 검증한다. | 계획 · [설계](FLIGHT_VISUALIZATION.md) |
| RL-V4-GRAPHICS-LIGHT | web·desktop | DEV-22 | DEV-12·DEV-21 | 효과의 시각·음향 대체와 프레임·메모리 예산, 검증 근거가 있는 데이터의 구분을 확인한다. | 계획 · [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-ASSETS | web·desktop | DEV-18·DEV-20·DEV-23 | M2·사용자 착수 승인 | 2D 로드의 3D 자산 요청 0건, 출처·라이선스·재배포 권리와 저장 상한을 검증한다. | 계획 · [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-QUALITY | web·desktop | DEV-25 | DEV-04D·DEV-24 | FHD/QHD/4K·30/60/120 FPS·무제한 후보를 실제 기기와 RTX 3090/4090급 표본에서 측정한다. | 계획 · [설계](PERFORMANCE_BUDGET.md) |
| RL-V4-DESKTOP-SHARED | desktop | DEV-32 | M3 | 웹과 설치형 간 동일 계약·모델·단위·UI·렌더러·자료의 호환과 기기별 지원을 입증한다. | 계획 · [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-COMPUTE | desktop | DEV-33 | DEV-32 | WASM과 동일 입력/출력·시간·오차 및 별도 전체 실행 성능 검증과 기존 CPU 대체를 시험한다. | 계획 · [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-FILES | desktop | DEV-34 | DEV-32·DEV-14 | 최소 권한, 오류와 비정상 종료 후 복구, 명시적 버전 마이그레이션·재검증을 시험한다. | 계획 · [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-GRAPHICS | desktop | DEV-35 | DEV-33·DEV-34 | WebView 실측, 회복 및 연속 실행, 기기별 메모리·GPU·저장 예산을 검증한다. | 계획 · [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-PACKAGE | desktop | DEV-36 | DEV-35 | 격리된 환경 설치·업데이트·복구, 오프라인 시작·웹과 설치형 파일 왕복 및 배포 비용을 검증한다. | 계획 · [설계](DESKTOP_ARCHITECTURE.md) |

[DEV-08 완료 보고서](DEV-08_COMPLETION.md)에 기존 RL-06-STATE, RL-06-VIEW2D, RL-05-GPU-FALLBACK, RL-13-UX, RL-13-RESPONSIVE의 해당 단계 증거를 연결한다.

## DEV-08 후속 현지화 검증

| 기존 요구사항 | 현재 화면의 증거 | 후속 검증 |
| --- | --- | --- |
| RL-16-LANGUAGES | 홈·입력/환경·2D·CPU/GPU의 en·ja·ko·zh-Hans·zh-Hant 카탈로그와 360 px 시험 | DEV-16 통합 언어 검수·오프라인 언어팩 |
| RL-16-I18N | 공통 용어·키와 보간 변수, 언어 선택 유지 및 언어 전환 전후 입력·계산 결과 동등성 | DEV-16 제품 전역 교환 및 접근성 |
| RL-V4-2D-REVIEW | Canvas/DOM 상태·오류·조작의 5개 언어와 키보드 레이블, 과학 결과 회귀 | M1 기기·지원 기술 전체 검증 |

[완료 보고서](DEV-08_COMPLETION.md) · [상시 현지화 정책](LOCALIZATION.md)

## DEV-09 후속 증거

RL-07-VEHICLE과 RL-07-VEHICLE-BOUNDARY의 조립 스키마·복제·직렬화·2D 표시와 과학 입력 불변성을 DEV-09에서 검증한다. 공통 외형의 3D 일치와 외형 편집기 고급 제어는 담당 후속 DEV의 기준을 따른다. [조립 계약](VEHICLE_ASSEMBLY.md) · [검증 기록](DEV-09_COMPLETION.md)

## v5.0 교육 우선 요구사항 추적

기존 119개 ID의 검증 이력을 보존하고 아래 계획 10개를 추가했다. 총 129개이며 이 표는 현재 구현이나 외부 검증을 뜻하지 않는다.

| 요구사항 ID | 담당 범위 | 완료 근거 | 상태 |
| --- | --- | --- | --- |
| RL-V5-LEARNER-LEVELS | DEV-31 / 설명 수준 | 같은 실험에서 수준을 바꾸어 권위 표본·설정·저장 비교, 대표 학습자 동선 확인 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-CONCEPT-EXPLANATIONS | DEV-31 / 원리와 콘텐츠 | 콘텐츠별 설명·그림·관찰·오개념·심화 정보 목록, 자연스러움 및 과학 정확성 검토 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-DIRECT-LAB | DEV-26~31 | 예제와 직접 입력, 수준별 결과 동등성, V1–V6와 모델별 근거 확인 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-REAL-VEHICLE-CATALOG | DEV-31 / 실제 발사체 도감 | 공개 출처·권리·자료와 실험 데이터 분리 확인, 실제 설계·제작·운용·성능 판정 및 최적화 경계 확인 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-CLASSROOM | DEV-31 / 수업과 전시 | 수업 예제·활동지·오프라인 동선 검토, 실제 교사·교육 전문가 검토 및 기관 관계 증거 분리 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-READING-SUPPORT | DEV-31 / 학습 접근성 | 지원하는 음성·후리가나의 화면 문맥 및 대체 기능 확인, 보조기술 시험 결과 기록 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-LANGUAGE-QUALITY | DEV-31 / 전체 언어 리마스터 | 언어별 유창한 검토자·과학/교육 검토 상태, 용어집과 문맥별 실제 화면 증거 기록 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-VISUAL-CREATOR | DEV-31 / 외형과 그래픽 리마스터 | 시안 승인과 구현 비교, 스케치·편집/되돌리기·키보드 대체·저장 호환 검증 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-EDUCATION-UI | DEV-31 / 교육 UI 리마스터 | 디자인 승인과 실제 비교, 기능·접근성·저사양·오프라인 회귀 확인 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-EDUCATION-GATE | M2 / DEV-18 착수 확인 | 기술/공개/착수 승인 및 실기기 증거를 각각 추적하고 M3에서 공통 상태 회귀를 검증 | 계획 · [완료 게이트](ROADMAP_V5_EDUCATION_FIRST.md) |

## DEV-17D 정적 호스트 로컬 증거

기존 RL-03-ZERO·RL-03-OFFLINE·RL-03-PRIVACY의 로컬 증거에 Cloudflare 정적 구성과 비용 조건, 파일 78개의 HTTP·MIME·해시, 강제 CSP·동일 출처 CPU, 합성 A/B 원복 및 주소 경계 관찰을 연결한다. 실제 계정 플랜·청구·권한, 활성화 승인·운영 HTTPS 및 실기기 검증은 대기다. [로컬 검증](DEV-17D_VALIDATION_ENVIRONMENT.md) · [M1 게이트](M1_RELEASE_CHECKLIST.md)

후속 실제 배포에서 RL-03-ZERO의 지정 계정 Free 및 구독 0건, RL-03-PRIVACY의 HTTPS 응답 헤더와 정적 파일 무결성을 확인했다. HTTP 강제 전환 실패로 공개 경로를 비활성화했다. RL-03-OFFLINE의 실제 출처 시험과 실기기 검증은 대기다. [실제 배포 및 종료](DEV-17D_COMPLETION.md)
