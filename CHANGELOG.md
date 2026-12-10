## 1.1.08

- FWG14MS: manuell eingegebene Sender-ID für den Empfang via FTD14 und FAM-USB bleibt bei Bearbeiten, Projektöffnung, Speichern und YAML-Export unverändert; FWS61-Ersatzkonfiguration bewahrt explizite Funk-IDs.
- EEDTOY-Projektdateien (.eedtoy) lassen sich über die Windows-Dateizuordnung per Doppelklick öffnen, auch bei bereits laufender Anwendung.
- Windows-Installer mit EEDTOY-Dateizuordnung.
- Regressionstests für FWG14MS-/PCT14-Export und Projekt-Roundtrip aus PR #17 integriert; Projektstart aus PR #18 für Windows-Validierung vorgesehen.

## 1.1.07

- Fortschrittsfenster für den Download von EEDTOY-Updates mit Prozentwert, übertragenen MB und Windows-Taskleistenfortschritt; vorhandene Größen- und SHA256-Prüfung bleibt erhalten.
- FSM60B Betriebsarten 1 bis 4 als Profilmetadaten und im YAML als numerisches `operating_mode`.
- FSM60B-Betriebsart in der editierbaren Gerätedatenbank; keine doppelte Auswahl im Geräteformular.
- Bestehende FSM60B-Profile aus älteren Projekten werden über ihren Profil-Schlüssel korrekt erkannt.
- Regressionstests für Update-Fortschritt und alle FSM60B-Betriebsarten.

## 1.1.06

- Geräteänderungen per Strg+Z / Strg+Umschalt+Z sowie Bearbeiten → Rückgängig / Wiederholen; Historie für Geräteliste und Gateway-Zuordnung.
- Warnung bei ungespeicherten Projektänderungen beim Schließen: Speichern, Nicht speichern oder Abbrechen.
- Vollständige Gateway-Base-ID in der Geräteübersicht.
- FKS-B aus integrierter Gerätedatenbank und älteren gespeicherten Gerätekatalogen entfernt; FKS-SV bleibt erhalten.
- Regressionstests und Windows-Installer-Prüfung aktualisiert.

## 1.1.05

- FRGBW14: hardwarebestätigte Korrektur der PCT14-Speicheradressierung: FG1/Eintrag 1 = Zeile 12, FG3/Eintrag 5 = Zeile 16; Funktion 81 mit RGBW-Vierkanalmaske. Fremde Sender-IDs und Konfigurationszeilen werden geschützt.
- Programmierungsrelevante Aktoränderungen, insbesondere FHK14/F4HK14/FAE14 Temperaturreferenz intern/extern, erfordern einen separaten bestätigten Schreibvorgang.
- FHK14/F4HK14/FAE14: HA-Temperaturquelle über FG1/F64 oder physischer Sensor mit HA-Sollwert über FG3/F65.
- F4HK14: korrekte Erkennung und Sender-ID-Prüfung für alle vier Kanäle.
- Series-14-Betriebsarten: FG4/F30 Vierfach-RPS-Eintrag für FHK14, F4HK14, FAE14LPR und FAE14SSR, kanalgetrennt, idempotent und mit Schutz fremder Einträge.
- FHK61-Betriebsarten: separates Funk-LRN-Verfahren in EEDTOY beschrieben, keine FG4-Schreiboperation und keine unbestätigte Erfolgsmeldung.
- Optionaler YAML-Parameter `operating_mode_sender_id` mit Gateway-/Base-ID-Prüfung, alte YAML-Dateien bleiben unverändert.
- FHK61-230V, FHK61U-230V und FHK61SSR-230V als Geräteprofile ergänzt; SSR-Temperatur- und PWM-Betrieb getrennt.
- FD2G14: NameError im Wiederanlauf behoben, Diagnose und Prüfung der 16 Kanäle verbessert; sporadische Geräte- oder Busantwortausfälle bleiben möglich.
- Automatische Python-Schreibdiagnose mit Logdatei, Rotation und Windows-Schreibrechte-Fallback.
- Schreibgesamtstatus zeigt bei Fehlern nicht mehr fälschlich Erfolg; erweiterte Regressionstests und Windows-Installer-Prüfung.
- Einlernhilfe unter Hilfe für dezentrale Aktoren der Baureihen 61 und 62 (Baureihe 72 als noch unbestätigte Kategorie), mit Suchfeld, Modellvorauswahl, direktem Link aus dem Geräteformular und eigenen Anleitungen einschließlich Home-Assistant-Einlerntelegramm-Schritt. Keine Hardware-Schreibaktion durch das Hilfefenster.
- Anwendersichtbare Fremdnamens-Bezeichnungen aus eigenen Diagnosemeldungen entfernt.

