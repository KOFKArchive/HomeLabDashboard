import { ContainersView } from "./views/Containers";
import { RunnerView } from "./views/Runner";
import type { WebviewMessage } from "./types";

export interface ViewContext {
    /** The element the view draws into. */
    content: HTMLElement;
    /** Asks the app to draw the current view again, e.g. after a sort change. */
    redraw: () => void;
    /** Sends a message to the extension. */
    send: (msg: WebviewMessage) => void;
}

export interface View {
    title: string;
    render(ctx: ViewContext): void;
    /** Called when the user opens this section. */
    onShow?(ctx: ViewContext): void;
}

/** One entry per navigation button. Add new sections here. */
export const views: Record<string, View> = {
    containers: ContainersView,
    runner: RunnerView,
};
