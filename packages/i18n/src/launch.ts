import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const launchMessages = {
  open: ["View launch scene","打ち上げシーンを見る","발사 장면 보기","查看发射场景","觀看發射場景"],
  here: ["Fictional animation. The displayed rocket uses your assembly’s appearance.","組み立てた外観を使った架空のアニメーションです。","조립한 외형을 사용하는 가상 애니메이션입니다.","这是使用你所组装外形的虚拟动画。","這是使用你所組裝外觀的虛擬動畫。"],
  note: ["Motion and effects follow a preset scene script. For calculated results, use the independent physics experiments.","動きと演出は用意されたシーンに沿って進みます。計算結果は独立した物理実験で確認できます。","움직임과 효과는 정해진 장면을 따라갑니다. 계산 결과는 독립 물리 실험에서 확인할 수 있습니다.","运动和特效按预设场景播放。计算结果可在独立物理实验中查看。","移動與特效依預設場景播放。計算結果可在獨立物理實驗中查看。"],
  example: ["Choose a rocket","ロケットを選ぶ","가상 기체 선택","选择虚拟火箭","選擇虛擬火箭"],
  scenario: ["Scene script","シーンの流れ","장면 시나리오","场景剧本","場景腳本"],
  ascent: ["Lift-off and ascent","発射台を離れて上昇","이탈 후 상승","离开发射台后上升","離開發射台後上升"],
  ignitionScript: ["Ignition fails","点火に失敗","점화 실패","点火失败","點火失敗"],
  departureScript: ["Lift-off does not finish","発射台を離れる途中で終了","발사대 이탈 미완료","未完成离台","未完成離台"],
  prepare: ["Prepare scene","シーンを準備","장면 준비","准备场景","準備場景"],
  start: ["Start launch scene","打ち上げシーンを開始","발사 장면 시작","开始发射场景","開始發射場景"],
  stop: ["Stop scene","シーンを停止","장면 중지","停止场景","停止場景"],
  cancel: ["Cancel scene","シーンをキャンセル","장면 취소","取消场景","取消場景"],
  restart: ["Restart scene","最初からやり直す","다시 시작","重新开始","重新開始"],
  back: ["Return to assembly","組み立て画面に戻る","조립 화면으로 돌아가기","返回装配界面","回到組裝畫面"],
  pad: ["Launch pad view","発射台の観察画面","발사대 관찰 화면","发射台观察区","發射台觀察區"],
  controls: ["Scene controls","シーンの操作","장면 조작","场景控制","場景操作"],
  timeline: ["Scene events","シーンの記録","장면 사건 목록","场景事件","場景事件"],
  noEvents: ["Prepare the scene to see its events here.","シーンを準備すると記録がここに表示されます。","장면을 준비하면 여기에 사건이 표시됩니다.","准备场景后，事件会显示在这里。","準備場景後，事件會顯示在這裡。"],
  time: ["Scene time","シーンの経過時間","장면 경과 시간","场景经过时间","場景經過時間"],
  countdownNumber: ["Starts in {number}","開始まで {number}","시작까지 {number}","{number} 后开始","{number} 後開始"],
  preparing: ["Preparing the scene","シーンを準備中","장면 준비 중","正在准备场景","正在準備場景"],
  ready: ["Scene ready","準備完了","장면 준비 완료","场景已就绪","場景已就緒"],
  countdown: ["Countdown","カウントダウン","카운트다운","倒计时","倒數計時"],
  ignition: ["Ignition scene","点火シーン","점화 장면","点火场景","點火場景"],
  departure: ["Leaving the pad","発射台を離れる","발사대에서 출발","离开发射台","離開發射台"],
  ascending: ["Ascent scene","上昇シーン","상승 장면","上升场景","上升場景"],
  completed: ["Scene complete","シーン完了","장면 완료","场景已结束","場景已結束"],
  stopped: ["Scene stopped","シーンを停止しました","장면을 중지했습니다","场景已停止","場景已停止"],
  canceled: ["Scene canceled","シーンをキャンセルしました","장면을 취소했습니다","场景已取消","場景已取消"],
  failed: ["Scripted scene failure","シナリオ上の失敗","시나리오의 가상 실패","场景预设的失败","劇本預設的失敗"],
  displayError: ["Display error","表示エラー","화면 표시 오류","显示错误","畫面顯示錯誤"],
  ignitionReason: ["This script ends when ignition fails.","このシーンは点火に失敗する場面で終了します。","이 시나리오는 점화에 실패하는 장면에서 끝납니다.","此剧本在点火失败时结束。","這個腳本會在點火失敗時結束。"],
  departureReason: ["This script ends while the rocket is still leaving the pad.","このシーンは発射台を離れる途中で終了します。","이 시나리오는 발사대를 벗어나는 도중에 끝납니다.","此剧本在火箭离开发射台的过程中结束。","這個腳本會在火箭離開發射台的過程中結束。"],
  unavailable: ["The 2D view is unavailable. You can still follow the scene and its events in text.","2D表示を利用できません。シーンの流れと記録は文字で確認できます。","2D 화면을 열 수 없습니다. 장면과 사건은 글로 확인할 수 있습니다.","二维视图无法显示。你仍可通过文字了解场景和事件。","2D 畫面無法顯示。仍可用文字查看場景和事件。"],
  displayReason: ["The display stopped. Restart to follow the scene in text.","表示が止まりました。最初から再生すると文字で確認できます。","화면 표시가 멈췄습니다. 다시 시작하면 장면을 글로 확인할 수 있습니다.","画面显示已停止。重新开始后可通过文字查看场景。","畫面顯示已停止。重新開始後可用文字查看場景。"],
  empty: ["Add or show a part in the assembly before preparing the scene.","組み立て画面で部品を追加するか表示してから、シーンを準備してください。","조립 화면에서 부품을 추가하거나 표시한 뒤 장면을 준비하세요.","请先在装配界面添加或显示一个部件，再准备场景。","請先在組裝畫面新增或顯示零件，再準備場景。"],
  invalid: ["The assembly could not be loaded. Return to assembly and check it again.","組み立てデータを読み込めませんでした。組み立て画面に戻って確認してください。","기체 외형을 읽을 수 없습니다. 조립 화면으로 돌아가 구성을 확인하세요.","无法加载装配数据。请返回装配界面检查。","無法載入組裝資料。請回到組裝畫面檢查。"],
  effects: ["Visual effects","演出の表示","시각 효과","视觉特效","視覺特效"],
  effectOff: ["Off","オフ","끄기","关闭","關閉"],
  effectReduced: ["Reduced","控えめ","줄이기","简化","減少"],
  effectFull: ["Full","すべて表示","모두 표시","完整","完整"],
  facilities: ["Show tower and buildings","タワーと建物を表示","타워와 주변 시설 표시","显示塔架和周边建筑","顯示塔架與周邊建物"],
  captured: ["Assembly used for this scene","このシーンで使う組み立て","이 장면에서 사용하는 기체","场景使用的装配","這個場景使用的組裝配置"],
  locked: ["This scene keeps the confirmed appearance it was prepared with.","準備した時点で確定していた外観を使います。","준비할 때 확정한 외형을 이 장면에 사용합니다.","场景使用准备时已确认的外形。","場景會使用準備當時已確認的外觀。"],
} as const satisfies Record<string, Translation>;

export function launchText(locale: Locale) {
  return (key: keyof typeof launchMessages, args: Readonly<Record<string, string>> = {}) =>
    translate(locale, launchMessages[key]).replace(/\{(\w+)\}/g, (token, name: string) => args[name] ?? token);
}
