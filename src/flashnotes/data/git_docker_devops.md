# Git, Docker & DevOps – Entwickler-Alltag

## 1. Git im Team

- Was ist der Unterschied zwischen `git merge` und `git rebase`? >> `merge` kombiniert zwei Branches mit einem neuen Merge-Commit und behält die echte Historie. `rebase` spielt deine Commits auf den aktuellen Stand des Ziel-Branches neu auf (saubere, lineare Historie – aber **niemals** auf bereits geteilten/öffentlichen Branches wie `main` rebasen!).
- Worin unterscheiden sich `git reset` und `git revert`? >> `git reset` verschiebt den Branch-Zeiger zurück und schreibt die Historie um (nur lokal nutzen!). `git revert` erstellt einen **neuen** Commit, der die Änderungen eines alten Commits sauber rückgängig macht – sicher für gepushte Branches.
- Wofür nutzt man `git cherry-pick <commit>` und `git stash`? >> `cherry-pick` übernimmt gezielt einen einzelnen Commit von einem anderen Branch (z. B. Hotfix). `stash` parkt uncommittete Änderungen kurzzeitig zwischen, um sauber den Branch zu wechseln.
- Was ist der Unterschied zwischen `git fetch` und `git pull`? >> `git fetch` lädt neue Commits vom Remote herunter, ohne deinen lokalen Branch anzufassen. `git pull` macht `fetch` + sofortiges `merge` (oder `rebase`) in deinen aktuellen Branch.

## 2. Docker & Container

- Was ist der Unterschied zwischen einem **Docker Image** und einem **Docker Container**? >> Ein **Image** ist die unveränderliche, geschichtete Bauanleitung (Template aus dem `Dockerfile`). Ein **Container** ist eine laufende Instanz dieses Images mit eigenem schreibbarem Layer.
- Warum nutzt man **Multi-Stage Builds** im `Dockerfile`? >> Stage 1 enthält das komplette Build-SDK (z. B. Node/npm oder .NET SDK) zum Kompilieren; Stage 2 kopiert nur das fertige Artefakt in ein minimales Runtime-Image (`alpine` / `aspnet`). Ergebnis: viel kleinere Images, schnellere Deployments und kleinere Angriffsfläche.
- Warum kopiert man im `Dockerfile` zuerst `package.json` + `package-lock.json` und führt `npm ci` aus, BEVOR man den restlichen Quellcode kopiert? >> **Layer-Caching:** Solange sich die Dependencies nicht ändern, nutzt Docker den gecachten `npm ci`-Layer wieder und muss bei Code-Änderungen nicht jedes Mal alle Pakete neu installieren.
- Was ist der Unterschied zwischen `CMD` und `ENTRYPOINT` im `Dockerfile`? >> `ENTRYPOINT` legt den festen Hauptbefehl des Containers fest; `CMD` liefert Standard-Argumente (oder den Standardbefehl), die beim `docker run` leicht überschrieben werden können.

## 3. CI/CD & Produktion

- Wofür stehen **CI** (Continuous Integration) und **CD** (Continuous Delivery / Deployment)? >> **CI:** Bei jedem Push/PR automatisch bauen, linten und Tests ausführen, damit Fehler sofort auffallen. **CD:** Getestete Builds automatisch in Staging/Produktion ausliefern (z. B. via GitHub Actions oder GitLab CI/CD).
- Warum gehören Secrets/API-Keys (`GEMINI_API_KEY`, `SERVICE_ROLE_KEY`) NIEMALS ins Git-Repo oder Frontend-Bundle? >> Alles im Git-Repo und im Browser-JavaScript ist für jeden sichtbar und auslesbar. Secrets gehören ausschließlich in Server-/CI-Umgebungsvariablen (z. B. Supabase Edge Function Secrets, GitHub Actions Secrets).
- Was bedeutet **Semantic Versioning** (`MAJOR.MINOR.PATCH`, z. B. `2.4.1`)? >> `MAJOR`: Breaking Changes (nicht rückwärtskompatibel), `MINOR`: neue Features (rückwärtskompatibel), `PATCH`: Bugfixes (rückwärtskompatibel).
