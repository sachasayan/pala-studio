import fs from "node:fs";
import assert from "node:assert/strict";
import { endianness } from "node:os";

assert.equal(endianness(), "LE");
const data = JSON.parse(fs.readFileSync("assets/model.json", "utf8"));
const encode = (array) => Buffer.from(array.buffer).toString("base64");
const baked = (file) => fs.readFileSync("assets/baked/" + file, "base64");
const origin = Float32Array.of(-5666, 392.3, -6352.48);
assert.equal(
  data.parts.reduce((count, p) => count + p.index.length, 0),
  30000,
);
assert.equal(data.noise.length, 256 * 256 * 4);
data.noise = encode(Uint8Array.from(data.noise));
const corners = data.parts[0].index.length;
for (const part of data.parts) {
  const count = part.attributes.position[1].length / 3;
  assert(
    part.index.every(
      (i) => Number.isInteger(i) && i >= 0 && i < count && i < 65536,
    ),
  );
  part.index = encode(Uint16Array.from(part.index));
  for (const [name, [size, values]] of Object.entries(part.attributes)) {
    assert.equal(values.length, count * size);
    const arr = Float32Array.from(values);
    // Local positions keep GPU precision. aExtra retains the weathering origin.
    if (name === "position")
      for (let i = 0; i < arr.length; i++) arr[i] -= origin[i % 3];
    part.attributes[name] = [size, encode(arr)];
  }
}
data.uv = baked("uv.bin");
assert.equal(Buffer.from(data.uv, "base64").length, corners * 2 * 4);
data.lights = ["studio", "courtyard"].map((id) => ({
  shadow: baked(id + "-shadow.png"),
  hdr: baked(id + "-hdr.bin"),
  body: baked(id + "-body.png"),
  floor: baked(id + "-floor.png"),
}));
fs.writeFileSync("src/packed.json", JSON.stringify(data));
