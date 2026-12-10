# FlashNotes — Integriert in Family-App (Admin-Only)

Mobile-First RemNote-Klon & FSRS-Flashcard-App, integriert als geschützter Admin-Tab (`/lernen`) in `Family-App`.

## Features
- **Hierarchischer Vorlesungs-Outliner** (Bullets, Einrücken, Kapitel-Zoom, mobile Sticky-Toolbar)
- **Inline-Karteikarten** direkt beim Mitschreiben:
  - `Frage >> Antwort` (Vorwärts)
  - `Antwort << Frage` (Rückwärts)
  - `Begriff <> Definition` (Bidirektional = 2 Karten)
  - `Ein {{Lückentext}}` oder `{{c1::Lücke}}` (Cloze)
  - `Oberbegriff >>>` oder `Oberbegriff ::` mit Unterpunkten (Multi-Line-Liste)
- **Alle Lernmodi ohne Limitierung:**
  - **Fällige in Reihenfolge** (FSRS + Kapitel-Reihenfolge)
  - **Alle in Reihenfolge** (ohne Paywall)
  - **Fällige gemischt** & **Alle gemischt (Cram)**
  - **Nur Neue (Reihenfolge)** & **Schwierige & Fehler**
  - Optionales **Klausurdatum-Cap**
- **FSRS-Algorithmus** über `ts-fsrs`
- **KaTeX-Formeln** (`$...$`, `$$...$$`) & Markdown
- **RemNote-Markdown Import & Export** inkl. Smart-Merge ohne Lernfortschritt-Verlust
- **Single Sign-On & Cloud-Sync:** Teilt automatisch die aktive `Family-App`-Supabase-Session (`yoenyfrwlilcbhklfucr`) und speichert in den per Admin-RLS geschützten `fn_*`-Tabellen.

## Entwicklung & Build

Im Hauptverzeichnis (`Family-App`):

```bash
npm run build        # Baut FlashNotes nach src/assets/flashnotes/ + Angular App
npm run build:prod   # Produktions-Build für GitHub Pages
npm --prefix flashnotes test
```
