# Rocket Laboratory 요구사항

기존 v3.1 요구사항 81개를 원래 순서대로 보존하며 v4.0 추가 요구사항은 별도 ID로 관리한다. 묶인 요구사항 안의 모든 하위 항목은 해당 설계·검증 범위에 포함한다. ID는 내용이나 순서를 편집해도 유지한다. 변경은 요구사항·설계·로드맵·검증 조건에 같이 반영한다. 구현 상태는 [개발 상태](DEV_STATUS.md)에 기록한다.

[검증·완료 기준](REQUIREMENTS_TRACEABILITY.md)

## 1. 작업 디렉터리

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-01-REPO | 저장소 경로·구조·초기화·브랜치·원격·미커밋 확인 | [AGENTS.md](../AGENTS.md) |
| RL-01-PRESERVE | 기존 파일·사용자 변경·프로젝트 위치·원격 보존 | [AGENTS.md](../AGENTS.md) |

## 2. 프로젝트 정의

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-02-PURPOSE | 민간 교육 플랫폼과 가상의 발사·우주비행 분석 | [PROJECT_SPEC.md](PROJECT_SPEC.md) |
| RL-02-SCOPE | 제작·운용 인증·무기·표적 도달·유도 최적화 배제 | [PROJECT_SPEC.md](PROJECT_SPEC.md) |

## 3. 절대 준수 사항

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-03-WEB | 브라우저에서 물리·영상 100% 기기 처리 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| RL-03-ZERO | 핵심 계정 없음·필수 외부 API 없음·월 ¥0 인프라 목표 | [DEPLOYMENT.md](DEPLOYMENT.md) |
| RL-03-OFFLINE | 초기 필수 다운로드 이후 오프라인 사용 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) |
| RL-03-2D-FIRST | 2D·3D 지원, 독립 2D 공개가 3D보다 선행 | [ROADMAP.md](ROADMAP.md) |
| RL-03-HARDWARE | CPU-only와 적격 GPU 경로·저사양 개발 및 이용 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-03-ACCURACY | 성능 확보를 위한 임의 정확도 저하 금지 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-03-PRIVACY | 외부에 사용자 데이터·결과 전송 금지 | [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md) |
| RL-03-CLAIMS | 과학적 근거·모델 영역·근사·검증 상태 및 정직한 완료 표시 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |

## 4. 물리 엔진

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-04-MODULES | 독립 물리 모듈·공통 인터페이스·단계적 확장 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-04-MECHANICS | 고전·강체·중력·궤도·천체역학 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-FLOW | 유체·공기·열역학·열전달·기체역학 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-MATTER | 구조·재료·화학의 일반 에너지/물질 보존 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-FIELDS | 전자기·플라즈마·대기·지구물리 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-ADVANCED | 광학·천체물리·통계·양자 기반 거시 물성 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-RELATIVITY | 특수·일반 상대론과 수치해석 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-COUPLING | 불확실성 및 다중 물리 연성 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-CATEGORIES | 정확 수학·근사·경험·교육·실험·연구·브라우저 한계 구분 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-BASIS | 해석해·공개 과학 자료·표준 문제·NASA V&V 참고 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |

## 5. CPU·GPU 하이브리드

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-05-SPLIT | CPU 고정밀·시간·상태, GPU 과학·시각 가속 독립 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-PRECISION | GPU FP64 의존 배제, GPU 오차 초과 시 비활성 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-MODES | Auto 기본·CPU·GPU Priority·Hybrid와 그래픽 분리 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-GPU-FALLBACK | GPU/WebGPU 없음·장치 손실·드라이버·제한 복구, 점유율 강제 금지 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-WASM | Rust·WASM·Worker·SIMD·멀티스레드·WebGPU/WGSL·WebGL 2 검토 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |

