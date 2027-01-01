PnL Tracker Pro 3.2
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

Neu in Version 3.2
-------------------
Kalender: Die Schaltfläche im Dashboard öffnet eine Monatsansicht. Ein
Tagesfeld zeigt abgeschlossene Nettoergebnisse nach Abrechnungsdatum;
offene Einträge erscheinen am Erfassungsdatum. Antippen zeigt Tagesdetails.
Abrechnungsdatum kann bei abgeschlossenen Einträgen über Bearbeiten korrigiert
werden. Beträge in der Tagesübersicht sind exakt; sehr große Kalenderbeträge
werden aus Platzgründen mit k (Tausend Euro) abgekürzt.

Mehrfach-Import: Erfassen > Screenshot(s) auswählen. Bis zu 20 Bilder
(pro Datei ein Wettschein) in einer Auswahl. Die Texterkennung läuft
nacheinander. Angaben zu jedem Screenshot prüfen, ggf. korrigieren,
„Eintrag als geprüft markieren“ antippen oder Screenshot überspringen.
Erst wenn alle Bilder geprüft oder übersprungen sind, lässt sich die
gesamte Auswahl mit „Geprüfte Einträge speichern“ sichern. Vor dem
Speichern wird bei möglichen Duplikaten nachgefragt. Nicht gespeicherte
Entwürfe bleiben während der laufenden Sitzung erhalten, nicht nach Neuladen.

Rückgängig: Nach Änderungen und Speichern, Löschen oder Sammelimport
erscheint eine Aktion zum Rückgängigmachen in der Meldung und im Verlauf
bzw. Kalender. Die jeweils letzte Änderung der Einträge lässt sich
während derselben App-Sitzung vollständig rückgängig machen. Eine neue
Änderung ersetzt die vorherige Rückgängig-Möglichkeit.

Tests: Mobile Chromium-Tests (390px), bestehende lokale Daten, Kalender
inkl. Schaltjahr, Statuswechsel, Bearbeiten, Löschen, Rückgängig,
Einzelerkennung und Mehrfachimport mit Prüfen, Überspringen, Korrekturen,
Duplikaterkennung und Abbruch. Zusätzlich echte Tesseract.js-Erkennung
zweier synthetischer Testbilder mit lokal bereitgestellten Bibliotheken
und Sprachmodellen. iPhone/Safari und Live-CDN nicht direkt getestet.
