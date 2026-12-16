# Tools

KWD-written code used by the AI Starter system. Everything here is our own work. No third-party paid code is included.

## kwd-starter-plugin/ (WordPress plugin, GPL-2.0-or-later)
Zip this folder and install it on the site that hosts the request form.
- **Live domain check** (`includes/domain.php`, `assets/domain-check.js`): `GET /wp-json/kwd-starter/v1/domain?name=example.com` looks up the TLD's RDAP server in the IANA bootstrap file. 404 means available, 200 means taken, anything else is unknown. It's nonce-protected, rate-limited (20 per IP per 10 minutes) and cached for 10 minutes. It deliberately avoids rdap.org, which answers 404 for TLDs it doesn't cover.
- **72-hour countdown emails** (`includes/countdown.php`, `templates/`): reminder emails during the preview window, and a "refund due" flag at expiry (never an automatic refund).
- **Blocklist** (`includes/blocklist.php`): exact-email blocklist for the request form.
- **Bundle importer** (`includes/import.php`): applies a client content bundle under Tools → KWD Starter Import, with a config backup first.
- **WP-CLI** (`includes/cli.php`).
- Ships safe: the kill switch and test mode are ON until someone turns them off. Configure form and field IDs under Tools → KWD Starter.

## entry_to_request.py
Converts a WPForms entry (CSV export or JSON) into the build request JSON, computing the 72-hour window in America/New_York.
```
python3 tools/entry_to_request.py examples/sample-entry.json --no-checklist -o request.json
```

## check_copy_overrides.py
Lints client copy against the Starter wording rules (banned promises, phone and email formatting, and similar) before it's filled into the site.

## field-map.json
Maps form field labels and IDs to request keys. Regenerate it for your own form.
