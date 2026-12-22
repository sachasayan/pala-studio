import numpy as np
from pathlib import Path

f = open("geo", "rb")
n, t = np.fromfile(f, np.int32, 2)
p, norm, col = np.fromfile(f, np.float32, n * 9).reshape(3, n, 3)
ix = np.fromfile(f, np.int32, t * 3).reshape(t, 3)
a = p[ix]
d = np.roll(a, -1, axis=1) - a
r = np.linalg.norm(d, axis=2).argmax(1)
u = d[np.arange(t), r]


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=1)[:, None], 1e-8)


u = unit(u)
v = unit(np.cross(unit(np.cross(d[:, 0], d[:, 1])), u))
uv = np.stack([(a * u[:, None, :]).sum(2), (a * v[:, None, :]).sum(2)], axis=2)
uv -= uv.min(1)[:, None, :]
for scale in range(41, 12, -2):
    size = np.ceil(uv.max(1) * scale).astype(int) + 4
    x = y = h = 0
    ofs = np.zeros_like(size)
    for i in np.argsort(-size[:, 1]):
        w, b = size[i]
        if x + w > 1024:
            x = 0
            y += h
            h = 0
        ofs[i] = [x, y]
        x += w
        h = max(h, b)
    if y + h <= 1024:
        break
if y + h > 1024:
    raise ValueError("UV atlas overflow")
print("density", scale, y + h, "area", size.prod(1).sum())
uv = uv * scale + ofs[:, None, :] + 2
uv.astype("f").tofile("uv")
np.column_stack([ofs, size]).astype("i").tofile("rect")
