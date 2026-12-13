import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { captureProjectData, defaultProjectData, newProject } from "@rocket-laboratory/contracts/project";
import type { Project, ProjectData, ProjectImage } from "@rocket-laboratory/contracts/project";
import { emptyAssembly } from "@rocket-laboratory/contracts/assembly-editor";
import type { AnalysisRun } from "@rocket-laboratory/contracts/telemetry";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";
import { useAnalysisRecords, restoreAnalysisRecords } from "./analysis-session";
import { deleteProject, listProjects, openProject, ProjectStorageError, projectNotifications, saveProject } from "./project-store";
import type { OpenedProject, ProjectEntry } from "./project-store";
import { useDecodedLogos } from "./project-images";
import { projectFromAddress, setProjectAddress } from "./local-address";
import { useOfflineActivity } from "./offline-activity";
import { publishProductProject } from "./product-screen";

type Status = "none" | "dirty" | "saving" | "saved" | "quota" | "unsupported" | "conflict" | "integrity" |
  "failed" | "recovered" | "loading" | "cancelled";
type Selection = { project: Project; entry: ProjectEntry | null; recovered: boolean };
type ProjectContextValue = {
  initial: ProjectData | null;
  selected: Selection | null;
  assets: readonly ProjectImage[];
  logos: ReadonlyMap<string, ImageBitmap>;
  rows: readonly ProjectEntry[];
  status: Status;
  unsaved: boolean;
  update: (patch: Partial<ProjectData>) => void;
  read: () => ProjectData;
  draftBlocked: boolean;
  setDraftBlocked: (blocked: boolean) => void;
  libraryOpen: boolean;
  setLibraryOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  choose: (id: string) => Promise<void>;
  create: (name: string, mode: "blank" | "workspace") => Promise<void>;
  restore: (project: Project) => Promise<void>;
  save: (name?: string) => Promise<void>;
  duplicate: (name: string) => Promise<void>;
  erase: (entry: ProjectEntry) => Promise<void>;
  cancelSave: () => void;
};
const ProjectContext = createContext<ProjectContextValue | null>(null);
const noLogos = new Map<string, ImageBitmap>();

export function useProject() { return useContext(ProjectContext); }
export function useProjectLogos() { return useProject()?.logos ?? noLogos; }
export function useProjectChange(patch: Partial<ProjectData>) {
  const update = useProject()?.update;
  useLayoutEffect(() => { update?.(patch); }, [patch, update]);
}
export function useProjectView(scope: keyof ProjectData["views"], settings: RenderSettings) {
  const project = useProject();
  const read = project?.read, update = project?.update;
  useEffect(() => {
    if (!read || !update) return;
    const views = read().views;
    if (views[scope] !== settings) update({ views: { ...views, [scope]: settings } });
  }, [scope, read, update, settings]);
}
function issue(error: unknown): Status {
  if (!(error instanceof ProjectStorageError)) return "failed";
  if (error.code === "quota" || error.code === "unsupported" || error.code === "conflict" ||
    error.code === "integrity" || error.code === "cancelled") return error.code;
  return "failed";
}

const replaceLocation = setProjectAddress;
const debounceMs = 600;
const maxWaitMs = 2500;

