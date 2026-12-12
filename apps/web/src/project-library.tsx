import { useEffect, useId, useRef, useState } from "react";
import { exportFlight, exportProject, importFlight, importProject, newProject, storageLimits, wireBytes } from "@rocket-laboratory/contracts/project";
import type { ProjectImage } from "@rocket-laboratory/contracts/project";
import { projectText } from "@rocket-laboratory/i18n/project";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { launchText } from "@rocket-laboratory/i18n/launch";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { loadAnalysisRecord, useAnalysisRecords } from "./analysis-session";
import { useProject } from "./project-context";
import { readLocalImage, verifyLocalImages } from "./project-images";
import { openProject, requestPersistence, storageInfo } from "./project-store";
import type { ProjectEntry } from "./project-store";
import { ProjectBoard } from "./project-board";
import { productHref } from "./product-screen";
import "./project-library.css";

type Notice = "fileError" | "imported" | "imageError" | "imageReady" | "experimentExists" | "persisted" | "denied";
type Prompt = { message: "confirmSwitch" | "confirmDelete"; name: string; run: () => Promise<void> };
async function textFile(file: File, cap: number) {
  if (file.size > cap || file.size === 0) throw new RangeError("file.bytes");
  return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
}
const projectHref = (path: string, project: string | undefined) => path + (project ? "?project=" + encodeURIComponent(project) : "");

function Confirmation({ value, close, locale }: { value: Prompt; close: () => void; locale: Locale }) {
  const text = projectText(locale);
  const modal = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const previous = document.activeElement;
    modal.current?.showModal();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, []);
  return <dialog ref={modal} aria-labelledby={label} onCancel={event => { event.preventDefault(); close(); }}>
    <p id={label}>{text(value.message)} {value.name}</p>
    <div className="project-controls">
      <button type="button" autoFocus onClick={close}>{text("cancel")}</button>
      <button type="button" onClick={() => { close(); void value.run(); }}>
        {text(value.message === "confirmDelete" ? "delete" : "continue")}
      </button>
    </div>
  </dialog>;
}

import { holdOfflineActivity } from "./offline-activity";