## 1.1.04

- Pro Gerät genau eine Gateway-Zuordnung für den YAML-Export, mit persistenter Auswahl statt doppelter Geräte in mehreren Gateway-Blöcken.
- PCT14-Import und Mehrbus-Betrieb: passende FAM14/FGW14-USB-Auswahl; FTS14EM automatisch auf geeignetem Bussystem statt FAM-USB.
- Controller-ID-Schreibwarnung bei geändertem Sender, Abgleich mit PCT14 bzw. bestätigtem Schreibstand, Warnung vor YAML-Vorschau und Rückwechsel zum bereits eingelernten Gateway.
- Projekt speichern unter als zusätzliche Schaltfläche in der oberen Leiste.
- Erweiterte Gateway-, YAML-, Writer- und Projektdatei-Regressionstests.

## 1.1.03

- FWS81 als eigener Wassermelder unter Wasser ergänzt: binary_sensor, F6-05-01, device_type FWS81, device_class moisture.
- Migration auf Datenbankschema 61 ergänzt FWS81 einmalig; die Datenbank umfasst 82 Profile.
- Export mit frei vergebenem Namen und Raum, englische Gerätebezeichnung und RPS-ID-Erkennung geprüft.

## 1.1.02

- FHD60SB als eigenes A5-06-01-Helligkeitssensorprofil mit `device_type: FHD60SB`, `device_class: illuminance` und Lerntelegramm `18-08-0D-80` ergänzt.
- FAH- und FHD60SB-Export mit frei vergebenen Namen und stabilen technischen Gerätetypen geprüft.
- Migration auf Gerätedatenbankschema 60 ergänzt FHD60SB einmalig; die Datenbank umfasst 81 Profile.
- Eingegebene Räume werden zentral als `area` exportiert, einschließlich sicherer Behandlung von Anführungszeichen und Umlauten. Automatische PCT14-Adresshinweise bleiben Kommentare.
- Vollständige Export-, Migrations-, Sprach- und Funk-ID-Filterprüfungen für den erweiterten Gerätebestand ergänzt.

## 1.1.01

- Zeichenkodierung der FAM14-Verbindungsmeldungen unter Windows korrigiert (z. B. „für“ statt eines Ersatzzeichens).

- Bestehendes Release mit den hardwarebestätigten TEST-5-Korrekturen aktualisiert, ohne neue Versionsnummer.
- Robuste Windows-Portsuche auch im Schreibschritt; gespeicherte Ports nur als Suchvorschlag, manuelle Ports bleiben verbindlich.
- FAM14-Verbindung mit 57600-/9600-Baud-Prüfung und durchgängiger Nutzung der erkannten Baudrate.
- FD2G14-Speicherantworten werden geprüft und bei Ausbleiben begrenzt wiederholt; verlorene Schreibbestätigungen werden durch reales Rücklesen geprüft.
- FD2G14-Erkennung an der erwarteten Basisadresse wiederholt; kein Ersatz durch andere physische Aktoren und kein zusätzlicher Scan bereits erledigter Einträge.

