// Only the standalone web build opts into browser storage; desktop keeps its existing backend.
export const isBrowserApp=()=>globalThis.document?.querySelector('meta[name="freezlit-storage"]')?.content==='indexeddb';
