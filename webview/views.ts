import { ContainersView } from "./views/Containers";
import type { ProjectGroup } from "./types";

export interface ViewContext {
    /** The element the view draws into. */
    content: HTMLElement;
    /** Asks the app to draw the current view again, e.g. after a sort change. */
    redraw: () => void;
}

export interface View {
    title: string;
    render(groups: ProjectGroup[], ctx: ViewContext): void;
}

/** One entry per navigation button. Add new sections here. */
export const views: Record<string, View> = {
    containers: ContainersView,
};
