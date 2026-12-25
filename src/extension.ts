import * as vscode from "vscode";
import { openDashboard } from "./panel";

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("homelab.openDashboard", () => openDashboard())
  );
}

export function deactivate(): void {}
