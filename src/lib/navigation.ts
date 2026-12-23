import type { AppView } from '../components/TopBar';

export type MobileBottomItemId = 'scan' | 'inventory' | 'manual' | 'history' | 'more';

export interface MobileBottomItemSpec {
  id: MobileBottomItemId;
  label: string;
  badge?: number;
}

export interface TabletRailItemSpec {
  id: AppView;
  label: string;
  badge?: number;
}

/**
 * Push a destination onto the in-app navigation stack without creating
 * consecutive duplicate entries.
 */
export function pushViewHistory(stack: AppView[], nextView: AppView): AppView[] {
  if (stack.length === 0) return [nextView];
  if (stack[stack.length - 1] === nextView) return stack;
  const trimmed = stack.slice(-15);
  return [...trimmed, nextView];
}

/**
 * Pop the current view and return both the updated stack and the previous view
 * to navigate back to (defaulting to 'scan' when at the root).
 */
export function popViewHistory(
  stack: AppView[],
  fallbackView: AppView = 'scan',
): { previousView: AppView; nextStack: AppView[] } {
  if (stack.length <= 1) {
    return { previousView: fallbackView, nextStack: [fallbackView] };
  }
  const nextStack = stack.slice(0, -1);
  return {
    previousView: nextStack[nextStack.length - 1] ?? fallbackView,
    nextStack,
  };
}

/**
 * Resolve which top-level navigation item should appear active for a given view.
 */
export function resolveActiveNavTab(view: AppView): AppView {
  if (view === 'review' || view === 'confirmation') {
    return 'scan';
  }
  return view;
}

/**
 * Determine which mobile bottom tab is active (treating 'team' & 'help' under 'more').
 */
export function resolveActiveMobileBottomTab(view: AppView): MobileBottomItemId {
  const normalized = resolveActiveNavTab(view);
  if (
    normalized === 'scan' ||
    normalized === 'inventory' ||
    normalized === 'manual' ||
    normalized === 'history'
  ) {
    return normalized;
  }
  return 'more';
}

/**
 * Determine whether the compact Mobile/Tablet top bar should display a Back button.
 */
export function shouldShowCompactBack(view: AppView, stack: AppView[]): boolean {
  return view === 'review' || view === 'confirmation' || view === 'help' || stack.length > 1;
}

/**
 * Resolve a clean short page title for Mobile/Tablet headers.
 */
export function getCompactViewTitle(
  view: AppView,
  isIndividual: boolean,
  labels: {
    scan: string;
    inventory: string;
    manual: string;
    history: string;
    individual: string;
    team: string;
    help: string;
    review: string;
    confirm: string;
  },
): string {
  switch (view) {
    case 'scan':
      return labels.scan;
    case 'review':
      return labels.review;
    case 'confirmation':
      return labels.confirm;
    case 'inventory':
      return labels.inventory;
    case 'manual':
      return labels.manual;
    case 'history':
      return labels.history;
    case 'team':
      return isIndividual ? labels.individual : labels.team;
    case 'help':
      return labels.help;
  }
}

/**
 * Build the 5-item thumb-ergonomic mobile bottom bar (4 primary workflows + More drawer),
 * avoiding cramped 6-column ellipsis truncation on 360px-430px screens.
 */
export function getMobileBottomBarItems(params: {
  isIndividual: boolean;
  isAdmin: boolean;
  pendingApprovalCount: number;
  labels: {
    scan: string;
    inventory: string;
    manual: string;
    history: string;
    more: string;
  };
}): MobileBottomItemSpec[] {
  const { isIndividual, isAdmin, pendingApprovalCount, labels } = params;
  return [
    { id: 'scan', label: labels.scan },
    { id: 'inventory', label: labels.inventory },
    { id: 'manual', label: labels.manual },
    { id: 'history', label: labels.history },
    {
      id: 'more',
      label: labels.more,
      badge: !isIndividual && isAdmin && pendingApprovalCount > 0 ? pendingApprovalCount : undefined,
    },
  ];
}

/**
 * Build the 6-item Tablet Left Touch Navigation Rail.
 */
export function getTabletRailItems(params: {
  isIndividual: boolean;
  isAdmin: boolean;
  pendingApprovalCount: number;
  labels: {
    scan: string;
    inventory: string;
    manual: string;
    history: string;
    individual: string;
    team: string;
    help: string;
  };
}): TabletRailItemSpec[] {
  const { isIndividual, isAdmin, pendingApprovalCount, labels } = params;
  return [
    { id: 'scan', label: labels.scan },
    { id: 'inventory', label: labels.inventory },
    { id: 'manual', label: labels.manual },
    { id: 'history', label: labels.history },
    {
      id: 'team',
      label: isIndividual ? labels.individual : labels.team,
      badge: !isIndividual && isAdmin && pendingApprovalCount > 0 ? pendingApprovalCount : undefined,
    },
    { id: 'help', label: labels.help },
  ];
}
