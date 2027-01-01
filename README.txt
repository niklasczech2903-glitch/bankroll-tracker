PnL Tracker Pro 3.1
==================

Installation (GitHub Pages, bestehendes Repository bankroll-tracker)
1. In der alten App unter Datensicherung ein JSON-Backup speichern.
2. ZIP entpacken und alle enthaltenen Dateien (außer README.txt) in das
   Hauptverzeichnis des vorhandenen GitHub-Repositorys kopieren.
   Bestehende Dateien ersetzen. Den vorhandenen Ordner icons/ nicht löschen.
3. Commit ausführen und GitHub Pages Veröffentlichung abwarten.
4. App über dieselbe Adresse auf demselben iPhone/Browser erneut öffnen.
   Falls zuerst die alte Version erscheint: Seite neu laden und App erneut öffnen.
5. Die bisherigen Einträge werden aus demselben localStorage-Schlüssel
   bankroll_tracker_v1 angesprochen. Bei fehlenden Einträgen das JSON-Backup laden.
   Vorhandene Beträge und Ergebnisse nicht durch ein leeres Backup überschreiben.

Screenshot-Import:
- Erfassen > Screenshot auswählen.
- Die OCR-Bibliothek und Sprachmodelle werden beim ersten Scan von externen
  CDNs geladen, daher wird Internet benötigt. Die Bildverarbeitung erfolgt
  lokal im Browser. Keine kostenpflichtige API und kein Backend nötig.
- Erkannte Felder vor dem Speichern immer überprüfen. Das Betano-Muster wurde
  für Name, Auswahl, Markt, Gesamtquote, Einsatz, Gebühr, mögliche Auszahlung
  und Spieltermin berücksichtigt.
- Andere Layouts, Kombiwetten und abgeschlossene Wettscheine können abweichen.
  Unklare Felder und Status manuell korrigieren.
- Bei gewonnenen Wetten wird eine eingetragene tatsächliche Auszahlung
  bevorzugt, danach die mögliche Auszahlung (jeweils abzüglich Einsatz bei P/L).
- Die App dient zur Dokumentation und platziert keine Wetten.

Schnelländerung (3.1):
- Im Verlauf auf den Status (z. B. „Offen ⌄“) tippen.
- Gewonnen, Verloren, Offen oder Annulliert direkt auswählen.
- Bei Cash-out tatsächliche Auszahlung eingeben und speichern.
- Beim Wechsel zwischen abgeschlossenen Status bleibt das bisherige
  Abrechnungsdatum erhalten. Beim erneuten Öffnen wird dieses zurückgesetzt.
- Die Gewinnberechnung verwendet weiterhin die gespeicherte mögliche
  Auszahlung. Individuell abweichende Auszahlung über Bearbeiten eingeben.
