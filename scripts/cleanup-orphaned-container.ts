import { cloudTestConfig } from "../tests/cloud/config.js";
import { CloudflareFixture } from "../tests/cloud/providers/cloudflare.js";

async function main() {
  const config = cloudTestConfig();
  const fixture = new CloudflareFixture(config.cloudflare);
  const targetAppId = "01a0d364-f1d7-77f3-893a-442203e4c1b1";
  console.log(`Starting cleanup for orphaned app: ${targetAppId}...`);
  try {
    await fixture.cleanup(targetAppId);
    console.log("Cleanup succeeded!");
  } catch (error) {
    console.error("Cleanup error:", error);
  }
}

main();
