// Export and import in Settings, plus the quiet reminder on the trades view.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  const REMINDER_CHANGES = 10;

  /** Shows when the last backup was made and what changed since. */
  function refresh() {
    const { lastBackupAt, changes } = App.settings.backupStatus();
    const when = lastBackupAt ? `Last backup: ${App.format.dateTime(lastBackupAt)}.` : 'You have not made a backup yet.';
    const since = changes ? ` ${App.format.count(changes, 'change')} since then.` : '';
    find('#backup-status').textContent = when + (lastBackupAt ? since : '');
    const isDue = changes >= REMINDER_CHANGES;
    find('#backup-reminder').hidden = !isDue;
    find('#backup-reminder-text').textContent = lastBackupAt
      ? `${App.format.count(changes, 'change')} since your last backup.`
      : 'You have not made a backup yet.';
  }

  /** Hands a file to the browser's download manager. */
  function download(blob, fileName) {
    const url = URL.createObjectURL(blob);
    create('a', { href: url, download: fileName }).click();
    // The download needs the address for a moment after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /** Shows a result or an error below the backup buttons. */
  function showMessage(text, isError = false) {
    const message = find('#backup-message');
    message.textContent = text;
    message.classList.toggle('message-error', isError);
  }

  /** Creates and downloads a backup. */
  async function exportBackup() {
    const buttons = document.querySelectorAll('[data-export-backup]');
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const blob = await App.backup.createBackup();
      download(blob, `stock-notebook-${App.dates.today()}.sqlite`);
      await App.backup.recordBackup();
      refresh();
      showMessage('');
      App.toast.show('Backup downloaded');
    } catch (error) {
      showMessage(`The backup could not be made. ${error.message}`, true);
      App.toast.show('The backup could not be made');
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  /** Checks a chosen file, asks for confirmation and replaces the data. */
  async function importBackup(file) {
    showMessage('');
    try {
      const backup = await App.backup.readBackup(file);
      const isConfirmed = await App.dialog.confirm({
        title: `Import ${App.format.count(backup.tradeCount, 'trade')}?`,
        text: `This replaces the ${App.format.count(App.trades.listAll().length, 'trade')} in your notebook now, including charts and reviews. Your API keys stay as they are.`,
        confirmLabel: 'Replace my data',
        destructive: true,
      });
      if (!isConfirmed) {
        backup.discard();
        return;
      }
      await backup.restore();
      App.dom.announceDataChange();
      App.toast.show(`${App.format.count(backup.tradeCount, 'trade')} imported`);
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  /** Connects the panel. Call once at startup. */
  function setUp() {
    const input = find('#backup-file');
    document.querySelectorAll('[data-export-backup]').forEach((button) => button.addEventListener('click', exportBackup));
    find('#backup-import').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const [file] = input.files;
      // Allows choosing the same file again.
      input.value = '';
      if (file) importBackup(file);
    });
    document.addEventListener('notebook:changed', refresh);
    refresh();
  }

  App.backupPanel = { setUp };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
