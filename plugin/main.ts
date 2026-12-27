import { MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile } from 'obsidian';
import type { App, ButtonComponent, TextComponent } from 'obsidian';
import { makePassword } from '../src/lib/link';
import { allSizes, openPicture, type Sizes } from '../src/lib/shrink';
import { DEFAULT_SITE, describe, isPassword, makeShareLink, passwordAdvice, readSite } from './share';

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

    const actions = [
      { id: 'copy-share-link', name: 'Copy share link', icon: 'link', run: (file: TFile) => void this.copyShareLink(file) },
      {
        id: 'copy-locked-share-link',
        name: 'Copy locked share link',
        icon: 'lock',
        run: (file: TFile) => new LockModal(this.app, (password) => this.copyShareLink(file, password)).open(),
      },
    ];

    for (const { id, name, run } of actions) {
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const file = this.app.workspace.getActiveFile();
          if (file?.extension !== 'md') return false;
          if (!checking) run(file);
          return true;
        },
      });
    }

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!(file instanceof TFile) || file.extension !== 'md') return;
        for (const { name, icon, run } of actions) {
          menu.addItem((item) => item.setTitle(name).setIcon(icon).onClick(() => run(file)));
        }
      }),
    );

    this.addSettingTab(new ShareAsLinkSettings(this.app, this));
  }

  /** Copies the link, locked if there is a password. Returns whether it worked. */
  async copyShareLink(file: TFile, password?: string): Promise<boolean> {
    if (!canCompress()) {
      new Notice('This version of Obsidian is too old to make share links. Download the latest one from obsidian.md.');
      return false;
    }
    try {
      const text = await this.currentText(file);
      if (!text.trim()) {
        new Notice('This note is empty, so there is nothing to share.');
        return false;
      }
      const shared = await makeShareLink({ name: file.basename, text }, this.site, (path) => this.findImage(path, file), password);
      // A note can be open in its own window, and only the window in use may write to the clipboard.
      await activeWindow.navigator.clipboard.writeText(shared.link);
      new Notice(describe(shared), 6000);
      return true;
    } catch (error) {
      console.error('Share as Link:', error);
      new Notice('The share link could not be copied. Try again with the note in front.');
      return false;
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

/** Asks for a password, and keeps showing it after copying: only the link is on the clipboard. */
class LockModal extends Modal {
  private password = '';
  private state: 'typing' | 'working' | 'copied' = 'typing';
  private field!: Setting;
  private input!: TextComponent;
  private makeOne!: ButtonComponent;
  private confirm!: ButtonComponent;

  constructor(app: App, private copyLink: (password: string) => Promise<boolean>) {
    super(app);
  }

  onOpen() {
    this.setTitle('Copy locked share link');
    this.field = new Setting(this.contentEl)
      .setName('Password')
      .addText((input) => {
        this.input = input.onChange((typed) => {
          this.password = typed;
          this.refresh();
        });
        input.inputEl.autocomplete = 'off';
        input.inputEl.spellcheck = false;
        input.inputEl.setAttribute('aria-label', 'Password');
        input.inputEl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' && !event.isComposing) void this.submit();
        });
      })
      .addButton((button) => {
        this.makeOne = button.setButtonText('Make one').onClick(() => {
          this.password = makePassword();
          this.input.setValue(this.password);
          this.refresh();
        });
      });
    new Setting(this.contentEl).addButton((button) => {
      this.confirm = button.setCta().onClick(() => (this.state === 'copied' ? this.close() : void this.submit()));
    });
    this.refresh();
    this.input.inputEl.focus();
  }

  onClose() {
    this.password = '';
    this.contentEl.empty();
  }

  private async submit() {
    // Enter does nothing once the link is copied, so pressing it twice cannot close the window and lose the password.
    if (this.state !== 'typing' || !isPassword(this.password)) return;
    this.state = 'working';
    this.refresh();
    this.state = (await this.copyLink(this.password)) ? 'copied' : 'typing';
    this.refresh();
    this.input.inputEl.focus();
  }

  private refresh() {
    const { state, password } = this;
    this.field.setDesc(
      state === 'copied'
        ? 'The link is copied, the password is not. Save the password before you close this, then send it separately.'
        : passwordAdvice(password),
    );
    // The password on screen has to stay the one that opens the copied link.
    this.input.inputEl.readOnly = state !== 'typing';
    this.makeOne.setDisabled(state !== 'typing');
    this.confirm
      .setButtonText({ typing: 'Copy locked link', working: 'Making the link…', copied: 'Done' }[state])
      .setDisabled(state === 'working' || !isPassword(password));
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
