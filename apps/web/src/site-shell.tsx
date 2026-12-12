import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { isLocale } from "@rocket-laboratory/i18n/locale";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import { productText } from "@rocket-laboratory/i18n/product";
import { projectText } from "@rocket-laboratory/i18n/project";
import { productName } from "@rocket-laboratory/i18n/ui";
import type { offlineMessages } from "@rocket-laboratory/i18n/offline";
import { firstLocale, saveLocale } from "./site-locale";
import { LanguageSelect } from "./site-language";
import { useProductCompact } from "./product-inspector";
import { migrateLegacyAddress } from "./local-address";
import { currentOfflineController, offlineRequest, offlineSupported, setupOfflineClient } from "./offline-client";
import type { OfflineCommand, OfflineIndex, OfflineIssue } from "./offline-client";
import { productHref, useProductProject, useProductScreen, useWorkspaceHeader } from "./product-screen";
import { ProductIcon, ProductNavigation } from "./product-navigation";
import { setProductTheme, useProductTheme } from "./product-theme";
import "./site-shell.css";
import "./product.css";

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
  const product = productText(locale);
  const screen = useProductScreen();
  const preferences = useWorkspaceHeader();
  const compact = useProductCompact();
  const activeProject = useProductProject();
  const theme = useProductTheme();
  const [connected, setConnected] = useState(() => navigator.onLine);
  const [open, setOpen] = useState(screen === "settings");
  const [settingsTarget, setSettingsTarget] = useState<HTMLElement | null>(null);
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
    document.documentElement.dataset.productTheme = theme;
  }, [theme]);
  useEffect(() => {
    if (screen) document.documentElement.dataset.productScreen = screen;
    if (screen !== "settings") { setSettingsTarget(null); return; }
    setOpen(true);
    const find = () => {
      const target = document.getElementById("product-settings-offline");
      if (target) {
        setSettingsTarget(target);
        observer.disconnect();
      }
    };
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    find();
    return () => observer.disconnect();
  }, [screen]);
  useEffect(() => {
    const report = () => setConnected(navigator.onLine);
    window.addEventListener("online", report);
    window.addEventListener("offline", report);
    return () => {
      window.removeEventListener("online", report);
      window.removeEventListener("offline", report);
    };
  }, []);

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

  const offlinePanel = (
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
  );
  const offlineDetails = <details open={open} onToggle={event => {
    const next = event.currentTarget.open;
    if (next || !task) setOpen(next);
    else event.currentTarget.open = true;
  }}>
    <summary>{text("settings")}</summary>
    {!settingsTarget && offlinePanel}
  </details>;
  const compactWorkspace = preferences && compact;
  return <>
    {settingsTarget && createPortal(offlinePanel, settingsTarget)}
    <a href="#rl-content" className="site-skip" onClick={event => {
      const target = document.querySelector<HTMLElement>("main:not([hidden])");
      if (!target) return;
      event.preventDefault();
      target.tabIndex = -1;
      target.focus();
      target.scrollIntoView({ block: "start" });
    }}>{text("skip")}</a>
    <aside className="site-tools" data-compact-workspace={compactWorkspace || undefined}>
      {screen && (preferences ? <a href={productHref("home")} className="product-brand"><ProductIcon name="vehicle" /><span>{productName}</span></a>
        : <span className="product-brand"><ProductIcon name="vehicle" /><span>{productName}</span></span>)}
      {!location.pathname.endsWith("/science-library.html") && <a href={base + "science-library.html"}>{text("library")}</a>}
      {!compactWorkspace && offlineDetails}
      {screen && <>
        {activeProject && <span className="product-project" aria-live="polite" title={activeProject.name}><strong>{activeProject.name}</strong>
          <small>{projectText(locale)(activeProject.status)}</small></span>}
        <span className="product-connection" data-connected={connected}>{product(connected ? "online" : "offline")}</span>
        <button type="button" className="product-theme-toggle" aria-pressed={theme === "light"}
          onClick={() => setProductTheme(theme === "dark" ? "light" : "dark")} aria-label={product("themeToggle")}>
          <span aria-hidden="true">{theme === "dark" ? "☾" : "☀"}</span><span className="product-theme-caption">{product("themeToggle")}</span>
        </button>
        {preferences && !compact && <LanguageSelect locale={locale} choose={saveLocale} className="product-header-language" />}
      </>}
    </aside>
    {screen && <ProductNavigation screen={screen} locale={locale} preferences={preferences} tools={compactWorkspace && !settingsTarget && offlineDetails} />}
  </>;
}

migrateLegacyAddress();
setupOfflineClient();
createRoot(document.getElementById("site-shell")!).render(<SiteShell />);
