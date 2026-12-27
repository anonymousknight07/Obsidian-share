import { MarkdownView, Notice, Plugin, PluginSettingTab, Setting, TFile, type App } from 'obsidian';
import { allSizes, openPicture, type Sizes } from '../src/lib/shrink';
import { DEFAULT_SITE, describe, makeShareLink, readSite } from './share';

function canCompress(): boolean {
  try {
    new CompressionStream('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

export default class ShareAsLinkPlugin extends Plugin {
  site = DEFAULT_SITE;

  async onload() {
    const saved = (await this.loadData()) as { site?: unknown } | null;
    this.site = readSite(saved?.site) ?? DEFAULT_SITE;

    this.addCommand({
      id: 'copy-share-link',
      name: 'Copy share link',
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (file?.extension !== 'md') return false;
        if (!checking) void this.copyShareLink(file);
        return true;
      },
    });

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!(file instanceof TFile) || file.extension !== 'md') return;
        menu.addItem((item) =>
          item.setTitle('Copy share link').setIcon('link').onClick(() => void this.copyShareLink(file)),
        );
      }),
    );

    this.addSettingTab(new ShareAsLinkSettings(this.app, this));
  }

  async copyShareLink(file: TFile) {
    if (!canCompress()) {
      new Notice('This version of Obsidian is too old to make share links. Download the latest one from obsidian.md.');
      return;
    }
    try {
      const text = await this.currentText(file);
      if (!text.trim()) {
        new Notice('This note is empty, so there is nothing to share.');
        return;
      }
      const shared = await makeShareLink({ name: file.basename, text }, this.site, (path) => this.findImage(path, file));
      // A note can be open in its own window, and only the window in use may write to the clipboard.
      await activeWindow.navigator.clipboard.writeText(shared.link);
      new Notice(describe(shared), 6000);
    } catch (error) {
      console.error('Share as Link:', error);
      new Notice('The share link could not be copied. Try again with the note in front.');
    }
  }

  /** Finds an image the way Obsidian does, and makes smaller copies of it. The file itself is only read. */
  private async findImage(path: string, note: TFile): Promise<Sizes | null> {
    const file = this.app.metadataCache.getFirstLinkpathDest(path, note.path);
    if (!file) return null;
    try {
      return await allSizes(await openPicture(new Blob([await this.app.vault.readBinary(file)]), file.name));
    } catch (error) {
      console.error(`Share as Link: ${file.path} could not be opened`, error);
      return null;
    }
  }

  /** Obsidian saves a moment after you stop typing, so an open note can be ahead of its file. */
  private async currentText(file: TFile): Promise<string> {
    for (const { view } of this.app.workspace.getLeavesOfType('markdown')) {
      if (view instanceof MarkdownView && view.file === file) return view.getViewData();
    }
    return this.app.vault.read(file);
  }
}

class ShareAsLinkSettings extends PluginSettingTab {
  constructor(app: App, private plugin: ShareAsLinkPlugin) {
    super(app, plugin);
  }

  display() {
    this.containerEl.empty();
    const about = 'Where your links open. Change this only if you run your own copy of the website.';
    const setting = new Setting(this.containerEl)
      .setName('Website address')
      .setDesc(about)
      .addText((input) =>
        input
          .setPlaceholder(DEFAULT_SITE)
          .setValue(this.plugin.site === DEFAULT_SITE ? '' : this.plugin.site)
          .onChange(async (value) => {
            const site = value.trim() ? readSite(value) : DEFAULT_SITE;
            setting.setDesc(site ? about : `Enter a full https address. Until then, links open at ${this.plugin.site}`);
            if (!site) return;
            this.plugin.site = site;
            await this.plugin.saveData({ site });
          }),
      );
  }
}
