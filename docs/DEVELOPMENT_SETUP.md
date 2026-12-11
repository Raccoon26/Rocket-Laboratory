# DEV-01 개발 환경

## 도구

| 도구 | 고정 또는 선택 범위 | 이유 |
| --- | --- | --- |
| Node.js | CI와 권장 환경은 .node-version의 24.24.0. package.json은 검증한 로컬 24.19.0 이상 24.x 허용 | Node 24 LTS에서 기존 개발 PC와 패치된 CI 환경을 사용. [Node 릴리스](https://nodejs.org/en/blog/release/v24.24.0) |
| npm | 11.17.0, npm만 사용 | 단일 npm lockfile과 workspace 경계를 동일 버전으로 계산 |
| Rust/Cargo | 1.94.0, rustfmt·Clippy·wasm32-unknown-unknown | 설치된 고정 버전 재사용. WASM 표준 모듈과 C ABI 합성 fixture로 별도 빌드 도구 생략. [대상 문서](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) |
| React·React DOM | 19.3.1 | 상태 화면의 유일한 외부 런타임 의존성 |
| TypeScript·Vite | 6.0.3·8.4.2 | strict 타입 검사, workspace·Worker 모듈과 정적 base. ESLint 플러그인 지원 범위 내 TS 버전 고정. [Vite](https://vite.dev/guide/) · [typescript-eslint 호환성](https://typescript-eslint.io/users/dependency-versions/) |
| ESLint·typescript-eslint | 10.16.0·8.75.0 | 정적 검사와 CPU 모듈이 화면·GPU 구현을 가져오지 않는 경계 규칙 |
| Vitest·Playwright | 5.1.2·1.66.0 | 브라우저 없는 단위 테스트와 설치 브라우저 1개로 정적 검증. [Playwright 브라우저](https://playwright.dev/docs/browsers) |

Windows의 일반 MSVC 네이티브 타깃은 Visual C++ 링커와 SDK가 갖춰진 기존 설치를 사용한다. 해당 링커가 없는 PC에서도 브라우저/WASM 경로와 플랫폼 독립적인 검사 작업은 시작할 수 있다. 본 단계의 네이티브 검증은 관리자가 필요 없는 GNU 타깃과 Rust의 LLD를 사용했다. Linux CI는 고정 버전의 기본 네이티브 타깃을 사용한다.

## 작업 순서

```powershell
node --version
npm --version
rustup show
npm ci
npm run dev
```

개발 서버는 127.0.0.1:5173에서 시작하고 포트 충돌 시 종료한다. 상태 화면의 **Check local connection**으로 로컬 Worker와 WASM을 확인한다. 종료는 Ctrl+C를 사용한다. 이미 rustup으로 관리하는 기기는 도구체인 파일에 선언된 타깃과 구성 요소만 필요할 때 받는다.

```powershell
npm run typecheck
npm run lint
npm test
cargo metadata --locked --no-deps --format-version 1
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo build --locked --workspace
cargo test --locked --workspace
npm run build
$env:RL_BROWSER_CHANNEL = "msedge"
npm run test:browser
npm run audit
```

작업 PC의 MSVC 링커가 없는 경우, 아래와 같이 이번 검증에서 사용한 GNU 대체 경로를 재현할 수 있다. 공식 Rust 1.94.0의 x86_64-pc-windows-gnu용 rust-mingw 구성 요소는 배포 SHA-256을 검증한 후 작업 전용 경로에 푼다. 구성 요소에서 libkernel32.a가 있는 self-contained 디렉터리의 경로를 사용한다. 이 경로는 환경 변수에 넣기 위해 공백이 없는 작업 경로를 사용했다. [Rust 도구체인 배포](https://static.rust-lang.org/dist/channel-rust-1.94.0.toml)

```powershell
rustup target add x86_64-pc-windows-gnu
$mingwLibraries = "C:\path\to\self-contained"
$sysroot = rustc --print sysroot
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = Join-Path $sysroot "lib/rustlib/x86_64-pc-windows-msvc/bin/rust-lld.exe"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNU_RUSTFLAGS = "-C linker-flavor=ld.lld -C link-self-contained=yes -L native=$mingwLibraries"
cargo build --locked --workspace --target x86_64-pc-windows-gnu
cargo test --locked --workspace --target x86_64-pc-windows-gnu
```

Playwright에 설치된 Chrome을 쓰려면 RL_BROWSER_CHANNEL을 chrome으로 설정한다. 로컬에서 Edge와 Chrome이 모두 없는 경우에만 npx --no-install playwright install --only-shell chromium으로 headless Chromium 하나를 받는다. 이미 설치된 브라우저의 기업 정책이 헤드리스 실행을 막으면 그 결과를 별도 기록한다.

## 빌드와 자원

npm run build는 WASM을 한 번 컴파일하고 dist/root와 dist/pages를 차례로 출력한다. npm run preview는 두 산출물을 127.0.0.1:4173의 /와 /Rocket-Laboratory/에서 제공한다. Playwright가 같은 포트의 서버를 자동 관리하므로 미리 띄운 프리뷰는 종료한 뒤 브라우저 테스트를 실행한다. 필요한 경우 RL_SMOKE_PORT로 변경한다.

저사양 기본 설정은 Cargo jobs 2·증분 컴파일, Vitest·Rust 테스트 스레드 1, Playwright Worker 1이다. 메모리 여유가 적으면 현재 셸에서 CARGO_BUILD_JOBS=1을 사용하고, 일반 PC는 CARGO_BUILD_JOBS·RUST_TEST_THREADS·RL_TEST_WORKERS(1~8)를 늘릴 수 있다. 브라우저 smoke는 실행당 총 90초 제한과 자료 저장 비활성화를 적용한다. WASM 빌드 스크립트의 시간 제한은 180초다. 실제 실행 메모리는 기기·브라우저를 명시한 실측으로 관리한다.

Vite의 RL_PUBLIC_ 접두사는 공개 설정용이다. 현재 값은 Vite의 내장 BASE_URL만 사용한다. 비밀을 클라이언트 환경이나 설정에 넣지 않는다. npm 의존성과 Rust 증분 캐시는 재사용 가능할 때 보존한다. 테스트용 임시 경로는 스크립트가 종료 시 제거한다. 사용이 끝난 dist와 생성 WASM 복사본은 작업 소유를 확인한 뒤 정리하며 이후 명령이 재생성한다. [완료 보고서](DEV-01_COMPLETION.md)

## DEV-02 Windows GNU 호스트 경로

Serde의 derive와 build script 때문에 Windows MSVC의 링커가 없는 개발 PC는 타깃만 추가하는 절차 대신 GNU 호스트의 Cargo/Rust를 사용한다. 기존 Windows 기본 Rust를 바꾸지 않고 rustup toolchain install 1.94.0-x86_64-pc-windows-gnu --profile minimal --no-self-update와 해당 도구체인의 Clippy 구성 요소를 필요할 때 설치한다. GNU 도구체인에 포함된 self-contained MinGW 라이브러리와 rust-lld를 사용할 수 있다. 현재 셸의 RUSTFLAGS에 linker 절대 경로, linker-flavor=ld.lld, link-self-contained=yes 및 -L native=라이브러리 경로를 지정하고 cargo +1.94.0-x86_64-pc-windows-gnu로 clippy·test를 실행한다. 기존 WASM 브라우저 smoke 빌드에는 이 Windows 네이티브 링크 플래그를 전달하지 않는다.
