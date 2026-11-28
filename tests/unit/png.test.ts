import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../../src/server/lib/png';

describe('decodePng', () => {
  it('decodes the payslip watermark into colour and alpha planes', () => {
    const img = decodePng(readFileSync('public/images/nevon-watermark.png'));
    expect([img.width, img.height]).toEqual([1024, 175]);
    expect(img.rgb.length).toBe(1024 * 175 * 3);
    expect(img.alpha?.length).toBe(1024 * 175);
    expect(img.alpha!.some(a => a === 0) && img.alpha!.some(a => a === 255)).toBe(true);
  });
  it('rejects non-PNG data', () => {
    expect(() => decodePng(Buffer.from('%PDF-1.4 not a png'))).toThrow('Not a PNG');
  });
});
