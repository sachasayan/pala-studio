#include "rays.hpp"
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
  const int W = 512;
  vector<float> pix(W * W * 2);
  atomic<int> idx{0};
  vector<thread> pool;
  for (int j = 0; j < 7; j++)
    pool.emplace_back([&]() {
      while (true) {
        int i = idx++;
        if (i >= W * W)
          break;
        V p{((i % W + .5f) / W - .5f) * 18, -.009f,
            ((i / W + .5f) / W - .5f) * 18};
        float radius[] = {.365f, .059f};
        for (int k = 0; k < 2; k++) {
          int N = k == 0 ? 72 : 30;
          float v = 0;
          for (int j = 0; j < N; j++) {
            V d = norm(
                light[k] +
                (sample(light[k], 2.39996323f * j + hash1(i) % 1024 * .006f,
                        (j + .5f) / N) -
                 light[k]) *
                    radius[k]);
            float l = 24;
            if (hit(p, d, l) < 0)
              v++;
          }
          pix[i * 2 + k] = v / N;
        }
      }
    });
  for (auto &j : pool)
    j.join();
  fwrite(pix.data(), 4, pix.size(), fopen("softness", "wb"));
}
