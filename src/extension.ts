import * as vscode from "vscode";
import { ContainersViewProvider, openDashboard, VIEW_ID } from "./panel";

export function activate(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand("homelab.openDashboard", () =>
            openDashboard(context.extensionUri),
        ),
        vscode.window.registerWebviewViewProvider(
            VIEW_ID,
            new ContainersViewProvider(context.extensionUri),
        ),
    );
}

export function deactivate(): void {}
