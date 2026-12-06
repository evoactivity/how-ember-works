/**
 * GLSL shared by the wall and the floor. Both need to know which region of the
 * heap a cell belongs to, and both draw anti-aliased grid lines.
 */
export const MAX_REGIONS = 8;

const COMMON = /* glsl */ `
  #define MAX_REGIONS ${MAX_REGIONS}

  // Each region is (start address, end address, kind).
  // Kind 1 is a shared routine and kind 2 is a template.
  uniform vec3 uRegions[MAX_REGIONS];
  uniform int uRegionCount;
  uniform float uWriteHead;

  uniform vec3 uColorFog;
  uniform float uFogDensity;

  float regionKind(float address) {
    float kind = 0.0;
    for (int index = 0; index < MAX_REGIONS; index++) {
      if (index >= uRegionCount) break;
      vec3 region = uRegions[index];
      if (address >= region.x && address < region.y) kind = region.z;
    }
    return kind;
  }

  // The light that the lit cells of the bottom row throw on a column of the wall
  // or a strip of the floor. \`x\` is measured in cells. \`spread\` is how far the
  // light has travelled, because light fans out sideways as it goes.
  // Returns (light from shared routines, light from written template cells).
  vec2 glowFromBottomRow(float x, float spread) {
    vec2 glow = vec2(0.0);
    for (int index = 0; index < MAX_REGIONS; index++) {
      if (index >= uRegionCount) break;
      vec3 region = uRegions[index];
      float end = region.z > 1.5 ? min(region.y, uWriteHead) : region.y;
      if (end <= region.x) continue;

      float outside = max(region.x - x, x - end);
      float amount = 1.0 - smoothstep(-spread * 0.25, spread, outside);

      if (region.z > 1.5) glow.y = max(glow.y, amount);
      else glow.x = max(glow.x, amount);
    }
    return glow;
  }

  // 1 on a grid line and 0 away from it, with an edge one pixel soft.
  float gridLine(vec2 position, float thickness) {
    vec2 pixels = min(fract(position), 1.0 - fract(position)) / fwidth(position);
    return 1.0 - smoothstep(0.0, thickness, min(pixels.x, pixels.y));
  }

  // Lines fade out before they get thinner than a pixel, which would shimmer.
  float lineFade(vec2 position) {
    vec2 footprint = fwidth(position);
    return 1.0 - smoothstep(0.12, 0.45, max(footprint.x, footprint.y));
  }

  float fogAmount(vec3 world) {
    float distanceToCamera = length(world - cameraPosition);
    return 1.0 - exp(-pow(distanceToCamera * uFogDensity, 1.6));
  }
`;

/**
 * Fills the whole frame behind everything else with the colour of the fog, so
 * that the wall and the floor fade into the empty space around them.
 */
export const BACKDROP_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

export const BACKDROP_FRAGMENT = /* glsl */ `
  uniform vec3 uColorFog;

  void main() {
    gl_FragColor = vec4(uColorFog, 1.0);
  }
`;

