// 校验文章数据：node tools/verify.js j1-01 [j1-02 ...]
// 1) 原文（去标点）与维基文库底本逐字一致  2) 每个意群都有释义  3) 每句都有译文
// 4) 注音逐字对齐（音节数＝意群汉字数，不注的字写 -）、带声调。读音对不对另用 tools/check_pinyin.py 复核
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
// 异体字 / 通行写法归一（底本用字 → 通行字）
const VARIANTS = [["髣髴", "仿佛"], ["衣著", "衣着"], ["馀", "余"]];
const normv = (s) => VARIANTS.reduce((a, [x, y]) => a.split(x).join(y), s);
const strip = (s) => normv(s).replace(/[，。、；：？！“”‘’「」《》〈〉（）()·—…\s,.;:?!"']/g, "");
const HAN = /[\u3400-\u9fff\u{20000}-\u{3ffff}]/u;
const TONE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]/;
let bad = 0;
for (const id of process.argv.slice(2)) {
  global.window = {};
  require(path.join(root, "data/articles", id + ".js"));
  const a = window.GWGZ.articles[id];
  const errs = [];
  if (!a) { console.log(id, "✗ 未注册 articles[\"" + id + "\"]"); bad++; continue; }
  let text = "", n = 0, s = 0;
  a.paragraphs.forEach((p) => p.forEach((x) => {
    s++;
    if (!x.y || !x.y.trim()) errs.push(`第${s}句缺译文`);
    x.o.forEach((t) => {
      if (typeof t === "string") { if (/[\u4e00-\u9fff]/.test(t)) errs.push(`第${s}句标点里混入汉字：${t}`); text += t; return; }
      n++; text += t[0];
      if (!t[1] || !String(t[1]).trim()) errs.push(`第${s}句“${t[0]}”缺释义`);
      const py = t[2] && t[2].py;
      if (py) {
        const han = Array.from(t[0]).filter((c) => HAN.test(c)), syl = py.trim().split(/\s+/);
        if (syl.length !== han.length) errs.push(`第${s}句“${t[0]}”注音「${py}」音节数≠汉字数（逐字对齐，不注的字写 -）`);
        else if (syl.every((x) => x === "-")) errs.push(`第${s}句“${t[0]}”注音全是 -`);
        syl.forEach((x) => { if (x !== "-" && !TONE.test(x)) errs.push(`第${s}句“${t[0]}”注音「${x}」缺声调`); });
      }
    });
  }));
  const [j, k] = id.split("-");
  const srcFile = path.join(root, "sources/wikisource", j, k + ".json");
  if (fs.existsSync(srcFile)) {
    const src = strip(JSON.parse(fs.readFileSync(srcFile, "utf8")).paras.join(""));
    const got = strip(text);
    if (src !== got) {
      let i = 0; while (i < src.length && src[i] === got[i]) i++;
      errs.push(`原文与底本不一致，第 ${i + 1} 字起：底本「${src.slice(i, i + 15)}」 数据「${got.slice(i, i + 15)}」`);
    }
  } else errs.push("（无底本可比对）");
  console.log(id, a.title, `${s} 句 ${n} 个意群`, errs.length ? "\n  ✗ " + errs.join("\n  ✗ ") : "✓");
  if (errs.length) bad++;
}
process.exit(bad ? 1 : 0);
