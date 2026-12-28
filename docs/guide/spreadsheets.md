---
description: Edit spreadsheets together with agents, import and export XLSX and CSV, and the spreadsheet tools
---

# Spreadsheets

Keep budgets, logs and lists in spreadsheets that you and your agents edit together, with formulas. When an agent adds a row, it appears in the sheet you have open.

1. Install **Spreadsheets** under [Plugins](plugins.md), and turn it on in the agent's details.
2. Ask an agent, for example "Log my weight in a spreadsheet: 72.4 kg today", or open **Spreadsheets** to create or import one.

The menu of a spreadsheet renames, downloads or deletes it. An XLSX or CSV file from the [Files](files.md) tab opens as a copy. **Save to files** in the menu saves it back as a new file.

## Configuration

In `agent.yaml`, to let an agent work without asking:

```yaml
plugins: [spreadsheet]
permissions:
  "mcp__spreadsheet__*": allow
```

## For agents

Read the skill `spreadsheet` first. Names of tools start with `mcp__spreadsheet__`, and all ask by default.

| Tool | Does |
| --- | --- |
| `list_spreadsheets` | Lists all spreadsheets, or the worksheets and used ranges of one |
| `create_spreadsheet` | Creates a spreadsheet, with its first `rows` if given |
| `read_range` | Reads cells, up to 5,000 at once. `formulas` shows formulas in place of results |
| `set_cells` | Writes values or formulas into cells and replaces what is there, up to 20,000 at once. `null` empties a cell |
| `append_rows` | Adds rows after the last used row. `header` is written first if the worksheet is empty |
| `add_worksheet` | Adds an empty worksheet |
| `rename_worksheet` | Renames a worksheet and updates the formulas that use it |
| `import_spreadsheet` | Creates a spreadsheet from an XLSX or CSV file in the workspace |
| `export_spreadsheet` | Saves a spreadsheet as XLSX, or one worksheet as CSV, in the workspace |

- Formulas start with `=`, with English function names, commas between arguments and a point for decimals. Write dates as `2026-01-31`.
- Import and export need the `files` or `shell` tool. Files have up to 10 MB.
- All agents that use the plugin see all spreadsheets. No tool deletes one.
