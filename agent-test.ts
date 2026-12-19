import { createAgent } from '@ui-sdk/web/agent';

export async function testLighting() {
  const agent = createAgent();
  const snapshot = agent.snapshot();
  await agent.act({ steps: [{ ref: 'Time of day', action: 'setValue', args: ['Night'] }] });
  if (!document.querySelector('[value="Night"][data-checked]'))
    throw Error('Lighting control did not select Night');
  return snapshot;
}
