"""生成声途 PWA 图标：蓝紫渐变圆角方块 + 白色音符 (纯标准库，无外部依赖)"""
import math
import struct
import zlib

def make_png(size, path):
    # 圆角矩形 alpha + 对角渐变背景
    radius = size * 0.22
    cx1, cy1, cx2, cy2 = size * 0.5, size * 0.5, size * 0.5, size * 0.5
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            # 圆角检测
            dx = min(x, size - 1 - x)
            dy = min(y, size - 1 - y)
            in_corner = dx < radius and dy < radius
            if in_corner:
                rx, ry = radius - dx, radius - dy
                if rx * rx + ry * ry > radius * radius:
                    row += b"\x00\x00\x00\x00"
                    continue
            # 渐变: 左上 #4f7cff -> 右下 #7ab8ff
            t = (x + y) / (2 * (size - 1))
            r = int(79 + (122 - 79) * t)
            g = int(124 + (184 - 124) * t)
            b = int(255)
            a = 255
            # 音符 (白色): 圆头 + 杆 + 旗
            white = False
            # 音符头: 椭圆 (中心偏下偏右)
            hx, hy = size * 0.42, size * 0.62
            hrx, hry = size * 0.10, size * 0.075
            nx, ny = (x - hx) / hrx, (y - hy) / hry
            if nx * nx + ny * ny <= 1.0:
                white = True
            # 音符杆: 从头部向上稍斜的粗线
            if not white:
                # 参数化线段: 起点(头部上沿) 到 上方
                x0, y0 = size * 0.40, size * 0.56
                x1, y1 = size * 0.52, size * 0.18
                # 点到线段距离
                px, py = x, y
                vx, vy = x1 - x0, y1 - y0
                wx, wy = px - x0, py - y0
                seg2 = vx * vx + vy * vy
                if seg2 > 0:
                    t2 = max(0.0, min(1.0, (wx * vx + wy * vy) / seg2))
                    projx, projy = x0 + t2 * vx, y0 + t2 * vy
                    dist = math.hypot(px - projx, py - projy)
                    half = size * 0.018
                    if dist <= half:
                        white = True
            # 音符旗: 杆顶右下方的小弧（简化为两个圆拼接）
            if not white:
                fx, fy = size * 0.545, size * 0.30
                fr = size * 0.055
                if math.hypot(x - fx, y - fy) <= fr and x >= fx - fr * 0.1:
                    white = True
            if white:
                r, g, b = 255, 255, 255
            row += bytes((r, g, b, a))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        c = tag + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)
    print(f"生成 {path} ({size}x{size}, {len(png)} bytes)")

make_png(180, "public/apple-touch-icon.png")
make_png(192, "public/icon-192.png")
make_png(512, "public/icon-512.png")
