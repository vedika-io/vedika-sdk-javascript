// A TypeScript caller reads the charge as `reading.__envelope?.billing` (the README says so),
// so the palm result types must declare `__envelope`.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const pkg = require('../package.json');

const entryTypes = path.join(path.resolve(__dirname, '..'), pkg.types);

describe('palm result types declare __envelope', () => {
  test('every palm result exposes __envelope.billing under strict TypeScript', () => {
    expect(fs.existsSync(entryTypes)).toBe(true);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'palm-env-types-'));
    const file = path.join(dir, 'consumer.ts');
    const spec = JSON.stringify(entryTypes.replace(/\.d\.ts$/, ''));
    fs.writeFileSync(file, `
import type { PalmReading, PalmAnswer, PalmCompatibility, PalmWithChart, PalmReportPdf, PalmDeleteResult } from ${spec};
import { PalmErrorCode, InvalidInputError, ValidationError } from ${spec};

export function charge(r: PalmReading, a: PalmAnswer, c: PalmCompatibility, w: PalmWithChart, p: PalmReportPdf, d: PalmDeleteResult) {
  const all = [r, a, c, w, p, d];
  return all.map((x) => x.__envelope?.billing?.charged);
}
export const code: string = PalmErrorCode.INVALID_BIRTH_DETAILS;
export const old: string = PalmErrorCode.BIRTH_DETAILS_INVALID;
export function marker(e: unknown) {
  if (e instanceof InvalidInputError) return [e.code, e.raisedBeforeSend, e instanceof ValidationError];
  return [];
}
`);
    try {
      const result = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--strict', '--noEmit', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--moduleResolution', 'node', file], { encoding: 'utf8' });
      expect(result.stdout + result.stderr).toBe('');
      expect(result.status).toBe(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