## 6. 공통 엔진과 렌더링

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-06-STATE | 하나의 물리 엔진과 공통 3D 좌표·시간 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| RL-06-VIEW2D | Canvas 2D 단독, 도면·평면·지상/화염/연기/상승·대기/우주·세 투영·확대·천체/궤도 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-VIEW3D | Three.js·WebGL 2·선택 WebGPU, 기체/시설·지형/대기/구름/빛/그림자·천체/우주·자유 카메라·품질 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-SWITCH | 모드 전환 때 상태·시간·설정·기록 보존 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-ASSETS | 2D 이용자에게 3D 코드·리소스 강제 다운로드 금지 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) |

## 7. 가상 기체 커스터마이징

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-07-VEHICLE | 이름·ID·외형/규격·부위/표면/색·로고·탑재체·프리셋/저장/복제 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) |
| RL-07-VEHICLE-BOUNDARY | 시각과 물리 데이터 분리·공통 스키마·제조/추진기관 도구 배제 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) |

## 8. 사용자 물리값

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-08-NUMERIC | 직접 수치·소수·과학적 표기와 보조 슬라이더 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-FIELD | 이름·단위·의미·기본값·범위·모델·등급·오류와 경고 제공 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-UNITS | 지구/가상 환경 식별, 내부 SI와 표시 단위 전환 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-REJECT | 불성립·NaN/Infinity·잘못된 단위·계산 불가 처리 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |

## 9. 지상 발사와 비행

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-09-LAUNCH | 버튼부터 준비·카운트다운·점화·화염/연기·이탈·상승·대기/우주·궤도·종료 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) |
| RL-09-FIDELITY | 사전 영상 대체 금지·과학과 효과 구분·실패를 강제 성공 처리하지 않음 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) |

## 10. 카메라

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-10-PRESETS | 지상·발사대·추적·측면·정면·상공·탑재·전체 천체·궤도·자유·자동 시점 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) |
| RL-10-ISOLATION | 카메라 독립과 종료 후 다른 시점으로 재생 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) |

## 11. 녹화와 영상

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-11-MEDIA | 실시간 녹화·로컬 사후 영상·카메라·해상도·FPS·오버레이·PNG | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-REPLAY | 일시정지·배속·슬로모션·기록 되감기·구간 재생 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-RECORD-RECOVERY | 내보내기·자동 저장·비정상 종료 복구·예상량·취소 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-CODECS | MediaRecorder·WebCodecs·저사양 오프라인 렌더, 480p~2160p 지원 검증 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |

## 12. 분석과 저장

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-12-TELEMETRY | 고도·속도·가속도·에너지·물리량·실시간 값·차트/시간 조회 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-COMPARE | 단위·좌표계·비교·이벤트·오차·불확실성·모델·버전·재현성 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-FORMATS | CSV/JSON/PNG/WebM/MP4/PDF/.rlproject/.rlflight 후보와 별도 스키마 버전 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-STORAGE | 프로젝트 관리·백업/복원, 대용량 스트리밍·청크·제한·복구 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |

## 13. UI/UX

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-13-UX | 가독성·간결함·텍스트/단위·직관·뷰 우선·기본/고급·접기 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |
| RL-13-RESPONSIVE | 라이트/다크·흑연/회색/남색·PC/태블릿/폰·키보드·색각 | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |
| RL-13-VISUAL-RESTRAINT | 캐릭터·게임/보상·혼잡·과도 그래프·무의미 애니메이션·과장/가짜 데이터 억제 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |
| RL-13-WIREFRAMES | Home/Vehicle/Physics/Environment/Launch/Analysis/Library/Settings 및 디자인 시스템, 구현 전 검토 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |

## 14. 저사양

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-14-TOOLING | Docker·Unity·Unreal·CUDA·외장 GPU·로컬 AI 비필수, 증분·테스트 병렬 제한 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |
| RL-14-RESOURCES | 메모리·Worker 상한·취소·단계 로딩·3D 일괄 로딩 금지·저장 관리 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |
| RL-14-TARGETS | 4GB 기본 2D 목표·8GB/iGPU 검증·실측 전 목표 표시 | [PERFORMANCE_BUDGET.md](PERFORMANCE_BUDGET.md) |
| RL-14-POWER | CPU/GPU 감지·저사양·해상도/FPS/전력/발열·장시간 및 크래시 복구 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |

