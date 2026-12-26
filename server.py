"""Hỏi đáp Nhật 5. Chỉ dùng thư viện có sẵn của Python 3.8 trở lên, không cần cài gì.
Chạy: python server.py   rồi mở http://localhost:8010"""
import json
import random
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock, Timer
from urllib.parse import parse_qs, urlparse

BASE = Path(__file__).resolve().parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8010
TOPICS = json.loads((BASE / "questions.json").read_text(encoding="utf-8"))
# Gợi ý bạn tự sửa nằm riêng ở file này, questions.json giữ nguyên bản gốc để khôi phục
MINE = BASE / "goi-y-cua-toi.json"
LOCK = Lock()
QUESTIONS = {q["q"]: q for t in TOPICS for q in t["open"] + [p[k] for p in t["pairs"] for k in ("yesno", "follow")]}


def load_mine():
    try:
        return json.loads(MINE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def with_mine(q):
    mine = load_mine().get(q["q"])
    return {**q, **mine, "edited": True} if mine else {**q, "edited": False}


def save_tips(data):
    """Lưu gợi ý đã sửa; reset=true thì bỏ bản sửa, trở về gợi ý gốc."""
    q = QUESTIONS[data["q"]]
    pair = lambda t: {"ja": str(t["ja"]).strip()[:500], "vi": str(t["vi"]).strip()[:500]}
    with LOCK:
        mine = load_mine()
        if data.get("reset"):
            mine.pop(q["q"], None)
        else:
            new = {"tips": [pair(t) for t in data["tips"]]}
            if len(new["tips"]) != 3 or not any(t["ja"] for t in new["tips"]):
                raise ValueError("cần ít nhất một ý")
            if "no" in q:
                new["no"] = pair(data["no"])
            mine[q["q"]] = new
        tmp = MINE.with_suffix(".tmp")
        tmp.write_text(json.dumps(mine, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(MINE)
    return with_mine(q)


def make_round(topic_id=0, general=False):
    """5 câu: 1 yes/no + 1 mở rộng cùng chủ đề, 3 câu còn lại từ 3 chủ đề khác.
    Câu có "general" là câu hỏi đời sống chung, chỉ hỏi khi được bật."""
    pick = lambda xs: random.choice([x for x in xs if general or not x.get("general")])
    topic = next((t for t in TOPICS if t["id"] == topic_id), None) or random.choice(TOPICS)
    pair = pick(topic["pairs"])
    out = [{**pair["yesno"], "kind": "Câu hỏi yes/no", "topic": topic["title"]},
           {**pair["follow"], "kind": "Câu hỏi mở rộng", "topic": topic["title"]}]
    for t in random.sample([t for t in TOPICS if t is not topic], 3):
        out.append({**pick(t["open"]), "kind": "Câu hỏi bất kì", "topic": t["title"]})
    return [with_mine(q) for q in out]


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".json": "application/json"}

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/topics":
            return self.reply([{"id": t["id"], "title": t["title"], "vi": t["vi"]} for t in TOPICS])
        if url.path == "/api/questions":
            return self.reply([{**with_mine(q), "kind": kind, "topic": t["title"], "lesson": t["id"], "general": bool(g)} for t in TOPICS
                               for kind, q, g in [(k, p[x], p.get("general")) for p in t["pairs"] for x, k in (("yesno", "Câu hỏi yes/no"), ("follow", "Câu hỏi mở rộng"))]
                               + [("Câu hỏi bất kì", q, q.get("general")) for q in t["open"]]])
        if url.path == "/api/round":
            args = parse_qs(url.query)
            raw = args.get("topic", ["0"])[0]
            return self.reply(make_round(int(raw) if raw.isdigit() else 0, args.get("general") == ["1"]))
        return super().do_GET()

    def do_POST(self):
        # Chỉ nhận JSON: trang web khác không gửi lén vào đây được
        if self.path != "/api/tips" or self.headers.get("Content-Type") != "application/json":
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if size > 20000:
                raise ValueError("quá dài")
            self.reply(save_tips(json.loads(self.rfile.read(size))))
        except (ValueError, KeyError, TypeError):
            self.send_error(400)
        except OSError:
            self.send_error(500)

    def reply(self, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), partial(Handler, directory=str(BASE / "frontend")))
    link = f"http://localhost:{PORT}"
    print(f"Dang chay: {link}  (bam Ctrl+C de tat)")
    Timer(0.5, webbrowser.open, [link]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
