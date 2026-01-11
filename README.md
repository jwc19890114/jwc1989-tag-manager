# Qwen Tag Manager (Obsidian Plugin)

用 Qwen (DashScope 兼容接口) 为 Obsidian 笔记自动生成标签，支持单笔记和文件夹批量处理，关注速度与 token 开销。

## 功能

- 单笔记生成标签（可勾选确认）
- 文件夹批量生成标签
- Qwen DashScope 兼容接口（`/compatible-mode/v1`）
- 控制 token 开销（内容截断、max tokens）
- 缓存同内容结果，降低重复请求

## 安装（开发版手动安装）

1. 打开你的库目录，进入 `.<你的库>/.obsidian/plugins/`
2. 新建文件夹：`qwen-tag-manager`
3. 复制文件到该文件夹：
   - `main.js`
   - `manifest.json`
   - `styles.css`
   - `versions.json`
4. 在 Obsidian：设置 → 第三方插件 → 关闭安全模式 → 启用本插件

## 使用方法

- 单笔记：
  - 左侧 Ribbon 图标，或命令面板运行 “Suggest tags for current note”
- 文件夹批量：
  - 右键文件夹 → “Suggest tags for folder (Qwen)”
  - 或命令面板运行 “Suggest tags for a folder”

## 设置项

- API key：DashScope 兼容 API Key
- API base URL：默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`
- Model：默认 `qwen-max`
- Tag count：每次建议标签数量
- Max content chars：截断正文长度，控制 token
- Temperature：低值更稳定
- Max tokens：响应长度上限
- Skip notes with tags：已有标签则跳过
- Enable cache / Cache size：重复内容直接用缓存
- Batch delay (ms)：批量时每条请求间隔，避免限流

## 安全性说明

- 仅修改笔记的 front matter `tags` 字段
- 不改动正文内容

## 常见问题

**Q: 批量处理会不会等全部结束才写入？**  
A: 不会。它是逐个文件处理，拿到结果就写入。

**Q: `max_tokens=64` 大概是多少字？**  
A: 中文大约 40–80 字范围；纯标签输出一般 32–64 就足够。

## 开发备注

插件使用 Obsidian API，调用 Qwen DashScope 兼容接口的 `chat/completions`。如需调整提示词/解析规则，请修改 `src/main.ts` 中 `callQwen` 与 `parseTags`。

## 开发与构建

```bash
npm install
npm run dev
```

发布前构建（生成 `main.js`）：

```bash
npm run build
```
