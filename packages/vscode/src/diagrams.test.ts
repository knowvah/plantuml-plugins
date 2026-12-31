import { describe, expect, it } from 'vitest';
import { splitDiagrams } from './diagrams.js';

describe('splitDiagrams', () => {
  it('gives the whole text when there is no start line', () => {
    expect(splitDiagrams('A -> B\nB -> C')).toEqual([{ source: 'A -> B\nB -> C', firstLine: 0 }]);
  });

  it('starts at the start line, and counts the lines above it', () => {
    expect(splitDiagrams("' note\n\n  @startuml\nA -> B\n@enduml\n")).toEqual([
      { source: '  @startuml\nA -> B\n@enduml\n', firstLine: 2 },
    ]);
  });

  it.each(['\n', '\r\n'])('gives every diagram its first line, with lines ending in %j', (end) => {
    const first = ['@startuml', 'A -> B', '@enduml', '', ''].join(end);
    const second = ['@startjson', '{}', '@endjson', ''].join(end);
    expect(splitDiagrams(`${end}${first}${second}@startgantt`)).toEqual([
      { source: first, firstLine: 1 },
      { source: second, firstLine: 5 },
      { source: '@startgantt', firstLine: 8 },
    ]);
  });

  it('skips a start line with nothing under it when another follows', () => {
    expect(splitDiagrams('@startuml\n\n@startuml\nA -> B\n@enduml')).toEqual([
      { source: '@startuml\nA -> B\n@enduml', firstLine: 2 },
    ]);
  });
});