## 15. 기술 스택

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-15-STACK | 지정 기술 전체의 호환성·라이선스·유지보수·번들 및 성능 검토 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |
| RL-15-DEPENDENCIES | 불필요 라이브러리 제한, GPU/영상/고급 저장 없이 핵심 2D | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |

## 16. 현지화

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-16-LANGUAGES | ja/en/ko/zh-Hans/zh-Hant, 공학·물리 용어 일관성 | [LOCALIZATION.md](LOCALIZATION.md) |
| RL-16-I18N | 문자열 키 기반·지역 숫자/소수/단위/날짜 | [LOCALIZATION.md](LOCALIZATION.md) |

## 17. 개발 로드맵

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-17-PHASES | DEV-00~31 및 04A~04D, 필요시 세부 단계, 3개 공개 순서 | [ROADMAP.md](ROADMAP.md) |
| RL-17-CONTINUOUS | 요구 축소 금지·검증/성능/보안/접근성/UI를 해당 단계에서 수행 | [ROADMAP.md](ROADMAP.md) |

## 18. 과학 검증과 품질

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-18-SCIENCE-GATES | 해석해·보존·차원·수렴·허용 오차·결정론 또는 오차 내 재현 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-18-PARITY | CPU/GPU·브라우저·2D/3D 일관성 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-18-ROBUSTNESS | 장시간·비정상 입력·메모리/저장·Worker 취소·오프라인·성능 회귀 | [TEST_STRATEGY.md](TEST_STRATEGY.md) |
| RL-18-PERSISTENCE | 저장·복구·기존 프로젝트 포맷·다국어 품질 | [TEST_STRATEGY.md](TEST_STRATEGY.md) |
| RL-18-VALIDATION-STATE | VALIDATED/LIMITED/EXPERIMENTAL/UNVERIFIED, 테스트 삭제·임의 허용 오차 확대 금지 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |

## 19. 설계 산출물

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-19-DELIVER | 필수 31개 문서, 기존 README 보존·통합, ADR 필요 시 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-19-TRACE | 고유 ID와 DEV·검증·완료 조건 추적 | [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) |

## 20. Git과 완료 절차

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-20-BRANCH | 전용 브랜치 dev/dev-00-project-design에서 안전하게 시작 | [AGENTS.md](../AGENTS.md) |
| RL-20-COMMIT | 요구사항 감사·문서 검증 통과 이후 커밋 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-20-PR | 기존 원격·권한·정책 조건 충족 시 push·PR | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-20-MERGE | 필수 CI·보호·리뷰와 자동 병합 권한 조건, 강제 작업 금지 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 21. 완료 조건

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-21-COMPLETE | DEV-00 완료 항목 전체 검토 및 모순/누락·사용자 작업 보호 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 22. 완료 보고

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-22-REPORT | 16개 최종 보고 항목과 판정 세부, 검증 미실행 공개·DEV-00 범위 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 23. 테스트 산출물과 저장 공간

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-23-NO-REPEAT | 테스트 불필요 반복 금지·증거 단일 보고·진단용 임시 정리 | [AGENTS.md](../AGENTS.md) |
| RL-23-RETAIN | 소스·테스트·과학 데이터·재현 기록·문서·최종 결과·lockfile·설치 의존성·도구체인·사용자 데이터 보존 | [AGENTS.md](../AGENTS.md) |
| RL-23-ARTIFACTS | 불필요한 CI Artifact·CI 캐시 금지, 최소 보존 및 gitignore 유지 | [AGENTS.md](../AGENTS.md) |
| RL-23-DISK | 필수 검증·main 병합 후 프로젝트 빌드 캐시와 재생성 산출물 정리, 전후 파일 수·바이트 기록 | [AGENTS.md](../AGENTS.md) |

