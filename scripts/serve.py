"""本地预览 metainfer-wiki 生成的静态站点（只用 Python 标准库）。"""
import argparse
import functools
import http.server
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description="metainfer-wiki 本地预览")
    parser.add_argument("--port", type=int, default=2681)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent / "docs"
    if not (root / "index.html").exists():
        parser.exit(1, "docs/index.html 不存在，请先运行 `node build.mjs` 生成站点。\n")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
    try:
        server = http.server.ThreadingHTTPServer((args.host, args.port), handler)
    except OSError as error:
        parser.exit(1, f"无法启动服务：{error}。可以用 --port 2682 更换端口。\n")
    print(f"MetaInfer Wiki: http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")


if __name__ == "__main__":
    main()
