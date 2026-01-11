import {
  addIcon,
  App,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  TFolder
} from "obsidian";

interface CacheEntry {
  tags: string[];
  ts: number;
}

interface QwenTagSettings {
  apiKey: string;
  apiBase: string;
  model: string;
  tagCount: number;
  maxChars: number;
  temperature: number;
  maxTokens: number;
  skipIfTagsExist: boolean;
  enableCache: boolean;
  cacheMaxEntries: number;
  batchDelayMs: number;
  cache: Record<string, CacheEntry>;
}

const DEFAULT_SETTINGS: QwenTagSettings = {
  apiKey: "",
  apiBase: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  model: "qwen-max",
  tagCount: 3,
  maxChars: 1200,
  temperature: 0.2,
  maxTokens: 64,
  skipIfTagsExist: true,
  enableCache: true,
  cacheMaxEntries: 500,
  batchDelayMs: 300,
  cache: {}
};

const ICON_SVG = `
<svg viewBox="0 0 1024 1024" width="100" height="100" xmlns="http://www.w3.org/2000/svg">
  <path fill="currentColor" d="M426.08 649.232l56.576 56.56L690.544 497.92l-56.56-56.56L426.08 649.232z m100.64-315.136L318.832 541.984l56.56 56.56 207.888-207.888-56.56-56.56zM957.424 58.912L502.4 31.952 25.616 508.384l488.56 488.512 477.008-476.64-33.76-461.344zM514.192 883.792L138.784 508.4 533.552 113.936 882.72 134.64l25.984 354.912-394.528 394.24z m162.896-638.752a72 72 0 1 0 101.84 101.824 72 72 0 1 0-101.84-101.824z"/>
</svg>`;

class TagReviewModal extends Modal {
  private tags: string[];
  private onConfirm: (tags: string[]) => void;
  private selected: Set<string>;

