import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const experimentNames = {
  "constant-force": ["Push with a steady force","一定の力で押す","일정한 힘으로 밀기","施加恒定的力","施加固定的力"],
  "linear-damping": ["Slow down under resistance","抵抗で減速する","저항으로 느려지기","在阻力作用下减速","在阻力作用下減速"],
  "free-rotor": ["Spin in place","その場で回転する","제자리에서 회전","原地转动","原地轉動"],
  "gravity-pair": ["Two objects attracting each other","引き合う二つの物体","서로 끌어당기는 두 물체","两个相互吸引的物体","兩個彼此吸引的物體"],
  "circular-orbit": ["Circular orbit","円軌道","원 궤도","圆轨道","圓形軌道"],
  "elliptic-orbit": ["Elliptical orbit","楕円軌道","타원 궤도","椭圆轨道","橢圓軌道"],
  "geometric-atmosphere": ["Air · Geometric altitude","標準大気：幾何高度","표준 대기 · 기하 고도","标准大气 · 几何高度","標準大氣 · 幾何高度"],
  "geopotential-atmosphere": ["Air · Geopotential altitude","標準大気：ジオポテンシャル高度","표준 대기 · 지오포텐셜 고도","标准大气 · 位势高度","標準大氣 · 位勢高度"],
  "wgs84": ["Earth as a WGS84 ellipsoid","WGS84楕円体で表す地球","WGS84 타원체로 본 지구","WGS84 椭球地球","以 WGS84 橢球表示地球"],
  "sphere": ["Earth as a sphere","球で近似した地球","구로 근사한 지구","用球体近似地球","用球體近似地球"],
  "earth-spin": ["Idealized Earth rotation","地球の自転（理想化モデル）","이상화된 지구 자전","理想化地球自转","理想化的地球自轉"],
  "virtual-vacuum": ["Fictional vacuum","仮想の真空","가상 진공","虚拟真空","虛擬真空"],
  "virtual-gas": ["Fictional ideal gas","仮想の理想気体","가상 이상기체","虚拟理想气体","虛擬理想氣體"],
} satisfies Record<string, Translation>;

