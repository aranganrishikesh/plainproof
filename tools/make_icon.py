"""Render Plainproof's logo to app/plainproof.ico and app/icon-256.png (pure Python, no dependencies)."""
import struct, zlib, math, os
def render(size, ss=4):
    N = size * ss; px = [[(0, 0, 0, 0)] * N for _ in range(N)]
    def inside_rr(x, y, x0, y0, x1, y1, r):
        cx = min(max(x, x0 + r), x1 - r); cy = min(max(y, y0 + r), y1 - r)
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    def seg_d(px_, py, ax, ay, bx, by):
        dx, dy = bx - ax, by - ay; t = max(0, min(1, ((px_ - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
        return math.hypot(px_ - (ax + t * dx), py - (ay + t * dy))
    # The letter P: stem, top bar, a bowl of radius 8 centred on (34, 26), bottom bar.
    arc = [(34 + 8 * math.sin(math.pi * k / 16), 26 - 8 * math.cos(math.pi * k / 16)) for k in range(17)]
    F = [((22, 46), (22, 18)), ((22, 18), (34, 18)), ((34, 34), (22, 34))] + list(zip(arc, arc[1:]))
    sq = [(34 + i * 0.5, 47 - 4 * math.sin((i * 0.5) / 4 * math.pi) * 1.0 - (i * 0.5) * 0.25) for i in range(33)]
    for j in range(N):
        for i in range(N):
            x, y = (i + .5) / N * 64, (j + .5) / N * 64
            if not inside_rr(x, y, 2, 2, 62, 62, 16): continue
            c = (60, 63, 214, 255)
            if min(seg_d(x, y, *a, *b) for a, b in F) <= 3: c = (255, 255, 255, 255)
            elif min(seg_d(x, y, *sq[k], *sq[k + 1]) for k in range(len(sq) - 1)) <= 1.75: c = (244, 154, 134, 255)
            px[j][i] = c
    out = []
    for j in range(size):
        row = []
        for i in range(size):
            acc = [0, 0, 0, 0]
            for b in range(ss):
                for a in range(ss):
                    r, g, bl, al = px[j * ss + b][i * ss + a]
                    acc[0] += r * al; acc[1] += g * al; acc[2] += bl * al; acc[3] += al
            a = acc[3] / (ss * ss)
            row.append((int(acc[0] / acc[3]) if acc[3] else 0, int(acc[1] / acc[3]) if acc[3] else 0, int(acc[2] / acc[3]) if acc[3] else 0, int(a)))
        out.append(row)
    return out
def png(img):
    h, w = len(img), len(img[0])
    raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in img)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
sizes = [16, 32, 48, 256]
pngs = [png(render(s, 4 if s < 256 else 2)) for s in sizes]
hdr = struct.pack("<HHH", 0, 1, len(sizes)); off = 6 + 16 * len(sizes); entries = b""
for s, p in zip(sizes, pngs):
    entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(p), off); off += len(p)
dest = os.path.join(os.path.dirname(__file__), "..", "app", "plainproof.ico")
open(dest, "wb").write(hdr + entries + b"".join(pngs))
open(os.path.join(os.path.dirname(__file__), "..", "app", "icon-256.png"), "wb").write(pngs[-1])
print("wrote", dest)
