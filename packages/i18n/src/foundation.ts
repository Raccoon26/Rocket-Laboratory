import { translate } from "./locale";
import type { Locale, Translation } from "./locale";
import { productName } from "./ui";

export const homeMessages = {
  description: ["Explore how objects move and how their environment affects them in local experiments.","端末上で実験を行い、物体の動きや周囲の環境を調べられます。","기기에서 실험을 실행해 물체의 움직임과 주변 환경을 살펴보세요.","在此设备上运行实验，观察物体的运动和周围环境。","在這部裝置上執行實驗，觀察物體的運動與周圍環境。"],
  check: ["Check calculation setup","計算の準備を確認","계산 준비 확인","检查计算环境","檢查運算環境"],
  idle: ["The calculation setup has not been checked yet.","計算の準備はまだ確認していません。","계산 준비 상태를 아직 확인하지 않았습니다.","尚未检查计算环境。","尚未檢查運算環境。"],
  checking: ["Checking whether this device can start the calculation tools…","この端末で計算ツールを起動できるか確認中…","이 기기에서 계산 도구를 시작할 수 있는지 확인 중입니다…","正在检查此设备能否启动计算工具…","正在檢查這部裝置能否啟動運算工具…"],
  ready: ["The local calculation tools are ready.","この端末で計算ツールを使用できます。","이 기기에서 계산 도구를 사용할 수 있습니다.","本地计算工具已就绪。","這部裝置的運算工具已準備就緒。"],
  failed: ["The calculation tools could not load. Reload the page and check again.","計算ツールを読み込めませんでした。ページを再読み込みして、もう一度確認してください。","계산 도구를 불러오지 못했습니다. 페이지를 새로고침한 뒤 다시 확인하세요.","无法加载计算工具。请刷新页面后重新检查。","無法載入運算工具。請重新載入頁面後再檢查一次。"],
} satisfies Record<string, Translation>;

export function foundationMessages(locale: Locale) {
  return {
    title: productName,
    description: translate(locale, homeMessages.description),
    check: translate(locale, homeMessages.check),
    idle: translate(locale, homeMessages.idle),
    checking: translate(locale, homeMessages.checking),
    ready: translate(locale, homeMessages.ready),
    failed: translate(locale, homeMessages.failed),
  };
}

export const foundationText = foundationMessages("en");
