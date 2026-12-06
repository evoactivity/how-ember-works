import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from 'three';

export const MONO_FONT = '"JetBrains Mono Variable", ui-monospace, monospace';

const HEX_DIGITS = '0123456789ABCDEF';
const GLYPH_WIDTH = 64;
const GLYPH_HEIGHT = 96;

/**
 * The sixteen hexadecimal digits in one row, white on black. The wall shader
 * picks a digit by its position in the row.
 */
export function createGlyphAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = GLYPH_WIDTH * HEX_DIGITS.length;
  canvas.height = GLYPH_HEIGHT;

  const context = get2dContext(canvas);
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = `500 88px ${MONO_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  [...HEX_DIGITS].forEach((digit, index) => {
    context.fillText(digit, (index + 0.5) * GLYPH_WIDTH, GLYPH_HEIGHT * 0.54);
  });

  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;

  return texture;
}

export interface Label {
  texture: CanvasTexture;
  /** Width divided by height. */
  aspect: number;
}

/**
 * One line of small capitals for a label that floats in the scene. It has a dark
 * backing, so that it can be read over the digits of the cells behind it.
 */
export function createLabel(text: string): Label {
  const height = 64;
  const padding = 18;
  const font = `500 38px ${MONO_FONT}`;
  const canvas = document.createElement('canvas');
  const context = get2dContext(canvas);

  context.font = font;
  context.letterSpacing = '4px';
  canvas.width = Math.ceil(context.measureText(text).width) + padding * 2;
  canvas.height = height;

  // Resizing a canvas resets its drawing state.
  context.fillStyle = 'rgb(18 14 12 / 92%)';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = font;
  context.letterSpacing = '4px';
  context.fillStyle = '#fff';
  context.textBaseline = 'middle';
  context.fillText(text, padding, height / 2 + 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;

  return { texture, aspect: canvas.width / canvas.height };
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw text into a canvas.');
  return context;
}
