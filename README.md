# ch2050

The Child Health 2050 website, published with GitHub Pages from `main`.

- Now: https://cpigh.github.io/ch2050/ (a placeholder page)
- Later: a custom domain, once its DNS points here (see below)

Every push to `main` is live within a minute or two.

## Where things go

The project lives in Box under `ch2050-website/`, in two folders side by side:

| Folder | Holds |
|---|---|
| `repos/ch2050` (this repo) | Everything the site serves: HTML, CSS, scripts, and the images and PDFs the pages show. |
| `repo-bulk/ch2050` | Working material the site does not serve: drafts of page text, original or full-size images, logos in source formats, notes. |

When a page needs a file, the final version goes in the repo; its source and drafts stay in `repo-bulk`.

## Editing through Box

You can edit the files here in Box without using git. Box shares the edits, and the maintainer
reviews, commits and pushes them, which is what puts them online.

- Leave the `.git` folder alone (hidden on most computers). It is the repository itself.
- Don't save Word files, slide decks or other working files in this folder. They go in `repo-bulk/ch2050`.
- Git runs from one computer at a time. If git ever reports a damaged repository here, replace the
  `.git` folder from a fresh clone of GitHub rather than repairing it: everything committed is on GitHub.

## Custom domain (not set up yet)

1. CPIGH organization settings → Pages: add and verify the domain (a TXT record at the registrar).
2. This repo's Settings → Pages → Custom domain. GitHub then commits a `CNAME` file.
3. At the registrar, remove any parking record or forwarding for `@`, then add:
   - `A` records for `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - a `CNAME` record for `www`: `cpigh.github.io`

   Leave the email (MX) records alone.
4. Once GitHub has issued the certificate, tick "Enforce HTTPS".

Delete the `noindex` line from `index.html` when the real site launches.
