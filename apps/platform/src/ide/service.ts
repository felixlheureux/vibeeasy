import { VerificationImagePathSchema } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "../projects/service.js";
import type {
  AdmittedIdeOperations,
  WorkspaceMutationAdmission,
} from "./admitted-operations.js";

export type {
  CheckpointSnapshotCapability,
  WorkspaceMutationAdmission,
} from "./admitted-operations.js";

/** The factory must create and close an independent DB scope for each call. */
export type IdeDatabaseScope = <T>(
  action: (scope: { projects: ProjectsService }) => Promise<T>,
) => Promise<T>;

/** Authoritative admission boundary: no DB-backed object crosses the claim. */
export class HeadlessIdeService {
  constructor(
    private readonly withDatabase: IdeDatabaseScope,
    private readonly admission: WorkspaceMutationAdmission,
    private readonly markMutableActivity: (projectId: string) => Promise<void>,
    private readonly createOperations: (
      admission: WorkspaceMutationAdmission,
    ) => AdmittedIdeOperations,
  ) {}

  private async admitted<T>(
    principal: Principal,
    publicId: string,
    action: (operations: AdmittedIdeOperations) => Promise<T>,
    markDevelopment = true,
    kind: "exec" | "other" = "other",
  ): Promise<T> {
    const identity = { userId: principal.userId };
    const expectedId = await this.withDatabase(
      async ({ projects }) =>
        (await projects.getAuthorizedProject(identity, publicId)).id,
    );
    return this.admission.withWorkspaceMutation(
      expectedId,
      async (control) => {
        await this.withDatabase(async ({ projects }) => {
          const current = await projects.getAuthorizedProject(
            identity,
            publicId,
          );
          if (current.id !== expectedId)
            throw new VibeEasyError("project.not_found");
          // Even source reads can hydrate/install/start runtime code. Persist before
          // entering it, after the fresh authorization check and Sandbox admission.
          if (markDevelopment) {
            await projects.markDevelopmentStarted(identity, current);
          }
        });
        if (markDevelopment) await this.markMutableActivity(expectedId);
        const admittedOperations = this.createOperations({
          withWorkspaceMutation: async (projectId, run) => {
            if (projectId !== expectedId)
              throw new VibeEasyError("project.not_found");
            return run(control);
          },
        });
        const result = await action(admittedOperations);
        await this.withDatabase(async ({ projects }) => {
          const current = await projects.getAuthorizedProject(
            identity,
            publicId,
          );
          if (current.id !== expectedId)
            throw new VibeEasyError("project.not_found");
        });
        return result;
      },
      kind,
    );
  }

  private async observed<T>(
    principal: Principal,
    publicId: string,
    action: (operations: AdmittedIdeOperations) => Promise<T>,
  ) {
    await this.withDatabase(async ({ projects }) => {
      await projects.getAuthorizedProject(
        { userId: principal.userId },
        publicId,
      );
    });
    const result = await action(this.createOperations(this.admission));
    await this.withDatabase(async ({ projects }) => {
      await projects.getAuthorizedProject(
        { userId: principal.userId },
        publicId,
      );
    });
    return result;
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

  checkpoint(...args: Parameters<AdmittedIdeOperations["checkpoint"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(args[0], args[1], (operations) =>
      operations.checkpoint(...args),
    );
  }

  exec(...args: Parameters<AdmittedIdeOperations["exec"]>) {
    args[0] = { userId: args[0].userId };
    return this.admitted(
      args[0],
      args[1],
      (operations) => operations.exec(...args),
      true,
      "exec",
    );
  }

  private async authorizedExecution<T>(
    principal: Principal,
    publicId: string,
    action: (operations: AdmittedIdeOperations) => Promise<T>,
  ): Promise<T> {
    const identity = { userId: principal.userId };
    const expectedId = await this.withDatabase(
      async ({ projects }) =>
        (await projects.getAuthorizedProject(identity, publicId)).id,
    );
    const result = await action(this.createOperations(this.admission));
    await this.withDatabase(async ({ projects }) => {
      if (
        (await projects.getAuthorizedProject(identity, publicId)).id !==
        expectedId
      )
        throw new VibeEasyError("project.not_found");
    });
    return result;
  }

  inspectExecution(
    ...args: Parameters<AdmittedIdeOperations["inspectExecution"]>
  ) {
    args[0] = { userId: args[0].userId };
    return this.authorizedExecution(args[0], args[1], (operations) =>
      operations.inspectExecution(...args),
    );
  }

  cancelExecution(
    ...args: Parameters<AdmittedIdeOperations["cancelExecution"]>
  ) {
    args[0] = { userId: args[0].userId };
    return this.authorizedExecution(args[0], args[1], (operations) =>
      operations.cancelExecution(...args),
    );
  }

  readImage(...args: Parameters<AdmittedIdeOperations["readImage"]>) {
    if (!VerificationImagePathSchema.safeParse(args[2]).success)
      throw new VibeEasyError("request.validation_failed");
    args[0] = { userId: args[0].userId };
    return this.observed(args[0], args[1], (operations) =>
      operations.readImage(...args),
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

  state(...args: Parameters<AdmittedIdeOperations["state"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed(args[0], args[1], (operations) =>
      operations.state(...args),
    );
  }

  logs(...args: Parameters<AdmittedIdeOperations["logs"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed(args[0], args[1], (operations) =>
      operations.logs(...args),
    );
  }

  processes(...args: Parameters<AdmittedIdeOperations["processes"]>) {
    args[0] = { userId: args[0].userId };
    return this.observed(args[0], args[1], (operations) =>
      operations.processes(...args),
    );
  }
}