export function ProjectProvider({ children }: { children: ReactNode }) {
  const draft = useRef<ProjectData>(defaultProjectData());
  const read = useCallback(() => draft.current, []);
  const selected = useRef<Selection | null>(null);
  const [selection, showSelection] = useState<Selection | null>(null);
  const [initial, setInitial] = useState<ProjectData | null>(null);
  const [assets, showAssets] = useState<readonly ProjectImage[]>([]);
  const logos = useDecodedLogos(assets);
  const [rows, setRows] = useState<readonly ProjectEntry[]>([]);
  const [state, showState] = useState<Status>(() => projectFromAddress() ? "loading" : "none");
  const [epoch, setEpoch] = useState(0);
  const [revision, changed] = useState(0);
  const [unsaved, setUnsaved] = useState(false);
  const [draftBlocked, setDraftBlocked] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  useOfflineActivity(unsaved || draftBlocked || state === "loading" || state === "saving");
  const projectName = selection?.project.meta.name;
  useEffect(() => {
    publishProductProject(projectName ? { name: projectName, status: state } : null);
  }, [projectName, state]);
  useEffect(() => () => publishProductProject(null), []);
  const timerStart = useRef<number | null>(null);
  const waiting = useRef(false);
  const generation = useRef(0);
  const edit = useRef(0);
  const dirty = useRef(false);
  const status = useRef(state);
  const writer = useRef<AbortController | null>(null);
  const records = useAnalysisRecords();
  const currentRuns = useRef(records.runs);
  useEffect(() => { currentRuns.current = records.runs; }, [records.runs]);
  const setState = useCallback((next: Status) => { status.current = next; showState(next); }, []);
  const setDirty = useCallback((next: boolean) => {
    dirty.current = next; setUnsaved(next);
    if (next) timerStart.current ??= Date.now();
    else timerStart.current = null;
  }, []);
  const refresh = useCallback(async () => {
    try { setRows(await listProjects()); }
    catch (error) { if (!selected.current) setState(issue(error)); }
  }, [setState]);

  const update = useCallback((patch: Partial<ProjectData>) => {
    if (Object.keys(patch).every(key => draft.current[key as keyof ProjectData] === patch[key as keyof ProjectData])) return;
    draft.current = { ...draft.current, ...patch };
    if (patch.assets) showAssets(patch.assets);
    edit.current++;
    if (selected.current) {
      setDirty(true);
      if (!writer.current && !["conflict", "recovered", "unsupported", "quota", "failed", "integrity"].includes(status.current)) setState("dirty");
      changed(value => value + 1);
    }
  }, [setDirty, setState]);

  const attach = useCallback(({ project, entry, recovered }: OpenedProject, reset: boolean) => {
    const data = project.data;
    selected.current = { project, entry, recovered };
    showSelection(selected.current);
    setDirty(false);
    setState(recovered ? "recovered" : "saved");
    replaceLocation(project.meta.id);
    if (reset) {
      draft.current = data;
      restoreAnalysisRecords(data.analysis);
      showAssets(data.assets);
      setInitial(data);
      setEpoch(value => value + 1);
    }
  }, [setDirty, setState]);

  const choose = useCallback(async (id: string) => {
    if (writer.current) return;
    const current = ++generation.current;
    const lastStatus = status.current;
    setState("loading");
    try {
      const opened = await openProject(id);
      if (generation.current === current) attach(opened, true);
    } catch (error) {
      if (generation.current === current) setState(selected.current && lastStatus === "conflict" ? "conflict" : issue(error));
    }
  }, [attach, setState]);

  useEffect(() => {
    const id = projectFromAddress();
    if (id) void choose(id);
  }, [choose]);
  useEffect(() => projectNotifications(() => {
    void listProjects().then(entries => {
      setRows(entries);
      const active = selected.current?.entry;
      if (active && !writer.current && !waiting.current &&
        entries.find(item => item.id === active.id)?.current.id !== active.current.id) setState("conflict");
    }).catch(() => {});
  }), [setState]);

  const ended = records.runs.filter(run => run.terminal || run.interrupted);
  const observing = records.runs.some(run => !run.terminal && !run.interrupted && run.last);
  const endedRef = useRef<readonly AnalysisRun[]>([]);
  useEffect(() => {
    if (ended.length === endedRef.current.length && ended.every((value, i) => endedRef.current[i] === value)) return;
    endedRef.current = ended;
    update({ analysis: ended });
  }, [ended, update]);
  useEffect(() => {
    if (!observing) return;
    let last: readonly AnalysisRun[] | null = null;
    function retain() {
      const snapshot = currentRuns.current;
      if (snapshot === last) return;
      last = snapshot;
      // A checkpoint provides a readable record after reopening. The Worker state is separate.
      update({ analysis: snapshot.flatMap(run => run.terminal || run.interrupted ? [run] :
        run.last ? [{ ...run, interrupted: true }] : []) });
    }
    const handle = window.setInterval(retain, 1200);
    return () => window.clearInterval(handle);
  }, [observing, update]);

  const save = useCallback(async (name?: string) => {
    const active = selected.current;
    if (!active || writer.current || status.current === "conflict") return;
    const started = edit.current, tag = generation.current;
    const controller = new AbortController();
    writer.current = controller;
    const project: Project = { ...active.project, data: captureProjectData(draft.current), meta: { ...active.project.meta,
      name: name ?? active.project.meta.name, revision: (active.entry?.meta.revision ?? 0) + 1,
      updatedAt: Math.max(Date.now(), active.project.meta.updatedAt) } };
    setState("saving");
    try {
      const entry = await saveProject(project, active.entry?.current.id ?? null, active.recovered, controller.signal);
      if (generation.current !== tag) return;
      selected.current = { project: { ...project, meta: entry.meta }, entry, recovered: false };
      showSelection(selected.current);
      if (started === edit.current) { setDirty(false); setState("saved"); }
      else { setDirty(true); setState("dirty"); changed(value => value + 1); }
      void refresh();
    } catch (error) { if (generation.current === tag) { setDirty(true); setState(issue(error)); } }
    finally { if (writer.current === controller) writer.current = null; }
  }, [refresh, setDirty, setState]);

  useEffect(() => {
    if (state !== "dirty" || !selection || writer.current) return;
    const elapsed = Date.now() - (timerStart.current ?? Date.now());
    const handle = window.setTimeout(() => { void save(); }, Math.max(0, Math.min(debounceMs, maxWaitMs - elapsed)));
    return () => window.clearTimeout(handle);
  }, [state, selection, revision, save]);
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (dirty.current || writer.current || draftBlocked) { event.preventDefault(); event.returnValue = true; }
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [draftBlocked]);

  async function start(project: Project, reset: boolean, memoryOnFailure = false) {
    if (writer.current || status.current === "loading") return;
    const current = ++generation.current;
    const started = edit.current;
    const controller = new AbortController();
    writer.current = controller;
    setState("saving");
    try {
      const entry = await saveProject(project, null, false, controller.signal);
      if (generation.current !== current) return;
      attach({ project, entry, recovered: false }, reset);
      if (!reset && edit.current !== started) { setDirty(true); setState("dirty"); }
      void refresh();
    } catch (error) {
      if (generation.current !== current) return;
      const next = issue(error);
      if (memoryOnFailure && (next === "unsupported" || next === "quota")) {
        selected.current = null;
        showSelection(null);
        draft.current = project.data;
        restoreAnalysisRecords(project.data.analysis);
        showAssets(project.data.assets);
        setInitial(project.data);
        setEpoch(value => value + 1);
        setDirty(false);
        replaceLocation(null);
      }
      setState(next);
    }
    finally { if (writer.current === controller) writer.current = null; }
  }

  const value: ProjectContextValue = { initial, selected: selection, assets, logos, rows, unsaved, status: state, draftBlocked, setDraftBlocked,
    libraryOpen, setLibraryOpen,
    update, read, refresh, choose, save,
    async create(name, mode) {
      if (mode === "workspace") return start(newProject(name, captureProjectData(draft.current)), false);
      const empty = emptyAssembly(name);
      if (!empty.ok) { setState("failed"); return; }
      return start(newProject(name, defaultProjectData(empty.value)), true);
    },
    restore: project => start(newProject(project.meta.name, project.data), true, true),
    duplicate: name => start(newProject(name, captureProjectData(draft.current)), false),
    async erase(entry) {
      if (writer.current) return;
      waiting.current = true;
      try {
        await deleteProject(entry);
        if (selected.current?.entry?.id === entry.id) {
          generation.current++;
          selected.current = null; showSelection(null);
          setDirty(false); setState("none"); replaceLocation(null);
        }
        await refresh();
      } catch (error) { setState(issue(error)); }
      finally { waiting.current = false; }
    },
    cancelSave: () => writer.current?.abort(),
  };
  return <ProjectContext.Provider value={value}>
    <Fragment key={epoch}>{children}</Fragment>
  </ProjectContext.Provider>;
}
