import numpy as np, zlib
from pathlib import Path
from PIL import Image
from io import BytesIO


def png(a):
    st = BytesIO()
    Image.fromarray(np.clip(np.sqrt(a / 2.5) * 255, 0, 255).astype(np.uint8)).save(
        st, format="PNG"
    )
    return st.getvalue()


out = Path("../assets/baked")
out.mkdir(exist_ok=True)
(np.fromfile("uv", "f") / 1024).astype("f").tofile(out / "uv.bin")
soft = np.fromfile("softness", "f").reshape(512, 512, 2)
for ax in [0, 1, 0, 1]:
    soft = (soft * 2 + np.roll(soft, 1, ax) + np.roll(soft, -1, ax)) / 4
M = np.fromfile("maps", "f").reshape(-1, 2, 3)
print("min/max", M.min(), M.max(), M.mean((0, 2)))
R = np.fromfile("rect", "i").reshape(-1, 4)
A = M[: 1024**2].reshape(1024, 1024, 2, 3)
floor = M[1024**2 :].reshape(384, 384, 2, 3)
valid = A.sum((2, 3)) > 0
# The first bake used four light rigs to identify covered texels. Preserve
# the dark texels visible only to the retired rigs for this exact UV layout.
reference = Path("../assets/coverage.bin")
uv = (np.fromfile("uv", "f") / 1024).astype("f")
if reference.exists() and zlib.crc32(uv.tobytes()) == 158737836:
    mask = np.frombuffer(zlib.decompress(reference.read_bytes()), dtype="u1")
    valid |= np.unpackbits(mask).reshape(valid.shape).astype(bool)
ids = np.zeros((1024, 1024), int)
for i, (x, y, w, h) in enumerate(R):
    ids[y : y + h, x : x + w] = i + 1


def spread(a, mask, passes, dilate):
    for j in range(passes):
        for ax in [0, 1]:
            val = a * 2
            wgt = mask.astype("f") * 2
            for sign in [-1, 1]:
                off = np.roll(ids, sign, ax) == ids
                use = off & np.roll(mask, sign, ax)
                val += np.roll(a, sign, ax) * use[:, :, None, None]
                wgt += use
            if dilate:
                take = (~mask) & (wgt > 0)
                a[take] = val[take] / wgt[take, None, None]
                mask |= take
            else:
                a[mask] = val[mask] / wgt[mask, None, None]


spread(A, valid, 1, False)
spread(A, valid, 3, True)
for i, (name, scale, angle) in enumerate(
    [("studio", 2.9, 0), ("courtyard", 0.65, 2.61)]
):
    a = np.fromfile(name + ".raw", "f").reshape(512, 1024, 4)[:, :, :3].copy()
    y, x = np.unravel_index(a.mean(2).argmax(), a.shape[:2])
    if i:
        a = np.roll(a, round(512 + angle * 512 / np.pi - x), axis=1)
    a *= scale
    a = np.maximum(0, a)
    e = np.clip(np.ceil(np.log2(np.maximum(0.00001, a.max(2)))), -15, 14)
    im = np.dstack([a * 255 / 2 ** e[:, :, None], e + 16]).clip(0, 255).astype("uint8")
    v = floor[:, :, i]
    for ax in [0, 1, 0, 1]:
        v = (v * 2 + np.roll(v, 1, ax) + np.roll(v, -1, ax)) / 4
    (out / f"{name}-shadow.png").write_bytes(png(soft[:, :, i] * 2.5))
    (out / f"{name}-hdr.bin").write_bytes(zlib.compress(im.tobytes()))
    (out / f"{name}-body.png").write_bytes(png(A[:, :, i]))
    (out / f"{name}-floor.png").write_bytes(png(v))
