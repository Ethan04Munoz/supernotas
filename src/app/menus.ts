import type { CommandId } from './commands';

export type MenuId = 'file' | 'edit' | 'view';

export type MenuEntry =
  { type: 'command'; commandId: CommandId } | { type: 'separator' } | { type: 'recent-files' };

export interface MenuDefinition {
  id: MenuId;
  label: string;
  entries: MenuEntry[];
}

const command = (commandId: CommandId): MenuEntry => ({ type: 'command', commandId });
const separator: MenuEntry = { type: 'separator' };

export const MENUS: MenuDefinition[] = [
  {
    id: 'file',
    label: 'Archivo',
    entries: [
      command('tab.new'),
      command('tab.close'),
      command('tab.reopenClosed'),
      separator,
      command('file.open'),
      command('file.save'),
      command('file.saveAs'),
      separator,
      command('file.print'),
      command('file.printPreview'),
      separator,
      { type: 'recent-files' },
      command('app.about'),
      separator,
      command('app.exit'),
    ],
  },
  {
    id: 'edit',
    label: 'Editar',
    entries: [
      command('edit.undo'),
      command('edit.redo'),
      separator,
      command('edit.cut'),
      command('edit.copy'),
      command('edit.paste'),
      command('edit.delete'),
      separator,
      command('edit.find'),
      command('edit.replace'),
      command('edit.findNext'),
      command('edit.findPrevious'),
      separator,
      command('edit.selectAll'),
    ],
  },
  {
    id: 'view',
    label: 'Ver',
    entries: [
      command('view.theme.system'),
      command('view.theme.light'),
      command('view.theme.dark'),
      separator,
      command('view.preview'),
      separator,
      command('view.wordWrap'),
      command('view.lineNumbers'),
      command('view.statusBar'),
      separator,
      command('view.zoomIn'),
      command('view.zoomOut'),
      command('view.zoomReset'),
    ],
  },
];
