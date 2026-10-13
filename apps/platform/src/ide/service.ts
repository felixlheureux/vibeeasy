import { VerificationImagePathSchema } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "../projects/service.js";
import type {
  AdmittedIdeOperations,
  WorkspaceCoordinator,
} from "./admitted-operations.js";

export type {
  CheckpointSnapshotCapability,
  PreviewUrlIssuer,
  WorkspaceCoordinator,
} from "./admitted-operations.js";

/** The factory must create and close an independent DB scope for each call. */
export type IdeDatabaseScope = <T>(
  action: (scope: {
    projects: ProjectsService;
    operations: (coordinator: WorkspaceCoordinator) => AdmittedIdeOperations;
  }) => Promise<T>,
) => Promise<T>;

/** Authoritative admission boundary: no DB-backed object crosses the queue wait. */
export class HeadlessIdeService {
  constructor(
    private readonly withDatabase: IdeDatabaseScope,
    private readonly coordinator: WorkspaceCoordinator,
    private readonly markMutableActivity: (projectId: string) => Promise<void>,
  ) {}

  private async admitted<T>(
    principal: Principal,
    publicId: string,
    action: (operations: AdmittedIdeOperations) => Promise<T>,
    markDevelopment = true,
  ): Promise<T> {
    const identity = { userId: principal.userId };
    const expectedId = await this.withDatabase(
      async ({ projects }) =>
        (await projects.getAuthorizedActiveProject(identity, publicId)).id,
    );
    return this.coordinator.withProjectLease(expectedId, (lease) =>
      this.withDatabase(async ({ projects, operations }) => {
        const current = await projects.getAuthorizedActiveProject(
          identity,
          publicId,
        );
        if (current.id !== expectedId)
          throw new VibeEasyError("project.not_found");
        // Even source reads can hydrate/install/start runtime code. Persist before
        // entering it, after the fresh authorization check and lease admission.
        if (markDevelopment) {
          await projects.markDevelopmentStarted(identity, current);
          await this.markMutableActivity(expectedId);
        }
        // The admitted operation reuses this exact lease; it cannot queue again.
        return action(
          operations({
            withProjectLease: async (projectId, run) => {
              if (projectId !== expectedId)
                throw new VibeEasyError("project.not_found");
              return run(lease);
            },
          }),
        );
      }),
    );
  }

  private observed<T>(
    action: (operations: AdmittedIdeOperations) => Promise<T>,
  ) {
    return this.withDatabase(({ operations }) =>
      action(operations(this.coordinator)),
    );
  }

  outline(...args: Parameters<AdmittedIdeOperations["outline"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.outline(...args),
    );
  }

  diagnostics(...args: Parameters<AdmittedIdeOperations["diagnostics"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.diagnostics(...args),
    );
  }

  definition(...args: Parameters<AdmittedIdeOperations["definition"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.definition(...args),
    );
  }

  references(...args: Parameters<AdmittedIdeOperations["references"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.references(...args),
    );
  }

  ensure(...args: Parameters<AdmittedIdeOperations["ensure"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.ensure(...args),
    );
  }

  /** Private BrowserService startup path, with the same authoritative admission. */
  ensureForBrowser(
    ...args: Parameters<AdmittedIdeOperations["ensureForBrowser"]>
  ) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.ensureForBrowser(...args),
    );
  }

  checkpoint(...args: Parameters<AdmittedIdeOperations["checkpoint"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.checkpoint(...args),
    );
  }

  exec(...args: Parameters<AdmittedIdeOperations["exec"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.exec(...args),
    );
  }

  readImage(...args: Parameters<AdmittedIdeOperations["readImage"]>) {
    if (!VerificationImagePathSchema.safeParse(args[2]).success)
      throw new VibeEasyError("request.validation_failed");
    args[0] = { userId: args[0].userId };
    return this.admitted(
      args[0],
      args[1],
      (operations) => operations.readImage(...args),
      false,
    );
  }

  readFile(...args: Parameters<AdmittedIdeOperations["readFile"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.readFile(...args),
    );
  }

  readText(...args: Parameters<AdmittedIdeOperations["readText"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.readText(...args),
    );
  }

  writeFile(...args: Parameters<AdmittedIdeOperations["writeFile"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.writeFile(...args),
    );
  }

  editFile(...args: Parameters<AdmittedIdeOperations["editFile"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.editFile(...args),
    );
  }

  listFiles(...args: Parameters<AdmittedIdeOperations["listFiles"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.listFiles(...args),
    );
  }

  previewUrl(...args: Parameters<AdmittedIdeOperations["previewUrl"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed((operations) => operations.previewUrl(...args));
  }

  state(...args: Parameters<AdmittedIdeOperations["state"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed((operations) => operations.state(...args));
  }

  logs(...args: Parameters<AdmittedIdeOperations["logs"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed((operations) => operations.logs(...args));
  }

  processes(...args: Parameters<AdmittedIdeOperations["processes"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed((operations) => operations.processes(...args));
  }
}
