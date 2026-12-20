(() => {
  'use strict';

  // ==================== 站点与仓库配置 ====================
  const CONFIG = {
    owner: 'JinXin1106',
    repo: 'JinXin1106.github.io',
    branch: 'main',
    postsDir: 'content/posts',
    imagesDir: 'static/images',
    siteUrl: 'https://aijin.xin',
    actionsUrl: 'https://github.com/JinXin1106/JinXin1106.github.io/actions',
    maxImageBytes: 5 * 1024 * 1024, // 5MB
    allowedImageTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    allowedImageExts: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    tokenKey: 'aijin_blog_admin_github_token',
    draftBackupKey: 'aijin_blog_admin_unsaved_draft',
  };

  // ==================== 应用状态 ====================
  const state = {
    token: '',
    posts: [],
    filter: 'all',
    search: '',
    editingPost: null, // null 表示新建；否则为已有文章对象 { slug, path, sha, extraFrontMatter, ... }
    slugManuallyEdited: false,
    isDirty: false,
    isSaving: false,
    isUploading: false,
    editorMode: 'edit', // 'edit' | 'split' | 'preview'
    uploadedPreviewMap: new Map(), // '/images/xxx.png' -> blob URL
    backupTimer: null,
  };

  // ==================== DOM 引用 ====================
  const $ = (id) => document.getElementById(id);

  const el = {
    btnBack: $('btn-back'),
    btnLogout: $('btn-logout'),
    brandTitle: $('brand-title'),
    toastContainer: $('toast-container'),

    // 登录视图
    viewLogin: $('view-login'),
    loginForm: $('login-form'),
    tokenInput: $('token-input'),
    btnToggleToken: $('btn-toggle-token'),
    btnLogin: $('btn-login'),
    loginError: $('login-error'),

    // 列表视图
    viewList: $('view-list'),
    listSubtitle: $('list-subtitle'),
    btnRefresh: $('btn-refresh'),
    btnNewPost: $('btn-new-post'),
    searchInput: $('search-input'),
    filterTabs: document.querySelectorAll('.filter-tab'),
    countAll: $('count-all'),
    countPublished: $('count-published'),
    countDraft: $('count-draft'),
    listError: $('list-error'),
    listLoading: $('list-loading'),
    postList: $('post-list'),
    listEmpty: $('list-empty'),

    // 编辑器视图
    viewEditor: $('view-editor'),
    publishSuccessBanner: $('publish-success-banner'),
    successTitle: $('success-title'),
    successDesc: $('success-desc'),
    successLinks: $('success-links'),
    btnCloseSuccess: $('btn-close-success'),
    recoveryBanner: $('recovery-banner'),
    btnRestoreDraft: $('btn-restore-draft'),
    btnDiscardDraft: $('btn-discard-draft'),
    editorError: $('editor-error'),

    fieldTitle: $('field-title'),
    metaDetails: $('meta-details'),
    metaSummaryStatus: $('meta-summary-status'),
    fieldSlug: $('field-slug'),
    slugLockBadge: $('slug-lock-badge'),
    slugHint: $('slug-hint'),
    fieldDate: $('field-date'),
    btnNowDate: $('btn-now-date'),
    fieldTags: $('field-tags'),
    fieldCategories: $('field-categories'),
    fieldSummary: $('field-summary'),
    fieldDraft: $('field-draft'),
    fieldShowToc: $('field-showtoc'),

    toolbarBtns: document.querySelectorAll('.tool-btn[data-action]'),
    btnUploadImage: $('btn-upload-image'),
    imageFileInput: $('image-file-input'),
    uploadStatus: $('upload-status'),
    uploadStatusText: $('upload-status-text'),
    modeBtns: document.querySelectorAll('.mode-btn'),
    editorPanes: $('editor-panes'),
    fieldBody: $('field-body'),
    markdownPreview: $('markdown-preview'),

    dangerZone: $('danger-zone'),
    btnDeletePost: $('btn-delete-post'),
    dirtyIndicator: $('dirty-indicator'),
    btnCancelEdit: $('btn-cancel-edit'),
    btnSavePost: $('btn-save-post'),
    saveBtnText: $('save-btn-text'),

    // 确认弹窗
    modalBackdrop: $('modal-backdrop'),
    modalTitle: $('modal-title'),
    modalMessage: $('modal-message'),
    modalCancel: $('modal-cancel'),
    modalConfirm: $('modal-confirm'),
  };

  // ==================== UTF-8 Base64 工具（使用 TextEncoder / TextDecoder） ====================
  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    return bytesToBase64(bytes);
  }

  function base64ToUtf8(base64) {
    const cleaned = base64.replace(/\s/g, '');
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  // ==================== 时间与 Slug 工具 ====================
  function getBeijingDateParts(date = new Date()) {
    const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return {
      year: shifted.getUTCFullYear(),
      month: pad(shifted.getUTCMonth() + 1),
      day: pad(shifted.getUTCDate()),
      hour: pad(shifted.getUTCHours()),
      minute: pad(shifted.getUTCMinutes()),
      second: pad(shifted.getUTCSeconds()),
    };
  }

  function nowBeijingISO() {
    const p = getBeijingDateParts();
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}+08:00`;
  }

  function defaultDateSlug() {
    const p = getBeijingDateParts();
    return `post-${p.year}${p.month}${p.day}-${p.hour}${p.minute}`;
  }

  function generateSlugFromTitle(title) {
    const cleaned = String(title || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .trim()
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || defaultDateSlug();
  }

  function sanitizeSlug(raw) {
    return String(raw || '')
      .toLowerCase()
      .trim()
      .replace(/\.md$/i, '')
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function formatDisplayDate(isoStr) {
    if (!isoStr) return '未知时间';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    const p = getBeijingDateParts(d);
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  }

  function parseCommaList(str) {
    return String(str || '')
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  // ==================== YAML Front Matter 解析与序列化 ====================
  function unquoteYamlString(val) {
    const s = val.trim();
    if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
      return s
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
      return s.slice(1, -1).replace(/''/g, "'");
    }
    return s;
  }

  function quoteYamlString(val) {
    const escaped = String(val || '')
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '')
      .replace(/\n/g, '\\n');
    return `"${escaped}"`;
  }

  function parseInlineYamlArray(raw) {
    const inner = raw.trim().slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let current = '';
    let quote = null;
    let escaped = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (escaped) {
        current += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\' && quote === '"') {
        current += ch;
        escaped = true;
        continue;
      }
      if (!quote && (ch === '"' || ch === "'")) {
        quote = ch;
        current += ch;
        continue;
      }
      if (quote && ch === quote) {
        quote = null;
        current += ch;
        continue;
      }
      if (!quote && ch === ',') {
        const val = unquoteYamlString(current);
        if (val) items.push(val);
        current = '';
        continue;
      }
      current += ch;
    }
    const last = unquoteYamlString(current);
    if (last) items.push(last);
    return items;
  }

  function parseMarkdownPost(rawContent, fallbackSlug) {
    const normalized = String(rawContent || '').replace(/\r\n/g, '\n');
    const meta = {
      title: fallbackSlug || '未命名文章',
      date: '',
      draft: false,
      tags: [],
      categories: [],
      summary: '',
      showToc: true,
    };
    const extraFrontMatter = [];
    let body = normalized;

    const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    if (match) {
      const fmBlock = match[1];
      body = normalized.slice(match[0].length).replace(/^\n+/, '');
      const lines = fmBlock.split('\n');
      const knownKeys = new Set(['title', 'date', 'draft', 'tags', 'categories', 'summary', 'showToc']);

      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        const kvMatch = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
        if (!kvMatch) {
          if (line.trim()) extraFrontMatter.push(line);
          i++;
          continue;
        }
        const key = kvMatch[1];
        const rawVal = kvMatch[2].trim();

        // 收集多行数组或缩进块
        const blockLines = [line];
        let j = i + 1;
        while (j < lines.length && (/^\s+-/.test(lines[j]) || /^\s{2,}\S/.test(lines[j]))) {
          blockLines.push(lines[j]);
          j++;
        }

        if (!knownKeys.has(key)) {
          extraFrontMatter.push(...blockLines);
          i = j;
          continue;
        }

        if (key === 'title') {
          meta.title = unquoteYamlString(rawVal) || meta.title;
        } else if (key === 'date') {
          meta.date = unquoteYamlString(rawVal);
        } else if (key === 'draft') {
          meta.draft = rawVal.toLowerCase() === 'true';
        } else if (key === 'showToc') {
          meta.showToc = rawVal.toLowerCase() !== 'false';
        } else if (key === 'summary') {
          meta.summary = unquoteYamlString(rawVal);
        } else if (key === 'tags' || key === 'categories') {
          if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
            meta[key] = parseInlineYamlArray(rawVal);
          } else if (!rawVal && blockLines.length > 1) {
            meta[key] = blockLines
              .slice(1)
              .map((l) => l.replace(/^\s*-\s*/, '').trim())
              .map(unquoteYamlString)
              .filter(Boolean);
          } else if (rawVal) {
            meta[key] = [unquoteYamlString(rawVal)];
          }
        }
        i = j;
      }
    }

    return { meta, body, extraFrontMatter };
  }

  function serializeMarkdownPost(meta, body, extraFrontMatter = []) {
    const formatArray = (arr) => `[${arr.map((item) => quoteYamlString(item)).join(', ')}]`;
    const lines = [
      '---',
      `title: ${quoteYamlString(meta.title)}`,
      `date: ${meta.date}`,
      `draft: ${meta.draft ? 'true' : 'false'}`,
      `tags: ${formatArray(meta.tags)}`,
      `categories: ${formatArray(meta.categories)}`,
      `summary: ${quoteYamlString(meta.summary)}`,
      `showToc: ${meta.showToc ? 'true' : 'false'}`,
    ];
    if (extraFrontMatter && extraFrontMatter.length > 0) {
      lines.push(...extraFrontMatter);
    }
    lines.push('---', '');

    const cleanBody = String(body || '').replace(/\r\n/g, '\n');
    return `${lines.join('\n')}${cleanBody.endsWith('\n') ? cleanBody : `${cleanBody}\n`}`;
  }

  // ==================== GitHub API 客户端 ====================
  class GitHubApiError extends Error {
    constructor(status, message, rawMessage) {
      super(message);
      this.name = 'GitHubApiError';
      this.status = status;
      this.rawMessage = rawMessage || '';
    }
  }

  function translateGitHubError(status, rawMessage = '', context = '') {
    const lower = String(rawMessage).toLowerCase();
    if (status === 401) {
      return '令牌无效或已过期，请重新粘贴有效的 GitHub 令牌（如已登录，可点击右上角「退出/更换令牌」）。';
    }
    if (status === 403) {
      if (lower.includes('rate limit')) {
        return 'GitHub API 请求过于频繁，触发了频率限制，请稍等几分钟后再试。';
      }
      return '权限不足：请检查该令牌是否已勾选仓库 JinXin1106/JinXin1106.github.io，并将 Contents 权限设为 Read and write。';
    }
    if (status === 404) {
      if (context === 'repo') {
        return '找不到仓库 JinXin1106/JinXin1106.github.io，请确认令牌已授权访问该仓库。';
      }
      return '找不到目标文件或目录（可能已被删除或移动），请刷新列表后重试。';
    }
    if (status === 409) {
      return '文件冲突（409）：这篇文章在别处已被修改过。为避免覆盖，请先复制备份当前内容，返回列表刷新后再重新编辑。';
    }
    if (status === 422) {
      if (lower.includes('sha') || lower.includes('already exists')) {
        return '文件名冲突（422）：该文件名（slug）已存在，请换一个新的文件名再保存。';
      }
      return `提交参数校验失败（422）：${rawMessage || '请检查文件名或内容格式'}`;
    }
    if (status >= 500) {
      return `GitHub 服务器暂时异常（HTTP ${status}），请稍后重试。`;
    }
    return rawMessage ? `操作失败（HTTP ${status}）：${rawMessage}` : `操作失败（HTTP ${status}）`;
  }

  async function githubRequest(path, options = {}, context = '') {
    const method = (options.method || 'GET').toUpperCase();
    const token = options.token || state.token;
    let url = `https://api.github.com${path}`;
    if (method === 'GET') {
      const sep = url.includes('?') ? '&' : '?';
      url += `${sep}_t=${Date.now()}`;
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: 'no-store',
      });
    } catch {
      throw new GitHubApiError(
        0,
        '无法连接到 GitHub API，请检查网络连接（国内网络偶尔波动，可稍后重试）。'
      );
    }

    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const rawMsg = data && data.message ? data.message : response.statusText;
      throw new GitHubApiError(
        response.status,
        translateGitHubError(response.status, rawMsg, context),
        rawMsg
      );
    }
    return data;
  }

  function encodeRepoPath(repoPath) {
    return repoPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
  }

  async function verifyToken(token) {
    // 1. 验证令牌本身有效（防止公共仓库匿名读取假成功）
    const repo = await githubRequest(
      `/repos/${CONFIG.owner}/${CONFIG.repo}`,
      { token },
      'repo'
    );
    if (!repo || !repo.permissions) {
      throw new GitHubApiError(
        401,
        '无法确认令牌权限，请检查是否粘贴了完整的 Fine-grained Personal Access Token。'
      );
    }
    if (!repo.permissions.push) {
      throw new GitHubApiError(
        403,
        '该令牌只有只读权限，无法发布或修改文章。请到 GitHub 将该令牌的 Repository permissions → Contents 设为 Read and write。'
      );
    }
    return repo;
  }

  async function fetchPostFile(repoPath) {
    const file = await githubRequest(
      `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(repoPath)}?ref=${encodeURIComponent(CONFIG.branch)}`
    );
    const rawContent = base64ToUtf8(file.content || '');
    const slug = file.name.replace(/\.md$/i, '');
    const parsed = parseMarkdownPost(rawContent, slug);
    return {
      slug,
      name: file.name,
      path: file.path,
      sha: file.sha,
      meta: parsed.meta,
      body: parsed.body,
      extraFrontMatter: parsed.extraFrontMatter,
    };
  }

  async function fetchAllPosts() {
    let entries = [];
    try {
      entries = await githubRequest(
        `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(CONFIG.postsDir)}?ref=${encodeURIComponent(CONFIG.branch)}`
      );
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 404) {
        return [];
      }
      throw err;
    }

    if (!Array.isArray(entries)) return [];
    const mdFiles = entries.filter(
      (item) => item.type === 'file' && item.name.toLowerCase().endsWith('.md') && item.name !== '_index.md'
    );

    // 限制并发数为 6，避免一次拉取过多文件触发限流
    const results = [];
    const concurrency = 6;
    let index = 0;

    async function worker() {
      while (index < mdFiles.length) {
        const current = mdFiles[index++];
        try {
          const post = await fetchPostFile(current.path);
          results.push(post);
        } catch (err) {
          // 单篇文章读取失败时不阻塞整体列表
          console.error('读取文章失败:', current.path, err);
        }
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, mdFiles.length) }, () => worker());
    await Promise.all(workers);

    results.sort((a, b) => {
      const ta = Date.parse(a.meta.date || '') || 0;
      const tb = Date.parse(b.meta.date || '') || 0;
      if (tb !== ta) return tb - ta;
      return b.slug.localeCompare(a.slug);
    });
    return results;
  }

  async function checkFileExists(repoPath) {
    try {
      await githubRequest(
        `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(repoPath)}?ref=${encodeURIComponent(CONFIG.branch)}`
      );
      return true;
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 404) {
        return false;
      }
      throw err;
    }
  }

  // ==================== UI 辅助函数 ====================
  function showToast(message, type = 'default', duration = 3000) {
    const node = document.createElement('div');
    node.className = `toast${type !== 'default' ? ` toast-${type}` : ''}`;
    node.textContent = message;
    el.toastContainer.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity 0.25s';
      setTimeout(() => node.remove(), 260);
    }, duration);
  }

  function showAlert(targetEl, message) {
    if (!message) {
      targetEl.classList.add('hidden');
      targetEl.textContent = '';
      return;
    }
    targetEl.textContent = message;
    targetEl.classList.remove('hidden');
  }

  function showConfirmModal({ title, message, confirmText = '确认', danger = true }) {
    return new Promise((resolve) => {
      el.modalTitle.textContent = title;
      el.modalMessage.textContent = message;
      el.modalConfirm.textContent = confirmText;
      el.modalConfirm.className = danger ? 'btn btn-danger' : 'btn btn-primary';
      el.modalBackdrop.classList.remove('hidden');

      const cleanup = (result) => {
        el.modalBackdrop.classList.add('hidden');
        el.modalConfirm.removeEventListener('click', onConfirm);
        el.modalCancel.removeEventListener('click', onCancel);
        el.modalBackdrop.removeEventListener('click', onBackdrop);
        resolve(result);
      };

      const onConfirm = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => {
        if (e.target === el.modalBackdrop) cleanup(false);
      };

      el.modalConfirm.addEventListener('click', onConfirm);
      el.modalCancel.addEventListener('click', onCancel);
      el.modalBackdrop.addEventListener('click', onBackdrop);
    });
  }

  function switchView(viewName) {
    el.viewLogin.classList.toggle('hidden', viewName !== 'login');
    el.viewList.classList.toggle('hidden', viewName !== 'list');
    el.viewEditor.classList.toggle('hidden', viewName !== 'editor');

    el.btnLogout.classList.toggle('hidden', viewName === 'login');
    el.btnBack.classList.toggle('hidden', viewName !== 'editor');
    el.brandTitle.classList.toggle('hidden', viewName === 'editor' && window.innerWidth < 460);

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ==================== 登录与退出 ====================
  async function handleLoginSubmit(e) {
    e.preventDefault();
    const token = el.tokenInput.value.trim();
    if (!token) {
      showAlert(el.loginError, '请粘贴 GitHub 访问令牌。');
      return;
    }
    showAlert(el.loginError, '');
    el.btnLogin.disabled = true;
    el.btnLogin.querySelector('.btn-text').textContent = '正在验证令牌...';

    try {
      await verifyToken(token);
      state.token = token;
      localStorage.setItem(CONFIG.tokenKey, token);
      el.tokenInput.value = '';
      showToast('验证成功，欢迎回来', 'success');
      switchView('list');
      await loadPostList();
    } catch (err) {
      showAlert(el.loginError, err.message || '令牌验证失败，请重试。');
    } finally {
      el.btnLogin.disabled = false;
      el.btnLogin.querySelector('.btn-text').textContent = '验证并进入后台';
    }
  }

  async function handleLogout() {
    if (!el.viewEditor.classList.contains('hidden') && state.isDirty) {
      const ok = await showConfirmModal({
        title: '有未保存的修改',
        message: '当前文章还有未提交到 GitHub 的内容，确定要退出并清除本机令牌吗？',
        confirmText: '确认退出',
      });
      if (!ok) return;
    }
    localStorage.removeItem(CONFIG.tokenKey);
    state.token = '';
    state.posts = [];
    state.editingPost = null;
    state.isDirty = false;
    switchView('login');
    showToast('已清除本机保存的令牌');
  }

  // ==================== 文章列表视图 ====================
  async function loadPostList() {
    showAlert(el.listError, '');
    el.listEmpty.classList.add('hidden');
    el.listLoading.classList.remove('hidden');
    el.postList.innerHTML = '';
    el.listSubtitle.textContent = '正在从 GitHub 同步...';

    try {
      state.posts = await fetchAllPosts();
      renderPostList();
    } catch (err) {
      showAlert(el.listError, err.message || '读取文章列表失败。');
      el.listSubtitle.textContent = '读取失败';
    } finally {
      el.listLoading.classList.add('hidden');
    }
  }

  function renderPostList() {
    const total = state.posts.length;
    const draftCount = state.posts.filter((p) => p.meta.draft).length;
    const publishedCount = total - draftCount;

    el.countAll.textContent = String(total);
    el.countPublished.textContent = String(publishedCount);
    el.countDraft.textContent = String(draftCount);
    el.listSubtitle.textContent = `共 ${total} 篇文章（已发布 ${publishedCount} 篇，草稿 ${draftCount} 篇）`;

    const keyword = state.search.trim().toLowerCase();
    const filtered = state.posts.filter((post) => {
      if (state.filter === 'published' && post.meta.draft) return false;
      if (state.filter === 'draft' && !post.meta.draft) return false;
      if (!keyword) return true;
      const haystack = [
        post.meta.title,
        post.slug,
        post.meta.summary,
        ...(post.meta.tags || []),
        ...(post.meta.categories || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });

    el.postList.innerHTML = '';
    if (filtered.length === 0) {
      el.listEmpty.classList.remove('hidden');
      return;
    }
    el.listEmpty.classList.add('hidden');

    const fragment = document.createDocumentFragment();
    for (const post of filtered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'post-card';
      card.addEventListener('click', () => openEditor(post));

      const top = document.createElement('div');
      top.className = 'post-card-top';

      const title = document.createElement('h3');
      title.className = 'post-card-title';
      title.textContent = post.meta.title;

      const badge = document.createElement('span');
      badge.className = `badge ${post.meta.draft ? 'badge-draft' : 'badge-published'}`;
      badge.textContent = post.meta.draft ? '草稿' : '已发布';

      top.appendChild(title);
      top.appendChild(badge);
      card.appendChild(top);

      if (post.meta.summary) {
        const summary = document.createElement('p');
        summary.className = 'post-card-summary';
        summary.textContent = post.meta.summary;
        card.appendChild(summary);
      }

      const metaRow = document.createElement('div');
      metaRow.className = 'post-card-meta';

      const dateSpan = document.createElement('span');
      dateSpan.textContent = formatDisplayDate(post.meta.date);
      metaRow.appendChild(dateSpan);

      const slugSpan = document.createElement('span');
      slugSpan.textContent = `${post.slug}.md`;
      metaRow.appendChild(slugSpan);

      for (const tag of post.meta.tags || []) {
        const pill = document.createElement('span');
        pill.className = 'tag-pill';
        pill.textContent = `#${tag}`;
        metaRow.appendChild(pill);
      }

      card.appendChild(metaRow);
      fragment.appendChild(card);
    }

    el.postList.appendChild(fragment);
  }

  // ==================== 编辑器视图 ====================
  function openEditor(post = null) {
    state.editingPost = post ? { ...post } : null;
    state.slugManuallyEdited = Boolean(post);
    state.isDirty = false;

    showAlert(el.editorError, '');
    el.publishSuccessBanner.classList.add('hidden');
    el.recoveryBanner.classList.add('hidden');

    if (post) {
      el.fieldTitle.value = post.meta.title || '';
      el.fieldSlug.value = post.slug;
      el.fieldSlug.readOnly = true;
      el.fieldSlug.disabled = true;
      el.slugLockBadge.classList.remove('hidden');
      el.slugHint.textContent = '已有文章文件名已锁定，避免修改文件名导致产生重复文章或旧链接失效。';

      el.fieldDate.value = post.meta.date || nowBeijingISO();
      el.fieldTags.value = (post.meta.tags || []).join(', ');
      el.fieldCategories.value = (post.meta.categories || []).join(', ');
      el.fieldSummary.value = post.meta.summary || '';
      el.fieldDraft.checked = Boolean(post.meta.draft);
      el.fieldShowToc.checked = post.meta.showToc !== false;
      el.fieldBody.value = post.body || '';
      el.dangerZone.classList.remove('hidden');
      // 手机端编辑已有文章时默认折叠元数据，让正文更靠上
      el.metaDetails.open = window.innerWidth >= 680;
    } else {
      el.fieldTitle.value = '';
      el.fieldSlug.value = defaultDateSlug();
      el.fieldSlug.readOnly = false;
      el.fieldSlug.disabled = false;
      el.slugLockBadge.classList.add('hidden');
      el.slugHint.textContent = '仅支持小写英文字母、数字和连字符（-），中文标题会自动生成日期文件名。';

      el.fieldDate.value = nowBeijingISO();
      el.fieldTags.value = '';
      el.fieldCategories.value = '';
      el.fieldSummary.value = '';
      el.fieldDraft.checked = false;
      el.fieldShowToc.checked = true;
      el.fieldBody.value = '';
      el.dangerZone.classList.add('hidden');
      el.metaDetails.open = true;
    }

    updateSaveButtonLabel();
    updateMetaSummaryStatus();
    setDirty(false);

    // 桌面端默认开启分屏预览，手机端默认编辑模式
    setEditorMode(window.innerWidth >= 960 ? 'split' : 'edit');
    renderPreview();
    checkLocalDraftBackup();
    switchView('editor');
  }

  function updateSaveButtonLabel() {
    const isDraft = el.fieldDraft.checked;
    if (state.editingPost) {
      el.saveBtnText.textContent = isDraft ? '保存草稿' : '更新文章';
    } else {
      el.saveBtnText.textContent = isDraft ? '保存草稿' : '发布文章';
    }
  }

  function updateMetaSummaryStatus() {
    const parts = [el.fieldDraft.checked ? '草稿' : '公开'];
    const tags = parseCommaList(el.fieldTags.value);
    if (tags.length > 0) parts.push(`${tags.length} 个标签`);
    el.metaSummaryStatus.textContent = parts.join(' · ');
  }

  function setDirty(dirty) {
    state.isDirty = dirty;
    el.dirtyIndicator.textContent = dirty ? '有未保存的修改' : state.editingPost ? '已同步最新内容' : '新建文章';
    if (dirty) {
      scheduleDraftBackup();
    }
  }

  // ==================== 本地草稿防丢失备份 ====================
  function getDraftBackupTargetId() {
    return state.editingPost ? `edit:${state.editingPost.slug}` : 'new';
  }

  function scheduleDraftBackup() {
    clearTimeout(state.backupTimer);
    state.backupTimer = setTimeout(() => {
      try {
        const payload = {
          targetId: getDraftBackupTargetId(),
          savedAt: Date.now(),
          title: el.fieldTitle.value,
          slug: el.fieldSlug.value,
          date: el.fieldDate.value,
          tags: el.fieldTags.value,
          categories: el.fieldCategories.value,
          summary: el.fieldSummary.value,
          draft: el.fieldDraft.checked,
          showToc: el.fieldShowToc.checked,
          body: el.fieldBody.value,
        };
        localStorage.setItem(CONFIG.draftBackupKey, JSON.stringify(payload));
      } catch {
        // 忽略 localStorage 空间不足
      }
    }, 600);
  }

  function clearDraftBackup() {
    clearTimeout(state.backupTimer);
    localStorage.removeItem(CONFIG.draftBackupKey);
    el.recoveryBanner.classList.add('hidden');
  }

  function checkLocalDraftBackup() {
    try {
      const raw = localStorage.getItem(CONFIG.draftBackupKey);
      if (!raw) return;
      const backup = JSON.parse(raw);
      if (!backup || backup.targetId !== getDraftBackupTargetId()) return;
      if (!backup.title && !backup.body) return;
      el.recoveryBanner.classList.remove('hidden');
    } catch {
      // 忽略损坏数据
    }
  }

  function restoreDraftBackup() {
    try {
      const raw = localStorage.getItem(CONFIG.draftBackupKey);
      if (!raw) return;
      const b = JSON.parse(raw);
      el.fieldTitle.value = b.title || '';
      if (!state.editingPost && b.slug) {
        el.fieldSlug.value = b.slug;
        state.slugManuallyEdited = true;
      }
      if (b.date) el.fieldDate.value = b.date;
      el.fieldTags.value = b.tags || '';
      el.fieldCategories.value = b.categories || '';
      el.fieldSummary.value = b.summary || '';
      el.fieldDraft.checked = Boolean(b.draft);
      el.fieldShowToc.checked = b.showToc !== false;
      el.fieldBody.value = b.body || '';
      updateSaveButtonLabel();
      updateMetaSummaryStatus();
      renderPreview();
      setDirty(true);
      el.recoveryBanner.classList.add('hidden');
      showToast('已恢复上次未保存的内容', 'success');
    } catch {
      clearDraftBackup();
    }
  }

  // ==================== Markdown 实时预览（本地 marked + DOMPurify） ====================
  function setEditorMode(mode) {
    state.editorMode = mode;
    el.editorPanes.classList.remove('mode-edit', 'mode-split', 'mode-preview');
    el.editorPanes.classList.add(`mode-${mode}`);
    el.modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (mode !== 'edit') {
      renderPreview();
    }
  }

  function renderPreview() {
    if (state.editorMode === 'edit') return;
    const rawMd = el.fieldBody.value || '';
    if (!rawMd.trim()) {
      el.markdownPreview.innerHTML = '<p style="color: var(--text-muted);">这里将显示文章的实时渲染预览。</p>';
      return;
    }

    let html = '';
    if (window.marked && typeof window.marked.parse === 'function') {
      html = window.marked.parse(rawMd, { gfm: true, breaks: true });
    } else {
      html = rawMd.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
    }

    const safeHtml =
      window.DOMPurify && typeof window.DOMPurify.sanitize === 'function'
        ? window.DOMPurify.sanitize(html)
        : html;

    el.markdownPreview.innerHTML = safeHtml;

    // 让刚刚上传但 GitHub Pages 尚未构建完成的图片也能在预览里立即显示
    el.markdownPreview.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (state.uploadedPreviewMap.has(src)) {
        img.src = state.uploadedPreviewMap.get(src);
      }
    });

    // 预览内链接新标签页打开，避免离开编辑器
    el.markdownPreview.querySelectorAll('a').forEach((a) => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });
  }

  // ==================== Markdown 工具栏 ====================
  function insertAtCursor(before, after = '', placeholder = '') {
    const textarea = el.fieldBody;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    const selected = value.slice(start, end) || placeholder;
    const nextText = value.slice(0, start) + before + selected + after + value.slice(end);
    textarea.value = nextText;

    const cursorStart = start + before.length;
    const cursorEnd = cursorStart + selected.length;
    textarea.focus();
    textarea.setSelectionRange(cursorStart, cursorEnd);
    setDirty(true);
    renderPreview();
  }

  function handleToolbarAction(action) {
    switch (action) {
      case 'bold':
        insertAtCursor('**', '**', '加粗文字');
        break;
      case 'italic':
        insertAtCursor('*', '*', '斜体文字');
        break;
      case 'heading':
        insertAtCursor('\n## ', '\n', '小节标题');
        break;
      case 'link':
        insertAtCursor('[', '](https://example.com)', '链接文字');
        break;
      case 'inline-code':
        insertAtCursor('`', '`', '代码');
        break;
      case 'code-block':
        insertAtCursor('\n```text\n', '\n```\n', '在这里粘贴代码');
        break;
      case 'quote':
        insertAtCursor('\n> ', '\n', '引用内容');
        break;
      case 'list':
        insertAtCursor('\n- ', '\n', '列表项');
        break;
      default:
        break;
    }
  }

  // ==================== 图片上传（GitHub Contents API -> static/images/） ====================
  function buildSafeImageName(file) {
    const orig = file.name || 'image.png';
    const dotIdx = orig.lastIndexOf('.');
    let ext = dotIdx >= 0 ? orig.slice(dotIdx + 1).toLowerCase() : '';
    if (!CONFIG.allowedImageExts.includes(ext)) {
      const mimeMap = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
      };
      ext = mimeMap[file.type] || 'png';
    }
    const baseRaw = dotIdx >= 0 ? orig.slice(0, dotIdx) : orig;
    const baseClean = baseRaw
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);

    const p = getBeijingDateParts();
    const stamp = `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`;
    const base = baseClean || `img-${stamp}`;
    return { base, ext, stamp };
  }

  async function uploadImageFile(file) {
    if (!file) return;
    if (state.isUploading) {
      showToast('正在上传另一张图片，请稍候...');
      return;
    }

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const typeOk = CONFIG.allowedImageTypes.includes(file.type) || CONFIG.allowedImageExts.includes(ext);
    if (!typeOk) {
      showToast('仅支持 JPG、PNG、WebP、GIF 格式的图片', 'error', 4000);
      return;
    }

    if (file.size > CONFIG.maxImageBytes) {
      const mb = (file.size / 1024 / 1024).toFixed(1);
      showToast(`图片太大（${mb} MB），单张图片上限为 5 MB`, 'error', 4000);
      return;
    }

    state.isUploading = true;
    el.btnUploadImage.disabled = true;
    el.uploadStatus.classList.remove('hidden');
    el.uploadStatusText.textContent = `正在上传图片 ${file.name}...`;

    try {
      const { base, ext: safeExt, stamp } = buildSafeImageName(file);
      let fileName = `${base}.${safeExt}`;
      let repoPath = `${CONFIG.imagesDir}/${fileName}`;

      // 检查是否重名，重名自动加时间戳和随机后缀避免覆盖
      const exists = await checkFileExists(repoPath);
      if (exists) {
        const rand = Math.random().toString(36).slice(2, 6);
        fileName = `${base}-${stamp}-${rand}.${safeExt}`;
        repoPath = `${CONFIG.imagesDir}/${fileName}`;
      }

      const arrayBuffer = await file.arrayBuffer();
      const base64Content = bytesToBase64(new Uint8Array(arrayBuffer));

      await githubRequest(
        `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(repoPath)}`,
        {
          method: 'PUT',
          body: {
            message: `上传图片：${fileName}`,
            content: base64Content,
            branch: CONFIG.branch,
          },
        }
      );

      const webPath = `/images/${fileName}`;
      const blobUrl = URL.createObjectURL(file);
      state.uploadedPreviewMap.set(webPath, blobUrl);

      const altText = (file.name || '图片').replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '') || '图片说明';
      insertAtCursor(`![${altText}](${webPath})`, '');
      showToast('图片上传成功，已插入正文', 'success');
    } catch (err) {
      showAlert(el.editorError, err.message || '图片上传失败，请重试。');
      showToast('图片上传失败', 'error');
    } finally {
      state.isUploading = false;
      el.btnUploadImage.disabled = false;
      el.uploadStatus.classList.add('hidden');
      el.imageFileInput.value = '';
    }
  }

  // ==================== 保存 / 发布 / 删除文章 ====================
  async function handleSavePost() {
    if (state.isSaving) return;
    showAlert(el.editorError, '');
    el.publishSuccessBanner.classList.add('hidden');

    const title = el.fieldTitle.value.trim();
    if (!title) {
      showAlert(el.editorError, '请填写文章标题。');
      el.fieldTitle.focus();
      return;
    }

    let slug = state.editingPost ? state.editingPost.slug : sanitizeSlug(el.fieldSlug.value);
    if (!slug) {
      slug = generateSlugFromTitle(title);
      el.fieldSlug.value = slug;
    }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
      showAlert(el.editorError, '文件名（slug）只能包含小写英文字母、数字和连字符（-），且需以字母或数字开头。');
      el.metaDetails.open = true;
      el.fieldSlug.focus();
      return;
    }

    // 新建文章时在本地先检查是否重名
    if (!state.editingPost && state.posts.some((p) => p.slug === slug)) {
      showAlert(el.editorError, `文件名「${slug}.md」已存在，请换一个文件名后再保存。`);
      el.metaDetails.open = true;
      el.fieldSlug.focus();
      return;
    }

    const dateStr = el.fieldDate.value.trim() || nowBeijingISO();
    el.fieldDate.value = dateStr;

    const meta = {
      title,
      date: dateStr,
      draft: el.fieldDraft.checked,
      tags: parseCommaList(el.fieldTags.value),
      categories: parseCommaList(el.fieldCategories.value),
      summary: el.fieldSummary.value.trim(),
      showToc: el.fieldShowToc.checked,
    };
    const body = el.fieldBody.value;
    const extraFrontMatter = state.editingPost ? state.editingPost.extraFrontMatter || [] : [];
    const markdown = serializeMarkdownPost(meta, body, extraFrontMatter);
    const base64Content = utf8ToBase64(markdown);

    const repoPath = `${CONFIG.postsDir}/${slug}.md`;
    const isUpdate = Boolean(state.editingPost);
    const commitMessage = isUpdate
      ? `更新文章：${title}`
      : meta.draft
      ? `新建草稿：${title}`
      : `发布文章：${title}`;

    const requestBody = {
      message: commitMessage,
      content: base64Content,
      branch: CONFIG.branch,
    };
    if (isUpdate) {
      requestBody.sha = state.editingPost.sha;
    }

    state.isSaving = true;
    el.btnSavePost.disabled = true;
    el.saveBtnText.textContent = '正在提交...';

    try {
      const res = await githubRequest(
        `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(repoPath)}`,
        {
          method: 'PUT',
          body: requestBody,
        }
      );

      const newSha = res && res.content ? res.content.sha : state.editingPost?.sha;
      const savedPost = {
        slug,
        name: `${slug}.md`,
        path: repoPath,
        sha: newSha,
        meta,
        body,
        extraFrontMatter,
      };

      // 更新内存中的文章列表与当前编辑对象
      state.editingPost = savedPost;
      state.slugManuallyEdited = true;
      el.fieldSlug.value = slug;
      el.fieldSlug.readOnly = true;
      el.fieldSlug.disabled = true;
      el.slugLockBadge.classList.remove('hidden');
      el.dangerZone.classList.remove('hidden');

      const idx = state.posts.findIndex((p) => p.slug === slug);
      if (idx >= 0) {
        state.posts[idx] = savedPost;
      } else {
        state.posts.unshift(savedPost);
      }

      clearDraftBackup();
      setDirty(false);

      // 展示成功横幅与链接
      const postUrl = `${CONFIG.siteUrl}/posts/${encodeURIComponent(slug)}/`;
      el.successTitle.textContent = '已提交到 GitHub，约 1–3 分钟后自动上线';
      el.successDesc.textContent = meta.draft
        ? '当前为「草稿」状态，已安全保存到仓库，不会在公开网站显示；取消草稿开关并保存后即可公开。'
        : 'GitHub Actions 正在自动构建并发布网站，稍候即可通过下方链接访问。';

      el.successLinks.innerHTML = '';
      const actionsLink = document.createElement('a');
      actionsLink.href = CONFIG.actionsUrl;
      actionsLink.target = '_blank';
      actionsLink.rel = 'noopener noreferrer';
      actionsLink.textContent = '查看部署进度（GitHub Actions）↗';
      el.successLinks.appendChild(actionsLink);

      if (!meta.draft) {
        const postLink = document.createElement('a');
        postLink.href = postUrl;
        postLink.target = '_blank';
        postLink.rel = 'noopener noreferrer';
        postLink.textContent = '打开文章线上地址 ↗';
        el.successLinks.appendChild(postLink);
      }

      el.publishSuccessBanner.classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('已成功提交到 GitHub', 'success');
    } catch (err) {
      showAlert(el.editorError, err.message || '保存失败，请重试。');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      state.isSaving = false;
      el.btnSavePost.disabled = false;
      updateSaveButtonLabel();
    }
  }

  async function handleDeletePost() {
    if (!state.editingPost) return;
    const { slug, path, sha, meta } = state.editingPost;
    const confirmed = await showConfirmModal({
      title: '确认删除这篇文章？',
      message: `即将从 GitHub 仓库永久删除《${meta.title}》（${slug}.md）。删除后网站将在 1–3 分钟内同步更新。`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!confirmed) return;

    el.btnDeletePost.disabled = true;
    el.btnDeletePost.textContent = '正在删除...';

    try {
      await githubRequest(
        `/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${encodeRepoPath(path)}`,
        {
          method: 'DELETE',
          body: {
            message: `删除文章：${meta.title}`,
            sha,
            branch: CONFIG.branch,
          },
        }
      );

      state.posts = state.posts.filter((p) => p.slug !== slug);
      state.editingPost = null;
      clearDraftBackup();
      setDirty(false);
      showToast('文章已删除，约 1–3 分钟后同步上线', 'success');
      renderPostList();
      switchView('list');
    } catch (err) {
      showAlert(el.editorError, err.message || '删除失败，请重试。');
    } finally {
      el.btnDeletePost.disabled = false;
      el.btnDeletePost.textContent = '删除这篇文章';
    }
  }

  async function handleBackToList() {
    if (state.isDirty) {
      const ok = await showConfirmModal({
        title: '离开编辑页？',
        message: '当前有尚未提交到 GitHub 的修改，确定要返回文章列表吗？',
        confirmText: '确认返回',
        danger: true,
      });
      if (!ok) return;
    }
    state.editingPost = null;
    state.isDirty = false;
    renderPostList();
    switchView('list');
  }

  // ==================== 事件绑定与初始化 ====================
  function bindEvents() {
    // 登录
    el.loginForm.addEventListener('submit', handleLoginSubmit);
    el.btnToggleToken.addEventListener('click', () => {
      const isPwd = el.tokenInput.type === 'password';
      el.tokenInput.type = isPwd ? 'text' : 'password';
      el.btnToggleToken.textContent = isPwd ? '隐藏' : '显示';
    });
    el.btnLogout.addEventListener('click', handleLogout);

    // 列表
    el.btnRefresh.addEventListener('click', loadPostList);
    el.btnNewPost.addEventListener('click', () => openEditor(null));
    el.searchInput.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderPostList();
    });
    el.filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        state.filter = tab.dataset.filter;
        el.filterTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        renderPostList();
      });
    });

    // 编辑器导航与表单
    el.btnBack.addEventListener('click', handleBackToList);
    el.btnCancelEdit.addEventListener('click', handleBackToList);
    el.btnSavePost.addEventListener('click', handleSavePost);
    el.btnDeletePost.addEventListener('click', handleDeletePost);
    el.btnCloseSuccess.addEventListener('click', () => el.publishSuccessBanner.classList.add('hidden'));
    el.btnRestoreDraft.addEventListener('click', restoreDraftBackup);
    el.btnDiscardDraft.addEventListener('click', clearDraftBackup);

    el.fieldTitle.addEventListener('input', () => {
      if (!state.editingPost && !state.slugManuallyEdited) {
        el.fieldSlug.value = generateSlugFromTitle(el.fieldTitle.value);
      }
      setDirty(true);
    });

    el.fieldSlug.addEventListener('input', () => {
      state.slugManuallyEdited = true;
      setDirty(true);
    });
    el.fieldSlug.addEventListener('blur', () => {
      if (!state.editingPost) {
        el.fieldSlug.value = sanitizeSlug(el.fieldSlug.value) || generateSlugFromTitle(el.fieldTitle.value);
      }
    });

    el.btnNowDate.addEventListener('click', () => {
      el.fieldDate.value = nowBeijingISO();
      setDirty(true);
      showToast('已更新为当前时间');
    });

    [el.fieldDate, el.fieldTags, el.fieldCategories, el.fieldSummary].forEach((input) => {
      input.addEventListener('input', () => {
        updateMetaSummaryStatus();
        setDirty(true);
      });
    });

    el.fieldDraft.addEventListener('change', () => {
      updateSaveButtonLabel();
      updateMetaSummaryStatus();
      setDirty(true);
    });
    el.fieldShowToc.addEventListener('change', () => setDirty(true));

    el.fieldBody.addEventListener('input', () => {
      setDirty(true);
      if (state.editorMode !== 'edit') {
        renderPreview();
      }
    });

    // 工具栏与预览切换
    el.toolbarBtns.forEach((btn) => {
      btn.addEventListener('click', () => handleToolbarAction(btn.dataset.action));
    });
    el.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => setEditorMode(btn.dataset.mode));
    });

    // 图片上传（点击、粘贴、拖拽）
    el.btnUploadImage.addEventListener('click', () => el.imageFileInput.click());
    el.imageFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) uploadImageFile(file);
    });

    el.fieldBody.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            uploadImageFile(file);
            return;
          }
        }
      }
    });

    el.fieldBody.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    });
    el.fieldBody.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        e.preventDefault();
        uploadImageFile(files[0]);
      }
    });

    // 快捷键 Ctrl+S / Cmd+S 保存
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (!el.viewEditor.classList.contains('hidden')) {
          e.preventDefault();
          handleSavePost();
        }
      }
    });

    // 刷新/关闭页面前提醒未保存内容
    window.addEventListener('beforeunload', (e) => {
      if (state.isDirty && !el.viewEditor.classList.contains('hidden')) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  async function init() {
    bindEvents();

    const savedToken = localStorage.getItem(CONFIG.tokenKey);
    if (!savedToken) {
      switchView('login');
      return;
    }

    state.token = savedToken;
    switchView('list');
    try {
      await verifyToken(savedToken);
      await loadPostList();
    } catch (err) {
      if (err instanceof GitHubApiError && (err.status === 401 || err.status === 403)) {
        localStorage.removeItem(CONFIG.tokenKey);
        state.token = '';
        switchView('login');
        showAlert(el.loginError, err.message);
      } else {
        showAlert(el.listError, err.message || '初始化失败，请点击刷新重试。');
      }
    }
  }

  init();
})();
