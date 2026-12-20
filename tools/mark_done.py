"""把通过校验的篇目加入 data/catalog.js 的 done 列表：python3 tools/mark_done.py j1-02 j1-03 ..."""
import re, sys, subprocess
ids = sys.argv[1:]
ok = [i for i in ids if subprocess.run(["node", "tools/verify.js", i]).returncode == 0]
p = "data/catalog.js"
s = open(p, encoding="utf8").read()
m = re.search(r"window\.GWGZ\.done = (\[.*?\]);", s, re.S)
done = set(re.findall(r'"([^"]+)"', m.group(1))) | set(ok)
order = list(dict.fromkeys(re.findall(r'\["(j\d+-\d+)", "', s[: m.start()])))
lst = ", ".join(f'"{i}"' for i in order if i in done)
s = s[: m.start()] + f"window.GWGZ.done = [{lst}];" + s[m.end():]
open(p, "w", encoding="utf8").write(s)
print("已完成：", len(done), "篇；本次加入：", ok, "；未通过：", [i for i in ids if i not in ok])
