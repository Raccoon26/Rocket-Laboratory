import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { offlineText } from "@rocket-laboratory/i18n/offline";

test.use({ locale: "ko-KR" });

async function disableGpu(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", { value: undefined });
    const context = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        if (kind !== "2d") throw new Error("Unexpected graphics API " + kind);
        return Reflect.apply(context, this, [kind, ...args]);
      },
    });
  });
}

const viewport = (page: Page) => page.getByRole("region", { name: "관찰 화면" });
const science = (page: Page) => page.getByRole("region", { name: "실험 결과" });

async function run(page: Page, profile: string, name: string) {
  await page.getByLabel("실험 예제").selectOption(profile);
  await page.getByRole("button", { name: "실험 시작" }).click();
  await expect(page.getByRole("status").filter({ hasText: "‘" + name + "’ 완료" })).toBeVisible();
  await science(page).getByText("계산 세부 정보", { exact: true }).click();
  return science(page).innerText();
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("draws CPU snapshots and keeps all requests local at " + base, async ({ page, context, baseURL }) => {
    const external = new Set<string>();
    const gpuAssets = new Set<string>();
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL) external.add(url.href);
      if (/webgpu|inspect\.worker|compute\.worker|kernel-simd|render-3d|three/i.test(url.pathname)) gpuAssets.add(url.pathname);
    });
    await disableGpu(page);
    await page.goto(base + "render-check.html");
    await expect(page.getByLabel("보는 방향")).toBeEnabled();
    const result = await run(page, "circular-orbit", "원 궤도");
    expect(result).toContain("education.kepler-orbit v1");
    expect(result).toContain("LIMITED");
    expect(result).toContain("6.283185307179586 s");
    expect(result).toContain("629");
    expect(result).toContain("2516");

    for (const view of ["side", "front", "top"]) {
      await page.getByLabel("보는 방향").selectOption(view);
      await page.getByRole("button", { name: "물체를 화면 가운데로" }).click();
      await expect.poll(() => page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const { width, height } = canvas;
        return [...canvas.getContext("2d")!.getImageData(Math.floor(width / 2 + 2), Math.floor(height / 2 + 2), 1, 1).data];
      })).toEqual([140, 196, 255, 255]);
    }
    const bounds = await viewport(page).boundingBox();
    expect(bounds).not.toBeNull();
    const x = bounds!.x + bounds!.width / 2;
    const y = bounds!.y + bounds!.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 55, y + 35);
    await page.mouse.up();
    await expect.poll(() => page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d")!;
      const px = Math.floor(canvas.width / 2 + 57 * canvas.width / canvas.clientWidth);
      const py = Math.floor(canvas.height / 2 + 37 * canvas.height / canvas.clientHeight);
      return [...ctx.getImageData(px, py, 1, 1).data];
    })).toEqual([140, 196, 255, 255]);
    await page.getByLabel("색상 테마").selectOption("light");
    await page.getByText("화면 표시 설정", { exact: true }).click();
    await page.getByLabel("화면 표시 품질").selectOption("low");
    await page.getByLabel("격자 표시").uncheck();
    await page.getByLabel("좌표축 표시").uncheck();
    await viewport(page).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("+");
    await page.keyboard.press("Home");
    expect(await science(page).innerText()).toBe(result);
    expect(await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height))
      .toBeLessThanOrEqual(921_600);
    expect([...external]).toEqual([]);
    expect([...gpuAssets]).toEqual([]);
  });
}