export const WALL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;

  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const WALL_FRAGMENT = /* glsl */ `
  ${COMMON}

  uniform sampler2D uWords;
  uniform sampler2D uGlyphs;
  uniform vec2 uGrid;
  uniform vec2 uCellSize;
  uniform float uDataRows;
  uniform float uProgramCounter;
  uniform float uProgramCounterSize;
  uniform float uMarker;
  uniform float uEmptyCells;
  uniform float uTime;
  uniform float uMirror;

  uniform vec3 uColorSurface;
  uniform vec3 uColorLine;
  uniform vec3 uColorDormant;
  uniform vec3 uColorEmber;
  uniform vec3 uColorAmber;

  varying vec2 vUv;
  varying vec3 vWorld;

  float hash(vec2 position) {
    return fract(sin(dot(position, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 cell = vUv * uGrid;
    vec2 id = floor(cell);
    vec2 local = fract(cell);
    vec2 footprint2 = fwidth(cell);
    // How many cells fit in one pixel. Small when the camera is close.
    float footprint = max(footprint2.x, footprint2.y);
    float address = id.y * uGrid.x + id.x;

    float kind = regionKind(address);
    float isShared = (kind > 0.5 && kind < 1.5) ? 1.0 : 0.0;
    float written = 0.0;
    float heat = 0.0;

    if (kind > 1.5) {
      float behindHead = uWriteHead - address;
      written = clamp(behindHead, 0.0, 1.0);
      heat = written * exp(-max(behindHead - 1.0, 0.0) * 0.45);
    }

    float isLit = max(isShared, written);
    float close = 1.0 - smoothstep(0.1, 0.4, footprint);

    // The surface of the slab, with a little variation from cell to cell.
    vec3 color = uColorSurface * mix(1.0, 0.65 + 0.7 * hash(id), close);

    float minor = gridLine(cell, 1.0) * lineFade(cell);
    float major = gridLine(cell / 16.0, 1.2) * lineFade(cell / 16.0);
    float coarse = gridLine(cell / 256.0, 1.6) * lineFade(cell / 256.0);
    // No line is drawn along the foot of the wall. That line would lie on the
    // edge of the wall itself, where half of it is cut off and the rest crawls
    // when the camera moves.
    float clearOfFoot = smoothstep(0.5, 2.5, cell.y / footprint2.y);
    color += uColorLine * (minor * 0.5 + major * 0.45 + coarse * 0.6) * clearOfFoot;

    // The marker for the instruction the machine is about to run: a steady
    // outline around all of its cells, with a point of light that travels round it.
    //
    // The outline is drawn two pixels inside the rectangle the cells make. On the
    // rectangle's own edge, the bottom of the outline would lie on the bottom edge
    // of the wall, where half of it is cut off and the rest breaks into dashes.
    float markerOutline = 0.0;
    float markerLight = 0.0;

    if (uProgramCounter >= 0.0) {
      vec2 low = vec2(mod(uProgramCounter, uGrid.x), floor(uProgramCounter / uGrid.x));
      vec2 high = low + vec2(uProgramCounterSize, 1.0);

      // The distance in pixels from the edge of the rectangle. Negative inside it.
      vec2 outside = max(low - cell, cell - high) / footprint2;
      float fromRectangle = length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0);

      if (fromRectangle < 0.0 && fromRectangle > -10.0) {
        // How far round the outline this point is, clockwise from the top left corner.
        vec2 size = (high - low) * uCellSize;
        vec2 point = clamp((cell - low) * uCellSize, vec2(0.0), size);
        float toLeft = point.x;
        float toRight = size.x - point.x;
        float toBottom = point.y;
        float toTop = size.y - point.y;
        float along;

        if (toTop <= min(min(toLeft, toRight), toBottom)) along = point.x;
        else if (toRight <= min(toLeft, toBottom)) along = size.x + toTop;
        else if (toBottom <= toLeft) along = size.x + size.y + toRight;
        else along = 2.0 * size.x + size.y + toBottom;

        float perimeter = 2.0 * (size.x + size.y);
        float head = fract(uTime * 0.36) * perimeter;
        float behind = mod(head - along + perimeter, perimeter);
        // Bright at the head, with a tail that fades behind it and a soft front edge.
        markerLight = exp(-behind * 1.5) + exp(-(perimeter - behind) * 16.0);

        // The line is thin where it is dim and several pixels thick where the
        // light is. The bloom pass works at half the resolution and keeps only
        // what is bright. A thin bright line that is tilted against the rows of
        // pixels falls in and out of what it keeps, and the glow breaks into
        // patches. A thick one always fills at least one of its rows.
        //
        // It is thick wherever it is bright enough to bloom, and grows inwards,
        // so that it never reaches the edge of the rectangle.
        float thick = smoothstep(0.06, 0.2, markerLight);
        float halfWidth = mix(0.7, 2.4, thick);
        float softness = mix(1.2, 1.8, thick);
        float fromLine = abs(fromRectangle + halfWidth + softness + 0.5);

        markerOutline = (1.0 - smoothstep(halfWidth, halfWidth + softness, fromLine)) *
          lineFade(cell) * uMarker;
      }
    }

    // A lit cell is a filled rectangle with a brighter rim.
    vec2 inset = smoothstep(vec2(0.0), vec2(0.05, 0.11), local) *
      smoothstep(vec2(0.0), vec2(0.05, 0.11), 1.0 - local);
    float body = mix(0.8, inset.x * inset.y, close);

    // The rim lies just inside the cell and fades to nothing at the cell's edge.
    // A rim that was brightest exactly on the edge would stop dead where a lit cell
    // meets an unlit one, and that hard step crawls along the line when the camera moves.
    vec2 edgePixels = min(local, 1.0 - local) / footprint2;
    float fromCellEdge = min(edgePixels.x, edgePixels.y);
    // It is at full strength across more than a pixel. A thinner line changes
    // brightness as it crosses rows of pixels, and the bloom makes that visible.
    float rim = smoothstep(0.0, 1.0, fromCellEdge) * (1.0 - smoothstep(2.2, 3.4, fromCellEdge)) *
      lineFade(cell) * (1.0 - markerOutline);

    color += uColorDormant * isShared * (body * 0.11 + rim * 0.5);
    color += uColorEmber * written * (body * (0.18 + heat * 0.75) + rim * (0.9 + heat * 0.6));

    // Light from the lit rows spills up the wall. From far away this is all that
    // can be seen of them, so it is what the camera steers towards.
    float rowsAbove = cell.y - uDataRows;
    if (rowsAbove > 0.0) {
      vec2 glow = glowFromBottomRow(cell.x, 0.5 + rowsAbove * 1.1);
      // The wide haze matters only from far away, where the rows are too thin to see.
      float haze = exp(-rowsAbove * 0.05) * 0.2 * smoothstep(0.04, 0.3, footprint);
      // The light starts from nothing at the top of the lit row, so there is no hard step there.
      float spill = (exp(-rowsAbove * 0.55) * 0.5 + haze) * smoothstep(0.0, 0.15, rowsAbove);

      color += uColorDormant * glow.x * spill * 0.6;
      color += uColorEmber * glow.y * spill * 0.42;
    }

    // The eight hexadecimal digits of the cell's value.
    //
    // The texture's level of detail must come from how fast the cell coordinate
    // changes, which is smooth everywhere. The position inside a digit jumps from
    // one digit to the next, and a derivative taken inside a branch is undefined
    // at the branch's edge. Either would draw thin lines around the digits.
    vec2 glyphScale = vec2(0.5, 1.0) / vec2(0.82, 0.366);
    vec2 glyphDx = dFdx(cell) * glyphScale;
    vec2 glyphDy = dFdy(cell) * glyphScale;
    float textVisible = 1.0 - smoothstep(0.03, 0.075, footprint);
    if (textVisible > 0.001) {
      vec2 box = (local - vec2(0.09, 0.317)) / vec2(0.82, 0.366);

      if (box.x > 0.0 && box.x < 1.0 && box.y > 0.0 && box.y < 1.0) {
        float slot = floor(box.x * 8.0);
        vec4 bytes = vec4(0.0);

        if (id.y < uDataRows && isLit > 0.5) {
          vec2 wordUv = (id + 0.5) / vec2(uGrid.x, uDataRows);
          bytes = floor(texture2D(uWords, wordUv) * 255.0 + 0.5);
        }

        float byte = slot < 2.0 ? bytes.r : slot < 4.0 ? bytes.g : slot < 6.0 ? bytes.b : bytes.a;
        float digit = mod(slot, 2.0) < 0.5 ? floor(byte / 16.0) : mod(byte, 16.0);

        // Leading zeros are drawn dimmer, so the significant digits stand out.
        float firstSignificant =
          bytes.r >= 16.0 ? 0.0 : bytes.r > 0.0 ? 1.0 :
          bytes.g >= 16.0 ? 2.0 : bytes.g > 0.0 ? 3.0 :
          bytes.b >= 16.0 ? 4.0 : bytes.b > 0.0 ? 5.0 :
          bytes.a >= 16.0 ? 6.0 : 7.0;
        float significant = step(firstSignificant, slot);

        // Stay clear of the edges of a digit's tile, where its neighbour would bleed in.
        vec2 glyphUv = vec2((digit + clamp(fract(box.x * 8.0), 0.07, 0.93)) / 16.0, box.y);
        float ink = textureGrad(uGlyphs, glyphUv, glyphDx, glyphDy).r;

        // The zeros of an empty cell are faint, and a little less faint when a
        // scene is showing the empty cells themselves.
        vec3 inkColor = mix(uColorLine * 0.9, uColorDormant, uEmptyCells * 0.25);
        float strength = mix(0.24, 0.34, uEmptyCells);

        if (written > 0.5) {
          // Freshly written digits are a warm white, and cool to amber.
          inkColor = mix(mix(uColorEmber, uColorAmber, 0.45), vec3(1.0, 0.9, 0.74), heat);
          strength = mix(0.3, 1.35 + heat * 0.9, significant);
        } else if (isShared > 0.5) {
          inkColor = uColorDormant;
          strength = mix(0.35, 1.25, significant);
        }

        color += inkColor * ink * strength * textVisible;
      }
    }

    color += uColorAmber * markerOutline * (0.5 + markerLight * 1.7);

    color = mix(color, uColorFog, fogAmount(vWorld));

    // The copy below the floor is the wall's reflection, and fades with depth.
    if (uMirror > 0.5) color *= 0.55 * exp(vWorld.y * 0.3);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const FLOOR_VERTEX = /* glsl */ `
  varying vec3 vWorld;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const FLOOR_FRAGMENT = /* glsl */ `
  ${COMMON}

  uniform vec3 uColorSurface;
  uniform vec3 uColorLine;
  uniform vec3 uColorDormant;
  uniform vec3 uColorEmber;

  varying vec3 vWorld;

  void main() {
    vec2 tile = vWorld.xz;
    float lines = gridLine(tile, 1.0) * lineFade(tile) * 0.22 +
      gridLine(tile / 16.0, 1.2) * lineFade(tile / 16.0) * 0.3;
    // No line is drawn where the floor meets the wall, for the same reason as on the wall.
    lines *= smoothstep(0.5, 2.5, vWorld.z / fwidth(vWorld.z));

    // Light from the bottom row of the wall falls on the floor in front of it.
    vec2 glow = glowFromBottomRow(vWorld.x, 0.5 + vWorld.z * 1.1);
    // The light starts from nothing at the foot of the wall. A bright line exactly
    // where the wall meets the floor would crawl when the camera moves.
    float spill = (exp(-vWorld.z * 0.6) * 0.6 + exp(-vWorld.z * 0.09) * 0.08) *
      smoothstep(0.0, 0.14, vWorld.z);

    vec3 color = uColorSurface * 0.35 + uColorLine * lines * 0.7;
    color += uColorDormant * glow.x * spill * 0.35;
    color += uColorEmber * glow.y * spill * 0.8;

    float fog = fogAmount(vWorld);
    color = mix(color, uColorFog, fog);

    // The floor is glossy. Some of the reflection underneath shows through it.
    gl_FragColor = vec4(color, mix(0.72, 1.0, fog));
  }
`;

