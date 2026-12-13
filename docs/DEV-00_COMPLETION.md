# DEV-00 완료 보고서

**최종 판정 · READY_WITH_LIMITATIONS.** v3.1 설계 감사는 PASS다. DEV-01의 저장소 구조 및 환경 준비를 시작할 수 있다. 사용자 디자인 검토 후 실제 UI를 구현한다. 기기·브라우저·물리 모델 검증은 각 구현 DEV의 종료 근거로 남긴다.

## 1–2. 판정 및 파일 인벤토리

v3.1 요청 23개 절, 고유 요구사항 81건, DEV 36개와 공개 마일스톤 3개, 화면 8개, 물리 모델 후보 26건을 설계 기준선으로 반영했다. 기존 README의 두 줄은 보존하고 읽을 순서와 범위를 추가했다. 그 밖의 필수 Markdown 30개와 임시 산출물 제외용 .gitignore를 추가했다.

| 구분 | 작성 또는 수정 파일 |
| --- | --- |
| 루트 | [README.md](../README.md), [AGENTS.md](../AGENTS.md), [.gitignore](../.gitignore) |
| 명세·계획·감사 | [PROJECT_SPEC.md](PROJECT_SPEC.md), [REQUIREMENTS.md](REQUIREMENTS.md), [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md), [ROADMAP.md](ROADMAP.md), [RISK_REGISTER.md](RISK_REGISTER.md), [DEV_STATUS.md](DEV_STATUS.md), DEV-00_COMPLETION.md(이 보고서) |
| 엔진·과학·성능 | [ARCHITECTURE.md](ARCHITECTURE.md), [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md), [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md), [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md), [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md), [TEST_STRATEGY.md](TEST_STRATEGY.md), [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md), [PERFORMANCE_BUDGET.md](PERFORMANCE_BUDGET.md) |
| 화면·비행 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md), [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md), [UI_UX_DESIGN.md](UI_UX_DESIGN.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md), [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md), [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| 로컬 데이터·배포 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md), [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md), [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md), [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md), [DEPLOYMENT.md](DEPLOYMENT.md), [LOCALIZATION.md](LOCALIZATION.md), [LICENSES.md](LICENSES.md) |

## 3–10. 구조·디자인·모델·로드맵

- **프로젝트 구조와 아키텍처** · 앱 셸, 버전 계약, 물리 Worker와 Rust/WASM, 선택 GPU 계산, 독립 렌더러, 브라우저 기록/분석/내보내기, 오프라인 배포의 경계를 확정했다. 실제 디렉터리 생성은 DEV-01 범위다. [전체 구조](ARCHITECTURE.md)
- **UI/UX** · Home부터 Settings까지 8개 화면과 PC·태블릿·폰 배치를 제시했다. 시뮬레이션 우선, 흑연·회색·남색의 두 테마, 조작·단위의 명확성, 차트에 대응하는 표를 기본으로 삼는다. [와이어프레임](UI_UX_DESIGN.md) · [디자인 시스템](DESIGN_SYSTEM.md)
- **하이브리드** · Auto 기본, CPU·GPU Priority·Hybrid의 선택 규칙과 CPU f64 권위 상태, GPU 적격화 및 오류 재시도 경로를 정의했다. 계산 모드와 화면 모드는 독립이다. [연산 설계](CPU_GPU_ARCHITECTURE.md)
- **저사양** · GPU 없는 단일 Worker + Canvas 2D, 4GB PC 목표·8GB 내장 그래픽 기준, 렌더 품질·작업량·저장 제한으로 부하를 조절한다. [저사양](LOW_SPEC_SUPPORT.md) · [성능 목표](PERFORMANCE_BUDGET.md)
- **물리와 검증** · 고전·중력·대기부터 연성까지 후보 26건과 근사·연구 한계를 정의했다. 전부 UNVERIFIED다. 해석해·보존·차원·수렴·모델 유효 영역 및 CPU/GPU와 브라우저 동등성 기준을 정의했다. [모델 목록](PHYSICS_MODEL_REGISTRY.md) · [검증 게이트](SCIENTIFIC_VALIDATION.md)
- **당시 로드맵** · DEV-00~17과 04A~04D를 거쳐 독립 2D를 공개하고, DEV-18~25에서 2D·3D 통합, DEV-26~31에서 다중 물리를 공개한다. 36개 단계마다 선행 관계와 완료 기준을 두었다. [전체 로드맵](ROADMAP.md)

## 11. 완료 조건 감사

