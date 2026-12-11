import type { Locale } from "./locale";

export const foundationText = {
  title: "Rocket Laboratory",
  description: "DEV-01 development check. Flight simulation is planned for a later stage.",
  check: "Check local connection",
  idle: "Local connection has not been checked.",
  checking: "Checking the local Worker and WebAssembly module…",
  ready: "Local Worker and WebAssembly check passed.",
  failed: "Local connection failed. Check the build and try again.",
} as const;

type FoundationMessages = { readonly [K in keyof typeof foundationText]: string };

const translations: Record<Exclude<Locale, "en">, Omit<FoundationMessages, "title">> = {
  ja: {
    description: "DEV-01 の開発確認画面です。飛行シミュレーションは後続段階で実装します。",
    check: "ローカル接続を確認",
    idle: "ローカル接続は未確認です。",
    checking: "ローカル Worker と WebAssembly モジュールを確認中…",
    ready: "ローカル Worker と WebAssembly の確認が完了しました。",
    failed: "ローカル接続に失敗しました。ビルドを確認して再試行してください。",
  },
  ko: {
    description: "DEV-01 개발 점검 화면입니다. 비행 시뮬레이션은 후속 단계에서 구현합니다.",
    check: "로컬 연결 확인",
    idle: "로컬 연결을 아직 확인하지 않았습니다.",
    checking: "로컬 Worker와 WebAssembly 모듈을 확인 중입니다…",
    ready: "로컬 Worker와 WebAssembly 점검을 통과했습니다.",
    failed: "로컬 연결에 실패했습니다. 빌드를 확인하고 다시 시도하세요.",
  },
  "zh-Hans": {
    description: "DEV-01 开发检查。飞行模拟计划在后续阶段实现。",
    check: "检查本地连接",
    idle: "尚未检查本地连接。",
    checking: "正在检查本地 Worker 和 WebAssembly 模块…",
    ready: "本地 Worker 和 WebAssembly 检查通过。",
    failed: "本地连接失败。请检查构建后重试。",
  },
  "zh-Hant": {
    description: "DEV-01 開發檢查。飛行模擬計畫在後續階段實作。",
    check: "檢查本機連線",
    idle: "尚未檢查本機連線。",
    checking: "正在檢查本機 Worker 和 WebAssembly 模組…",
    ready: "本機 Worker 和 WebAssembly 檢查通過。",
    failed: "本機連線失敗。請檢查建置後重試。",
  },
};

export function foundationMessages(locale: Locale): FoundationMessages {
  return locale === "en" ? foundationText : { title: foundationText.title, ...translations[locale] };
}
