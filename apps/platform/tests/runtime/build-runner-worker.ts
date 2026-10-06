import { DeploymentBuildRunner as Runner } from "../../src/sandbox/deployment-build-runner.js";

export { DirectoryBackupGateway } from "../../src/sandbox/source-backups.js";
export class DeploymentBuildRunner extends Runner {
  protected override offline = true;
}
export default {
  fetch() {
    return new Response("Not Found", { status: 404 });
  },
};
