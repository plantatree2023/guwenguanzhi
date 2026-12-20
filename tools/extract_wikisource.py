"""从维基文库《古文观止》卷页面提取每篇：干净原文、吴氏夹注（附所在位置）、文末总评。
用法：python3 tools/extract_wikisource.py <卷页面的纯文本> <输出目录>
"""
import re, sys, json, os

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
t = open(src, encoding="utf8").read()
parts = re.split(r"\n### ", t)[1:]
for k, p in enumerate(parts, 1):
    lines = p.strip().split("\n")
    title = lines[0].strip()
    body = [l for l in lines[1:] if not l.startswith("主页面") and not re.match(r"^〈.*〉$", l.strip())]
    paras, comment, notes = [], "", []
    for l in body:
        l = l.strip()
        if not l:
            continue
        if "〈" not in l and not l.startswith("　") and paras:
            comment += l  # 文末总评（无夹注、不缩进）
            continue
        clean = ""
        for seg in re.split(r"(〈[^〉]*〉)", l):
            if seg.startswith("〈"):
                notes.append({"after": clean[-12:], "note": seg[1:-1].strip()})
            else:
                clean += seg
        clean = re.sub(r"\s+", "", clean)
        if clean:
            paras.append(clean)
    for mark in ("此清朝作品", "取自“"):  # 去掉卷页末尾的维基文库页脚
        if mark in comment:
            comment = comment[: comment.index(mark)].strip()
    json.dump({"title": title, "paras": paras, "notes": notes, "comment": comment},
              open(f"{out}/{k:02d}.json", "w"), ensure_ascii=False, indent=1)
    print(k, title, sum(map(len, paras)), "字", len(notes), "注")