## v4.0 추가 요구사항

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-V4-2D-CONTRACT | 읽기 전용 runId·순번·시간·frameId·위치·자세·이벤트를 2D/3D 공통 렌더러 계약에 연결한다. | [설계](RENDER_2D.md) |
| RL-V4-2D-PROJECTION | 측면·정면·상면 투영, 축·SI 축척·그리드·레이어와 확대·이동·복원·선택 객체 중심을 제공한다. | [설계](RENDER_2D.md) |
| RL-V4-2D-REVIEW | 기술 검토 페이지에서 검증된 여섯 교육 예제와 DOM 상태, 다크·라이트, 키보드 조작을 제공한다. | [설계](RENDER_2D.md) |
| RL-V4-2D-BUDGET | Low·Standard·High를 제공하고 버퍼·그리드·스냅샷·프레임 큐와 백그라운드 작업을 제한한다. | [설계](RENDER_2D.md) |
| RL-V4-VEHICLE-TREE | 버전·기체 ID·이름·식별번호·부품 ID·상하 관계·시각 부착 슬롯·물리 모델 및 재사용 이력 참조를 공통 스키마에 둔다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-VEHICLE-PARTS | 엔진·노즐·동체·노즈콘·탱크·부스터·분리부·페어링·일반/그리드 핀·날개·착륙 다리/기어·낙하산·감속·열 차폐·부력·회수 연결부·위성·탐사선·탑재체·태양광 패널 등록부를 제공한다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-VEHICLE-SHAPE | 엔진별 시각 슬롯과 원뿔·벨·에어로스파이크·사용자 외형을 지원하고, 길이·출구 폭·벌어짐·곡률·크기·자세를 공통 외형 편집기로 표현한다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-VEHICLE-STAGES | 단일·다단 기체의 부품·단별 트리, 선택·추가·제거·이동·복제·되돌리기·다시 하기·기본값·프리셋과 다면 보기를 제공한다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-VEHICLE-PRESETS | 고체·액체·하이브리드 추진 분류와 가상 특성·사용자 교육 설명을 제공한다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-VEHICLE-INPUT | 검증된 독립 과학 실험의 SI 입력과 외형을 별도 표시하고 사용자가 명시적으로 연계한다. | [설계](PHYSICS_INPUT_SYSTEM.md) |
| RL-V4-VEHICLE-VIEWS | 외관·반투명·단면·분해·와이어프레임·부품·질량·힘·온도 보기를 등록하고 기본·고급 모드에 동일한 과학 엔진을 사용한다. | [설계](VEHICLE_CUSTOMIZATION.md) |
| RL-V4-FACILITY-CATALOG | 발사대·타워·관제·건물·육상 착륙장·해상 착륙선/플랫폼·활주로·포획 타워·회수선·조명·지상 카메라를 편집한다. | [설계](FLIGHT_VISUALIZATION.md) |
| RL-V4-MISSION-CONTROL | 기체·입력·물리·환경·녹화·카메라 준비 상태, 시작·카운트다운·보류·재개·중지·취소·오류·타임라인을 제공한다. | [설계](FLIGHT_VISUALIZATION.md) |
| RL-V4-FLIGHT-EVENTS | 준비·카운트다운·점화·이탈·상승·부스터/단/페어링 분리·탑재체·태양광 전개·대기/우주·재진입·귀환·접촉/전개·회수·종료/중단/실패를 공통 계약에서 표현한다. | [설계](FLIGHT_VISUALIZATION.md) |
| RL-V4-RECOVERY-SCENES | 가상 육상 수직 착륙·해상 플랫폼 착함·해상 착수·활주로 착륙·타워 포획·낙하산 회수·회수 후 운송을 표현한다. | [설계](RECOVERY_AND_REUSE.md) |
| RL-V4-RECOVERY-PARTS | 착륙 다리·그리드 핀·날개·기어·열 차폐·낙하산·부력·감속·회수 연결부에 외형 및 전개 표현을 연결한다. | [설계](RECOVERY_AND_REUSE.md) |
| RL-V4-RECOVERY-HISTORY | 영구 기체 ID·이름·식별번호·최초 사용일·외형 revision·발사/회수 누적 및 임무·방식·교체·점검·정비·열/재료 실험·재발사 이력을 모델링한다. | [설계](RECOVERY_AND_REUSE.md) |
| RL-V4-LAB-MODELS | 독립 고전·강체·중력·궤도·질량중심·관성·자유 회전·출렁임·열팽창·열전달·진동·항력·압축성·충격파·대기 밀도·무중력·원심·복사 냉각/압력·도플러·시간 지연·접촉·충돌·부력·재료·전자기·플라즈마·통계·불확실성 실험을 후보에 등록한다. | [설계](PHYSICS_MODEL_REGISTRY.md) |
| RL-V4-LAB-EFFECTS | 독립 모형에서 중력·대기·항력·회전·열·복사·상대론 가정의 차이를 선택해 비교한다. | [설계](PHYSICS_ENGINE.md) |
| RL-V4-ANALYSIS-COMPARE | 입력·상태·단위·시간·모델 버전·변경 입력·동일 시간 비교·그래프 중첩·표·벡터·보존량·오차·불확실성·사건·검색·필터를 제공한다. | [설계](DATA_ARCHITECTURE.md) |
| RL-V4-ANALYSIS-REPORT | 실험 보고서의 CSV·JSON·PDF 내보내기와 나란히 영상 비교를 제공한다. | [설계](RECORDING_EXPORT.md) |
| RL-V4-SCIENCE-LIBRARY | 부품/모델별 과학 원리·물리량·수학·단위·가정·범위·한계·검증 상태·공식 출처·검증 근거·독립 실험 해설을 제공한다. | [설계](PHYSICS_MODEL_REGISTRY.md) |
| RL-V4-CAMERA-PRESETS | 지상·발사대·추적·엔진·탑재·단·탑재체·지구·자유·해상 플랫폼·착륙장·회수선·자동·시네마틱 시점과 사용자 프리셋을 제공한다. | [설계](CAMERA_SYSTEM.md) |
| RL-V4-CAMERA-MULTI | 최대 4개 동시 카메라와 플랫폼에서 지원하는 별도 창·듀얼 모니터를 제공한다. 저사양 기본은 단일 카메라다. | [설계](CAMERA_SYSTEM.md) |
| RL-V4-RECORD-2D | 로컬 실시간 녹화, 과학 기록 기반 사후 생성, 재생·일시정지·되감기·시간 탐색·구간·사용자 시점·나란히 비교·취소·복구를 제공한다. | [설계](RECORDING_EXPORT.md) |
| RL-V4-RECORD-3D | 3D 영상·다중 카메라 녹화·제작 전용 품질·해상도·프레임과 지원 코덱을 제공한다. | [설계](RECORDING_EXPORT.md) |
| RL-V4-GRAPHICS-BACKEND | Three.js 기반 WebGL 2와 선택 WebGPU를 평가하고 2D 대체와 공통 상태 전환을 지원한다. | [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-VEHICLE | 정교한 기체와 부품, 사용자 외형, 내부 단면 및 분해도를 공통 스키마로 렌더링한다. | [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-WORLD | 지구 지형·해안·해양·도시 야간광·시설·태양·달·별·교육 천체 및 배경을 표현한다. | [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-EVENTS | 점화·화염·연기·수증기·파티클·재진입·착륙·착함·착수·회수와 물보라·파도·해양 반사를 표현한다. | [설계](FLIGHT_VISUALIZATION.md) |
| RL-V4-GRAPHICS-LIGHT | PBR 금속·도장·세라믹·고해상도 텍스처, 태양/주변/반사/야간광·그림자·레일리/미 산란·입체 구름·HDR·톤 매핑·안티앨리어싱·피사계 심도·시네마틱·후처리와 대기/진공 음향 표현을 제공한다. | [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-ASSETS | 3D 모델·지형·지구/천체/해양/구름·재질·효과·음향은 선택 다운로드와 오프라인 사용, 텍스처 스트리밍과 메모리 한계를 지원한다. | [설계](RENDERING_ARCHITECTURE.md) |
| RL-V4-GRAPHICS-QUALITY | Low·Medium·High·Ultra·Cinematic·Custom으로 DPR·해상도·텍스처·그림자·반사·구름·대기·해양·파티클·후처리·카메라·LOD·거리·동시성·프레임 제한을 조정한다. | [설계](PERFORMANCE_BUDGET.md) |
| RL-V4-DESKTOP-SHARED | Windows 10/11 x64 우선, macOS·Linux 검증 후 확대. Tauri 2·React·TypeScript·Rust 공통 모듈과 계산/파일/영상/OS 어댑터를 검토한다. | [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-COMPUTE | 네이티브 Rust f64, 멀티스레드·SIMD·선택 GPU, 큐·메모리·취소·일시정지·재개·장애 복구를 제공한다. | [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-FILES | 사용자 지정 경로와 외장 SSD/HDD, 대용량 기록/영상, 여유 공간·상한, 자동 저장·중단 복구·손상 탐지·백업·복원을 지원한다. | [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-GRAPHICS | 고해상도 그래픽과 인코딩, 다중 모니터·카메라·창·전체 화면, 자원 진단·장치 손실·안전 종료·장시간 시험을 제공한다. | [설계](DESKTOP_ARCHITECTURE.md) |
| RL-V4-DESKTOP-PACKAGE | EXE·MSI·오프라인 설치·선택 품질 자산과 WebView 런타임·서명·라이선스·선택 업데이트를 검토한다. | [설계](DESKTOP_ARCHITECTURE.md) |

## v5.0 교육 우선 추가 요구사항

기존 119개에 교육 요구사항 10개를 추가해 총 129개다. 아래는 계획 규모이며 구현·공개 판정은 개별 증거를 따른다.

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-V5-LEARNER-LEVELS | 미취학부터 성인까지 탐험·입문·학습·심화 설명 수준을 연령과 관계없이 선택한다. 전환할 때 기능 접근, 승인 입력, 과학 결과와 기록을 유지한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-CONCEPT-EXPLANATIONS | 지원 현상·부품·물리량·입력·그래프·결과에 쉬운 설명, 개념 그림·가벼운 교육 애니메이션, 문맥별 도움말, 흔한 오개념과 심화 수식·가정·단위·오차·근거·적용 범위를 연결한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-DIRECT-LAB | 직접 입력과 승인 가능한 일반 독립 실험, 검증된 예제·측정·그래프·표·비교·분석·저장·출력을 보존한다. 모든 수준에 같은 권위 엔진과 검증 기준을 적용한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-REAL-VEHICLE-CATALOG | 실제 로켓의 역사·역할·외형과 공개 제원을 출처·기준일·권리·사용 범위와 함께 제공한다. 실제 자료, 가상 장면과 독립 실험의 표시·데이터를 분리한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-CLASSROOM | 교사용 지도안, 학생 활동지, 교육기관용 실험 예제 및 오프라인 교육 자료를 제공한다. 학교·대학·과학관·박물관과 JAXA 등은 장기 활용 대상이며 외부 검토와 공식 관계의 실제 상태를 기록한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-READING-SUPPORT | 선택 음성·읽기 보조를 검토하고 일본어 후리가나 적용 여부를 기록한다. 자막·문자 대체·오프라인 구현 범위와 개인정보 경계를 명시한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-LANGUAGE-QUALITY | 5개 언어의 기존·신규 UI 및 교육 문구 전체를 재집계하고 쉬운 원문, 자연스러운 표현과 과학 의미를 검수한다. 기계번역·역번역·자동 검사만으로 완료하거나 공개할 수 없다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-VISUAL-CREATOR | 가상 외형의 스케치·곡선/제어점·비율·대칭·재사용과 시각적 현실감을 개선한다. 실루엣·표면·명암·무늬·부품·개념 단면/분해·시설·우주 표현은 저장 계약과 과학 상태를 보존한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-EDUCATION-UI | 승인된 M1 v1 원본과 증거를 보존하고 2D 교육 UI·UX 전수 리마스터의 디자인 이미지를 먼저 승인받는다. 저사양·CPU-only·오프라인·접근성을 검증한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
| RL-V5-EDUCATION-GATE | M2 2D 교육 완성의 과학·교육·언어·UI·접근성·운영 검증과 사용자의 별도 착수 승인을 DEV-18의 선행 조건으로 적용한다. | [교육 우선 명세](ROADMAP_V5_EDUCATION_FIRST.md) |
