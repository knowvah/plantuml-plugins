// SPDX-License-Identifier: MIT
/** Reads the preview through Chromium's debugging port. Extensions cannot see inside a webview. */
const port = process.env.PLANTUML_TEST_DEBUG_PORT;
const POLL_MS = 100;
const WAIT_MS = 20_000;

interface Target {
  url: string;
  webSocketDebuggerUrl: string;
}
interface Preview {
  /** How many diagrams are visible. */
  diagrams: number;
  text: string;
}

// VS Code puts an extension's page in a frame inside the webview's own.
const READ_PAGE = `(() => {
  const body = document.getElementById('active-frame')?.contentDocument?.body;
  if (!body) return undefined;
  const visible = [...body.querySelectorAll('svg')].filter((svg) => svg.getBoundingClientRect().width > 0);
  // PlantUML writes the spaces in a label as non-breaking ones.
  return { diagrams: visible.length, text: body.textContent.replaceAll('\\u00a0', ' ') };
})()`;

function read(target: Target): Promise<Preview | undefined> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    socket.onerror = () => reject(new Error(`Could not connect to ${target.url}`));
    socket.onclose = () => reject(new Error(`${target.url} closed before it answered`));
    socket.onopen = () =>
      socket.send(JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression: READ_PAGE, returnByValue: true },
      }));
    socket.onmessage = ({ data }) => {
      const reply = JSON.parse(String(data)) as { id?: number; result?: { result?: { value?: Preview } } };
      if (reply.id !== 1) return;
      resolve(reply.result?.result?.value);
      socket.close();
    };
  });
}

/** Waits for a preview that contains `text`. */
export async function readPreview(text: string): Promise<Preview> {
  const deadline = Date.now() + WAIT_MS;
  let last: string | undefined;
  while (Date.now() < deadline) {
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as Target[];
    for (const target of targets.filter(({ url }) => url.startsWith('vscode-webview:'))) {
      const preview = await read(target).catch(() => undefined); // It may be closing.
      if (preview?.text.includes(text)) return preview;
      last = preview?.text ?? last;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`No preview shows "${text}". The last one read: ${last}`);
}
