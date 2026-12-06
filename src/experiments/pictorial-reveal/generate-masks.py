"""Generate colorless alpha masks for the development-only CSS experiment."""

from math import atan2, cos, hypot, pi, sin, tau
from pathlib import Path
from random import Random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parents[2] / "assets/watercolor/reveal"
random = Random(34)


def save(alpha, name):
    image = Image.new("RGBA", alpha.size)
    image.putalpha(alpha)
    image.save(HERE / name, lossless=True, method=6)


def smoothstep(t):
    t = max(0, min(t, 1))
    return t * t * (3 - 2 * t)


size = (416, 152)
wash = Image.new("L", size)
for x, y, rx, ry, tone in (
    (208, 77, 175, 51, 83),
    (120, 73, 92, 37, 80),
    (292, 76, 104, 47, 66),
    (192, 87, 154, 50, 42),
    (223, 57, 134, 30, 35),
):
    tilt = random.uniform(-6, 6)
    points = []
    for step in range(120):
        angle = step * tau / 120
        edge = 1 + .075 * sin(angle * 5 + tilt) + .036 * cos(angle * 13) + random.uniform(-.044, .044)
        points.append((x + rx * cos(angle) * edge, y + tilt * cos(angle) + ry * sin(angle) * edge))
    bloom = Image.new("L", size)
    ImageDraw.Draw(bloom).polygon(points, fill=tone)
    wash = ImageChops.screen(wash, bloom.filter(ImageFilter.GaussianBlur(3)))

wash.putdata([
    round(tone * (.78 + random.random() * .22)) for tone in wash.getdata()
])
save(wash, "paper-wash.webp")

width, height = 360, 140
edge = Image.new("L", (width, height))
samples = []
for y in range(height):
    v = y / height
    center = .5 + .08 * sin(2 * pi * v + .6) + .033 * sin(8 * pi * v) + .011 * cos(22 * pi * v)
    softness = .041 + .015 * cos(7 * pi * v)
    for x in range(width):
        grain = random.uniform(-.007, .007)
        samples.append(round(255 * smoothstep((center - x / width + grain) / softness + .5)))
edge.putdata(samples)
save(edge, "ink-edge.webp")


def wash_mask(size, pockets, seed, blur, filename):
    rng = Random(seed)
    alpha = Image.new("L", size)
    for x, y, rx, ry, tone in pockets:
        layer = Image.new("L", size)
        outline = []
        phase = rng.uniform(0, tau)
        for step in range(110):
            angle = tau * step / 110
            distance = 1 + .13 * sin(5 * angle + phase) + .05 * cos(9 * angle - phase)
            distance += rng.uniform(-.035, .035)
            outline.append((x + rx * cos(angle) * distance, y + ry * sin(angle) * distance))
        ImageDraw.Draw(layer).polygon(outline, fill=tone)
        alpha = ImageChops.screen(alpha, layer.filter(ImageFilter.GaussianBlur(blur)))
    alpha.putdata([round(value * rng.uniform(.78, 1)) for value in alpha.getdata()])
    save(alpha, filename)


wash_mask(
    (416, 144),
    ((109, 81, 85, 37, 66), (219, 79, 159, 38, 75), (318, 60, 73, 34, 63),
     (185, 91, 99, 38, 31)),
    57, 4, "details-wash.webp",
)
wash_mask(
    (416, 24),
    ((138, 9, 131, 5, 173), (249, 12, 148, 6, 135), (351, 11, 56, 4, 110)),
    81, 1.6, "brush-grain.webp",
)

# Each sprite frame combines three fronts with different centers, speeds and start times.
width, height, frames = 128, 88, 48
rng = Random(96)
centers = ((.20, .64, 0, 1.16, .4), (.53, .29, .13, 1.03, 2), (.81, .66, .23, .99, 4))
arrival = []
for y in range(height):
    for x in range(width):
        fronts = []
        for cx, cy, delay, speed, phase in centers:
            dx, dy = x / (width - 1) - cx, y / (height - 1) - cy
            angle = atan2(dy, dx)
            edge = 1 + .16 * sin(angle * 5 + phase) + .09 * cos(angle * 9 - phase)
            fronts.append(delay + hypot(dx, dy * .77) / (speed * edge))
        texture = .023 * sin(x * .32 + y * .43) + .016 * cos(y * .55 - x * .26)
        arrival.append(min(fronts) + texture + rng.uniform(-.021, .021))
furthest = max(arrival) + .14
sheet = Image.new("L", (width, height * frames))
for step in range(1, frames - 1):
    front = (step / (frames - 1)) * furthest
    alpha = Image.new("L", (width, height))
    alpha.putdata([round(255 * smoothstep((front - time) / .093)) for time in arrival])
    sheet.paste(alpha, (0, step * height))
sheet.paste(255, (0, (frames - 1) * height, width, frames * height))
save(sheet, "bloom-frames.webp")
