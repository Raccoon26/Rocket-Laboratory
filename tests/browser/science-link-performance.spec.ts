import { expect, test } from "@playwright/test";
import { assemblyHistorySize, recordScienceLink, startAssemblyHistory } from "@rocket-laboratory/contracts/assembly-editor";
import type { CommandBody, ResponseBody } from "@rocket-laboratory/contracts/cpu";
import { approvedPhysicsProfile, decodeScienceLinks, encodeScienceLinks } from "@rocket-laboratory/contracts/science-link";
import type { LinkedRun } from "@rocket-laboratory/contracts/science-link";
import type { VehicleResult } from "@rocket-laboratory/contracts/vehicle";
import { vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";

test.use({ locale: "en-US" });

function ok<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.code + " " + result.issue.path);
  return result.value;
}

function mean(operation: () => unknown) {
  const start = performance.now();
  for (let i = 0; i < 100; i++) operation();
  return (performance.now() - start) / 100;
}

test("measures local validation, linked results and bounded history", async ({ page, browser, context }) => {
  test.skip(process.env.RL_DEV09D_TIMING !== "1", "Opt-in timing");
  test.setTimeout(40_000);
  await page.addInitScript(() => {
    let interaction = 0;
    let watch = "";
    let report = 0;
    const data = () => document.body.dataset;
    const capture = (event: Event) => {
      if (!(event.target instanceof HTMLElement)) return;
      const label = event.target.textContent;
      const target = event.target.closest(".science-link-form, .linked-observation");
      if (!target) return;
      if (event.type === "change" && event.target instanceof HTMLSelectElement) {
        if (event.target.closest(".quantity-control")) {
          const start = performance.now();
          requestAnimationFrame(() => { data().unitFrameMs = String(performance.now() - start); });
          return;
        }
        watch = "selectMs";
      } else if (event.type === "input" && event.target instanceof HTMLInputElement) {
        const start = performance.now();
        requestAnimationFrame(() => { data().draftFrameMs = String(performance.now() - start); });
        return;
      }
      else if (label === "Link experiment") watch = "linkMs";
      else if (label === "Check input values") watch = "approvalMs";
      else if (label === "Start experiment") watch = "runMs";
      else return;
      interaction = performance.now();
      delete data()[watch];
    };
    for (const name of ["input", "change", "click"]) document.addEventListener(name, capture, true);
    document.addEventListener("DOMContentLoaded", () => new MutationObserver(() => {
      if (!watch) return;
      if (watch === "approvalMs" && !document.querySelector("[data-science-approval]")) return;
      if (watch === "runMs" && !document.querySelector("[data-linked-record]")) return;
      data()[watch] = String(performance.now() - interaction);
      if (watch === "runMs") data().reportToDisplayMs = String(performance.now() - report);
      watch = "";
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ["aria-invalid", "disabled"] }));
    const send = Worker.prototype.postMessage;
    const stop = Worker.prototype.terminate;
    Worker.prototype.postMessage = function (message: { body: CommandBody; commandId: string }, ...args: unknown[]) {
      const kind = message.body.kind;
      if (kind === "init" || kind === "input" || kind === "run") {
        const start = performance.now();
        const receive = (event: MessageEvent<{ body: ResponseBody; commandId?: string }>) => {
          const reply = event.data.body;
          if (kind === "run" ? reply.kind !== "report" : event.data.commandId !== message.commandId) return;
          this.removeEventListener("message", receive);
          data()[kind + "RoundTripMs"] = String(performance.now() - start);
          if (reply.kind === "input") {
            data().validationMs = String(reply.computeMs);
            data().validationBytes = String(reply.wireBytes);
          }
          if (reply.kind === "report") report = performance.now();
        };
        this.addEventListener("message", receive);
      }
      Reflect.apply(send, this, [message, ...args]);
    };
    Worker.prototype.terminate = function () {
      data().terminated = String(Number(data().terminated ?? 0) + 1);
      stop.call(this);
    };
  });
  const samples = [];
  const independent = await context.newPage();
  await independent.goto("/cpu-check.html");
  let last: LinkedRun | undefined;
  for (let i = 0; i < 3; i++) {
    await page.bringToFront();
    await page.goto("/vehicle-check.html");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Physics experiments").click();
    const choice = page.getByRole("combobox", { name: "Choose experiment" });
    await choice.selectOption("linear-damping");
    await choice.selectOption("constant-force");
    await page.locator('[id="value-education.particle.mass"]').fill("4e0");
    await page.locator(".science-quantity-grid select").first().selectOption("g");
    await button("Check input values").click();
    await expect(button("Link experiment")).toBeEnabled();
    const approval = await page.evaluate(() => ({
      approvalInitMs: document.body.dataset.initRoundTripMs, approvalReplyMs: document.body.dataset.inputRoundTripMs,
    }));
    await button("Link experiment").click();
    await button("Start experiment").click();
    const record = page.locator("[data-linked-record]");
    await expect(record).toHaveCount(1);
    await expect(page.locator("body")).toHaveAttribute("data-terminated", "2");
    last = JSON.parse((await record.textContent())!) as LinkedRun;
    await independent.bringToFront();
    const elapsed = await independent.evaluate(async input => {
      const cpu = new window.cpuCheck.CpuWorker();
      const start = performance.now();
      try {
        await cpu.initialize();
        await cpu.queryInputs({ kind: "validate", snapshot: input });
        const ready = performance.now();
        const result = await cpu.run({ fixture: "constant-force", input, method: "fixed", end: 0.75, step: 0.01,
          min: 0, max: 0, absolute: 0, relative: 0, attempts: 1000, rhs: 12000 });
        if (result.state !== "COMPLETED") throw new Error(result.state);
        return { independentRunMs: performance.now() - ready, independentTotalMs: performance.now() - start };
      } finally { cpu.terminate(); }
    }, last.record.input);
    const ui = await page.evaluate(() => ({ ...document.body.dataset }));
    expect(ui.unitFrameMs).toBeDefined();
    expect(ui.draftFrameMs).toBeDefined();
    samples.push({ ...ui, ...approval, ...elapsed });
  }
  await independent.close();
  const design = vehicleFixture("catalog");
  const history = startAssemblyHistory(design);
  const profile = ok(approvedPhysicsProfile({ snapshot: last!.record.input, verification: "LIMITED", warnings: ["LIMITED_SCOPE"] }));
  const linked = ok(recordScienceLink(history, profile));
  const wire = ok(encodeScienceLinks(linked.science, design, linked.education));
  let retained = linked;
  for (let i = 0; i < 40; i++) retained = ok(recordScienceLink(retained, i % 2 === 0 ? null : profile));
  console.log("dev09d-science", JSON.stringify({ browser: browser.version(), samples,
    profileBytes: Buffer.byteLength(JSON.stringify(profile.approved.snapshot)), linkBytes: Buffer.byteLength(wire),
    recordBytes: Buffer.byteLength(JSON.stringify(last)), historyEntries: retained.past.length, historyPayloadBytes: assemblyHistorySize(retained),
    validateApprovalMs: mean(() => ok(approvedPhysicsProfile(profile.approved, profile))),
    encodeMs: mean(() => ok(encodeScienceLinks(linked.science, design, linked.education))),
    decodeMs: mean(() => ok(decodeScienceLinks(wire, design, linked.education))),
    recordLinkMs: mean(() => ok(recordScienceLink(history, profile))) }));
});