export function ProjectLibrary({ locale, onLogo, board = false }: { locale: Locale; onLogo?: (asset: ProjectImage) => boolean; board?: boolean }) {
  const project = useProject();
  const text = projectText(locale), ui = uiText(locale);
  const records = useAnalysisRecords();
  const open = project?.libraryOpen ?? false;
  const [name, setName] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("latest");
  const [recordId, setRecordId] = useState("");
  const [notice, showNotice] = useState<Notice | null>(null);
  const [prompt, confirm] = useState<Prompt | null>(null);
  const [stats, setStats] = useState<StorageEstimate | null>(null);
  const [processing, setProcessing] = useState(false);
  const urls = useRef(new Map<string, number>());
  const headingId = useId();
  const entry = project?.selected?.entry;
  const status = project?.status;
  const refresh = project?.refresh;
  useEffect(() => {
    if (open) { void refresh?.(); void storageInfo().then(setStats); }
  }, [open, refresh]);
  useEffect(() => { if (open && status === "saved") void storageInfo().then(setStats); }, [open, status]);
  useEffect(() => {
    const downloads = urls.current;
    return () => {
      for (const [url, id] of downloads) { clearTimeout(id); URL.revokeObjectURL(url); }
      downloads.clear();
    };
  }, []);
  if (!project) return null;

  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const bytes = (count?: number) => count === undefined ? text("unavailable") : number.format(count) + " B";
  const currentName = name ?? project.selected?.project.meta.name ?? "";
  const title = currentName.trim();
  const busy = processing || status === "saving" || status === "loading";
  const rows = project.rows.filter(item => item.meta.name.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)))
    .toSorted((a, b) => sort === "latest" ? b.meta.updatedAt - a.meta.updatedAt : a.meta.name.localeCompare(b.meta.name, locale));
  const ended = records.runs.filter(run => run.terminal || run.interrupted);
  const chosen = ended.find(run => run.id === recordId) ?? ended.at(-1);
  const safe = (action: () => Promise<void>) => {
    if (project.draftBlocked || busy) return;
    if (project.unsaved) confirm({ message: "confirmSwitch", name: entry?.meta.name ?? "", run: action });
    else void action();
  };
  const fileTask = async (task: () => Promise<void>, error: Notice = "fileError") => {
    const endActivity = holdOfflineActivity();
    setProcessing(true);
    showNotice(null);
    try { await task(); }
    catch { showNotice(error); }
    finally { endActivity(); setProcessing(false); }
  };
  const download = (content: string, extension: string, fileTitle = title) => {
    const url = URL.createObjectURL(new Blob([content], { type: "application/octet-stream" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = (fileTitle.replace(/[^\p{L}\p{N} _-]/gu, "_") || "rocket-laboratory") + extension;
    anchor.click();
    const timer = window.setTimeout(() => { URL.revokeObjectURL(url); urls.current.delete(url); }, 1500);
    urls.current.set(url, timer);
  };
  const changed = async (file: File, kind: "project" | "flight" | "image") => fileTask(async () => {
    if (kind === "project") {
      const value = await importProject(await textFile(file, storageLimits.file));
      await verifyLocalImages(value.data.assets);
      await project.restore(value);
    } else if (kind === "flight") {
      const value = await importFlight(await textFile(file, storageLimits.flight));
      showNotice(loadAnalysisRecord(value) ? "imported" : "experimentExists");
    } else {
      const value = await readLocalImage(file);
      if (!onLogo?.(value)) throw new Error("image.limit");
      showNotice("imageReady");
    }
  }, kind === "image" ? "imageError" : "fileError");

  if (board) {
    const backupProject = async (row: ProjectEntry) => project.selected?.entry?.id === row.id && project.selected
      ? { ...project.selected.project, data: project.read() } : (await openProject(row.id)).project;
    const requestRemoval = (row: ProjectEntry) => confirm({ message: "confirmDelete", name: row.meta.name, run: () => project.erase(row) });
    return <>
      <ProjectBoard locale={locale} rows={project.rows} activeId={entry?.id} busy={busy} draftBlocked={project.draftBlocked} state={status} stats={stats}
        actions={{
          create: name => safe(() => project.create(name, "blank")),
          importBackup: file => safe(() => changed(file, "project")),
          open: row => safe(() => project.choose(row.id)),
          duplicate: row => safe(() => row.id === entry?.id ? project.duplicate(row.meta.name)
            : fileTask(async () => project.restore(await backupProject(row)))),
          download: row => void fileTask(async () => download(await exportProject(await backupProject(row)), ".rlproject", row.meta.name)),
          remove: requestRemoval,
        }}
        status={<>
          <p role="status" data-project-message>{text(status ?? "none")}{project.selected && <> · {project.selected.project.meta.name}</>}</p>
          {status === "conflict" && <p>{text("readOnly")}</p>}
          {project.draftBlocked && <p>{text("draft")}</p>}
          {notice && <p role={notice.endsWith("Error") ? "alert" : "status"}>{text(notice)}</p>}
        </>}
        tools={<div className="project-controls">
          <label>{text("name")}<input maxLength={80} value={currentName} onChange={event => setName(event.currentTarget.value)} /></label>
          {entry ? <>
            <button type="button" disabled={busy || status === "conflict"} onClick={() => void project.save()}>
              {text(status === "quota" || status === "failed" ? "retry" : "save")}</button>
            <button type="button" disabled={!title || busy || status === "conflict"} onClick={() => void project.save(title)}>{text("rename")}</button>
          </> : <button type="button" disabled={!title || busy || project.draftBlocked} onClick={() => void project.create(title, "workspace")}>
            {text("saveWorkspace")}</button>}
          {status === "saving" && <button type="button" onClick={project.cancelSave}>{text("cancelSave")}</button>}
          {chosen && <>
            <label>{text("exportFlight")}<select value={chosen.id} onChange={event => setRecordId(event.currentTarget.value)}>
              {ended.map(run => <option key={run.id} value={run.id}>{run.input.modelId} · {run.id.slice(-8)}</option>)}
            </select></label>
            <button disabled={busy} type="button" onClick={() => void fileTask(async () => download(await exportFlight(chosen), ".rlflight"))}>
              {text("exportFlight")}</button>
          </>}
          <label>{text("importFlight")}<input type="file" accept=".rlflight" disabled={busy} onChange={event => {
            const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void changed(file, "flight");
          }} /></label>
          <button type="button" onClick={() => void requestPersistence().then(ok => showNotice(ok ? "persisted" : "denied"))}>{text("persistence")}</button>
          <nav className="project-controls" aria-label={text("library")}>
            <a href={productHref("vehicle", entry?.id)}>{ui("vehicleTitle")}</a>
            <a href={productHref("control", entry?.id)}>{launchText(locale)("open")}</a>
            <a href={productHref("experiment", entry?.id)}>{ui("renderTitle")}</a>
          </nav>
        </div>} />
      {prompt && <Confirmation value={prompt} close={() => confirm(null)} locale={locale} />}
    </>;
  }

  const active = open;
  return <details className="project-library" open={active} onToggle={event => project.setLibraryOpen(event.currentTarget.open)}>
    <summary>{text("library")}</summary>
    {open && <section aria-labelledby={headingId} data-project-status={status} data-project-revision={entry?.meta.revision}>
      <h2 id={headingId}>{text("library")}</h2>
      <p>{text("help")}</p>
      <div className="project-workspace">
      <div className="project-current">
          <p role="status" data-project-message>{text(status ?? "none")}{project.selected && <> · {project.selected.project.meta.name}</>}</p>
          {status === "conflict" && <p>{text("readOnly")}</p>}
          {project.draftBlocked && <p>{text("draft")}</p>}
          {notice && <p role={notice.endsWith("Error") ? "alert" : "status"}>{text(notice)}</p>}
          <div className="project-controls">
            <label>{text("name")}<input maxLength={80} value={currentName} onChange={event => setName(event.currentTarget.value)} /></label>
            <button type="button" disabled={!title || busy || project.draftBlocked} onClick={() => safe(() => project.create(title, "blank"))}>{text("new")}</button>
            {!entry && <button type="button" disabled={!title || busy || project.draftBlocked} onClick={() => void project.create(title, "workspace")}>{text("saveWorkspace")}</button>}
            {entry && <>
              <button type="button" disabled={busy || status === "conflict"} onClick={() => void project.save()}>{text(status === "quota" || status === "failed" ? "retry" : "save")}</button>
              <button type="button" disabled={!title || busy || status === "conflict"} onClick={() => void project.save(title)}>{text("rename")}</button>
              <button type="button" disabled={!title || busy || project.draftBlocked} onClick={() => void project.duplicate(title)}>{text("duplicate")}</button>
            </>}
            {status === "saving" && <button type="button" onClick={project.cancelSave}>{text("cancelSave")}</button>}
          </div>
      </div>
      <div className="project-browser">
          <div className="project-controls">
            <label>{text("search")}<input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} /></label>
            <label>{text("sort")}<select value={sort} onChange={event => setSort(event.currentTarget.value)}>
              <option value="latest">{text("latest")}</option><option value="name">{text("name")}</option>
            </select></label>
          </div>
          {rows.length ? <ul className="project-rows">{rows.map(item => <li key={item.id} data-project-entry={item.id}>
            <strong>{item.meta.name}</strong> · <time>{date.format(item.meta.updatedAt)}</time> · {bytes(item.current.bytes)}
            {" · "}{item.current.backend === "opfs" ? "OPFS" : "IndexedDB"}{item.previous && <> · {text("previous")}</>}
            <div className="project-controls">
              <button type="button" disabled={busy || project.draftBlocked} onClick={() => safe(() => project.choose(item.id))}>{text("open")}</button>
              <button type="button" disabled={busy} onClick={() => confirm({ message: "confirmDelete", name: item.meta.name, run: () => project.erase(item) })}>{text("delete")}</button>
            </div>
          </li>)}</ul> : <p>{text("noRows")}</p>}
      </div>
      </div>
      <div className="project-controls">
        <button type="button" disabled={busy} onClick={() => void fileTask(async () =>
          download(await exportProject(project.selected ? { ...project.selected.project, data: project.read() } :
            newProject(title || text("library"), project.read())), ".rlproject"))}>{text("backup")}</button>
        <label>{text("import")}<input type="file" accept=".rlproject" disabled={busy || project.draftBlocked}
          onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) safe(() => changed(file, "project")); }} /></label>
        {chosen && <>
          <label>{text("exportFlight")}<select value={chosen.id} onChange={event => setRecordId(event.currentTarget.value)}>
            {ended.map(run => <option key={run.id} value={run.id}>{run.input.modelId} · {run.id.slice(-8)}</option>)}</select></label>
          <button disabled={busy} type="button" onClick={() => void fileTask(async () => download(await exportFlight(chosen), ".rlflight"))}>{text("exportFlight")}</button>
        </>}
        <label>{text("importFlight")}<input type="file" accept=".rlflight" disabled={busy} onChange={event => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void changed(file, "flight");
        }} /></label>
        {onLogo && <label>{text("image")}<input type="file" accept="image/png,image/jpeg" disabled={busy || project.draftBlocked} onChange={event => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void changed(file, "image");
        }} /></label>}
      </div>
      <details><summary>{text("size")}</summary>
        <dl className="facts">
          <dt>{text("size")}</dt><dd>{bytes(entry?.current.bytes)}</dd>
          <dt>{text("total")}</dt><dd>{bytes(project.rows.reduce((sum, item) => sum + item.current.bytes + (item.previous?.bytes ?? 0), 0))}</dd>
          <dt>{text("estimate")}</dt><dd>{bytes(wireBytes(JSON.stringify(project.read())).length)}</dd>
          <dt>{text("usage")}</dt><dd>{bytes(stats?.usage)}</dd>
          <dt>{text("quotaEstimate")}</dt><dd>{bytes(stats?.quota)}</dd>
        </dl>
        <button type="button" onClick={() => void requestPersistence().then(ok => showNotice(ok ? "persisted" : "denied"))}>{text("persistence")}</button>
      </details>
      <nav className="project-controls" aria-label={text("library")}>
        <a href={projectHref("vehicle-check.html", entry?.id)}>{ui("vehicleTitle")}</a>
        <a href={projectHref("launch-check.html", entry?.id)}>{launchText(locale)("open")}</a>
        <a href={projectHref("render-check.html", entry?.id)}>{ui("renderTitle")}</a>
      </nav>
      {prompt && <Confirmation value={prompt} close={() => confirm(null)} locale={locale} />}
    </section>}
  </details>;
}
