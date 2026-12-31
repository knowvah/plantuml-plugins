import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDiagramXdot, type DiagramXdot } from '@knowvah/plantuml-core/browser';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { check, type Judges } from './check.js';
import { grammarAccepts } from './grammar.js';
import { renderSource } from './render-source.js';

const SYNTAX_ERROR = 'Syntax Error?';
const EXAMPLES = fileURLToPath(new URL('../../../examples/', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'plantuml-check-'));
afterAll(() => rmSync(folder, { recursive: true }));

function file(name: string, text: string): void {
  writeFileSync(join(folder, name), text);
}
const uml = (...lines: string[]): string => ['@startuml', ...lines, '@enduml', ''].join('\n');

describe('a file with errors', () => {
  it.each(['\n', '\r\n'])('gives the line in the file, with lines ending in %j', (end) => {
    const text = `${uml('A -> B')}\n${uml('C -> D', 'not valid (')}${uml('E -> F')}`;
    expect(check(text.replaceAll('\n', end))).toEqual([{ line: 6, message: SYNTAX_ERROR }]);
  });

  it('gives one problem for each wrong diagram', () => {
    const text = uml('not valid (', 'nor this (') + uml('A -> B') + uml('A -> B', 'nor this (');
    expect(check(text).map(({ line }) => line)).toEqual([1, 9]);
  });

  it('puts a missing end on the start line', () => {
    expect(check('\n@startuml\nA -> B\n')).toEqual([
      { line: 1, message: '@startuml without @enduml' },
    ]);
  });

  it('marks a missing end before another diagram', () => {
    expect(check(`@startuml\nA -> B\n\n@startgantt\n[a] lasts 2 days\n@endgantt\n`)).toEqual([
      { line: 0, message: '@startuml without @enduml' },
    ]);
  });

  it('puts an error inside an included file on the include', () => {
    file('broken.iuml', 'A -> B\nA -> C\nnot valid (\n');
    expect(check(uml('X -> Y', '!include broken.iuml'), folder)).toEqual([
      { line: 2, message: SYNTAX_ERROR },
    ]);
  });

  it('says why an include was not found, as the preview does', () => {
    const [missing] = check(uml('!include nothere.puml'), folder);
    expect(missing.line).toBe(1);
    expect(missing.message).toContain(`nothere.puml was not found in ${folder}`);
    const [library] = check(uml('!include <nosuch/thing>'), folder);
    expect(library.message).toContain('not in the built-in libraries');
  });

  it('marks an error in a type that is not drawn as a graph', () => {
    const text = '@startgantt\n[a] lasts 2 days\nnot valid (\n@endgantt\n';
    expect(check(text)).toEqual([{ line: 2, message: SYNTAX_ERROR }]);
  });
});

describe('a valid file', () => {
  file('people.iuml', 'Person(ann, "Ann")\n');
  it.each([
    ['a procedure call', uml('!procedure $say($a, $b)', '$a -> $b : hi', '!endprocedure', '$say(A, B)')],
    ['a macro', uml('!define SAY(a, b) a -> b : hi', 'SAY(A, B)')],
    ['!else', uml('!$x = 1', '!if ($x == 2)', 'A -> B', '!else', 'A -> C', '!endif')],
    ['a C4 include', uml('!include <C4/C4_Context>', 'Person(a, "A")', 'System(b, "B")', 'Rel(a, b, "uses")')],
    ['a local include', uml('!include <C4/C4_Context>', '!include people.iuml')],
    ['a line that goes on', uml('A -> B : one \\', 'two')],
    ['@pause', uml('A -> B', '@pause', 'B -> C')],
    ['a Gantt diagram', '@startgantt\n[a] lasts 2 days\n@endgantt\n'],
    ['JSON', '@startjson\n{"a": [1, 2]}\n@endjson\n'],
    ['YAML', '@startyaml\na: 1\n@endyaml\n'],
    ['a mind map', '@startmindmap\n* a\n** b\n@endmindmap\n'],
    ['the ELK layout', uml('!pragma layout elk', '[a] --> [b]')],
    ['an empty diagram', uml()],
    ['text around the diagrams', `Some notes (\n${uml('A -> B')}More notes (\n${uml('A -> B')}`],
    ['a file for others to include', 'Person(ann, "Ann")\nnot valid alone (\n'],
    ['nothing', ''],
    ['a repeated start line', `@startuml\n\n${uml('A -> B')}`],
    ['a start line repeated twice', `@startuml\n@startuml\n${uml('A -> B')}`],
  ])('with %s has no problems', (_, text) => {
    expect(check(text, folder)).toEqual([]);
  });
});

describe('the examples in this repository', () => {
  const examples = readdirSync(EXAMPLES, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.puml') && !name.includes('node_modules'));

  // One is for JetBrains, and uses a library that this extension does not have.
  it.each(examples)('%s is marked only if the preview cannot draw it', (name) => {
    const text = readFileSync(join(EXAMPLES, name), 'utf8');
    const drawn = !renderSource(text, { basePath: EXAMPLES }).includes('plantuml-diagram-error');
    const messages = check(text, EXAMPLES).map(({ message }) => message);
    expect(messages).toEqual(drawn ? [] : [expect.stringContaining('not in the built-in libraries')]);
  });
});

describe('who is asked', () => {
  const ENGINE_FAULT: DiagramXdot = { kind: 'error', reason: 'internal', message: 'Oops', line: 1 };
  const judges = (accepted: boolean, result: DiagramXdot) =>
    ({ accepts: vi.fn(() => accepted), draw: vi.fn(() => [result]) }) satisfies Judges;

  it('is only the grammar for a plain valid diagram', () => {
    const draw = vi.fn(renderDiagramXdot);
    expect(check(uml('A -> B : hi'), undefined, { accepts: grammarAccepts, draw })).toEqual([]);
    expect(draw).not.toHaveBeenCalled();
  });

  it.each([
    ['an include', uml('!include a.puml')],
    ['no end', '@startuml\nA -> B\n'],
  ])('is only the engine for a diagram with %s', (_, text) => {
    const asked = judges(true, ENGINE_FAULT);
    check(text, undefined, asked);
    expect(asked.accepts).not.toHaveBeenCalled();
    expect(asked.draw).toHaveBeenCalledTimes(1);
  });

  it('does not report a fault of the engine', () => {
    expect(check(uml('A -> B'), undefined, judges(false, ENGINE_FAULT))).toEqual([]);
  });

  it('puts an error without a line on the start line', () => {
    const error: DiagramXdot = { kind: 'error', reason: 'source', message: 'Wrong' };
    expect(check(`\n${uml('A -> B')}`, undefined, judges(false, error))).toEqual([
      { line: 1, message: 'Wrong' },
    ]);
  });
});
