import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Shortcut {
  keys: string[];
  action: string;
  where: string;
}

// The one list of the app's keyboard shortcuts (D67), shown on the Settings page and
// in the "?" overlay. When a shortcut is added to a component's keydown handler, add
// it here too.
const SHORTCUTS: Shortcut[] = [
  { keys: ['N'], action: 'New work item', where: 'Anywhere' },
  { keys: ['/'], action: 'Search the list', where: 'List' },
  { keys: ['↑', '↓'], action: 'Previous or next item', where: 'Item' },
  { keys: ['Esc'], action: 'Back to the list', where: 'Item' },
  { keys: ['U'], action: 'Update', where: 'Open item' },
  { keys: ['E'], action: 'Edit', where: 'Item' },
  { keys: ['⌘↵'], action: 'Save', where: 'Any dialog' },
  { keys: ['?'], action: 'Show these shortcuts', where: 'Anywhere' },
];

@Component({
  selector: 'app-shortcut-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="shortcuts">
      @for (shortcut of shortcuts; track shortcut.action) {
        <div class="row">
          <dt class="keys">
            @for (key of shortcut.keys; track key) {
              <kbd class="key">{{ key }}</kbd>
            }
          </dt>
          <dd class="action">
            {{ shortcut.action }}
            <span class="where">{{ shortcut.where }}</span>
          </dd>
        </div>
      }
    </dl>
  `,
  styleUrl: './shortcut-list.scss',
})
export class ShortcutList {
  protected readonly shortcuts = SHORTCUTS;
}
