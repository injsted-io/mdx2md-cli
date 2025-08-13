#!/usr/bin/env node
/**
 * mdx2md — Convert MDX to Markdown by stripping MDX-only syntax.
 * - Discovers .mdx files recursively (current dir by default).
 * - Removes MDX-only constructs (JSX, ESM imports/exports, {expressions}),
 *   preserving text/markdown children where present.
 * - Writes .md files next to sources OR into a mirrored tree under --out-dir.
 *
 * Usage:
 *   mdx2md [paths...] [options]
 *
 * Examples:
 *   mdx2md
 *     Convert all .mdx files recursively from the current directory.
 *
 *   mdx2md docs --dry
 *     Preview conversion only for files under "docs/".
 *
 *   mdx2md content --rm
 *     Convert and remove each .mdx under "content/".
 *
 *   mdx2md . --out-dir converted
 *     Mirror current tree into ./converted with .md outputs.
 */

import {promises as fs} from "node:fs";
import path from "node:path";
import {globby} from "globby"; // named export per globby docs :contentReference[oaicite:3]{index=3}
import {unified} from "unified"; // unified processor :contentReference[oaicite:4]{index=4}
import remarkParse from "remark-parse"; // parse Markdown → mdast :contentReference[oaicite:5]{index=5}
import remarkMdx from "remark-mdx"; // enable MDX nodes (JSX, ESM, expressions) :contentReference[oaicite:6]{index=6}
import remarkGfm from "remark-gfm"; // GFM: tables, task lists, etc.
import remarkFrontmatter from "remark-frontmatter"; // preserve YAML/TOML front-matter
import remarkStringify from "remark-stringify"; // mdast → Markdown string :contentReference[oaicite:7]{index=7}
import {visit} from "unist-util-visit";

/** Help text following CLI best practices. :contentReference[oaicite:8]{index=8} */
const HELP = `
Usage:
  mdx2md [paths...] [options]

Examples:
  mdx2md
    Convert all .mdx files recursively from the current directory.

  mdx2md docs --dry
    Preview conversion only for files under "docs/".

  mdx2md content --rm
    Convert and remove each .mdx under "content/".

  mdx2md . --out-dir converted
    Write converted files under ./converted, preserving subfolder structure.

Options:
  -h, --help
      Show this help message and exit.
  --no-gitignore
      Include files ignored by .gitignore.
  --dry
      Dry-run mode: show actions without writing output files.
  --rm
      Delete source .mdx files after converting (skipped with --stdout).
  --stdout
      Write converted Markdown to stdout instead of files.
  --ext <extension>
      Set output file extension (default: ".md").
  --out-dir <dir>
      Destination root directory for outputs; mirrors the source tree.

Notes:
  • If no paths are provided, this tool processes the current directory recursively.
  • Paths can be directories or glob patterns (e.g. "**/*.mdx").
  • Front-matter and GitHub Flavored Markdown (GFM) are preserved.
`;

/** Parse argv and run main. */
const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
    console.log(HELP.trim());
    process.exit(0);
}

const removeOriginals = args.includes("--rm");
const toStdout = args.includes("--stdout");
const dryRun = args.includes("--dry");
const noGitignore = args.includes("--no-gitignore");

const extIndex = args.indexOf("--ext");
const outExt = extIndex !== -1 ? args[extIndex + 1] : ".md";

const outDirIndex = args.indexOf("--out-dir");
const outDir = outDirIndex !== -1 ? args[outDirIndex + 1] : null;

const flags = new Set(["--rm", "--stdout", "--dry", "--no-gitignore", "--ext", "--out-dir"]);
const userInputs = args.filter((a, i) => !flags.has(a) && i !== extIndex + 1 && i !== outDirIndex + 1);


async function buildPatterns(inputs) {
    const patterns = [];
    if (inputs.length === 0) {
        patterns.push("*.mdx", "**/*.mdx");
        return patterns;
    }
    for (const inp of inputs) {
        const abs = path.resolve(inp);
        try {
            const stat = await fs.stat(abs);
            if (stat.isDirectory()) {
                const rel = path.relative(process.cwd(), abs) || ".";
                const safe = rel.replace(/\\/g, "/");
                patterns.push(`${safe}/*.mdx`, `${safe}/**/*.mdx`);
            } else {
                patterns.push(inp);
            }
        } catch {
            patterns.push(inp);
        }
    }
    return patterns;
}

