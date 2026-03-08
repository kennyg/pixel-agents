/**
 * Generate placeholder furniture sprites, floors.png, and furniture-catalog.json.
 * Run with: node scripts/generate-placeholders.js
 */
const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

const ASSETS_DIR = path.join(__dirname, '..', 'webview-ui', 'public', 'assets');
const FURNITURE_DIR = path.join(ASSETS_DIR, 'furniture');
const TILE_SIZE = 16;

// Color palette for furniture types
const COLORS = {
  desk: { fill: [168, 120, 40], edge: [120, 80, 20], top: [190, 145, 60] },
  chair: { fill: [80, 80, 90], edge: [50, 50, 60], top: [100, 100, 115] },
  storage: { fill: [140, 100, 60], edge: [100, 70, 40], top: [165, 125, 80] },
  electronics: { fill: [60, 60, 70], edge: [30, 30, 40], top: [80, 80, 95] },
  decor: { fill: [80, 130, 80], edge: [50, 90, 50], top: [100, 160, 100] },
  wall: { fill: [200, 190, 170], edge: [160, 150, 130], top: [220, 210, 195] },
  misc: { fill: [150, 150, 160], edge: [110, 110, 120], top: [175, 175, 185] },
};

// Define furniture items to match default-layout.json
// Format: [id, label, category, footprintW, footprintH, isDesk, opts]
const FURNITURE = [
  // Desks
  ['ASSET_17', 'Large Desk', 'desks', 2, 2, true],
  ['ASSET_18', 'Corner Desk', 'desks', 2, 2, true],
  ['ASSET_40', 'Desk', 'desks', 2, 1, true],
  ['ASSET_42', 'Small Desk', 'desks', 1, 1, true],
  // Chairs
  ['ASSET_33', 'Office Chair', 'chairs', 1, 1, false],
  ['ASSET_34', 'Task Chair', 'chairs', 1, 1, false],
  ['ASSET_44', 'Armchair', 'chairs', 1, 1, false],
  ['ASSET_123', 'Stool', 'chairs', 1, 1, false],
  // Electronics
  ['ASSET_49', 'Monitor', 'electronics', 1, 1, false, { canPlaceOnSurfaces: true }],
  ['ASSET_51', 'Laptop', 'electronics', 1, 1, false, { canPlaceOnSurfaces: true }],
  ['ASSET_61', 'Server Rack', 'electronics', 1, 2, false],
  ['ASSET_72', 'Printer', 'electronics', 1, 1, false],
  ['ASSET_83', 'CRT Monitor', 'electronics', 1, 1, false, { canPlaceOnSurfaces: true }],
  ['ASSET_84', 'Keyboard', 'electronics', 1, 1, false, { canPlaceOnSurfaces: true }],
  ['ASSET_NEW_106', 'Desk Lamp', 'electronics', 1, 1, false, { canPlaceOnSurfaces: true }],
  // Storage
  ['ASSET_7', 'Bookshelf', 'storage', 1, 2, false],
  ['ASSET_27_A', 'Filing Cabinet', 'storage', 1, 1, false],
  ['ASSET_90', 'Shelf', 'storage', 2, 1, false],
  ['ASSET_99', 'Storage Box', 'storage', 1, 1, false],
  ['ASSET_100', 'Crate', 'storage', 1, 1, false],
  // Decor
  ['ASSET_41_0_1', 'Potted Plant', 'decor', 1, 1, false],
  ['ASSET_101', 'Floor Plant', 'decor', 1, 1, false],
  ['ASSET_102', 'Vase', 'decor', 1, 1, false],
  ['ASSET_109', 'Rug', 'decor', 2, 2, false],
  ['ASSET_139', 'Coffee Mug', 'decor', 1, 1, false, { canPlaceOnSurfaces: true }],
  // Wall items
  ['ASSET_140', 'Wall Clock', 'wall', 1, 1, false, { canPlaceOnWalls: true }],
  ['ASSET_141', 'Painting', 'wall', 2, 1, false, { canPlaceOnWalls: true }],
  ['ASSET_142', 'Whiteboard', 'wall', 2, 1, false, { canPlaceOnWalls: true }],
  ['ASSET_143', 'Window', 'wall', 2, 2, false, { canPlaceOnWalls: true }],
  // Misc
  ['ASSET_NEW_110', 'Water Cooler', 'misc', 1, 1, false],
  ['ASSET_NEW_111', 'Trash Can', 'misc', 1, 1, false],
  ['ASSET_NEW_112', 'Coat Rack', 'misc', 1, 1, false],
];

function createPNG(width, height, drawFn) {
  const png = new PNG({ width, height });
  // Clear to transparent
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 0;
    png.data[i + 1] = 0;
    png.data[i + 2] = 0;
    png.data[i + 3] = 0;
  }
  drawFn(png);
  return PNG.sync.write(png);
}

function setPixel(png, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= png.width || y < 0 || y >= png.height) return;
  const idx = (y * png.width + x) * 4;
  png.data[idx] = r;
  png.data[idx + 1] = g;
  png.data[idx + 2] = b;
  png.data[idx + 3] = a;
}

function fillRect(png, x, y, w, h, r, g, b, a = 255) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setPixel(png, x + dx, y + dy, r, g, b, a);
    }
  }
}

function drawBorder(png, x, y, w, h, r, g, b) {
  for (let dx = 0; dx < w; dx++) {
    setPixel(png, x + dx, y, r, g, b);
    setPixel(png, x + dx, y + h - 1, r, g, b);
  }
  for (let dy = 0; dy < h; dy++) {
    setPixel(png, x, y + dy, r, g, b);
    setPixel(png, x + w - 1, y + dy, r, g, b);
  }
}

