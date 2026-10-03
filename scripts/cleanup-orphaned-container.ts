import { cloudTestConfig } from '../tests/cloud/config.js';
import { CloudflareFixture } from '../tests/cloud/providers/cloudflare.js';

async function main() {
  const config = cloudTestConfig();
  const fixture = new CloudflareFixture(config.cloudflare);
  const targetAppId = '01a0fed7-ccf2-7cf7-b786-6d2fc5482975';
  console.log(`Starting cleanup for orphaned app: ${targetAppId}...`);
  try {
    await fixture.cleanup(targetAppId);
    console.log('Cleanup succeeded!');
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}

main();
