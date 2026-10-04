import { cloudTestConfig } from '../tests/cloud/config.js';
import { CloudflareFixture } from '../tests/cloud/providers/cloudflare.js';

async function main() {
  const config = cloudTestConfig();
  const fixture = new CloudflareFixture(config.cloudflare);
  const targetAppId = '01a10832-03b6-76bb-84dc-feb792ca1ac0';
  console.log(`Starting cleanup for orphaned app: ${targetAppId}...`);
  try {
    await fixture.cleanup(targetAppId);
    console.log('Cleanup succeeded!');
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}

main();
