# M1 요구사항 감사

v4.0의 119개 요구사항을 기존 추적 기준과 DEV-17 증거에 대조했다. 검증 범위와 공개 조건은 [통합 검증](M1_VALIDATION_REPORT.md)과 [공개 체크리스트](M1_RELEASE_CHECKLIST.md)에 기록한다. 전체 제품에 걸친 요구사항은 M1의 경계와 후속 검증을 함께 표시한다.

- 구현 및 검증 완료 29개
- 현재 M1 범위에서 검증 완료 39개
- 부분 구현 17개
- 제한된 환경에서 검증 12개
- 미검증 1개
- 미충족 2개
- 후속 마일스톤 범위 19개

| ID | 판정 | 구현 설계, 선행 보고서 및 시험 | 검증 범위 |
| --- | --- | --- | --- |
| RL-01-REPO | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | Git과 파일 목록 확인 |
| RL-01-PRESERVE | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 기준선과 변경 목록 비교 |
| RL-02-PURPOSE | 현재 M1 범위에서 검증 완료 | [PROJECT_SPEC.md](PROJECT_SPEC.md) · [DEV-11](DEV-11_COMPLETION.md) · [DEV-13](DEV-13_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 명세 대조 및 사용자 동선 검증 |
| RL-02-SCOPE | 현재 M1 범위에서 검증 완료 | [PROJECT_SPEC.md](PROJECT_SPEC.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 공개 기능·UI 감사 |
| RL-03-WEB | 현재 M1 범위에서 검증 완료 | [ARCHITECTURE.md](ARCHITECTURE.md) · [DEV-08](DEV-08_COMPLETION.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | 오프라인 및 네트워크 테스트 |
| RL-03-ZERO | 미충족 | [DEPLOYMENT.md](DEPLOYMENT.md) · [DEV-01](DEV-01_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 공개 저장소와 무료 정책 조건 확인. 운영 Pages 및 실제 청구 검증 대기 |
| RL-03-OFFLINE | 현재 M1 범위에서 검증 완료 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 버전별 자산 무결성·연결 차단·새 탭·재시작 |
| RL-03-2D-FIRST | 부분 구현 | [ROADMAP.md](ROADMAP.md) · [검증 기록](M1_VALIDATION_REPORT.md) | CPU 2D 후보 확인. M1 공개 이전에는 다음 단계 착수 금지 |
| RL-03-HARDWARE | 부분 구현 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) · [DEV-04](DEV-04_COMPLETION.md) · [DEV-04D](DEV-04D_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | CPU 실행 확인. 제품 GPU 승인과 저사양 실기기 미검증 |
| RL-03-ACCURACY | 현재 M1 범위에서 검증 완료 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) · [DEV-03](DEV-03_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | 표시 품질 변경 전후 비교 |
| RL-03-PRIVACY | 제한된 환경에서 검증 | [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 현재 생성 주소와 동선 검증. 제어 전 이전 쿼리 주소와 운영 헤더는 [보안 감사](SECURITY_PRIVACY.md) 참조 |
| RL-03-CLAIMS | 현재 M1 범위에서 검증 완료 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-03](DEV-03_COMPLETION.md) · [DEV-05](DEV-05_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 버전과 검증 근거 감사 |
| RL-04-MODULES | 현재 M1 범위에서 검증 완료 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) · [DEV-02](DEV-02_COMPLETION.md) · [DEV-03](DEV-03_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | 인터페이스 및 모듈 주입 시험 |
| RL-04-MECHANICS | 부분 구현 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-05](DEV-05_COMPLETION.md) · [DEV-11](DEV-11_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | LIMITED 고전 교육 범위와 UNVERIFIED 추가 후보 |
| RL-04-FLOW | 부분 구현 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-06](DEV-06_COMPLETION.md) · [DEV-11](DEV-11_COMPLETION.md) · [회귀](../tests/browser/environment.spec.ts) | LIMITED 표준 대기 조회와 별도 미구현 후보 |
| RL-04-MATTER | 후속 마일스톤 범위 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-26, DEV-27의 적용 범위 및 검증 조건 |
| RL-04-FIELDS | 부분 구현 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-06](DEV-06_COMPLETION.md) · [회귀](../tests/browser/environment.spec.ts) | 기준 지구 및 가상 환경 조회. 추가 장 모델은 후속 |
| RL-04-ADVANCED | 후속 마일스톤 범위 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-26, DEV-27, DEV-29, DEV-30의 적용 범위 및 검증 조건 |
| RL-04-RELATIVITY | 후속 마일스톤 범위 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-03](DEV-03_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-03, DEV-29, DEV-30의 적용 범위 및 검증 조건 |
| RL-04-COUPLING | 후속 마일스톤 범위 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-30의 적용 범위 및 검증 조건 |
| RL-04-CATEGORIES | 현재 M1 범위에서 검증 완료 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) · [DEV-00](DEV-00_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 분류와 상태 독립 점검 |
| RL-04-BASIS | 현재 M1 범위에서 검증 완료 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) · [DEV-03](DEV-03_COMPLETION.md) · [DEV-06](DEV-06_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 참조 목록과 게이트 감사 |
| RL-05-SPLIT | 부분 구현 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) · [DEV-04A](DEV-04A_COMPLETION.md) · [DEV-04B](DEV-04B_COMPLETION.md) · [회귀](../tests/browser/compute-manager.spec.ts) | 권위 CPU 실행과 선택 진단 격리. 제품 GPU 계산 미승인 |
| RL-05-PRECISION | 부분 구현 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) · [DEV-04D](DEV-04D_COMPLETION.md) · [회귀](../tests/browser/compute-manager.spec.ts) | CPU f64 게이트와 합성 GPU 진단. 제품 GPU 승인 0 |
| RL-05-MODES | 부분 구현 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) · [DEV-04C](DEV-04C_COMPLETION.md) · [회귀](../tests/browser/compute-manager.spec.ts) | M1의 권위 CPU 경로와 진단 선택. 2D·3D 전환은 후속 |
| RL-05-GPU-FALLBACK | 현재 M1 범위에서 검증 완료 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) · [DEV-04C](DEV-04C_COMPLETION.md) · [DEV-08](DEV-08_COMPLETION.md) · [회귀](../tests/browser/compute-manager.spec.ts) | 장치 상실 및 API 차단 주입 |
| RL-05-WASM | 부분 구현 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) · [DEV-04](DEV-04_COMPLETION.md) · [DEV-04A](DEV-04A_COMPLETION.md) · [회귀](../tests/browser/compute-manager.spec.ts) | 기본 단일 WASM 확인. 고급 기능과 환경 행렬은 일부 증거만 확보 |
| RL-06-STATE | 부분 구현 | [ARCHITECTURE.md](ARCHITECTURE.md) · [DEV-04](DEV-04_COMPLETION.md) · [DEV-08](DEV-08_COMPLETION.md) · [회귀](../tests/browser/render.spec.ts) | 공통 wire 및 2D 소비 경로 확인. 3D 연결은 후속 |
| RL-06-VIEW2D | 현재 M1 범위에서 검증 완료 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) · [DEV-11](DEV-11_COMPLETION.md) · [DEV-12](DEV-12_COMPLETION.md) · [회귀](../tests/browser/render.spec.ts) | GPU 차단 상태에서 각 투영과 장면 검사 |
| RL-06-VIEW3D | 후속 마일스톤 범위 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-18, DEV-19, DEV-20, DEV-21, DEV-22의 적용 범위 및 검증 조건 |
| RL-06-SWITCH | 후속 마일스톤 범위 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-23의 적용 범위 및 검증 조건 |
| RL-06-ASSETS | 현재 M1 범위에서 검증 완료 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) · [회귀](../tests/browser/offline.spec.ts) | 초기 2D 네트워크와 SW manifest 검사 |
| RL-07-VEHICLE | 현재 M1 범위에서 검증 완료 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) · [DEV-09](DEV-09_COMPLETION.md) · [회귀](../tests/browser/assembly-editor.spec.ts) | 외형 항목별 편집·복제·왕복 |
| RL-07-VEHICLE-BOUNDARY | 현재 M1 범위에서 검증 완료 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) · [DEV-02](DEV-02_COMPLETION.md) · [DEV-09](DEV-09_COMPLETION.md) · [회귀](../tests/browser/assembly-editor.spec.ts) | 외형 변경 후 물리 입력 비교 |
| RL-08-NUMERIC | 구현 및 검증 완료 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) · [DEV-07](DEV-07_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/inputs.spec.ts) | 언어별 정상·경계 입력 |
| RL-08-FIELD | 구현 및 검증 완료 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) · [DEV-07](DEV-07_COMPLETION.md) · [회귀](../tests/browser/inputs.spec.ts) | 필드 계약·시각·접근성 시험 |
| RL-08-UNITS | 구현 및 검증 완료 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) · [DEV-06](DEV-06_COMPLETION.md) · [DEV-07](DEV-07_COMPLETION.md) · [회귀](../tests/browser/inputs.spec.ts) | 프로필 분리와 차원 왕복 |
| RL-08-REJECT | 구현 및 검증 완료 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) · [DEV-07](DEV-07_COMPLETION.md) · [회귀](../tests/browser/inputs.spec.ts) | UI·Worker 오류 및 범위 밖 테스트 |
| RL-09-LAUNCH | 현재 M1 범위에서 검증 완료 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) · [DEV-10](DEV-10_COMPLETION.md) · [DEV-11](DEV-11_COMPLETION.md) · [회귀](../tests/browser/flight.spec.ts) | 사건 출처와 화면 타임라인 일치 |
| RL-09-FIDELITY | 구현 및 검증 완료 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) · [DEV-10](DEV-10_COMPLETION.md) · [DEV-11](DEV-11_COMPLETION.md) · [회귀](../tests/browser/flight.spec.ts) | 이탈 실패·중지·상승 분기, 결과 불변성 점검 |
| RL-10-PRESETS | 현재 M1 범위에서 검증 완료 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) · [DEV-12](DEV-12_COMPLETION.md) · [회귀](../tests/browser/camera.spec.ts) | 시점별 표시와 2D 평면 대체 검사 |
| RL-10-ISOLATION | 현재 M1 범위에서 검증 완료 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) · [DEV-12](DEV-12_COMPLETION.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/camera.spec.ts) | 카메라·재생·녹화 전후 기록과 참조 비교 |
| RL-11-MEDIA | 제한된 환경에서 검증 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/replay.spec.ts) | 짧은 영상과 PNG 디코딩 |
| RL-11-REPLAY | 현재 M1 범위에서 검증 완료 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/replay.spec.ts) | 시간 탐색·경계·속도 시험 |
| RL-11-RECORD-RECOVERY | 제한된 환경에서 검증 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/replay.spec.ts) | 강제 종료·quota·취소 주입 |
| RL-11-CODECS | 제한된 환경에서 검증 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/replay.spec.ts) | 지원하는 환경과 두 크기에서 실측. 전체 해상도와 브라우저 표는 후속 |
| RL-12-TELEMETRY | 현재 M1 범위에서 검증 완료 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) · [DEV-13](DEV-13_COMPLETION.md) · [회귀](../tests/browser/analysis.spec.ts) | 그래프·표·이벤트의 데이터 대조 |
| RL-12-COMPARE | 현재 M1 범위에서 검증 완료 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) · [DEV-13](DEV-13_COMPLETION.md) · [DEV-14](DEV-14_COMPLETION.md) · [회귀](../tests/browser/analysis.spec.ts) | 버전 고정 실험·기준·변환 분석 |
| RL-12-FORMATS | 제한된 환경에서 검증 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-15](DEV-15_COMPLETION.md) · [회귀](../tests/browser/replay.spec.ts) | 포맷별 왕복 또는 실제 브라우저 파일 평가 |
| RL-12-STORAGE | 제한된 환경에서 검증 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) · [DEV-14](DEV-14_COMPLETION.md) · [회귀](../tests/browser/project.spec.ts) | 정상 세대 및 모의 단절 확인. 실제 디스크 고갈 시험 미수행 |
| RL-13-UX | 현재 M1 범위에서 검증 완료 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) · [DEV-08](DEV-08_COMPLETION.md) · [DEV-09E](DEV-09E_COMPLETION.md) · [회귀](../tests/browser/localization.spec.ts) | 기술 검토 동선과 캡처 확보. 최종 사용자 디자인 승인 대기 |
| RL-13-RESPONSIVE | 제한된 환경에서 검증 | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · [DEV-08](DEV-08_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/localization.spec.ts) | 뷰포트·키보드와 DOM. 실제 모바일·보조 기술 증거 별도 |
| RL-13-VISUAL-RESTRAINT | 현재 M1 범위에서 검증 완료 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) · [DEV-00](DEV-00_COMPLETION.md) · [회귀](../tests/browser/localization.spec.ts) | 화면 디자인·효과·표 데이터 검토 |
| RL-13-WIREFRAMES | 미충족 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) · [DEV-00](DEV-00_COMPLETION.md) · [DEV-01](DEV-01_COMPLETION.md) · [회귀](../tests/browser/localization.spec.ts) | 기존 시안 및 실제 기술 검토 캡처 확보. 사용자 승인 미확인 |
| RL-14-TOOLING | 제한된 환경에서 검증 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) · [DEV-01](DEV-01_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 개발 PC에서 기본 빌드 검증. 8 GB급 기기 미확인 |
| RL-14-RESOURCES | 현재 M1 범위에서 검증 완료 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) · [DEV-04](DEV-04_COMPLETION.md) · [DEV-14](DEV-14_COMPLETION.md) · [회귀](../tests/browser/project.spec.ts) | 큐·상한·취소 및 네트워크·저장 시험 |
| RL-14-TARGETS | 미검증 | [PERFORMANCE_BUDGET.md](PERFORMANCE_BUDGET.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 8 GB/iGPU 및 4 GiB 기기 미확인 |
| RL-14-POWER | 부분 구현 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) · [DEV-04A](DEV-04A_COMPLETION.md) · [DEV-14](DEV-14_COMPLETION.md) · [회귀](../tests/browser/project.spec.ts) | 부하 제한과 복구 증거. 저전력 실기기와 발열 미검증 |
| RL-15-STACK | 부분 구현 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) · [DEV-00](DEV-00_COMPLETION.md) · [DEV-01](DEV-01_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 선택 도구의 기술 판단. 실제 3D와 확장 출력 별도 |
| RL-15-DEPENDENCIES | 현재 M1 범위에서 검증 완료 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-15](DEV-15_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 의존성·기능 차단 경로 검사 |
| RL-16-LANGUAGES | 현재 M1 범위에서 검증 완료 | [LOCALIZATION.md](LOCALIZATION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 키 커버리지·오프라인 언어 전환·CJK |
| RL-16-I18N | 구현 및 검증 완료 | [LOCALIZATION.md](LOCALIZATION.md) · [DEV-07](DEV-07_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/offline.spec.ts) | 지역별 입력·표시 및 포맷 왕복 |
| RL-17-PHASES | 구현 및 검증 완료 | [ROADMAP.md](ROADMAP.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 전체 단계와 합격·선행 관계 점검 |
| RL-17-CONTINUOUS | 구현 및 검증 완료 | [ROADMAP.md](ROADMAP.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 로드맵과 DEV 증거 대조 |
| RL-18-SCIENCE-GATES | 현재 M1 범위에서 검증 완료 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) · [DEV-03](DEV-03_COMPLETION.md) · [DEV-05](DEV-05_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | V1~V3 기준 및 참조 기록 |
| RL-18-PARITY | 부분 구현 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) · [DEV-04D](DEV-04D_COMPLETION.md) · [회귀](../tests/browser/education.spec.ts) | CPU 네이티브→WASM 및 Web 확인. 제품 GPU·3D 없음 |
| RL-18-ROBUSTNESS | 제한된 환경에서 검증 | [TEST_STRATEGY.md](TEST_STRATEGY.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 개별 회귀·복구 및 장시간 구간의 실제 증거는 검증 보고서 참조 |
| RL-18-PERSISTENCE | 제한된 환경에서 검증 | [TEST_STRATEGY.md](TEST_STRATEGY.md) · [DEV-14](DEV-14_COMPLETION.md) · [DEV-16](DEV-16_COMPLETION.md) · [회귀](../tests/browser/project.spec.ts) | 구버전과 로컬 렌더·단위 시험 |
| RL-18-VALIDATION-STATE | 구현 및 검증 완료 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) · [DEV-00](DEV-00_COMPLETION.md) · [DEV-03](DEV-03_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 모델 상태와 증거·기준 변경 검토 |
| RL-19-DELIVER | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 파일 인벤토리와 변경 검증 |
| RL-19-TRACE | 구현 및 검증 완료 | [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | ID 양방향 대조 |
| RL-20-BRANCH | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 브랜치와 기준선 비교 |
| RL-20-COMMIT | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 스테이징 감사와 기록 확인 |
| RL-20-PR | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 원격 기준선·권한·PR 확인 |
| RL-20-MERGE | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | DEV-00 기록과 DEV-17 CI·병합 증거는 완료 보고서 참조 |
| RL-21-COMPLETE | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 완료 기준 체크리스트와 근거 |
| RL-22-REPORT | 구현 및 검증 완료 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) · [DEV-00](DEV-00_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 최종 보고와 파일 검증 |
| RL-23-NO-REPEAT | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [DEV-00](DEV-00_COMPLETION.md) · [DEV-01](DEV-01_COMPLETION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 재실행 사유·파일 인벤토리 대조 |
| RL-23-RETAIN | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 보존 항목·Git 변경 확인 |
| RL-23-ARTIFACTS | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 검증 전용 Workflow 및 이번 실행의 Artifact 집계 |
| RL-23-DISK | 구현 및 검증 완료 | [AGENTS.md](../AGENTS.md) · [검증 기록](M1_VALIDATION_REPORT.md) | 이번 작업의 동일 범위 정리 실측은 완료 보고서 참조 |
| RL-V4-2D-CONTRACT | 현재 M1 범위에서 검증 완료 | [설계](RENDER_2D.md) · [회귀](../tests/browser/render.spec.ts) | DEV-08 |
| RL-V4-2D-PROJECTION | 구현 및 검증 완료 | [설계](RENDER_2D.md) · [회귀](../tests/browser/render.spec.ts) | DEV-08 |
| RL-V4-2D-REVIEW | 현재 M1 범위에서 검증 완료 | [설계](RENDER_2D.md) · [회귀](../tests/browser/render.spec.ts) | DEV-08 |
| RL-V4-2D-BUDGET | 현재 M1 범위에서 검증 완료 | [설계](RENDER_2D.md) · [회귀](../tests/browser/render.spec.ts) | DEV-08 |
| RL-V4-VEHICLE-TREE | 구현 및 검증 완료 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/assembly-editor.spec.ts) | DEV-09 |
| RL-V4-VEHICLE-PARTS | 구현 및 검증 완료 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/component-shapes.spec.ts) | DEV-09A |
| RL-V4-VEHICLE-SHAPE | 구현 및 검증 완료 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/component-shapes.spec.ts) | DEV-09A |
| RL-V4-VEHICLE-STAGES | 구현 및 검증 완료 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/assembly-editor.spec.ts) | DEV-09B |
| RL-V4-VEHICLE-PRESETS | 구현 및 검증 완료 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/engine-education.spec.ts) | DEV-09C |
| RL-V4-VEHICLE-INPUT | 현재 M1 범위에서 검증 완료 | [설계](PHYSICS_INPUT_SYSTEM.md) · [회귀](../tests/browser/science-link.spec.ts) | DEV-09D |
| RL-V4-VEHICLE-VIEWS | 부분 구현 | [설계](VEHICLE_CUSTOMIZATION.md) · [회귀](../tests/browser/vehicle-view.spec.ts) | 6개 시각 모드와 실험 연계. 승인된 표본이 없는 과학 오버레이는 계산하지 않음 |
| RL-V4-FACILITY-CATALOG | 현재 M1 범위에서 검증 완료 | [설계](FLIGHT_VISUALIZATION.md) · [회귀](../tests/browser/spaceport.spec.ts) | DEV-10A |
| RL-V4-MISSION-CONTROL | 현재 M1 범위에서 검증 완료 | [설계](FLIGHT_VISUALIZATION.md) · [회귀](../tests/browser/spaceport.spec.ts) | DEV-10A |
| RL-V4-FLIGHT-EVENTS | 현재 M1 범위에서 검증 완료 | [설계](FLIGHT_VISUALIZATION.md) · [회귀](../tests/browser/flight.spec.ts) | DEV-11 |
| RL-V4-RECOVERY-SCENES | 현재 M1 범위에서 검증 완료 | [설계](RECOVERY_AND_REUSE.md) · [회귀](../tests/browser/recovery.spec.ts) | DEV-11A |
| RL-V4-RECOVERY-PARTS | 현재 M1 범위에서 검증 완료 | [설계](RECOVERY_AND_REUSE.md) · [회귀](../tests/browser/recovery.spec.ts) | DEV-11A |
| RL-V4-RECOVERY-HISTORY | 현재 M1 범위에서 검증 완료 | [설계](RECOVERY_AND_REUSE.md) · [회귀](../tests/browser/vehicle-history.spec.ts) | DEV-11B |
| RL-V4-LAB-MODELS | 현재 M1 범위에서 검증 완료 | [설계](PHYSICS_MODEL_REGISTRY.md) · [회귀](../tests/browser/education.spec.ts) | DEV-26~DEV-30 |
| RL-V4-LAB-EFFECTS | 부분 구현 | [설계](PHYSICS_ENGINE.md) · [회귀](../tests/browser/education.spec.ts) | 교육 범위의 제한된 가정을 지원. 열·복사·상대론 비교는 후속 |
| RL-V4-ANALYSIS-COMPARE | 부분 구현 | [설계](DATA_ARCHITECTURE.md) · [회귀](../tests/browser/analysis.spec.ts) | 실표본·정렬·오류·공백을 검증. 미수집 물리량 및 일반 불확실성 계산 제외 |
| RL-V4-ANALYSIS-REPORT | 제한된 환경에서 검증 | [설계](RECORDING_EXPORT.md) · [회귀](../tests/browser/replay.spec.ts) | CSV·JSON·인쇄 PDF 및 화면 비교. 출력 코덱과 인쇄는 브라우저별 제한 |
| RL-V4-SCIENCE-LIBRARY | 현재 M1 범위에서 검증 완료 | [설계](PHYSICS_MODEL_REGISTRY.md) · [회귀](../tests/browser/offline.spec.ts) | DEV-16·DEV-31 |
| RL-V4-CAMERA-PRESETS | 현재 M1 범위에서 검증 완료 | [설계](CAMERA_SYSTEM.md) · [회귀](../tests/browser/camera.spec.ts) | DEV-12 |
| RL-V4-CAMERA-MULTI | 부분 구현 | [설계](CAMERA_SYSTEM.md) · [회귀](../tests/browser/camera.spec.ts) | 2D 1–4 화면 및 Low/좁은 화면 대체. 별도 창·듀얼 모니터 후속 |
| RL-V4-RECORD-2D | 제한된 환경에서 검증 | [설계](RECORDING_EXPORT.md) · [회귀](../tests/browser/replay.spec.ts) | DEV-15 |
| RL-V4-RECORD-3D | 후속 마일스톤 범위 | [설계](RECORDING_EXPORT.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-BACKEND | 후속 마일스톤 범위 | [설계](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-VEHICLE | 후속 마일스톤 범위 | [설계](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-WORLD | 후속 마일스톤 범위 | [설계](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-EVENTS | 후속 마일스톤 범위 | [설계](FLIGHT_VISUALIZATION.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-LIGHT | 후속 마일스톤 범위 | [설계](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-ASSETS | 후속 마일스톤 범위 | [설계](RENDERING_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-GRAPHICS-QUALITY | 후속 마일스톤 범위 | [설계](PERFORMANCE_BUDGET.md) · [검증 기록](M1_VALIDATION_REPORT.md) | web·desktop의 적용 범위 및 검증 조건 |
| RL-V4-DESKTOP-SHARED | 후속 마일스톤 범위 | [설계](DESKTOP_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | desktop의 적용 범위 및 검증 조건 |
| RL-V4-DESKTOP-COMPUTE | 후속 마일스톤 범위 | [설계](DESKTOP_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | desktop의 적용 범위 및 검증 조건 |
| RL-V4-DESKTOP-FILES | 후속 마일스톤 범위 | [설계](DESKTOP_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | desktop의 적용 범위 및 검증 조건 |
| RL-V4-DESKTOP-GRAPHICS | 후속 마일스톤 범위 | [설계](DESKTOP_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | desktop의 적용 범위 및 검증 조건 |
| RL-V4-DESKTOP-PACKAGE | 후속 마일스톤 범위 | [설계](DESKTOP_ARCHITECTURE.md) · [검증 기록](M1_VALIDATION_REPORT.md) | desktop의 적용 범위 및 검증 조건 |

## DEV-17C 증거와 교육 우선 추적

위 119개 판정의 집계는 DEV-17 기술 감사 당시 기록이다. 교육 우선 v5.0에서 기존 항목과 49개 DEV 식별자를 보존하고 `RL-V5-*` 10개를 추가했다. 현행 **129개**의 대응은 [요구사항](REQUIREMENTS.md), [추적표](REQUIREMENTS_TRACEABILITY.md), [v5.0 계획](ROADMAP_V5_EDUCATION_FIRST.md)에서 확인한다. 새 10개 항목의 제품 검증은 지정된 후속 단계에서 판정한다.

| 현재 남은 판정에 연결한 요구사항 | 확인 범위와 남은 증거 |
| --- | --- |
| `RL-03-HARDWARE`, `RL-14-RESOURCES`, `RL-14-TARGETS`, `RL-14-POWER` | 개발 PC 2D CPU 경로·리소스 해제와 모의 Low를 확인했다. 4 GiB·8 GiB/iGPU 실기기, RSS·응답 및 운영 부하 검증이 남아 있다. |
| `RL-03-OFFLINE`, `RL-03-PRIVACY`, `RL-15-STACK` | Windows의 로컬 빌드 동선을 확인했다. 운영 출처 설치·원복·헤더, 이전 주소 경계와 실제 Safari·모바일은 [공개 체크리스트](M1_RELEASE_CHECKLIST.md) 참조. |
| `RL-13-RESPONSIVE`, `RL-16-LANGUAGES` | 5개 언어 1,242개 키 및 뷰포트·키보드·포커스·대체 텍스트 회귀를 확인했다. 원어민·실기기 IME·화면 낭독기·전체 WCAG는 [제한 목록](M1_KNOWN_LIMITATIONS.md) 참조. |
| `RL-11-MEDIA`, `RL-11-CODECS`, `RL-V4-RECORD-2D` | Windows 재생·출력과 파일 복원 회귀를 확인했다. 브라우저별 코덱·장시간 작업과 모바일 실기기는 [호환성](BROWSER_COMPATIBILITY.md) 참조. |
| `RL-18-ROBUSTNESS`, `RL-18-PERSISTENCE` | 최종 후보의 반복 조작·저장·복원·오프라인 재시작과 자원 해제를 확인한다. [DEV-17C 시험 기록](DEV-17C_COMPLETION.md#최종-후보-반복-안정성) |
| `RL-18-SCIENCE-GATES`, `RL-18-VALIDATION-STATE` | 현재 독립 모델·CPU f64를 재검증했다. 과학 모델 및 GPU 등록 상태는 기존 등록부 결과와 일치한다. [독립 검증](SCIENTIFIC_VALIDATION.md) |

관제 응답과 닫힌 실험 Canvas·재생 수명 보완의 계측은 `RL-14-RESOURCES`, `RL-14-TARGETS`, `RL-18-ROBUSTNESS` 및 `RL-18-PERSISTENCE`에 연결한다. [보완 증거](DEV-17C_COMPLETION.md#dev-17c-성능-및-안정성-보완)
