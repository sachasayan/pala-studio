import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { FloatType } from "three";
import fs from "node:fs";
for (const id of ["studio", "courtyard"]) {
  const d = fs.readFileSync("../assets/" + id + ".exr");
  const t = new EXRLoader()
    .setDataType(FloatType)
    .parse(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
  console.log(t.width, t.height, t.data.length);
  fs.writeFileSync(id + ".raw", Buffer.from(t.data.buffer));
}