export const modelScopes = {
  "constant-force": ["A point mass moves under a constant force along a fixed axis. The ideal model uses nonrelativistic motion for up to 64 s.","質点に固定軸方向の一定の力を加えます。相対論的効果を含まない理想的な運動を、最長64秒間扱います。","질점에 고정된 축 방향으로 일정한 힘을 가합니다. 상대론적 효과를 고려하지 않는 이상화된 운동을 최대 64초까지 다룹니다.","沿固定轴向质点施加恒力。此理想模型最多计算 64 秒的非相对论运动。","沿固定軸對質點施加固定的力。這個理想模型最多計算 64 秒的非相對論運動。"],
  "linear-damping": ["The resistance is proportional to velocity and acts in the opposite direction. This ideal model uses fixed axes and runs for up to 64 s.","速度に比例する抵抗が、進む向きと反対に働きます。固定した座標軸で、理想化した運動を最長64秒間扱います。","속도에 비례하는 저항이 운동 방향과 반대로 작용합니다. 고정 좌표축에서 이상화된 운동을 최대 64초까지 다룹니다.","阻力大小与速率成正比，方向与速度相反。模型采用固定坐标轴，最多计算 64 秒。","阻力大小與速率成正比，方向與速度相反。模型採用固定座標軸，最多計算 64 秒。"],
  "free-rotor": ["A rigid body with a stationary center rotates without external torque. The model uses principal axes and a scalar-first quaternion for up to 64 s.","重心が静止した剛体が、外からトルクを受けずに回転します。最長64秒間の向きを、主軸とスカラー成分を先に置く四元数で扱います。","질량중심이 정지한 강체가 외부 토크 없이 회전합니다. 최대 64초 동안 주축과 스칼라 성분을 앞에 둔 사원수로 방향을 나타냅니다.","刚体的质心保持静止，在没有外力矩的条件下转动。模型用主轴和标量在前的四元数表示姿态，最多计算 64 秒。","剛體的質心保持靜止，在沒有外力矩的情況下轉動。模型用主軸和純量在前的四元數表示姿態，最多計算 64 秒。"],
  "gravity-pair": ["Two separated masses attract each other under Newtonian gravity. Motion is calculated in fixed inertial axes for up to 64 s.","離れた二つの質点がニュートンの万有引力で引き合います。固定した慣性座標軸で、最長64秒間の運動を計算します。","떨어져 있는 두 질점이 뉴턴 중력으로 서로 끌어당깁니다. 고정된 관성 좌표축에서 최대 64초까지 계산합니다.","两个分开的质点在牛顿引力作用下相互吸引。模型在固定惯性坐标轴上最多计算 64 秒。","兩個分開的質點在牛頓重力作用下彼此吸引。模型在固定的慣性座標軸上最多計算 64 秒。"],
  "circular-orbit": ["Two separated bodies start in a circular orbit with only mutual gravity. The model covers bound orbits with eccentricity up to 0.8, minimum separation below periapsis, and up to 64 s.","離れた二つの物体が、互いの重力だけで円軌道を運動します。モデルの範囲は、離心率0.8以下、最接近距離が指定の下限を上回る束縛軌道で、最長64秒です。","서로의 중력만 받는 두 물체가 원 궤도에서 출발합니다. 모델은 이심률 0.8 이하이고 근점 거리가 지정한 최소 거리보다 큰 결합 궤도를 최대 64초까지 다룹니다.","两个分开的物体从圆轨道出发，只受彼此的引力。模型适用于偏心率不超过 0.8、近拱点距离大于所设下限的束缚轨道，最多计算 64 秒。","兩個分開的物體從圓形軌道出發，只受彼此的重力。模型適用於離心率不超過 0.8、近拱點距離大於設定下限的束縛軌道，最多計算 64 秒。"],
  "elliptic-orbit": ["Two separated bodies start in an elliptical orbit with only mutual gravity. The model covers bound orbits with eccentricity up to 0.8, minimum separation below periapsis, and up to 64 s.","離れた二つの物体が、互いの重力だけで楕円軌道を運動します。モデルの範囲は、離心率0.8以下、最接近距離が指定の下限を上回る束縛軌道で、最長64秒です。","서로의 중력만 받는 두 물체가 타원 궤도에서 출발합니다. 모델은 이심률 0.8 이하이고 근점 거리가 지정한 최소 거리보다 큰 결합 궤도를 최대 64초까지 다룹니다.","两个分开的物体从椭圆轨道出发，只受彼此的引力。模型适用于偏心率不超过 0.8、近拱点距离大于所设下限的束缚轨道，最多计算 64 秒。","兩個分開的物體從橢圓軌道出發，只受彼此的重力。模型適用於離心率不超過 0.8、近拱點距離大於設定下限的束縛軌道，最多計算 64 秒。"],
  "geometric-atmosphere": ["Look up dry standard atmosphere values by height above the sea-level reference. The reference covers geometric altitudes from 0 to 80 km.","海面を基準に測った高さから、乾燥した標準大気の値を調べます。幾何高度0〜80 kmが範囲です。","해수면 기준면에서 잰 높이로 건조 표준 대기 값을 조회합니다. 기하 고도 0~80 km를 다룹니다.","按距海平面基准面的高度查询干燥标准大气。几何高度范围为 0 至 80 km。","依距離海平面基準面的高度查詢乾燥標準大氣。幾何高度範圍為 0 至 80 km。"],
  "geopotential-atmosphere": ["Use a height that accounts for changes in gravity to look up dry standard atmosphere values. The reference covers 0 to 80 km in geometric altitude.","重力の変化を考慮した高さを使い、乾燥した標準大気の値を調べます。基準の範囲は幾何高度で0〜80 kmです。","중력의 변화를 반영한 높이로 건조 표준 대기 값을 조회합니다. 기준 범위는 기하 고도로 0~80 km입니다.","用考虑重力变化的高度查询干燥标准大气。标准的适用范围按几何高度计为 0 至 80 km。","用納入重力變化的高度查詢乾燥標準大氣。標準的適用範圍以幾何高度計為 0 至 80 km。"],
  "wgs84": ["Convert coordinates on a fixed WGS84 reference ellipsoid. Height above the ellipsoid ranges from −10 to 100 km.","固定したWGS84基準楕円体上で座標を変換します。楕円体高の範囲は−10〜100 kmです。","고정된 WGS84 기준 타원체에서 좌표를 변환합니다. 타원체 높이 범위는 −10~100 km입니다.","在固定的 WGS84 参考椭球上转换坐标。椭球高范围为 −10 至 100 km。","在固定的 WGS84 參考橢球上轉換座標。橢球高範圍為 −10 至 100 km。"],
  "sphere": ["Convert coordinates on a sphere with Earth’s mean radius. Height in the radial direction ranges from −10 to 100 km.","地球の平均半径をもつ球で座標を変換します。半径方向の高さは−10〜100 kmです。","지구의 평균 반지름을 쓰는 구에서 좌표를 변환합니다. 반지름 방향 높이는 −10~100 km입니다.","用地球平均半径构成的球体转换坐标。径向高度范围为 −10 至 100 km。","以地球平均半徑構成的球體轉換座標。徑向高度範圍為 −10 至 100 km。"],
  "earth-spin": ["Find the rotation angle from the time when the model’s axes align. This uses simulated time and uniform rotation, with no conversion to clock time.","モデルの座標軸がそろった時点からの回転角を求めます。一定の速さで回る理想化モデルで、実際の時刻への換算は行いません。","모델의 좌표축이 일치한 시점부터의 회전각을 구합니다. 일정하게 회전하는 이상화된 모델이며 실제 시각으로 환산하지 않습니다.","计算从模型坐标轴对齐时起的转角。模型使用模拟时间和匀速自转，不换算为实际时刻。","計算從模型座標軸對齊時起的轉角。模型使用模擬時間與等速自轉，不換算成實際時刻。"],
  "virtual-vacuum": ["Set the radius and surface gravity of a fictional world with no atmosphere. The model checks the values you enter.","大気のない仮想天体の半径と表面の重力加速度を設定します。入力値が条件に合うか確認できます。","대기가 없는 가상 천체의 반지름과 표면 중력 가속도를 설정하고 입력값을 확인합니다.","设置没有大气的虚拟天体的半径和表面重力加速度，并检查输入值。","設定沒有大氣的虛擬天體的半徑和表面重力加速度，並檢查輸入值。"],
  "virtual-gas": ["Enter discrete gas layers for a fictional world. The model checks height order and consistency with the ideal gas law.","仮想天体の気体を、高さごとの値で設定します。高さの順序と理想気体の状態方程式に合うかを確認します。","가상 천체의 기체를 높이별 값으로 설정합니다. 높이 순서와 이상기체 법칙에 맞는지 확인합니다.","按高度设置虚拟天体的气体数据。模型检查高度顺序及数据是否符合理想气体定律。","依高度設定虛擬天體的氣體資料。模型會檢查高度順序，以及數值是否符合理想氣體定律。"],
} satisfies Record<keyof typeof experimentNames, Translation>;