test("preserves CPU results before and after Canvas initialization failure on a narrow screen", async ({ page }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: { body?: { kind?: string; config?: unknown } }, ...args: unknown[]) {
      if (message.body?.kind === "run") {
        document.body.dataset.input = JSON.stringify(message.body.config);
        this.addEventListener("message", event => {
          if (event.data.body?.kind === "report") {
            document.body.dataset.terminal = JSON.stringify(event.data.body.result,
              (key, value: unknown) => key === "runId" || key === "workMs" ? undefined : value);
          }
        });
      }
      Reflect.apply(send, this, [message, ...args]);
    };
  });
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto("/render-check.html");
  await expect(page.getByLabel("보는 방향")).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await expect(page.getByRole("heading", { name: "물체의 움직임을 2D로 보기" })).toBeVisible();
  await expect(page.getByLabel("실험 예제")).toHaveValue("constant-force");
  expect((await page.getByRole("button", { name: "실험 시작" }).boundingBox())!.y)
    .toBeLessThan((await viewport(page).boundingBox())!.y);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: offlineText("ko")("skip") })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: offlineText("ko")("library") })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".site-tools summary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".product-theme-toggle")).toBeFocused();
  const mobileNavigation = page.locator(".product-bottom").locator("a,button");
  for (const item of await mobileNavigation.all()) {
    await page.keyboard.press("Tab");
    await expect(item).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Rocket Laboratory" })).toBeFocused();
  const withCanvas = await run(page, "constant-force", "일정한 힘으로 밀기");
  expect(withCanvas).toContain("실험 시작 후 0.75초");
  expect(withCanvas).toContain("원점 기준 위치");
  expect(withCanvas).toContain("속력");
  const input = await page.locator("body").getAttribute("data-input");
  const terminal = await page.locator("body").getAttribute("data-terminal");
  expect(input).toContain("education.particle");
  expect(terminal).toContain("COMPLETED");
  await page.addInitScript(() => Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }));
  await page.reload();
  await expect(page.getByText("이 브라우저에서 2D 화면을 열 수 없습니다. 실험을 시작하고 결과를 읽을 수 있습니다.")).toBeVisible();
  await expect(page.getByLabel("보는 방향")).toBeDisabled();
  expect(await run(page, "constant-force", "일정한 힘으로 밀기")).toBe(withCanvas);
  expect(await page.locator("body").getAttribute("data-input")).toBe(input);
  expect(await page.locator("body").getAttribute("data-terminal")).toBe(terminal);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const rotor = await run(page, "free-rotor", "제자리에서 회전");
  expect(rotor).toContain("물체의 방향과 기울기 (사원수 w, x, y, z)");
  expect(rotor).toContain("LIMITED");
});

test("routes the remaining education fixtures through approved local inputs", async ({ page }) => {
  await page.goto("/render-check.html");
  expect(await run(page, "linear-damping", "저항으로 느려지기")).toContain("education.particle v1");
  expect(await run(page, "gravity-pair", "서로 끌어당기는 두 물체")).toContain("education.two-body-gravity v1");
  await expect(science(page).getByText("위치 (X, Y, Z)", { exact: true })).toHaveCount(2);
});

test("releases the Canvas buffer on loss and still delivers the next experiment", async ({ page }) => {
  await page.goto("/render-check.html");
  await expect(page.getByLabel("보는 방향")).toBeEnabled();
  await page.locator("canvas").evaluate(canvas => canvas.dispatchEvent(new Event("contextlost")));
  await expect(page.getByText("2D 화면이 멈췄습니다. 실험 결과는 계속 볼 수 있습니다. 화면을 복구하려면 페이지를 새로고침하세요.")).toBeVisible();
  expect(await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height])).toEqual([0, 0]);
  expect(await run(page, "elliptic-orbit", "타원 궤도")).toContain("education.kepler-orbit");
});

test("renders on demand and releases listeners, buffer and scheduling on repeated page exit", async ({ page }) => {
  await page.addInitScript(() => {
    let cleared = 0;
    const disconnect = ResizeObserver.prototype.disconnect;
    ResizeObserver.prototype.disconnect = function () { cleared++; disconnect.call(this); };
    document.addEventListener("visibilitychange", () => { document.body.dataset.disconnected = String(cleared); });
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, width, height) {
      document.body.dataset.frames = String(Number(document.body.dataset.frames ?? 0) + 1);
      clear.call(this, x, y, width, height);
    };
  });
  await page.goto("/render-check.html");
  await expect.poll(() => page.locator("body").getAttribute("data-frames")).not.toBeNull();
  for (let cycle = 1; cycle <= 3; cycle++) {
    // Let the initial ResizeObserver notification and capped frame settle.
    await page.evaluate(async () => {
      for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
    });
    const frames = await page.locator("body").getAttribute("data-frames");
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.locator("body").getAttribute("data-frames")).toBe(frames);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await page.locator("body").getAttribute("data-disconnected")).toBe(String(cycle));
    expect(await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height])).toEqual([0, 0]);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await expect(page.getByLabel("보는 방향")).toBeEnabled();
    await expect.poll(() => page.locator("body").getAttribute("data-frames")).not.toBe(frames);
  }
  const frames = await page.evaluate(async () => {
    const before = document.body.dataset.frames;
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    document.querySelector<HTMLButtonElement>(".zoom-controls button")!.click();
    for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
    return [before, document.body.dataset.frames];
  });
  expect(frames[0]).toBe(frames[1]);
});
