# site-export/ (placeholder)

This folder will hold the **AI Starter master site's design export**, so the four-page Starter can be studied and rebuilt:

- `layouts/`: the four YOOtheme Pro Builder layouts as JSON: `home.json`, `service.json`, `about.json`, `contact.json`
- `style/`: YOOtheme style and customizer settings JSON (global colors, typography, header and footer), with no API keys
- `plugins.md`: the master's plugin list, names and versions only

**Status:** waiting on the export from the master template (Mark may supply it).

**Rules for anything added here:**
- No database dump of any kind. Use synthetic sample content only.
- No YOOtheme Pro, WPForms or other licensed theme or plugin code or assets.
- No `wp-config.php`, salts, users, emails, license keys, API keys, form entries or site URLs that act as access points.
- Layout JSON must be scrubbed of real client names, phones, emails and addresses before commit, and a secret scan must pass.

The layouts need **YOOtheme Pro (licensed separately)** to import. See [../REQUIREMENTS.md](../REQUIREMENTS.md).