export const fieldDefinitions: Readonly<Record<string, Translation>> = {
  "mass": ["The amount of matter used by this model, in kilograms.","このモデルで使う質量です。単位はキログラムです。","이 모델에서 사용하는 질량입니다. 단위는 kg입니다.","此模型使用的质量，单位为千克。","這個模型使用的質量，單位為公斤。"],
  "education.two-body-gravity.mass": ["The mass of each of the two objects.","二つの物体それぞれの質量です。","두 물체 각각의 질량입니다.","两个物体各自的质量。","兩個物體各自的質量。"],
  "force": ["The steady component of force along the fixed X axis.","固定されたX軸方向に加わる一定の力です。","고정된 X축 방향으로 작용하는 일정한 힘입니다.","沿固定 X 轴方向的恒定分力。","沿固定 X 軸方向的固定分力。"],
  "damping-time": ["The time for the speed to fall to about 37% of its starting value under linear resistance.","線形の抵抗により、速さが最初の約37%になるまでの時間です。","선형 저항으로 속력이 처음의 약 37%까지 줄어드는 데 걸리는 시간입니다.","在线性阻力作用下，速率降至初始值约 37% 所需的时间。","在線性阻力下，速率降到初始值約 37% 所需的時間。"],
  "min-separation": ["The closest allowed distance between the centers of the two objects.","二つの物体の中心が近づける最小距離です。","두 물체의 중심 사이에 허용되는 최소 거리입니다.","两个物体中心之间允许的最小距离。","兩個物體中心之間允許的最小距離。"],
  "spin-z": ["Starting angular velocity about the principal Z axis. Its sign gives the direction of rotation.","主軸Zまわりの初期角速度です。正負で回転の向きが決まります。","주축 Z에 대한 초기 각속도입니다. 부호가 회전 방향을 나타냅니다.","绕主 Z 轴的初始角速度，正负号表示转动方向。","繞主 Z 軸的初始角速度，正負號表示轉動方向。"],
  "geometric-altitude": ["Height measured as a distance from the standard sea-level reference surface.","基準となる海面から距離として測った高さです。","표준 해수면 기준면에서 거리로 잰 높이입니다.","从标准海平面基准面量起的距离高度。","從標準海平面基準面量起的距離高度。"],
  "geopotential-altitude": ["Height based on gravitational potential energy per unit mass divided by standard gravity.","単位質量あたりの重力位置エネルギーを標準重力加速度で割った高さです。","단위 질량당 중력 위치에너지를 표준 중력 가속도로 나눈 높이입니다.","将单位质量的重力势能除以标准重力加速度得到的高度。","以單位質量的重力位能除以標準重力加速度得到的高度。"],
  "latitude": ["Angle north or south of the equator on the selected reference surface.","選んだ基準面上で、赤道から北または南へ測った角度です。","선택한 기준면에서 적도로부터 북쪽이나 남쪽으로 잰 각도입니다.","在所选参考面上，相对于赤道向北或向南的角度。","在所選參考面上，自赤道向北或向南量出的角度。"],
  "longitude": ["Angle east or west of the prime meridian.","本初子午線から東または西へ測った角度です。","본초 자오선에서 동쪽이나 서쪽으로 잰 각도입니다.","相对于本初子午线向东或向西的角度。","自本初子午線向東或向西量出的角度。"],
  "height": ["Height above the selected reference surface, measured from the ellipsoid or along the radius.","選んだ基準面からの高さです。楕円体高または半径方向の高さを使います。","선택한 기준면에서 잰 높이입니다. 타원체 높이 또는 반지름 방향 높이를 사용합니다.","距所选参考面的高度，采用椭球高或径向高度。","距所選參考面的高度，以橢球高或徑向高度表示。"],
  "spin-time": ["Simulation time elapsed since the two model frames were aligned.","二つのモデル座標系がそろってからのシミュレーション時間です。","모델의 두 좌표계가 일치한 뒤 흐른 실험 시간입니다.","模型的两个坐标系对齐后经过的模拟时间。","模型的兩個座標系對齊後所經過的模擬時間。"],
  "radius": ["The reference radius of this fictional world.","仮想天体の基準半径です。","가상 천체의 기준 반지름입니다.","虚拟天体的参考半径。","虛擬天體的參考半徑。"],
  "surface-gravity": ["The chosen gravitational acceleration at this fictional world’s surface.","仮想天体の表面に設定する重力加速度です。","가상 천체 표면에 설정하는 중력 가속도입니다.","为虚拟天体表面设置的重力加速度。","在虛擬天體表面設定的重力加速度。"],
  "gas-constant": ["A gas property equal to pressure divided by the product of mass density and absolute temperature (R = p/(ρT)).","気体ごとの定数です。圧力を質量密度と絶対温度の積で割った値です（R = p/(ρT)）。","기압을 질량 밀도와 절대온도의 곱으로 나눈 기체 고유의 값입니다(R = p/(ρT)).","气体的特性参数，等于气压除以密度和绝对温度的乘积（R = p/(ρT)）。","氣體的特性參數，等於氣壓除以密度與絕對溫度的乘積（R = p/(ρT)）。"],
  "row-height": ["The height at which these gas values apply.","この気体の値を設定する高さです。","이 기체 값이 적용되는 높이입니다.","这组气体数据适用的高度。","這組氣體資料適用的高度。"],
  "row-temperature": ["The temperature at this height, measured from absolute zero in the calculation.","この高さでの温度です。計算では絶対零度を起点にします。","이 높이에서의 온도입니다. 계산은 절대영도를 기준으로 합니다.","这个高度的温度。计算时以绝对零度为起点。","這個高度的溫度。計算時以絕對零度為起點。"],
  "row-pressure": ["The gas pressure at this height.","この高さでの気圧です。","이 높이에서의 기압입니다.","这个高度的气压。","這個高度的氣壓。"],
  "row-density": ["The mass of gas per unit volume at this height.","この高さでの、気体の体積あたりの質量です。","이 높이에서 기체의 단위 부피당 질량입니다.","这个高度的气体单位体积的质量。","這個高度的氣體每單位體積的質量。"],
};

