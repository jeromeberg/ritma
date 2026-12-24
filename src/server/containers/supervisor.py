import ctypes, os, signal, sys, time

SET_CHILD_SUBREAPER = 36
USER = 1000
END_SIGNALS = (signal.SIGTERM, signal.SIGHUP)


class Ended(Exception):
    pass


def end(*_):
    for number in END_SIGNALS:
        signal.signal(number, signal.SIG_IGN)
    raise Ended


def become_user():
    if os.getuid() != 0:
        return
    if os.isatty(0):
        os.fchown(0, USER, -1)
    os.setgroups([USER])
    os.setresgid(USER, USER, USER)
    os.setresuid(USER, USER, USER)


def start(command):
    child = os.fork()
    if child == 0:
        for number in (*END_SIGNALS, signal.SIGINT, signal.SIGQUIT):
            signal.signal(number, signal.SIG_DFL)
        become_user()
        os.execvp(command[0], command)
    return child


def parents():
    found = {}
    for name in filter(str.isdigit, os.listdir("/proc")):
        try:
            with open(f"/proc/{name}/stat", "rb") as file:
                found[int(name)] = int(file.read().rsplit(b")", 1)[1].split()[1])
        except (FileNotFoundError, ProcessLookupError):
            pass
    return found


def descendants():
    parent_of, found, added = parents(), set(), {os.getpid()}
    while added:
        added = {process for process, parent in parent_of.items() if parent in added} - found
        found |= added
    return found


def reap():
    try:
        while os.waitpid(-1, os.WNOHANG)[0]:
            pass
    except ChildProcessError:
        pass


def kill_descendants():
    while remaining := descendants():
        for process in remaining:
            try:
                os.kill(process, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
        time.sleep(0.02)
        reap()


for number in (signal.SIGINT, signal.SIGQUIT):
    signal.signal(number, signal.SIG_IGN)
ctypes.CDLL(None).prctl(SET_CHILD_SUBREAPER, 1, 0, 0, 0)
try:
    for number in END_SIGNALS:
        signal.signal(number, end)
    child = start(sys.argv[1:])
    while os.wait()[0] != child:
        pass
    end()
except Ended:
    kill_descendants()
