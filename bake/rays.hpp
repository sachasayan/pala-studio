#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <thread>
#include <vector>
using namespace std;
struct V {
  float x, y, z;
  float &operator[](int k) { return k == 0 ? x : k == 1 ? y : z; }
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(float b) const { return {x * b, y * b, z * b}; }
  V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
};
float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V cross(V a, V b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
V norm(V a) { return a * (1 / sqrtf(max(.0000001f, dot(a, a)))); }
V one{1, 1, 1}, up{0, 1, 0}, key = norm({3, 10, 9});
struct Tri {
  V a, b, c, e, f, n, col, mid;
};
struct Node {
  V lo, hi;
  int start, end, l = -1, r = -1;
};
vector<Tri> T;
vector<Node> B;
int build(int a, int b) {
  Node n{one * 100, one * -100, a, b};
  for (int i = a; i < b; i++)
    for (V v : {T[i].a, T[i].b, T[i].c})
      for (int k = 0; k < 3; k++) {
        n.lo[k] = min(n.lo[k], v[k] - .00001f);
        n.hi[k] = max(n.hi[k], v[k] + .00001f);
      }
  int id = B.size();
  B.push_back(n);
  if (b - a > 6) {
    V s = n.hi - n.lo;
    int k = s.y > s.x ? 1 : 0;
    if (s.z > s[k])
      k = 2;
    int m = (a + b) / 2;
    nth_element(T.begin() + a, T.begin() + m, T.begin() + b,
                [k](auto &i, auto &j) { return i.mid[k] < j.mid[k]; });
    n.l = build(a, m);
    n.r = build(m, b);
    B[id] = n;
  }
  return id;
}
int hit(V p, V d, float &dist) {
  int stack[64] = {0}, top = 1, h = -1;
  V inv{1 / d.x, 1 / d.y, 1 / d.z};
  while (top) {
    auto &n = B[stack[--top]];
    V a = (n.lo - p) * inv, b = (n.hi - p) * inv;
    if (max(max(min(a.x, b.x), min(a.y, b.y)), max(.0f, min(a.z, b.z))) >
        min(min(max(a.x, b.x), max(a.y, b.y)), min(dist, max(a.z, b.z))))
      continue;
    if (n.l >= 0) {
      stack[top++] = n.l;
      stack[top++] = n.r;
      continue;
    }
    for (int j = n.start; j < n.end; j++) {
      auto &t = T[j];
      V v = cross(d, t.f);
      float det = dot(t.e, v);
      if (fabs(det) < 1e-10)
        continue;
      V q = p - t.a;
      float u = dot(q, v) / det;
      if (u < 0 || u > 1)
        continue;
      V w = cross(q, t.e);
      float f = dot(w, d) / det;
      if (f < 0 || u + f > 1)
        continue;
      float l = dot(w, t.f) / det;
      if (l > .0008 && l < dist) {
        h = j;
        dist = l;
      }
    }
  }
  return h;
}
const int S = 1024, F = 384;
struct UV {
  float x, y;
};
struct Rect {
  int x, y, w, h;
};
struct RGB {
  V c[2];
};
V light[2] = {norm({3, 10, 9}), norm({-7, 8, 4})};
V energy[2] = {{1.02, .94, .82}, {1.1, 1.04, .93}};
V ground[2] = {{.125, .135, .15}, {.39, .36, .33}};
V sky[2][128][256];
V axis(V n) { return norm(cross(fabs(n.y) > .94 ? V{1, 0, 0} : up, n)); }
V sample(V n, float a, float r) {
  V x = axis(n), z = cross(n, x);
  return (x * cosf(a) + z * sinf(a)) * sqrtf(r) + n * sqrtf(1 - r);
}
unsigned hash1(unsigned i) {
  i ^= i >> 16;
  i *= 0x7feb352d;
  i ^= i >> 15;
  i *= 0x846ca68b;
  i ^= i >> 16;
  return i;
}
float rand01(unsigned &i) {
  i = hash1(i + 1);
  return (i & 65535) / 65536.f;
}
