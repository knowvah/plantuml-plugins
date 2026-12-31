// SPDX-License-Identifier: MIT
/** One explorer panel per diagram. Takes what it needs from VS Code as an argument, so tests run without it. */
import { posix } from 'node:path';
import type { ControlsCorner } from '@knowvah/dot-explorer';
import type * as vscode from 'vscode';
import { splitDiagrams } from './diagrams.js';
import { toExport, type Export } from './explorer-export.js';
import { createPanelLayout, type PanelLayout, type PanelLog } from './explorer-layout.js';
import type { FromWebview, OpenSummary, ToWebview } from './explorer-protocol.js';
import { includeFolder } from './include-folder.js';
import type { PlantUmlRenderService } from './render-service.js';

/** A diagram by its place, so that it is found again after an edit. */
export interface DiagramPlace {
  file: vscode.Uri;
  /** Which diagram of the file, and which page of it. Both count from 0. */
  diagram: number;
  page: number;
  /** Tells it apart from the others in the file, if there are any. */
  label?: string;
}

export interface ExplorerHost {
  /** A new panel in the current column, with the explorer's page in it. */
  createPanel(title: string): vscode.WebviewPanel;
  /** The document's current text, unsaved edits included. */
  read(file: vscode.Uri): Promise<string>;
  exporter: Pick<PlantUmlRenderService, 'xdot'>;
  /** Where the user last put the on-screen controls, for all files. */
  controls: { corner(): ControlsCorner | undefined; keep(corner: ControlsCorner): void };
  log: PanelLog;
  /** Sees each message from an open panel. For tests. */
  observe?(message: FromWebview): void;
}

export interface ExplorerPanels extends vscode.Disposable {
  /** Shows the diagram's panel, or opens one. */
  open(place: DiagramPlace): void;
  changed(event: vscode.TextDocumentChangeEvent): void;
}

interface OpenPanel {
  place: DiagramPlace;
  panel: vscode.WebviewPanel;
  layout: PanelLayout;
}

const UNREADABLE: Export = {
  ok: false,
  message: 'The file could not be read.',
  problem: 'the file could not be read',
};
const GONE: Export = {
  ok: false,
  message: 'This diagram is no longer in the file.',
  problem: 'the diagram is gone',
};

const nameOf = (file: vscode.Uri) => posix.basename(file.path);
const keyOf = ({ file, diagram, page }: DiagramPlace) => `${diagram}/${page}/${file.toString()}`;
const titleOf = ({ file, label }: DiagramPlace) =>
  `Explore ${nameOf(file)}${label === undefined ? '' : ` (${label})`}`;

function describeResult(result: OpenSummary): string {
  switch (result.status) {
    case 'ready':
      return `ready, ${result.nodes} nodes, ${result.edges} edges`;
    case 'needs-layout':
      return `${result.positioned} of ${result.nodes} nodes have positions`;
    case 'error':
      return 'error, see the panel';
    case 'cancelled':
      return 'cancelled';
  }
}

type Report = Extract<FromWebview, { type: 'result' | 'failed' | 'violation' }>;

function logReport(log: PanelLog, name: string, message: Report): void {
  switch (message.type) {
    case 'result': {
      const line = `${name}: ${describeResult(message.result)}`;
      return message.result.status === 'error' ? log.error(line) : log.info(line);
    }
    case 'failed':
      return log.error(`${name}: the page failed`);
    case 'violation':
      return log.error(
        `${name}: the content policy blocked ${message.blocked} (${message.directive})`,
      );
  }
}

async function exportDiagram(
  { read, exporter }: ExplorerHost,
  { file, diagram, page }: DiagramPlace,
  signal: AbortSignal,
): Promise<Export> {
  let text: string;
  try {
    text = await read(file);
  } catch {
    return UNREADABLE;
  }
  const found = splitDiagrams(text)[diagram];
  if (found === undefined) return GONE;
  const request = { source: found.source, page, basePath: includeFolder(file) };
  return toExport(await exporter.xdot(request, signal), found.firstLine);
}

function createLayout(host: ExplorerHost, place: DiagramPlace, panel: vscode.WebviewPanel) {
  const name = nameOf(place.file);
  return createPanelLayout({
    run: (signal) => exportDiagram(host, place, signal),
    post: (message) => void panel.webview.postMessage(message),
    log: {
      info: (line) => host.log.info(`${name}: ${line}`),
      error: (line) => host.log.error(`${name}: ${line}`),
    },
  });
}

export function createExplorerPanels(host: ExplorerHost): ExplorerPanels {
  const { controls, log, observe } = host;
  const panels = new Map<string, OpenPanel>();
  const post = ({ panel }: OpenPanel, message: ToWebview) => void panel.webview.postMessage(message);

  const receive = (open: OpenPanel, message: FromWebview): void => {
    if (panels.get(keyOf(open.place)) !== open) return;
    observe?.(message);
    switch (message.type) {
      // `ready` comes again if VS Code reloads the page, such as when the panel moves to a new window.
      case 'ready':
      case 'reload':
        open.layout.stop();
        return post(open, { type: 'open', controlsCorner: controls.corner() });
      case 'lay-out':
      case 'cancel-layout':
        return open.layout.receive(message);
      case 'controls-moved':
        return controls.keep(message.corner);
      default:
        return logReport(log, nameOf(open.place.file), message);
    }
  };

  const create = (place: DiagramPlace): void => {
    const panel = host.createPanel(titleOf(place));
    const open: OpenPanel = { place, panel, layout: createLayout(host, place, panel) };
    panels.set(keyOf(place), open);
    panel.onDidDispose(() => {
      panels.delete(keyOf(place));
      open.layout.stop();
    });
    panel.webview.onDidReceiveMessage((message: FromWebview) => receive(open, message));
  };

  return {
    open(place) {
      const existing = panels.get(keyOf(place));
      if (existing) existing.panel.reveal();
      else create(place);
    },
    changed({ document, contentChanges }) {
      // VS Code also sends this event, without changes, when a file is saved.
      if (contentChanges.length === 0) return;
      const file = document.uri.toString();
      for (const open of panels.values()) {
        if (open.place.file.toString() === file) post(open, { type: 'changed' });
      }
    },
    dispose: () => [...panels.values()].forEach(({ panel }) => panel.dispose()),
  };
}