- Optionaler Mehrbus-Modus im PCT14-Import für mehrere getrennte FAM14-Systeme hinter einem FAM-USB.
- Dauerhafte Buszuordnung, getrennte Empfangs-IDs bei gleichen lokalen Busadressen und gemeinsame Vergabe freier FAM-USB-Sender-IDs.
- Direktes Verbinden und Trennen des FAM14 im Schreibschritt; automatische Portsuche nach der gewählten FAM14-Basis-ID bei leerem COM-Feld.
- Manuell gewählte Ports werden strikt geprüft; nur der ausgewählte Bus wird beschrieben, mit erneutem Basis-ID-Abgleich vor dem Schreiben.
- YAML-Importhinweis verweist auf die Importfunktion der Integration „ELTAKO Sensors & Actuators“ statt auf configuration.yaml.

## 1.1.00

- Projektspeichern übernimmt gültige aktuelle Geräteänderungen in die geöffnete Datei und erzeugt die gespeicherte YAML neu; Speichern und erneutes Öffnen werden mit echter Datei-I/O geprüft.
- Ältere gespeicherte Bearbeitungsformulare werden beim Öffnen wiederhergestellt; ausdrücklich ausgewählte FWS61-Profile bleiben erhalten.

- MiniSafe2-Import kann mit der Option „Sender-IDs der Aktoren übernehmen“ vollständige Sender-IDs aus Geräteeinträgen oder aus `getStates` über die passende `sid` übernehmen und dauerhaft in Projekt und YAML erhalten.
- Bei ausgeschalteter Übernahme verwendet der Import die normale fortlaufende Vergabe freier Gateway-Sender-IDs; unvollständige oder widersprüchliche Senderzuordnungen werden vor dem Import gemeldet.
- Geräteauswahl zeigt bei Relais das tatsächliche Steuer-EEP statt des internen M5-Decodernamens; YAML-Decoder und Sensorprofile bleiben erhalten.
- Home-Assistant-YAML exportiert zentral genau einen stabilen technischen `device_type` pro bekanntem Geräteprofil, unabhängig vom Anzeigenamen oder der Sprache.
- Interne Felder `device_family`, `profile_key` und `rocker_positions` bleiben aus der HA-YAML entfernt; benötigte profilspezifische Optionen bleiben erhalten.
- FWG14MS verwendet die tatsächliche Wetter-Empfangs-ID anhand der Drehschalterposition; PCT14-Busadresse wird separat als `bus_address` gespeichert.
- Drehschalterposition 1 verwendet `00-00-18-00`, Position 2 `00-00-18-10`; andere Series-14-IDs bleiben erhalten.
- Automatische ID-Erkennung kann über dieselbe Schaltfläche abgebrochen und anschließend neu gestartet werden.
- Alle 37 Funk-Sensorprofile erhalten passende RPS-/1BS-/4BS-Empfangsfilter, einschließlich FNSN55EB, FTKE und A5-Sensoren; kurze Busadressen werden dabei ignoriert.
- Geräte-ID und F4USM61B-Batterie-ID werden getrennt erkannt und zeigen ihre Meldungen direkt am jeweiligen Feld.
- Gerätedatenbankmigration auf Schema 59 ergänzt technische Kennungen und das eigene FWG14MS-Profil; eigene Änderungen bleiben erhalten.
- Frühere gemeinsame Standardbezeichnungen von FWS61 und FWG14MS werden in gespeicherten Datenbanken getrennt, ohne eigene Bezeichnungen oder gelöschte Profile zurückzusetzen.
- Fehlende oder gesperrte serielle Ports erhalten vollständig deutsche oder englische Meldungen mit dem jeweiligen Portnamen.

## 1.0.99

