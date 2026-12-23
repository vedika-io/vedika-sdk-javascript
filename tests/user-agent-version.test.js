const { version } = require('../package.json');
const { VedikaClient } = require('../dist');

test('the User-Agent header names the package version', () => {
  const client = new VedikaClient({ apiKey: 'vk_test_placeholder' });
  expect(client.client.defaults.headers['User-Agent']).toBe(`vedika-javascript-sdk/${version}`);
});
