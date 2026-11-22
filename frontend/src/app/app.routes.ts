import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'view/open' },
      {
        path: 'view/:key',
        loadComponent: () => import('./features/work-items/list/work-item-list').then((m) => m.WorkItemList),
      },
      {
        path: 'type/:type',
        loadComponent: () => import('./features/work-items/list/work-item-list').then((m) => m.WorkItemList),
      },
      {
        path: 'items/:id',
        loadComponent: () => import('./features/work-items/detail/work-item-detail').then((m) => m.WorkItemDetail),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      { path: '**', redirectTo: 'view/open' },
    ],
  },
];