- F2L14 aus PCT14 als eine gemeinsame zweistufige Lüfterentität importiert.
- Betriebsarten `exklusiv` und `addierend` werden aus PCT14 übernommen und in der Oberfläche auswählbar angeboten.
- Die HA-Sender-ID wird als bestätigter F6-02-01-Stufentaster mit Taste 7, Funktion 56 und beiden Kanälen direkt in den F2L14 geschrieben.
- Ein Wechsel der F2L14-Betriebsart überschreibt den bestehenden Eintrag derselben Sender-ID, statt einen zweiten Eintrag anzulegen.
- Doppelte F2L14-Moduseinträge aus früheren Testständen werden automatisch bereinigt; physische Taster bleiben erhalten.
- MiniSafe2-Konfigurationsimport aus E-Mail-Text, Zwischenablage sowie TXT-/JSON-Dateien übernommen.
- FAH (`A5-06-01`) und FRW-ws (`F6-02-01`) ergänzt.
- Gerätedatenbankmigration auf Schema 56.

## 1.0.98

- MiniSafe2-Konfigurationsimport aus dem E-Mail-Text sowie aus TXT-/JSON-Dateien ergänzt.
- Automatische Vorschau nach Zwischenablage- oder Dateiauswahl; kein zusätzlicher Prüfen-Button.
- MiniSafe2-Import als eigener, vom PCT14-Import getrennter Bereich.
- Nicht zugewiesene MiniSafe2-Geräte bleiben bis zur Profilwahl gelb hervorgehoben.
- MiniSafe2-Erfolgsmeldungen werden in der MiniSafe2-Kachel statt im PCT14-Bereich angezeigt.
- Importiert werden ausschließlich Geräte-ID, Name, Gerätetyp und Raum physischer ELTAKO-EnOcean-Geräte.
- Automatische EEP-Zuordnung für bekannte MiniSafe2-Geräte und manuelle Auswahl für unbekannte Gerätetypen.
- FAH mit `A5-06-01` und FRW-ws mit `F6-02-01` ergänzt.
- Gerätedatenbankmigration auf Schema 55.
- Bestätigte FHK14-/FAE14LPR-Schreibkorrekturen und vollständige zweisprachige Fortschrittstexte übernommen.

## 1.0.97

- FKS-B als eigener batteriebetriebener Heizkörper-Stellantrieb ergänzt; technisch wird er wie der FKS-H mit `A5-20-04` behandelt.
- FKS-B wird als `climate` mit bidirektionalem Senderprofil `A5-20-04`, Lerntelegramm `80-20-0D-80` und Sollwertbereich 10–30 °C exportiert.
- Bestehende Gerätedatenbanken erhalten das FKS-B-Profil einmalig über Schema 54; eigene Änderungen bleiben erhalten.
- FMS14 als eigener 2-Kanal-Multifunktions-Stromstoßschalter ergänzt.
- PCT14-XML-Import erkennt `FMS14` automatisch und erzeugt genau zwei Kanäle mit fortlaufenden Geräte- und Sender-IDs.
- FMS14-Sender-IDs werden für beide Kanäle als PTM200/RPS mit `0x70` EIN und `0x50` AUS direkt in den Aktor geschrieben.
- FMS14-Sender werden in PCT14 als `State from Controller` (Schlüsselfunktion 51) gespeichert; falsche Tastereinträge aus einem früheren v1.0.97-Build werden beim erneuten Schreiben ersetzt.
- PCT14-Kanalbeschreibungen werden als Namen übernommen.
- Statusprofil `M5-38-08` und Senderprofil `A5-38-08` werden verwendet.
- Gateway-Erkennung, Portauswahl, Electron-Hauptprozess, Python-Gatewaycode und Windows-Buildskripte bleiben unverändert aus FIX70 erhalten.

## 1.0.96 FIX48

