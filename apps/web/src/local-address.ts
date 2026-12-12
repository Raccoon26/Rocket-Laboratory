export function fragmentParams(url: URL = new URL(location.href)) {
  return new URLSearchParams(url.hash.slice(1));
}

export function projectFromAddress(url: URL = new URL(location.href)) {
  return fragmentParams(url).get("project") ?? url.searchParams.get("project");
}

export function setProjectAddress(id: string | null) {
  const url = new URL(location.href);
  const fragment = fragmentParams(url);
  if (id) fragment.set("project", id);
  else fragment.delete("project");
  url.searchParams.delete("project");
  url.hash = fragment.toString();
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

export function migrateLegacyAddress() {
  const url = new URL(location.href);
  if (url.searchParams.has("project")) setProjectAddress(projectFromAddress(url));
}
