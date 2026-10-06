import type { DatabaseScope } from "../database-scope.js";
import { DeploymentService } from "./service.js";

export type DeploymentObservationService = Pick<
  DeploymentService,
  "production" | "inspect" | "history"
>;

export function createScopedDeploymentObservation(
  withDatabase: DatabaseScope,
  appsDomain?: string,
): DeploymentObservationService {
  return {
    production: (...args) =>
      withDatabase((db) =>
        new DeploymentService(db, {}, appsDomain).production(...args),
      ),
    inspect: (...args) =>
      withDatabase((db) => new DeploymentService(db).inspect(...args)),
    history: (...args) =>
      withDatabase((db) => new DeploymentService(db).history(...args)),
  };
}
