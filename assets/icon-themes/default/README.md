# SymCad icon themes

Put each user-installed icon theme in its own folder under this directory, for example `icon-themes/my-theme/` in the application's user data directory. A theme folder contains:

- `theme.json`: `{ "id": "my-theme", "name": "My Theme", "version": 1, "icons": ["save"] }`
- `mapping.json`: command name to listed SVG asset name, e.g. `{ "save": "save" }`
- `icons/save.svg`: the mapped icon file

The folder name must equal the manifest `id`. IDs and SVG file names use lowercase alphanumeric characters, underscores or hyphens; a mapping may only use supported SymCad command names and SVGs listed in the manifest. SVGs are size-limited and active content, scripts, external references, CSS styles and unsupported elements or attributes are rejected. Packs with invalid or incomplete files are ignored; the bundled `default/` pack supplies the colorful SymCad icons.
