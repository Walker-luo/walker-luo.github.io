---
icon: fas fa-info-circle
order: 4
excerpt_separator: "<!--more-->"
description: Luo 的技术笔记、建站记录和联系方式。
description_en: Technical notes, the story behind this site and how to reach Luo.
---

{% if page.lang == 'en' %}
## Hi, I'm Luo.

I go by [{{ site.github.username }}]({{ site.social.links[0] }}) on GitHub. This is where I keep notes I want to find again, from a Linux command I rarely use to a deployment step I missed the first time around.

### Where to start

- [Building this site]({{ '/en/posts/个人网页搭建/' | relative_url }}) covers the changes I made to Chirpy and how I deployed it on GitHub Pages.
{% if site.categories.CTF %}- [CTF notes]({{ '/en/categories/ctf/' | relative_url }}) collect what I learn from web challenges.
{% endif %}- [The archive]({{ '/en/archives/' | relative_url }}) lists all posts by date.

### Get in touch

Spot a mistake? Leave a comment below the post or [email me](mailto:{{ site.social.email }}).
### Privacy

On the live site, [Busuanzi](https://busuanzi.9420.ltd/) counts views using the site domain and page path. The counter skips requests when Do Not Track or Global Privacy Control is enabled. Comments load from GitHub when you approach the end of a post. Both services can see your IP address when your browser connects.
{% else %}
## 你好，我是 Luo。

我在 GitHub 上用的名字是 [{{ site.github.username }}]({{ site.social.links[0] }})。我把自己下次还会查的东西写在这里，比如偶尔才用一次的 Linux 命令，或是第一次部署网站时漏掉的步骤。

### 从哪里开始读

- [这个网站是怎么搭起来的]({{ '/posts/个人网页搭建/' | relative_url }})，记录了我修改 Chirpy 主题和部署到 GitHub Pages 的过程。
{% if site.categories.CTF %}- [CTF 笔记]({{ '/categories/ctf/' | relative_url }})，整理我在 Web 题目中学到的知识。
{% endif %}- [文章归档]({{ '/archives/' | relative_url }})，按时间浏览全部笔记。

### 联系我

如果发现文章里有疏漏，欢迎在文末留言，或[给我发邮件](mailto:{{ site.social.email }})。
### 隐私说明

正式站点通过[不蒜子](https://busuanzi.9420.ltd/)按域名和页面路径统计浏览量。浏览器启用“请勿跟踪”或“全球隐私控制”后，本站会跳过计数。滚动至文章末尾附近时，页面会向 GitHub 请求公开评论。浏览器连接这些服务时，对方可以看到你的 IP 地址。
{% endif %}
