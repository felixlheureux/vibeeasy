export { ProjectSandbox } from "../../src/sandbox/project-sandbox.js";

export default {
  fetch() {
    return new Response("Not Found", { status: 404 });
  },
};
