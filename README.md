# MetaInfer Wiki

MetaInfer 团队的论文分享与每日学习笔记。

论文分享板块收录了活动期间的 16 篇论文。每日学习板块按日期记录每天学的内容，有论文，也有课程讲义、开源项目和产品更新。每篇论文按同一条线索展开：背景、问题、现有方法、现有方法的不足、论文的方法、实验与结果，最后是对 MetaInfer 的启发。

## 在线访问

**https://6eanut.github.io/metainfer-wiki/**

GitHub Pages 从 `main` 分支的 `docs/` 目录发布。推送之后 GitHub 会自动重新部署；`docs/.nojekyll` 让 Pages 直接发布静态文件，不经过 Jekyll。

## 本地运行

需要 Node.js 20 或更新版本来生成站点；本地预览只需要 Python 3，不需要安装任何依赖。

```bash
node build.mjs            # 读取 content/，生成 docs/
python3 scripts/serve.py  # 打开 http://localhost:2681
```

端口被占用时用 `python3 scripts/serve.py --port 2682`。

## 目录

| 路径 | 内容 |
|---|---|
| `content/papers/` | 16 篇分享论文，每篇一个 Markdown 文件，文件名以序号开头 |
| `content/daily/` | 每日学习记录，文件名是日期 |
| `build.mjs` | 零依赖的静态站点生成器 |
| `static/style.css` | 站点样式 |
| `docs/` | 生成出来的静态站点，GitHub Pages 从这里发布 |
| `tests/` | 生成器的单元测试 |
| `WRITING.md` | 写作规范 |

## 新增一页

在 `content/daily/` 下新建 `YYYY-MM-DD.md`，或者在 `content/papers/` 下新建一个 Markdown 文件。写好 front matter 和正文之后运行 `node build.mjs`，把 `content/` 和 `docs/` 一起提交。格式和写法见 `WRITING.md`。

## 验证

```bash
npm test
```

测试覆盖 front matter 解析、Markdown 渲染、目录生成和整站构建。浏览器里的显示效果没有自动化测试。

## 内容范围

- 论文内容来自 arXiv 上的原文，每篇只讲思想，不展开实现细节。论文版权归原作者所有，这里只做学习性质的摘述。
- 课程讲义来自 [CS2680 Modern AI Systems](https://cs2680.com/) 的公开幻灯片，课程名称和相关标识归其权利人所有。
- 「对 MetaInfer 的启发」是结合 [MetaInfer](https://github.com/HuangPuStar/MetaInfer) 公开仓库的设计写的，属于个人理解，不是项目结论。
- 分享日期只在有当期笔记的 6 篇论文上标注，其余论文的日期和讲解人待补。
