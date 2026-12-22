import numpy as np

with open("sky", "wb") as f:
    for id, scale, angle in [("studio", 2.9, 0), ("courtyard", 0.65, 2.61)]:
        a = np.fromfile(id + ".raw", "f").reshape(512, 1024, 4)[:, :, :3].copy()
        y, x = np.unravel_index(a.mean(2).argmax(), a.shape[:2])
        if id != "studio":
            a = np.roll(a, round(512 + angle * 512 / np.pi - x), axis=1)
        a *= scale
        a = np.maximum(0, a)
        sky = a / np.maximum(1, a.max(2, keepdims=True) / 3.2)
        sky = sky.reshape(128, 4, 256, 4, 3).mean((1, 3))
        sky += np.float32([0.08, 0.09, 0.12] if id == "studio" else [0.028, 0.03, 0.04])
        print(id, sky[64:].mean((0, 1)))
        sky.astype("f").tofile(f)
