// The daily bundle's types say what the API sends: the panchang's parts are objects, not strings.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const pkg = require('../package.json');

const entryTypes = path.join(path.resolve(__dirname, '..'), pkg.types);

test('a strict TypeScript caller reads the daily bundle as it is sent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-types-'));
  const file = path.join(dir, 'consumer.ts');
  const spec = JSON.stringify(entryTypes.replace(/\.d\.ts$/, ''));
  fs.writeFileSync(file, `
import type { DailyBundle } from ${spec};

export function read(b: DailyBundle): Array<string | number> {
  return [b.panchang.tithi.name, b.panchang.nakshatra.pada, b.weekday, b.tithiForecast.endsAt, b.dateJd, ...b.horoscopes.map((h) => h.sign)];
}
`);
  try {
    const result = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--strict', '--noEmit', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', file], { encoding: 'utf8' });
    expect(result.stdout + result.stderr).toBe('');
    expect(result.status).toBe(0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
