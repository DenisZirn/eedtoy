# EEDTOY Update-Download: einmaliger Funktionstest

Diese Testversion hat weiterhin die Anwendungsversion 1.1.06, enthält aber zusätzlich einen **manuellen Downloadtest**.

1. Installiere den Windows-Testbuild aus dem GitHub-Actions-Artefakt.
2. Öffne **Hilfe → Update-Download testen (aktuelle Version)**.
3. Bestätige den Download der aktuell veröffentlichten Version 1.1.06.
4. Prüfe, dass ein Fenster mit Fortschrittsbalken, Prozentangabe und MB-Anzeige erscheint.
5. Nach erfolgreicher SHA256-Prüfung erscheint eine Bestätigung. **Es wird kein Installer gestartet**.

Die Testdatei wird nach dem erfolgreichen Test automatisch gelöscht. Automatische Updateprüfungen folgen weiterhin ausschließlich neueren Releases. Diese Testfunktion wird **nicht** in den späteren normalen Release übernommen; der produktive Fortschrittsdialog wird separat über PR #11 eingeführt.
