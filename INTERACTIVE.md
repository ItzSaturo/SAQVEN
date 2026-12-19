# SAQVEN 9 · Interactive websites

For an existing Creative 8 repository use SAQVEN-Interactive-9.patch. Pull main, apply the patch with git apply --index, check the staged files, commit and push. Keep the current D1 ID, compatibility flags and provider settings. No schema changes. Fresh installs use README.md. The launcher and health endpoint retain the 7.0.0 base version. The health patch field identifies interactive-9.

## Try it

Use Auto chat. Try “Create a website about Satoru Gojo and import his pictures with a gallery, search bar, FAQ, dark mode and download button.” For a follow-up, try “Import a photo of Ada Lovelace” with an unlocked content section selected. Use the Edit on toggle to test links. In edit mode a section link selects its button text. External destinations prompt before opening in Studio.

- Search filters current-page sections. Theme preferences use browser storage when available. Download exports the current page's readable text. The gallery opens available photos with navigation for multiple images. FAQ sections with questions and answers on separate lines can expand.
- Say “Add a contact form for hello@example.org” with your own address. The address becomes public. The form prepares an email draft in a visitor’s email app. Preview explains the destination. No message is sent automatically. Shopping lists can retain item quantities within the same published browser tab using session storage. Preview storage is sandboxed.
- Image requests send extracted subjects to Wikimedia Commons. Avoid sensitive queries. The builder tries one eligible image for the hero or selected section. File titles must contain the query words. This does not establish identity. Review the match, creator, license, source, attribution and any additional rights before publishing. CC0, CC BY 3.0 and 4.0 metadata are eligible. Character art may be unavailable. Design supports manual import. An imported photo is embedded in the project and exported with credits.
- The publish panel checks internal references and highlights outside links, absent photos and missing button targets. It cannot verify third-party endpoints or guarantee arbitrary actions. Account creation, databases and booking services for generated sites are outside this release. AI generation remains structured. Use the source editor for separate static copies. Generated scripts are read-only.
- tests/interactive.py exercises preview and offline export with fixture metadata and a local photo. Provider availability and live deployment are unverified. No new API keys are required.
