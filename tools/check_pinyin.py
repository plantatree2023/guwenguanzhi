#!/usr/bin/env python3
"""注音复核：python3 tools/check_pinyin.py [j1-01 ...]（不给参数则查全部）
需要 pip install pypinyin。列出与字典读音不符的注音，供人工判断：
通假、古音异读（如 陈 zhèn、县 xuán）属正常，其余多半是注错。"""
import json, re, subprocess, sys, unicodedata
from pypinyin import pinyin, Style
HAN = re.compile(r'[\u3400-\u9fff\U00020000-\U0003ffff]')
js = r'''const fs=require("fs"),root=process.argv[1];const ids=process.argv.slice(2);const out=[];
for(const f of fs.readdirSync(root+"/data/articles")){const id=f.replace(".js","");if(ids.length&&!ids.includes(id))continue;
global.window={};try{require(root+"/data/articles/"+f)}catch(e){console.error(id,e.message);continue}
const a=window.GWGZ.articles[id];let s=0;a.paragraphs.forEach(p=>p.forEach(x=>{s++;x.o.forEach(t=>{
if(Array.isArray(t)&&t[2]&&t[2].py)out.push([id,s,t[0],t[2].py,t[1]])})}))}console.log(JSON.stringify(out))'''
import os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
data = json.loads(subprocess.check_output(["node", "-e", js, root] + sys.argv[1:]))
base = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
n = 0
for id, s, w, py, gloss in data:
    hz = [c for c in w if HAN.match(c)]; syl = py.split()
    if len(syl) != len(hz):
        print(f"{id} 第{s}句 {w} 「{py}」 音节数≠汉字数"); n += 1; continue
    for c, x in zip(hz, syl):
        if x == "-": continue
        r = set(pinyin(c, style=Style.TONE, heteronym=True)[0])
        if x not in r:
            kind = "声调不同" if base(x) in {base(y) for y in r} else "读音不同"
            print(f"{id} 第{s}句 {w}：{c} 注 {x}，字典 {'/'.join(sorted(r))}（{kind}）｜{gloss[:24]}"); n += 1
print(f"共 {len(data)} 处注音，{n} 处需人工确认")
