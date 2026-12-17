import { describe, expect, it } from 'vitest';
import { clampFontSize, clampZoom, DEFAULT_FONT_SIZE, DEFAULT_ZOOM } from './fonts';

describe('clampZoom', () => {
  it('rounds to the nearest step and keeps values within 50-300%', () => {
    expect(clampZoom(110)).toBe(110);
    expect(clampZoom(114)).toBe(110);
    expect(clampZoom(115)).toBe(120);
    expect(clampZoom(44)).toBe(50);
    expect(clampZoom(310)).toBe(300);
  });

  it('falls back to the default for non-finite values', () => {
    expect(clampZoom(Number.NaN)).toBe(DEFAULT_ZOOM);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(DEFAULT_ZOOM);
  });
});

describe('clampFontSize', () => {
  it('rounds and keeps sizes within 8-48', () => {
    expect(clampFontSize(14)).toBe(14);
    expect(clampFontSize(14.6)).toBe(15);
    expect(clampFontSize(2)).toBe(8);
    expect(clampFontSize(99)).toBe(48);
  });

  it('falls back to the default for non-finite values', () => {
    expect(clampFontSize(Number.NaN)).toBe(DEFAULT_FONT_SIZE);
  });
});
