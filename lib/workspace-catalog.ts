import type { Workspace } from './workspace';

export const WORKSPACE_CATALOG_VERSION = 2;

/** Apply this catalog expansion once, preserving previously hidden assets and user data. */
export function expandWorkspaceCatalog(workspace: Workspace, additions: readonly string[]): Workspace {
  if ((workspace.catalogVersion ?? 1) >= WORKSPACE_CATALOG_VERSION) return workspace;
  return {
    ...workspace,
    watchlist: [...new Set([...workspace.watchlist, ...additions])],
    catalogVersion: WORKSPACE_CATALOG_VERSION,
  };
}
