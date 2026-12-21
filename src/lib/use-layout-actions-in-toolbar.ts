import { createContext, useContext } from "react";

// A route layout's default for `<Page actionsInToolbar>`, like
// LayoutActionBarStartContext: the course editor's pages (course, section,
// lesson, test) all put their few buttons in the breadcrumb row, so the
// layout says it once. An explicit `actionsInToolbar` on `<Page>` still wins.
export const LayoutActionsInToolbarContext = createContext(false);

export function useLayoutActionsInToolbar(): boolean {
  return useContext(LayoutActionsInToolbarContext);
}