export function experimentText(locale: Locale, profile: keyof typeof experimentNames): string {
  return translate(locale, experimentNames[profile]);
}

export const experimentHints = {
  "constant-force": ["See where an object moves when a steady force pushes it.","一定の力で押された物体がどこへ動くかを見ます。","일정한 힘을 받은 물체가 어디로 움직이는지 살펴봅니다.","观察物体受到恒力后移到哪里。","觀察物體受到固定的力後會移動到哪裡。"],
  "linear-damping": ["See how an object slows down when it meets resistance.","抵抗を受けると物体の速さがどう変わるかを見ます。","저항을 받는 물체의 속력이 어떻게 줄어드는지 살펴봅니다.","观察物体受到阻力时如何减速。","觀察物體受到阻力時如何減速。"],
  "free-rotor": ["See how an object turns while its center stays in place.","物体の中心を固定したまま、向きがどう変わるかを見ます。","물체의 중심은 제자리에 있고, 방향은 어떻게 바뀌는지 살펴봅니다.","观察物体中心保持不动时，朝向如何变化。","觀察物體中心保持原位時，朝向如何改變。"],
  "gravity-pair": ["Compare the positions of two objects that pull on each other.","互いに引き合う二つの物体の位置を比べます。","서로 끌어당기는 두 물체의 위치를 비교합니다.","比较两个相互吸引的物体的位置。","比較兩個彼此吸引的物體的位置。"],
  "circular-orbit": ["See where the two objects are after one full orbit.","一周したあと、二つの物体がどこにいるかを見ます。","두 물체가 한 바퀴를 돈 뒤 어디에 있는지 살펴봅니다.","看看两物体绕行一周后的位置。","看看兩個物體繞行一圈後的位置。"],
  "elliptic-orbit": ["Compare the positions and speeds of two objects in an elliptical orbit.","楕円軌道を回る二つの物体の位置と速さを比べます。","타원 궤도를 도는 두 물체의 위치와 속력을 비교합니다.","比较椭圆轨道上两个物体的位置和速率。","比較橢圓軌道上兩個物體的位置和速率。"],
} satisfies Partial<Record<keyof typeof experimentNames, Translation>>;
