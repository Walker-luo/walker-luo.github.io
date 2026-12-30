# Walker-luo 的个人网页

[walker-luo.github.io](https://walker-luo.github.io) 使用 Jekyll 和 Chirpy 主题，记录 Linux、CTF 和个人网站搭建笔记。

## GitHub Pages 提供了什么资源？

| 资源 | 额度或能力 |
| --- | --- |
| 托管费用 | GitHub Free 可免费发布公开仓库的静态网站 |
| 域名 | 默认使用 `walker-luo.github.io`，也可绑定自己购买的域名 |
| HTTPS | 支持自动签发证书和强制 HTTPS，自定义域名需正确配置 DNS |
| 存储空间 | 源仓库建议不超过 1 GB，发布后的网站不得超过 1 GB |
| 月流量 | 软限制为 100 GB |
| 构建频率 | 每小时 10 次软限制，本站使用自定义 Actions 构建并发布，不受此项限制 |
| 部署时间 | 单次 Pages 部署超过 10 分钟会超时 |
| 个人站点 | 每个账号可有一个 `<用户名>.github.io` 主站 |
| 项目站点 | 每个仓库可有一个项目站，默认地址为 `<用户名>.github.io/<仓库名>/` |
| 自动化 | 公开仓库可免费使用标准 GitHub 托管的 Actions 运行器，支持推送触发和定时构建 |
| 运行环境 | 托管 HTML、CSS、JavaScript、图片和 PDF 等静态文件。没有常驻后端、数据库或 GPU |

网页中的 JavaScript 在访客设备上运行。需要保存数据时可接入外部服务。发布文件可公开访问，切勿包含 API 密钥、密码或私人资料。

官方文档见 [Pages 资源与用途限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)、[站点类型](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)、[HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)、[构建与运行环境](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)和 [Actions 定时任务](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。

## 本地预览

需要 Git、Ruby 3.x（至少 3.1，建议 3.3）和 Bundler。在项目根目录运行以下命令。

```bash
bash tools/init.sh
bash tools/run.sh
```

初始化脚本将 Ruby 依赖安装到 `vendor/bundle/` 并构建网站，可重复运行。若 macOS 默认使用系统 Ruby，脚本会优先查找 Homebrew 安装的 `ruby@3.3`。

打开 <http://127.0.0.1:4000>。编辑文章后页面会自动刷新，修改 `_config.yml` 后需重启服务。按 Ctrl+C 停止预览。后续启动只需运行 `bash tools/run.sh`。

## 内容维护

- `_posts/` 存放文章，文件名为 `YYYY-MM-DD-标题.md`。沿用已有文章的 Front Matter，`author` 对应 `_data/authors.yml` 中的作者键。
- `_tabs/` 存放关于、归档等页面。
- `_config.yml` 设置站点标题、语言、头像和社交链接。
- `assets/img/` 存放头像、图标和文章配图。

## 双语页面和个人介绍

默认中文站沿用原有链接，英文站位于 `/en/`。顶部的语言链接会切换到同一页面。编辑 [关于页面](_tabs/about.md) 可更新两种语言的个人介绍。GitHub 和邮箱来自 `_config.yml`。

- 新文章在 Front Matter 里填写 `title_en` 和 `description_en`。标题本身是英文时可省略 `title_en`。
- 英文正文放入 `_translations/en/`，文件名与原文完全一致，只写 Markdown 正文。可参考[建站笔记的译文](_translations/en/2025-02-03-个人网页搭建.md)。
- 没有译文时保留原文并标注正文语言。原文为英文时设置 `body_lang: en`。无需再向 `_posts/` 添加一篇文章。
- `_plugins/bilingual.rb` 在构建时生成英文页面和搜索索引，部署时保留现有的 Actions 构建方式以加载该插件。

## 文章评论和访问量

- **评论**使用公开的 [GitHub Issues](https://github.com/Walker-luo/walker-luo.github.io/issues)。首次留言使用 [评论模板](.github/ISSUE_TEMPLATE/post-comment.md)，保留预填标题并在 GitHub 提交。后续读者可在同一 Issue 回复。中英文版按文章日期和原始路径匹配讨论，修改这两项后也需同步修改 Issue 标题。模板合入默认分支后生效。
- 文章下方按需加载首条留言和前 100 条回复，完整讨论可在 GitHub 查看。GitHub 搜索可能存在索引延迟或限流。将单篇文章的 `comments` 设为 `false` 可以关闭该篇评论。
- **访问量**使用[不蒜子](https://busuanzi.9420.ltd/)的公开计数接口。页脚显示全站浏览次数，文章信息栏显示当前路径的浏览次数，中英文路径分别计数。浏览次数不等同于独立访客数。
- 只在生产构建且访问来源匹配 `site.url` 时计数。请求不带查询参数、锚点或持久访客标识。启用 DNT 或 GPC、离线或服务异常时不显示统计。第三方服务没有数据持久性保证。
- 清空 `_config.yml` 中的 `comments.provider` 或 `pageviews.provider` 可分别停用评论和统计。

## 构建与部署

停止预览后运行 `bash tools/test.sh`，生成生产版 `_site/`，并用 HTML-Proofer 检查站内链接、图片和脚本。此检查跳过外部网址。

仓库已包含编译好的主题资源。修改 JavaScript 或需要重新生成 Bootstrap 样式时，运行 `npm install` 和 `npm run build`，检查 `assets/js/dist/` 和 `_sass/vendors/` 的变更。

推送到 `master` 会触发 [GitHub Pages 部署工作流](.github/workflows/jekyll.yml)。本地初始化和预览都不会发布网站。
