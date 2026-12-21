# 反馈

在试玩页面上选中原文或译文（或在词的浮层里点“反馈这个词”）提交的反馈，保存在页面的数据库里（集合 `feedback`）。

部署到 GitHub Pages 等 claude.ai 以外的地方时，页面没有数据库，提交反馈会打开本仓库的“新建 Issue”页面（内容已填好，标题以 `[反馈]` 开头，正文末尾有一段机器可读的 `<!-- gwgz-feedback {...} -->`）。提交者需要登录 GitHub 并点“Submit new issue”；仓库是私有的时候，只有有权限的人能提交。浏览器里同时留一份副本，“反馈”列表中每条都有“提交到 GitHub”链接，可补交。目标仓库在 `index.html` 的 `<meta name="gwgz:issues-repo">` 里设置。

处理流程（数据库）：对 Claude 说“处理反馈”，Claude 会把数据库里的反馈导出到本目录的 `feedback.json`，逐条修改对应文章文件，修改后把该条标为“已处理”。

处理流程（GitHub Issue）：对 Claude 说“处理反馈”，Claude 读取仓库中标题以 `[反馈]` 开头的未关闭 Issue，逐条修改，修改后在 Issue 下回复并关闭。

每条反馈的字段：

| 字段 | 含义 |
|---|---|
| article / title | 文章 id 与篇名 |
| s | 句号（如 `3`，跨句为 `3-4`） |
| side | 原文 / 译文 |
| quote | 选中的文字 |
| gloss | （对单个词反馈时）当时的释义 |
| kind | 注释有误 / 译文不准 / 分词不当 / 原文有误 / 其他 |
| text | 说明 |
| status | open / done |
| at | 提交时间 |