export const EMBERS_VERTEX = /* glsl */ `
  attribute vec4 aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uCentre;
  uniform vec3 uBox;

  varying float vSeed;
  varying float vFade;

  void main() {
    vec3 start = aSeed.xyz * uBox;
    start.y += uTime * (0.5 + aSeed.w * 1.4);
    start.x += sin(uTime * 0.35 + aSeed.w * 40.0) * 1.2;
    start.z += cos(uTime * 0.27 + aSeed.w * 23.0) * 0.8;

    // The sparks repeat in a box that follows the camera, so there are always some in view.
    vec3 world = uCentre + mod(start - uCentre + uBox * 0.5, uBox) - uBox * 0.5;

    vec4 view = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * view;

    // Sparks are born at the base of the wall and die out as they rise.
    float life = exp(-max(world.y, 0.0) * 0.022);
    float inFront = smoothstep(0.2, 1.5, world.z);
    float edge = 1.0 - smoothstep(0.35, 0.5, length((world - uCentre) / uBox));

    vSeed = aSeed.w;
    vFade = life * inFront * edge * step(0.0, world.y);
    gl_PointSize = (1.5 + aSeed.w * 5.0) * uPixelRatio * (28.0 / -view.z);
  }
`;

export const EMBERS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorEmber;
  uniform vec3 uColorAmber;

  varying float vSeed;
  varying float vFade;

  void main() {
    float distanceFromCentre = length(gl_PointCoord - 0.5) * 2.0;
    float glow = pow(max(1.0 - distanceFromCentre, 0.0), 2.2);
    float flicker = 0.55 + 0.45 * sin(uTime * (2.0 + vSeed * 5.0) + vSeed * 90.0);
    vec3 color = mix(uColorEmber, uColorAmber, vSeed) * (1.2 + vSeed * 2.5);

    gl_FragColor = vec4(color * glow * flicker * vFade, 1.0);
  }
`;
