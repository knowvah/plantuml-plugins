import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Includes } from './includes.js';
import { renderSource } from './render-source.js';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'plantuml-includes-'));
});
afterEach(() => rmSync(folder, { recursive: true }));

const write = (name: string, text: string) => writeFileSync(join(folder, name), text);
const include = (target: string, basePath: string | undefined = folder) =>
  renderSource(`@startuml\n!include ${target}\n@enduml`, { basePath });

describe('local files', () => {
  it('reads files that include each other from their own folder', () => {
    mkdirSync(join(folder, 'sub'));
    write('a.puml', '!include sub/b.puml');
    write('sub/b.puml', '!include c.puml');
    write('sub/c.puml', 'Deep -> Bob');
    expect(include('a.puml')).toContain('Deep');
  });

  it('stops when a file includes itself', () => {
    write('self.puml', 'Ann -> Ben\n!include self.puml');
    expect(include('self.puml')).toContain('Ann');
  });

  it('refuses folders and very large files', () => {
    mkdirSync(join(folder, 'dir'));
    write('large.puml', '');
    truncateSync(join(folder, 'large.puml'), 6 * 1024 * 1024);
    const includes = new Includes(folder);
    expect(includes.get('dir')).toBeUndefined();
    expect(includes.get('large.puml')).toBeUndefined();
  });
});

describe('what the user is told', () => {
  it('says where a missing file was looked for', () => {
    expect(include('no.puml')).toContain(
      `!include no.puml was not found in ${folder}. If this line is only text, do not start it with !include.`,
    );
  });

  it('asks for an unsaved document to be saved', () => {
    expect(renderSource('@startuml\n!include no.puml\n@enduml')).toContain(
      '!include no.puml needs this document to be saved to a folder first.',
    );
  });

  it('says that web addresses are not supported', () => {
    expect(include('https://example.com/a.puml')).toContain(
      '!include https://example.com/a.puml is a web address, which is not supported.',
    );
  });

  it('reports nothing once the include is found', () => {
    write('a.puml', 'A -> B');
    const includes = new Includes(folder);
    includes.get('no.puml');
    includes.get('a.puml');
    expect(includes.problem()).toBeUndefined();
  });
});
