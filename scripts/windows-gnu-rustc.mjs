import { spawnSync } from "node:child_process";
import { join } from "node:path";

const [rustc, ...args] = process.argv.slice(2);
const host = "x86_64-pc-windows-gnu";
const target = args.indexOf("--target");
if (target < 0 || args[target + 1] === host) {
  const sysroot = spawnSync(rustc, ["--print", "sysroot"], { encoding: "utf8" });
  if (sysroot.status !== 0) throw new Error("Cannot resolve the pinned GNU sysroot.");
  const base = join(sysroot.stdout.trim(), "lib", "rustlib", host);
  args.push("-C", "linker=" + join(base, "bin", "rust-lld.exe"),
    "-C", "linker-flavor=ld.lld", "-C", "link-self-contained=yes", "-L", "native=" + join(base, "lib", "self-contained"));
}
const result = spawnSync(rustc, args, { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
