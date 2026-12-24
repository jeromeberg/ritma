import base64, io, json, os, queue, subprocess, sys, threading, time
from PIL import ImageDraw, ImageGrab
from Xlib.display import Display

SECONDS_PER_FRAME = 0.1
SETTLE_SECONDS = 0.8
PIXELS_PER_NOTCH = 40
MAX_NOTCHES = 20
CHARACTERS_AT_ONCE = 1000
POINTER = ((0, 0), (0, 17), (4, 13), (7, 19), (10, 18), (7, 12), (12, 12))
root = Display().screen().root


class Wheel:
    def __init__(self):
        self.rest = [0.0, 0.0]

    def buttons(self, distances):
        pressed = []
        for axis, (distance, back, forward) in enumerate(zip(distances, ("6", "4"), ("7", "5"))):
            self.rest[axis] += distance
            notches = int(self.rest[axis] / PIXELS_PER_NOTCH)
            self.rest[axis] -= notches * PIXELS_PER_NOTCH
            pressed += [forward if notches > 0 else back] * min(abs(notches), MAX_NOTCHES)
        return pressed


def xdotool(*arguments, text=None):
    subprocess.run(["xdotool", *arguments], input=text, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)


def type_text(text):
    for start in range(0, len(text), CHARACTERS_AT_ONCE):
        xdotool("type", "--delay", "8", "--file", "-", text=text[start:start + CHARACTERS_AT_ONCE].encode())


def perform(steps, wheel):
    for kind, *values in steps:
        if kind == "move":
            xdotool("mousemove", *(str(round(value)) for value in values))
        elif kind == "down":
            xdotool("mousedown", str(values[0]))
        elif kind == "up":
            xdotool("mouseup", str(values[0]))
        elif kind == "wheel":
            for button in wheel.buttons(values):
                xdotool("click", button)
        elif kind == "keys":
            xdotool("key", "--", values[0])
        elif kind == "text":
            type_text(values[0])
        elif kind == "wait":
            time.sleep(values[0])


def picture():
    image = ImageGrab.grab(xdisplay=os.environ["DISPLAY"]).convert("RGB")
    pointer = root.query_pointer()
    outline = [(pointer.root_x + x, pointer.root_y + y) for x, y in POINTER]
    ImageDraw.Draw(image).polygon(outline, fill="white", outline="black")
    return image


def encode(image, kind, **options):
    target = io.BytesIO()
    image.save(target, kind, **options)
    return base64.b64encode(target.getvalue()).decode()


def receive(acknowledged, inputs):
    for line in sys.stdin:
        message = json.loads(line)
        if message["type"] == "ack":
            acknowledged.set()
        else:
            inputs.put(message["steps"])
    os._exit(0)


def perform_all(inputs):
    wheel = Wheel()
    while True:
        try:
            perform(inputs.get(), wheel)
        except subprocess.TimeoutExpired:
            pass


def stream():
    acknowledged, inputs = threading.Event(), queue.Queue()
    acknowledged.set()
    threading.Thread(target=receive, args=(acknowledged, inputs), daemon=True).start()
    threading.Thread(target=perform_all, args=(inputs,), daemon=True).start()
    shown, sequence = None, 0
    while True:
        acknowledged.wait()
        image = picture()
        if image.tobytes() != shown:
            shown = image.tobytes()
            sequence += 1
            acknowledged.clear()
            metadata = {"deviceWidth": image.width, "deviceHeight": image.height}
            print(json.dumps({"type": "frame", "seq": sequence, "data": encode(image, "JPEG", quality=70), "metadata": metadata}), flush=True)
        time.sleep(SECONDS_PER_FRAME)


def act():
    steps = json.load(sys.stdin)
    perform(steps, Wheel())
    if steps:
        time.sleep(SETTLE_SECONDS)
    print(encode(picture(), "PNG", optimize=True))


stream() if sys.argv[1] == "stream" else act()
