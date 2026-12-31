import { describe, expect, it } from 'vitest';
import { listDiagrams } from './diagram-list.js';

const THREE = [
  '@startuml', // 0
  'title  The first one ',
  'A -> B',
  '@enduml',
  '@startuml second',
  'A -> B', // 5
  '@enduml',
  '@startuml',
  'A -> B',
  '@enduml',
].join('\n');

describe('listDiagrams', () => {
  it('names each diagram by its title, its name, or its number', () => {
    expect(listDiagrams(THREE, 0)).toEqual([
      { diagram: 0, page: 0, name: 'The first one', line: 0 },
      { diagram: 1, page: 0, name: 'second', line: 4 },
      { diagram: 2, page: 0, name: 'Diagram 3', line: 7 },
    ]);
  });

  it.each([
    [0, [0, 1, 2]],
    [3, [0, 1, 2]],
    [4, [1, 0, 2]],
    [6, [1, 0, 2]],
    [9, [2, 0, 1]],
  ])('puts the diagram at line %i first', (cursor, order) => {
    expect(listDiagrams(THREE, cursor).map(({ diagram }) => diagram)).toEqual(order);
  });

  it('puts the first diagram first when the cursor is above it', () => {
    expect(listDiagrams(`\n\n${THREE}`, 0).map(({ diagram }) => diagram)).toEqual([0, 1, 2]);
  });

  it('lists the pages of a diagram, with their lines', () => {
    const text = '\n@startuml\r\nA -> B\r\nnewpage\r\nB -> C\r\nnewpage a title\r\nC -> D\r\n@enduml';
    expect(listDiagrams(text, 4)).toEqual([
      { diagram: 0, page: 1, name: 'Diagram 1, page 2', line: 3 },
      { diagram: 0, page: 0, name: 'Diagram 1, page 1', line: 1 },
      { diagram: 0, page: 2, name: 'Diagram 1, page 3', line: 5 },
    ]);
  });

  it('says the type of a diagram that is not UML', () => {
    expect(listDiagrams('@startjson\n{}\n@endjson', 0)[0].name).toBe('Diagram 1 (json)');
  });

  it('gives the whole text when there is no start line', () => {
    expect(listDiagrams('A -> B', 0)).toEqual([{ diagram: 0, page: 0, name: 'Diagram 1', line: 0 }]);
  });
});
