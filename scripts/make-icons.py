#!/usr/bin/env python3
"""Write simple PNG icons without third-party packages."""
from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ICONS = ROOT / "icons"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int, rgba) -> None:
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(rgba(x, y, size))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def lerp(a, b, t):
    return int(a + (b - a) * t)


def pixel(x, y, size):
    # Forest-green rounded square, three paper bars.
    margin = size * 0.08
    radius = size * 0.22
    # rounded-rect sdf
    px = x + 0.5
    py = y + 0.5
    cx = size / 2
    cy = size / 2
    dx = abs(px - cx) - (size / 2 - margin - radius)
    dy = abs(py - cy) - (size / 2 - margin - radius)
    ox = max(dx, 0)
    oy = max(dy, 0)
    dist = (ox * ox + oy * oy) ** 0.5 + min(max(dx, dy), 0) - radius
    if dist > 1.2:
        return (0, 0, 0, 0)
    edge = max(0.0, min(1.0, 1.2 - dist))
    bg = (44, 95, 74)
    # inner bars
    color = bg
    for i, (top, height, width) in enumerate(((0.30, 0.08, 0.46), (0.46, 0.08, 0.38), (0.62, 0.08, 0.30))):
        y0 = size * top
        y1 = y0 + size * height
        x0 = size * (0.28)
        x1 = x0 + size * width
        pad = size * 0.02
        if x0 - pad <= px <= x1 + pad and y0 - pad <= py <= y1 + pad:
            color = (244, 239, 230)
            break
    return (color[0], color[1], color[2], int(255 * edge))


def main() -> None:
    ICONS.mkdir(exist_ok=True)
    for size, name in ((180, ROOT / "apple-touch-icon.png"), (192, ICONS / "icon-192.png"), (512, ICONS / "icon-512.png")):
        write_png(name, size, pixel)
        print("wrote", name, size)


if __name__ == "__main__":
    main()