- Vollständige Pflege der vom Nutzer dokumentierten Lerntelegramme in der editierbaren Gerätedatenbank.
- Ergänzt wurden D5-00-01, F6-10-00, A5-14-09, A5-07-01, A5-08-01, A5-30-03, A5-04-02, A5-09-0C, A5-09-04, A5-12-01 und A5-13-01.
- Bestehende lokale Datenbanken werden über Schema 48 einmalig um fehlende oder bislang leere verifizierte Lerntelegramme ergänzt. Danach bleiben Benutzeränderungen erhalten.
- FSM60B bleibt bewusst ohne Lerntelegramm. Für F4USM61B wird kein nicht dokumentierter Telegrammwert geraten.
- YAML übernimmt Lerntelegramme weiterhin ausschließlich aus dem aktiven Datenbankprofil.

## 1.0.96 FIX46

- Lerntelegramme steuerbarer Geräte werden als editierbare Profildaten in der Gerätedatenbank gepflegt und aus dieser in die YAML exportiert.
- Bestehende benutzerdefinierte Lerntelegramme werden bei der Datenbankmigration nicht überschrieben.
- Einzelne `FIX*_NOTES.txt` wurden in `FIX_NOTES.txt` zusammengeführt.

## 1.0.96 FIX44

- FTFSB profiles A5-04-02 and A5-04-03 restored.
- Existing FIX43 device databases receive the missing profiles once via schema migration.
- Existing FTFSB projects resolve their stored profile keys again.

## 1.0.96 FIX43

- Gerätedatenbank nach dem Speichern vollständig autoritativ: Änderungen, neue Profile, umbenannte Schlüssel und Löschungen bleiben dauerhaft erhalten.
- Standardprofile werden nur beim ersten Start oder über „Standard wiederherstellen“ geladen; kein automatisches Wiederauffüllen gelöschter Profile.
- YAML-Export löst jedes Gerät unmittelbar gegen die aktuelle Gerätedatenbank auf. Normale neue Profile werden dadurch ohne Codeänderung exportiert.
- Gerätespezifische Projektwerte wie IDs, Name, Raum, Kanal, Zeiten und Sender-ID bleiben erhalten.
- Spezialgeräte behalten ihre ausdrücklich implementierten Sonderregeln.

## 1.0.96 FIX42

- FRGBW free-profile database entries corrected to 07-3F-7F.
- Database-key renaming is now persistent.

## 1.0.96 FIX41

- Korrigiert die Profilzuordnung beim Laden gespeicherter EEDTOY-Projekte.
- Der Bearbeitungsdialog ermittelt das Geräteprofil jetzt anhand des gespeicherten Datenbankschlüssels sowie EEP, Gerätetyp, Modell, Name, Plattform und Sender-EEP.
- Geräte wie FUD14 und FSB14 werden beim Bearbeiten nicht mehr fälschlich als F2T55 angezeigt.
- Neue Projekte speichern den eindeutigen `profile_key`, damit die Zuordnung dauerhaft erhalten bleibt.
- Für nicht eindeutig auflösbare Altprofile gibt es keinen stillen F2T55-Fallback mehr; stattdessen wird das unbekannte gespeicherte Profil sichtbar angezeigt.

## 1.0.96 FIX39

- FSR71NP-4x-230V auf die offizielle Gerätebezeichnung vereinheitlicht.
- Vierkanal-YAML-Export verwendet für alle Kanäle den offiziellen Namen und `device_family: FSR71NP-4x-230V`.
- Frühere Namensvarianten werden beim Laden nur noch intern normalisiert.


## 1.0.96 FIX4

- FRWB corrected to EEP A5-30-03 with unique database key A5-30-03-FRWB.
- FHMB uses unique database key A5-30-03-FHMB.
- Device database now blocks duplicate database keys instead of silently overwriting another device.
# Changelog

## 1.0.96
- Gerätedatenbank speichert jetzt alle bearbeitbaren Felder zuverlässig in einer persistenten JSON-Datei.
- Änderungen werden nach dem Speichern sofort in die Geräteauswahl übernommen.


## 1.0.96