  constructor(app: App, tags: string[], onConfirm: (tags: string[]) => void) {
    super(app);
    this.tags = tags;
    this.onConfirm = onConfirm;
    this.selected = new Set(tags);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Suggested tags" });
    contentEl.createEl("p", {
      text: "Select the tags you want to add to the note.",
      cls: "qwen-tag-desc"
    });

    const list = contentEl.createDiv({ cls: "qwen-tag-list" });
    this.tags.forEach((tag) => {
      const row = list.createDiv({ cls: "qwen-tag-row" });
      const checkbox = row.createEl("input", {
        type: "checkbox",
        cls: "qwen-tag-checkbox"
      });
      checkbox.checked = this.selected.has(tag);
      row.createEl("span", { text: tag, cls: "qwen-tag-text" });
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          this.selected.add(tag);
        } else {
          this.selected.delete(tag);
        }
      });
    });

    const actions = contentEl.createDiv({ cls: "qwen-tag-actions" });
    actions
      .createEl("button", { text: "Add tags", cls: "mod-cta" })
      .addEventListener("click", () => {
        this.close();
        this.onConfirm(Array.from(this.selected));
      });
    actions
      .createEl("button", { text: "Cancel" })
      .addEventListener("click", () => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

class FolderConfirmModal extends Modal {
  private folderName: string;
  private fileCount: number;
  private onConfirm: () => void;

  constructor(
    app: App,
    folderName: string,
    fileCount: number,
    onConfirm: () => void
  ) {
    super(app);
    this.folderName = folderName;
    this.fileCount = fileCount;
    this.onConfirm = onConfirm;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Batch tag notes" });
    contentEl.createEl("p", {
      text: `Folder "${this.folderName}" has ${this.fileCount} markdown files.`,
      cls: "qwen-tag-desc"
    });
    contentEl.createEl("p", {
      text: "This may take a while. Continue?",
      cls: "qwen-tag-warn"
    });
    const actions = contentEl.createDiv({ cls: "qwen-tag-actions" });
    actions
      .createEl("button", { text: "Start", cls: "mod-cta" })
      .addEventListener("click", () => {
        this.close();
        this.onConfirm();
      });
    actions
      .createEl("button", { text: "Cancel" })
      .addEventListener("click", () => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

export default class QwenTagPlugin extends Plugin {
  private settings: QwenTagSettings;

  async onload() {
    await this.loadSettings();

    addIcon("qwen-tag", ICON_SVG);
    this.addRibbonIcon("qwen-tag", "Suggest tags for current note", () =>
      this.suggestTagsForCurrentFile()
    );

    this.addCommand({
      id: "qwen-tag-current",
      name: "Suggest tags for current note",
      callback: () => this.suggestTagsForCurrentFile()
    });

    this.addCommand({
      id: "qwen-tag-folder",
      name: "Suggest tags for a folder",
      callback: () => this.promptFolderTagging()
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (file instanceof TFile && file.extension === "md") {
          menu
            .addItem((item) => {
              item
                .setTitle("Suggest tags (Qwen)")
                .setIcon("qwen-tag")
                .onClick(() => this.suggestTagsForFile(file));
            })
            .setSection("qwen-tag");
        }

        if (file instanceof TFolder) {
          menu
            .addItem((item) => {
              item
                .setTitle("Suggest tags for folder (Qwen)")
                .setIcon("qwen-tag")
                .onClick(() => this.suggestTagsForFolder(file));
            })
            .setSection("qwen-tag");
        }
      })
    );

    this.addSettingTab(new QwenTagSettingTab(this.app, this));
    this.injectStyles();
  }

  private injectStyles() {
    const css = `
      .qwen-tag-desc {
        margin-bottom: 1em;
        color: var(--text-muted);
      }
      .qwen-tag-warn {
        margin-bottom: 1em;
        color: var(--text-warning);
      }
      .qwen-tag-list {
        border: 1px solid var(--background-modifier-border);
        border-radius: 6px;
        padding: 8px;
        max-height: 240px;
        overflow-y: auto;
        margin-bottom: 12px;
      }
      .qwen-tag-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 4px;
        border-radius: 4px;
      }
      .qwen-tag-row:hover {
        background: var(--background-secondary);
      }
      .qwen-tag-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
    `;
    document.head.createEl("style", { text: css });
  }

  private async loadSettings() {
    const loaded = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.settings.cache = this.settings.cache || {};
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  private getActiveFile() {
    return this.app.workspace.getActiveFile();
  }

  private async suggestTagsForCurrentFile() {
    const file = this.getActiveFile();
    if (!file) {
      new Notice("No active note.");
      return;
    }
    await this.suggestTagsForFile(file);
  }

  private promptFolderTagging() {
    const folder = this.app.workspace.getActiveFile()?.parent;
    if (!folder || !(folder instanceof TFolder)) {
      new Notice("No active folder.");
      return;
    }
    this.suggestTagsForFolder(folder);
  }

  private async suggestTagsForFile(file: TFile) {
    if (!this.ensureApiReady()) {
      return;
    }
    if (this.settings.skipIfTagsExist && this.hasExistingTags(file)) {
      new Notice("Tags already exist. Skipping.");
      return;
    }

    new Notice("Generating tags...");
    const content = await this.app.vault.read(file);
    let tags: string[];
    try {
      tags = await this.generateTags(file, content);
    } catch (error) {
      console.error("Qwen tag error:", error);
      new Notice(`Tag generation failed: ${error}`);
      return;
    }
    if (!tags || tags.length === 0) {
      new Notice("No tags returned.");
      return;
    }

    new TagReviewModal(this.app, tags, async (selected) => {
      if (!selected || selected.length === 0) {
        return;
      }
      await this.addTagsToFile(file, selected);
      new Notice(`Added ${selected.length} tags.`);
    }).open();
  }

  private async suggestTagsForFolder(folder: TFolder) {
    if (!this.ensureApiReady()) {
      return;
    }

    const files = this.getMarkdownFilesInFolder(folder);
    if (files.length === 0) {
      new Notice("No markdown files in folder.");
      return;
    }

    new FolderConfirmModal(
      this.app,
      folder.name,
      files.length,
      async () => {
        let processed = 0;
        const notice = new Notice(
          `Processing files... (0/${files.length})`,
          0
        );
        try {
          for (const file of files) {
            processed += 1;
            notice.setMessage(
              `Processing files... (${processed}/${files.length})`
            );
            if (this.settings.skipIfTagsExist && this.hasExistingTags(file)) {
              await this.delay(this.settings.batchDelayMs);
              continue;
            }
            const content = await this.app.vault.read(file);
            try {
              const tags = await this.generateTags(file, content);
              if (tags && tags.length > 0) {
                await this.addTagsToFile(file, tags);
              }
            } catch (error) {
              console.error("Qwen batch tag error:", error);
            }
            await this.delay(this.settings.batchDelayMs);
          }
        } finally {
          notice.hide();
          new Notice(`Batch done. Processed ${processed} files.`);
        }
      }
    ).open();
  }

  private ensureApiReady() {
    if (!this.settings.apiKey) {
      new Notice("Please set the Qwen API key in settings.");
      return false;
    }
    if (!this.settings.apiBase) {
      new Notice("Please set the API base URL in settings.");
      return false;
    }
    return true;
  }

  private hasExistingTags(file: TFile) {
    const cache = this.app.metadataCache.getFileCache(file);
    if (!cache) {
      return false;
    }
    if (cache.tags && cache.tags.length > 0) {
      return true;
    }
    const fm = cache.frontmatter;
    if (fm && Array.isArray(fm.tags) && fm.tags.length > 0) {
      return true;
    }
    return false;
  }

  private async generateTags(file: TFile, content: string) {
    const excerpt = this.prepareExcerpt(file, content);
    const cacheKey = this.makeCacheKey(file.path, excerpt);
    if (this.settings.enableCache) {
      const cached = this.settings.cache[cacheKey];
      if (cached && Array.isArray(cached.tags) && cached.tags.length > 0) {
        return cached.tags.slice(0, this.settings.tagCount);
      }
    }

    const response = await this.callQwen(excerpt);
    const tags = this.parseTags(response);
    const limited = tags.slice(0, this.settings.tagCount);
    if (this.settings.enableCache && limited.length > 0) {
      this.addCacheEntry(cacheKey, limited);
      await this.saveSettings();
    }
    return limited;
  }

  private prepareExcerpt(file: TFile, content: string) {
    const title = file.basename || "Untitled";
    const stripped = this.stripFrontmatter(content);
    const trimmed = stripped.slice(0, this.settings.maxChars);
    return `Title: ${title}\nContent:\n${trimmed}`;
  }

  private stripFrontmatter(content: string) {
    if (!content.startsWith("---")) {
      return content;
    }
    const end = content.indexOf("\n---", 3);
    if (end === -1) {
      return content;
    }
    return content.slice(end + 4);
  }

  private makeCacheKey(path: string, excerpt: string) {
    return `${path}:${this.hashString(excerpt)}`;
  }

  private addCacheEntry(key: string, tags: string[]) {
    this.settings.cache[key] = {
      tags,
      ts: Date.now()
    };
    const keys = Object.keys(this.settings.cache);
    if (keys.length <= this.settings.cacheMaxEntries) {
      return;
    }
    keys
      .sort((a, b) => this.settings.cache[a].ts - this.settings.cache[b].ts)
      .slice(0, keys.length - this.settings.cacheMaxEntries)
      .forEach((k) => delete this.settings.cache[k]);
  }

  private hashString(input: string) {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = (hash * 16777619) >>> 0;
    }
    return hash.toString(16);
  }

  private async callQwen(promptText: string) {
    const url = this.buildApiUrl("/chat/completions");
    const body = {
      model: this.settings.model,
      messages: [
        {
          role: "system",
          content:
            "You are a tagging assistant. Return only tags as a comma-separated list."
        },
        {
          role: "user",
          content: `Suggest ${this.settings.tagCount} tags for this note.\n${promptText}\nReturn only tags, comma-separated.`
        }
      ],
      temperature: this.settings.temperature,
      max_tokens: this.settings.maxTokens,
      stream: false
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.settings.apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Qwen API error: ${response.status} ${text}`);
    }

    const data = await response.json();
    const content =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content;
    return String(content || "");
  }

  private parseTags(text: string) {
    return text
      .split(/[,\n，]+/g)
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map((item) => (item.startsWith("#") ? item.slice(1) : item))
      .filter((item) => item.length > 0)
      .filter((item, idx, arr) => arr.indexOf(item) === idx);
  }

  private async addTagsToFile(file: TFile, tags: string[]) {
    const content = await this.app.vault.read(file);
    const existingTags = this.extractTagsFromFrontmatter(file, content);
    const merged = Array.from(new Set([...existingTags, ...tags]));
    const updated = this.upsertFrontmatterTags(content, merged);
    await this.app.vault.modify(file, updated);
  }

  private extractTagsFromFrontmatter(file: TFile, content: string) {
    const cache = this.app.metadataCache.getFileCache(file);
    if (cache && cache.tags && cache.tags.length > 0) {
      return cache.tags.map((tag) => tag.tag.replace(/^#/, ""));
    }
    const fm = cache && cache.frontmatter;
    if (fm && Array.isArray(fm.tags)) {
      return fm.tags.map((tag) => String(tag).replace(/^#/, ""));
    }

    if (!content.startsWith("---")) {
      return [];
    }
    const end = content.indexOf("\n---", 3);
    if (end === -1) {
      return [];
    }
    const block = content.slice(3, end);
    const match = block.match(/^\s*tags:\s*\[(.*)\]\s*$/m);
    if (!match) {
      return [];
    }
    return match[1]
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
  }

  private upsertFrontmatterTags(content: string, tags: string[]) {
    const tagLine = `tags: [${tags.join(", ")}]`;
    if (!content.startsWith("---")) {
      return `---\n${tagLine}\n---\n\n${content}`;
    }
    const end = content.indexOf("\n---", 3);
    if (end === -1) {
      return `---\n${tagLine}\n---\n\n${content}`;
    }
    const fm = content.slice(3, end);
    const rest = content.slice(end + 4);
    if (/^\s*tags:\s*\[.*\]\s*$/m.test(fm)) {
      const replaced = fm.replace(/^\s*tags:\s*\[.*\]\s*$/m, tagLine);
      return `---\n${replaced}\n---${rest}`;
    }
    return `---\n${fm.trim()}\n${tagLine}\n---${rest}`;
  }

  private getMarkdownFilesInFolder(folder: TFolder) {
    const files: TFile[] = [];
    const walk = (dir: TFolder) => {
      for (const child of dir.children) {
        if (child instanceof TFile && child.extension === "md") {
          files.push(child);
        } else if (child instanceof TFolder) {
          walk(child);
        }
      }
    };
    walk(folder);
    return files;
  }

  private buildApiUrl(path: string) {
    const base = this.settings.apiBase.replace(/\/+$/, "");
    const suffix = path.startsWith("/") ? path : `/${path}`;
    return `${base}${suffix}`;
  }

  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

class QwenTagSettingTab extends PluginSettingTab {
  private plugin: QwenTagPlugin;

  constructor(app: App, plugin: QwenTagPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Qwen Tagger Settings" });

    new Setting(containerEl)
      .setName("API key")
      .setDesc("DashScope compatible API key.")
      .addText((text) =>
        text
          .setPlaceholder("sk-...")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("API base URL")
      .setDesc("DashScope compatible base URL.")
      .addText((text) =>
        text
          .setPlaceholder("https://dashscope.aliyuncs.com/compatible-mode/v1")
          .setValue(this.plugin.settings.apiBase)
          .onChange(async (value) => {
            this.plugin.settings.apiBase = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Model")
      .setDesc("Qwen model name, e.g. qwen-max.")
      .addText((text) =>
        text
          .setPlaceholder("qwen-max")
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Tag count")
      .setDesc("Number of tags to request (1-10).")
      .addSlider((slider) =>
        slider
          .setLimits(1, 10, 1)
          .setValue(this.plugin.settings.tagCount)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.tagCount = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Max content chars")
      .setDesc("Limit content length to reduce token usage.")
      .addText((text) =>
        text
          .setPlaceholder("1200")
          .setValue(String(this.plugin.settings.maxChars))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (!Number.isNaN(parsed) && parsed > 0) {
              this.plugin.settings.maxChars = parsed;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Temperature")
      .setDesc("Lower values are more consistent.")
      .addText((text) =>
        text
          .setPlaceholder("0.2")
          .setValue(String(this.plugin.settings.temperature))
          .onChange(async (value) => {
            const parsed = Number.parseFloat(value);
            if (!Number.isNaN(parsed)) {
              this.plugin.settings.temperature = parsed;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Max tokens")
      .setDesc("Response length cap to control cost.")
      .addText((text) =>
        text
          .setPlaceholder("64")
          .setValue(String(this.plugin.settings.maxTokens))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (!Number.isNaN(parsed) && parsed > 0) {
              this.plugin.settings.maxTokens = parsed;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Skip notes with tags")
      .setDesc("Avoid re-tagging notes that already have tags.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.skipIfTagsExist)
          .onChange(async (value) => {
            this.plugin.settings.skipIfTagsExist = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Enable cache")
      .setDesc("Reuse tags if content has not changed.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableCache)
          .onChange(async (value) => {
            this.plugin.settings.enableCache = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Cache size")
      .setDesc("Maximum cached entries.")
      .addText((text) =>
        text
          .setPlaceholder("500")
          .setValue(String(this.plugin.settings.cacheMaxEntries))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (!Number.isNaN(parsed) && parsed > 0) {
              this.plugin.settings.cacheMaxEntries = parsed;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Batch delay (ms)")
      .setDesc("Delay between notes to avoid rate limits.")
      .addText((text) =>
        text
          .setPlaceholder("300")
          .setValue(String(this.plugin.settings.batchDelayMs))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (!Number.isNaN(parsed) && parsed >= 0) {
              this.plugin.settings.batchDelayMs = parsed;
              await this.plugin.saveSettings();
            }
          })
      );
  }
}
