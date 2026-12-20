# 我的技术博客

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 的中文技术博客。

- 线上地址：https://aijin.xin/
- 仓库：https://github.com/JinXin1106/JinXin1106.github.io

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

- `hugo.toml` 里的 `baseURL`：已设为当前域名 `https://aijin.xin/`；以后换域名时同步修改这里，并在 GitHub Pages 设置里更新 Custom domain
- `hugo.toml` 里的 `title`、`author`、`description`
- `hugo.toml` 里 `[params.homeInfoParams]` 的标题和简介
- `content/about.md` 里的自我介绍
- 需要社交图标 / 编辑链接时，取消注释 `hugo.toml` 里对应示例

## 部署到 GitHub Pages

仓库已内置自动部署工作流：`.github/workflows/hugo.yaml`。推送到 `main` 分支后会自动构建并发布到 GitHub Pages，不需要手动上传 `public/`。

### 首次部署步骤

1. 在 GitHub 新建仓库：
   - 想用 `https://<用户名>.github.io/` 作为地址：仓库名必须是 `<用户名>.github.io`。
   - 想用 `https://<用户名>.github.io/<仓库名>/`：仓库名任意即可。
2. 关联远程仓库并推送（把 `<用户名>`、`<仓库名>` 换成实际值）：

   ```bash
   cd E:/blog-workspace
   git remote add origin https://github.com/<用户名>/<仓库名>.git
   git push -u origin main
   ```

   如果 HTTPS 推送要求认证，推荐使用 GitHub CLI（`gh auth login`）或 SSH。

3. 打开仓库的 **Settings → Pages → Build and deployment**，把 **Source** 设为 **GitHub Actions**。

   > **必须先完成这一步**：工作流使用的 `GITHUB_TOKEN` 没有创建 Pages 站点的权限（会报 `Resource not accessible by integration`），所以无法由工作流自动启用。启用后重新运行工作流即可。
4. 打开仓库的 **Actions** 页面，等待 `Deploy Hugo site to Pages` 工作流运行完成，然后访问它给出的网址。

### 说明

- 工作流会在构建时自动用 Pages 提供的地址覆盖 `baseURL`，所以 `hugo.toml` 里的占位地址不影响线上访问；改完域名或仓库名后重新跑一次工作流即可。
- 主题作为 git submodule 记录，工作流已配置 `submodules: recursive`，会随仓库一起拉取。
- 在手动启用 Pages 之前，工作流会在 `Setup Pages` 步骤失败（`Get Pages site failed. Error: Not Found`），这是预期现象；启用后到 Actions 页面点 **Re-run all jobs** 即可。
- 以后每次 `git push` 到 `main` 都会自动重新发布；也可以在 Actions 页面手动点击 **Run workflow**。
- 本地 `public/` 与 `.bin/` 已在 `.gitignore` 中，不会被提交。

## 常用命令

| 目的 | 命令 |
| --- | --- |
| 新建文章 | `.\new-post.ps1 文章名` |
| 本地预览（含草稿） | `.\serve.ps1` |
| 构建 | `.\build.ps1` |
| 更新主题 | `git submodule update --remote themes/PaperMod` |
