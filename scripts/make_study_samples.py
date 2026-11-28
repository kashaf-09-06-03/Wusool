"""SYNTHETIC images for study scenario B ("Port Grand Evening"). Every image is marked SAMPLE.
Amounts match src/lib/study.ts: BBQ Tonight PKR 9,445, Careem PKR 1,170, Chai & bun kebab PKR 1,300.
Run after make_samples.py (reuses its helpers):  python scripts/make_study_samples.py
"""
import os
from PIL import Image, ImageDraw
import importlib.util

spec = importlib.util.spec_from_file_location("ms", os.path.join(os.path.dirname(__file__), "make_samples.py"))
ms = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ms)  # also (re)writes the scenario A images
OUT, receipt, font = ms.OUT, ms.receipt, ms.font

receipt(
    "bbq-tonight-receipt-SAMPLE.jpg",
    "BBQ TONIGHT",
    ["Port Grand, Karachi", "Table 7 - Dine in"],
    [
        ("Chicken Tikka Platter", 1, 2280),
        ("Roghni Naan", 6, 480),
        ("Kachumber Salad", 1, 180),
        ("Reshmi Kabab", 1, 960),
        ("Pepsi 1.5L", 1, 320),
        ("Mint Lemonade", 1, 165),
        ("Chicken Boti", 1, 595),
        ("Peach Iced Tea", 1, 380),
        ("Bihari Kabab", 1, 545),
        ("Fried Fish", 1, 725),
        ("Gulab Jamun", 1, 170),
        ("Chicken Handi Half", 1, 695),
        ("Gulab Jamun", 1, 170),
        ("Mutton Tikka", 1, 835),
    ],
    [("Sub Total", 8500, False), ("Sales Tax", 680, False), ("Service Charge", 265, False), ("Grand Total", 9445, True)],
    seed=31,
)

receipt(
    "chai-bunkebab-receipt-SAMPLE.jpg",
    "CHAI KHANA",
    ["Port Grand Food Street"],
    [("Doodh Patti Chai", 4, 480), ("Bun Kebab", 4, 720)],
    [("Sub Total", 1200, False), ("Tax", 100, False), ("Total", 1300, True)],
    width=560,
    seed=13,
)

W, H = 540, 960
img = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 360], fill=(214, 240, 222))
for i in range(0, W, 40):
    d.line([(i, 0), (i + 120, 360)], fill=(196, 228, 205), width=3)
d.line([(70, 90), (190, 230), (320, 160), (470, 300)], fill=(40, 120, 70), width=8)
fb, f, fs = font(40, True), font(30), font(24)
d.text((40, 400), "Careem", fill=(20, 20, 20), font=fb)
d.text((40, 460), "Trip to Port Grand", fill=(40, 40, 40), font=f)
d.text((40, 510), "Distance 13.1 km  -  31 min", fill=(90, 90, 90), font=fs)
d.text((40, 590), "Total fare", fill=(40, 40, 40), font=f)
d.text((40, 640), "PKR 1,170", fill=(20, 20, 20), font=font(56, True))
d.text((40, 740), "Paid by cash", fill=(90, 90, 90), font=fs)
d.text((40, 880), "SAMPLE SCREENSHOT - NOT REAL", fill=(200, 0, 106), font=fs)
img.save(os.path.join(OUT, "careem-ride-B-SAMPLE.png"))
print("wrote careem-ride-B-SAMPLE.png")
