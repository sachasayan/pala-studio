#include "rays.hpp"
RGB gather(V point, V normal, int count, unsigned rng) {
  RGB res{};
  float angle = rand01(rng) * 6.283f;
  for (int j = 0; j < count; j++) {
    V p = point + normal * .003f,
      d = sample(normal, angle + j * 2.39996323f, (j + .5f) / count);
    V throughput[2] = {one, one};
    for (int depth = 0; depth < 4; depth++) {
      float dist = 32;
      int id = hit(p, d, dist);
      bool floor = d.y < -.00001f && (-.01f - p.y) / d.y < dist;
      if (id < 0 && !floor) {
        int x = (int(128 + 40.74366f * atan2f(d.z, d.x))) & 255,
            y = min(127,
                    max(0, int(64 + 40.74366f * asinf(clamp(d.y, -1.f, 1.f)))));
        for (int i = 0; i < 2; i++)
          res.c[i] = res.c[i] + throughput[i] * sky[i][y][x];
        break;
      }
      if (depth == 3)
        break;
      if (floor)
        dist = (-.01f - p.y) / d.y;
      V n = floor ? up : T[id].n;
      if (dot(n, d) > 0)
        n = n * -1;
      p = p + d * dist + n * .002f;
      for (int i = 0; i < 2; i++) {
        V alb = floor ? ground[i] : (T[id].col * .81f + one * .028f);
        throughput[i] = throughput[i] * alb;
        float cos = dot(n, light[i]);
        if (cos <= 0)
          continue;
        float l = 24;
        if (hit(p, light[i], l) < 0)
          res.c[i] = res.c[i] + throughput[i] * energy[i] * cos;
      }
      float azimuth = rand01(rng) * 6.283185f;
      d = sample(n, azimuth, rand01(rng));
    }
  }
  for (auto &c : res.c)
    c = c * (1.f / count);
  return res;
}
int main() {
  auto f = fopen("geo", "rb");
  int n, t;
  fread(&n, 4, 1, f);
  fread(&t, 4, 1, f);
  vector<V> p(n), ns(n), c(n);
  for (auto &v : {&p, &ns, &c})
    fread(v->data(), 12, n, f);
  vector<int> ids(t * 3);
  for (int i = 0; i < t; i++) {
    int j[3];
    fread(j, 4, 3, f);
    for (int k = 0; k < 3; k++)
      ids[i * 3 + k] = j[k];
    V a = p[j[0]], b = p[j[1]], cc = p[j[2]];
    T.push_back({a, b, cc, b - a, cc - a, norm(cross(b - a, cc - a)), c[j[0]],
                 (a + b + cc) * .33333f});
  }
  build(0, t);
  fread(sky, 1, sizeof sky, fopen("sky", "rb"));
  vector<UV> uv(t * 3);
  fread(uv.data(), 8, 3 * t, fopen("uv", "rb"));
  vector<Rect> rect(t);
  fread(rect.data(), 16, t, fopen("rect", "rb"));
  vector<RGB> out(S * S + F * F);
  atomic<int> idx{0};
  vector<thread> pool;
  for (int j = 0; j < 7; j++)
    pool.emplace_back([&]() {
      while (true) {
        int i = idx++;
        if (i >= t + F)
          break;
        if (i >= t) {
          int y = i - t;
          for (int x = 0; x < F; x++) {
            int k = S * S + y * F + x;
            V a{((x + .5f) / F - .5f) * 18, -.01f, ((y + .5f) / F - .5f) * 18};
            out[k] = gather(a, up, 48, k);
          }
          continue;
        }
        Rect q = rect[i];
        auto a = uv[i * 3], b = uv[i * 3 + 1], c1 = uv[i * 3 + 2];
        int *m = &ids[i * 3];
        float det = (b.x - a.x) * (c1.y - a.y) - (b.y - a.y) * (c1.x - a.x);
        if (fabs(det) < 1e-9)
          continue;
        for (int y = q.y + 1; y < q.y + q.h - 1; y++)
          for (int x = q.x + 1; x < q.x + q.w - 1; x++) {
            float X = x + .5f - a.x, Y = y + .5f - a.y;
            float u = (X * (c1.y - a.y) - Y * (c1.x - a.x)) / det,
                  v = (Y * (b.x - a.x) - X * (b.y - a.y)) / det, w = 1 - u - v;
            float du = 1.f * hypotf(c1.y - a.y, c1.x - a.x) / fabs(det),
                  dv = hypotf(b.y - a.y, b.x - a.x) / fabs(det),
                  dw = hypotf(b.y - c1.y, b.x - c1.x) / fabs(det);
            if (u < -du || v < -dv || w < -dw)
              continue;
            u = max(0.f, u);
            v = max(0.f, v);
            w = max(0.f, w);
            float total = u + v + w;
            u /= total;
            v /= total;
            w /= total;
            V pos = p[m[0]] * w + p[m[1]] * u + p[m[2]] * v,
              nrm = norm(ns[m[0]] * w + ns[m[1]] * u + ns[m[2]] * v);
            out[x + S * y] = gather(pos, nrm, 72, x + S * y);
          }
      }
    });
  for (auto &j : pool)
    j.join();
  fwrite(out.data(), sizeof(RGB), out.size(), fopen("maps", "wb"));
}
