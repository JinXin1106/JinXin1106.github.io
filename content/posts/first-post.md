---
title: "你好，博客"
date: 2026-12-20T15:00:00+08:00
draft: false
tags: ["博客", "Hugo"]
categories: ["随笔"]
summary: "第一篇文章：这个博客是怎么搭起来的，以及以后怎么用它。"
showToc: true
---

这是我的第一篇博客文章，记录一下这个站点是怎么搭起来的。

## 为什么写博客

- 把学过的技术整理成文字，是最好的复习方式
- 踩过的坑写下来，下次自己也能查到
- 长期积累，形成自己的知识库

## 站点是怎么搭的

这个站点用 [Hugo](https://gohugo.io/) 生成，主题是 [PaperMod](https://github.com/adityatelange/hugo-PaperMod)，文章全部是 Markdown 文件。

```bash
# 本地预览（草稿也会显示）
.\.bin\hugo.exe server -D

# 新建文章
.\.bin\hugo.exe new content posts/my-new-post.md
```

## 接下来

把每篇新文章写好后，同步发到掘金和知乎，主站保留完整版本。

> 内容在自己手里，才最踏实。
