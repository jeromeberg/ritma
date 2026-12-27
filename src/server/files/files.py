import base64, contextlib, hashlib, json, os, shutil, signal, stat, sys, uuid

ROOT = "/workspace"
PREVIEW_BYTES = 256 * 1024
CHUNK_BYTES = 256 * 1024
MAX_COPIES = 1000


class Refused(Exception):
    pass


def inside(path):
    real = os.path.realpath(os.path.join(ROOT, path))
    if real != ROOT and not real.startswith(ROOT + "/"):
        raise Refused("This is outside the workspace")
    return real


def kind_of(path):
    try:
        mode = os.stat(inside(path)).st_mode
    except (Refused, OSError):
        return "other"
    return "folder" if stat.S_ISDIR(mode) else "file" if stat.S_ISREG(mode) else "other"


def describe(entry):
    info = entry.stat(follow_symlinks=False)
    return {"name": entry.name, "kind": kind_of(entry.path), "isLink": entry.is_symlink(), "size": info.st_size, "changedAt": int(info.st_mtime * 1000)}


def describe_all(entries):
    for entry in entries:
        try:
            yield describe(entry)
        except FileNotFoundError:
            pass


def list_folder(path, limit):
    folder = inside(path)
    if not os.path.lexists(folder):
        return {"entries": [], "total": 0}
    with os.scandir(folder) as found:
        entries = sorted(found, key=lambda entry: (not entry.is_dir(), entry.name.lower(), entry.name))
    return {"entries": list(describe_all(entries[:limit])), "total": len(entries)}


def open_file(path):
    source = os.fdopen(os.open(inside(path), os.O_RDONLY | os.O_NONBLOCK), "rb")
    info = os.fstat(source.fileno())
    if not stat.S_ISREG(info.st_mode):
        raise Refused("This is not a file")
    return source, info.st_size


def image_type(start):
    if start.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if start.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if start.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if start[:4] == b"RIFF" and start[8:12] == b"WEBP":
        return "image/webp"
    return None


def as_text(start, is_whole):
    if b"\0" in start:
        return None
    for cut in range(1 if is_whole else 4):
        try:
            return start[: len(start) - cut].decode("utf-8")
        except UnicodeDecodeError:
            pass
    return None


def fingerprint_of(source):
    digest = hashlib.sha256()
    while chunk := source.read(CHUNK_BYTES):
        digest.update(chunk)
    return digest.hexdigest()


def preview(path):
    source, size = open_file(path)
    with source:
        start = source.read(PREVIEW_BYTES)
        is_whole = not source.read(1)
    text = None if image_type(start) else as_text(start, is_whole)
    fingerprint = hashlib.sha256(start).hexdigest() if is_whole and text is not None else None
    return {"size": size, "imageType": image_type(start), "text": text, "isWhole": is_whole, "fingerprint": fingerprint}


def read(path):
    source, size = open_file(path)
    with source:
        print(json.dumps({"size": size, "imageType": image_type(source.read(16))}), flush=True)
        source.seek(0)
        remaining = size
        while remaining > 0:
            chunk = source.read(min(CHUNK_BYTES, remaining))
            if not chunk:
                break
            sys.stdout.buffer.write(chunk)
            remaining -= len(chunk)


def collect_from(folder, prefix, limits):
    with os.scandir(folder) as found:
        entries = sorted(found, key=lambda entry: entry.name)
    for entry in entries:
        path = prefix + entry.name
        if entry.name == ".DS_Store":
            continue
        if entry.is_dir(follow_symlinks=False):
            yield from collect_from(entry.path, path + "/", limits)
            continue
        source = os.fdopen(os.open(entry.path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW), "rb") if entry.is_file(follow_symlinks=False) else None
        if source is None:
            raise Refused(f"{path} is a link or a special file")
        with source:
            content = source.read(limits["bytes"] + 1)
        limits["files"] -= 1
        limits["bytes"] -= len(content)
        if limits["files"] < 0:
            raise Refused("The folder has too many files")
        if limits["bytes"] < 0:
            raise Refused("The folder is too large")
        yield {"path": path, "data": base64.b64encode(content).decode()}


def collect(path, max_files, max_bytes):
    folder = inside(path)
    if not os.path.isdir(folder):
        raise Refused("This folder does not exist")
    return {"files": list(collect_from(folder, "", {"files": max_files, "bytes": max_bytes}))}


def receive(path, size):
    received = 0
    with open(path, "xb") as target:
        while chunk := sys.stdin.buffer.read(CHUNK_BYTES):
            target.write(chunk)
            received += len(chunk)
    if received != size:
        raise Refused("The upload was interrupted")


@contextlib.contextmanager
def received(folder, size):
    temporary = os.path.join(folder, f".upload-{uuid.uuid4()}")
    try:
        receive(temporary, size)
        yield temporary
    finally:
        if os.path.lexists(temporary):
            os.unlink(temporary)


def publish(temporary, folder, name):
    stem, extension = os.path.splitext(name)
    for copy in range(MAX_COPIES):
        candidate = f"{stem}-{copy}{extension}" if copy else name
        try:
            os.link(temporary, os.path.join(folder, candidate))
            return candidate
        except FileExistsError:
            pass
    raise Refused("Too many files have this name")


def save(folder, name, size):
    if name in ("", ".", "..") or "/" in name:
        raise Refused("This name cannot be used")
    target = inside(folder)
    os.makedirs(target, exist_ok=True)
    with received(target, size) as temporary:
        return {"name": publish(temporary, target, name)}


def writable_mode(target):
    source, _ = open_file(target)
    with source:
        mode = stat.S_IMODE(os.fstat(source.fileno()).st_mode)
    if not os.access(target, os.W_OK):
        raise Refused("This file is read-only")
    return mode


def refuse_if_changed(target, base):
    source, _ = open_file(target)
    with source:
        if fingerprint_of(source) != base:
            raise Refused("This file changed after you opened it, so your text was not saved. Copy what you want to keep, then reload the file")


def replace(path, base, size):
    target = inside(path)
    mode = writable_mode(target)
    with received(os.path.dirname(target), size) as temporary:
        os.chmod(temporary, mode)
        with open(temporary, "rb") as source:
            fingerprint = fingerprint_of(source)
        info = os.stat(temporary)
        refuse_if_changed(target, base)
        os.replace(temporary, target)
    return {"fingerprint": fingerprint, "size": info.st_size, "changedAt": int(info.st_mtime * 1000)}


def remove(path):
    name = os.path.basename(path)
    if name in ("", ".", ".."):
        raise Refused("This cannot be deleted")
    target = os.path.join(inside(os.path.dirname(path)), name)
    if os.path.isdir(target) and not os.path.islink(target):
        shutil.rmtree(target)
    else:
        os.unlink(target)
    return {}


ACTIONS = {"list": list_folder, "preview": preview, "read": read, "save": save, "replace": replace, "remove": remove, "collect": collect}


def main():
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    action, *arguments = json.loads(sys.argv[1])
    try:
        result = ACTIONS[action](*arguments)
    except (Refused, OSError, ValueError) as error:
        sys.exit(getattr(error, "strerror", None) or str(error))
    if result is not None:
        print(json.dumps(result))


main()
