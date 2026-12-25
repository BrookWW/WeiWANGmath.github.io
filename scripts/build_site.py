"""Compile the academic site, including the homepage highlights and search data."""

import json
from pathlib import Path
import re

from build_blog import BASE_URL, build_blog, page


ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "index.html"
SECTION_FILES = [
    ROOT / "sections" / f"{name}.html"
    for name in ("home", "cv", "research", "teaching", "talks", "notes")
]


def highlights(research: str) -> str:
    """Keep featured titles, math, journal links and citations in sync with Research."""
    selected = re.findall(r"<li\b[^>]*\sdata-featured\b[^>]*>(.*?)</li>", research, re.DOTALL)
    if not selected:
        raise ValueError("Mark at least one publication with data-featured")
    return "\n".join(f"<li>{item}</li>" for item in selected)


def main() -> None:
    blog_documents = build_blog()
    sections = {path.stem: path.read_text(encoding="utf-8").strip() for path in SECTION_FILES}
    sections["home"] = sections["home"].replace("<!-- SELECTED_PAPERS -->", highlights(sections["research"]))
    body = '\n\n'.join(sections.values())
    blog_data = json.dumps(blog_documents, ensure_ascii=False).replace("<", "\\u003c")
    content = f'''<div id="main-content" tabindex="-1">
{body}
</div>
<div class="sr-only" id="page-announcer" aria-live="polite"></div>
<script id="blog-search-data" type="application/json">{blog_data}</script>'''
    result = page(
        "Wei Wang | Mathematics",
        "Wei Wang, Ph.D. candidate at Peking University. Research in geometric variational problems, elliptic and parabolic equations, publications, teaching, talks and research notes.",
        BASE_URL, "", "blog/", content, "academic",
        {"@context": "https://schema.org", "@type": "Person", "name": "Wei Wang",
         "url": BASE_URL, "affiliation": {"@type": "CollegeOrUniversity", "name": "Peking University"},
         "sameAs": ["https://orcid.org/0000-0002-7483-4310", "https://github.com/BrookWW"]},
    )
    INDEX.write_text(result, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
