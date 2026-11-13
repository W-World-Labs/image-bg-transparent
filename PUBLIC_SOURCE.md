# Public source distribution

This is the original browser-local background-removal application and its
existing tests, not a replacement algorithm or server-backed image service.
The public snapshot preserves the threshold/feathering pipeline, palette and
color operations, Worker recovery, two-step UI, SEO contracts, and all existing
functional assertions. Original implementation authors zots0127 and kanshan
remain credited in LICENSE.

The root MIT license covers this project's own source and documentation.
It does not relicense npm dependencies, third-party trademarks, or external
services. Dependencies are referenced by package.json/package-lock.json and
are retrieved from the public npm registry under their individual terms; no
installed dependencies or compiled dependency bundles are included in the
source artifact. Preserve upstream notices when distributing a built website.

The original OG promotional PNG has a project-author commit record but no
separate original-creation or permission record, so it is omitted rather than
relicensed. Unused starter artwork and brand/social-logo sprites are also
omitted; no application import or test depends on those files. Existing SEO
metadata URLs remain unchanged. Supply an authorized public/og-image.png
(1200 by 630 pixels) and update the canonical URLs before deploying a new site.
The included public/favicon.svg is the application's simple geometric icon.

User-selected images exist only in browser memory and are never part of this
repository. No user photo collection, private operations material, credentials,
models, weights, training data, protected plugin, or private service source is
shipped. The existing public Radar bootstrap URL and public site canonical
URL are retained as application integration contracts; the telemetry service
is external and is not relicensed or operated by this source distribution.

CI validates the original typecheck, lint, unit tests and production build on
public standard GitHub runners. The downloadable artifact contains source,
COMMIT, and SHA256SUMS. It does not deploy, install models, or establish live
production, hardware, or manual browser acceptance.
