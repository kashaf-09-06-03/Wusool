"""SYNTHETIC receipts for the two small study tasks (A and B). Marked SAMPLE. Amounts match src/lib/study.ts.
Run:  python scripts/make_task_samples.py   (reuses make_samples.py helpers; writes into samples/)"""
import os, importlib.util, shutil, tempfile

spec = importlib.util.spec_from_file_location("ms", os.path.join(os.path.dirname(__file__), "make_samples.py"))
ms = importlib.util.module_from_spec(spec)
# make_samples writes the scenario images on import; send those to a temp folder so nothing else changes.
real_out = os.path.join(os.path.dirname(__file__), "..", "samples")
tmp = tempfile.mkdtemp()
src = open(spec.origin).read().replace('OUT = ', 'OUT = r"%s" or ' % tmp, 1)
ms.__dict__["__file__"] = spec.origin
exec(compile(src, spec.origin, "exec"), ms.__dict__)
ms.OUT = os.path.abspath(real_out)

ms.receipt(
    "task-A-receipt-SAMPLE.jpg",
    "SNACK SHACK",
    ["Boat Basin, Karachi", "Order 214 - Dine in"],
    [("Zinger Burger", 1, 650), ("Chicken Shawarma", 1, 450), ("Club Sandwich", 1, 550), ("Large Fries", 1, 360)],
    [("Sub Total", 2010, False), ("Sales Tax", 320, False), ("Grand Total", 2330, True)],
    width=600,
    seed=7,
)
ms.receipt(
    "task-B-receipt-SAMPLE.jpg",
    "BUN AND CO",
    ["Clifton, Karachi", "Order 388 - Dine in"],
    [("Beef Burger", 1, 650), ("Chicken Wrap", 1, 450), ("Grilled Sandwich", 1, 550), ("Loaded Fries", 1, 360)],
    [("Sub Total", 2010, False), ("Sales Tax", 320, False), ("Grand Total", 2330, True)],
    width=600,
    seed=9,
)
shutil.rmtree(tmp, ignore_errors=True)
