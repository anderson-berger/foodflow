import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FONTS } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../css/fonts.css'), 'utf8');
const blocks = css.split('@font-face').slice(1);

describe('fonts.css', () => {
  it('tem um @font-face por fonte da lista', () => {
    expect(blocks).toHaveLength(FONTS.length);
  });

  it.each(FONTS)('$id: font-family é o label + Variable, com swap e arquivo latino', (font) => {
    const block = blocks.find((item) => item.includes(`'${font.label} Variable'`));
    expect(block).toBeDefined();
    expect(block).toContain('font-display: swap');
    expect(block).toContain(`${font.id}-latin-wght-normal.woff2`);
  });
});
