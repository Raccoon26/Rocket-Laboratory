import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { isLocale } from "@rocket-laboratory/i18n/locale";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import type { offlineMessages } from "@rocket-laboratory/i18n/offline";
import { firstLocale } from "./site-locale";
import { migrateLegacyAddress } from "./local-address";
import { currentOfflineController, offlineRequest, offlineSupported, setupOfflineClient } from "./offline-client";
import type { OfflineCommand, OfflineIndex, OfflineIssue } from "./offline-client";
import "./site-shell.css";

const issues: Readonly<Record<OfflineIssue, keyof typeof offlineMessages>> = {
  manifest: "offlineManifest", missing: "offlineMissing", mime: "offlineMime", integrity: "offlineIntegrity",
  versions: "offlineVersions", busy: "offlineBusy", storage: "offlineStorage", quota: "offlineQuota",
  cancelled: "offlineCancelled", connection: "offlineConnection", unsupported: "offlineUnsupported",
};
type InstallPrompt = Event & { prompt(): Promise<unknown> };
const base = import.meta.env.BASE_URL;

function SiteShell() {
  const [locale, setLocale] = useState(firstLocale);
  const text = offlineText(locale);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState<OfflineIndex | null>(null);
  const [task, setTask] = useState<OfflineCommand | null>(null);
  const [error, setError] = useState<OfflineIssue | null>(null);
  const [progress, setProgress] = useState<readonly [number, number] | null>(null);
  const [switched, setSwitched] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(() => matchMedia("(display-mode: standalone)").matches);
  const showSettings = offlineSupported();
  const size = (bytes: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(bytes / 2 ** 20) + " MiB";

  useEffect(() => {
    const change = () => {
      const lang = document.documentElement.lang;
      if (isLocale(lang)) setLocale(lang);
    };
    const observer = new MutationObserver(change);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    change();
    const install = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", install);
    window.addEventListener("appinstalled", done);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeinstallprompt", install);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  useEffect(() => {
    if (!open || !currentOfflineController()) return;
    let current = true;
    setTask("status");
    void offlineRequest("status").then(value => {
      if (current) setIndex(value);
    }, error => { if (current) setError(issue(error)); }).finally(() => { if (current) setTask(null); });
    return () => { current = false; };
  }, [open]);

  function issue(error: unknown): OfflineIssue {
    const reason = error instanceof Error ? error.message : "connection";
    return Object.hasOwn(issues, reason) ? reason as OfflineIssue : "connection";
  }

  async function run(kind: OfflineCommand) {
    if (kind === "cancel") {
      try { await offlineRequest("cancel"); }
      catch (error) { setError(issue(error)); }
      return;
    }
    setTask(kind);
    setError(null);
    setProgress(null);
    try {
      let result = await offlineRequest(kind, (done, total) => setProgress([done, total]));
      if (kind === "prepare" || kind === "activate" || kind === "rollback") result = await offlineRequest("attach");
      setIndex(result);
      if (kind === "activate" || kind === "rollback") setSwitched(true);
    } catch (error) { setError(issue(error)); }
    finally { setTask(null); }
  }

  return <>
    <a href="#rl-content" className="site-skip" onClick={event => {
      const target = document.querySelector<HTMLElement>("main:not([hidden])");
      if (!target) return;
      event.preventDefault();
      target.tabIndex = -1;
      target.focus();
      target.scrollIntoView({ block: "start" });
    }}>{text("skip")}</a>
    <aside className="site-tools">
      {!location.pathname.endsWith("/science-library.html") && <a href={base + "science-library.html"}>{text("library")}</a>}
      <details onToggle={event => {
        const next = event.currentTarget.open;
        if (next || !task) setOpen(next);
        else event.currentTarget.open = true;
      }}>
        <summary>{text("settings")}</summary>
        <section className="offline-tools" aria-label={text("settings")} data-offline-state={!showSettings ? "unsupported" :
          task === "prepare" ? "preparing" : index?.healthy ? "ready" : index?.active ? "incomplete" : "idle"}
          data-offline-active={index?.active?.version} data-offline-staged={index?.staged?.version}>
          {!showSettings ? <p>{text("offlineUnsupported")}</p> : <>
            <p role="status">{text(task === "prepare" ? "offlineDownload" : task === "status" ? "offlineChecking" :
              switched ? "offlineSwitched" : index?.healthy ? "offlineReady" : index?.active ? "offlineMissing" : "offlineIdle")}</p>
            {index?.staged && <p>{text("offlineStaged")}</p>}
            {progress && task === "prepare" && <progress aria-label={text("offlineDownload")} value={progress[0]} max={progress[1]} />}
            {index?.active && <dl>
              {([[index.active, "offlineCurrent"], [index.previous, "offlinePrevious"], [index.staged, "offlinePending"]] as const)
                .map(([release, label]) => release && <div key={label}><dt>{text(label)}</dt>
                  <dd>{release.version.slice(0, 12)} · {size(release.bytes)}</dd></div>)}
            </dl>}
            <div className="offline-buttons">
              <button type="button" disabled={!!task} onClick={() => void run("prepare")}>
                {text(index?.healthy ? "offlineCheck" : index?.active || error ? "offlineRetry" : "offlinePrepare")}</button>
              {task === "prepare" && <button type="button" onClick={() => void run("cancel")}>{text("offlineCancel")}</button>}
              {index?.staged && <button type="button" disabled={!!task} onClick={() => void run("activate")}>{text("offlineUpdate")}</button>}
              {index?.previous && <button type="button" disabled={!!task} onClick={() => void run("rollback")}>{text("offlineRollback")}</button>}
              {index?.active && <button type="button" disabled={!!task} onClick={() => void run("clean")}>{text("offlineClean")}</button>}
              {switched && <a href={location.href} target="_blank" rel="noopener noreferrer">{text("offlineOpen")}</a>}
            </div>
            {error && <p role={error === "cancelled" ? "status" : "alert"}>{text(issues[error])}</p>}
            {index?.healthy && <p>{text("offlineLanguage")} {text("offlineOptional")}</p>}
            <p>{text("offlineBackup")}</p>
          </>}
          {prompt ? <button type="button" onClick={() => {
            const request = prompt;
            setPrompt(null);
            void request.prompt().catch(() => {});
          }}>{text("offlineInstall")}</button> : <p>{text(installed ? "offlineInstalled" : "offlineInstallHelp")}</p>}
        </section>
      </details>
    </aside>
  </>;
}

migrateLegacyAddress();
setupOfflineClient();
createRoot(document.getElementById("site-shell")!).render(<SiteShell />);
