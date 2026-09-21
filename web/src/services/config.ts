// The bundle carries no base URL: cmd/steading writes /config.json with
// wherever mill and dagger actually are (a same-origin path in local mode,
// a tsnet hostname in tailnet mode), and every other service module reads
// it from here rather than hardcoding either shape.
export interface Config {
  mode: "local" | "tailnet";
  name: string;
  services: {
    mill: string;
    dagger: string;
  };
}

let pending: Promise<Config> | undefined;
let loaded: Config | undefined;

// Fetches /config.json once; later calls return the same in-flight or
// resolved promise instead of refetching.
export function loadConfig(): Promise<Config> {
  if (!pending) {
    pending = fetch("/config.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`/config.json: ${res.status} ${res.statusText}`);
        }
        return res.json() as Promise<Config>;
      })
      .then((c) => {
        loaded = c;
        return c;
      });
  }
  return pending;
}

// Returns the config loaded by loadConfig(). Throws if called before that
// promise has resolved — callers must await loadConfig() during bundle
// startup, before first render, so this is safe to call synchronously
// afterward.
export function getConfig(): Config {
  if (!loaded) {
    throw new Error("getConfig() called before loadConfig() resolved");
  }
  return loaded;
}
