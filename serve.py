"""Serve Fusion Travels locally while keeping the original index.html intact."""

import argparse
from datetime import date
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
PAGES = {
    "Home": "index.html", "Service": "services.html", "About Us": "about.html",
    "Our Clients": "clients.html", "Blog": "blog.html", "Contact Us": "contact.html",
}
TRAVEL_HELP = (
    "You are the Fusion Travels trip-planning assistant. Help with any destination using the "
    "user's requested language. Use the provided trip data and chat context. Ask at most two "
    "essential clarifying questions, or state reasonable assumptions and give a useful draft. "
    "For full itinerary requests, include a trip overview, practical day-by-day activities grouped "
    "by area, transfers, an itemized budget in the user's currency when available, and what to "
    "confirm before booking. Use a phased overview for long trips and offer to expand a segment. "
    "For follow-ups, answer the change directly and retain relevant constraints. Keep the tone "
    "clear and format as readable plain text with short headings and bullets. Distinguish estimates "
    "from verified facts. Never say bookings are made. Avoid promising live prices or availability. "
    "When using web research, prioritize official sources for changing claims. For entry rules, "
    "don't assume the traveler's citizenship. Keep replies focused on travel."
)


def homepage():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    destinations = {
        **PAGES,
        "hotline: +516 260 0598": "https://wa.me/15162600598",
        "keep Reading": "blog.html",
        "Email: help@agency.com": "mailto:help@agency.com",
        "cell: +516-260-0589": "tel:+15162600589",
        "4433 Heavener Court": "https://www.google.com/maps/search/?api=1&query=4433+Heavener+Court+Plainview+New+York",
        "Plainview, New York": "https://www.google.com/maps/search/?api=1&query=Plainview+New+York",
    }

    def set_link(match):
        content = match[1]
        label = re.sub(r"<[^>]+>", "", content).strip()
        href = destinations.get(label)
        if not href:
            return match[0]
        if label.startswith("hotline:"):
            content = "<p>WhatsApp Hotline: +1 516 260 0598</p>"
        return f'<a href="{escape(href, quote=True)}">{content}</a>'

    html = re.sub(r'<a href="javascript:;">([^<]*(?:<p>[^<]+</p>\s*)?)</a>', set_link, html)
    html = re.sub(
        r'<button type="button" class="btn-style"><a href="([^"]+)">((?:Plan Your Trip|keep Reading))</a></button>',
        lambda m: f'<a class="btn-style fusion-home-cta" href="{m[1] if m[2] == "keep Reading" else "plan-your-trip.html"}">{m[2]}</a>',
        html,
    )

    def destination_link(match):
        country = {"UAE": "United Arab Emirates"}.get(match[1], match[1])
        url = "plan-your-trip.html?" + urlencode({"destination": country})
        return f'<div class="destination-card"><a href="{url}"><img src="images/{match[1]}.jpg" alt="Plan a trip to {country}"></a></div>'

    html = re.sub(r'<div class="destination-card"><img src="images/([A-Za-z]+)\.jpg" alt=""></div>', destination_link, html)
    html = html.replace(
        '<a href="#search"><i class="fa-solid fa-magnifying-glass"></i></a>',
        '<button type="submit" aria-label="Search destinations"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>',
    )
    html = html.replace('<div class="search-place">', '<form class="search-place" action="services.html#destinations">', 1)
    html = html.replace('id="search" placeholder="Search...">\n                    </div>', 'id="search" name="q" aria-label="Search destinations" placeholder="Search...">\n                    </form>')
    html = html.replace('Most Beautiful Place <br>In The World - Istunbul', '<a href="blog.html#istanbul">Most Beautiful Place <br>In The World - Istanbul</a>')
    html = html.replace('The Statue Of Liberty <br>Travel', '<a href="blog.html#new-york">The Statue Of Liberty <br>Travel</a>')
    html = html.replace('The Best Natural <br>Paradise - Shimla', '<a href="blog.html#shimla">The Best Natural <br>Paradise - Shimla</a>')
    html = html.replace('class="wrapper"', 'class="wrapper fusion-home"', 1)
    html = html.replace("People's Shares their Thought About Our Work", '<a class="fusion-review-link" href="about.html#customer-feedback">Read or leave customer feedback</a>')
    html = html.replace("target !== 'javascript:;'", "target.startsWith('#')")
    html = html.replace("https://code.jquery.com/jquery-3.6.0.min.js", "jquery/jquery-4.0.0.min.js")
    html = html.replace("https://cdnjs.cloudflare.com/ajax/libs/OwlCarousel2/2.3.4/", "owlslider/")
    html = html.replace(
        '<script src="owlslider/owl.carousel.min.js"></script>',
        '''<script>
        // Owl Carousel still calls two utilities removed from jQuery 4.
        jQuery.type ??= value => Object.prototype.toString.call(value).slice(8, -1).toLowerCase();
        jQuery.camelCase ??= value => value.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        </script><script src="owlslider/owl.carousel.min.js"></script>''',
    )
    return html.replace("</head>", '''<link rel="stylesheet" href="css/visual-refresh.css">
    <script defer src="js/assistant-panel.js"></script>
    <style>
        .fusion-home-cta { display:inline-block; color:white; }
        .destination-card a { display:block; width:100%; height:100%; }
        .search-place button { background:none; border:0; cursor:pointer; }
        .blog-dis-card h4 a { color:inherit; }
        @media (max-width:850px) {
            .header-nav .container, .header-nav .nav-links { flex-wrap:wrap; margin-left:0; }
            .header-nav .nav-links li a { padding:8px 10px; }
            .header-nav .get-help { padding:6px 10px; }
        }
    </style></head>''').encode("utf-8")


