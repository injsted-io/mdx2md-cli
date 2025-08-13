# mdx2md

Convert MDX files to clean Markdown by stripping MDX-only syntax like JSX, imports/exports, and expressions—while preserving your content, front-matter, and formatting.


## Features

- Recursively searches for `.mdx` files (default behavior)
- Removes MDX-only elements:  
  - JSX components → retains their children  
  - ESM imports/exports and JS expressions (`{...}`) → dropped
- Preserves:
  - **YAML/TOML front-matter**  
  - **GitHub Flavored Markdown** (tables, lists, etc.)
- Output options:
  - Next to the source file  
  - Into a mirrored directory structure using `--out-dir`
  - To `stdout`
- Safe file handling:
  - Dry-run mode (`--dry`)
  - Optionally remove original files (`--rm`)


## Installation

```bash
# Run directly without installing
pnpm dlx @your-scope/mdx2md .

# Or install locally in your project
pnpm add -D @your-scope/mdx2md
npx mdx2md .
````

---

## Usage

```bash
Usage:
  mdx2md [paths...] [options]

Examples:
  mdx2md                 Process all `.mdx` files under the current directory
  mdx2md docs --dry      Preview conversion for the "docs/" folder
  mdx2md content --rm    Convert and delete `.mdx` files under "content/"
  mdx2md . --out-dir converted
                         Mirror sources into `./converted` with `.md` outputs

Options:
  -h, --help             Show help and exit
  --no-gitignore         Include files ignored by `.gitignore`
  --dry                  Dry-run: see what will happen without writing
  --rm                   Delete source `.mdx` after conversion (skipped with `--stdout`)
  --stdout               Write output to terminal instead of files
  --ext <extension>      Output file extension (default: `.md`)
  --out-dir <dir>        Directory root to mirror output structure
```

---

## Output Directory Behavior

When using `--out-dir`, `mdx2md` mirrors the directory structure:

```
content/
├─ a.mdx
└─ nested/
   └─ b.mdx
```

mdx2md content --out-dir converted

# Results:
```
converted/
└─ content/
   ├─ a.md
   └─ nested/
      └─ b.md
```
---

## Best Practices & Motivation

* **Transparent defaults:** No args → targets all `.mdx` in current directory
* **Safe defaults:** Dry-run mode and optional file deletion
* **Clear documentation:** Comprehensive README with installation, usage, and options — it’s essential for user trust and adoption (\[turn0search16], \[turn0search4])
* **Path mapping via `--out-dir`:** Helps with workflows that prefer isolating converted output without modifying source trees

---

## Contributing

Contributions are welcome! Please:

1. Fork the repo
2. Create feature branches (`git checkout -b feature-name`)
3. Write tests if new behavior is added
4. Submit a PR with clear description and context

---

## License

[MIT License](LICENSE). Open source and freely available for modification.

---

## Resources & Credits

* CLI best practices inspired by [Standard Readme styles](https://github.com/matiassingers/awesome-readme) and community guidelines (\[turn0search1], \[turn0search16])
* Using unified ecosystem (`remark-parse`, `remark-mdx`, `remark-stringify`) for reliable Markdown transformations
* `globby` for powerful file globbing and `.gitignore` respect

---

Let me know if you'd like badges for npm version, CI, coverage, or a live example of a converted MDX snippet!
