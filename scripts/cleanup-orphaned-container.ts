import { cloudTestConfig } from '../tests/cloud/config.js';
import { CloudflareFixture } from '../tests/cloud/providers/cloudflare.js';

async function main() {
  const config = cloudTestConfig();
  const fixture = new CloudflareFixture(config.cloudflare);
  const targetAppId = '01a0efc3-07e6-755f-a5d4-8312c56dba18';
  console.log(`Starting cleanup for orphaned app: ${targetAppId}...`);
  try {
    await fixture.cleanup(targetAppId);
    console.log('Cleanup succeeded!');
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}

main();
