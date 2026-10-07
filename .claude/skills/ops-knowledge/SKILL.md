---
name: ops-knowledge
description: Find and use the owner's imported business know-how in agents/knowledge/business — playbooks, templates, registers, articles and calculators per function — and cite it. Use when a business agent needs a how-to, a reference table (KPI library, tax calendar, decision log), or background for a process step.
---

# Use the business knowledge

`agents/knowledge/business/` is know-how for agents, not app content (ADR 0009). Folders per function: `gov`, `str`,
`fin`, `rsk`, `tec`, `rnd`, `mks`, `hro`, `tax` (Operations has none: look in the functions it works with).

| File | Shape | Use it for |
| --- | --- | --- |
| `<fn>/playbooks.json` | `{id, code, name, fn, op, cadence, metric, source, steps[{title, detail[]}], body}` | How a procedure is done in practice |
| `<fn>/templates.json` | `{id, fn, title, lang, source, fields[{key,label}], blocks}` | Documents to fill (`ops-fill-template`) |
| `<fn>/registers.json` | `{id, fn, title, source, columns[], rows[][]}` | Tables: KPI library, decision log, tax calendar, bank map… |
| `<fn>/articles.json` | `{id, fn, title, lang, source, blocks[{t, text}]}` | Background reading |
| `library.index.json` | `{playbooks, templates, articles, registers}`: id, fn, title, size | Search across everything |
| `tools/` | calculators (`ops-calculator`) | Figures |

## Find

```sh
# titles across the library (case-insensitive)
python3 -c "import json,sys;i=json.load(open('agents/knowledge/business/library.index.json'));q=sys.argv[1].lower();[print(k,x['fn'],x['id'],'-',x['title']) for k in i for x in i[k] if q in x['title'].lower()]" invoice
# one item in full
python3 -c "import json,sys;print(json.dumps(next(x for x in json.load(open(sys.argv[1])) if x['id']==sys.argv[2]),indent=1,ensure_ascii=False))" agents/knowledge/business/fin/playbooks.json fin01
```

Grep the JSON for words in the body when titles do not match. Read only what you need: some files are large.

## Use

- Cite what you used as `<fn>/<file>#<id>` and keep its `source` (the owner's original file name).
- Playbook steps may carry an `href` to an old app page (`/business/playbooks/...`): those pages no longer exist.
  Use the text, ignore the link; process steps only link to Aether screens.
- Know-how is not company data: figures in it are the owner's worked examples. Never present them as the company's.
- Many documents are Italian (Italian law). Quote Italian as it is; explain in English if asked.
- Tax, legal and payroll content: add "verify / review with counsel".

## Never

- Copy knowledge into the app, or link a process step to it.
- Add personal data or copied third-party documents to the folder. If you learn something worth keeping, propose it to
  the owner as a new playbook or register entry instead of writing it in silently.
