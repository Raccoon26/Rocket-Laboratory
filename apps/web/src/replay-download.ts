const releases = new Map<string, { bytes: number; close: () => void }>();

export function downloadReplayFile(blob: Blob, filename: string) {
  const pending = () => [...releases.values()].reduce((sum, item) => sum + item.bytes, 0);
  while (releases.size && (releases.size >= 4 || pending() + blob.size > 32 * 1024 * 1024))
    releases.values().next().value?.close();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const release = () => {
    window.clearTimeout(timer);
    window.removeEventListener("pagehide", release);
    releases.delete(url);
    URL.revokeObjectURL(url);
  };
  const timer = window.setTimeout(release, 2000);
  releases.set(url, { bytes: blob.size, close: release });
  window.addEventListener("pagehide", release, { once: true });
  try {
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
  } catch (error) {
    release();
    throw error;
  } finally { link.remove(); }
}
