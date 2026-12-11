import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const propulsionMessages = {
  "settings": ["Engine settings","エンジン設定","엔진 설정","发动机设置","引擎設定"],
  "educationOnly": ["Classroom setting","学習用の設定","교육용 설정","教学设置","教學設定"],
  "method": ["Propulsion type","推進方式","추진 방식","推进方式","推進方式"],
  "method.solid": ["Solid propulsion","固体推進","고체 추진","固体推进","固態推進"],
  "method.liquid": ["Liquid propulsion","液体推進","액체 추진","液体推进","液態推進"],
  "method.hybrid": ["Hybrid propulsion","ハイブリッド推進","하이브리드 추진","混合推进","混合式推進"],
  "method.custom": ["Custom fictional type","自由に名付ける架空の方式","사용자 정의 가상 방식","自定义虚构方式","自訂虛構方式"],
  "unconfigured": ["Not set","未設定","미설정","未设置","未設定"],
  "fuel": ["Fuel category","燃料の分類","연료 종류","燃料类别","燃料類別"],
  "fuel.solid": ["Solid-state example","固体の見本","고체 상태 예제","固态示例","固態範例"],
  "fuel.liquid": ["Liquid-state example","液体の見本","액체 상태 예제","液态示例","液態範例"],
  "fuel.mixed": ["Mixed-state example","複数の状態を扱う見本","혼합 상태 예제","多种状态示例","多種狀態範例"],
  "fuel.custom": ["Custom fictional fuel","名前を付ける架空の燃料","사용자 정의 가상 연료","自定义虚构燃料","自訂虛構燃料"],
  "name": ["Fictional engine name","架空のエンジン名","가상 엔진 이름","虚构发动机名称","虛構引擎名稱"],
  "description": ["Learning notes","学習メモ","학습 메모","学习笔记","學習筆記"],
  "customMethod": ["Name of the fictional type","架空の方式名","가상 방식 이름","虚构方式名称","虛構方式名稱"],
  "customFuel": ["Name of the fictional fuel","架空の燃料名","가상 연료 이름","虚构燃料名称","虛構燃料名稱"],
  "reset": ["Restore defaults","初期設定に戻す","기본 설정으로 돌아가기","恢复默认设置","還原預設設定"],
  "resetHint": ["The default is an engine with no learning settings.","初期状態では学習用の設定がありません。","기본 상태에는 엔진 교육 설정이 없습니다.","默认状态下，发动机没有教学设置。","預設狀態下，引擎沒有教學設定。"],
  "principles": ["Explore the science","原理を知る","이 방식의 원리 알아보기","了解科学原理","了解科學原理"],
  "reference": ["Sources","参考資料","참고 자료","参考资料","參考資料"],
  "scopeLabel": ["Scope","扱う範囲","적용 범위","适用范围","適用範圍"],
  "limitsLabel": ["What this setting does not calculate","この設定では計算しない項目","이 설정에서 계산하지 않는 항목","此设置不计算的项目","這項設定不計算的項目"],
  "statusLabel": ["Evidence status","根拠の区分","근거 상태","依据类型","依據類型"],
  "evidence": ["Concept references only","原理の参考資料","개념 설명용 근거","概念参考资料","概念參考資料"],
  "topic": ["Mechanics and states of matter","力学と物質の状態","역학과 물질의 상태","力学与物质状态","力學與物質狀態"],
  "related": ["Related independent experiment","関連する独立した実験","관련 독립 실험","相关独立实验","相關獨立實驗"],
  "reviewLink": ["Open input review","入力画面を開く","입력 검토 열기","打开输入检查页","開啟輸入檢查頁"],
  "version": ["Preset version {number}","プリセット版 {number}","프리셋 버전 {number}","预设版本 {number}","預設版本 {number}"],
  "document": ["Engine learning data","エンジンの学習データ","엔진 교육 데이터","发动机教学数据","引擎教學資料"],
  "help": ["Use these labels to study propulsion. The settings stay separate from engine shape and experiment inputs.","推進方式を学ぶための設定です。外形や実験の入力とは別に管理します。","추진 방식을 학습하는 설정입니다. 엔진 모양과 실험 입력은 각각 따로 관리합니다.","这些标签用于学习推进原理，与发动机外观和实验输入分别管理。","這些標籤用於學習推進原理，與引擎外形、實驗輸入分開管理。"],
  "fuelScope": ["The fuel label describes a state of matter for learning.","燃料の分類は、物質の状態を学ぶための表示です。","연료 종류는 물질의 상태를 설명하는 학습용 이름입니다.","燃料类别用于学习物质状态。","燃料類別用於認識物質狀態。"],
  "applied": ["Engine settings applied.","エンジン設定を適用しました。","엔진 설정을 적용했습니다.","发动机设置已应用。","已套用引擎設定。"],
  "textError": ["Use plain text for the name and notes. Remove angle brackets and control characters.","名前とメモは通常の文字で入力してください。山括弧や制御文字は削除してください。","이름과 메모에는 일반 텍스트를 입력하세요. 꺾쇠와 제어 문자를 지워 주세요.","请使用纯文本输入名称和笔记，并移除尖括号及控制字符。","名稱與筆記請使用純文字，並移除尖括號與控制字元。"],
  "customError": ["Enter a name using plain text. Remove angle brackets and control characters.","通常の文字で名前を入力してください。山括弧や制御文字は削除してください。","이름을 일반 텍스트로 입력하세요. 꺾쇠와 제어 문자를 지워 주세요.","请用纯文本填写名称，并移除尖括号及控制字符。","請以純文字填寫名稱，並移除尖括號與控制字元。"],
  "limitError": ["Engine learning data exceeds its limit. Shorten the notes or clear an unused engine setting.","エンジンの学習データが上限を超えています。メモを短くするか、不要な設定を解除してください。","엔진 교육 데이터가 상한을 넘었습니다. 메모를 줄이거나 사용하지 않는 엔진 설정을 비워 주세요.","发动机教学数据已超出限制。请缩短笔记或清除不再使用的设置。","引擎教學資料已超過上限。請縮短筆記，或清除不再使用的設定。"],
  "error": ["The engine settings could not be applied. Check the selected engine and choose a supported preset.","エンジン設定を適用できません。選択した部品を確認し、対応するプリセットを選んでください。","엔진 설정을 적용하지 못했습니다. 선택한 엔진을 확인하고 지원되는 프리셋을 골라 주세요.","无法应用发动机设置。请检查所选发动机，并选用支持的预设。","無法套用引擎設定。請檢查選取的引擎，並選用支援的預設。"],
} as const satisfies Record<string, Translation>;

export type PropulsionKey = keyof typeof propulsionMessages;

export function propulsionText(locale: Locale) {
  return (key: PropulsionKey, args: Readonly<Record<string, string>> = {}) =>
    translate(locale, propulsionMessages[key]).replace(/\{(\w+)\}/g, (token, name: string) => args[name] ?? token);
}