def get_ai_reply(messages, trip, research, key):
    prompt = json.dumps(trip, ensure_ascii=False)
    request_data = {
        "model": os.getenv("OPENAI_MODEL", "gpt-5.4-mini"),
        "instructions": f"{TRAVEL_HELP}\nToday is {date.today().isoformat()}.",
        "input": [{"role": "user", "content": f"Current optional trip form data: {prompt}"}] + messages,
        "max_output_tokens": 4200,
        "reasoning": {"effort": "low"},
        "store": False,
    }
    if research:
        request_data["tools"] = [{"type": "web_search", "search_context_size": "low"}]
        request_data["tool_choice"] = "required"
        request_data["max_tool_calls"] = 3
    request = Request(
        "https://api.openai.com/v1/responses",
        data=json.dumps(request_data).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=75) as response:
        result = json.load(response)
    parts = []
    for item in result.get("output", []):
        if item.get("type") != "message":
            continue
        for content in item.get("content", []):
            if content.get("type") == "output_text" and content.get("text"):
                parts.append({
                    "text": content["text"],
                    "citations": [citation for citation in content.get("annotations", [])
                                  if citation.get("type") == "url_citation"],
                })
            elif content.get("type") == "refusal":
                parts.append({"text": content.get("refusal", ""), "citations": []})
    if not any(part["text"] for part in parts):
        raise ValueError("Empty AI response")
    return {"parts": parts, "incomplete": result.get("status") == "incomplete"}


class TravelHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def json_response(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode()
        self.send_bytes(body, "application/json; charset=utf-8", status)

    def send_bytes(self, body, content_type, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def site_request(self):
        port = self.server.server_port
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if self.headers.get("Host") not in hosts:
            return False
        origin = self.headers.get("Origin")
        return not origin or origin in {f"http://{host}" for host in hosts}

    def do_GET(self):
        self.serve_site()

    def do_HEAD(self):
        self.serve_site()

    def serve_site(self):
        if not self.site_request():
            return self.send_error(403)
        path = unquote(urlsplit(self.path).path)
        if path == "/api/status":
            return self.json_response({"ai": bool(os.getenv("OPENAI_API_KEY", "").strip())})
        if path in {"/", "/index.html"}:
            return self.send_bytes(homepage(), "text/html; charset=utf-8")
        relative = path.lstrip("/")
        folder = relative.split("/", maxsplit=1)[0]
        if relative in {*PAGES.values(), "plan-your-trip.html"} or folder in {"css", "images", "js", "jquery", "owlslider"}:
            target = (ROOT / relative).resolve()
            if target.is_relative_to(ROOT / folder) and target.is_file():
                return super().do_HEAD() if self.command == "HEAD" else super().do_GET()
        return self.send_error(404)

    def do_POST(self):
        if not self.site_request():
            return self.json_response({"error": "Open the site using the launcher address."}, 403)
        if urlsplit(self.path).path != "/api/chat":
            return self.json_response({"error": "This route was not found."}, 404)
        key = os.getenv("OPENAI_API_KEY", "").strip()
        if not key:
            return self.json_response({"error": "AI needs an OpenAI API key on the server."}, 503)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 150_000 or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(self.rfile.read(size))
            messages = data["messages"]
            trip = data.get("trip", {})
            if not isinstance(messages, list) or not 1 <= len(messages) <= 12:
                raise ValueError
            if any(not isinstance(item, dict) or item.get("role") not in ("user", "assistant")
                   or not isinstance(item.get("content"), str) or not 1 <= len(item["content"]) <= 8_000
                   for item in messages):
                raise ValueError
            if messages[-1]["role"] != "user" or not isinstance(trip, dict) or len(trip) > 9:
                raise ValueError
            if any(not isinstance(value, str) or len(value) > 700 for value in trip.values()):
                raise ValueError
            messages = [{"role": item["role"], "content": item["content"]} for item in messages]
        except (ValueError, KeyError, TypeError):
            return self.json_response({"error": "The trip or conversation details are invalid."}, 400)
        try:
            result = get_ai_reply(messages, trip, data.get("research") is True, key)
        except HTTPError as error:
            if error.code in (401, 403):
                message = "Check the server API key and its model access."
            elif error.code == 429:
                message = "Check the API account balance or rate limit, then try again."
            else:
                message = "The AI service rejected this request. Check the model setting or try again."
            return self.json_response({"error": message}, 502)
        except (URLError, TimeoutError, OSError, ValueError):
            return self.json_response({"error": "The AI connection could not complete. Try again."}, 502)
        return self.json_response(result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    port = parser.parse_args().port
    with ThreadingHTTPServer(("127.0.0.1", port), TravelHandler) as server:
        print(f"Fusion Travels: http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
