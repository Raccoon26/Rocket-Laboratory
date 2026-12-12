import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { storageLimits } from "@rocket-laboratory/contracts/project";
import { productText } from "@rocket-laboratory/i18n/product";
import { projectText } from "@rocket-laboratory/i18n/project";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { ProductInspector, useProductCompact } from "./product-inspector";
import { ProjectPreview } from "./project-preview";
import type { ProjectEntry } from "./project-store";

interface Actions {
  create: (name: string) => void;
  importBackup: (file: File) => void;
  open: (entry: ProjectEntry) => void;
  duplicate: (entry: ProjectEntry) => void;
  download: (entry: ProjectEntry) => void;
  remove: (entry: ProjectEntry) => void;
}

export function ProjectBoard({ locale, rows, activeId, actions, busy, draftBlocked, status, tools, stats, state }: {
  locale: Locale; rows: readonly ProjectEntry[]; activeId: string | undefined; actions: Actions; busy: boolean;
  draftBlocked: boolean; status: ReactNode; tools: ReactNode; stats: StorageEstimate | null; state: string | undefined;
}) {
  const text = projectText(locale), product = productText(locale);
  const compact = useProductCompact();
  const [selection, select] = useState<string>();
  const [query, search] = useState("");
  const [sort, setSort] = useState("latest");
  const [name, setName] = useState("");
  const create = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const dialogTitle = useId();
  const boardTitle = useId();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const bytes = (value: number | undefined) => value === undefined ? text("unavailable") : value >= 2 ** 20
    ? number.format(value / 2 ** 20) + " MiB" : value >= 2 ** 10 ? number.format(value / 2 ** 10) + " KiB" : number.format(value) + " B";
  const term = query.trim().toLocaleLowerCase(locale);
  const view = rows.filter(item => item.meta.name.toLocaleLowerCase(locale).includes(term))
    .toSorted((a, b) => sort === "latest" ? b.meta.updatedAt - a.meta.updatedAt : a.meta.name.localeCompare(b.meta.name, locale));
  const selected = view.find(item => item.id === selection) ?? view.find(item => item.id === activeId) ?? view[0];
  const createAction = <button type="button" className="primary" disabled={busy || draftBlocked} onClick={() => create.current?.showModal()}>{text("new")}</button>;
  return <section className="project-board" aria-label={text("library")} data-project-status={state}>
    <div className="project-board-main">
      <div className="project-board-toolbar">
        <label>{text("search")}<input type="search" value={query} onChange={event => search(event.currentTarget.value)} /></label>
        <label>{text("sort")}<select value={sort} onChange={event => setSort(event.currentTarget.value)}>
          <option value="latest">{text("latest")}</option><option value="name">{text("name")}</option>
        </select></label>
        <button type="button" disabled={busy || draftBlocked} onClick={() => file.current?.click()}>{text("import")}</button>
        <input ref={file} hidden type="file" accept=".rlproject" aria-label={text("import")} onChange={event => {
          const value = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (value) actions.importBackup(value);
        }} />
        {!compact && createAction}
      </div>
      <div className="project-board-status">{status}</div>
      {view.length > 0 && <div className="project-preview-grid" aria-label={product("projectCards")} role="group">
        {view.slice(0, 3).map(entry => <article className="project-preview-card" key={entry.id}>
          <ProjectPreview entry={entry} locale={locale} />
          <button type="button" aria-pressed={entry.id === selected?.id} onClick={() => select(entry.id)}>
            <strong>{entry.meta.name}</strong><small>{date.format(entry.meta.updatedAt)}</small>
          </button>
        </article>)}
      </div>}
      <section className="project-board-panel" aria-labelledby={boardTitle}>
        <h2 id={boardTitle}>{product("projectList")}</h2>
        {view.length === 0 ? <p>{text("noRows")}</p> : <div className="project-table-scroll">
          <table><thead><tr><th scope="col">{text("name")}</th><th scope="col">{text("latest")}</th>
            <th scope="col">{text("size")}</th><th scope="col">{text("open")}</th></tr></thead>
            <tbody>{view.map(entry => <tr key={entry.id} data-project-entry={entry.id}>
              <th scope="row"><button type="button" aria-pressed={entry.id === selected?.id} onClick={() => select(entry.id)}>{entry.meta.name}</button></th>
              <td><time dateTime={new Date(entry.meta.updatedAt).toISOString()}>{date.format(entry.meta.updatedAt)}</time></td>
              <td>{bytes(entry.current.bytes)}</td>
              <td><button type="button" disabled={busy || draftBlocked} onClick={() => actions.open(entry)}>{text("open")}</button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
      <p className="project-board-note">{text("help")}</p>
    </div>
    <ProductInspector locale={locale} name={product("selectedProject")} sheet actions={createAction}>
      <section className="project-board-panel">
        <h2>{product("selectedProject")}</h2>
        {selected && <>
          <ProjectPreview entry={selected} locale={locale} />
          <dl className="facts">
            <dt>{text("name")}</dt><dd>{selected.meta.name}</dd>
            <dt>{product("storageFormat")}</dt><dd>.rlproject v2</dd>
            <dt>{product("storageLocation")}</dt><dd>{product("localDevice")}</dd>
            <dt>{text("size")}</dt><dd>{bytes(selected.current.bytes)}</dd>
          </dl>
          <div className="project-controls">
            <button type="button" className="primary" disabled={busy || draftBlocked} onClick={() => actions.open(selected)}>{text("open")}</button>
            <button type="button" disabled={busy || draftBlocked} onClick={() => actions.duplicate(selected)}>{text("duplicate")}</button>
            <button type="button" disabled={busy} onClick={() => actions.download(selected)}>{text("backup")}</button>
            <button type="button" disabled={busy} onClick={() => actions.remove(selected)}>{text("delete")}</button>
          </div>
        </>}
      </section>
      <section className="project-board-panel">
        <h2>{product("storageSpace")}</h2>
        <dl className="facts">
          <dt>{text("total")}</dt><dd>{bytes(rows.reduce((total, entry) => total + entry.current.bytes + (entry.previous?.bytes ?? 0), 0))}</dd>
          <dt>{text("size")}</dt><dd>{bytes(storageLimits.project)}</dd>
          <dt>{text("usage")}</dt><dd>{bytes(stats?.usage)}</dd>
          <dt>{text("quotaEstimate")}</dt><dd>{bytes(stats?.quota)}</dd>
        </dl>
        <details><summary>{product("inspector")}</summary>{tools}</details>
      </section>
    </ProductInspector>
    <dialog ref={create} aria-labelledby={dialogTitle} className="product-sheet">
      <form onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || busy || draftBlocked) return;
        create.current?.close();
        actions.create(name.trim());
        setName("");
      }}>
        <h2 id={dialogTitle}>{text("new")}</h2>
        <label>{text("name")}<input required maxLength={80} value={name} onChange={event => setName(event.currentTarget.value)} /></label>
        <div className="project-controls">
          <button type="button" onClick={() => create.current?.close()}>{text("cancel")}</button>
          <button type="submit" className="primary" disabled={!name.trim() || busy || draftBlocked}>{text("new")}</button>
        </div>
      </form>
    </dialog>
  </section>;
}
