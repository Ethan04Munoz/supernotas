import { parseShortcut, type Shortcut } from './shortcuts';

export type TabSelectId = `tab.select.${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

export type CommandId =
  | 'tab.new'
  | 'tab.close'
  | 'tab.reopenClosed'
  | 'tab.next'
  | 'tab.previous'
  | TabSelectId
  | 'tab.select.last'
  | 'app.settings'
  | 'app.about'
  | 'app.exit'
  | 'file.open'
  | 'file.save'
  | 'file.saveAs'
  | 'file.print'
  | 'file.printPreview'
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.cut'
  | 'edit.copy'
  | 'edit.paste'
  | 'edit.delete'
  | 'edit.find'
  | 'edit.replace'
  | 'edit.findNext'
  | 'edit.findPrevious'
  | 'edit.selectAll'
  | 'view.theme.system'
  | 'view.theme.light'
  | 'view.theme.dark'
  | 'view.wordWrap'
  | 'view.lineNumbers'
  | 'view.statusBar'
  | 'view.zoomIn'
  | 'view.zoomOut'
  | 'view.zoomReset'
  | 'view.preview';

export type CommandScope = 'app' | 'editor';

export type PhaseNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface CommandDefinition {
  id: CommandId;
  label: string;
  scope: CommandScope;
  shortcuts: Shortcut[];
  phase: PhaseNumber;
  checkable?: boolean;
}

export interface ResolvedCommand extends CommandDefinition {
  enabled: boolean;
  checked?: boolean;
  disabledReason?: string;
}

function shortcuts(...values: string[]): Shortcut[] {
  return values.map(parseShortcut);
}

export const COMMANDS: Record<CommandId, CommandDefinition> = {
  'tab.new': {
    id: 'tab.new',
    label: 'Nueva pestaña',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+N', 'Ctrl+T'),
    phase: 1,
  },
  'tab.close': {
    id: 'tab.close',
    label: 'Cerrar pestaña',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+W'),
    phase: 1,
  },
  'tab.reopenClosed': {
    id: 'tab.reopenClosed',
    label: 'Reabrir pestaña cerrada',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+Shift+T'),
    phase: 4,
  },
  'tab.next': {
    id: 'tab.next',
    label: 'Pestaña siguiente',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+Tab', 'Ctrl+PageDown'),
    phase: 1,
  },
  'tab.previous': {
    id: 'tab.previous',
    label: 'Pestaña anterior',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+Shift+Tab', 'Ctrl+PageUp'),
    phase: 1,
  },
  'tab.select.1': {
    id: 'tab.select.1',
    label: 'Pestaña 1',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+1'),
    phase: 1,
  },
  'tab.select.2': {
    id: 'tab.select.2',
    label: 'Pestaña 2',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+2'),
    phase: 1,
  },
  'tab.select.3': {
    id: 'tab.select.3',
    label: 'Pestaña 3',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+3'),
    phase: 1,
  },
  'tab.select.4': {
    id: 'tab.select.4',
    label: 'Pestaña 4',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+4'),
    phase: 1,
  },
  'tab.select.5': {
    id: 'tab.select.5',
    label: 'Pestaña 5',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+5'),
    phase: 1,
  },
  'tab.select.6': {
    id: 'tab.select.6',
    label: 'Pestaña 6',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+6'),
    phase: 1,
  },
  'tab.select.7': {
    id: 'tab.select.7',
    label: 'Pestaña 7',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+7'),
    phase: 1,
  },
  'tab.select.8': {
    id: 'tab.select.8',
    label: 'Pestaña 8',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+8'),
    phase: 1,
  },
  'tab.select.last': {
    id: 'tab.select.last',
    label: 'Última pestaña',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+9'),
    phase: 1,
  },
  'app.settings': {
    id: 'app.settings',
    label: 'Ajustes',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+,'),
    phase: 1,
  },
  'app.about': {
    id: 'app.about',
    label: 'Acerca de SuperNotas',
    scope: 'app',
    shortcuts: [],
    phase: 6,
  },
  'app.exit': {
    id: 'app.exit',
    label: 'Salir',
    scope: 'app',
    shortcuts: shortcuts('Alt+F4'),
    phase: 1,
  },
  'file.open': {
    id: 'file.open',
    label: 'Abrir…',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+O'),
    phase: 3,
  },
  'file.save': {
    id: 'file.save',
    label: 'Guardar',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+S'),
    phase: 3,
  },
  'file.saveAs': {
    id: 'file.saveAs',
    label: 'Guardar como…',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+Shift+S'),
    phase: 3,
  },
  'file.print': {
    id: 'file.print',
    label: 'Imprimir…',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+P'),
    phase: 3,
  },
  'file.printPreview': {
    id: 'file.printPreview',
    label: 'Imprimir vista previa',
    scope: 'app',
    shortcuts: [],
    phase: 5,
  },
  'edit.undo': {
    id: 'edit.undo',
    label: 'Deshacer',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+Z'),
    phase: 2,
  },
  'edit.redo': {
    id: 'edit.redo',
    label: 'Rehacer',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+Y', 'Ctrl+Shift+Z'),
    phase: 2,
  },
  'edit.cut': {
    id: 'edit.cut',
    label: 'Cortar',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+X'),
    phase: 2,
  },
  'edit.copy': {
    id: 'edit.copy',
    label: 'Copiar',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+C'),
    phase: 2,
  },
  'edit.paste': {
    id: 'edit.paste',
    label: 'Pegar',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+V'),
    phase: 2,
  },
  'edit.delete': {
    id: 'edit.delete',
    label: 'Eliminar',
    scope: 'editor',
    shortcuts: shortcuts('Delete'),
    phase: 2,
  },
  'edit.find': {
    id: 'edit.find',
    label: 'Buscar…',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+F'),
    phase: 2,
  },
  'edit.replace': {
    id: 'edit.replace',
    label: 'Reemplazar…',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+H'),
    phase: 2,
  },
  'edit.findNext': {
    id: 'edit.findNext',
    label: 'Buscar siguiente',
    scope: 'app',
    shortcuts: shortcuts('F3'),
    phase: 2,
  },
  'edit.findPrevious': {
    id: 'edit.findPrevious',
    label: 'Buscar anterior',
    scope: 'app',
    shortcuts: shortcuts('Shift+F3'),
    phase: 2,
  },
  'edit.selectAll': {
    id: 'edit.selectAll',
    label: 'Seleccionar todo',
    scope: 'editor',
    shortcuts: shortcuts('Ctrl+A'),
    phase: 2,
  },
  'view.theme.system': {
    id: 'view.theme.system',
    label: 'Tema del sistema',
    scope: 'app',
    shortcuts: [],
    phase: 1,
    checkable: true,
  },
  'view.theme.light': {
    id: 'view.theme.light',
    label: 'Tema claro',
    scope: 'app',
    shortcuts: [],
    phase: 1,
    checkable: true,
  },
  'view.theme.dark': {
    id: 'view.theme.dark',
    label: 'Tema oscuro',
    scope: 'app',
    shortcuts: [],
    phase: 1,
    checkable: true,
  },
  'view.wordWrap': {
    id: 'view.wordWrap',
    label: 'Ajuste de línea',
    scope: 'app',
    shortcuts: [],
    phase: 2,
    checkable: true,
  },
  'view.lineNumbers': {
    id: 'view.lineNumbers',
    label: 'Números de línea',
    scope: 'app',
    shortcuts: [],
    phase: 2,
    checkable: true,
  },
  'view.statusBar': {
    id: 'view.statusBar',
    label: 'Barra de estado',
    scope: 'app',
    shortcuts: [],
    phase: 2,
    checkable: true,
  },
  'view.zoomIn': {
    id: 'view.zoomIn',
    label: 'Acercar',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+='),
    phase: 2,
  },
  'view.zoomOut': {
    id: 'view.zoomOut',
    label: 'Alejar',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+-'),
    phase: 2,
  },
  'view.zoomReset': {
    id: 'view.zoomReset',
    label: 'Restablecer zoom',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+0'),
    phase: 2,
  },
  'view.preview': {
    id: 'view.preview',
    label: 'Vista previa de Markdown',
    scope: 'app',
    shortcuts: shortcuts('Ctrl+Shift+V'),
    phase: 5,
    checkable: true,
  },
};
