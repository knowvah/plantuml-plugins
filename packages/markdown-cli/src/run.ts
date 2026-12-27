/** The command itself: arguments, file discovery, and reporting. */
import { glob, stat } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { IMAGE_DIR } from './convert.js';
import { applyPlan, EXTENSION, isMissing, planFile } from './plan.js';
import { runStaged } from './staged.js';

const EXIT = { ok: 0, failed: 1, usage: 2 } as const;

const USAGE = `Usage: plantuml-md [--check] <file.md | pattern>...
       plantuml-md --staged

Render the PlantUML fences in Markdown files to SVGs in an ${IMAGE_DIR}/ folder
beside each file, and show them above the collapsed source.

  --check   Write nothing; exit 1 if any output is missing or out of date
  --staged  Convert the ${EXTENSION} files staged in git and stage the results;
            for a pre-commit hook
  --help    Show this message

Quote patterns such as "docs/**/*.md". node_modules is skipped.`;

export interface Io {
  cwd: string;
  out: (line: string) => void;
  err: (line: string) => void;
}

class UsageError extends Error {}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch (err: unknown) {
    if (isMissing(err)) return false;
    throw err;
  }
}

async function expand(argument: string, cwd: string): Promise<string[]> {
  // A literal path first: file names may contain glob characters.
  if (await isFile(resolve(cwd, argument))) return [resolve(cwd, argument)];
  const found: string[] = [];
  const exclude = (path: string): boolean => basename(path) === 'node_modules';
  for await (const match of glob(argument, { cwd, exclude })) {
    const path = resolve(cwd, match);
    if (await isFile(path)) found.push(path);
  }
  if (found.length === 0) throw new UsageError(`No files match ${argument}`);
  return found.sort();
}

async function findFiles(patterns: string[], cwd: string): Promise<string[]> {
  const files = new Set<string>();
  for (const pattern of patterns) {
    for (const path of await expand(pattern, cwd)) {
      if (!path.endsWith(EXTENSION)) {
        throw new UsageError(`Not a ${EXTENSION} file: ${relative(cwd, path)}`);
      }
      files.add(path);
    }
  }
  return [...files];
}

interface Arguments {
  check: boolean;
  staged: boolean;
  help: boolean;
  patterns: string[];
}

function parseArguments(argv: string[]): Arguments {
  const flag = { type: 'boolean', default: false } as const;
  let args: Arguments;
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { check: flag, staged: flag, help: flag },
    });
    args = { ...values, patterns: positionals };
  } catch (err: unknown) {
    throw new UsageError((err as Error).message);
  }
  if (args.help) return args;
  if (args.staged && (args.check || args.patterns.length > 0)) {
    throw new UsageError('--staged takes no other arguments.');
  }
  if (!args.staged && args.patterns.length === 0) throw new UsageError(USAGE);
  return args;
}

async function processFiles(files: string[], check: boolean, io: Io): Promise<boolean> {
  const show = (path: string): string => relative(io.cwd, path).split(sep).join('/');
  let ok = true;
  for (const file of files) {
    const plan = await planFile(file, show);
    if (plan.errors.length > 0) {
      plan.errors.forEach(io.err);
      ok = false;
    } else if (check) {
      const stale = [...plan.writes.keys(), ...plan.deletes];
      stale.forEach((path) => io.err(`stale ${show(path)}`));
      ok &&= stale.length === 0;
    } else {
      await applyPlan(plan, (action, path) => io.out(`${action} ${show(path)}`));
    }
  }
  return ok;
}

/** Run the command; resolves to the process exit code. */
export async function run(argv: string[], io: Io): Promise<number> {
  try {
    const args = parseArguments(argv);
    if (args.help) {
      io.out(USAGE);
      return EXIT.ok;
    }
    const ok = args.staged
      ? await runStaged(io)
      : await processFiles(await findFiles(args.patterns, io.cwd), args.check, io);
    return ok ? EXIT.ok : EXIT.failed;
  } catch (err: unknown) {
    if (!(err instanceof UsageError)) throw err;
    io.err(err.message);
    return EXIT.usage;
  }
}
