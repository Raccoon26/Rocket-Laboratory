const validationHost = "rocket-laboratory-validation.rocket-laboratory.workers.dev";

export default {
  fetch(request, env) {
    // The runtime URL identifies the transport. Client-supplied proxy headers do not.
    const url = new URL(request.url);
    if (url.host !== validationHost || (url.protocol !== "http:" && url.protocol !== "https:")) {
      return new globalThis.Response(null, { status: 421 });
    }
    if (url.protocol === "https:") return env.ASSETS.fetch(request);

    url.protocol = "https:";
    const project = url.searchParams.get("project");
    if (project !== null) {
      // Keep old bookmarks usable without sending their project ID in a second request.
      url.searchParams.delete("project");
      if (project) url.hash = new globalThis.URLSearchParams({ project }).toString();
    }
    return new globalThis.Response(null, {
      status: 308,
      headers: { Location: url.href, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  },
};
