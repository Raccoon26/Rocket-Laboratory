import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import type { Layer, Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { CanvasFailure, CanvasRenderer } from "@rocket-laboratory/render-2d";
import { educationFrame, experimentError, experiments, renderSnapshot, runExperiment } from "./render-experiment";
import type { Experiment } from "./render-experiment";
import "./render-check.css";

const views = { side: "측면도", front: "정면도", top: "상면도" } as const;
const qualities = { low: "Low", standard: "Standard", high: "High" } as const;
const failureMessages = {
  initialization: "Canvas 2D를 초기화할 수 없습니다.",
  drawing: "Canvas 2D에 그리는 중 오류가 발생했습니다.",
  "context-lost": "Canvas 2D 연결이 끊어졌습니다.",
  load: "렌더러 모듈을 불러올 수 없습니다.",
};
type RenderStatus = "loading" | "ready" | CanvasFailure | "load";
const initialSettings: RenderSettings = { view: "top", quality: "standard", theme: "dark", hiddenLayers: [] };
const nudge = 40;

function ResultData({ result }: { result: Snapshot | null }) {
  if (!result) return <p>실험을 실행하면 과학 상태가 표시됩니다.</p>;
  const { science, education } = result;
  const rows = renderSnapshot(result).states;
  return <>
    <dl className="facts">
      <dt>모델</dt><dd>{education?.modelId} v{education?.modelVersion}</dd>
      <dt>검증 상태</dt><dd>{science.verification}</dd>
      <dt>좌표계</dt><dd>{science.frameId}</dd>
      <dt>물리 시간</dt><dd>{science.time.seconds} s</dd>
      <dt>승인 스텝</dt><dd>{result.accepted}</dd>
      <dt>미분 평가</dt><dd>{result.rhs}</dd>
    </dl>
    {rows.map(body => <dl className="facts object-data" key={body.bodyId ?? body.stateId}>
      <dt>객체</dt><dd>{body.bodyId ?? body.stateId}</dd>
      <dt>위치 (X, Y, Z)</dt><dd>{body.position.join(", ")} {body.units.position}</dd>
      <dt>속도 (X, Y, Z)</dt><dd>{body.velocity.join(", ")} {body.units.velocity}</dd>
      {body.rotation && <><dt>자세 (w, x, y, z)</dt><dd>{body.rotation.orientation.join(", ")}</dd></>}
    </dl>)}
  </>;
}

function RenderReview() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CanvasRenderer | null>(null);
  const experiment = useRef<AbortController | null>(null);
  const scene = useRef<{ id: string | null; latest: Snapshot | null; done: boolean } | null>(null);
  const [selected, select] = useState<Experiment>("circular-orbit");
  const [settings, setSettings] = useState(initialSettings);
  const [renderStatus, setRenderStatus] = useState<RenderStatus>("loading");
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("실험 대기");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Snapshot | null>(null);
  const [revision, renew] = useState(0);
  const currentSettings = useRef(settings);

  useEffect(() => {
    currentSettings.current = settings;
    renderer.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let alive = true;
    function release() {
      alive = false;
      renderer.current?.dispose();
      renderer.current = null;
      experiment.current?.abort();
      experiment.current = null;
    }
    function hide() {
      release();
      if (scene.current && !scene.current.done) {
        scene.current.done = true;
        setResult(scene.current.latest);
        setStatus("실험 중단");
      }
      setRunning(false);
    }
    function show(event: PageTransitionEvent) {
      if (event.persisted) {
        setRenderStatus("loading");
        renew(value => value + 1);
      }
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    void import("@rocket-laboratory/render-2d").then(({ CanvasRenderer }) => {
      if (!alive) return;
      const instance = new CanvasRenderer(element, failure => {
        renderer.current = null;
        setRenderStatus(failure);
      });
      instance.setSettings(currentSettings.current);
      if (!instance.initialize()) return;
      renderer.current = instance;
      const active = scene.current;
      if (active?.id) {
        instance.begin(active.id, educationFrame);
        if (active.latest) instance.receive(renderSnapshot(active.latest));
        if (active.done) instance.finish();
      }
      setRenderStatus("ready");
    }).catch(() => { if (alive) setRenderStatus("load"); });
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      release();
    };
  }, [revision]);

  async function execute() {
    if (experiment.current) return;
    const lifecycle = new AbortController();
    const active = { id: null as string | null, latest: null as Snapshot | null, done: false };
    experiment.current = lifecycle;
    scene.current = active;
    renderer.current?.reset();
    setRunning(true);
    setResult(null);
    setError("");
    setStatus(experiments[selected] + " 실행 중");
    try {
      const { terminal } = await runExperiment(selected, lifecycle.signal, id => {
        active.id = id;
        renderer.current?.begin(id, educationFrame);
      }, value => {
        if (active.id !== value.science.runId || lifecycle.signal.aborted) return;
        active.latest = value;
        renderer.current?.receive(renderSnapshot(value));
      });
      setResult(terminal.last);
      setStatus(experiments[selected] + (terminal.state === "COMPLETED" ? " 완료" : " 종료"));
      if (terminal.error) setError(terminal.error.kind + " · " + terminal.error.fault.code);
    } catch (failure) {
      if (!lifecycle.signal.aborted) {
        setResult(active.latest);
        setStatus("실험 종료");
        setError(experimentError(failure));
      }
    } finally {
      if (experiment.current === lifecycle) {
        experiment.current = null;
        active.done = true;
        renderer.current?.finish();
        setRunning(false);
      }
    }
  }

  function toggleLayer(layer: Layer, show: boolean) {
    setSettings(value => ({ ...value, hiddenLayers: show ? value.hiddenLayers.filter(item => item !== layer)
      : [...value.hiddenLayers, layer] }));
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const target = renderer.current;
    if (!target || event.altKey || event.ctrlKey || event.metaKey || event.target !== event.currentTarget) return;
    switch (event.key) {
      case "ArrowLeft": target.pan(-nudge, 0); break;
      case "ArrowRight": target.pan(nudge, 0); break;
      case "ArrowUp": target.pan(0, -nudge); break;
      case "ArrowDown": target.pan(0, nudge); break;
      case "+": case "=": target.zoom(1.25); break;
      case "-": target.zoom(0.8); break;
      case "Home": target.restoreView(); break;
      default: return;
    }
    event.preventDefault();
  }

  const ready = renderStatus === "ready";
  return <main className="review" data-theme={settings.theme}>
    <header className="page-header">
      <div><a href="./">Rocket Laboratory</a><h1>2D 렌더링 검토</h1></div>
      <label>테마<select value={settings.theme}
        onChange={event => setSettings({ ...settings, theme: event.target.value as RenderSettings["theme"] })}>
        <option value="dark">다크</option><option value="light">라이트</option>
      </select></label>
    </header>
    <div className="workspace">
      <section className="viewport-panel" aria-label="2D 관측">
        <div className="view-toolbar">
          <label>관찰 시점<select value={settings.view} disabled={!ready}
            onChange={event => setSettings({ ...settings, view: event.target.value as View })}>
            {Object.entries(views).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <div className="zoom-controls" role="group" aria-label="보기 조작">
            <button disabled={!ready} onClick={() => renderer.current?.zoom(1.25)}>확대</button>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(0.8)}>축소</button>
            <button disabled={!ready} onClick={() => renderer.current?.restoreView()}>보기 복원</button>
            <button disabled={!ready || !result} onClick={() => renderer.current?.center()}>객체 중심</button>
          </div>
        </div>
        <div className="viewport" role="region" aria-label="관측 뷰포트" aria-describedby="view-help"
          tabIndex={ready ? 0 : undefined} onKeyDown={keyboard}>
          <canvas ref={canvas} aria-hidden="true" hidden={!ready && renderStatus !== "loading"} />
          {!ready && <p className="viewport-message" role="status">{renderStatus === "loading"
            ? "시각화 불러오는 중" : failureMessages[renderStatus]}</p>}
        </div>
        <p id="view-help" className="help">드래그 또는 방향키로 이동합니다. +/−로 확대·축소하고 Home으로 보기를 복원합니다.</p>
      </section>
      <aside className="inspector" aria-label="렌더링 및 실험 설정">
        <section>
          <h2>교육 실험</h2>
          <div className="experiment-controls">
            <label>교육 예제<select value={selected} disabled={running} onChange={event => select(event.target.value as Experiment)}>
              {Object.entries(experiments).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button className="primary" onClick={() => void execute()} disabled={running}>실험 실행</button>
          </div>
          <p role="status">{status}</p>
          {error && <p role="alert">{error}</p>}
        </section>
        <section aria-label="과학 상태">
          <h2>과학 상태</h2>
          <ResultData result={result} />
        </section>
        <details>
          <summary>그래픽 설정</summary>
          <p className="help">렌더러 {ready ? "준비 완료" : "미사용"}</p>
          <label>그래픽 품질<select value={settings.quality} disabled={!ready}
            onChange={event => setSettings({ ...settings, quality: event.target.value as Quality })}>
            {Object.entries(qualities).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label className="check"><input type="checkbox" checked={!settings.hiddenLayers.includes("grid")} disabled={!ready}
            onChange={event => toggleLayer("grid", event.target.checked)} />그리드 표시</label>
          <label className="check"><input type="checkbox" checked={!settings.hiddenLayers.includes("axes")} disabled={!ready}
            onChange={event => toggleLayer("axes", event.target.checked)} />좌표축 표시</label>
        </details>
      </aside>
    </div>
  </main>;
}

createRoot(document.getElementById("render-review")!).render(<RenderReview />);
