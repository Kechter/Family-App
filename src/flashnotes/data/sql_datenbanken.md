# SQL & Datenbanken – Praxis & Interview

## 1. Abfragen, JOINs & Aggregation

- Erkläre den Unterschied zwischen `INNER JOIN`, `LEFT JOIN` und `FULL OUTER JOIN`. >> `INNER JOIN` liefert nur Zeilen mit Treffer in beiden Tabellen. `LEFT JOIN` liefert alle Zeilen der linken Tabelle plus passende Treffer rechts (sonst `NULL`). `FULL OUTER JOIN` liefert alle Zeilen beider Seiten.
- Worin unterscheiden sich `WHERE` und `HAVING` in SQL? >> `WHERE` filtert **einzelne Zeilen** VOR dem Gruppieren (`GROUP BY`). `HAVING` filtert **Gruppen** NACH dem Gruppieren (z. B. `HAVING COUNT(*) > 5`).
- Was ist die logische Ausführungsreihenfolge einer SQL-Query? >> `FROM / JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT`. (Deshalb kann man Spalten-Aliase aus `SELECT` nicht in `WHERE` nutzen!)
- Was ist der Unterschied zwischen `UNION` und `UNION ALL`? >> `UNION` entfernt Duplikate (teurer wegen Sortieren/Hashing). `UNION ALL` hängt Ergebnisse einfach aneinander – deutlich schneller, wenn Duplikate egal oder ausgeschlossen sind.

## 2. Indizes & Performance

- Wie funktioniert ein **B-Tree-Index** in PostgreSQL und wann verlangsamt er die DB? >> Ein sortierter Suchbaum, der Lookups von O(n) (Sequential Scan) auf O(log n) beschleunigt (ideal für `=`, `<`, `>`, `BETWEEN`, `ORDER BY`). Nachteil: Jeder `INSERT`/`UPDATE`/`DELETE` muss den Index mitpflegen und er braucht Speicherplatz.
- Was ist bei einem **Composite Index** `(a, b)` die wichtigste Regel (Leftmost Prefix)? >> Ein Index auf `(a, b)` beschleunigt Queries auf `a` und auf `(a AND b)`, aber **nicht** effizient Queries, die nur nach `b` filtern! Faustregel: Gleichheits-Spalten (`=`) nach vorne, Bereichs-Spalten (`>`, `<`) nach hinten.
- Wie analysierst du eine langsame SQL-Query in PostgreSQL? >> Mit `EXPLAIN (ANALYZE, BUFFERS) SELECT ...` – prüfen, ob statt eines `Index Scan` ein teurer `Seq Scan` läuft, wie viele Zeilen geschätzt vs. tatsächlich gelesen wurden und wo viel Zeit/IO anfällt.
- Warum sollte man in produktivem Code `SELECT *` vermeiden? >> Überträgt unnötige Spalten (Netzwerk & RAM), verhindert Index-Only-Scans und kann bei Schema-Änderungen unerwartete Bugs im Mapping verursachen.

## 3. Transaktionen, Modellierung & Postgres/Supabase

- Wofür steht **ACID** bei relationalen Datenbanken? >> **A**tomicity (alles oder nichts), **C**onsistency (Constraints/Regeln bleiben immer gültig), **I**solation (parallele Transaktionen stören sich nicht unkontrolliert), **D**urability (nach `COMMIT` dauerhaft gespeichert).
- Wann wählt man **SQL (z. B. PostgreSQL)** vs. **NoSQL (z. B. MongoDB/Redis)**? >> **PostgreSQL** ist der Standard für strukturierte Daten, Beziehungen, Transaktionen und flexible Queries (und kann über `jsonb` auch Dokument-Daten!). **NoSQL** lohnt sich bei extremem Schreibdurchsatz, sehr dynamischen Dokumenten oder Key-Value-Caching (Redis).
- Was ist **Row-Level Security (RLS)** in PostgreSQL / Supabase und warum ist es so wichtig? >> Sicherheitsregeln direkt auf Tabellenzeilen-Ebene (z. B. `auth.uid() = user_id`), die die Datenbank bei jeder Query automatisch erzwingt – selbst wenn der Frontend-Client direkt über den Publishable Key abfragt.
- Warum sollte man `auth.uid()` in Supabase RLS-Policies als `(select auth.uid())` schreiben? >> Als Subquery `(select auth.uid())` wertet Postgres die Funktion nur einmal pro Query (InitPlan) statt für jede einzelne Tabellenzeile aus – deutlich schneller bei größeren Tabellen!
