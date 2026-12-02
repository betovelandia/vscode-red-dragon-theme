"""Generate an abstract geometric icon for the Red Dragon theme."""
import math
from PIL import Image, ImageDraw

SIZE = 512  # generate large, vsce/marketplace will scale; final asset 128x128 also saved

BG = (14, 5, 6, 255)       # #0e0506
GOLD = (226, 165, 40, 255)  # #e2a528
RED = (255, 58, 50, 255)    # #FF3A32
CYAN = (13, 240, 255, 255)  # #0DF0FF
AMBER = (255, 196, 0, 255)  # #ffc400

img = Image.new("RGBA", (SIZE, SIZE), BG)
draw = ImageDraw.Draw(img, "RGBA")

cx, cy = SIZE // 2, SIZE // 2

# Background radial-ish diamond backdrop
draw.polygon([(cx, 20), (SIZE - 20, cy), (cx, SIZE - 20), (20, cy)], fill=(26, 11, 12, 255))

# Outer rotated square (gold)
def rotated_square(center, half, angle_deg, fill, outline=None, width=0):
    angle = math.radians(angle_deg)
    pts = []
    for dx, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        x = dx * half
        y = dy * half
        rx = x * math.cos(angle) - y * math.sin(angle)
        ry = x * math.sin(angle) + y * math.cos(angle)
        pts.append((center[0] + rx, center[1] + ry))
    draw.polygon(pts, fill=fill, outline=outline, width=width)

rotated_square((cx, cy), 180, 45, None, outline=GOLD, width=10)

# Triangle (red) pointing up, representing a dragon head/flame abstraction
draw.polygon(
    [(cx, cy - 170), (cx - 150, cy + 120), (cx + 150, cy + 120)],
    fill=RED,
)

# Inner triangle cut (bg color) for depth
draw.polygon(
    [(cx, cy - 90), (cx - 80, cy + 70), (cx + 80, cy + 70)],
    fill=BG,
)

# Small cyan accent circle (eye/spark)
r = 26
draw.ellipse([cx - r, cy - 40 - r, cx + r, cy - 40 + r], fill=CYAN)

# Amber accent bar at the bottom
draw.polygon(
    [(cx - 120, cy + 150), (cx + 120, cy + 150), (cx + 100, cy + 185), (cx - 100, cy + 185)],
    fill=AMBER,
)

img = img.resize((128, 128), Image.LANCZOS)
img.save("/Users/beto/.vscode/extensions/red-dragon/icon.png")
print("icon saved")
