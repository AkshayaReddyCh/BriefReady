import { useSyncExternalStore } from "react";
import type { Repository, Store } from "./model";
import { seed } from "./scenarios";
const key = "briefready.demo.2";
const listeners = new Set<() => void>();
let cache: Store;
function reload() {
  const raw = localStorage.getItem(key);
  cache = raw ? JSON.parse(raw) : seed();
  if (!raw) localStorage.setItem(key, JSON.stringify(cache));
  listeners.forEach((cb) => cb());
}
reload();
window.addEventListener("storage", (e) => {
  if (e.key === key || e.key === null) reload();
});
export const repository: Repository = {
  read: () => cache,
  subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  write(fn) {
    const next: Store = JSON.parse(localStorage.getItem(key)!);
    fn(next);
    localStorage.setItem(key, JSON.stringify(next));
    reload();
  },
  reset() {
    localStorage.removeItem(key);
    reload();
  },
};
export const useStore = () =>
  useSyncExternalStore(repository.subscribe, repository.read);
export const write = repository.write;
export function updateProject(
  id: string,
  fn: (p: Store["projects"][number]) => void,
) {
  write((s) => {
    const p = s.projects.find((x) => x.id === id);
    if (p) fn(p);
  });
}