- Neue Gerätedatenbank als separates, frei skalierbares Fenster unter „Bearbeiten“.
- Geräte können angelegt, bearbeitet, dupliziert, deaktiviert und gelöscht werden.
- Kategorie und Geräteklasse werden über vorgefertigte Dropdowns ausgewählt.
- Gerätespezifische Felder werden abhängig von der Plattform dynamisch eingeblendet.
- Änderungen an der Gerätedatenbank aktualisieren die Geräteauswahl sofort, ohne das Projekt neu zu laden.
- Zählertarife werden nur bei Zählerprofilen angezeigt.
- FFT60SB auf EEP A5-04-02 und A5-04-03 korrigiert; A5-04-01 entfernt.
- Hinweis zum YAML-Import an das automatische Neuladen der Integration angepasst.

## 1.0.95

- Ein Klick prüft und programmiert jetzt die erforderlichen Sender-IDs aller Gateways, die in die YAML exportiert werden.
- FAM14 und FGW14-USB werden auf den gemeinsamen internen `00-00-B0-xx`-Sender dedupliziert.
- Die Sender-ID eines FAM-USB wird weiterhin dynamisch aus dessen tatsächlicher Base-ID und dem Aktor-/Kanaloffset gebildet.
- Mehrere erforderliche Sender für denselben Series-14-Aktorkanal bleiben in der Schreibliste erhalten und werden einzeln geprüft.
- Bus-COM-Port, Gatewayübersicht und Schreibschaltfläche sind im YAML-Schreibbereich auf gleicher Höhe dargestellt.
- Python-Regressionstest für mehrere Sender pro Aktorkanal in den normalen Testlauf aufgenommen.

## 1.0.94

- Automatische Gateway-Erkennung für FAM14, FAM-USB und FGW14-USB stabilisiert.
- Echtes COM-Port-Dropdown für mehrere erkannte serielle Schnittstellen ergänzt.
- Bereits ausgewählter COM-Port bleibt bei einer erneuten Suche erhalten.
- Manuelle COM-Port-Eingabe bleibt als Rückfall verfügbar.
- Python 3.12 und alle benötigten Module werden vollständig im Windows-Installer mitgeliefert.
- Vorhandene Python-Installationen werden nicht verwendet oder verändert.
- Der CI-Build installiert den erzeugten Windows-Installer auf einem sauberen Runner und prüft die eingebettete Laufzeit aus dem tatsächlichen Installationsverzeichnis.
- Versionsangaben in Anwendung, YAML-Header, `package.json`, `package-lock.json` und Regressionstests vereinheitlicht.
- Plattformabhängige Zeilenenden werden bei der Schutzprüfung der freigegebenen Gerätedatenbank normalisiert.

## 1.0.93

- FTR65DSB, FTR55DSB, FTR55EHB, FTR55ESB, FTR65HB, FTRF65HB, FTR55HB, FTR65SB, FTRF65SB und FTR55SB ergänzt.
- Für die FTR55/65-Familie sind die Betriebsarten TF61 (A5-38-08, Lerntelegramm `E0-40-0D-80`, EIN/AUS mit 1 K Hysterese) und FHK (A5-10-06, Lerntelegramm `40-30-0D-87`) auswählbar.
- FHK-Profile exportieren den Sollwertbereich 12–28 °C sowie 8 °C als Frostschutzwert.
- FDG14 als DALI-Gateway/Dimmaktor mit A5-38-08 FUNC=38, Command 2 ergänzt.
- Der PCT14-Import erkennt FDG14 automatisch als dimmbaren A5-38-08-Aktor.
- Deutsche und englische Gerätebezeichnungen sowie Regressionstests erweitert.

## 1.0.92

