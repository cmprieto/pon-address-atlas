<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- PDF pages are rendered to images in the browser (pdfjs) and sent one by one to a server function for AI extraction; merge/duplicate rules live in src/lib/replanteo.ts with tests. Why: keeps uploads small and rules testable.
- CTO extraction accepts structured fields and legacy number strings; grouping merges missing metadata by CTO number and review renumbering preserves fields. Why: avoids losing type and address across sheets or edits.
- Corporate PDF template lives as a Lovable Asset (`src/assets/plantilla-area-influencia.pdf.asset.json`) and is filled client-side with `pdf-lib` (`src/lib/fill-plantilla.ts`) after user confirmation. Why: keeps binary template out of git and lets technicians edit/confirm before generating PDFs offline-fast.
- Keep generated PDFs as prepared Files for synchronous native sharing, with direct download links and a dynamically loaded in-app pdfjs preview. Why: mobile preview frames can block downloads and new tabs independently.