| 요청의 완료 항목 | 설계 감사 근거 |
| --- | --- |
| v3.1 누락, 전체 추적표, DEV별 완료 기준 | 23개 원문 절을 순서대로 대조했고 81개 ID를 요구사항·검증표에 1:1 연결했다. DEV-00~31과 04A~04D에 선행·완료 기준이 있다 |
| 2D 우선, 공통 엔진, 2D/3D 전환 | 당시 계획의 M1이 M2에 선행하며 공통 3D 상태·시간·기록을 서로 다른 렌더러가 구독 |
| CPU/GPU 하이브리드, CPU-only, 저사양 | CPU가 전체 핵심 경로를 소유. GPU 조건부 적격화와 4GB/8GB 시험 계획 |
| 외형 편집, 사용자 물리값 | 버전이 있는 외형과 물리 프로필을 분리. SI 입력 계약과 UI·Worker 경계 검사 |
| 지상 발사, 다양한 카메라, 영상과 물리 저장 | 사건/효과 분리, 2D 투영·3D 시점, 버전 기록과 취소·체크포인트 복구 |
| 공학 UI, 과학 검증, 오프라인 및 0엔 목표 | 8개 와이어프레임과 토큰, 모델별 V1~V6, 초기 다운로드 및 무료 정적 배포 조건 |
| 브라우저 지원·대체, 위험·미확정 | 기능 감지·대체 경로와 위험 등록부 |
| 문서 간 모순·누락 및 기존 사용자 작업 | 요구사항·로드맵·상태 정의·파일 범위를 대조. 기존 README 내용 보존. 사용자 미커밋 변경 없음 |

수행한 검증은 필수 31개 문서, UTF-8·Markdown 구조·상대 링크, 23개 원문 절과 중복 없는 81개 ID의 양방향 대응, 전 DEV 참조·8개 와이어프레임·26개 물리 등록 행, Git 공백 오류·변경 범위 및 9개 임시 경로 제외 규칙 확인이다. 두 테마의 제안 색상 조합 28개 대비도 계산했다. 최초 링크 검사에서 발견한 AGENTS.md 상대 경로 오류는 수정 후 재검사했다. 모든 항목을 설계 문서 기준으로 판단했다. 외부 자료는 모델·표준·호환성·배포 판단의 근거를 확인하는 데 사용했다. 앱 실행, 물리 정확도, 기기 성능, 브라우저·코덱 및 접근성 동작은 미실행이다.

## 12–13. 기술 위험 및 비용

브라우저 격리 헤더와 코덱/컨테이너 조합, 4GB 실기기 성능, 저장소 할당량, 물리 허용 오차, 프로젝트 라이선스와 과학/3D 자산 재배포 권한이 열려 있다. 위험마다 판정할 DEV와 대체 경로를 기록했다. 후보 비용은 신규 장비와 유료 서비스가 불필요한 경우 개발 도구·정적 운영 직접비 월 ¥0을 목표로 한다. 인력 140–280 인일은 가정 기반 범위이며 노동 단가·외부 자산·별도 장비는 포함하지 않는다. [위험](RISK_REGISTER.md) · [비용 가정](PROJECT_SPEC.md) · [배포 조건](DEPLOYMENT.md)

## 14–16. Git, PR 및 DEV-01

기준은 main의 df4b9ab이며 DEV-00 브랜치는 dev/dev-00-project-design이다. 기존 원격 origin과 저장소 위치를 사용했다. 이 보고서는 커밋 전 감사에 포함되므로 커밋 식별자와 원격 처리 결과는 최종 사용자 보고 및 GitHub PR 이력에서 확인한다. 원격 조회에서 main의 활성 보호 규칙과 Actions 워크플로가 없었고 저장소의 자동 병합 설정은 활성이다. GitHub에서 해당 PR에 실제 적용 가능한 자동 병합 및 리뷰 조건에 따라 병합 상태를 판단한다. [저장소 PR](https://github.com/Raccoon26/Rocket-Laboratory/pulls)

DEV-01 개발 환경 설계를 실행할 수 있다. 실제 사용자 UI와 나머지 기능 구현은 별도 DEV 착수에서 시작한다.

## 테스트 산출물 및 저장 공간

범위는 .git을 제외한 이 저장소 작업 트리의 일반 파일 길이 합계다. NTFS 디스크 할당량과 사용자 파일·외부 도구 캐시는 범위 밖이다.

| 시점 | 파일 수 | 바이트 |
| --- | ---: | ---: |
| 작업 시작 | 1 | 40 |
| 정리 직전 | 32 | 106582 |
| 정리 직후 | 32 | 106582 |

검증은 인메모리 검사와 Git 상태·공백 검사를 사용했다. 별도 로그, 스크린샷, 영상, 임시 보고서, 바이너리, CI Artifact를 만들지 않았으며 삭제할 테스트 산출물은 0개(0바이트)였다. 31개 설계 문서와 .gitignore만 작업 트리에 보존했다. 작업 시작 대비 증가량은 설계 산출물이다. [상시 개발 규칙](../AGENTS.md)