- Deutsche und englische Oberflächentexte vollständig sprachlich und technisch überarbeitet.
- Gemischte deutsche/englische Beschriftungen wie `Disconnect / Bus freigeben`, `Wireless` und der englische Fußzeilentext in der deutschen Oberfläche entfernt.
- Alle 61 freigegebenen Geräteprofile besitzen jetzt eine feste, vollständige englische Gerätebezeichnung. Die fehleranfällige Übersetzung aus einzelnen Wortfragmenten dient nur noch als Rückfall für zukünftige unbekannte Bezeichnungen.
- Technische Begriffe für Klima, RGBW, Zähler, Relais, Rollladen/Jalousie und Series-14-Sender-IDs präzisiert.
- Gateway-Beschreibungen, Projektdatei-Dialoge, Dateifilter, Kontextmenü und Info-Dialog werden vollständig in der gewählten Sprache angezeigt.
- Beim Sprachwechsel wird eine bereits erzeugte YAML-Vorschau automatisch in der gewählten Sprache neu erzeugt.
- Beim Öffnen eines Projekts wird die YAML-Vorschau mit der aktuellen EEDTOY-Version und der aktuell gewählten Sprache neu erzeugt; veraltete Kommentartexte aus älteren Projektdateien bleiben nicht erhalten.
- Zusätzliche Regressionstests für Übersetzungsschlüssel, Platzhalter, alle 61 Gerätebezeichnungen, YAML-Erzeugung, FKS-SV-Sender-ID-Kollisionen und die Electron-IPC-Schnittstelle ergänzt.
- Gerätedatenbank, EEP-Zuordnungen, Gateway-Protokolle und YAML-Maschinenschlüssel bleiben unverändert.

## 1.0.91

- Englische Oberfläche vollständig auf feste React-Übersetzungsschlüssel umgestellt.
- Gateway-, Geräte- und YAML-Seite einschließlich Formulare, Hinweise, Statusmeldungen und Schaltflächen vollständig zweisprachig.
- Gerätegruppen und alle 61 freigegebenen Gerätebezeichnungen werden in der englischen Oberfläche übersetzt; Produktnamen und EEPs bleiben unverändert.
- Dynamische Texte wie Geräteanzahl und `✓ Kopiert` bleiben unter React-Kontrolle und werden nicht mehr nachträglich im DOM überschrieben.
- Deutsch/English bleibt über das Menü umschaltbar und wird gespeichert.
- Neue Projektdateien erhalten je nach Sprache den Namen `EEDTOY-Projekt-…` oder `EEDTOY-Project-…`.
- PCT14-importierte Geräte werden unabhängig von der beim Import aktiven Sprache weiterhin korrekt als PCT14-Geräte erkannt.
- Keine Änderung an Gerätedatenbank, EEP-Zuordnung, Gateway-Protokollen oder YAML-Maschinenschlüsseln.

## 1.0.90

- FUTH55ED in fünf Betriebsarten ergänzt: FHK, FKS Kieback & Peter, FKS-H Hora, TF61R/FR62 und Hygrostat.
- Produktbezeichnung `FFT60SB` für A5-04-01 festgelegt.
- Aktorbezeichnungen `FSR14-2x` und `FSR14-4x` verwenden einen Bindestrich.
- Nur `FSR71NP-4x-230V` ist als 4-Kanal-Variante der Baureihe 71 enthalten.
- FFTE ist im gemeinsamen Profil `FTKE, FFTE, FFG7B` unter F6-10-00 enthalten.
- FFG7B bleibt für A5-14-09 und F6-10-00 als dreistufiger Fenstergriff markiert.
- Der Regressionsfix für Geräteanzahl und `✓ Kopiert` bleibt unverändert enthalten.

## 1.0.96 FIX33

- FTS14EM base-ID detection now requires five separate presses of the same E1 input.
- Filters unrelated RS485 bus traffic and counts a new press only after the matching release telegram.
- Shows live 0/5 to 5/5 detection progress.
- Detection fills only the ID field; the device is stored only after clicking Add.

## 1.0.96 FIX34

- Corrected missing English translations in the device database editor.
- Device groups, names, display labels and editor-specific options now follow the selected UI language.
