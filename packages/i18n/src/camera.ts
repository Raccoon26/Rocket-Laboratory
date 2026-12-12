import { translate } from "./locale";
import type { Locale, Translation } from "./locale";
import type { CameraMode } from "@rocket-laboratory/contracts/camera";

export const cameraMessages = {
  cameras: ["Cameras","カメラ","카메라","相机","攝影機"],
  count: ["Number of views","画面数","관찰 화면 수","视图数量","檢視畫面數"],
  pane: ["Camera {number}","カメラ {number}","카메라 {number}","相机 {number}","攝影機 {number}"],
  presetMode: ["Camera preset","カメラプリセット","카메라 프리셋","相机预设","攝影機預設"],
  target: ["Object to follow","追う対象","따라갈 대상","跟踪对象","追蹤對象"],
  defaultTarget: ["Choose automatically","自動で選ぶ","자동으로 선택","自动选择","自動選擇"],
  ground: ["Fixed ground view","地上に固定","지상 고정","地面固定视角","地面固定視角"],
  pad: ["Launch pad close-up","発射台に近づく","발사대 근접","发射台近景","發射台近景"],
  rocket: ["Follow the rocket","ロケットを追う","로켓 따라가기","跟随火箭","跟隨火箭"],
  engine: ["Engine close-up","エンジンに近づく","엔진 근접","发动机近景","引擎近景"],
  mounted: ["Onboard view","機体搭載カメラ","기체에 탑재된 카메라","机载视角","機載視角"],
  stage: ["Follow a stage","機体の段を追う","선택한 단 따라가기","跟随选定的级段","跟隨選定的級段"],
  payload: ["Payload close-up","搭載物に近づく","탑재체 근접","有效载荷近景","酬載近景"],
  "body-system": ["Whole body system","天体系の全体","천체 전체 보기","查看天体系统全貌","觀看天體系統全貌"],
  orbit: ["Orbital plane","軌道面","궤도 평면 보기","轨道平面","軌道平面"],
  free: ["Free view","自由に見る","자유 관찰","自由视角","自由視角"],
  deck: ["Offshore platform","洋上プラットフォーム","해상 플랫폼","海上平台","海上平台"],
  landing: ["Landing site","着陸地点","착륙장","着陆场","降落場"],
  ship: ["Recovery ship","回収船","회수선","回收船","回收船"],
  tower: ["Catch tower","捕捉塔","포획 타워","捕获塔","捕捉塔"],
  "facility-camera": ["Ground camera","地上カメラ","지상 카메라","地面相机","地面攝影機"],
  detached: ["Separated part","分離した部品","분리된 부품","已分离的部件","已分離的零件"],
  auto: ["Automatic views","自動で切り替える","자동 시점 전환","自动切换视角","自動切換視角"],
  cinematic: ["Scene highlights","見どころを追う","장면 하이라이트","场景高光视角","場景重點視角"],
  targetMissing: ["This target is unavailable here. The free view is shown.","対象を表示できないため、自由視点で表示します。","이 화면에서 대상을 찾을 수 없어 자유 보기로 표시합니다.","当前无法查看该对象，已显示自由视角。","目前無法觀看此對象，已顯示自由視角。"],
  orbitMissing: ["Choose a recorded orbital experiment to use this view.","この視点を使うには、記録された軌道実験を選んでください。","이 시점을 사용하려면 기록된 궤도 실험을 선택하세요.","请选择已有记录的轨道实验来使用此视角。","請選擇已有紀錄的軌道實驗來使用此視角。"],
  planar: ["The 2D preview uses a flat view. A full camera pose is unavailable.","2Dでは平面で表示します。カメラの位置と向きを再現する機能はありません。","2D에서는 평면으로 표시합니다. 카메라 위치와 방향을 모두 재현할 수는 없습니다.","二维预览采用平面视图，无法完整重现相机位姿。","2D 預覽採用平面檢視，無法完整重現攝影機姿態。"],
  motionLimited: ["Reduced motion keeps the automatic camera fixed.","動きの軽減設定により、自動カメラは固定されています。","움직임 감소 설정에 따라 자동 카메라가 고정됩니다.","减少动态效果已开启，自动相机保持固定。","減少動態效果已開啟，自動攝影機會保持固定。"],
  autoPaused: ["Manual view is active.","手動で操作しています。","수동으로 관찰 중입니다.","当前为手动视角。","目前使用手動視角。"],
  resume: ["Resume automatic view","自動視点を再開","자동 시점 다시 시작","恢复自动视角","恢復自動視角"],
  single: ["This layout shows the active camera only.","この表示設定では選択中のカメラを表示します。","이 표시 설정에서는 선택한 카메라를 한 화면으로 보여 줍니다.","当前布局只显示选中的相机。","目前版面只顯示選取的攝影機。"],
  personal: ["Your presets","自分のプリセット","사용자 프리셋","自定义预设","自訂預設"],
  newPreset: ["New preset","新しいプリセット","새 프리셋","新建预设","新增預設"],
  name: ["Preset name","プリセット名","프리셋 이름","预设名称","預設名稱"],
  save: ["Save new preset","新規プリセットを保存","새 프리셋 저장","保存新预设","儲存新預設"],
  update: ["Update selected preset","選択中のプリセットを更新","선택한 프리셋 갱신","更新选中的预设","更新所選預設"],
  remove: ["Delete selected preset","選択中のプリセットを削除","선택한 프리셋 삭제","删除选中的预设","刪除所選預設"],
  saved: ["Preset saved for this page session.","このページを開いている間、プリセットを保持します。","이 페이지를 열어 두는 동안 프리셋을 유지합니다.","此页面打开期间会保留该预设。","此頁面開啟期間會保留此預設。"],
  presetFull: ["The preset limit is full. Update or delete a preset before adding another.","プリセットの上限です。追加する前に更新するか削除してください。","프리셋 한도에 도달했습니다. 기존 프리셋을 갱신하거나 삭제한 뒤 새 프리셋을 추가하세요.","预设已达上限，请先更新或删除一个预设。","預設已達上限，請先更新或刪除一個預設。"],
  badPreset: ["Enter a valid preset name and choose a supported view.","プリセット名を入力し、利用できる視点を選んでください。","프리셋 이름을 입력하고 사용할 수 있는 시점을 선택하세요.","请输入有效的预设名称，并选择支持的视角。","請輸入有效的預設名稱，並選擇支援的視角。"],
  retry: ["Retry this camera","このカメラを再試行","이 카메라 다시 열기","重试此相机","重試此攝影機"],
} as const satisfies Record<string, Translation>;
export type CameraModeKey = Exclude<CameraMode, "side" | "front" | "top">;

export function cameraText(locale: Locale) {
  return (key: keyof typeof cameraMessages, args: Readonly<Record<string, string>> = {}) =>
    translate(locale, cameraMessages[key]).replace(/\{(\w+)\}/g, (token, name: string) => args[name] ?? token);
}
