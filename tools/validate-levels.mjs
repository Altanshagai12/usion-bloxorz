import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const WIDTH = 15;
const HEIGHT = 10;
const EXPECTED_SHA256 = "f30ed31fd4259c336a7ecdd4870ab4f74b13c7c17055e9e6cc8a045eac6406fe";
const EXPECTED_CODES = [
  "780464", "290299", "918660", "520967", "028431", "524383", "189493",
  "499707", "074355", "300590", "291709", "958640", "448106", "210362",
  "098598", "000241", "683596", "284933", "119785", "543019", "728724",
  "987319", "293486", "088198", "250453", "426329", "660141", "769721",
  "691859", "280351", "138620", "879021", "614955",
];
const VALID_TILES = new Set([" ", "b", "e", "f", "h", "k", "l", "q", "r", "s", "v"]);
const BRIDGES = new Set(["k", "l", "q", "r"]);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "levels", "levels.json");
const raw = await readFile(file);
const pack = JSON.parse(raw.toString("utf8"));
const failures = [];

const digest = createHash("sha256").update(raw).digest("hex");
if (digest !== EXPECTED_SHA256) {
  failures.push(`Canonical data hash changed: ${digest}`);
}
if (!Array.isArray(pack.levels) || pack.levels.length !== 33) {
  failures.push(`Expected 33 stages, got ${pack.levels?.length ?? 0}.`);
}

for (const [offset, level] of (pack.levels ?? []).entries()) {
  const stage = offset + 1;
  const fail = (message) => failures.push(`Stage ${stage}: ${message}`);
  if (String(level.code).padStart(6, "0") !== EXPECTED_CODES[offset]) fail("wrong passcode.");
  if (!Array.isArray(level.tiles) || level.tiles.length !== HEIGHT) {
    fail(`expected ${HEIGHT} rows.`);
    continue;
  }
  if (level.tiles.some((row) => row.length !== WIDTH)) fail(`every row must be ${WIDTH} cells.`);
  for (const tile of level.tiles.join("")) {
    if (!VALID_TILES.has(tile)) fail(`unknown tile ${JSON.stringify(tile)}.`);
  }
  if (level.tiles.join("").split("e").length - 1 !== 1) fail("must have exactly one goal.");
  const [spawnX, spawnY] = level.spawn ?? [];
  if (!Number.isInteger(spawnX) || !Number.isInteger(spawnY) || !level.tiles[spawnY]?.[spawnX]?.trim()) {
    fail("spawn must point to a floor tile.");
  }

  for (const [rawIndex, actions] of Object.entries(level.switches ?? {})) {
    // The original Flash data stores trigger indexes column-major: x * 10 + y.
    const index = Number(rawIndex);
    const x = Math.floor(index / HEIGHT);
    const y = index % HEIGHT;
    if (!["s", "h"].includes(level.tiles[y]?.[x])) fail(`switch ${rawIndex} is not on s/h.`);
    for (const [bridgeX, bridgeY, mode] of actions) {
      if (!BRIDGES.has(level.tiles[bridgeY]?.[bridgeX])) fail(`switch ${rawIndex} targets a non-bridge.`);
      if (!["on", "off", "onoff"].includes(mode)) fail(`switch ${rawIndex} has invalid mode ${mode}.`);
    }
  }

  for (const [rawIndex, destinations] of Object.entries(level.splits ?? {})) {
    const index = Number(rawIndex);
    const x = Math.floor(index / HEIGHT);
    const y = index % HEIGHT;
    if (level.tiles[y]?.[x] !== "v") fail(`split ${rawIndex} is not on v.`);
    if (!Array.isArray(destinations) || destinations.length !== 4) {
      fail(`split ${rawIndex} needs two destinations.`);
      continue;
    }
    for (let i = 0; i < 4; i += 2) {
      const [dx, dy] = destinations.slice(i, i + 2);
      if (!level.tiles[dy]?.[dx]?.trim()) fail(`split ${rawIndex} destination is void.`);
    }
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  const switchCount = pack.levels.reduce((sum, level) => sum + Object.keys(level.switches ?? {}).length, 0);
  const splitCount = pack.levels.reduce((sum, level) => sum + Object.keys(level.splits ?? {}).length, 0);
  console.log(`OK: canonical 33 stages, ${switchCount} switches, ${splitCount} split triggers.`);
}
