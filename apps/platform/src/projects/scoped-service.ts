import type { QuotaPolicy } from "@vibeeasy/config";
import type { DatabaseScope } from "../database-scope.js";
import { ProjectsService } from "./service.js";

export type ScopedProjects = Pick<
  ProjectsService,
  | "creationCatalog"
  | "list"
  | "search"
  | "get"
  | "create"
  | "enableDatabase"
  | "rename"
  | "getAuthorizedProject"
  | "touchActivity"
  | "touchAuthorizedActivity"
>;

export function createScopedProjects(
  withDatabase: DatabaseScope,
  policy: QuotaPolicy["projects"],
): ScopedProjects {
  return {
    creationCatalog: (...args) =>
      withDatabase((db) =>
        new ProjectsService(db, policy).creationCatalog(...args),
      ),
    list: (...args) =>
      withDatabase((db) => new ProjectsService(db, policy).list(...args)),
    search: (...args) =>
      withDatabase((db) => new ProjectsService(db, policy).search(...args)),
    get: (...args) =>
      withDatabase((db) => new ProjectsService(db, policy).get(...args)),
    create: (...args) =>
      withDatabase((db) => new ProjectsService(db, policy).create(...args)),
    enableDatabase: (...args) =>
      withDatabase((db) =>
        new ProjectsService(db, policy).enableDatabase(...args),
      ),
    rename: (...args) =>
      withDatabase((db) => new ProjectsService(db, policy).rename(...args)),
    getAuthorizedProject: (...args) =>
      withDatabase((db) =>
        new ProjectsService(db, policy).getAuthorizedProject(...args),
      ),
    touchActivity: (...args) =>
      withDatabase((db) =>
        new ProjectsService(db, policy).touchActivity(...args),
      ),
    touchAuthorizedActivity: (...args) =>
      withDatabase((db) =>
        new ProjectsService(db, policy).touchAuthorizedActivity(...args),
      ),
  };
}