function drawFurniture(png, category, fw, fh) {
  const colors = COLORS[category] || COLORS.misc;
  const w = fw * TILE_SIZE;
  const h = fh * TILE_SIZE;
  const spriteH = png.height;
  const yOff = spriteH - h; // Bottom-align in sprite

  // Fill body
  fillRect(png, 1, yOff + 1, w - 2, h - 2, ...colors.fill);
  // Top highlight
  fillRect(png, 2, yOff + 1, w - 4, Math.max(2, Math.floor(h / 4)), ...colors.top);
  // Border
  drawBorder(png, 0, yOff, w, h, ...colors.edge);

  // Category-specific details
  if (category === 'desks') {
    // Horizontal line for desk surface
    const midY = yOff + Math.floor(h * 0.4);
    for (let x = 2; x < w - 2; x++) setPixel(png, x, midY, ...colors.edge);
  } else if (category === 'chairs') {
    // Seat circle
    const cx = Math.floor(w / 2),
      cy = yOff + Math.floor(h / 2);
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy <= 5) setPixel(png, cx + dx, cy + dy, ...colors.top);
      }
  } else if (category === 'electronics') {
    // Screen glow
    fillRect(png, 3, yOff + 3, Math.max(2, w - 6), Math.max(2, h - 8), 100, 180, 220);
  } else if (category === 'storage') {
    // Shelf lines
    const step = Math.max(4, Math.floor(h / 3));
    for (let sy = yOff + step; sy < yOff + h - 2; sy += step) {
      for (let x = 2; x < w - 2; x++) setPixel(png, x, sy, ...colors.edge);
    }
  } else if (category === 'decor') {
    // Green accent for plants
    fillRect(png, 3, yOff + 2, Math.max(2, w - 6), Math.max(2, Math.floor(h / 2)), 60, 140, 60);
  } else if (category === 'wall') {
    // Frame effect
    fillRect(png, 2, yOff + 2, w - 4, h - 4, 240, 235, 225);
    drawBorder(png, 2, yOff + 2, w - 4, h - 4, ...colors.edge);
  }
}

// Generate floors.png (7 patterns, each 16x16, total 112x16)
function generateFloors() {
  const buf = createPNG(112, 16, (png) => {
    for (let pattern = 0; pattern < 7; pattern++) {
      const ox = pattern * 16;
      const baseGray = 80 + pattern * 20; // Varying brightness

      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          let gray = baseGray;
          switch (pattern) {
            case 0: // Solid
              break;
            case 1: // Checkerboard
              gray += (x + y) % 2 === 0 ? 15 : -15;
              break;
            case 2: // Horizontal stripes
              gray += y % 4 < 2 ? 10 : -10;
              break;
            case 3: // Diagonal
              gray += (x + y) % 4 < 2 ? 12 : -12;
              break;
            case 4: // Grid
              gray += x % 4 === 0 || y % 4 === 0 ? -20 : 5;
              break;
            case 5: // Diamond
              gray += (x + y) % 2 === 0 && (x - y + 16) % 4 < 2 ? 15 : -5;
              break;
            case 6: // Parquet
              gray +=
                (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0
                  ? x % 4 < 2
                    ? 10
                    : -5
                  : y % 4 < 2
                    ? 10
                    : -5;
              break;
          }
          gray = Math.max(40, Math.min(220, gray));
          setPixel(png, ox + x, y, gray, gray, gray);
        }
      }
    }
  });
  fs.writeFileSync(path.join(ASSETS_DIR, 'floors.png'), buf);
  console.log('Created floors.png (7 patterns, 112x16)');
}

// Generate furniture PNGs and catalog
function generateFurniture() {
  const catalog = {
    version: 1,
    timestamp: new Date().toISOString(),
    totalAssets: FURNITURE.length,
    categories: [...new Set(FURNITURE.map((f) => f[2]))],
    assets: [],
  };

  // Ensure directories exist
  for (const cat of catalog.categories) {
    const dir = path.join(FURNITURE_DIR, cat);
    fs.mkdirSync(dir, { recursive: true });
  }

  for (const [id, label, category, fw, fh, isDesk, opts] of FURNITURE) {
    const spriteW = fw * TILE_SIZE;
    // Sprite height: footprint height * TILE_SIZE, plus extra for tall items
    const extraH =
      category === 'storage' && fh >= 2
        ? 8
        : category === 'wall'
          ? 8
          : category === 'electronics' && fh >= 2
            ? 8
            : 0;
    const spriteH = fh * TILE_SIZE + extraH;

    const buf = createPNG(spriteW, spriteH, (png) => {
      drawFurniture(png, category, fw, fh);
    });

    const fileName = `${id.toLowerCase()}.png`;
    const relPath = `furniture/${category}/${fileName}`;
    fs.writeFileSync(path.join(FURNITURE_DIR, category, fileName), buf);

    catalog.assets.push({
      id,
      name: id.toLowerCase(),
      label,
      category,
      file: relPath,
      width: spriteW,
      height: spriteH,
      footprintW: fw,
      footprintH: fh,
      isDesk: isDesk || false,
      canPlaceOnWalls: opts?.canPlaceOnWalls || false,
      canPlaceOnSurfaces: opts?.canPlaceOnSurfaces || false,
      backgroundTiles: 0,
    });
  }

  fs.writeFileSync(
    path.join(FURNITURE_DIR, 'furniture-catalog.json'),
    JSON.stringify(catalog, null, 2),
  );
  console.log(`Created furniture-catalog.json (${catalog.assets.length} assets)`);
  console.log(`Created ${catalog.assets.length} furniture PNGs`);
}

// Run
generateFloors();
generateFurniture();
console.log('Done! Placeholder assets generated.');
