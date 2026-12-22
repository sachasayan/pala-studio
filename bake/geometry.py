import json, struct

m = json.load(open("../assets/model.json"))["parts"][0]
p, n, c = [m["attributes"][k][1] for k in ("position", "normal", "color")]
for i in range(len(p)):
    p[i] -= (-5666, 392.29998779296875, -6352.47998046875)[i % 3]
print(min(p[1::3]), max(p[1::3]))
with open("geo", "wb") as f:
    for data, t in [
        ([len(p) // 3, len(m["index"]) // 3], "I"),
        (p, "f"),
        (n, "f"),
        (c, "f"),
        (m["index"], "I"),
    ]:
        f.write(struct.pack(str(len(data)) + t, *data))