/**
 * Strip MDX-only constructs while preserving meaningful text.
 * - Drops ESM import/export blocks (mdxjsEsm)
 * - Replaces JSX elements with their children (if any)
 * - Drops inline/block expressions ({...})
 * @returns {(tree: import('mdast').Root) => void}
 */
function stripMdx() {
    return (tree) => {
        // Remove import/export (ESM)
        visit(tree, "mdxjsEsm", (node, idx, parent) => {
            if (parent) parent.children.splice(idx, 1);
        });
        // Replace JSX elements with their children
        visit(tree, (node, idx, parent) => {
            if (!parent) return;
            if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
                parent.children.splice(idx, 1, ...(node.children ?? []));
            }
        });
        // Remove {expressions}
        visit(tree, (node, idx, parent) => {
            if (!parent) return;
            if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
                parent.children.splice(idx, 1);
            }
        });
    };
}

/**
 * Convert MDX content string → Markdown string via unified pipeline.
 * @param {string} content MDX file contents.
 * @returns {Promise<string>} Converted Markdown.
 */
async function convert(content) {
    const file = await unified()
        .use(remarkParse)         // Markdown → mdast
        .use(remarkMdx)           // enable MDX nodes (JSX/ESM/expressions) :contentReference[oaicite:9]{index=9}
        .use(remarkGfm)           // tables, task lists, etc.
        .use(remarkFrontmatter)   // keep YAML/TOML front matter
        .use(stripMdx)            // drop MDX-only bits; keep text children
        .use(remarkStringify, {fences: true, listItemIndent: "one", bullet: "-"})
        .process(content);
    return String(file);
}

/**
 * Compute the output path for a given input file.
 * If --out-dir is set, returns a path under that root mirroring the source structure.
 * Otherwise, returns the sibling path with the new extension.
 * @param {string} srcPath Original file path (relative or absolute).
 * @param {string} ext Output extension (e.g. ".md").
 * @param {string|null} outRoot Destination root (or null to write next to source).
 * @returns {string} Absolute output file path.
 */
function resolveOutPath(srcPath, ext, outRoot) {
    if (!outRoot) {
        return path.resolve(srcPath).replace(/\.mdx?$/i, ext);
    }
    const absSrc = path.resolve(srcPath);
    const relFromCwd = path.relative(process.cwd(), absSrc);
    const relWithMd = relFromCwd.replace(/\.mdx?$/i, ext);
    return path.resolve(outRoot, relWithMd);
}

/**
 * Ensure the parent directory of a file exists (mkdir -p).
 * @param {string} filePath Absolute path to the file to create.
 */
async function ensureDir(filePath) {
    await fs.mkdir(path.dirname(filePath), {recursive: true});
}

/** Main */
const patterns = await buildPatterns(userInputs);
const files = await globby(patterns, {
    expandDirectories: false, // we synthesize patterns explicitly
    gitignore: !noGitignore,  // honor .gitignore by default
    dot: true,                // include dotfiles if matched
});
if (!files.length) {
    console.error("No files matched.");
    process.exit(1);
}

let success = 0, failure = 0;
for (const fp of files) {
    try {
        const raw = await fs.readFile(fp, "utf8");
        const output = await convert(raw);

        if (toStdout) {
            process.stdout.write(output);
            continue;
        }

        const outPath = resolveOutPath(fp, outExt, outDir);
        console.log(`${dryRun ? "[dry-run]" : "[write]"} ${fp} → ${outPath}`);
        if (!dryRun) {
            await ensureDir(outPath);
            await fs.writeFile(outPath, output, "utf8");

            // Only delete original when writing to disk & not using stdout
            if (removeOriginals) {
                await fs.unlink(fp);
            }
        }
        success++;
    } catch (err) {
        console.error(`Error converting ${fp}: ${err?.message || err}`);
        failure++;
    }
}

console.log(`Done. Converted ${success} file(s).${failure ? ` Failed conversions: ${failure}.` : ""}`);
