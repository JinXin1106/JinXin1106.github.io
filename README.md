# 我的技术博客

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 的中文技术博客。

## 目录结构

```
blog-workspace/
├─ .bin/hugo.exe        # 本地的 Hugo 可执行文件（不提交 git）
├─ content/
│  ├─ posts/            # 文章（Markdown）
│  ├─ about.md          # 关于页
│  ├─ archives.md       # 归档页
│  └─ search.md         # 搜索页
├─ themes/PaperMod/     # 主题（git submodule）
├─ archetypes/          # 新建文章的模板
├─ hugo.toml            # 站点配置
├─ serve.ps1            # 本地预览
├─ build.ps1            # 构建
└─ new-post.ps1         # 新建文章
```

## 日常写作

1. 新建文章：

   ```powershell
   .\new-post.ps1 hello-world
   ```

   也可以直接运行 `.\.bin\hugo.exe new content posts/hello-world.md`。

2. 编辑 `content/posts/hello-world.md`，完成后把 front matter 里的 `draft: true` 改为 `false`。

3. 本地预览：

   ```powershell
   .\serve.ps1
   ```

   浏览器打开 http://localhost:1313/ 。如果 PowerShell 提示禁止运行脚本，改用：

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\serve.ps1
   ```

4. 构建静态文件：

   ```powershell
   .\build.ps1
   ```

   生成的网站在 `public/` 目录。

## 发布前需要修改的地方

- `hugo.toml` 里的 `baseURL`：改成你的域名，例如 `https://你的名字.github.io/`
- `hugo.toml` 里的 `title`、`author`、`description`
- `hugo.toml` 里 `[params.homeInfoParams]` 的标题和简介
- `content/about.md` 里的自我介绍
- 需要社交图标 / 编辑链接时，取消注释 `hugo.toml` 里对应示例

## 部署到 GitHub Pages（概要）

1. 在 GitHub 新建仓库 `<用户名>.github.io`（或任意仓库名）。
2. 把本目录推到该仓库的 `main` 分支（themes/PaperMod 会作为 submodule 一起记录）。
3. 仓库 Settings → Pages → Source 选择 GitHub Actions，添加一个 Hugo 官方推荐的 Pages 工作流即可自动构建发布。

## 常用命令

| 目的 | 命令 |
| --- | --- |
| 新建文章 | `.\new-post.ps1 文章名` |
| 本地预览（含草稿） | `.\serve.ps1` |
| 构建 | `.\build.ps1` |
| 更新主题 | `git submodule update --remote themes/PaperMod` |
