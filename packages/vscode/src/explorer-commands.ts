// SPDX-License-Identifier: MIT
/** Connects the explorer to VS Code: its command, its panels and its offer. */
import type { ControlsCorner } from '@knowvah/dot-explorer';
import * as vscode from 'vscode';
import { listDiagrams, type DiagramChoice } from './diagram-list.js';
import { LANGUAGE_ID } from './diagnostics.js';
import type { PanelLog } from './explorer-layout.js';
import { ExplorerOffers } from './explorer-offer.js';
import { explorerPage } from './explorer-page.js';
import { createExplorerPanels, type DiagramPlace, type ExplorerHost } from './explorer-panel.js';
import type { FromWebview } from './explorer-protocol.js';
import { XDOT_LIMIT_HOURS } from './render-service.js';

const COMMAND = 'plantuml.openInExplorer';
const VIEW_TYPE = 'plantuml.explorer';
/** Where the user last put the explorer's on-screen controls. */
const CORNER_KEY = 'explorer.controlsCorner';
const OPEN_BUTTON = 'Open in Explorer';
const TIMEOUT_OFFER =
  'The preview ran out of time. The explorer is made for large diagrams, ' +
  `and gives their layout up to ${XDOT_LIMIT_HOURS} hours.`;

export interface ExplorerFeature extends vscode.Disposable {
  /** Offers the explorer for a file whose preview ran out of time. */
  previewTimedOut(file: vscode.Uri): void;
  /** What open panels report. Only tests listen. */
  onMessage: vscode.Event<FromWebview>;
}

/** What the explorer needs of the extension's own context. */
export type ExplorerContext = Pick<vscode.ExtensionContext, 'extensionUri' | 'globalState'>;

export interface ExplorerParts {
  exporter: ExplorerHost['exporter'];
  log: PanelLog;
  /** The file in the active preview. */
  previewedFile(): vscode.Uri | undefined;
}

function createPanel(extensionUri: vscode.Uri, title: string): vscode.WebviewPanel {
  const dist = vscode.Uri.joinPath(extensionUri, 'dist');
  const panel = vscode.window.createWebviewPanel(VIEW_TYPE, title, vscode.ViewColumn.Active, {
    enableScripts: true,
    // Laying out a large diagram again on every tab switch would take seconds.
    retainContextWhenHidden: true,
    localResourceRoots: [dist],
  });
  const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, 'explorer.js'));
  panel.webview.html = explorerPage(script.toString());
  return panel;
}

/** The document, or undefined after telling the user that it cannot be opened. */
async function openDocument(file: vscode.Uri): Promise<vscode.TextDocument | undefined> {
  try {
    return await vscode.workspace.openTextDocument(file);
  } catch (error) {
    const reason = `The explorer could not open this file: ${(error as Error).message}`;
    void vscode.window.showErrorMessage(reason);
    return undefined;
  }
}

/** The only diagram, or the one that the user picks. Undefined if the user leaves the list. */
async function chooseDiagram(document: vscode.TextDocument): Promise<DiagramPlace | undefined> {
  const file = document.uri;
  const editor = vscode.window.visibleTextEditors.find((shown) => shown.document === document);
  const choices = listDiagrams(document.getText(), editor?.selection.active.line ?? 0);
  if (choices.length === 1) return { file, diagram: choices[0].diagram, page: choices[0].page };
  const toItem = (choice: DiagramChoice) => ({
    label: choice.name,
    description: `Line ${choice.line + 1}`,
    choice,
  });
  const picked = await vscode.window.showQuickPick(choices.map(toItem), {
    title: OPEN_BUTTON,
    placeHolder: 'Which diagram?',
  });
  if (picked === undefined) return undefined;
  const { diagram, page, name } = picked.choice;
  return { file, diagram, page, label: name };
}

export function registerExplorer(
  { extensionUri, globalState }: ExplorerContext,
  { exporter, log, previewedFile }: ExplorerParts,
): ExplorerFeature {
  const offers = new ExplorerOffers();
  const messages = new vscode.EventEmitter<FromWebview>();
  const panels = createExplorerPanels({
    createPanel: (title) => createPanel(extensionUri, title),
    read: async (file) => (await vscode.workspace.openTextDocument(file)).getText(),
    exporter,
    controls: {
      corner: () => globalState.get<ControlsCorner>(CORNER_KEY),
      keep: (corner) => void globalState.update(CORNER_KEY, corner),
    },
    log,
    observe: (message) => messages.fire(message),
  });

  const open = async (file = vscode.window.activeTextEditor?.document.uri): Promise<void> => {
    const document = file && (await openDocument(file));
    if (document?.languageId !== LANGUAGE_ID) return;
    const place = await chooseDiagram(document);
    if (place === undefined) return;
    offers.opened(document.uri.toString());
    panels.open(place);
  };
  const offer = async (file: vscode.Uri): Promise<void> => {
    const answer = await vscode.window.showInformationMessage(TIMEOUT_OFFER, OPEN_BUTTON);
    if (answer === OPEN_BUTTON) await open(file);
  };

  const subscriptions = vscode.Disposable.from(
    messages,
    panels,
    // The preview first: its title bar gives the command the address of the panel, not of the file.
    vscode.commands.registerCommand(COMMAND, (file?: vscode.Uri) => open(previewedFile() ?? file)),
    vscode.workspace.onDidChangeTextDocument((event) => panels.changed(event)),
  );
  return {
    previewTimedOut(file) {
      if (offers.forTimeout(file.toString())) void offer(file);
    },
    onMessage: messages.event,
    dispose: () => subscriptions.dispose(),
  };
}
