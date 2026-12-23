"""Windows app host. The local server belongs to this window only."""
import ctypes
from ctypes import wintypes
import os
from pathlib import Path
import subprocess
import sys
import threading
import time

import serve

user = ctypes.windll.user32
callback = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)


def visible_window(pid):
    found = []

    @callback
    def visit(hwnd, _):
        owner = wintypes.DWORD()
        user.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid and user.IsWindowVisible(hwnd):
            name = ctypes.create_unicode_buffer(100)
            user.GetClassNameW(hwnd, name, len(name))
            if name.value == "Chrome_WidgetWin_1":
                found.append(hwnd)
        return True

    user.EnumWindows(visit, 0)
    return bool(found)


def main():
    folder = Path(sys.executable).parent if getattr(sys, "frozen", False) else serve.ROOT
    serve.DATA = folder / "data" / "plans.json"
    edge = next((p for k in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")
                 if (p := Path(os.environ.get(k, "")) / "Microsoft/Edge/Application/msedge.exe").is_file()), None)
    if not edge:
        raise RuntimeError("需要先安装 Microsoft Edge。")
    profile = Path(os.environ["LOCALAPPDATA"]) / "GuangchiPlanner" / "Edge"
    serve.ThreadingHTTPServer.allow_reuse_address = False
    try:
        server = serve.ThreadingHTTPServer(("127.0.0.1", 18765), serve.App)
    except OSError:
        raise RuntimeError("逛吃计划已运行，或本机端口 18765 正在使用。") from None
    with server:
        threading.Thread(target=server.serve_forever, args=(0.1,), daemon=True).start()
        try:
            browser = subprocess.Popen([str(edge), "--app=http://127.0.0.1:18765/",
                "--user-data-dir=" + str(profile), "--no-first-run", "--no-default-browser-check",
                "--disable-background-mode", "--disable-features=msEdgeFirstRunExperience"])
            opened = False
            while browser.poll() is None:
                if visible_window(browser.pid):
                    opened = True
                elif opened:
                    break
                time.sleep(.25)
            if not opened:
                raise RuntimeError("未能启动独立窗口，请关闭之前的逛吃计划窗口后重试。")
        finally:
            server.shutdown()
            with serve.DATA_LOCK:
                pass


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        user.MessageBoxW(None, str(exc), "逛吃计划", 0x10)
