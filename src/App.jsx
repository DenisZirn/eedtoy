import { useEffect, useRef, useState } from "react";
import { getStoredLanguage, storeLanguage, translate, translateDeviceLabel, translateDeviceProfileLabel, translateDeviceName, translateGroup, translatePlatform, translateRuntimeText } from "./i18n.js";

const APP_VERSION = "1.1.08";


function serializeDeviceDatabaseYaml(database) {
  const lines = [
    "eedtoy_device_database: true",
    "schema_version: 1",
    "devices:",
  ];
  for (const [key, value] of Object.entries(deviceDatabaseEntriesOnly(database))) {
    lines.push(`  - key: ${JSON.stringify(key)}`);
    lines.push(`    value: ${JSON.stringify(value)}`);
  }
  return `${lines.join("\n")}\n`;
}

function parseDeviceDatabaseYaml(text) {
  const result = {};
  let currentKey = null;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("- key:")) {
      currentKey = JSON.parse(line.slice(line.indexOf(":") + 1).trim());
      continue;
    }
    if (line.startsWith("value:") && currentKey != null) {
      const value = JSON.parse(line.slice(line.indexOf(":") + 1).trim());
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid device entry");
      result[currentKey] = value;
      currentKey = null;
    }
  }
  if (!Object.keys(result).length) throw new Error("No devices found");
  result[DEVICE_DB_MODE_KEY] = DEVICE_DB_MODE_AUTHORITATIVE;
  result[DEVICE_DB_SCHEMA_KEY] = DEVICE_DB_SCHEMA_VERSION;
  return withTechnicalDeviceTypes(result);
}

// ─────────────────────────────────────────────────────────────────
// EEP Database — Eltako Home Assistant Integration
// ─────────────────────────────────────────────────────────────────
const DEFAULT_EEP_DB = {
  // ── Taster / Schalter ────────────────────────────────────────
  "F6-02-01-2CH": { group:"Taster / Schalter", label:"F2T55 – Taster 2-Kanal EU (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"F2T55", eltako:"F2T55 2-Kanal" },
  "F6-02-01-4CH": { group:"Taster / Schalter", label:"FT55, F4T55E – Taster 4-Kanal EU (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"FT55", eltako:"FT55, F4T55E 4-Kanal" },
  "F6-01-01": { group:"Taster / Schalter", label:"FNSN55EB, FNS65EB – Näherungsschalter (F6-01-01)", eep_out:"F6-01-01", platform:"binary_sensor", device_classes:["presence"], default_dc:"presence", device_type:"FNSN55EB", eltako:"FNSN55EB, FNS65EB", needs_sender:false },
  "F6-02-01-FTS14EM-UT": { group:"Taster / Schalter", label:"FTS14EM UT", platform:"binary_sensor", eep_out:"F6-02-01", device_family:"FTS14EM", operating_mode:"UT", id_count:10, device_type:"FTS14EM", eltako:"FTS14EM UT" },
  "F6-02-01-FTS14EM-RT": { group:"Taster / Schalter", label:"FTS14EM RT", platform:"binary_sensor", eep_out:"F6-02-01", device_family:"FTS14EM", operating_mode:"RT", id_count:10, device_type:"FTS14EM", eltako:"FTS14EM RT" },

  // ── Kontakte ──────────────────────────────────────────────────
  "D5-00-01": { group:"Kontakt", label:"FTK, FTKB, FFKB, FTKB-gr – Fenster-/Türkontakt (D5-00-01)", platform:"binary_sensor", eep_out:"D5-00-01", teach_in_telegram:"00-00-00-00", device_classes:["window","door","opening"], default_dc:"window", device_type:"FTK", eltako:"FTK, FTKB, FFKB, FTKB-gr" },
  "F6-10-00-FFG7B": { group:"Kontakt", label:"FTKE, FFTE, FFG7B – Fensterkontakt / Fenstergriff (F6-10-00)", platform:"sensor", eep_out:"F6-10-00", teach_in_telegram:"F0", ffg7b_three_state:true, device_type:"FTKE", eltako:"FTKE, FFTE, FFG7B" },
  "A5-14-09-FFG7B": { group:"Kontakt", label:"FFG7B – Fensterkontakt / Fenstergriff (A5-14-09)", platform:"sensor", eep_out:"A5-14-09", teach_in_telegram:"50-48-0D-80", ffg7b_three_state:true, device_type:"FFG7B", eltako:"FFG7B" },

  // ── Bewegungsmelder ───────────────────────────────────────────
  "A5-07-01": { group:"Bewegungsmelder", label:"FBH55ESB, FB55EB – Bewegungsmelder (A5-07-01)", platform:"binary_sensor", eep_out:"A5-07-01", teach_in_telegram:"1C-08-0D-80", device_classes:["motion","occupancy"], default_dc:"motion", device_type:"FBH55ESB", eltako:"FBH55ESB, FB55EB" },
  "A5-08-01-FBH-FBHT": { group:"Bewegungsmelder", label:"FBH55ESB / FBHT55ESB – Bewegung + Helligkeit automatisch (A5-08-01)", platform:"sensor", eep_out:"A5-08-01", teach_in_telegram:"20-08-0D-85", device_type:"FBH55ESB", eltako:"FBH55ESB, FBHT55ESB", fbht_temperature:true },

  // ── Rauch / Hitze ─────────────────────────────────────────────
  "F6-02-01-FRW-WS": { group:"Rauch / Hitze", label:"FRW-ws – Rauchwarnmelder mit Batteriewarnung (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_classes:["smoke"], default_dc:"smoke", device_family:"FRW-WS", battery_low_data:"0x30", device_type:"FRW-ws", eltako:"FRW-ws" },
  "A5-30-03-FRWB": { group:"Rauch / Hitze", label:"FRWB – Rauchmelder (A5-30-03)", platform:"binary_sensor", eep_out:"A5-30-03", teach_in_telegram:"C0-18-2D-80", device_classes:["smoke"], default_dc:"smoke", device_type:"FRWB", eltako:"FRWB" },
  "A5-30-03-FHMB": { group:"Rauch / Hitze", label:"FHMB – Rauch-/Hitzemelder (A5-30-03)", platform:"binary_sensor", eep_out:"A5-30-03", teach_in_telegram:"C0-18-2D-80", device_classes:["smoke","heat"], default_dc:"smoke", device_type:"FHMB", eltako:"FHMB" },

  // ── Wasser ───────────────────────────────────────────────────
  "F6-05-01-FWS81": { group:"Wasser", label:"FWS81 – Wassermelder (F6-05-01)", platform:"binary_sensor", eep_out:"F6-05-01", device_classes:["moisture"], default_dc:"moisture", device_family:"FWS81", device_type:"FWS81", eltako:"FWS81" },

  // ── Temperatur / Feuchte ──────────────────────────────────────
  "A5-04-02-FFT60SB": { group:"Temperatur / Feuchte", label:"FFT60SB – Temperatur + Feuchte −20…60 °C (A5-04-02)", platform:"sensor", eep_out:"A5-04-02", teach_in_telegram:"10-10-0D-87", device_type:"FFT60SB", eltako:"FFT60SB" },
  "A5-04-03-FFT60SB": { group:"Temperatur / Feuchte", label:"FFT60SB – Temperatur + Feuchte −20…60 °C (A5-04-03)", platform:"sensor", eep_out:"A5-04-03", teach_in_telegram:"10-18-0D-80", device_type:"FFT60SB", eltako:"FFT60SB" },
  "A5-04-02-FTFSB": { group:"Temperatur / Feuchte", label:"FTFSB – Temperatur + Feuchte −20…60 °C (A5-04-02)", platform:"sensor", eep_out:"A5-04-02", teach_in_telegram:"10-10-0D-87", device_type:"FTFSB", eltako:"FTFSB" },
  "A5-04-03-FTFSB": { group:"Temperatur / Feuchte", label:"FTFSB – Temperatur + Feuchte −20…60 °C (A5-04-03)", platform:"sensor", eep_out:"A5-04-03", teach_in_telegram:"10-18-0D-80", device_type:"FTFSB", eltako:"FTFSB" },
  "A5-04-02-FLGTF": { group:"Temperatur / Feuchte", label:"FLGTF – Temperatur + Feuchte −20…60 °C / 0…100 % (A5-04-02)", platform:"sensor", eep_out:"A5-04-02", teach_in_telegram:"10-10-0D-87", device_type:"FLGTF", eltako:"FLGTF" },

  // ── Luftqualität ──────────────────────────────────────────────
  "A5-09-0C-FLGTF": { group:"Luftqualität", label:"FLGTF – TVOC + Temperatur + Feuchte automatisch (A5-09-0C + A5-04-02)", platform:"sensor", eep_out:"A5-09-0C", teach_in_telegram:"24-60-0D-80", device_type:"FLGTF", eltako:"FLGTF" },
  "A5-09-04-FCO2TF65": { group:"Luftqualität", label:"FCO2TF65 – CO2 + Temperatur + Feuchte (A5-09-04)", platform:"sensor", eep_out:"A5-09-04", teach_in_telegram:"24-20-0D-80", device_type:"FCO2TF65", eltako:"FCO2TF65" },

  // ── Raumregler / Klima ────────────────────────────────────────
  "A5-10-06": { group:"Raumregler / Klima", label:"FHK14 / F4HK14 / FAE14SSR – Heizung/Klima Temperatur + Sollwert + Fan (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, teach_in_telegram:"40-30-0D-87", sender_eep:"A5-10-06", device_type:"FHK14", eltako:"FHK14, F4HK14, FAE14SSR" },
  "A5-10-06-FHK61-230V": { group:"Raumregler / Klima", label:"FHK61-230V – Funk Heiz-/Kühlrelais (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, sender_eep:"A5-10-06", teach_in_telegram:"40-30-0D-87", device_family:"FHK61-230V", device_type:"FHK61-230V", eltako:"FHK61-230V", bidirectional:true },
  "A5-10-06-FHK61U-230V": { group:"Raumregler / Klima", label:"FHK61U-230V – Funk Heiz-/Kühlrelais (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, sender_eep:"A5-10-06", teach_in_telegram:"40-30-0D-87", device_family:"FHK61U-230V", device_type:"FHK61U-230V", eltako:"FHK61U-230V", bidirectional:true },
  "A5-10-06-FHK61SSR-230V": { group:"Raumregler / Klima", label:"FHK61SSR-230V – Temperaturregelung (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, sender_eep:"A5-10-06", teach_in_telegram:"40-30-0D-87", device_family:"FHK61SSR-230V", device_type:"FHK61SSR-230V", eltako:"FHK61SSR-230V", bidirectional:true },
  "A5-38-08-FHK61SSR-PWM": { group:"Raumregler / Klima", label:"FHK61SSR-230V – direkte PWM-Stellwertvorgabe 0–100 %", platform:"number", eep_out:"A5-38-08", needs_sender:true, sender_eep:"A5-38-08", teach_in_telegram:"E0-40-00-80", pwm_mode:"direct", pwm_period_seconds:120, device_family:"FHK61SSR-230V", device_type:"FHK61SSR-230V", eltako:"FHK61SSR-230V" },
  "A5-10-06-FAE14LPR": { group:"Raumregler / Klima", label:"FAE14LPR – Heizung/Klima wie FAE14SSR (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, sender_eep:"A5-10-06", teach_in_telegram:"40-30-0D-87", device_family:"FAE14LPR", bidirectional:true, min_target_temperature:16, max_target_temperature:25, device_type:"FAE14LPR", eltako:"FAE14LPR" },
  "A5-10-06-FUTH55": { group:"Raumregler / Klima", label:"FUTH55 / FUTH55ED / FUTH65D – Temperaturregler + Sollwert (A5-10-06)", platform:"climate", eep_out:"A5-10-06", needs_sender:true, sender_eep:"A5-10-06", futh55ed_mode:"fhk", teach_in_telegram:"40-30-0D-87", min_target_temperature:12, max_target_temperature:28, device_type:"FUTH55", eltako:"FUTH55, FUTH55ED, FUTH65D", note:"Für die Sollwertsteuerung muss die Home-Assistant-Sender-ID im FUTH55 eingelernt werden." },
  "A5-10-12-FUTH55-HYGROSTAT": { group:"Raumregler / Klima", label:"FUTH55 / FUTH55ED / FUTH65D – Hygrostat: Temperatur + Feuchte + Sollwert (A5-10-12)", platform:"sensor", eep_out:"A5-10-12", futh55ed_mode:"hygrostat", teach_in_telegram:"40-90-0D-80", device_type:"FUTH55", eltako:"FUTH55, FUTH55ED, FUTH65D" },
  "A5-10-06-FTR-FHK": { group:"Raumregler / Klima", label:"FTR55/65-Familie – Betriebsart FHK: Soll- und Isttemperatur (A5-10-06)", platform:"sensor", eep_out:"A5-10-06", room_controller_mode:"fhk", teach_in_telegram:"40-30-0D-87", min_target_temperature:12, max_target_temperature:28, frost_temperature:8, device_type:"FTR65DSB", eltako:"FTR65DSB, FTR55DSB, FTR55EHB, FTR55ESB, FTR65HB, FTRF65HB, FTR55HB, FTR65SB, FTRF65SB, FTR55SB" },
  "A5-38-08-FTR-TF61": { group:"Raumregler / Klima", label:"FTR55/65-Familie – Betriebsart TF61: Heizanforderung EIN/AUS (A5-38-08)", platform:"binary_sensor", eep_out:"A5-38-08", room_controller_mode:"tf61", teach_in_telegram:"E0-40-0D-80", hysteresis:1, device_type:"FTR65DSB", eltako:"FTR65DSB, FTR55DSB, FTR55EHB, FTR55ESB, FTR65HB, FTRF65HB, FTR55HB, FTR65SB, FTRF65SB, FTR55SB" },

  // ── Heizung / Stellantrieb ───────────────────────────────────
  "A5-20-01-FKS-SV": { group:"Heizung / Stellantrieb", label:"FKS-SV – Smart Valve / Heizkörper-Stellantrieb (A5-20-01)", platform:"climate", needs_sender:true, teach_in_telegram:"80-08-0D-80", sender_eep:"A5-20-01", eep_out:"A5-20-01", fks_sv_device:true, device_type:"FKS-SV", eltako:"FKS-SV" },

  // ── Lüftung ──────────────────────────────────────────────────
  "F6-02-01-F2L14": { group:"Lüftung", label:"F2L14 – 2-Stufen-Lüftungsrelais (F6-02-01)", platform:"fan", needs_sender:true, teach_in_telegram:"30", sender_eep:"F6-02-01", eep_out:"F6-02-01", device_family:"F2L14", address_span:2, f2l14_mode:"exclusive", device_type:"F2L14", eltako:"F2L14" },

  // ── Zähler ────────────────────────────────────────────────────
  "A5-12-01": { group:"Zähler", label:"FWZ12, FWZ14, DSZ14 – Funk-/Wechselstromzähler kWh (A5-12-01)", platform:"sensor", eep_out:"A5-12-01", teach_in_telegram:"48-08-0D-80", device_type:"FWZ12", eltako:"FWZ12, FWZ14, DSZ14" },
  "A5-12-01-F3Z14D": { group:"Zähler", label:"F3Z14D – 3-Kanal-S0-Drehstromzähler (A5-12-01)", platform:"sensor", eep_out:"A5-12-01", teach_in_telegram:"48-08-0D-80", meter_tariffs:"[1]", device_type:"F3Z14D", eltako:"F3Z14D" },

  // ── Wetterstation ─────────────────────────────────────────────
  "A5-06-01-FAH": { group:"Wetterstation", label:"FAH – Helligkeitssensor 0…30.000 lx (A5-06-01)", platform:"sensor", eep_out:"A5-06-01", teach_in_telegram:"18-08-0D-80", device_classes:["illuminance"], default_dc:"illuminance", device_family:"FAH", device_type:"FAH", eltako:"FAH" },
  "A5-06-01-FHD60SB": { group:"Wetterstation", label:"FHD60SB – Funk-Helligkeitssensor (A5-06-01)", platform:"sensor", eep_out:"A5-06-01", teach_in_telegram:"18-08-0D-80", device_classes:["illuminance"], default_dc:"illuminance", device_family:"FHD60SB", device_type:"FHD60SB", eltako:"FHD60SB" },
  "A5-13-01": { group:"Wetterstation", label:"FWS61 – Wetterstation Wind + Regen + Temperatur (A5-13-01)", platform:"sensor", eep_out:"A5-13-01", teach_in_telegram:"4C-08-0D-80", device_type:"FWS61", eltako:"FWS61" },
  "A5-13-01-FWG14MS": { group:"Wetterstation", label:"FWG14MS – Wetterdaten-Gateway (A5-13-01)", platform:"sensor", eep_out:"A5-13-01", teach_in_telegram:"4C-08-0D-80", device_family:"FWG14MS", device_type:"FWG14MS", eltako:"FWG14MS" },

  // ── Licht / Dimmer ────────────────────────────────────────────
  "A5-38-08-FUD14": { group:"Licht / Dimmer", label:"FUD14 – Dimmaktor (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FUD14", eltako:"FUD14" },
  "A5-38-08-FDG14": { group:"Licht / Dimmer", label:"FDG14 – DALI-Gateway / Dimmaktor (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", dimming_speed:0, device_type:"FDG14", eltako:"FDG14" },
  "A5-38-08-FUD71": { group:"Licht / Dimmer", label:"FUD71 – Dimmaktor (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FUD71", eltako:"FUD71" },
  "A5-38-08-FD2G14": { group:"Licht / Dimmer", label:"FD2G14 – DALI-Gateway (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FD2G14", eltako:"FD2G14" },
  "A5-38-08-FUD61NP-230V": { group:"Licht / Dimmer", label:"FUD61NP-230V – Dimmaktor (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FUD61NP-230V", eltako:"FUD61NP-230V" },
  "A5-38-08-FUD61NPN-230V": { group:"Licht / Dimmer", label:"FUD61NPN-230V – Dimmer/Relais (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FUD61NPN-230V", eltako:"FUD61NPN-230V" },
  "A5-38-08-FD62NP-230V": { group:"Licht / Dimmer", label:"FD62NP-230V – Dimmer/Relais (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FD62NP-230V", eltako:"FD62NP-230V" },
  "A5-38-08-FD62NPN-230V": { group:"Licht / Dimmer", label:"FD62NPN-230V – Dimmer/Relais (A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"A5-38-08", device_type:"FD62NPN-230V", eltako:"FD62NPN-230V" },

  // ── Licht / RGBW ──────────────────────────────────────────────
  "07-3F-7F-FRGBW14": { group:"Licht / RGBW", label:"FRGBW14 – RGBW/Farbsteuerung freies Profil (07-3F-7F)", platform:"light", needs_sender:true, teach_in_telegram:"FF-F8-0D-87", sender_eep:"07-3F-7F", eep_out:"07-3F-7F", device_type:"FRGBW14", eltako:"FRGBW14", rgbw:true },
  "07-3F-7F-FRGBW71L": { group:"Licht / RGBW", label:"FRGBW71L – RGBW/Farbsteuerung freies Profil (07-3F-7F)", platform:"light", needs_sender:true, teach_in_telegram:"FF-F8-0D-87", sender_eep:"07-3F-7F", eep_out:"07-3F-7F", device_type:"FRGBW71L", eltako:"FRGBW71L", rgbw:true },

  // ── Licht / Relais ────────────────────────────────────────────
  "M5-38-08-FSR14-2X": { group:"Licht / Relais", label:"FSR14-2x – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR14-2x", eltako:"FSR14-2x" },
  "M5-38-08-FSR14-4X": { group:"Licht / Relais", label:"FSR14-4x – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR14-4x", eltako:"FSR14-4x" },
  "M5-38-08-F4SR14-LED": { group:"Licht / Relais", label:"F4SR14-LED – 4-Kanal Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"F4SR14-LED", eltako:"F4SR14-LED", channels:4 },
  "M5-38-08-FSR71-2X-230V": { group:"Licht / Relais", label:"FSR71-2x-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR71-2x-230V", eltako:"FSR71-2x-230V" },
  "M5-38-08-FSR71NP-2X-230V": { group:"Licht / Relais", label:"FSR71NP-2x-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR71NP-2x-230V", eltako:"FSR71NP-2x-230V" },
  "M5-38-08-FSR71NP-4X-230V": { group:"Licht / Relais", label:"FSR71NP-4x-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR71NP-4x-230V", eltako:"FSR71NP-4x-230V", device_family:"FSR71NP-4X-230V", channels:4 },
  "M5-38-08-FMS14": { group:"Licht / Relais", label:"FMS14 – 2-Kanal-Multifunktions-Stromstoßschalter (M5-38-08 / A5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FMS14", eltako:"FMS14", device_family:"FMS14", channels:2 },
  "M5-38-08-FMZ14": { group:"Licht / Relais", label:"FMZ14 – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"F6-02-01", eep_out:"M5-38-08", device_type:"FMZ14", eltako:"FMZ14" },
  "M5-38-08-FSR61-230V": { group:"Licht / Relais", label:"FSR61-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR61-230V", eltako:"FSR61-230V" },
  "M5-38-08-FSR61NP-230V": { group:"Licht / Relais", label:"FSR61NP-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR61NP-230V", eltako:"FSR61NP-230V" },
  "M5-38-08-FSR61-8-24VUC": { group:"Licht / Relais", label:"FSR61/8-24V UC – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR61/8-24VUC", eltako:"FSR61/8-24V UC" },
  "M5-38-08-FSR61G-230V": { group:"Licht / Relais", label:"FSR61G-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR61G-230V", eltako:"FSR61G-230V" },
  "M5-38-08-FSR61LN-230V": { group:"Licht / Relais", label:"FSR61LN-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FSR61LN-230V", eltako:"FSR61LN-230V" },
  "M5-38-08-FLC61NP-230V": { group:"Licht / Relais", label:"FLC61NP-230V – Relais/Lichtaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FLC61NP-230V", eltako:"FLC61NP-230V" },
  "M5-38-08-FR62-230V": { group:"Licht / Relais", label:"FR62-230V – Relais/Steckdosenaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FR62-230V", eltako:"FR62-230V" },
  "M5-38-08-FR62NP-230V": { group:"Licht / Relais", label:"FR62NP-230V – Relais/Steckdosenaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FR62NP-230V", eltako:"FR62NP-230V" },
  "M5-38-08-FL62-230V": { group:"Licht / Relais", label:"FL62-230V – Relais/Steckdosenaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FL62-230V", eltako:"FL62-230V" },
  "M5-38-08-FL62NP-230V": { group:"Licht / Relais", label:"FL62NP-230V – Relais/Steckdosenaktor (M5-38-08)", platform:"light", needs_sender:true, teach_in_telegram:"E0-40-0D-80", sender_eep:"A5-38-08", eep_out:"M5-38-08", device_type:"FL62NP-230V", eltako:"FL62NP-230V" },

  // ── Jalousie / Rollladen ──────────────────────────────────────
  "G5-3F-7F-FSB14": { group:"Jalousie / Rollladen", label:"FSB14, FSB14/12-24V DC – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FSB14", eltako:"FSB14, FSB14/12-24V DC" },
  "G5-3F-7F-FSB61-230V": { group:"Jalousie / Rollladen", label:"FSB61-230V – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FSB61-230V", eltako:"FSB61-230V" },
  "G5-3F-7F-FSB71-230V": { group:"Jalousie / Rollladen", label:"FSB71-230V – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FSB71-230V", eltako:"FSB71-230V" },
  "G5-3F-7F-FSB61NP-230V": { group:"Jalousie / Rollladen", label:"FSB61NP-230V – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FSB61NP-230V", eltako:"FSB61NP-230V" },
  "G5-3F-7F-FJ62-12-36VDC": { group:"Jalousie / Rollladen", label:"FJ62/12-36V DC – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FJ62/12-36VDC", eltako:"FJ62/12-36V DC" },
  "G5-3F-7F-FJ62NP-230V": { group:"Jalousie / Rollladen", label:"FJ62NP-230V – Jalousie / Rollladen (G5-3F-7F)", platform:"cover", needs_sender:true, teach_in_telegram:"FF-F8-0D-80", sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", device_classes:["shutter","blind","awning","curtain"], default_dc:"shutter", device_type:"FJ62NP-230V", eltako:"FJ62NP-230V" },

  // ── Funk-Modul ────────────────────────────────────────────────
  "F6-02-01-FSM60B-BA1": { group:"Funk-Modul", label:"FSM60B Betriebsart 1 (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"FSM60B", device_family:"FSM60B", operating_mode:1, eltako:"FSM60B Betriebsart 1" },
  "F6-02-01-FSM60B-BA2": { group:"Funk-Modul", label:"FSM60B Betriebsart 2 (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"FSM60B", device_family:"FSM60B", operating_mode:2, eltako:"FSM60B Betriebsart 2" },
  "A5-30-03-FSM60B-BA3": { group:"Funk-Modul", label:"FSM60B Betriebsart 3 (A5-30-03)", platform:"binary_sensor", eep_out:"A5-30-03", device_classes:["moisture"], default_dc:"moisture", device_type:"FSM60B", device_family:"FSM60B", operating_mode:3, eltako:"FSM60B Betriebsart 3" },
  "A5-30-01-FSM60B-BA4": { group:"Funk-Modul", label:"FSM60B Betriebsart 4 (A5-30-01)", platform:"switch", eep_out:"A5-30-01", device_type:"FSM60B", device_family:"FSM60B", operating_mode:4, eltako:"FSM60B Betriebsart 4" },

  // ── F4USM61B Universal-Sendemodul ────────────────────────────
  "F6-02-01-F4USM61B-M1": { group:"Funk-Modul", label:"F4USM61B – Modus 1: 4-fach-Taster (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"F4USM61B", eltako:"F4USM61B Modus 1", device_family:"F4USM61B", operating_mode:1, battery_status:true, battery_eep:"A5-07-01", id_count:1, channels:1, invert:false },
  "A5-38-08-F4USM61B-M2": { group:"Funk-Modul", label:"F4USM61B – Modus 2: 2 × EIN/AUS (A5-38-08)", platform:"binary_sensor", eep_out:"A5-38-08", device_type:"F4USM61B", eltako:"F4USM61B Modus 2", device_family:"F4USM61B", operating_mode:2, battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
  "A5-08-01-F4USM61B-M3": { group:"Funk-Modul", label:"F4USM61B – Modus 3: 2 × Bewegung (A5-08-01)", platform:"sensor", eep_out:"A5-08-01", device_type:"F4USM61B", eltako:"F4USM61B Modus 3", device_family:"F4USM61B", operating_mode:3, id_count:2, channels:2, invert:false },
  "D5-00-01-F4USM61B-M4": { group:"Funk-Modul", label:"F4USM61B – Modus 4: 2 × Fenster-/Türkontakt (D5-00-01)", platform:"binary_sensor", eep_out:"D5-00-01", device_classes:["window","door","opening"], default_dc:"window", device_type:"F4USM61B", eltako:"F4USM61B Modus 4", device_family:"F4USM61B", operating_mode:4, battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
  "F6-02-01-F4USM61B-M5": { group:"Funk-Modul", label:"F4USM61B – Modus 5: 2 × 2-fach-Taster (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", device_type:"F4USM61B", eltako:"F4USM61B Modus 5", device_family:"F4USM61B", operating_mode:5, battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
  "A5-08-01-F4USM61B-M6": { group:"Funk-Modul", label:"F4USM61B – Modus 6: Bewegung invertiert (A5-08-01)", platform:"sensor", eep_out:"A5-08-01", device_type:"F4USM61B", eltako:"F4USM61B Modus 6", device_family:"F4USM61B", operating_mode:6, id_count:2, channels:2, invert:true },
  "D5-00-01-F4USM61B-M7": { group:"Funk-Modul", label:"F4USM61B – Modus 7: Fenster-/Türkontakt invertiert (D5-00-01)", platform:"binary_sensor", eep_out:"D5-00-01", device_classes:["window","door","opening"], default_dc:"window", device_type:"F4USM61B", eltako:"F4USM61B Modus 7", device_family:"F4USM61B", operating_mode:7, battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:true },
  "A5-07-01-F4USM61B-M8": { group:"Funk-Modul", label:"F4USM61B – Modus 8: 2 × Bewegungsmelder (A5-07-01)", platform:"binary_sensor", eep_out:"A5-07-01", device_classes:["motion","occupancy"], default_dc:"motion", device_type:"F4USM61B", eltako:"F4USM61B Modus 8", device_family:"F4USM61B", operating_mode:8, id_count:2, channels:2, invert:false },
};

// The selected FSM60B EEP profile fixes the physical operating mode.
// This also recovers the mode from older user databases without metadata.
const FSM60B_MODE_PROFILES = {
  1: "F6-02-01-FSM60B-BA1",
  2: "F6-02-01-FSM60B-BA2",
  3: "A5-30-03-FSM60B-BA3",
  4: "A5-30-01-FSM60B-BA4",
};
function fsm60bModeForDevice(device) {
  const key = String(device?.profile_key || device?.eep || "").toUpperCase();
  for (const [mode, profileKey] of Object.entries(FSM60B_MODE_PROFILES)) {
    if (key === profileKey) return Number(mode);
  }
  return 0;
}

const DEVICE_DB_STORAGE_KEY = "eedtoy.customDeviceDatabase.v1";
const DEVICE_DB_DELETED_KEYS = "__deleted_keys";
const DEVICE_DB_MODE_KEY = "__eedtoy_database_mode";
const DEVICE_DB_SCHEMA_KEY = "__eedtoy_database_schema";
const DEVICE_DB_SCHEMA_VERSION = 63;
const DEVICE_DB_MODE_AUTHORITATIVE = "authoritative";
const PROFILE_KEY_ALIASES = {
  "07-37-F7-FRGBW14": "07-3F-7F-FRGBW14",
  "07-3F-F7-FRGBW14": "07-3F-7F-FRGBW14",
  "07-37-F7-FRGBW71L": "07-3F-7F-FRGBW71L",
  "07-3F-F7-FRGBW71L": "07-3F-7F-FRGBW71L",
  "A5-10-12-FUTH55ED-HYGROSTAT": "A5-10-12-FUTH55-HYGROSTAT",
  "A5-10-12-FUTH65D-HYGROSTAT": "A5-10-12-FUTH55-HYGROSTAT",
  "F6-02-01-FAE14LPR": "A5-10-06-FAE14LPR",
};

function deviceDatabaseEntriesOnly(database) {
  const source = database && typeof database === "object" && !Array.isArray(database) ? database : {};
  return Object.fromEntries(Object.entries(source).filter(([key]) => ![DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)));
}

function withTechnicalDeviceTypes(database) {
  // Schema 58: add explicit technical types to older known profiles without replacing user edits,
  // restoring deleted profiles, or interpreting any device's display name.
  return Object.fromEntries(Object.entries(database).map(([key, profile]) => {
    const defaultKey = PROFILE_KEY_ALIASES[key] || key;
    const defaultType = DEFAULT_EEP_DB[defaultKey]?.device_type;
    return [key, defaultType && profile && typeof profile === "object" && !String(profile.device_type || "").trim()
      ? { ...profile, device_type: defaultType }
      : profile];
  }));
}

function mergeDeviceDatabase(defaults, custom) {
  const stored = custom && typeof custom === "object" && !Array.isArray(custom) ? { ...custom } : {};

  // Once the user has saved the editor, the saved database is the complete and
  // authoritative database. Defaults are no longer merged at startup. This is
  // what makes additions, edits, key renames and deletions survive restarts.
  if (stored[DEVICE_DB_MODE_KEY] === DEVICE_DB_MODE_AUTHORITATIVE) {
    return withTechnicalDeviceTypes(deviceDatabaseEntriesOnly(stored));
  }

  // Compatibility for databases created by older EEDTOY versions. Those files
  // were sparse overlays and therefore still need the former merge once. The
  // next explicit Save converts them to authoritative format.
  const deletedKeys = Array.isArray(stored[DEVICE_DB_DELETED_KEYS]) ? stored[DEVICE_DB_DELETED_KEYS] : [];
  const legacyEntries = deviceDatabaseEntriesOnly(stored);
  const merged = { ...defaults, ...legacyEntries };
  for (const key of deletedKeys) delete merged[String(key || "").toUpperCase()];
  return withTechnicalDeviceTypes(merged);
}
function migrateCustomDeviceDatabase(input) {
  const database = input && typeof input === "object" && !Array.isArray(input) ? { ...input } : {};

  // One-time schema migration for FIX44: the FTFSB profiles were missing from
  // the built-in database in FIX43. Add them once to existing authoritative
  // databases, then record the schema so a later deliberate deletion stays deleted.
  const schemaVersion = Number(database[DEVICE_DB_SCHEMA_KEY] || 0);
  // The retired stock profile must not reappear from older database overlays.
  delete database["A5-20-04-FKS-B"];
  // Schema 59: only repair the former shared built-in weather name. Keep
  // custom labels, profile settings and deleted entries as the user saved them.
  if (schemaVersion < 59) {
    const weather = database["A5-13-01"];
    if (weather && typeof weather === "object" && !Array.isArray(weather)) {
      const updated = { ...weather };
      if (updated.label === "FWS61, FWG14MS – Wetterstation Wind + Regen + Temperatur (A5-13-01)") {
        updated.label = DEFAULT_EEP_DB["A5-13-01"].label;
      }
      if (updated.eltako === "FWS61, FWG14MS") {
        updated.eltako = DEFAULT_EEP_DB["A5-13-01"].eltako;
      }
      database["A5-13-01"] = updated;
    }
  }
  if (database[DEVICE_DB_MODE_KEY] === DEVICE_DB_MODE_AUTHORITATIVE) {
    if (schemaVersion < DEVICE_DB_SCHEMA_VERSION) {
      // Databases already at schema 58 have completed these earlier upgrades.
      if (schemaVersion < 58) {
        for (const key of ["A5-04-02-FTFSB", "A5-04-03-FTFSB"]) {
          if (!database[key]) database[key] = { ...DEFAULT_EEP_DB[key] };
        }
        // FIX45: Older databases could store the FUTH55ED/FUTH65D model-specific
        // database key as the YAML EEP. Consolidate those aliases to the verified
        // profile and enforce the actual EnOcean EEP A5-10-12.
        for (const oldKey of ["A5-10-12-FUTH55ED-HYGROSTAT", "A5-10-12-FUTH65D-HYGROSTAT"]) {
          if (database[oldKey]) {
            database["A5-10-12-FUTH55-HYGROSTAT"] = {
              ...DEFAULT_EEP_DB["A5-10-12-FUTH55-HYGROSTAT"],
              ...database[oldKey],
              eep_out: "A5-10-12",
              futh55ed_mode: "hygrostat",
            };
            delete database[oldKey];
          }
        }
        if (database["A5-10-12-FUTH55-HYGROSTAT"]) {
          database["A5-10-12-FUTH55-HYGROSTAT"] = {
            ...database["A5-10-12-FUTH55-HYGROSTAT"],
            eep_out: "A5-10-12",
            futh55ed_mode: "hygrostat",
          };
        }

        // FIX46/FIX48: Teach-in telegrams are editable profile data. Populate
        // newly verified defaults once when upgrading an older authoritative
        // database. After schema 48 has been stored, later user edits (including
        // clearing a value) remain untouched.
        const fix48TeachInKeys = new Set([
          "D5-00-01", "F6-10-00-FFG7B", "A5-14-09-FFG7B",
          "A5-07-01", "A5-08-01-FBH-FBHT", "A5-30-03-FHMB",
          "A5-04-02-FLGTF", "A5-09-0C-FLGTF", "A5-09-04-FCO2TF65",
          "A5-12-01", "A5-12-01-F3Z14D", "A5-13-01",
        ]);
        for (const [key, defaultProfile] of Object.entries(DEFAULT_EEP_DB)) {
          const defaultTeachIn = String(defaultProfile?.teach_in_telegram || "").trim();
          if (!defaultTeachIn) continue;
          if (!database[key] && fix48TeachInKeys.has(key)) {
            database[key] = { ...defaultProfile };
            continue;
          }
          if (!database[key]) continue;
          const currentTeachIn = String(database[key]?.teach_in_telegram || "").trim();
          if (!Object.prototype.hasOwnProperty.call(database[key], "teach_in_telegram") ||
              (schemaVersion < 48 && fix48TeachInKeys.has(key) && !currentTeachIn)) {
            database[key] = { ...database[key], teach_in_telegram: defaultTeachIn };
          }
        }
        // FIX63: FAE14LPR is a two-channel climate actuator and uses the same
        // A5-10-06 controller programming path as FAE14SSR. Migrate the former
        // F6-02-01 sensor-only profile once so existing authoritative databases
        // receive the corrected profile without requiring a database reset.
        if (schemaVersion < 51) {
          const oldFae = database["F6-02-01-FAE14LPR"];
          database["A5-10-06-FAE14LPR"] = {
            ...DEFAULT_EEP_DB["A5-10-06-FAE14LPR"],
            ...(oldFae || database["A5-10-06-FAE14LPR"] || {}),
            platform: "climate",
            eep_out: "A5-10-06",
            needs_sender: true,
            sender_eep: "A5-10-06",
            device_family: "FAE14LPR",
            bidirectional: true,
          };
          delete database["F6-02-01-FAE14LPR"];
        }

        // v1.0.97: Add FMS14 once to authoritative databases saved by v1.0.96.
        // After schema 52 is stored, later user edits or deletion remain intact.
        if (schemaVersion < 52 && !database["M5-38-08-FMS14"]) {
          database["M5-38-08-FMS14"] = { ...DEFAULT_EEP_DB["M5-38-08-FMS14"] };
        }
        if (schemaVersion < 53 && database["M5-38-08-FMS14"]) {
          const fms14Defaults = DEFAULT_EEP_DB["M5-38-08-FMS14"];
          database["M5-38-08-FMS14"] = {
            ...database["M5-38-08-FMS14"],
            label: fms14Defaults.label,
            teach_in_telegram: fms14Defaults.teach_in_telegram,
            sender_eep: fms14Defaults.sender_eep,
          };
        }

        // v1.0.99: Add FAH illuminance and FRW-ws smoke/battery
        // profiles once. Later edits or intentional deletions remain untouched.
        if (schemaVersion < 55) {
          for (const key of ["A5-06-01-FAH", "F6-02-01-FRW-WS"]) {
            if (!database[key]) database[key] = { ...DEFAULT_EEP_DB[key] };
          }
        }

        // F2L14 is represented by one HA fan entity while retaining both
        // consecutive Series-14 feedback addresses for its two relay stages.
        if (schemaVersion < 56 && !database["F6-02-01-F2L14"]) {
          database["F6-02-01-F2L14"] = { ...DEFAULT_EEP_DB["F6-02-01-F2L14"] };
        }

        // FWG14MS transmits weather data from one of two device-position ID
        // ranges. Its PCT14 bus address is metadata and must not be exported as
        // the EnOcean receive ID. Keep FWS61 on the generic A5-13-01 profile.
        if (schemaVersion < 57 && !database["A5-13-01-FWG14MS"]) {
          database["A5-13-01-FWG14MS"] = { ...DEFAULT_EEP_DB["A5-13-01-FWG14MS"] };
        }

        // FIX50: The documented first-ID offset was a manual typo. F4USM61B
        // channel 1 always starts at the original learned ID; remove the obsolete
        // field from every persisted F4USM61B profile.
        for (const [key, profile] of Object.entries(database)) {
          if (String(profile?.device_family || "").toUpperCase() !== "F4USM61B") continue;
          if (Object.prototype.hasOwnProperty.call(profile, "id_offset_start")) {
            const cleaned = { ...profile };
            delete cleaned.id_offset_start;
            database[key] = cleaned;
          }
        }
      }
      // Add FHD60SB once to existing authoritative databases. Later deliberate
      // edits or deletion remain untouched after schema 60 has been saved.
      if (schemaVersion < 60 && !database["A5-06-01-FHD60SB"]) {
        database["A5-06-01-FHD60SB"] = { ...DEFAULT_EEP_DB["A5-06-01-FHD60SB"] };
      }
      if (schemaVersion < 61 && !database["F6-05-01-FWS81"]) {
        database["F6-05-01-FWS81"] = { ...DEFAULT_EEP_DB["F6-05-01-FWS81"] };
      }
      // Schema 62: FHK61 family. Users with an authoritative saved device
      // database will not see new DEFAULT_EEP_DB entries without an explicit
      // one-time migration. Preserve existing edits; later user deletions must
      // remain deleted once schema 62 has been stored.
      if (schemaVersion < 62) {
        for (const key of [
          "A5-10-06-FHK61-230V",
          "A5-10-06-FHK61U-230V",
          "A5-10-06-FHK61SSR-230V",
          "A5-38-08-FHK61SSR-PWM",
        ]) {
          if (!database[key]) database[key] = { ...DEFAULT_EEP_DB[key] };
        }
      }
      // Schema 63: Retire FKS-B from the built-in device selection.
      // Preserve unrelated user-defined A5-20-04 profiles.
      delete database["A5-20-04-FKS-B"];
      database[DEVICE_DB_SCHEMA_KEY] = DEVICE_DB_SCHEMA_VERSION;
    }
    return withTechnicalDeviceTypes(database);
  }
  const oldFrwb = database["A5-30-01"];
  if (oldFrwb && String(oldFrwb.eltako || oldFrwb.label || "").toUpperCase().includes("FRWB")) {
    delete database["A5-30-01"];
  }
  const oldShared = database["A5-30-03"];
  if (oldShared) {
    const text = String(oldShared.eltako || oldShared.label || "").toUpperCase();
    if (text.includes("FHMB")) database["A5-30-03-FHMB"] = { ...oldShared, eep_out: "A5-30-03" };
    else if (text.includes("FRWB")) database["A5-30-03-FRWB"] = { ...oldShared, eep_out: "A5-30-03" };
    delete database["A5-30-03"];
  }

  // FIX42: Migrate legacy/mistyped RGBW free-profile keys to 07-3F-7F.
  for (const [oldKey, newKey] of Object.entries(PROFILE_KEY_ALIASES)) {
    if (database[oldKey]) {
      database[newKey] = { ...database[oldKey], eep_out:"07-3F-7F", sender_eep:"07-3F-7F" };
      delete database[oldKey];
    }
  }

  // FIX30: Older device databases contained several obsolete FUTH55/FUTH55ED/
  // FUTH65D operating modes. Keep exactly the two verified profiles and remove
  // stale duplicates during startup/import, otherwise old persisted entries
  // reappear even though the built-in database was corrected.
  const allowedFuthKeys = new Set(["A5-10-06-FUTH55", "A5-10-12-FUTH55-HYGROSTAT"]);
  for (const [key, entry] of Object.entries(database)) {
    if ([DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)) continue;
    const text = `${key} ${entry?.label || ""} ${entry?.eltako || ""}`.toUpperCase();
    if (text.includes("FUTH") && !allowedFuthKeys.has(key)) delete database[key];
  }

  // FIX36: FTS14EM UT/RT are authoritative built-in profiles. Remove stale
  // persisted variants so older databases cannot hide or rename these entries.
  for (const key of Object.keys(database)) {
    if ([DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)) continue;
    const entry = database[key] || {};
    const text = `${key} ${entry.label || ""} ${entry.eltako || ""}`.toUpperCase();
    if (text.includes("FTS14EM")) delete database[key];
  }
  return withTechnicalDeviceTypes(database);
}
function loadCustomDeviceDatabase() {
  try {
    const raw = window.localStorage.getItem(DEVICE_DB_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return migrateCustomDeviceDatabase(parsed);
  } catch (_) { return {}; }
}
let EEP_DB = mergeDeviceDatabase(DEFAULT_EEP_DB, loadCustomDeviceDatabase());


const PC = { binary_sensor:"#22c55e", sensor:"#0ea5e9", light:"#f59e0b", switch:"#a78bfa", cover:"#fb923c", climate:"#f43f5e", number:"#a78bfa" };
const PI = { binary_sensor:"🔔", sensor:"📊", light:"💡", switch:"🔌", cover:"🪟", climate:"🌡️", number:"🎚️" };

const GENERIC_EEP_PROFILES = {
  "A5-38-08": { platform:"light", needs_sender:true, sender_eep:"A5-38-08", eep_out:"A5-38-08" },
  "M5-38-08": { platform:"light", needs_sender:true, sender_eep:"A5-38-08", eep_out:"M5-38-08" },
  "G5-3F-7F": { platform:"cover", needs_sender:true, sender_eep:"H5-3F-7F", eep_out:"G5-3F-7F", default_dc:"shutter" },
  "A5-10-06": { platform:"climate", needs_sender:true, sender_eep:"A5-10-06", eep_out:"A5-10-06" },
  "A5-12-01": { platform:"sensor", needs_sender:false, eep_out:"A5-12-01" },
  "A5-09-0C": { platform:"sensor", needs_sender:false, eep_out:"A5-09-0C" },
  "A5-09-04": { platform:"sensor", needs_sender:false, eep_out:"A5-09-04" },
  "A5-04-02": { platform:"sensor", needs_sender:false, eep_out:"A5-04-02" },
  "A5-07-01": { platform:"binary_sensor", needs_sender:false, eep_out:"A5-07-01", default_dc:"motion" },
  "A5-08-01": { platform:"sensor", needs_sender:false, eep_out:"A5-08-01" },
  "A5-20-01": { platform:"climate", needs_sender:true, sender_eep:"A5-20-01", eep_out:"A5-20-01" },
  "A5-20-04": { platform:"climate", needs_sender:true, sender_eep:"A5-20-04", eep_out:"A5-20-04", min_target_temperature:10, max_target_temperature:30 },
  "A5-14-09": { platform:"sensor", needs_sender:false, eep_out:"A5-14-09", ffg7b_three_state:true },
  "07-3F-7F": { platform:"light", needs_sender:true, sender_eep:"07-3F-7F", eep_out:"07-3F-7F" },
  "07-37-F7": { platform:"light", needs_sender:true, sender_eep:"07-3F-7F", eep_out:"07-3F-7F" },
  "07-3F-F7": { platform:"light", needs_sender:true, sender_eep:"07-3F-7F", eep_out:"07-3F-7F" },
};

function profileFor(eep) {
  const key = String(eep || "").toUpperCase();
  const resolvedKey = PROFILE_KEY_ALIASES[key] || key;
  return EEP_DB[resolvedKey] || GENERIC_EEP_PROFILES[resolvedKey] || {};
}

// The YAML entity domain is a per-device presentation choice, not an actuator
// operating mode. Hardware learning telegrams and sender IDs remain unchanged.
// RGBW actuators have color-specific semantics and are intentionally excluded.
function supportsLightSwitchSelection(profile) {
  const p = profile || {};
  const outgoingEep = String(p.eep_out || "").toUpperCase();
  // All true dimmers remain HA lights. In particular, FUD14/FUD61/FUD71
  // and FD62NP/FD62NPN must not be exposed as simple on/off switches.
  // The database groups DALI dimmers (FDG14, FD2G14) in the same category.
  // This also ignores a stale "switch" override from a prior test project.
  const isDimmer = String(p.group || "").trim() === "Licht / Dimmer";
  return Boolean(p.needs_sender) &&
    ["light", "switch"].includes(String(p.platform || "").toLowerCase()) &&
    ["A5-38-08", "M5-38-08"].includes(outgoingEep) &&
    !isDimmer &&
    !p.rgbw;
}

function effectivePlatformForDevice(device, deviceProfile = profileFor(device?.eep)) {
  const defaultPlatform = String(deviceProfile.platform || device?.platform || "sensor").toLowerCase();
  const requestedPlatform = String(device?.platform_override || "").toLowerCase();
  return supportsLightSwitchSelection(deviceProfile) &&
    ["light", "switch"].includes(requestedPlatform)
    ? requestedPlatform
    : defaultPlatform;
}

function idLearningFilterForProfile(profileKey) {
  const profile = profileFor(profileKey);
  const eep = String(profile.eep_out || profileKey || "").toUpperCase();
  const key = String(profileKey || "").toUpperCase();
  const resolvedKey = PROFILE_KEY_ALIASES[key] || key;
  const family = String(profile.device_family || "").toUpperCase();
  // Wired inputs/weather gateways and bus meters need their real bus IDs.
  if (["FTS14EM", "FWG14MS", "F3Z14D"].includes(family) ||
      ["F6-02-01-FTS14EM-UT", "F6-02-01-FTS14EM-RT", "A5-13-01-FWG14MS", "A5-12-01-F3Z14D"].includes(resolvedKey)) return "";
  // FUTH room controllers are radio sensors even in their bidirectional mode.
  // Actuator learning otherwise keeps its existing behavior.
  if (profile.needs_sender && !profile.futh55ed_mode) return "";
  return { F6:"radio-rps", D5:"radio-1bs", A5:"radio-4bs", D2:"radio-vld" }[eep.split("-")[0]] || "";
}

function normalizeProfileSearchText(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/Ä/g, "AE")
    .replace(/Ö/g, "OE")
    .replace(/Ü/g, "UE")
    .replace(/ß/g, "SS")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

// FTR device model and FHK/TF61 operating mode are two independent choices.
const FTR_ROOM_CONTROLLER_MODELS = Object.freeze([
  "FTR65DSB", "FTR55DSB", "FTR55EHB", "FTR55ESB",
  "FTR65HB", "FTRF65HB", "FTR55HB", "FTR65SB",
  "FTRF65SB", "FTR55SB",
]);
const FTR_ROOM_CONTROLLER_PROFILE_KEYS = Object.freeze([
  "A5-10-06-FTR-FHK", "A5-38-08-FTR-TF61",
]);

function isFtrRoomControllerDevice(device) {
  const key = String(device?.profile_key || device?.eep || "").toUpperCase();
  return FTR_ROOM_CONTROLLER_PROFILE_KEYS.includes(key) ||
    FTR_ROOM_CONTROLLER_PROFILE_KEYS.includes(String(device?.eep || "").toUpperCase());
}

function recognizedFtrModel(value) {
  const model = String(value || "").trim().toUpperCase();
  return FTR_ROOM_CONTROLLER_MODELS.includes(model) ? model : "";
}

function ftrModelFromName(value) {
  const upper = String(value || "").toUpperCase();
  return FTR_ROOM_CONTROLLER_MODELS.find(model =>
    new RegExp(`(^|[^A-Z0-9])${model}(?![A-Z0-9])`).test(upper)
  ) || "";
}

function ftrModelForDevice(device) {
  // New projects explicitly save ftr_model. For old projects, FTR65DSB was
  // incorrectly exported for *all* FTRs; recover the actual variant from
  // a clearly labelled name, but never override a newly selected model.
  const selected = recognizedFtrModel(device?.ftr_model);
  if (selected) return selected;
  const savedType = recognizedFtrModel(device?.device_type);
  const nameModel = ftrModelFromName(device?.name);
  if (nameModel && (!savedType || savedType === "FTR65DSB")) return nameModel;
  return savedType || nameModel || "FTR65DSB";
}

function resolveProfileKeyForDevice(device) {
  if (!device || typeof device !== "object") return "";

  const storedProfileKey = String(device.profile_key || "").toUpperCase();
  const aliasedProfileKey = PROFILE_KEY_ALIASES[storedProfileKey] || storedProfileKey;
  if (EEP_DB[aliasedProfileKey]) return aliasedProfileKey;

  const storedEep = String(device.eep || "");
  if (EEP_DB[storedEep]) return storedEep;

  const descriptor = normalizeProfileSearchText([
    device.device_type,
    device.model,
    device.eltako,
    device.device_family,
  ].filter(Boolean).join(" "));
  const storedPlatform = String(device.platform || "").toLowerCase();
  const storedSenderEep = String(device.sender_eep || "").toUpperCase();

  const candidates = Object.entries(EEP_DB).filter(([key, profile]) => {
    const outputEep = String(profile.eep_out || key).toUpperCase();
    return outputEep === storedEep.toUpperCase();
  });

  let bestKey = "";
  let bestScore = -1;
  for (const [key, profile] of candidates) {
    let score = 0;
    const profilePlatform = String(profile.platform || "").toLowerCase();
    const profileSenderEep = String(profile.sender_eep || "").toUpperCase();
    const profileFamily = normalizeProfileSearchText(profile.device_family);
    const profileNames = [profile.device_type, profile.eltako, profile.label]
      .filter(Boolean)
      .flatMap(value => String(value).split(/[,/]/))
      .map(normalizeProfileSearchText)
      .filter(value => value.length >= 3);

    if (storedPlatform && profilePlatform === storedPlatform) score += 20;
    if (storedSenderEep && profileSenderEep === storedSenderEep) score += 15;
    if (profileFamily && descriptor.includes(profileFamily)) score += 80;
    for (const name of profileNames) {
      if (descriptor === name) score += 160;
      else if (descriptor.includes(name)) score += 100;
      else if (name.includes(descriptor) && descriptor.length >= 4) score += 60;
    }
    // Prefer a device-specific database entry over a generic EEP fallback.
    if (key !== storedEep) score += 5;

    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  // A unique EEP candidate is safe even for older projects without model data.
  if (candidates.length === 1) return candidates[0][0];
  // For ambiguous EEPs require an identifying model/name match. Never silently
  // fall back to the first select option (F2T55).
  return bestScore >= 60 ? bestKey : "";
}

function normalizeLoadedDeviceProfile(device) {
  let normalized = { ...emptyForm, ...(device || {}) };
  const technicalType = String(normalized.device_type || "").trim().toUpperCase();
  const legacyFwg14ms = technicalType ? technicalType === "FWG14MS"
    : [normalized.model, normalized.eltako].some(value => String(value || "").trim().toUpperCase() === "FWG14MS");
  if (legacyFwg14ms && String(normalized.eep || "").toUpperCase() === "A5-13-01") {
    const oldId = normalizeId(normalized.dev_id);
    const legacyBusAddress = oldId && isPct14ImportedDevice(normalized)
      && /^00-00-00-[0-9A-F]{2}$/.test(oldId)
      && normalized.fwg14ms_id_range !== "manual";
    const receiveId = legacyBusAddress
      ? fwg14msBaseIdForRange(normalized.fwg14ms_id_range || "1")
      : (oldId || normalized.dev_id || fwg14msBaseIdForRange(normalized.fwg14ms_id_range || "1"));
    normalized = {
      ...normalized,
      eep: "A5-13-01-FWG14MS",
      profile_key: "A5-13-01-FWG14MS",
      device_family: "FWG14MS",
      bus_address: normalizeId(normalized.bus_address) || (legacyBusAddress ? oldId : ""),
      fwg14ms_id_range: fwg14msRangeForReceiveId(receiveId),
      dev_id: receiveId,
    };
  }
  const profileKey = resolveProfileKeyForDevice(normalized);
  let result = profileKey ? { ...normalized, eep: profileKey, profile_key: profileKey } : normalized;
  if (profileKey === "A5-13-01-FWG14MS") {
    const receiveId = normalizeId(result.dev_id);
    const range = receiveId
      ? fwg14msRangeForReceiveId(receiveId)
      : String(result.fwg14ms_id_range || "1");
    // Previously saved manual radio IDs always take priority over a range
    // selection, even if an old project still lists position 1 or 2.
    result = {
      ...result,
      fwg14ms_id_range: range,
      dev_id: result.dev_id || fwg14msBaseIdForRange(range),
    };
  }
  return isFtrRoomControllerDevice(result)
    ? { ...result, ftr_model: ftrModelForDevice(result) }
    : result;
}

// Apply the current device-database profile before editing or YAML export.
// Project-specific values (IDs, custom name, room, channel, timings, sender ID)
// remain untouched; profile-controlled values always come from the current DB.
function applyCurrentDatabaseProfile(device) {
  const normalized = normalizeLoadedDeviceProfile(device);
  const profileKey = resolveProfileKeyForDevice(normalized);
  if (!profileKey) return normalized;
  const profile = EEP_DB[profileKey] || {};
  const instanceValues = {
    dev_id: normalized.dev_id,
    sender_id: normalized.sender_id,
    name: normalized.name,
    room: normalized.room,
    channel: normalized.channel,
    base_id: normalized.base_id,
    id_range: normalized.id_range,
    fwg14ms_id_range: normalized.fwg14ms_id_range,
    bus_address: normalized.bus_address,
    input_number: normalized.input_number,
    physical_unique_id: normalized.physical_unique_id,
    time_opens: normalized.time_opens,
    time_closes: normalized.time_closes,
    device_class: normalized.device_class,
    meter_tariffs: normalized.meter_tariffs,
    min_target_temperature: normalized.min_target_temperature,
    max_target_temperature: normalized.max_target_temperature,
    stage_1_id: normalized.stage_1_id,
    stage_2_id: normalized.stage_2_id,
    f2l14_mode: normalized.f2l14_mode,
    pwm_period_seconds: normalized.pwm_period_seconds,
    heating_control_mode: normalized.heating_control_mode,
    operating_mode_sender_id: normalized.operating_mode_sender_id,
    platform_override: normalized.platform_override,
    ftr_model: normalized.ftr_model,
  };
  return {
    ...normalized,
    ...profile,
    ...Object.fromEntries(Object.entries(instanceValues).filter(([, value]) => value !== undefined && value !== null && value !== "")),
    profile_key: profileKey,
    eep: profileKey,
    platform: effectivePlatformForDevice(normalized, profile),
    sender_eep: profile.sender_eep || "",
    device_family: profile.device_family || "",
    device_type: isFtrRoomControllerDevice(normalized)
      ? ftrModelForDevice(normalized)
      : profile.device_type || "",
    model: profile.eltako || normalized.model,
    eltako: profile.eltako || normalized.eltako,
  };
}

function deviceTypeForDevice(device) {
  const p = profileFor(device?.eep);
  return device?.device_type || device?.model || device?.eltako || p.device_type || "Gerät";
}

function exportDeviceTypeForDevice(device) {
  // FTR physical model selection is independent of FHK/TF61 runtime mode.
  // The two shared FTR profiles must NEVER force all sensors to FTR65DSB.
  if (isFtrRoomControllerDevice(device)) return ftrModelForDevice(device);
  // Other devices retain their stable database-controlled technical type.
  const key = String(device?.profile_key || device?.eep || "").toUpperCase();
  return String(EEP_DB[PROFILE_KEY_ALIASES[key] || key]?.device_type || "").trim();
}

function isRgbwDevice(device) {
  const p = profileFor(device?.eep);
  const typeText = `${deviceTypeForDevice(device)} ${device?.eep || ""}`.toUpperCase();
  return Boolean(p.rgbw || typeText.includes("FRGBW") || ["07-3F-7F","07-37-F7","07-3F-F7"].includes(String(device?.eep || "").toUpperCase()));
}

function orderedGatewayBlocks(gateway, extraGateways = []) {
  const gatewayOrder = { fam14: 1, "fam-usb": 2, fgw14usb: 3 };
  return [gateway, ...extraGateways]
    .filter(Boolean)
    .filter((gw, idx, arr) => arr.findIndex(x => x.type === gw.type && (x.base_id || "") === (gw.base_id || "")) === idx)
    .sort((a, b) => (gatewayOrder[a.type] || 99) - (gatewayOrder[b.type] || 99));
}

function gatewayKey(gw) {
  return `${gw?.type || ""}|${gw?.base_id || ""}`;
}

// One selected export/command route per device. Older projects without a
// selection use the first configured gateway, not every discovered gateway.
function exportGatewayForDevice(device, primaryKey) {
  if (Object.prototype.hasOwnProperty.call(device || {}, "export_gateway_key")) {
    return String(device.export_gateway_key || "");
  }
  return primaryKey || "";
}

function pct14BaseIdForDevice(device, fallback = "") {
  return device?.bus_base_id || fallback;
}

function gatewayCanExportDevice(device, gw, pct14BaseId = "") {
  if (!device || !gw) return false;
  const family = String(profileFor(device.eep).device_family || device.device_family || "").toUpperCase();
  if (family === "FTS14EM" && gw.type === "fam-usb") return false;
  if (!isPct14ImportedDevice(device) || gw.type === "fam-usb") return true;
  const busBase = normalizeId(device.bus_base_id || pct14BaseId);
  return !["fam14", "fgw14usb"].includes(gw.type) || !busBase || normalizeId(gw.base_id) === busBase;
}

// Keep an explicitly valid user choice. Only repair an incompatible
// *automatic primary* assignment (not an explicit "" / deselection) when a
// matching bus gateway becomes available. In particular FTS14EM has no
// FAM-USB export path and belongs by default to its own FAM14 bus.
function defaultExportGatewayForDevice(device, primaryGateway, availableGateways, pct14BaseId = "") {
  const primaryKey = gatewayKey(primaryGateway);
  if (gatewayCanExportDevice(device, primaryGateway, pct14BaseId)) return primaryKey;
  const match = orderedGatewayBlocks(primaryGateway, availableGateways).find(gw =>
    gatewayCanExportDevice(device, gw, pct14BaseId)
  );
  // Without any usable gateway keep the invalid primary assignment visible:
  // silently excluding the device would conceal an incomplete configuration.
  return match ? gatewayKey(match) : primaryKey;
}

function repairIncompatiblePrimaryAssignments(devices, primaryGateway, availableGateways, pct14BaseId = "") {
  const primaryKey = gatewayKey(primaryGateway);
  return (devices || []).map(device => {
    if (exportGatewayForDevice(device, primaryKey) !== primaryKey
        || gatewayCanExportDevice(device, primaryGateway, pct14BaseId)) return device;
    const selectedKey = defaultExportGatewayForDevice(
      device, primaryGateway, availableGateways, pct14BaseId
    );
    return selectedKey === primaryKey ? device
      : assignDeviceExportGateway(device, selectedKey, primaryKey, pct14BaseId);
  });
}

function senderIdForGatewayKey(device, key, pct14BaseId = "") {
  const separator = String(key || "").indexOf("|");
  if (separator <= 0) return "";
  const gw = { type:key.slice(0, separator), base_id:key.slice(separator + 1) };
  // Sender IDs, not gateway names, decide whether reprogramming is needed:
  // FAM14 and FGW14-USB can use the same virtual controller ID.
  return normalizeId(senderIdForGateway(device, gw, pct14BaseIdForDevice(device, pct14BaseId)));
}

function senderProgrammingIsPending(device, primaryKey, pct14BaseId = "") {
  if (!device || !profileFor(device.eep).needs_sender || !isPct14ImportedDevice(device)) return false;
  const selectedKey = exportGatewayForDevice(device, primaryKey);
  if (!selectedKey) return false;
  const knownSender = normalizeId(device.programmed_sender_id);
  // A change of heating reference changes the physical FG/function even
  // when the controller sender ID itself stays exactly the same.
  if (device.programmed_heating_control_mode &&
      String(device.programmed_heating_control_mode) !== String(device.heating_control_mode || "ha_external")) {
    return true;
  }
  if (isSeries14HeatingActuator(device) && normalizeId(device.programmed_operating_mode_sender_id)) {
    const separator = String(selectedKey || "").indexOf("|");
    const sourceGateway = separator > 0
      ? { type:selectedKey.slice(0, separator), base_id:selectedKey.slice(separator + 1) }
      : null;
    const requiredModeSender = operatingModeSenderForGateway(device, sourceGateway, pct14BaseIdForDevice(device, pct14BaseId));
    if (!requiredModeSender || requiredModeSender !== normalizeId(device.programmed_operating_mode_sender_id)) return true;
  }
  if (knownSender) {
    const requestedSender = senderIdForGatewayKey(device, selectedKey, pct14BaseId);
    return !requestedSender || requestedSender !== knownSender ||
      Boolean(device.actuator_settings_pending);
  }
  // Older project data may not have a recorded sender ID yet. Preserve the
  // outstanding warning until a previously clean route or a confirmed write
  // provides a trustworthy baseline.
  return Boolean(device.sender_programming_pending);
}

function assignDeviceExportGateway(device, selectedKey, primaryKey, pct14BaseId = "") {
  const priorKey = exportGatewayForDevice(device, primaryKey);
  if (priorKey === selectedKey) return device;
  const mustProgram = Boolean(profileFor(device.eep).needs_sender && isPct14ImportedDevice(device));
  if (!mustProgram) return { ...device, export_gateway_key:selectedKey, sender_programming_pending:false };
  let knownSender = normalizeId(device.programmed_sender_id);
  if (!knownSender && !device.sender_programming_pending && priorKey) {
    // A project which previously considered its selected gateway programmed
    // should return to that clean state if the user switches away and back
    // WITHOUT actually writing to the actuator. This is project evidence,
    // not a claim that hardware was read back just now.
    knownSender = senderIdForGatewayKey(device, priorKey, pct14BaseId);
  }
  const selectedSender = senderIdForGatewayKey(device, selectedKey, pct14BaseId);
  return {
    ...device,
    export_gateway_key: selectedKey,
    programmed_sender_id: knownSender,
    sender_programming_pending: Boolean(selectedKey) && Boolean(
      device.actuator_settings_pending ||
      !knownSender || !selectedSender || knownSender !== selectedSender ||
      (device.programmed_heating_control_mode &&
       String(device.programmed_heating_control_mode) !== String(device.heating_control_mode || "ha_external"))
    ),
  };
}

function pendingSenderDevices(devices, primaryKey, pct14BaseId = "") {
  return (devices || []).filter(device => senderProgrammingIsPending(device, primaryKey, pct14BaseId));
}


const FTS14EM_ID_RANGES = [
  { value: "1", label: "1", baseId: "00-00-10-01" },
  { value: "101", label: "101", baseId: "00-00-11-01" },
  { value: "201", label: "201", baseId: "00-00-12-01" },
  { value: "301", label: "301", baseId: "00-00-13-01" },
  { value: "401", label: "401", baseId: "00-00-14-01" },
];

const FWG14MS_ID_RANGES = [
  { value: "1", baseId: "00-00-18-00", endId: "00-00-18-0C" },
  { value: "2", baseId: "00-00-18-10", endId: "00-00-18-1C" },
];

function fwg14msBaseIdForRange(range) {
  return FWG14MS_ID_RANGES.find(item => item.value === String(range || "1"))?.baseId || "00-00-18-00";
}

// Positions 1/2 provide suggested default IDs, not an immutable receive ID.
// FTD14 retransmission can expose a different ID to a FAM-USB listener.
function fwg14msRangeForReceiveId(id) {
  return FWG14MS_ID_RANGES.find(item => item.baseId === normalizeId(id))?.value || "manual";
}
function fwg14msReceiveIdForNewProfile(device) {
  const receiveId = normalizeId(device?.dev_id);
  // A PCT14-local address is not a weather telegram sender ID.
  const isLegacyBusAddress = receiveId && isPct14ImportedDevice(device)
    && /^00-00-00-[0-9A-F]{2}$/.test(receiveId);
  return receiveId && !isLegacyBusAddress
    ? receiveId
    : fwg14msBaseIdForRange(device?.fwg14ms_id_range || "1");
}

function fts14emBaseIdForRange(range) {
  return FTS14EM_ID_RANGES.find(item => item.value === String(range || "1"))?.baseId || "00-00-10-01";
}

function fts14emRangeForBaseId(id) {
  const normalized = normalizeId(id);
  return FTS14EM_ID_RANGES.find(item => item.baseId === normalized)?.value || "";
}

function addFts14emInputOffset(id, offset) {
  const normalized = normalizeId(id);
  const match = normalized.match(/^00-00-(10|11|12|13|14)-01$/);
  if (!match) return "";
  const inputNumber = Number(offset || 0) + 1;
  if (inputNumber < 1 || inputNumber > 10) return "";
  return `00-00-${match[1]}-${String(inputNumber).padStart(2, "0")}`;
}

function addIdOffset(id, offset) {
  const clean = String(id || "").replace(/-/g, "");
  if (!/^[0-9a-fA-F]{8}$/.test(clean)) return "";
  const value = (parseInt(clean, 16) + Number(offset || 0)) >>> 0;
  return [24,16,8,0].map(shift => ((value >>> shift) & 0xff).toString(16).padStart(2, "0").toUpperCase()).join("-");
}

function exportEepForDevice(device) {
  const rawEep = String(device?.eep || "").toUpperCase();
  if (/^A5-10-12-FUTH(?:55|55ED|65D).*HYGROSTAT$/.test(rawEep)) return "A5-10-12";
  const profile = profileFor(rawEep);
  return profile.eep_out ?? rawEep.replace(/-SW$/, "");
}

function isFlgtfDevice(device) {
  const text = `${profileFor(device?.eep).device_type || ""} ${device?.device_type || ""} ${device?.model || ""} ${device?.eltako || ""}`.toUpperCase();
  return text.includes("FLGTF") || String(device?.eep || "").includes("FLGTF");
}

function flgtfBaseName(name, suffix) {
  const clean = String(name || "FLGTF").replace(/\s+(TVOC|LUFTGÜTE|LUFTGUETE|TEMPERATUR\s*\+?\s*FEUCHTE|TEMPERATUR|FEUCHTE)$/i, "").trim();
  return `${clean || "FLGTF"} ${suffix}`.trim();
}


function normalizeId(id) {
  const clean = String(id || "").trim().toUpperCase();
  return /^[0-9A-F]{2}(-[0-9A-F]{2}){3}$/.test(clean) ? clean : "";
}

function isFksSvDevice(device) {
  const profile = profileFor(device?.eep);
  return Boolean(profile.fks_sv_device || String(device?.device_type || device?.model || "").toUpperCase() === "FKS-SV");
}

function isFbhOperatingMode(device) {
  const eep = exportEepForDevice(device);
  return eep === "A5-07-01" || eep === "A5-08-01";
}

function isRoomControllerOperatingMode(device) {
  const profile = profileFor(device?.eep);
  return Boolean(profile.room_controller_mode || profile.futh55ed_mode);
}

function duplicateDeviceKey(device) {
  const id = [device?.bus_system_id || "", normalizeId(device?.dev_id)].filter(Boolean).join("|");
  const eep = exportEepForDevice(device);
  if (!id || !eep) return "";
  // A5-07-01 (TF mode) and A5-08-01 (FBH mode) are mutually exclusive
  // operating modes of the same FBH55ESB/FBHT55ESB transmitter. Exporting
  // both for one physical ID makes the integration lookup ambiguous.
  if (isFbhOperatingMode(device)) return `${id}|FBH-BETRIEBSART`;
  if (isRoomControllerOperatingMode(device)) return `${id}|RAUMREGLER-BETRIEBSART`;
  return `${id}|${eep}`;
}

function deduplicateExportDevices(devices) {
  const result = [];
  const indexByKey = new Map();
  let removed = 0;
  for (const device of devices || []) {
    const key = duplicateDeviceKey(device);
    if (!key) {
      result.push(device);
      continue;
    }
    if (indexByKey.has(key)) {
      // The last row is the deliberate user choice. This fixes cases where an
      // older generic "Fensterkontakt" row and a later FTKE row have the same
      // physical ID and EEP.
      result[indexByKey.get(key)] = device;
      removed += 1;
      continue;
    }
    indexByKey.set(key, result.length);
    result.push(device);
  }
  return { devices: result, removed };
}

function senderIdFromOffsetForGateway(gw, offset) {
  if (!Number.isInteger(offset) || offset < 1 || offset > 0x7F) return "";
  if (gw?.type === "fam14" || gw?.type === "fgw14usb") return busIdFromAddress(0xB000 + offset);
  if (gw?.base_id) return addToBaseId(gw.base_id, offset);
  return "";
}

function fksSenderIdForGateway(device, gw) {
  const offset = senderOffsetFromId(device?.sender_id);
  return senderIdFromOffsetForGateway(gw, offset) || normalizeId(device?.sender_id);
}

function usedControllerIdsForGateway(devices, gw, pct14BaseId = "", excludeDevice = null) {
  const used = new Set();
  for (const device of devices || []) {
    if (device === excludeDevice) continue;
    const physical = normalizeId(deviceIdForGateway(device, gw, pct14BaseId));
    if (physical) used.add(physical);
    const profile = profileFor(device?.eep);
    if (!profile.needs_sender || (isFksSvDevice(device) && device.sender_id_source !== "minisafe2")) continue;
    const sender = normalizeId(senderIdForGateway(device, gw, pct14BaseId));
    if (sender) used.add(sender);
  }
  return used;
}

function allocateFreeSenderId(gw, used) {
  for (let offset = 1; offset <= 0x7F; offset++) {
    const candidate = normalizeId(senderIdFromOffsetForGateway(gw, offset));
    if (candidate && !used.has(candidate)) return candidate;
  }
  return "";
}

function normalizeFksSenderAssignments(gateway, devices, pct14BaseId = "") {
  const deduped = deduplicateExportDevices(devices).devices;
  const used = usedControllerIdsForGateway(deduped, gateway, pct14BaseId);
  let changed = 0;
  const normalized = deduped.map(device => {
    if (!isFksSvDevice(device) || device.sender_id_source === "minisafe2") return device;
    let candidate = normalizeId(fksSenderIdForGateway(device, gateway));
    if (!candidate || used.has(candidate)) candidate = allocateFreeSenderId(gateway, used);
    if (!candidate) return device;
    used.add(candidate);
    if (normalizeId(device.sender_id) !== candidate || String(device.sender_eep || "").toUpperCase() !== "A5-20-01") changed += 1;
    return { ...device, sender_id: candidate, sender_eep: "A5-20-01" };
  });
  return { devices: normalized, changed };
}

function expandFlgtfExportDevices(devices) {
  const result = [];
  const has = (id, eepOut) => result.some(d => String(d.dev_id || "").toUpperCase() === String(id || "").toUpperCase() && exportEepForDevice(d) === eepOut);

  for (const device of devices || []) {
    if (!isFlgtfDevice(device)) {
      result.push(device);
      continue;
    }

    const eepOut = exportEepForDevice(device);
    const baseName = flgtfBaseName(device.name, "").trim() || "FLGTF";

    if (eepOut === "A5-09-0C") {
      const tvocDevice = {
        ...device,
        name: baseName,
        device_type: "FLGTF",
        model: "FLGTF",
        eltako: "FLGTF",
      };
      if (!has(tvocDevice.dev_id, "A5-09-0C")) result.push(tvocDevice);

      const tempHumidityId = addIdOffset(device.dev_id, 1);
      if (tempHumidityId && !has(tempHumidityId, "A5-04-02")) {
        result.push({
          ...device,
          dev_id: tempHumidityId,
          eep: "A5-04-02",
          name: baseName,
          platform: "sensor",
          device_type: "FLGTF",
          model: "FLGTF",
          eltako: "FLGTF",
          sender_id: "",
          sender_eep: "",
        });
      }
      continue;
    }

    // FLGTF temperature/humidity-only mode (A5-04-02) is also selectable.
    // Keep the physical name stable so Home Assistant groups it consistently.
    result.push({
      ...device,
      name: baseName,
      device_type: "FLGTF",
      model: "FLGTF",
      eltako: "FLGTF",
    });
  }

  return result;
}


function expandMultiIdExportDevices(devices) {
  const result = [];
  for (const device of devices || []) {
    const profile = profileFor(device?.eep);
    const family = String(profile.device_family || device?.device_family || "").toUpperCase();

    if (family === "FTS14EM") {
      const baseName = String(device.name || "FTS14EM").replace(/\s+E(?:ingang\s*)?\d+$/i, "").trim();
      const baseId = normalizeId(device.dev_id);
      const mode = String(device.operating_mode || profile.operating_mode || "UT").toUpperCase();
      for (let index = 0; index < 10; index += 1) {
        const id = addFts14emInputOffset(device.dev_id, index);
        if (!id) continue;
        result.push({
          ...device,
          dev_id: id,
          name: `${baseName} E${index + 1}`,
          device_type: "FTS14EM",
          model: "FTS14EM",
          eltako: "FTS14EM",
          device_family: "FTS14EM",
          operating_mode: mode,
          base_id: baseId,
          id_range: String(device.id_range || fts14emRangeForBaseId(baseId) || "1"),
          input_number: index + 1,
          invert: Boolean(device.invert),
        });
      }
      continue;
    }

    const normalizedDeviceName = String(device?.device_type || device?.model || device?.eltako || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const isFsr71FourChannel = family === "FSR71NP-4X-230V"
      || family === "FSR71-4X-230V"
      || normalizedDeviceName.includes("FSR714X230V")
      || normalizedDeviceName.includes("FSR71NP4X230V");

    if (isFsr71FourChannel) {
      const baseName = "FSR71NP-4x-230V";
      const channelCount = 4;
      for (let index = 0; index < channelCount; index += 1) {
        const channelDeviceId = addIdOffset(device.dev_id, index);
        const channelSenderId = addIdOffset(device.sender_id, index);
        if (!channelDeviceId || !channelSenderId) continue;
        result.push({
          ...device,
          dev_id: channelDeviceId,
          sender_id: channelSenderId,
          name: `${baseName} Kanal ${index + 1}`,
          device_type: baseName,
          model: baseName,
          eltako: baseName,
          device_family: "FSR71NP-4X-230V",
          channel: index + 1,
          base_id: normalizeId(device.dev_id),
          sender_base_id: normalizeId(device.sender_id),
        });
      }
      continue;
    }

    const isF4usm = family === "F4USM61B";
    if (!isF4usm) {
      result.push(device);
      continue;
    }

    const modeFromProfileKey = Number(String(device?.eep || "").match(/-F4USM61B-M([1-8])$/i)?.[1] || 0);
    const operatingMode = Number(device?.operating_mode || modeFromProfileKey || profile.operating_mode || 0);

    // F4USM61B channel IDs always start at the original learned ID.
    // Channel 1 = Base-ID, channel 2 = Base-ID + 1.
    const defaultCount = operatingMode === 1 ? 1 : 2;
    const configuredCount = device?.id_count ?? profile.id_count ?? defaultCount;
    const count = Math.max(1, Math.min(2, Number(configuredCount)));
    const baseName = String(device.name || profile.eltako || "F4USM61B").replace(/\s+Kanal\s+\d+$/i, "").trim();

    const baseId = normalizeId(device.dev_id);
    const physicalId = normalizeId(device.physical_unique_id);
    const usesSeparateBatteryId = [1, 2, 4, 5, 7].includes(operatingMode);

    for (let index = 0; index < count; index += 1) {
      const id = addIdOffset(device.dev_id, index);
      if (!id) continue;
      result.push({
        ...device,
        dev_id: id,
        name: count > 1 ? `${baseName} Kanal ${index + 1}` : baseName,
        device_type: "F4USM61B",
        model: "F4USM61B",
        eltako: "F4USM61B",
        device_family: "F4USM61B",
        operating_mode: operatingMode,
        base_id: baseId,
        physical_unique_id: usesSeparateBatteryId ? physicalId : undefined,
        invert: false,
        channel: index + 1,
      });
    }
  }
  return result;
}

// ─── YAML Generator — EEDTOY Home Assistant export ─────────────────────
function generateYaml(gateway, devices, extraGateways = [], pct14BaseId = "", language = "de", primaryExportGatewayKey = gatewayKey(gateway)) {
  if (!devices.length) return "";
  // Resolve every device against the current database at export time. This makes
  // edits to EEP, sender EEP, platform and profile options immediately effective
  // for already imported or loaded projects instead of exporting stale snapshots.
  const currentDevices = devices.map(applyCurrentDatabaseProfile);
  const deduplication = deduplicateExportDevices(currentDevices);
  const exportDevices = expandMultiIdExportDevices(expandFlgtfExportDevices(deduplication.devices));

  const byPlat = {};
  for (const d of exportDevices) {
    if (!byPlat[d.platform]) byPlat[d.platform] = [];
    byPlat[d.platform].push(d);
  }

  let out = `# ============================================================\n`;
  out += `# EEDTOY – ELTAKO EnOcean Device to YAML Generator\n`;
  out += `# Author: D. Zirnbauer\n`;
  out += `# Version: ${APP_VERSION}\n`;
  const generatedLabel = language === "en" ? "Generated" : "Generiert";
  const generatedLocale = language === "en" ? "en-GB" : "de-DE";
  out += `# ${generatedLabel}: ${new Date().toLocaleString(generatedLocale)}\n`;
  out += `# Home Assistant ELTAKO YAML Export\n`;
  out += `# ============================================================\n\n`;

  out += `eltako:\n`;
  out += `  gateway:\n`;

  // A gateway is included only if at least one device explicitly belongs to
  // it. This avoids empty gateway blocks and duplicate HA entities.
  const gatewayBlocks = orderedGatewayBlocks(gateway, extraGateways).filter(gw =>
    exportDevices.some(d =>
      exportGatewayForDevice(d, primaryExportGatewayKey) === gatewayKey(gw) &&
      gatewayCanExportDevice(d, gw, pct14BaseId)
    )
  );

  const writeGatewayBlock = (gw, index) => {
    // Home-Assistant-YAML: Gateway-Liste auf derselben Ebene:
    // gateway: gefolgt von einer Sequenz auf derselben YAML-Ebene.
    out += `  - id: ${index + 1}\n`;
    out += `    device_type: ${gw.type}\n`;
    if (gw.base_id && GATEWAY_TYPES.find(g=>g.value===gw.type)?.has_base_id)
      out += `    base_id: ${gw.base_id}\n`;
    // serial_path wird nicht exportiert; der Port wird im HA-Config-Flow gewählt.
    out += `    devices:\n`;

    const ORDER = ["light","switch","cover","fan","sensor","binary_sensor","climate","number"];
    for (const plat of ORDER) {
      const platformDevices = (byPlat[plat] || []).filter(d =>
        exportGatewayForDevice(d, primaryExportGatewayKey) === gatewayKey(gw) &&
        gatewayCanExportDevice(d, gw, pct14BaseId)
      );
      if (!platformDevices.length) continue;
      out += `      ${plat}:\n`;
      for (const d of platformDevices) {
        const p = profileFor(d.eep);
        const eepOut = exportEepForDevice(d);
        const exportDevId = deviceIdForGateway(d, gw, pct14BaseId);
        const exportSenderId = senderIdForGateway(d, gw, pct14BaseId);
        out += `      - id: "${exportDevId}"\n`;
        out += `        eep: "${eepOut}"\n`;
        out += `        name: ${JSON.stringify(String(d.name || ""))}\n`;
        const deviceType = exportDeviceTypeForDevice(d);
        if (deviceType) out += `        device_type: ${JSON.stringify(deviceType)}\n`;
        const deviceFamily = String(p.device_family || d.device_family || "").toUpperCase();
        if (deviceFamily === "FTS14EM") {
          out += `        operating_mode: "${String(d.operating_mode || p.operating_mode || "UT").toUpperCase()}"\n`;
          if (d.base_id) out += `        base_id: "${d.base_id}"\n`;
          if (d.id_range) out += `        id_range: "${d.id_range}"\n`;
          if (d.input_number) out += `        input_number: ${Number(d.input_number)}\n`;
          if (d.invert) out += `        inverted: true\n`;
        }
        if (deviceFamily === "FSR71NP-4X-230V" || deviceFamily === "FSR71-4X-230V") {
          if (d.channel) out += `        channel: ${Number(d.channel)}\n`;
        }
        const fsmMode = fsm60bModeForDevice(d);
        if (fsmMode) out += `        operating_mode: ${fsmMode}\n`;
        if (deviceFamily === "F4USM61B") {
          const operatingMode = Number(d.operating_mode || p.operating_mode || 0);
          if (operatingMode) out += `        operating_mode: ${operatingMode}\n`;
          if (d.base_id) out += `        base_id: "${d.base_id}"\n`;
          if (d.physical_unique_id) out += `        physical_unique_id: "${d.physical_unique_id}"\n`;
          // F4USM61B inversion is defined exclusively by operating_mode in the HA integration.
          // Do not export a generic inverted flag, which can cause double inversion.
        }
        if (deviceFamily === "FRW-WS") {
          out += `        battery_low_data: "0x30"\n`;
        }
        if (isSeries14HeatingActuator(d)) {
          out += `        heating_control_mode: "${String(d.heating_control_mode || "ha_external")}"\n`;
        }
        if ((isSeries14HeatingActuator(d) || isFhk61RadioThermostat(d))
            && normalizeId(d.operating_mode_sender_id)) {
          const modeSender = operatingModeSenderForGateway(d, gw, pct14BaseIdForDevice(d, pct14BaseId));
          if (modeSender && modeSender !== normalizeId(exportSenderId)) {
            out += `        operating_mode_sender_id: "${modeSender}"\n`;
          }
        }
        if (p.pwm_mode === "direct") {
          out += `        pwm_mode: "direct"\n`;
          out += `        pwm_period_seconds: ${Number(d.pwm_period_seconds || p.pwm_period_seconds || 120)}\n`;
        }
        if (deviceFamily === "F2L14") {
          const stage1Device = { ...d, dev_id: d.stage_1_id || d.dev_id };
          const stage2Device = { ...d, dev_id: d.stage_2_id || addIdOffset(d.dev_id, 1) };
          out += `        stage_1_id: "${deviceIdForGateway(stage1Device, gw, pct14BaseId)}"\n`;
          out += `        stage_2_id: "${deviceIdForGateway(stage2Device, gw, pct14BaseId)}"\n`;
          out += `        speed_count: 2\n`;
          out += `        f2l14_mode: "${String(d.f2l14_mode || p.f2l14_mode || "exclusive").toLowerCase()}"\n`;
        }
        if (p.fbht_temperature) out += `        fbht_temperature: true\n`;
        if (p.ffg7b_three_state) out += `        ffg7b_three_state: true\n`;
        if (p.futh55ed_mode) out += `        futh55ed_mode: "${p.futh55ed_mode}"\n`;
        if (p.room_controller_mode) out += `        room_controller_mode: "${p.room_controller_mode}"\n`;
        if (p.teach_in_telegram) out += `        teach_in_telegram: "${p.teach_in_telegram}"\n`;
        if (deviceFamily === "FWG14MS" && normalizeId(d.bus_address)) {
          out += `        bus_address: "${normalizeId(d.bus_address)}"\n`;
        }
        if (p.hysteresis != null) out += `        hysteresis: ${p.hysteresis}\n`;
        // FTR55/65 frost protection is the 8 °C DB2 setpoint in an
        // A5-10-06 data telegram, not a separate YAML/EEP field. Suppress
        // even stale locally customized database values for FTR profiles.
        if (!isFtrRoomControllerDevice(d) && p.frost_temperature != null) {
          out += `        frost_temperature: ${p.frost_temperature}\n`;
        }
        if (p.dimming_speed != null) out += `        dimming_speed: ${p.dimming_speed}\n`;
        if (p.room_controller_mode && p.min_target_temperature != null) out += `        min_target_temperature: ${p.min_target_temperature}\n`;
        if (p.room_controller_mode && p.max_target_temperature != null) out += `        max_target_temperature: ${p.max_target_temperature}\n`;
        if (p.bidirectional) out += `        bidirectional: true\n`;
        const area = String(d.room || "").trim();
        if (area) {
          // PCT14 imports use this field for a generated address hint until
          // the user replaces it with a real room name.
          const isPct14AddressHint = /^PCT14\s+(?:Adresse|address)\s+\d+(?:\s|$)/i.test(area);
          out += isPct14AddressHint
            ? `        #comment: ${JSON.stringify(area)}\n`
            : `        area: ${JSON.stringify(area)}\n`;
        }
        if (plat === "sensor" && eepOut === "A5-12-01") {
          out += `        meter_tariffs: ${d.meter_tariffs || p.meter_tariffs || "[]"}\n`;
        }
        if (plat === "cover") {
          out += `        device_class: ${d.device_class || p.default_dc || "shutter"}\n`;
        }
        if ((plat === "sensor" || plat === "binary_sensor") && (d.device_class || p.default_dc)) {
          out += `        device_class: ${d.device_class || p.default_dc}\n`;
        }
        if (p.needs_sender) {
          out += `        sender:\n`;
          out += `          id: "${exportSenderId || d.sender_id || "00-00-B0-01"}"\n`;
          out += `          eep: "${p.sender_eep || d.sender_eep || eepOut}"\n`;
        }
        if (plat === "cover") {
          out += `        time_closes: ${d.time_closes || 25}\n`;
          out += `        time_opens: ${d.time_opens || 25}\n`;
        }
        if (plat === "climate") {
          // Die Home-Assistant-Integration erwartet beim FHK14 die Temperaturangaben
          // im gleichen Format wie der originale Generator, hier bewusst in Celsius.
          out += `        temperature_unit: '°C'\n`;
          out += `        min_target_temperature: ${d.min_target_temperature || 16}\n`;
          out += `        max_target_temperature: ${d.max_target_temperature || 25}\n`;
        }
        out += `\n`;
      }
    }
  };

  gatewayBlocks.forEach(writeGatewayBlock);
  return out;
}

const GATEWAY_TYPES = [
  { value:"fam-usb",  label:"Eltako FAM-USB",  descKey:"gateway.desc.famUsb", has_base_id:true, has_serial:true, has_lan:false, baud:9600, proto:"fam-usb-python" },
  { value:"fam14",    label:"Eltako FAM14",     descKey:"gateway.desc.fam14", has_base_id:true, has_serial:true, has_lan:false, baud:57600, proto:"fam14-python" },
  { value:"fgw14usb", label:"Eltako FGW14-USB", descKey:"gateway.desc.fgw14Usb", has_base_id:true, has_serial:true, has_lan:false, baud:57600, proto:"fgw14-python" },
];



// ─── PCT14 XML Import ─────────────────────────────────────────────
function byteIdFromDecimal(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  const bytes = [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
  return bytes.map(b => b.toString(16).padStart(2, "0").toUpperCase()).join("-");
}

function idFromBytes(bytes) {
  return bytes.map(b => Number(b).toString(16).padStart(2, "0").toUpperCase()).join("-");
}

function addToBaseId(baseId, offset) {
  const clean = (baseId || "").replace(/-/g, "");
  if (!/^[0-9a-fA-F]{8}$/.test(clean)) return "";
  const value = (parseInt(clean, 16) + Number(offset || 0)) >>> 0;
  return [24,16,8,0].map(shift => ((value >>> shift) & 0xff).toString(16).padStart(2, "0").toUpperCase()).join("-");
}


function busIdFromAddress(offset) {
  const value = Number(offset || 0) >>> 0;
  return [24,16,8,0].map(shift => ((value >>> shift) & 0xff).toString(16).padStart(2, "0").toUpperCase()).join("-");
}

function addressFromBusId(id) {
  const clean = String(id || "").replace(/-/g, "");
  if (!/^[0-9a-fA-F]{8}$/.test(clean)) return null;
  return parseInt(clean, 16) >>> 0;
}

function isPct14ImportedDevice(device) {
  return Boolean(device?.imported_from_pct14 || device?.bus_system_id) || /PCT14\s+(Adresse|address)\b/i.test(String(device?.room || ""));
}

function deviceIdForGateway(device, gw, pct14BaseId) {
  pct14BaseId = device.bus_base_id || pct14BaseId;
  const family = String(profileFor(device?.eep).device_family || device?.device_family || "").toUpperCase();
  if (family === "FWG14MS") {
    // Listen for the actual sender ID received through FTD14 / FAM-USB.
    // The device-position ID is a default only; never rewrite user input.
    return device.dev_id || fwg14msBaseIdForRange(device.fwg14ms_id_range || "1");
  }
  // FWS61 weather data may have been forwarded by FTD14 and saved under a
  // PCT14-derived project entry. Preserve the radio ID in this specific case;
  // do not alter established bus-ID handling for unrelated Series-14 devices.
  const eepOut = String(profileFor(device?.eep).eep_out || device?.eep || "").toUpperCase();
  if (eepOut === "A5-13-01"
      && !/^00-00-00-[0-9A-F]{2}$/.test(normalizeId(device.dev_id))) {
    return device.dev_id;
  }
  const offset = addressFromBusId(device.dev_id);
  if (offset == null || !isPct14ImportedDevice(device)) return device.dev_id;
  if (gw?.type === "fam-usb" && pct14BaseId) {
    return addToBaseId(pct14BaseId, offset) || device.dev_id;
  }
  return busIdFromAddress(offset);
}

function isSeries14HeatingActuator(device) {
  return /FHK14|F4HK14|FAE14LPR|FAE14SSR/.test(String(deviceTypeForDevice(device) || "").toUpperCase())
    && String(profileFor(device?.eep).sender_eep || device?.sender_eep || "").toUpperCase() === "A5-10-06";
}

function isFhk61RadioThermostat(device) {
  return /^FHK61(?:U|SSR)?(?:-|$)/.test(String(deviceTypeForDevice(device) || "").toUpperCase())
    && String(profileFor(device?.eep).pwm_mode || "") !== "direct"
    && String(profileFor(device?.eep).sender_eep || device?.sender_eep || "").toUpperCase() === "A5-10-06";
}

function operatingModeSenderForGateway(device, gw, pct14BaseId) {
  return normalizeId(device?.operating_mode_sender_id)
    || normalizeId(senderIdForGateway(device, gw, pct14BaseId));
}

function operatingModeSenderFitsGateway(senderId, gw) {
  const id = normalizeId(senderId);
  if (!id || !gw) return false;
  if (gw.type === "fam-usb") {
    const base = normalizeId(gw.base_id);
    if (!base) return false;
    const num = parseInt(id.replaceAll("-", ""), 16);
    const start = parseInt(base.replaceAll("-", ""), 16);
    return Number.isSafeInteger(start) && num > start && num <= start + 127;
  }
  return ["fam14", "fgw14usb"].includes(gw.type) &&
    /^00-00-B0-[0-9A-F]{2}$/.test(id) && id !== "00-00-B0-00";
}

function senderIdForGateway(device, gw, pct14BaseId) {
  if (device?.bus_system_id && gw?.type === "fam-usb") return device.sender_id;
  // An explicitly imported sender is a complete address, never a gateway offset.
  if (device?.sender_id_source === "minisafe2") return normalizeId(device.sender_id);
  if (isFksSvDevice(device)) return fksSenderIdForGateway(device, gw);
  const offset = addressFromBusId(device.dev_id);
  if (offset == null || !isPct14ImportedDevice(device)) return device.sender_id;
  if (gw?.type === "fam-usb" && gw.base_id && pct14BaseId) {
    return addToBaseId(gw.base_id, offset) || device.sender_id;
  }
  return busIdFromAddress(0xB000 + offset);
}

function busDeviceIdForProgramming(device, pct14BaseId) {
  pct14BaseId = device.bus_base_id || pct14BaseId;
  const offset = addressFromBusId(device.dev_id);
  if (offset == null || !isPct14ImportedDevice(device) || !pct14BaseId) return "";
  return addToBaseId(pct14BaseId, offset);
}

function buildSenderProgrammingEntries(devices, targetGateways, pct14BaseId, busSystemId = "", primaryExportGatewayKey = "") {
  const gateways = Array.isArray(targetGateways) ? targetGateways.filter(Boolean) : [targetGateways].filter(Boolean);
  if (!gateways.length || (!pct14BaseId && !busSystemId)) return [];

  const entries = [];
  const seen = new Set();
  for (const d of devices || []) {
    if (busSystemId && d.bus_system_id !== busSystemId) continue;
    const p = profileFor(d.eep);
    if (!p.needs_sender || !isPct14ImportedDevice(d)) continue;
    const device_id = busDeviceIdForProgramming(d, pct14BaseId);
    const sender_eep = String(d.sender_eep || p.sender_eep || p.eep_out || d.eep || "").trim().toUpperCase();
    if (!device_id || !sender_eep) continue;

    const typeText = String(deviceTypeForDevice(d)).toUpperCase();
    const hasSingleControllerSlotPerChannel = /(^|\s)(?:FHK14|F4HK14|FAE14SSR|FAE14LPR)(?:\s|$)/.test(typeText);
    const gatewayPriority = { fgw14usb: 3, "fam-usb": 2, fam14: 1 };
    const selectedKey = exportGatewayForDevice(d, primaryExportGatewayKey);
    // Legacy helper callers without a primary key retain the previous
    // programming behavior; the application always supplies its configured
    // primary key and therefore only writes the selected controller sender.
    const programmingGateways = selectedKey
      ? gateways.filter(gw => gatewayKey(gw) === selectedKey && gatewayCanExportDevice(d, gw, pct14BaseId))
      : Object.prototype.hasOwnProperty.call(d, "export_gateway_key")
        ? []
        : hasSingleControllerSlotPerChannel
          ? gateways.slice().sort((a, b) =>
              (gatewayPriority[String(b.type || "").toLowerCase()] || 0) -
              (gatewayPriority[String(a.type || "").toLowerCase()] || 0)
            ).slice(0, 1)
          : gateways;

    for (const targetGateway of programmingGateways) {
      const sender_id = senderIdForGateway(d, targetGateway, pct14BaseId);
      if (!sender_id) continue;
      const requirementKey = `${device_id}|${sender_id}|${sender_eep}`;
      if (seen.has(requirementKey)) continue;
      seen.add(requirementKey);

      entries.push({
        device_id,
        expected_bus_base_id: d.bus_system_id ? d.bus_base_id : "",
        sender_id,
        sender_eep,
        device_eep: d.eep || p.eep_out || p.eep || "",
        device_type: deviceTypeForDevice(d),
        platform: d.platform || p.platform || "",
        name: d.name || device_id,
        source_gateway_type: targetGateway.type || "",
        source_gateway_base_id: targetGateway.base_id || "",
        f2l14_mode: String(d.f2l14_mode || p.f2l14_mode || "exclusive").toLowerCase(),
        pwm_mode: String(d.pwm_mode || p.pwm_mode || ""),
        pwm_period_seconds: Number(d.pwm_period_seconds || p.pwm_period_seconds || 120),
        heating_control_mode: String(d.heating_control_mode || "ha_external"),
        operating_mode_sender_id: (isSeries14HeatingActuator(d)
          ? operatingModeSenderForGateway(d, targetGateway, pct14BaseIdForDevice(d, pct14BaseId))
          : ""),
        operating_mode_sender_valid: !normalizeId(d.operating_mode_sender_id)
          || operatingModeSenderFitsGateway(d.operating_mode_sender_id, targetGateway),
        previous_operating_mode_sender_id: normalizeId(d.programmed_operating_mode_sender_id || ""),
      });
    }
  }
  return entries;
}

function reconcilePct14ControllerEvidence(existingDevice, freshDevice, primaryKey, pct14BaseId = "") {
  // PCT14 reimport is evidence of the current controller ID, not a reason to
  // overwrite the user's existing YAML route, names or project changes.
  const recordedId = normalizeId(freshDevice?.programmed_sender_id);
  if (!recordedId || !profileFor(existingDevice.eep).needs_sender) return existingDevice;
  const updated = { ...existingDevice, programmed_sender_id: recordedId };
  return {
    ...updated,
    sender_programming_pending: senderProgrammingIsPending(updated, primaryKey, pct14BaseId),
  };
}

function reconcilePct14ImportedDevices(existing, imported, gateway, pct14BaseId = "", availableGateways = []) {
  const next = [...existing];
  const primaryKey = gatewayKey(gateway);
  for (const device of imported) {
    const entry = {
      ...device,
      imported_from_pct14:true,
      export_gateway_key:defaultExportGatewayForDevice(
        device, gateway, availableGateways, pct14BaseId
      ),
    };
    const duplicate = next.findIndex(item =>
      duplicateDeviceKey(item) && duplicateDeviceKey(item) === duplicateDeviceKey(entry)
    );
    if (duplicate >= 0) {
      next[duplicate] = reconcilePct14ControllerEvidence(next[duplicate], entry, primaryKey, pct14BaseId);
    } else {
      next.push({
        ...entry,
        sender_programming_pending: Boolean(profileFor(entry.eep).needs_sender)
          && (!normalizeId(entry.programmed_sender_id)
            || senderIdForGatewayKey(entry, entry.export_gateway_key, pct14BaseId)
              !== normalizeId(entry.programmed_sender_id)),
      });
    }
  }
  return repairIncompatiblePrimaryAssignments(next, gateway, availableGateways, pct14BaseId);
}

function assignPct14BusDevices(existing, imported, bus, gateway, availableGateways = []) {
  if (!bus?.id || !normalizeId(bus.base_id)) throw new Error("multibus.invalidBase");
  const next = [...existing];
  for (const device of imported) {
    const routed = {
      ...device,
      bus_system_id: bus.id,
      bus_base_id: normalizeId(bus.base_id),
      imported_from_pct14: true,
      export_gateway_key: defaultExportGatewayForDevice(
        { ...device, bus_base_id:normalizeId(bus.base_id) },
        gateway, availableGateways, bus.base_id,
      ),
    };
    const entry = {
      ...routed,
      sender_programming_pending: Boolean(profileFor(routed.eep).needs_sender)
        && (!normalizeId(routed.programmed_sender_id)
          || senderIdForGatewayKey(routed, routed.export_gateway_key, bus.base_id)
            !== normalizeId(routed.programmed_sender_id)),
    };
    const existingIndex = next.findIndex(item =>
      duplicateDeviceKey(item) && duplicateDeviceKey(item) === duplicateDeviceKey(entry)
    );
    if (existingIndex >= 0) {
      next[existingIndex] = reconcilePct14ControllerEvidence(next[existingIndex], entry, gatewayKey(gateway), bus.base_id);
      continue;
    }
    if (profileFor(entry.eep).needs_sender) {
      entry.sender_id = autoSenderIdForGateway(gateway, next);
      if (!entry.sender_id) throw new Error("multibus.senderUnavailable");
    }
    next.push(entry);
  }
  return repairIncompatiblePrimaryAssignments(next, gateway, availableGateways, bus.base_id);
}

function senderOffsetFromId(id) {
  const clean = String(id || "").replace(/-/g, "");
  if (!/^[0-9a-fA-F]{8}$/.test(clean)) return null;
  return parseInt(clean.slice(-2), 16);
}

function nextFreeSenderOffset(deviceList, gw) {
  // Compare complete addresses, not their last byte. For a FAM-USB base
  // ending in 0x80, sender ...81 occupies offset 1, not offset 129.
  const used = new Set();
  const reserve = (value) => {
    const id = normalizeId(value);
    if (id) used.add(id);
  };
  for (const device of deviceList || []) {
    reserve(device?.sender_id);
    reserve(device?.dev_id);
    // PCT14 stores bus sender IDs, but FAM-USB exports the corresponding
    // radio address. Reserve that effective address as well.
    if (isPct14ImportedDevice(device) && profileFor(device?.eep).needs_sender) {
      reserve(device.bus_system_id ? device.sender_id : senderIdFromOffsetForGateway(gw, addressFromBusId(device.dev_id)));
    }
  }
  for (let offset = 1; offset <= 0x7F; offset++) {
    const candidate = normalizeId(senderIdFromOffsetForGateway(gw, offset));
    if (candidate && !used.has(candidate)) return offset;
  }
  // Never silently reuse offset 1 after exhausting the address range.
  return null;
}

function autoSenderIdForGateway(gw, deviceList) {
  const normalizedGateway = { ...gw, base_id: normalizeId(gw?.base_id) };
  const offset = nextFreeSenderOffset(deviceList, normalizedGateway);
  return offset === null ? "" : senderIdFromOffsetForGateway(normalizedGateway, offset);
}

function textOf(node, selector, fallback = "") {
  return node.querySelector(selector)?.textContent?.trim() ?? fallback;
}

function getPct14Mapping(modelName) {
  const name = (modelName || "").toUpperCase();
  if (name.startsWith("FGW14")) return { gateway:"fgw14usb" };
  if (name.startsWith("FSB14")) return { eep:"G5-3F-7F-FSB14", platform:"cover", time_opens:"25", time_closes:"25" };
  if (name.startsWith("FD2G14")) return { eep:"A5-38-08-FD2G14", platform:"light", dali:true };
  if (name.startsWith("FDG14")) return { eep:"A5-38-08-FDG14", platform:"light", dali:true };
  if (name.startsWith("FRGBW14")) return { eep:"07-3F-7F-FRGBW14", platform:"light", sender_eep:"07-3F-7F", channels:1, rgbw:true };
  if (name.startsWith("FRGBW71")) return { eep:"07-3F-7F-FRGBW71L", platform:"light", sender_eep:"07-3F-7F", channels:1, rgbw:true };
  if (name.startsWith("FUD14")) return { eep:"A5-38-08-FUD14", platform:"light" };
  if (name.startsWith("F4SR14")) return { eep:"M5-38-08-F4SR14-LED", platform:"light" };
  if (name.startsWith("FSR14SSR")) return { eep:"M5-38-08-FSR14-2X", platform:"light" };
  if (name.startsWith("FSR14-4") || name.startsWith("FSR14_4")) return { eep:"M5-38-08-FSR14-4X", platform:"light" };
  if (name.startsWith("FSR14-2") || name.startsWith("FSR14_2")) return { eep:"M5-38-08-FSR14-2X", platform:"light" };
  if (name.startsWith("FSR14")) return { eep:"M5-38-08-FSR14-2X", platform:"light" };
  if (name.startsWith("FMS14")) return { eep:"M5-38-08-FMS14", platform:"light", sender_eep:"A5-38-08", channels:2 };
  if (name.startsWith("F2L14")) return { eep:"F6-02-01-F2L14", platform:"fan", sender_eep:"F6-02-01", logical_fan:true, address_span:2 };
  if (name.startsWith("FMZ14")) return { eep:"M5-38-08-FMZ14", platform:"light", sender_eep:"F6-02-01" };
  if (name.startsWith("FAE14LPR")) return { eep:"A5-10-06-FAE14LPR", platform:"climate", min_target_temperature:16, max_target_temperature:25 };
  if (name.startsWith("FTS14EM")) return { eep:"F6-02-01-FTS14EM-UT", platform:"binary_sensor", fts14em:true };
  if (name.startsWith("FHK14") || name.startsWith("F4HK14") || name.startsWith("FAE14SSR")) return { eep:"A5-10-06", platform:"climate", min_target_temperature:16, max_target_temperature:25 };
  if (name.startsWith("FWG14MS")) return { eep:"A5-13-01-FWG14MS", platform:"sensor", weather:true, fwg14ms:true };
  if (name.startsWith("F3Z14D")) return { eep:"A5-12-01-F3Z14D", platform:"sensor", channels:3, meter_tariffs:"[1]" };
  if (name.startsWith("FWZ14") || name.startsWith("DSZ14")) return { eep:"A5-12-01", platform:"sensor" };
  return null;
}

function normalizePct14ModelName(modelName, language = "de") {
  const upper = String(modelName || "").toUpperCase();
  if (upper.startsWith("FSR14-4") || upper.startsWith("FSR14_4")) return "FSR14-4x";
  if (upper.startsWith("FSR14-2") || upper.startsWith("FSR14_2")) return "FSR14-2x";
  if (upper.startsWith("FSR14-1") || upper.startsWith("FSR14_1")) return "FSR14_1X";
  if (upper.startsWith("F4SR14")) return "F4SR14_LED";
  if (upper.startsWith("FMS14")) return "FMS14";
  if (upper.startsWith("F2L14")) return "F2L14";
  if (upper.startsWith("FWG14MS")) return "FWG14MS";
  if (upper.startsWith("F3Z14D")) return "F3Z14D";
  return modelName || (language === "en" ? "Device" : "Gerät");
}

function parsePct14Xml(text, currentBaseId = "", options = {}, language = "de") {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const parserError = doc.querySelector("parsererror");
  if (parserError) throw new Error(language === "en" ? "The file is not a valid PCT14 XML file." : "Die Datei ist keine gültige PCT14-XML-Datei.");

  const rootBase = doc.querySelector("rootdevice rootdevicedata baseid");
  const baseId = rootBase ? idFromBytes([
    textOf(rootBase, "baseid_byte_0", "0"),
    textOf(rootBase, "baseid_byte_1", "0"),
    textOf(rootBase, "baseid_byte_2", "0"),
    textOf(rootBase, "baseid_byte_3", "0"),
  ]) : currentBaseId;

  const imported = [];
  const unsupported = [];
  const extraGateways = [];
  let missingSender = 0;
  let fwg14msCount = 0;
  const hasFam14Gateway = Boolean(rootBase && baseId);
  let hasFgw14Gateway = false;

  if (options.includeFam14Gateway && hasFam14Gateway) {
    extraGateways.push({ type:"fam14", base_id: baseId, source:"pct14-rootdevice" });
  }

  for (const device of Array.from(doc.querySelectorAll("devices > device"))) {
    const model = textOf(device, "name");
    const mapping = getPct14Mapping(model);
    const address = Number(textOf(device, "header > address", "0"));

    // Robustheit: Unbekannte oder noch nicht gemappte PCT14-Geräte dürfen den
    // kompletten Import nicht abbrechen. Vor v1.0.61 wurde hier bereits auf
    // mapping.channels zugegriffen, obwohl mapping bei unbekannten Geräten null
    // sein kann. Das führte zu: Cannot read properties of null (reading 'channels').
    if (!mapping) {
      unsupported.push(model || `${language === "en" ? "Address" : "Adresse"} ${address}`);
      continue;
    }

    const addressRange = Math.max(1, Number(textOf(device, "header > addressrange", "1")) || 1);
    const channels = Array.from(device.querySelectorAll("channels > channel"));
    const groups = Array.from(device.querySelectorAll("groups > group"));
    const channelCount = Number(mapping.channels || 0) || Math.max(addressRange, channels.length || groups.length || 1);

    if (mapping.gateway === "fgw14usb") {
      hasFgw14Gateway = true;
      if (options.includeFgw14Gateway) {
        extraGateways.push({ type:"fgw14usb", base_id: baseId || currentBaseId, source:"pct14-fgw14" });
      }
      continue;
    }

    // FWG14MS weather telegrams do not use the PCT14 bus address as their
    // sender ID. The rotary switch selects one of two fixed ID ranges; the
    // first ID in that range carries A5-13-01 weather data. Preserve the bus
    // address separately for traceability and never derive the range from it.
    if (mapping.fwg14ms) {
      if (fwg14msCount >= FWG14MS_ID_RANGES.length) {
        unsupported.push(`${model || "FWG14MS"} (${language === "en" ? "only positions 1 and 2 are supported" : "nur Position 1 und 2 werden unterstützt"})`);
        continue;
      }
      const selectedRange = FWG14MS_ID_RANGES[fwg14msCount];
      const busAddress = busIdFromAddress(address);
      const modelName = normalizePct14ModelName(model, language);
      imported.push({
        ...emptyForm,
        name: `${modelName} ${busAddress}`,
        dev_id: selectedRange.baseId,
        bus_address: busAddress,
        fwg14ms_id_range: selectedRange.value,
        eep: mapping.eep,
        platform: "sensor",
        device_type: "FWG14MS",
        model: "FWG14MS",
        eltako: "FWG14MS",
        device_family: "FWG14MS",
        room: `PCT14 ${language === "en" ? "address" : "Adresse"} ${address} · ${language === "en" ? "ID range position" : "ID-Bereich Position"} ${selectedRange.value}`,
      });
      fwg14msCount += 1;
      continue;
    }

    // FTS14EM is not a conventional Series-14 multi-channel actuator. PCT14's
    // device address is the configured FTS14EM basis ID; EEDTOY stores one base
    // entry and expands it to E1...E10 during YAML export. Treating addressrange
    // as ordinary channels would multiply the device to 100 exported entries.
    if (mapping.fts14em) {
      const rawDeviceText = String(device.textContent || "").toUpperCase();
      const operatingMode = /(^|[^A-Z])RT([^A-Z]|$)/.test(rawDeviceText) ? "RT" : "UT";
      const profileKey = "F6-02-01-FTS14EM-UT";
      const modelName = normalizePct14ModelName(model, language);
      imported.push({
        ...emptyForm,
        name: `${modelName} ${operatingMode}`,
        dev_id: busIdFromAddress(address),
        eep: profileKey,
        platform: "binary_sensor",
        device_type: "FTS14EM",
        model: "FTS14EM",
        eltako: "FTS14EM",
        device_family: "FTS14EM",
        operating_mode: operatingMode,
        room: `PCT14 ${language === "en" ? "address" : "Adresse"} ${address} · ${language === "en" ? "Base ID" : "Basis-ID"} · ${operatingMode}`,
      });
      continue;
    }

    // The two F2L14 bus addresses are relay feedback channels of one physical
    // two-stage fan. Import them as one logical fan so Home Assistant exposes
    // Off / Stage 1 / Stage 2 instead of two unrelated switches.
    if (mapping.logical_fan) {
      const modelName = normalizePct14ModelName(model, language);
      const firstDescription = channels.find(c => c.getAttribute("description")?.trim())?.getAttribute("description")?.trim() || "";
      const stage1Id = busIdFromAddress(address);
      const stage2Id = busIdFromAddress(address + 1);
      const p = profileFor(mapping.eep);
      const learnedStageEntry = Array.from(device.querySelectorAll("rangeofid > entry")).find(entry =>
        Number(textOf(entry, "entry_function", "-1")) === 56 &&
        Number(textOf(entry, "entry_button", "-1")) === 7 &&
        Number(textOf(entry, "entry_channel", "-1")) === 3
      );
      const f2l14Mode = learnedStageEntry && Number(textOf(learnedStageEntry, "entry_value", "0")) === 1
        ? "additive"
        : "exclusive";
      imported.push({
        ...emptyForm,
        name: firstDescription || `${modelName} ${stage1Id}`,
        dev_id: stage1Id,
        stage_1_id: stage1Id,
        stage_2_id: stage2Id,
        eep: mapping.eep,
        platform: "fan",
        device_type: "F2L14",
        model: "F2L14",
        eltako: "F2L14",
        device_family: "F2L14",
        room: `PCT14 ${language === "en" ? "address" : "Adresse"} ${address} · ${language === "en" ? "2 stages" : "2 Stufen"}`,
        sender_id: p.needs_sender ? busIdFromAddress(0xB000 + address) : "",
        sender_eep: mapping.sender_eep ?? p.sender_eep ?? "",
        f2l14_mode: f2l14Mode,
      });
      continue;
    }

    const senderByChannel = new Map();
    const controllerByChannel = new Map();
    const isHeatingController = /^(FHK14|F4HK14|FAE14LPR|FAE14SSR)/i.test(String(model || ""));
    const isFrgbw14 = /^FRGBW14/i.test(String(model || ""));
    for (const entry of Array.from(device.querySelectorAll("rangeofid > entry"))) {
      const raw = textOf(entry, "entry_id", "");
      const id = byteIdFromDecimal(raw);
      let ch = Number(textOf(entry, "entry_channel", "0"));
      if (mapping.dali) {
        const group = textOf(entry, "entry_group", "");
        if (group !== "") ch = Number(group) + 1;
      }
      if (/^00-00-B0-[0-9A-F]{2}$/.test(id) && ch > 0 && !senderByChannel.has(ch)) {
        senderByChannel.set(ch, id);
      }
      // FRGBW14 uses its own free RGBW controller profile:
      // PCT14 ID entry 5+ = function group 3; function 81; channel bitmask 15.
      // Unlike heating actuators, this is one controller for all four RGBW
      // channels, not six separate sender IDs for the six bus addresses.
      if (isFrgbw14 && id !== "00-00-00-00"
          && Number(textOf(entry, "entry_number", "0")) >= 5
          && Number(textOf(entry, "entry_function", "-1")) === 81
          && Number(textOf(entry, "entry_button", "-1")) === 0
          && Number(textOf(entry, "entry_channel", "0")) === 15) {
        const existing = controllerByChannel.get(1);
        if (!existing) controllerByChannel.set(1, id);
        else if (existing !== id) controllerByChannel.set(1, "");
      }
      // Function 65 is the actual controller entry shown by PCT14 for
      // FHK/FAE, unlike the computed 00-00-B0-xx fallback sender.
      // Accept a single-channel FHK without an explicit channel field.
      if (isHeatingController && id !== "00-00-00-00"
          && Number(textOf(entry, "entry_function", "-1")) === 65) {
        const channelIndex = ch > 0 ? ch : (channelCount === 1 ? 1 : 0);
        if (channelIndex > 0) {
          const already = controllerByChannel.get(channelIndex);
          if (!already) controllerByChannel.set(channelIndex, id);
          else if (already !== id) controllerByChannel.set(channelIndex, "");
        }
      }
    }

    for (let i = 0; i < channelCount; i++) {
      const channelNumber = i + 1;
      const channel = channels.find(c => Number(c.getAttribute("channelnumber")) === channelNumber);
      const group = groups.find(g => Number(g.getAttribute("groupnumber")) === i);
      const channelDesc = channel?.getAttribute("description")?.trim() || group?.getAttribute("description")?.trim() || "";
      // PCT14-Series-14-Geräte werden im HA-YAML als Busadresse
      // 00-00-00-xx geführt. Die Gateway-base_id bleibt beim Gateway selbst.
      const devId = busIdFromAddress(address + i);
      const p = profileFor(mapping.eep);
      const fallbackSenderId = p.needs_sender ? busIdFromAddress(0xB000 + address + i) : "";
      // Für Series-14-Busgeräte muss die Sender-ID dem Bus-Offset entsprechen.
      // PCT14-Einträge können bei Mehrkanalgeräten je nach Funktion mehrfach vorkommen
      // und sind dafür nicht zuverlässiger als Adresse + Kanaloffset.
      const senderId = fallbackSenderId || senderByChannel.get(channelNumber) || "";
      if (p.needs_sender && !senderId) missingSender++;

      imported.push({
        ...emptyForm,
        name: channelDesc || `${normalizePct14ModelName(model, language)} ${devId}${channelCount > 1 ? ` (${channelNumber}/${channelCount})` : ""}`,
        dev_id: devId,
        eep: mapping.eep,
        platform: mapping.platform,
        device_type: normalizePct14ModelName(model, language),
        model: normalizePct14ModelName(model, language),
        eltako: normalizePct14ModelName(model, language),
        room: `PCT14 ${language === "en" ? "address" : "Adresse"} ${address}${channelCount > 1 ? ` · ${language === "en" ? "Channel" : "Kanal"} ${channelNumber}` : ""}${mapping.dali ? ` · ${language === "en" ? "DALI gateway" : "DALI-Gateway"}` : ""}${mapping.rgbw ? ` · ${language === "en" ? "RGBW profile" : "RGBW-Profil"}` : ""}`,
        sender_id: senderId,
        // Saved PCT14 hardware evidence, used only for the controller-ID
        // warning and never to silently rewrite sender IDs.
        programmed_sender_id: controllerByChannel.get(channelNumber) || "",
        sender_eep: mapping.sender_eep ?? p.sender_eep ?? "",
        device_class: mapping.platform === "cover" ? "shutter" : "",
        time_opens: mapping.time_opens ?? "",
        time_closes: mapping.time_closes ?? "",
        min_target_temperature: mapping.min_target_temperature ?? "",
        max_target_temperature: mapping.max_target_temperature ?? "",
        meter_tariffs: mapping.meter_tariffs ?? "",
      });
    }
  }

  return {
    baseId,
    devices: imported.filter(d => d.dev_id),
    unsupported,
    missingSender,
    extraGateways,
    hasFam14Gateway,
    hasFgw14Gateway,
  };
}

// ─── Empty form ───────────────────────────────────────────────────
function firstAvailableProfileKey() {
  return Object.keys(EEP_DB)[0] || "";
}

function createEmptyForm(preferredProfileKey = "") {
  const resolvedPreferred = PROFILE_KEY_ALIASES[String(preferredProfileKey || "").toUpperCase()] || String(preferredProfileKey || "");
  const profileKey = EEP_DB[resolvedPreferred] ? resolvedPreferred : firstAvailableProfileKey();
  return { name:"", dev_id:"", physical_unique_id:"", eep:profileKey, room:"", device_class:"", sender_id:"", sender_eep:"", operating_mode_sender_id:"", ftr_model:"", platform_override:"", time_opens:"", time_closes:"", min_target_temperature:"", max_target_temperature:"", device_type:"", model:"", eltako:"", id_range:"1", fwg14ms_id_range:"1", bus_address:"", f2l14_mode:"exclusive", pwm_period_seconds:120, heating_control_mode:"ha_external" };
}

// MiniSafe2 configurations arrive either as plain JSON or embedded in the text
// of an e-mail.  The e-mail variant may contain HTML entities and escaped
// underscores. Read only rooms, devices and the optional getStates sender list.
function decodeMiniSafeMailText(value) {
  const source = String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
  // JSON only permits a small set of escape sequences. Outlook/Markdown may
  // additionally escape underscores, asterisks or ampersands.
  return source.replace(/\\(?!["\\/bfnrtu])/g, "");
}

function extractMiniSafeJsonArray(source, key = "") {
  const keyIndex = key ? source.search(new RegExp(`"${key}"\\s*:`)) : 0;
  if (keyIndex < 0) return null;
  const start = source.indexOf("[", keyIndex);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "[") depth += 1;
    else if (character === "]") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return null;
}

function normalizeMiniSafeSenderId(value) {
  const clean = String(value || "").trim().toUpperCase().replace(/[-:]/g, "");
  if (!/^[0-9A-F]{8}$/.test(clean) || clean === "00000000" || clean === "FFFFFFFF") return "";
  return clean.match(/.{2}/g).join("-");
}

function miniSafeSid(value) {
  return String(value ?? "").trim().toUpperCase().replace(/^0+(?=.)/, "");
}

function parseMiniSafeSenderStates(source) {
  let arrayText = extractMiniSafeJsonArray(source, "getStates");
  if (!arrayText) {
    const marker = /^[^\r\n]*:[ \t]*\/?getStates[ \t]*:?[ \t]*$/im.exec(source);
    if (marker) {
      const tail = source.slice(marker.index + marker[0].length).trimStart();
      if (tail.startsWith("[")) arrayText = extractMiniSafeJsonArray(tail);
    }
  }
  if (!arrayText) return [];
  try {
    return JSON.parse(arrayText).filter(state => state && typeof state === "object"
      && String(state.type || "").toUpperCase() === "ENOCEAN" && state.virtual !== true);
  } catch (_stateError) {
    return [];
  }
}

function miniSafeSenderForDevice(device, states) {
  const info = device.info || {};
  const sid = miniSafeSid(info.sid);
  const address = normalizeMiniSafeSenderId(info.address);
  const matches = sid ? states.filter(state => miniSafeSid(state.sid) === sid
    && (!state.adr || normalizeMiniSafeSenderId(state.adr) === address)
    && (state.gateway == null || info.gateway == null || String(state.gateway) === String(info.gateway))) : [];
  const rawIds = [info.senderID, ...matches.map(state => state.senderID)].filter(value => value != null && String(value).trim());
  const ids = [...new Set(rawIds.map(normalizeMiniSafeSenderId).filter(Boolean))];
  if (ids.length > 1) return { sender_id:"", senderIssue:"ambiguous" };
  if (ids.length === 1) return { sender_id:ids[0], senderIssue:"" };
  return { sender_id:"", senderIssue:rawIds.length ? "invalid" : "missing" };
}

function parseMiniSafeConfigText(value) {
  const decoded = decodeMiniSafeMailText(value).trim();
  if (!decoded) throw new Error("minisafe.empty");
  const jsonStart = decoded.indexOf("{");
  const candidate = jsonStart >= 0 ? decoded.slice(jsonStart) : decoded;
  try {
    const parsed = JSON.parse(candidate);
    const system = parsed?.system || parsed;
    if (!Array.isArray(system?.devices)) throw new Error("minisafe.noDevices");
    return { rooms:Array.isArray(system.rooms) ? system.rooms : [], devices:system.devices, senderStates:parseMiniSafeSenderStates(decoded) };
  } catch (_fullDocumentError) {
    const roomsText = extractMiniSafeJsonArray(candidate, "rooms") || "[]";
    const devicesText = extractMiniSafeJsonArray(candidate, "devices");
    if (!devicesText) throw new Error("minisafe.invalid");
    try {
      return { rooms:JSON.parse(roomsText), devices:JSON.parse(devicesText), senderStates:parseMiniSafeSenderStates(decoded) };
    } catch (_arrayError) {
      throw new Error("minisafe.invalid");
    }
  }
}

function miniSafeProfileForDevice(device) {
  const info = device?.info || {};
  const deviceText = String(info.deviceText || "").trim();
  const descriptor = `${deviceText} ${info.data || ""}`.toUpperCase();
  if (/FTR(?:55|65)(?:DSB|HS)/.test(descriptor)) return "A5-10-06-FTR-FHK";
  if (descriptor.includes("ELTAKO_BUTTON4") || /FUNKTASTER.*4\s*TASTEN/.test(descriptor)) return "F6-02-01-4CH";
  if (descriptor.includes("FUD61NPN-230V")) return "A5-38-08-FUD61NPN-230V";
  if (descriptor.includes("FSR61-230V")) return "M5-38-08-FSR61-230V";

  const normalizedDeviceText = normalizeProfileSearchText(deviceText);
  if (!normalizedDeviceText) return "";
  const exactMatches = Object.entries(EEP_DB).filter(([, profile]) =>
    String(profile.eltako || "")
      .split(",")
      .map(name => normalizeProfileSearchText(name))
      .some(name => name && normalizedDeviceText.includes(name))
  );
  return exactMatches.length === 1 ? exactMatches[0][0] : "";
}

function parseMiniSafeDevices(value) {
  const config = parseMiniSafeConfigText(value);
  const rooms = new Map(config.rooms.map(room => [Number(room.index), String(room.name || "").trim()]));
  return config.devices
    .filter(device => {
      const info = device?.info || {};
      return String(info.type || "").toUpperCase() === "ENOCEAN"
        && String(info.vendor || "").toLowerCase() === "eltako"
        && info.virtual !== true
        && /^[0-9a-f]{8}$/i.test(String(info.address || "").trim());
    })
    .map((device, sourceIndex) => {
      const info = device.info || {};
      const rawAddress = String(info.address).trim().toUpperCase();
      const profileKey = miniSafeProfileForDevice(device);
      return {
        sourceIndex,
        selected:Boolean(profileKey),
        name:String(device.name || info.deviceText || `MiniSafe2 ${sourceIndex + 1}`).trim(),
        room:rooms.get(Number(device.room)) || "",
        dev_id:rawAddress.match(/.{2}/g).join("-"),
        deviceText:String(info.deviceText || info.data || "").trim(),
        target:String(info._target || "").trim(),
        data:String(info.data || "").trim(),
        sid:miniSafeSid(info.sid),
        ...miniSafeSenderForDevice(device, config.senderStates),
        profileKey,
      };
    });
}

const emptyForm = createEmptyForm();
const emptyGW   = { type:"fam-usb", base_id:"", serial_path:"", lan_address:"" };

// ─── App ──────────────────────────────────────────────────────────
export default function App() {
  const [step, setStep]       = useState(1); // 1=gateway, 2=devices, 3=yaml
  const [gateway, setGateway] = useState(emptyGW);
  const [devices, setDevices] = useState([]);
  const [extraGateways, setExtraGateways] = useState([]);
  const [form, setForm]       = useState(emptyForm);
  const [editIdx, setEditIdx] = useState(null);
  const [errors, setErrors]   = useState({});
  const [yaml, setYaml]       = useState("");
  const [generatedGatewayBlocks, setGeneratedGatewayBlocks] = useState([]);
  const [copied, setCopied]   = useState(false);
  const [ports, setPorts]     = useState([]);
  const [detecting, setDetecting] = useState(false);
  const [disconnectingGateway, setDisconnectingGateway] = useState(false);
  const [detectMsg, setDetectMsg] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [miniSafeImportMsg, setMiniSafeImportMsg] = useState("");
  const [miniSafeOpen, setMiniSafeOpen] = useState(false);
  const [miniSafeText, setMiniSafeText] = useState("");
  const [miniSafePreview, setMiniSafePreview] = useState([]);
  const [miniSafeError, setMiniSafeError] = useState("");
  const [miniSafeFileName, setMiniSafeFileName] = useState("");
  const [miniSafeUseSenderIds, setMiniSafeUseSenderIds] = useState(false);
  const [learningId, setLearningId] = useState(false);
  const [learningIdTarget, setLearningIdTarget] = useState("");
  const [cancelingLearnId, setCancelingLearnId] = useState(false);
  const learnRequestRef = useRef(null);
  const learnRequestSequenceRef = useRef(0);
  const learnMessageTimerRef = useRef(null);
  const [learnMsg, setLearnMsg] = useState("");
  const [learnMsgTarget, setLearnMsgTarget] = useState("device");
  // PCT14-discovered gateways are selectable but not exported until enabled.
  const [importFam14Gateway, setImportFam14Gateway] = useState(false);
  const [importFgw14Gateway, setImportFgw14Gateway] = useState(false);
  const [pct14DetectedFam14, setPct14DetectedFam14] = useState(false);
  const [pct14DetectedFgw14, setPct14DetectedFgw14] = useState(false);
  const [pct14GatewayBaseId, setPct14GatewayBaseId] = useState("");
  const [multiBusEnabled, setMultiBusEnabled] = useState(false);
  const [busSystems, setBusSystems] = useState([]);
  const [importBusId, setImportBusId] = useState("");
  const [writeBusId, setWriteBusId] = useState("");
  const [writeBusPort, setWriteBusPort] = useState("");
  const [writeBusPortManual, setWriteBusPortManual] = useState(false);
  const [writeTargetGatewayKey, setWriteTargetGatewayKey] = useState("");
  const [writingSenders, setWritingSenders] = useState(false);
  const [connectingWriteGateway, setConnectingWriteGateway] = useState(false);
  const [writeGatewayConnection, setWriteGatewayConnection] = useState(null);
  const writeConnectRequestRef = useRef(0);
  const [writeSenderMsg, setWriteSenderMsg] = useState("");
  const [writeSenderSummary, setWriteSenderSummary] = useState(null);
  const [writeSenderLog, setWriteSenderLog] = useState([]);
  const [writeSenderDiagnosticPath, setWriteSenderDiagnosticPath] = useState("");
  const [writeSenderDiagnosticError, setWriteSenderDiagnosticError] = useState("");
  const [writeSenderProgress, setWriteSenderProgress] = useState({ processed:0, total:0, phase:"idle", message:"" });
  const [projectMsg, setProjectMsg] = useState("");
  const [projectFileName, setProjectFileName] = useState("");
  const [projectFilePath, setProjectFilePath] = useState("");
  const [deviceDbOpen, setDeviceDbOpen] = useState(false);
  const [deviceDbEntries, setDeviceDbEntries] = useState(() => Object.entries(EEP_DB).filter(([key]) => ![DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)).map(([key, value]) => ({ key, ...value })));
  const deviceDbEntriesRef = useRef(deviceDbEntries);
  const [deviceDbSelected, setDeviceDbSelected] = useState(0);
  const [deviceDbRevision, setDeviceDbRevision] = useState(0);
  const [deviceDbContextMenu, setDeviceDbContextMenu] = useState(null);
  const deviceDbImportRef = useRef(null);
  const [language, setLanguage] = useState(getStoredLanguage);
  const t = (key, variables = {}) => translate(language, key, variables);
  const runtimeText = (value) => translateRuntimeText(language, value);
  const projectActionsRef = useRef({ open: null, save: null, saveAs: null });
  // Electron's native undo role only edits text inputs. Keep an independent
  // history of device-list changes (add/edit/delete/import/gateway assignment).
  const deviceUndoRef = useRef({ past: [], current: devices, future: [] });
  const deviceUndoActionsRef = useRef({ undo: null, redo: null });
  const savedProjectSignatureRef = useRef(null);
  const resetProjectSignatureRef = useRef(false);
  const currentProjectSignatureRef = useRef("");
  const [projectDirty, setProjectDirty] = useState(false);
  // Only persist meaningful project fields. Navigation, generated YAML, and
  // diagnostic/status messages are not unsaved user configuration changes.
  const projectSignature = (state) => JSON.stringify({
    gateway: state.gateway, devices: state.devices, extraGateways: state.extraGateways,
    editIdx: state.editIdx ?? null,
    form: state.editIdx != null ? state.form : null,
    importFam14Gateway: !!state.importFam14Gateway,
    importFgw14Gateway: !!state.importFgw14Gateway,
    pct14DetectedFam14: !!state.pct14DetectedFam14,
    pct14DetectedFgw14: !!state.pct14DetectedFgw14,
    pct14GatewayBaseId: state.pct14GatewayBaseId || "",
    multiBusEnabled: !!state.multiBusEnabled,
    busSystems: state.busSystems, importBusId: state.importBusId || "",
    writeBusId: state.writeBusId || "",
    writeBusPort: state.writeBusPort || "",
    writeBusPortManual: !!state.writeBusPortManual,
    writeTargetGatewayKey: state.writeTargetGatewayKey || "",
  });
  const currentProjectState = () => ({
    gateway, devices, extraGateways, form, editIdx,
    importFam14Gateway, importFgw14Gateway, pct14DetectedFam14,
    pct14DetectedFgw14, pct14GatewayBaseId, multiBusEnabled,
    busSystems, importBusId, writeBusId, writeBusPort,
    writeBusPortManual, writeTargetGatewayKey,
  });
  const markProjectSaved = (project) => {
    savedProjectSignatureRef.current = projectSignature(project.state);
    const dirty = currentProjectSignatureRef.current !== savedProjectSignatureRef.current;
    setProjectDirty(dirty);
    window.electronAPI?.setProjectDirty?.(dirty);
  };


  const isElectron = typeof window !== "undefined" && window.electronAPI?.isElectron;
  const isDeviceDatabaseWindow = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("window") === "device-database";
  void deviceDbRevision;

  const buildProjectDocument = (projectDevices = devices) => {
    const gatewayBlocks = orderedGatewayBlocks(gateway, buildActiveExtraGateways()).map(item => ({ ...item }));
    const [primaryGateway, ...otherGateways] = gatewayBlocks;
    const projectYaml = generateYaml(primaryGateway || gateway, projectDevices, otherGateways, pct14GatewayBaseId, language, gatewayKey(gateway));
    return {
      project_format: "eedtoy-project",
      schema_version: 1,
      app_version: APP_VERSION,
      saved_at: new Date().toISOString(),
      state: {
        step,
        gateway,
        devices: projectDevices,
        extraGateways,
        form: editIdx !== null ? { ...form, ...projectDevices[editIdx] } : form,
        editIdx,
        yaml: projectYaml,
        generatedGatewayBlocks: gatewayBlocks,
        importFam14Gateway,
        importFgw14Gateway,
        pct14DetectedFam14,
        pct14DetectedFgw14,
        pct14GatewayBaseId,
        multiBusEnabled, busSystems, importBusId, writeBusId,
        writeBusPort,
        writeBusPortManual,
        writeTargetGatewayKey,
      },
    };
  };

  const showProjectMessage = (message, timeout = 10000) => {
    setProjectMsg(message);
    if (timeout > 0) setTimeout(() => setProjectMsg(""), timeout);
  };

  const prepareProjectSave = () => {
    // Saving a project also saves a valid edit of an existing device. A new
    // device still requires Add; ID detection must not create entries itself.
    const projectDevices = editIdx !== null ? prepareDeviceSave() : devices;
    if (!projectDevices) {
      setStep(2);
      showProjectMessage(t("project.invalidDeviceEdit"));
      return null;
    }
    return buildProjectDocument(projectDevices);
  };

  const acceptSavedProject = (project) => {
    // Do not replace edits made while a native Save As dialog was open.
    setDevices(current => current === devices ? project.state.devices : current);
    if (editIdx !== null) setForm(current => current === form ? project.state.form : current);
    setYaml(current => current === yaml ? project.state.yaml : current);
    setGeneratedGatewayBlocks(current => current === generatedGatewayBlocks ? project.state.generatedGatewayBlocks : current);
  };

  const handleSaveProject = async () => {
    if (!isElectron) {
      showProjectMessage(t("project.desktopSaveOnly"));
      return false;
    }
    if (!projectFilePath) return handleSaveProjectAs();
    const project = prepareProjectSave();
    if (!project) return false;
    const result = await window.electronAPI.saveProject({ project, path: projectFilePath });
    if (result?.needsSaveAs) return handleSaveProjectAs();
    if (!result?.ok) {
      showProjectMessage(t("project.saveFailed", { error: runtimeText(result?.error || t("project.unknownError")) }));
      return false;
    }
    setProjectFileName(result.fileName || projectFileName);
    acceptSavedProject(project);
    if (typeof markProjectSaved === "function") markProjectSaved(project);
    showProjectMessage(t("project.saved", { file: result.fileName || result.path }));
    return true;
  };

  const handleSaveProjectAs = async () => {
    if (!isElectron) {
      showProjectMessage(t("project.desktopSaveOnly"));
      return false;
    }
    const project = prepareProjectSave();
    if (!project) return false;
    const suggestedName = projectFileName
      ? projectFileName.replace(/\.(eedtoy|json)$/i, "")
      : `EEDTOY-${language === "en" ? "Project" : "Projekt"}-${new Date().toISOString().slice(0, 10)}`;
    const result = await window.electronAPI.saveProjectAs({
      project,
      suggestedName,
      currentFileName: projectFileName,
    });
    if (result?.canceled) return false;
    if (!result?.ok) {
      showProjectMessage(t("project.saveFailed", { error: runtimeText(result?.error || t("project.unknownError")) }));
      return false;
    }
    setProjectFileName(result.fileName || `EEDTOY-${language === "en" ? "Project" : "Projekt"}.eedtoy`);
    setProjectFilePath(result.path || "");
    acceptSavedProject(project);
    if (typeof markProjectSaved === "function") markProjectSaved(project);
    showProjectMessage(t("project.saved", { file: result.fileName || result.path }));
    return true;
  };

  const handleOpenProject = async (filePath = null) => {
    if (!isElectron) {
      showProjectMessage(t("project.desktopOpenOnly"));
      return;
    }
    const result = await window.electronAPI.openProject(typeof filePath === 'string' ? filePath : null);
    if (result?.canceled) return;
    if (!result?.ok) {
      showProjectMessage(t("project.openFailed", { error: runtimeText(result?.error || t("project.unknownError")) }));
      return;
    }

    const project = result.project || {};
    const state = project.state || {};
    const loadedGateway = state.gateway && typeof state.gateway === "object" ? { ...emptyGW, ...state.gateway } : emptyGW;
    const projectDevices = Array.isArray(state.devices) ? state.devices.map(normalizeLoadedDeviceProfile) : [];
    const loadedGateways = Array.isArray(state.extraGateways) ? state.extraGateways : [];
    const loadedImportFam14Gateway = state.importFam14Gateway === true;
    const loadedImportFgw14Gateway = state.importFgw14Gateway === true;
    const loadedPct14DetectedFam14 = Boolean(state.pct14DetectedFam14);
    const loadedPct14DetectedFgw14 = Boolean(state.pct14DetectedFgw14);
    const loadedPct14GatewayBaseId = typeof state.pct14GatewayBaseId === "string" ? state.pct14GatewayBaseId : "";
    const loadedStep = [1, 2, 3].includes(Number(state.step)) ? Number(state.step) : 1;
    const loadedEditIdx = Number.isInteger(state.editIdx) && state.editIdx >= 0 && state.editIdx < projectDevices.length
      ? state.editIdx
      : null;

    const activeLoadedGateways = loadedGateways.filter(gw => gw?.source !== "pct14-rootdevice" && gw?.source !== "pct14-fgw14");
    if (state.multiBusEnabled) {
      for (const bus of state.busSystems || []) {
        if (loadedImportFam14Gateway && bus.hasFam14) activeLoadedGateways.push({ type:"fam14", base_id:bus.base_id, source:"pct14-rootdevice" });
        if (loadedImportFgw14Gateway && bus.hasFgw14) activeLoadedGateways.push({ type:"fgw14usb", base_id:bus.base_id, source:"pct14-fgw14" });
      }
    }
    if (!state.multiBusEnabled && loadedImportFam14Gateway && loadedPct14DetectedFam14 && loadedPct14GatewayBaseId) {
      activeLoadedGateways.push({ type:"fam14", base_id:loadedPct14GatewayBaseId, source:"pct14-rootdevice" });
    }
    if (!state.multiBusEnabled && loadedImportFgw14Gateway && loadedPct14DetectedFgw14 && loadedPct14GatewayBaseId) {
      activeLoadedGateways.push({ type:"fgw14usb", base_id:loadedPct14GatewayBaseId, source:"pct14-fgw14" });
    }
    const loadedGatewayBlocks = orderedGatewayBlocks(loadedGateway, activeLoadedGateways);
    const loadedDevices = repairIncompatiblePrimaryAssignments(
      projectDevices, loadedGateway, loadedGatewayBlocks.slice(1), loadedPct14GatewayBaseId
    );
    const loadedYaml = loadedDevices.length > 0
      ? generateYaml(loadedGateway, loadedDevices, loadedGatewayBlocks.slice(1), loadedPct14GatewayBaseId, language, gatewayKey(loadedGateway))
      : "";

    setMultiBusEnabled(Boolean(state.multiBusEnabled));
    setBusSystems(Array.isArray(state.busSystems) ? state.busSystems : []);
    setImportBusId(typeof state.importBusId === "string" ? state.importBusId : "");
    setWriteBusId(typeof state.writeBusId === "string" ? state.writeBusId : "");
    setWriteGatewayConnection(null);
    setWriteBusPortManual(state.writeBusPortManual === true);
    writeConnectRequestRef.current += 1;
    setConnectingWriteGateway(false);
    if (typeof resetProjectSignatureRef !== "undefined" && resetProjectSignatureRef.current) {
      resetProjectSignatureRef.current = true;
    }
    setGateway(loadedGateway);
    // Opening another project must not offer undo into the previous project.
    if (typeof deviceUndoRef !== "undefined" && deviceUndoRef.current) {
      deviceUndoRef.current = { past: [], current: loadedDevices, future: [] };
    }
    setDevices(loadedDevices);
    setExtraGateways(loadedGateways);
    // A saved form is only meaningful while a real device is actively being edited.
    // For an empty/add form always start with a valid current database key; never
    // resurrect a stale raw EEP such as A5-04-02 as an unknown profile.
    setForm(loadedEditIdx !== null
      ? normalizeLoadedDeviceProfile({ ...loadedDevices[loadedEditIdx], ...(state.form && typeof state.form === "object" && !Array.isArray(state.form) ? state.form : {}) })
      : createEmptyForm());
    setEditIdx(loadedEditIdx);
    setYaml(loadedYaml);
    setGeneratedGatewayBlocks(loadedGatewayBlocks);
    setImportFam14Gateway(loadedImportFam14Gateway);
    setImportFgw14Gateway(loadedImportFgw14Gateway);
    setPct14DetectedFam14(loadedPct14DetectedFam14);
    setPct14DetectedFgw14(loadedPct14DetectedFgw14);
    setPct14GatewayBaseId(loadedPct14GatewayBaseId);
    setWriteBusPort(typeof state.writeBusPort === "string" ? state.writeBusPort : "");
    setWriteTargetGatewayKey(typeof state.writeTargetGatewayKey === "string" ? state.writeTargetGatewayKey : "");
    setErrors({});
    setCopied(false);
    setImportMsg("");
    setMiniSafeImportMsg("");
    setDetectMsg("");
    setLearnMsg("");
    setWriteSenderMsg("");
    setWriteSenderSummary(null);
    setWriteSenderLog([]);
    setStep(loadedStep === 3 && !loadedYaml ? 2 : loadedStep);
    setProjectFileName(result.fileName || `EEDTOY-${language === "en" ? "Project" : "Projekt"}.eedtoy`);
    setProjectFilePath(result.path || "");

    const sourceVersion = project.app_version && project.app_version !== APP_VERSION
      ? t("project.versionInfo", { source: project.app_version, current: APP_VERSION })
      : "";
    showProjectMessage(t("project.opened", { file: result.fileName, versionInfo: sourceVersion }), 14000);
  };

  projectActionsRef.current = {
    open: handleOpenProject,
    save: handleSaveProject,
    saveAs: handleSaveProjectAs,
  };
  // Communicate dirty state to Electron for close/quit confirmation.
  useEffect(() => {
    if (!isElectron || isDeviceDatabaseWindow) return;
    const signature = projectSignature(currentProjectState());
    currentProjectSignatureRef.current = signature;
    if (savedProjectSignatureRef.current == null || resetProjectSignatureRef.current) {
      savedProjectSignatureRef.current = signature;
      resetProjectSignatureRef.current = false;
    }
    const dirty = signature !== savedProjectSignatureRef.current;
    setProjectDirty(dirty);
    window.electronAPI?.setProjectDirty?.(dirty);
  }, [isElectron, isDeviceDatabaseWindow, gateway, devices, extraGateways, form, editIdx,
      importFam14Gateway, importFgw14Gateway, pct14DetectedFam14, pct14DetectedFgw14,
      pct14GatewayBaseId, multiBusEnabled, busSystems, importBusId,
      writeBusId, writeBusPort, writeBusPortManual, writeTargetGatewayKey]);


  useEffect(() => {
    const history = deviceUndoRef.current;
    if (history.current === devices) return;
    history.past.push(history.current);
    if (history.past.length > 50) history.past.shift();
    history.future = [];
    history.current = devices;
  }, [devices]);

  deviceUndoActionsRef.current = {
    undo: () => {
      const history = deviceUndoRef.current;
      if (!history.past.length) return;
      const previous = history.past.pop();
      history.future.push(history.current);
      history.current = previous;
      setDevices(previous);
      setEditIdx(null);
      setForm(createEmptyForm());
      setErrors({});
      setYaml("");
      setStep(current => current === 3 ? 2 : current);
    },
    redo: () => {
      const history = deviceUndoRef.current;
      if (!history.future.length) return;
      const next = history.future.pop();
      history.past.push(history.current);
      history.current = next;
      setDevices(next);
      setEditIdx(null);
      setForm(createEmptyForm());
      setErrors({});
      setYaml("");
      setStep(current => current === 3 ? 2 : current);
    },
  };

  useEffect(() => {
    if (!isElectron) return undefined;
    let disposed = false;

    window.electronAPI.loadDeviceDatabase?.().then((storedDatabase) => {
      if (disposed) return;
      const stored = migrateCustomDeviceDatabase(storedDatabase);
      if (JSON.stringify(stored) !== JSON.stringify(storedDatabase || {})) {
        window.electronAPI.saveDeviceDatabase?.(stored).catch(() => {});
        try { window.localStorage.setItem(DEVICE_DB_STORAGE_KEY, JSON.stringify(stored)); } catch {}
      }
      let migrated = stored;
      if (!Object.keys(stored).length) {
        // No persisted Electron device database: start from the current built-in
        // defaults. Do not resurrect an outdated database from localStorage.
        migrated = {};
        try { window.localStorage.removeItem(DEVICE_DB_STORAGE_KEY); } catch {}
      }
      EEP_DB = mergeDeviceDatabase(DEFAULT_EEP_DB, migrated);
      replaceDeviceDbEntries(Object.entries(EEP_DB).filter(([key]) => ![DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)).map(([key, value]) => ({ key, ...value })));
      setDeviceDbRevision(value => value + 1);
    }).catch(() => {});

    window.electronAPI.getLanguage().then((value) => {
      if (disposed) return;
      const next = value === "en" ? "en" : "de";
      setLanguage(next);
      storeLanguage(next);
    }).catch(() => {});

    const openExternal = (filePath) => {
      if (typeof filePath === 'string' && filePath) projectActionsRef.current.open?.(filePath);
    };
    const cleanupExternal = window.electronAPI.onExternalProjectOpen?.(openExternal);
    window.electronAPI.consumeExternalProjectPath?.().then(openExternal).catch(console.error);

    const cleanupMenu = window.electronAPI.onMenuAction((action) => {
      if (action === "new-project") window.location.reload();
      if (action === "open-project") projectActionsRef.current.open?.();
      if (action === "save-project") projectActionsRef.current.save?.();
      if (action === "save-project-as") projectActionsRef.current.saveAs?.();
      if (action === "save-project-before-close") {
        Promise.resolve(projectActionsRef.current.save?.()).then(
          ok => window.electronAPI?.reportCloseSaveResult?.(ok === true),
          () => window.electronAPI?.reportCloseSaveResult?.(false)
        );
      }
      // Explicit menu commands always target device history, independent of
      // keyboard focus (which may still be on a text field from an edit).
      if (action === "undo-devices") deviceUndoActionsRef.current.undo?.();
      if (action === "redo-devices") deviceUndoActionsRef.current.redo?.();
      if (action === "device-database") window.electronAPI?.openDeviceDatabase?.();
      if (action === "device-db-import" && isDeviceDatabaseWindow) openDeviceDatabaseImportDialog();
      if (action === "device-db-export" && isDeviceDatabaseWindow) exportDeviceDatabase();
    });
    const cleanupLanguage = window.electronAPI.onLanguageChanged((value) => {
      const next = value === "en" ? "en" : "de";
      setLanguage(next);
      storeLanguage(next);
    });
    const cleanupDeviceDatabase = window.electronAPI.onDeviceDatabaseChanged?.((customDatabase) => {
      const custom = migrateCustomDeviceDatabase(customDatabase);
      EEP_DB = mergeDeviceDatabase(DEFAULT_EEP_DB, custom);
      try {
        window.localStorage.setItem(DEVICE_DB_STORAGE_KEY, JSON.stringify(custom));
      } catch {}
      replaceDeviceDbEntries(Object.entries(EEP_DB).filter(([key]) => ![DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)).map(([key, value]) => ({ key, ...value })));
      setDeviceDbRevision(value => value + 1);
    });

    return () => {
      disposed = true;
      cleanupMenu?.();
      cleanupExternal?.();
      cleanupLanguage?.();
      cleanupDeviceDatabase?.();
    };
  }, [isElectron]);

  // Handle Ctrl+Z / Ctrl+Shift+Z in the renderer. The Electron main-menu
  // accelerator previously raced Chromium's native input undo, which could
  // consume the key without reaching our application history.
  useEffect(() => {
    if (!isElectron || isDeviceDatabaseWindow) return undefined;
    const onUndoKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "z") return;
      const active = document.activeElement;
      const editingText = active && (
        active.isContentEditable ||
        active.tagName === "TEXTAREA" ||
        (active.tagName === "INPUT" && /^(text|search|email|url|tel|number|password)$/i.test(active.type))
      );
      // Native text editing keeps its own undo/redo history.
      if (editingText) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) deviceUndoActionsRef.current.redo?.();
      else deviceUndoActionsRef.current.undo?.();
    };
    window.addEventListener("keydown", onUndoKey, true);
    return () => window.removeEventListener("keydown", onUndoKey, true);
  }, [isElectron, isDeviceDatabaseWindow]);

  useEffect(() => {
    storeLanguage(language);
  }, [language]);

  const handleScanPorts = async () => {
    if (!isElectron) return;
    const found = await window.electronAPI.listPorts();
    setPorts(found);
    if (found.length > 0) {
      setGateway(g => ({ ...g, serial_path: found.some(p => p.path === g.serial_path) ? g.serial_path : found[0].path }));
      setDetectMsg(t(found.length === 1 ? "status.serialPortsFound" : "status.serialPortsFoundPlural", { count: found.length, ports: found.map(p => p.path).join(", ") }));
    } else {
      setDetectMsg(t("status.noSerialPort"));
    }
    setTimeout(() => setDetectMsg(''), 8000);
  };

  const handleDetectBaseId = async () => {
    if (!isElectron) return;
    setDetecting(true);
    setDetectMsg(t("status.connectingGateway"));
    const gw = GATEWAY_TYPES.find(g => g.value === gateway.type);
    const baud = gw?.baud || 57600;
    const proto = gw?.proto || 'auto';
    const result = await window.electronAPI.readBaseId(gateway.serial_path, baud, proto);
    setDetecting(false);
    if (result.ok) {
      setGateway(g => ({ ...g, base_id: result.baseId, serial_path: result.portPath || g.serial_path }));
      setDetectMsg(t("status.baseIdDetected", { baseId: result.baseId, protocol: result.protocol || proto, baud: result.baudRate || baud, bridge: result.bridge ? `, ${result.bridge}` : "" }));
    } else {
      setDetectMsg("✗ " + runtimeText(result.error));
    }
    setTimeout(() => setDetectMsg(""), 8000);
  };

  const handleAutoDetectGateway = async () => {
    if (!isElectron) return;
    setDetecting(true);
    setDetectMsg(t("status.detectAllPorts"));
    const result = await window.electronAPI.detectGateway(gateway.serial_path);
    setDetecting(false);

    if (result.ports) setPorts(result.ports);

    if (result.ok) {
      const gw = result.gateway;
      setGateway(g => ({
        ...g,
        type: gw.type,
        serial_path: gw.serial_path,
        base_id: gw.base_id,
      }));
      setDetectMsg(t("status.gatewayDetected", { label: gw.label, port: gw.serial_path, baseId: gw.base_id, protocol: gw.protocol, baud: gw.baudRate, bridge: result.bridge ? `, ${result.bridge}` : "" }));
    } else {
      const tried = result.attempts?.length ? t("status.testedVariants", { count: result.attempts.length }) : "";
      setDetectMsg("✗ " + runtimeText(result.error) + tried);
    }
    setTimeout(() => setDetectMsg(""), 12000);
  };



  const handleDisconnectGateway = async () => {
    if (!isElectron) return;
    const port = (gateway.serial_path || "").trim();
    if (!port) {
      setDetectMsg(t("status.disconnectMissingPort"));
      setTimeout(() => setDetectMsg(""), 9000);
      return;
    }

    if (!["fam14", "fgw14usb"].includes(gateway.type)) {
      setDetectMsg(t("status.disconnectNotNeeded"));
      setTimeout(() => setDetectMsg(""), 9000);
      return;
    }

    setDisconnectingGateway(true);
    setDetectMsg(t("status.disconnecting"));
    const result = await window.electronAPI.disconnectGateway({
      portPath: port,
      gatewayType: gateway.type,
      baudRate: 57600,
    });
    setDisconnectingGateway(false);

    if (result.ok) {
      setWriteGatewayConnection(null);
      writeConnectRequestRef.current += 1;
      setConnectingWriteGateway(false);
      setDetectMsg(t("status.disconnectSuccess"));
    } else {
      setDetectMsg(t("status.disconnectFailed", { error: runtimeText(result.error || t("project.unknownError")) }));
    }
    setTimeout(() => setDetectMsg(""), 10000);
  };

  const showLearnMessage = (message, timeoutMs = 0, target = learnRequestRef.current?.target || "device") => {
    clearTimeout(learnMessageTimerRef.current);
    setLearnMsg(message);
    setLearnMsgTarget(target);
    if (timeoutMs > 0) learnMessageTimerRef.current = setTimeout(() => setLearnMsg(""), timeoutMs);
  };

  const finishLearnRequest = (request) => {
    if (typeof request.removeProgressListener === "function") request.removeProgressListener();
    request.removeProgressListener = null;
    if (learnRequestRef.current !== request) return;
    learnRequestRef.current = null;
    setLearningId(false);
    setLearningIdTarget("");
  };

  const runIdLearning = async (target, message, listen, onSuccess) => {
    // A ref guards rapid clicks before React has rendered the disabled state.
    if (learnRequestRef.current) return;
    const request = { id: ++learnRequestSequenceRef.current, target, canceled:false, cancelPending:false, finished:false };
    learnRequestRef.current = request;
    setLearningId(true);
    setLearningIdTarget(target);
    showLearnMessage(message);
    try {
      const result = await listen(request);
      if (learnRequestRef.current !== request || request.canceled) return;
      if (result?.canceled) {
        showLearnMessage(t("status.learnCanceled"), 8000);
      } else if (result?.ok && result.id) {
        onSuccess(result);
      } else {
        showLearnMessage("✗ " + runtimeText(result?.error || t("status.noDeviceId")), 12000);
      }
    } catch (error) {
      if (learnRequestRef.current === request && !request.canceled) {
        showLearnMessage("✗ " + runtimeText(error?.message || t("status.noDeviceId")), 12000);
      }
    } finally {
      request.finished = true;
      if (typeof request.removeProgressListener === "function") request.removeProgressListener();
      request.removeProgressListener = null;
      if (!request.cancelPending) finishLearnRequest(request);
    }
  };

  const handleCancelLearnDeviceId = async () => {
    const request = learnRequestRef.current;
    if (!request || request.cancelPending) return;
    // Suppress late success/progress immediately, then wait for the actual
    // receiver to stop and release its COM port before enabling another search.
    request.canceled = true;
    request.cancelPending = true;
    if (typeof request.removeProgressListener === "function") request.removeProgressListener();
    request.removeProgressListener = null;
    setCancelingLearnId(true);
    showLearnMessage(t("status.learnCanceling"));
    try {
      const result = await window.electronAPI.cancelLearnDeviceId(request.id);
      if (!result?.ok) throw new Error(result?.error || t("project.unknownError"));
      if (learnRequestRef.current === request) {
        finishLearnRequest(request);
        showLearnMessage(t("status.learnCanceled"), 8000, request.target);
      }
    } catch (error) {
      if (learnRequestRef.current === request) {
        showLearnMessage(t("status.learnCancelFailed", { error:runtimeText(error?.message || t("project.unknownError")) }), 12000);
        if (request.finished) finishLearnRequest(request);
      }
    } finally {
      request.cancelPending = false;
      setCancelingLearnId(false);
    }
  };

  useEffect(() => () => {
    clearTimeout(learnMessageTimerRef.current);
    const request = learnRequestRef.current;
    if (!request) return;
    request.canceled = true;
    learnRequestRef.current = null;
    if (typeof request.removeProgressListener === "function") request.removeProgressListener();
    Promise.resolve(window.electronAPI?.cancelLearnDeviceId?.(request.id)).catch(() => {});
  }, []);

  const handleLearnDeviceId = async () => {
    if (!isElectron) {
      showLearnMessage(t("status.learnDesktopOnly"));
      return;
    }
    if (!gateway.serial_path?.trim()) {
      showLearnMessage(t("status.learnMissingPort"));
      return;
    }
    const learnFilter = idLearningFilterForProfile(form.eep);
    return runIdLearning("device", t(learnFilter ? "status.learningRadioSensor" : "status.learning"),
      request => window.electronAPI.learnDeviceId(gateway.serial_path, gateway.type, 20000, request.id, learnFilter),
      result => {
        setForm(f => ({ ...f, dev_id: result.id }));
        showLearnMessage(t("status.deviceIdDetected", { id:result.id }), 10000);
      });
  };

  const handleLearnFts14emBaseId = async () => {
    if (!isElectron) {
      showLearnMessage(t("status.learnDesktopOnly"));
      return;
    }
    if (!gateway.serial_path?.trim()) {
      showLearnMessage(t("status.learnMissingPort"));
      return;
    }
    if (!["fam14", "fgw14usb"].includes(String(gateway.type || "").toLowerCase())) {
      showLearnMessage(language === "en"
        ? "✗ FTS14EM telegrams are available only through the ELTAKO RS485 bus (FGW14-USB/FAM14)."
        : "✗ FTS14EM-Telegramme sind nur über den ELTAKO-RS485-Bus (FGW14-USB/FAM14) verfügbar.");
      return;
    }
    const selectedProfile = profileFor(form.eep);
    if (String(selectedProfile.device_family || "").toUpperCase() !== "FTS14EM") return handleLearnDeviceId();

    return runIdLearning("device", language === "en"
      ? "Press the same button connected to E1 five times. Detected presses: 0/5"
      : "Dieselbe an E1 angeschlossene Taste fünfmal drücken. Erkannte Betätigungen: 0/5",
      request => {
        if (window.electronAPI.onFts14emLearnProgress) {
          request.removeProgressListener = window.electronAPI.onFts14emLearnProgress(progress => {
            if (learnRequestRef.current !== request || request.canceled || progress?.requestId !== request.id) return;
            const count = Math.min(5, Number(progress?.count || 0));
            const id = progress?.id ? ` (${progress.id})` : "";
            showLearnMessage(language === "en"
              ? `Press the same E1 button five times. Detected presses: ${count}/5${id}`
              : `Dieselbe E1-Taste fünfmal drücken. Erkannte Betätigungen: ${count}/5${id}`);
          });
        }
        return window.electronAPI.learnFts14emBaseId(gateway.serial_path, gateway.type, 30000, request.id);
      },
      result => {
        const detectedId = normalizeId(result.id);
        const duplicateIndex = devices.findIndex(existing =>
          String(existing.device_family || profileFor(existing.eep).device_family || "").toUpperCase() === "FTS14EM" &&
          normalizeId(existing.dev_id) === detectedId
        );
        if (duplicateIndex >= 0) {
          setForm(f => ({ ...f, dev_id: detectedId }));
          showLearnMessage(language === "en"
            ? `✗ FTS14EM base ID ${detectedId} is already present. Nothing was added.`
            : `✗ Die FTS14EM-Basis-ID ${detectedId} ist bereits vorhanden. Es wurde nichts hinzugefügt.`, 15000);
          return;
        }
        // Detection only fills the form. The user must explicitly confirm by
        // clicking Add, so noisy bus traffic can never create entries by itself.
        setForm(f => ({ ...f, dev_id: detectedId, id_range: fts14emRangeForBaseId(detectedId) || f.id_range || "1" }));
        setErrors({});
        showLearnMessage(t("status.deviceIdDetected", { id:detectedId }), 20000);
      });
  };

  const handleLearnF4usmPhysicalId = async () => {
    if (!isElectron) {
      showLearnMessage(t("status.learnDesktopOnly"), 0, "battery");
      return;
    }
    if (!gateway.serial_path?.trim()) {
      showLearnMessage(t("status.learnMissingPort"), 0, "battery");
      return;
    }
    const learnFilter = idLearningFilterForProfile(profileFor(form.eep).battery_eep || "A5-07-01");
    return runIdLearning("battery", language === "en"
      ? "Set all jumpers and press E2 now. Waiting for the F4USM61B battery ID..."
      : "Alle Jumper stecken und jetzt E2 betätigen. Warte auf die F4USM61B-Batterie-ID ...",
      request => window.electronAPI.learnDeviceId(gateway.serial_path, gateway.type, 30000, request.id, learnFilter),
      result => {
        setForm(f => ({ ...f, physical_unique_id: result.id }));
        showLearnMessage(language === "en" ? `Battery ID detected: ${result.id}` : `Batterie-ID erkannt: ${result.id}`, 12000);
      });
  };

  const profile = profileFor(form.eep);

  const changeEep = (eep) => {
    const p = profileFor(eep);
    const family = String(p.device_family || "").toUpperCase();
    const isF4usm = family === "F4USM61B";
    const isFsm60b = fsm60bModeForDevice({ eep }) > 0;
    const isFts14em = family === "FTS14EM";
    const isFwg14ms = family === "FWG14MS";
    const operatingMode = isFsm60b ? fsm60bModeForDevice({ eep }) : (isF4usm ? Number(p.operating_mode || 0) : (isFts14em ? String(p.operating_mode || "UT").toUpperCase() : 0));
    setForm(f => ({
      ...f,
      eep,
      profile_key: eep,
      // The former entity-domain override is only valid for its old profile.
      // A newly selected device type starts with the database platform.
      platform_override: "",
      ftr_model: isFtrRoomControllerDevice({ eep }) ? ftrModelForDevice(f) : "",
      device_type: isFtrRoomControllerDevice({ eep }) ? ftrModelForDevice(f) : (p.device_type || ""),
      device_class: p.default_dc ?? "",
      sender_eep: p.sender_eep ?? "",
      sender_id: p.needs_sender ? (f.sender_id || autoSenderIdForGateway(gateway, devices)) : "",
      // Snapshot all F4USM61B mode metadata into the device form. This avoids
      // stale values (for example operating_mode 6) surviving a profile change.
      device_family: isFsm60b ? "FSM60B" : (isF4usm ? "F4USM61B" : (isFts14em ? "FTS14EM" : (isFwg14ms ? "FWG14MS" : ""))),
      operating_mode: operatingMode,
      id_range: isFts14em ? (f.id_range || "1") : "1",
      dev_id: isFts14em
        ? (f.dev_id || fts14emBaseIdForRange(f.id_range || "1"))
        : (isFwg14ms ? fwg14msReceiveIdForNewProfile(f) : f.dev_id),
      fwg14ms_id_range: isFwg14ms
        ? fwg14msRangeForReceiveId(fwg14msReceiveIdForNewProfile(f)) : "1",
      bus_address: isFwg14ms ? String(f.bus_address || "") : "",
      id_count: isF4usm ? Number(p.id_count || (operatingMode === 1 ? 1 : 2)) : undefined,
      channels: isF4usm ? Number(p.channels || (operatingMode === 1 ? 1 : 2)) : undefined,
      invert: false,
      battery_status: isF4usm ? Boolean(p.battery_status) : false,
      battery_eep: isF4usm ? String(p.battery_eep || "") : "",
      physical_unique_id: isF4usm && [1, 2, 4, 5, 7].includes(operatingMode) ? f.physical_unique_id : "",
      f2l14_mode: family === "F2L14" ? String(f.f2l14_mode || p.f2l14_mode || "exclusive") : "exclusive",
      heating_control_mode: "ha_external",
      pwm_period_seconds: Number(p.pwm_period_seconds || 120),
    }));
    setErrors({});
  };

  const validate = (f) => {
    const e = {};
    if (!f.name.trim()) e.name = t("validation.required");
    if (!f.dev_id.trim()) e.dev_id = t("validation.required");
    else if (!/^[0-9a-fA-F]{2}(-[0-9a-fA-F]{2}){3}$/.test(f.dev_id.trim()))
      e.dev_id = "Format: FF-AA-BB-CC";
    const selectedProfile = profileFor(f.eep);
    if (String(selectedProfile.device_family || "").toUpperCase() === "FTS14EM" && !addFts14emInputOffset(f.dev_id, 0)) {
      e.dev_id = language === "en"
        ? "Use an FTS14EM E1 base ID from 00-00-10-01 to 00-00-14-01."
        : "Eine FTS14EM-E1-Basis-ID von 00-00-10-01 bis 00-00-14-01 verwenden.";
    }
    if (String(selectedProfile.device_family || "").toUpperCase() === "FWG14MS" && String(f.bus_address || "").trim() && !normalizeId(f.bus_address)) {
      e.bus_address = "Format: FF-AA-BB-CC";
    }
    const selectedMode = Number(selectedProfile.operating_mode || 0);
    if (String(selectedProfile.device_family || "").toUpperCase() === "F4USM61B" && [1, 2, 4, 5, 7].includes(selectedMode)) {
      if (!String(f.physical_unique_id || "").trim()) e.physical_unique_id = language === "en" ? "Learn or enter the battery ID." : "Batterie-ID einlernen oder eingeben.";
      else if (!/^[0-9a-fA-F]{2}(-[0-9a-fA-F]{2}){3}$/.test(String(f.physical_unique_id).trim())) e.physical_unique_id = "Format: FF-AA-BB-CC";
    }
    // A separate operating-mode sender is optional, but must belong to the
    // selected radio/Series-14 controller gateway when explicitly provided.
    if (isSeries14HeatingActuator(f) || isFhk61RadioThermostat(f)) {
      const modeText = String(f.operating_mode_sender_id || "").trim();
      if (modeText) {
        if (!normalizeId(modeText)) {
          e.operating_mode_sender_id = "Format: FF-AA-BB-CC";
        } else {
          const gateways = orderedGatewayBlocks(gateway, buildActiveExtraGateways());
          const key = f.export_gateway_key || gatewayKey(gateway);
          const selected = gateways.find(item => gatewayKey(item) === key);
          if (!selected || !operatingModeSenderFitsGateway(modeText, selected)) {
            e.operating_mode_sender_id = language === "en"
              ? "Operating-mode sender ID does not belong to the selected gateway/Base-ID."
              : "Betriebsarten-Sender-ID gehört nicht zur gewählten Gateway-/Base-ID.";
          }
        }
      }
    }
    if (selectedProfile.pwm_mode === "direct") {
      const period = Number(f.pwm_period_seconds ?? selectedProfile.pwm_period_seconds ?? 120);
      if (!Number.isInteger(period) || period < 10 || period > 1000 || period % 10 !== 0) {
        e.pwm_period_seconds = language === "en"
          ? "PWM period must be 10–1000 seconds, in steps of 10."
          : "PWM-Basiszeit muss 10–1000 Sekunden in 10-Sekunden-Schritten betragen.";
      }
    }
    if (profile.needs_sender) {
      if (!f.sender_id.trim()) {
        const hasSenderBase = ["fam14", "fgw14usb"].includes(gateway.type) || Boolean(normalizeId(gateway.base_id));
        e.sender_id = t(hasSenderBase ? "validation.senderIdsExhausted" : "validation.senderBaseIdMissing");
      }
      else if (!/^[0-9a-fA-F]{2}(-[0-9a-fA-F]{2}){3}$/.test(f.sender_id.trim()))
        e.sender_id = "Format: FF-AA-BB-CC";
    }
    return e;
  };

  const prepareDeviceSave = () => {
    const autoSender = profile.needs_sender ? autoSenderIdForGateway(gateway, devices) : "";
    const selectedFamily = String(profile.device_family || "").toUpperCase();
    const isF4usmProfile = selectedFamily === "F4USM61B";
    const isFsm60bProfile = fsm60bModeForDevice(form) > 0;
    const isFts14emProfile = selectedFamily === "FTS14EM";
    const isFwg14msProfile = selectedFamily === "FWG14MS";
    const selectedOperatingMode = isFsm60bProfile
      ? fsm60bModeForDevice(form)
      : (isF4usmProfile
        ? Number(profile.operating_mode || form.operating_mode || 0)
        : (isFts14emProfile ? String(profile.operating_mode || form.operating_mode || "UT").toUpperCase() : 0));
    const entry = {
      ...form,
      profile_key: form.eep,
      sender_id: profile.needs_sender ? (form.sender_id.trim() || autoSender) : "",
      sender_eep: profile.needs_sender ? (form.sender_eep || profile.sender_eep || "") : "",
      platform: effectivePlatformForDevice(form, profile),
      platform_override: supportsLightSwitchSelection(profile) &&
        ["light", "switch"].includes(String(form.platform_override || ""))
          ? (String(form.platform_override) === String(profile.platform) ? "" : form.platform_override)
          : "",
      ftr_model: isFtrRoomControllerDevice(form) ? ftrModelForDevice(form) : "",
      device_type: isFtrRoomControllerDevice(form) ? ftrModelForDevice(form) : (profile.device_type || ""),
      model: profile.eltako || form.model || "",
      eltako: profile.eltako || form.eltako || "",
      dev_id: form.dev_id,
      device_family: isFsm60bProfile ? "FSM60B" : (isF4usmProfile ? "F4USM61B" : (isFts14emProfile ? "FTS14EM" : (isFwg14msProfile ? "FWG14MS" : (form.device_family || "")))),
      operating_mode: selectedOperatingMode,
      id_range: isFts14emProfile ? String(form.id_range || fts14emRangeForBaseId(form.dev_id) || "1") : form.id_range,
      fwg14ms_id_range: isFwg14msProfile
        ? fwg14msRangeForReceiveId(form.dev_id) : form.fwg14ms_id_range,
      bus_address: isFwg14msProfile ? normalizeId(form.bus_address) : form.bus_address,
      id_count: isF4usmProfile ? Number(form.id_count ?? profile.id_count ?? (selectedOperatingMode === 1 ? 1 : 2)) : (isFts14emProfile ? 10 : form.id_count),
      channels: isF4usmProfile ? Number(form.channels ?? profile.channels ?? (selectedOperatingMode === 1 ? 1 : 2)) : form.channels,
      invert: isF4usmProfile ? false : Boolean(form.invert),
      battery_status: isF4usmProfile ? Boolean(profile.battery_status) : Boolean(form.battery_status),
      battery_eep: isF4usmProfile ? String(profile.battery_eep || "") : String(form.battery_eep || ""),
      f2l14_mode: selectedFamily === "F2L14" ? String(form.f2l14_mode || profile.f2l14_mode || "exclusive") : String(form.f2l14_mode || "exclusive"),
      heating_control_mode: String(form.heating_control_mode || "ha_external"),
      operating_mode_sender_id: normalizeId(form.operating_mode_sender_id),
      pwm_period_seconds: Number(form.pwm_period_seconds ?? profile.pwm_period_seconds ?? 120),
      pwm_mode: String(profile.pwm_mode || ""),
    };
    const e = validate(entry);
    const duplicateIndex = devices.findIndex((existing, index) =>
      index !== editIdx && duplicateDeviceKey(existing) && duplicateDeviceKey(existing) === duplicateDeviceKey(entry)
    );
    // The FHK61SSR PWM-learning mode disables its built-in temperature
    // regulation. Prevent accidental simultaneous profiles for one physical
    // actuator, even though their EEPs (A5-10-06 / A5-38-08) differ.
    if (String(entry.device_type || "").toUpperCase().includes("FHK61SSR")) {
      const conflict = devices.find((existing,index) => index !== editIdx
        && normalizeId(existing.dev_id) === normalizeId(entry.dev_id)
        && normalizeId(entry.dev_id)
        && String(deviceTypeForDevice(existing) || "").toUpperCase().includes("FHK61SSR")
        && String(existing.eep || "") !== String(entry.eep || ""));
      if (conflict) {
        e.dev_id = language === "en"
          ? "FHK61SSR cannot use temperature and direct-PWM profiles at the same time."
          : "FHK61SSR darf nicht gleichzeitig als Temperaturregler und Direkt-PWM-Aktor konfiguriert werden.";
      }
    }
    if (duplicateIndex >= 0) {
      e.dev_id = isFbhOperatingMode(entry)
        ? t("validation.duplicateFbh", { name: devices[duplicateIndex].name })
        : t("validation.duplicateDevice", { eep: exportEepForDevice(entry), name: devices[duplicateIndex].name });
    }
    if (Object.keys(e).length) { setErrors(e); return; }
    setErrors({});

    // Saving an actuator configuration never writes to the physical bus.
    // Mark changes to programming-relevant fields as pending; changes to
    // presentation-only fields (name/room) do not require bus programming.
    if (editIdx !== null && isPct14ImportedDevice(entry)) {
      const previous = devices[editIdx];
      const type = String(deviceTypeForDevice(entry) || "").toUpperCase();
      const heating = /FHK14|F4HK14|FAE14LPR|FAE14SSR/.test(type);
      const previousMode = String(previous?.heating_control_mode || "ha_external");
      const nextMode = String(entry.heating_control_mode || "ha_external");
      const programmingFields = ["sender_id", "sender_eep", "channel", "f2l14_mode", "device_type", "operating_mode_sender_id"];
      const changed = programmingFields.some(field =>
        String(previous?.[field] ?? "") !== String(entry[field] ?? "")
      ) || (heating && previousMode !== nextMode);
      if (changed) {
        entry.sender_programming_pending = true;
        entry.actuator_settings_pending = true;
      }
      if (heating && previousMode !== nextMode) {
        entry.programmed_heating_control_mode =
          previous.programmed_heating_control_mode || previousMode;
      }
    }

    const nextDevices = editIdx !== null
      ? devices.map((x,i) => i===editIdx ? entry : x)
      : [...devices, { ...entry, export_gateway_key: defaultExportGatewayForDevice(
          entry, gateway, buildActiveExtraGateways(), pct14GatewayBaseId
        ) }];
    return nextDevices;
  };

  const handleAdd = () => {
    const nextDevices = prepareDeviceSave();
    if (!nextDevices) return;
    setDevices(nextDevices);

    if (editIdx !== null) setEditIdx(null);

    const nextEmpty = createEmptyForm(form.eep);
    const nextProfile = profileFor(nextEmpty.eep);
    if (nextProfile.needs_sender) {
      nextEmpty.sender_eep = nextProfile.sender_eep ?? "";
      nextEmpty.sender_id = autoSenderIdForGateway(gateway, nextDevices);
    }
    setForm(nextEmpty);
  };



  const handleImportFam14GatewayToggle = (checked) => {
    setImportFam14Gateway(checked);
    setExtraGateways(existing => {
      let next = existing.filter(gw => gw.source !== "pct14-rootdevice");
      if (checked && pct14DetectedFam14 && pct14GatewayBaseId) {
        next = [...next, { type:"fam14", base_id:pct14GatewayBaseId, source:"pct14-rootdevice" }];
      }
      return next;
    });
    if (checked && pct14DetectedFam14 && pct14GatewayBaseId) {
      setDevices(current => repairIncompatiblePrimaryAssignments(
        current, gateway, [{ type:"fam14", base_id:pct14GatewayBaseId },
          ...buildActiveExtraGateways()], pct14GatewayBaseId
      ));
    }
  };

  const handleImportFgw14GatewayToggle = (checked) => {
    setImportFgw14Gateway(checked);
    setExtraGateways(existing => {
      let next = existing.filter(gw => gw.source !== "pct14-fgw14");
      if (checked && pct14DetectedFgw14 && pct14GatewayBaseId) {
        next = [...next, { type:"fgw14usb", base_id:pct14GatewayBaseId, source:"pct14-fgw14" }];
      }
      return next;
    });
    if (checked && pct14DetectedFgw14 && pct14GatewayBaseId) {
      setDevices(current => repairIncompatiblePrimaryAssignments(
        current, gateway, [{ type:"fgw14usb", base_id:pct14GatewayBaseId },
          ...buildActiveExtraGateways()], pct14GatewayBaseId
      ));
    }
  };

  const readTextFileUtf8 = async (file) => {
    const buffer = await file.arrayBuffer();
    return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  };

  const analyzeMiniSafeText = (value) => {
    const source = String(value || "");
    setMiniSafeText(source);
    setMiniSafeError("");
    try {
      const preview = parseMiniSafeDevices(source);
      if (!preview.length) throw new Error("minisafe.noDevices");
      setMiniSafePreview(preview);
    } catch (error) {
      setMiniSafePreview([]);
      const key = String(error?.message || "minisafe.invalid");
      setMiniSafeError(t(key.startsWith("minisafe.") ? key : "minisafe.invalid"));
    }
  };

  const handleMiniSafeFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMiniSafeFileName(file.name);
    try {
      analyzeMiniSafeText(await readTextFileUtf8(file));
    } catch (_error) {
      setMiniSafePreview([]);
      setMiniSafeError(t("minisafe.fileError"));
    }
  };

  const pasteMiniSafeClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText();
      setMiniSafeFileName("");
      analyzeMiniSafeText(value);
    } catch (_error) {
      setMiniSafeError(t("minisafe.clipboardError"));
    }
  };

  const updateMiniSafePreview = (index, changes) => {
    setMiniSafePreview(rows => rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...changes } : row));
  };

  const importMiniSafeDevices = () => {
    const selectedRows = miniSafePreview.filter(row => row.selected && EEP_DB[row.profileKey]);
    let nextDevices = [...devices];
    let imported = 0;
    let duplicates = 0;
    for (const row of selectedRows) {
      const selectedProfile = EEP_DB[row.profileKey];
      const entry = {
        ...createEmptyForm(row.profileKey),
        name:row.name || row.deviceText || row.dev_id,
        dev_id:row.dev_id,
        room:row.room,
        eep:row.profileKey,
        profile_key:row.profileKey,
        platform:selectedProfile.platform || "sensor",
        device_class:selectedProfile.default_dc || "",
        sender_id:"",
        sender_eep:selectedProfile.needs_sender ? (selectedProfile.sender_eep || "") : "",
        device_type:selectedProfile.device_type || "",
        model:row.deviceText || selectedProfile.eltako || "",
        eltako:row.deviceText || selectedProfile.eltako || "",
        source_device_type:row.deviceText,
        source:"minisafe2",
      };
      const duplicate = nextDevices.some(existing =>
        duplicateDeviceKey(existing) && duplicateDeviceKey(existing) === duplicateDeviceKey(entry)
      );
      if (duplicate) {
        duplicates += 1;
        continue;
      }
      if (selectedProfile.needs_sender) {
        entry.sender_id = miniSafeUseSenderIds ? normalizeMiniSafeSenderId(row.sender_id) : autoSenderIdForGateway(gateway, nextDevices);
        if (!entry.sender_id) {
          setMiniSafeError(t(miniSafeUseSenderIds ? `minisafe.sender${row.senderIssue === "ambiguous" ? "Ambiguous" : row.senderIssue === "invalid" ? "Invalid" : "Missing"}` : "minisafe.senderUnavailable", { name:entry.name, id:entry.dev_id }));
          return;
        }
        if (miniSafeUseSenderIds) entry.sender_id_source = "minisafe2";
      }
      nextDevices.push(entry);
      imported += 1;
    }
    setDevices(nextDevices);
    setMiniSafeOpen(false);
    setMiniSafeImportMsg(t("minisafe.imported", { count:imported, duplicates }));
    setTimeout(() => setMiniSafeImportMsg(""), 12000);
  };

  const handleMultiBusToggle = (checked) => {
    if (!checked && devices.some(d => d.bus_system_id)) {
      setImportMsg(t("multibus.keepAssignments")); return;
    }
    if (checked && gateway.type !== "fam-usb") {
      setImportMsg(t("multibus.famUsbRequired")); return;
    }
    if (checked && devices.some(isPct14ImportedDevice)) {
      const base = normalizeId(pct14GatewayBaseId);
      if (!base) { setImportMsg(t("multibus.invalidBase")); return; }
      const bus = { id:"bus-1", name:t("multibus.firstBus"), base_id:base, hasFam14:pct14DetectedFam14, hasFgw14:pct14DetectedFgw14 };
      // Preserve effective radio sender IDs of existing projects on opt-in.
      setDevices(devices.map(d => isPct14ImportedDevice(d) ? { ...d, bus_system_id:bus.id, bus_base_id:base,
        sender_id:profileFor(d.eep).needs_sender ? senderIdForGateway(d, gateway, base) : d.sender_id } : d));
      setBusSystems([bus]); setImportBusId(bus.id); setWriteBusId(bus.id);
    }
    setMultiBusEnabled(checked); setYaml(""); setGeneratedGatewayBlocks([]);
  };

  const handlePct14Import = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const text = await readTextFileUtf8(file);
      const result = parsePct14Xml(text, gateway.base_id, {
        includeFam14Gateway: importFam14Gateway,
        includeFgw14Gateway: importFgw14Gateway,
      }, language);
      if (multiBusEnabled) {
        const base = normalizeId(result.baseId);
        if (!base) throw new Error(t("multibus.invalidBase"));
        const selected = busSystems.find(bus => bus.id === importBusId);
        if (selected?.base_id && normalizeId(selected.base_id) !== base) throw new Error(t("multibus.baseMismatch"));
        const sameBase = busSystems.find(bus => normalizeId(bus.base_id) === base);
        if (sameBase && sameBase.id !== selected?.id) throw new Error(t("multibus.duplicateBase"));
        const bus = { ...(selected || { id:`bus-${Date.now()}`, name:t("multibus.busNumber", { count:busSystems.length + 1 }) }),
          base_id:base, hasFam14:Boolean(result.hasFam14Gateway), hasFgw14:Boolean(result.hasFgw14Gateway) };
        const available = [
          ...buildActiveExtraGateways(),
          ...(importFam14Gateway && bus.hasFam14
            ? [{ type:"fam14", base_id:base, source:"pct14-rootdevice" }] : []),
          ...(importFgw14Gateway && bus.hasFgw14
            ? [{ type:"fgw14usb", base_id:base, source:"pct14-fgw14" }] : []),
        ];
        const next = assignPct14BusDevices(devices, result.devices, bus, gateway, available);
        setDevices(next);
        setBusSystems(existing => [...existing.filter(item => item.id !== bus.id), bus]);
        setImportBusId(bus.id);
        if (!writeBusId) setWriteBusId(bus.id);
        setYaml(""); setGeneratedGatewayBlocks([]);
        setImportMsg(t("multibus.imported", { count:next.length - devices.length, name:bus.name, base }));
        return;
      }
      setPct14DetectedFam14(Boolean(result.hasFam14Gateway));
      setPct14DetectedFgw14(Boolean(result.hasFgw14Gateway));
      setPct14GatewayBaseId(result.baseId || "");
      if (result.baseId && !gateway.base_id && gateway.type === "fam14" && !importFam14Gateway) {
        setGateway(g => ({ ...g, base_id: result.baseId }));
      }
      setExtraGateways(existing => {
        // PCT14-importierte Gateways werden bei jedem Import neu aus der XML-Option gebildet.
        // Damit wirkt die Checkbox zuverlässig: Ist sie aus, wird ein zuvor importiertes FAM14
        // aus dem YAML-Export wieder entfernt. Manuell/anderweitig gesetzte Gateways bleiben erhalten.
        const merged = existing.filter(gw => gw.source !== "pct14-rootdevice" && gw.source !== "pct14-fgw14");
        for (const gw of (result.extraGateways || [])) {
          if (!merged.some(x => x.type === gw.type && (x.base_id || "") === (gw.base_id || ""))) merged.push(gw);
        }
        return merged;
      });
      if (!result.devices.length) {
        setImportMsg(t("import.noSupportedDevices", { file: file.name }));
        return;
      }
      setDevices(existing => reconcilePct14ImportedDevices(
        existing, result.devices, gateway, result.baseId,
        [...buildActiveExtraGateways(), ...(result.extraGateways || [])]
      ));
      const unsupportedText = result.unsupported.length ? t("import.notImported", { devices: `${[...new Set(result.unsupported)].slice(0, 8).join(", ")}${result.unsupported.length > 8 ? " …" : ""}` }) : "";
      const senderText = result.missingSender ? t("import.missingSender", { count: result.missingSender }) : "";
      const importNoun = t(result.devices.length === 1 ? "import.oneDeviceChannel" : "import.manyDevicesChannels");
      setImportMsg(t("import.success", { count: result.devices.length, noun: importNoun, file: file.name, baseId: result.baseId ? t("import.baseIdInfo", { baseId: result.baseId }) : "", sender: senderText, unsupported: unsupportedText }));
      setTimeout(() => setImportMsg(""), 20000);
    } catch (err) {
      setImportMsg(t("import.failed", { error: String(err.message || "").startsWith("multibus.") ? t(err.message) : runtimeText(err.message || err) }));
    }
  };

  const handleEdit   = (i) => { setForm(normalizeLoadedDeviceProfile(devices[i])); setEditIdx(i); setErrors({}); window.scrollTo({top:0,behavior:"smooth"}); };
  const handleDelete = (i) => { setDevices(d => d.filter((_,j)=>j!==i)); if(editIdx===i){setEditIdx(null);setForm(createEmptyForm());} };
  const handleDeleteAllDevices = () => {
    if (!devices.length) return;
    const ok = window.confirm(t("import.deleteConfirm", { count: devices.length }));
    if (!ok) return;
    setDevices([]);
    setEditIdx(null);
    setForm(createEmptyForm());
    setErrors({});
    setImportMsg(t("import.listCleared"));
    setTimeout(() => setImportMsg(""), 6000);
  };

  const buildActiveExtraGateways = () => {
    const active = extraGateways.filter(gw => gw.source !== "pct14-rootdevice" && gw.source !== "pct14-fgw14");
    if (multiBusEnabled) {
      for (const bus of busSystems) {
        if (importFam14Gateway && bus.hasFam14) active.push({ type:"fam14", base_id:bus.base_id, source:"pct14-rootdevice" });
        if (importFgw14Gateway && bus.hasFgw14) active.push({ type:"fgw14usb", base_id:bus.base_id, source:"pct14-fgw14" });
      }
      return active;
    }
    if (importFam14Gateway && pct14DetectedFam14 && pct14GatewayBaseId) {
      active.push({ type:"fam14", base_id:pct14GatewayBaseId, source:"pct14-rootdevice" });
    }
    if (importFgw14Gateway && pct14DetectedFgw14 && pct14GatewayBaseId) {
      active.push({ type:"fgw14usb", base_id:pct14GatewayBaseId, source:"pct14-fgw14" });
    }
    return active;
  };

  // Keep an already generated YAML preview in the selected UI language.
  // Without this, changing the language only translated the controls while
  // the YAML header and explanatory comments remained in the previous language.
  useEffect(() => {
    if (!yaml || devices.length === 0) return;
    const snapshot = generatedGatewayBlocks.length
      ? generatedGatewayBlocks
      : orderedGatewayBlocks(gateway, buildActiveExtraGateways());
    const [snapshotPrimary, ...snapshotExtras] = snapshot;
    setYaml(generateYaml(snapshotPrimary || gateway, devices, snapshotExtras, pct14GatewayBaseId, language, gatewayKey(gateway)));
  }, [language]);

  const handleDeviceGatewaySelection = (index, targetKey) => {
    const choices = orderedGatewayBlocks(gateway, buildActiveExtraGateways());
    const target = choices.find(item => gatewayKey(item) === targetKey);
    const device = devices[index];
    if (!device || (targetKey && (!target || !gatewayCanExportDevice(device, target, pct14GatewayBaseId)))) return;
    setDevices(current => current.map((item, i) =>
      i === index ? assignDeviceExportGateway(item, targetKey, gatewayKey(gateway), pct14GatewayBaseId) : item
    ));
    setYaml("");
    setGeneratedGatewayBlocks([]);
    setWriteSenderSummary(null);
  };

  const handleGenerate = () => {
    const normalized = normalizeFksSenderAssignments(gateway, devices, pct14GatewayBaseId);
    const gatewaySnapshot = orderedGatewayBlocks(gateway, buildActiveExtraGateways()).map(gw => ({ ...gw }));
    const [snapshotPrimary, ...snapshotExtras] = gatewaySnapshot;
    const activeChoices = gatewaySnapshot.filter(gw => normalized.devices.some(d =>
      exportGatewayForDevice(d, gatewayKey(gateway)) === gatewayKey(gw) &&
      gatewayCanExportDevice(d, gw, pct14GatewayBaseId)
    ));
    if (!activeChoices.length) {
      setImportMsg(t("routing.noExportableDevices"));
      return;
    }
    if (normalized.changed || normalized.devices.length !== devices.length) setDevices(normalized.devices);
    const missingRoutes = normalized.devices.filter(device => {
      const selectedKey = exportGatewayForDevice(device, gatewayKey(gateway));
      if (!selectedKey) return false; // Explicitly excluded from YAML
      return !gatewaySnapshot.some(gw =>
        gatewayKey(gw) === selectedKey &&
        gatewayCanExportDevice(device, gw, pct14BaseIdForDevice(device, pct14GatewayBaseId))
      );
    });
    if (missingRoutes.length) {
      setImportMsg(t("routing.invalidExportRoute", { count: missingRoutes.length }));
      return;
    }
    const pending = pendingSenderDevices(normalized.devices, gatewayKey(gateway), pct14GatewayBaseId);
    if (pending.length && !window.confirm(t("routing.beforeYaml", { count: pending.length }))) return;
    setGeneratedGatewayBlocks(gatewaySnapshot);
    setYaml(generateYaml(snapshotPrimary || gateway, normalized.devices, snapshotExtras, pct14GatewayBaseId, language, gatewayKey(gateway)));
    setStep(3);
  };
  const handleCopy = () => { navigator.clipboard.writeText(yaml); setCopied(true); setTimeout(()=>setCopied(false),2000); };
  const handleDL   = () => {
    const b = new Blob([yaml],{type:"text/yaml"});
    const u = URL.createObjectURL(b);
    const a = document.createElement("a"); a.href=u; a.download="eltako_config.yaml"; a.click();
    URL.revokeObjectURL(u);
  };

  const currentGatewayBlocks = orderedGatewayBlocks(gateway, buildActiveExtraGateways());
  const activeGatewayBlocks = yaml && generatedGatewayBlocks.length
    ? generatedGatewayBlocks
    : currentGatewayBlocks;
  const selectedWriteBus = busSystems.find(bus => bus.id === writeBusId);
  const programmingGatewayBlocks = multiBusEnabled
    ? activeGatewayBlocks.filter(gw => gw.type === "fam-usb" || normalizeId(gw.base_id) === normalizeId(selectedWriteBus?.base_id))
    : activeGatewayBlocks;
  const senderProgrammingEntries = multiBusEnabled && !selectedWriteBus ? []
    : buildSenderProgrammingEntries(devices, programmingGatewayBlocks, selectedWriteBus?.base_id || pct14GatewayBaseId, multiBusEnabled ? writeBusId : "", gatewayKey(gateway));
  const senderGatewaySummary = activeGatewayBlocks
    .map(gw => `${gw.type}${gw.base_id ? ` (${gw.base_id})` : ""}`)
    .join(" · ");
  const hasRs485Gateway = multiBusEnabled ? Boolean(selectedWriteBus)
    : pct14DetectedFam14 || pct14DetectedFgw14 || activeGatewayBlocks.some(gw => ["fam14", "fgw14usb"].includes(gw.type));
  const defaultBusWritePort = ["fam14", "fgw14usb"].includes(gateway.type) ? gateway.serial_path : "";
  const busWritePort = (writeBusPort || defaultBusWritePort || "").trim();
  const expectedWriteBaseId = normalizeId(multiBusEnabled ? selectedWriteBus?.base_id : pct14GatewayBaseId);
  const writeConnectionKey = `${busWritePort}|${expectedWriteBaseId}|${multiBusEnabled ? writeBusId : "single"}`;
  const busWriteGatewayAvailable = hasRs485Gateway && Boolean(busWritePort);
  const busWriteGatewayConnected = busWriteGatewayAvailable && writeGatewayConnection?.key === writeConnectionKey;
  const writeGatewayBusy = connectingWriteGateway || disconnectingGateway;

  useEffect(() => {
    // An automatic discovery updates the port and readiness together. Preserve
    // that verified result, while still invalidating manual port/bus changes.
    if (writeGatewayConnection?.key === writeConnectionKey) return () => { writeConnectRequestRef.current += 1; };
    // Connection checks are session state, never restored from project files.
    setWriteGatewayConnection(null);
    setConnectingWriteGateway(false);
    writeConnectRequestRef.current += 1;
    return () => { writeConnectRequestRef.current += 1; };
  }, [writeConnectionKey]);
  const busWriteHint = t("senderWrite.hint");
  const canWriteSenderIds = !writingSenders && !writeGatewayBusy && busWriteGatewayConnected && senderProgrammingEntries.length > 0;
  const pendingActuatorChanges = devices.filter(device => (
    isPct14ImportedDevice(device) &&
    (device.sender_programming_pending || device.actuator_settings_pending ||
      (device.programmed_heating_control_mode &&
        String(device.programmed_heating_control_mode) !== String(device.heating_control_mode || "ha_external")))
  )).length;

  useEffect(() => {
    if (!isElectron || !window.electronAPI?.onWriteSenderProgress) return undefined;
    return window.electronAPI.onWriteSenderProgress((progress) => {
      setWriteSenderProgress(previous => ({ ...previous, ...(progress || {}) }));
    });
  }, [isElectron]);

  const handleCancelWriteSenderIds = async () => {
    if (!isElectron || !writingSenders || !window.electronAPI?.cancelWriteSenderIds) return;
    setWriteSenderProgress(previous => ({ ...previous, phase:"canceling" }));
    await window.electronAPI.cancelWriteSenderIds();
  };

  const handleConnectWriteGateway = async () => {
    if (!isElectron || writeGatewayBusy || writingSenders || !window.electronAPI?.connectWriteGateway) return;
    if (!hasRs485Gateway) { setWriteSenderMsg(t("senderWrite.wrongGateway")); return; }
    if (!expectedWriteBaseId) { setWriteSenderMsg(t("senderWrite.noBaseId")); return; }
    const request = ++writeConnectRequestRef.current;
    const port = busWritePort;
    setWriteGatewayConnection(null);
    setConnectingWriteGateway(true);
    setWriteSenderSummary(null);
    setWriteSenderMsg(t("status.connectingGateway"));
    try {
      // Empty port: discover the selected bus. A manually entered port is strict.
      const result = await window.electronAPI.connectWriteGateway({ portPath:port, expectedBaseId:expectedWriteBaseId, strictPort:writeBusPortManual });
      if (request !== writeConnectRequestRef.current) return;
      if (!result?.ok) throw new Error(result?.error || t("project.unknownError"));
      const detectedPort = String(result.portPath || port).trim();
      if (!detectedPort) throw new Error(t("senderWrite.noPort"));
      if (writeBusPortManual && port && detectedPort.toUpperCase() !== port.toUpperCase()) {
        throw new Error(t("senderWrite.otherPort", { port, found:result.portPath }));
      }
      const actualBase = normalizeId(result.baseId);
      if (!actualBase || actualBase !== expectedWriteBaseId) {
        throw new Error(t("senderWrite.busMismatch", { expected:expectedWriteBaseId, actual:actualBase || "-" }));
      }
      const detectedKey = `${detectedPort}|${expectedWriteBaseId}|${multiBusEnabled ? writeBusId : "single"}`;
      setWriteBusPort(detectedPort);
      if (Array.isArray(result.ports)) setPorts(result.ports);
      setWriteGatewayConnection({ key:detectedKey, port:detectedPort, base_id:actualBase, baudRate:Number(result.baudRate) === 9600 ? 9600 : 57600 });
      setWriteSenderMsg(t("senderWrite.connected", { port:detectedPort, baseId:actualBase }));
    } catch (error) {
      if (request !== writeConnectRequestRef.current) return;
      setWriteGatewayConnection(null);
      setWriteSenderMsg(t("senderWrite.connectFailed", { error:runtimeText(error.message || error) }));
    } finally {
      if (request === writeConnectRequestRef.current) setConnectingWriteGateway(false);
    }
  };

  const handleDisconnectWriteGateway = async () => {
    if (!isElectron || writeGatewayBusy || !window.electronAPI?.disconnectGateway) return;
    const port = busWritePort;
    if (!port || !hasRs485Gateway) return;
    setDisconnectingGateway(true);
    setWriteSenderSummary(null);
    try {
      if (writingSenders && window.electronAPI?.cancelWriteSenderIds) {
        setWriteSenderProgress(previous => ({ ...previous, phase:"canceling" }));
        await window.electronAPI.cancelWriteSenderIds();
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
      const result = await window.electronAPI.disconnectGateway({ portPath:port, gatewayType:"fam14", baudRate:writeGatewayConnection?.baudRate || 57600 });
      if (!result?.ok) throw new Error(result?.error || t("project.unknownError"));
      setWriteGatewayConnection(null);
      writeConnectRequestRef.current += 1;
      setWriteSenderMsg(t("status.disconnectSuccess"));
    } catch (error) {
      setWriteSenderMsg(t("status.disconnectFailed", { error:runtimeText(error.message || error) }));
    } finally {
      setDisconnectingGateway(false);
    }
  };

  const handleWriteSenderIds = async () => {
    if (writeGatewayBusy || writingSenders) return;
    setWriteSenderSummary(null);
    if (!busWriteGatewayConnected) { setWriteSenderMsg(t("senderWrite.connectFirst")); return; }
    if (!isElectron) {
      setWriteSenderMsg(t("senderWrite.desktopOnly"));
      return;
    }
    if (!activeGatewayBlocks.length) {
      setWriteSenderMsg(t("senderWrite.noGateway"));
      return;
    }
    const invalidOperatingModes = senderProgrammingEntries.filter(entry => entry.operating_mode_sender_valid === false);
    if (invalidOperatingModes.length) {
      setWriteSenderMsg(language === "en"
        ? "Operating-mode sender ID does not belong to the selected gateway/Base-ID. Correct the ID before programming."
        : "Betriebsarten-Sender-ID passt nicht zur gewählten Gateway-/Base-ID. Bitte vor dem Schreiben korrigieren.");
      return;
    }
    const port = busWritePort;
    if (!hasRs485Gateway) {
      setWriteSenderMsg(t("senderWrite.wrongGateway"));
      return;
    }
    if (!port) {
      setWriteSenderMsg(t("senderWrite.noPort"));
      return;
    }
    if (!(multiBusEnabled ? selectedWriteBus?.base_id : pct14GatewayBaseId)) {
      setWriteSenderMsg(t("senderWrite.noBaseId"));
      return;
    }
    if (!senderProgrammingEntries.length) {
      setWriteSenderMsg(t("senderWrite.noEntries"));
      return;
    }
    const ok = window.confirm(t("senderWrite.confirm", { port, gateway: (multiBusEnabled ? `${selectedWriteBus.name} (${selectedWriteBus.base_id}) · ` : "") + senderGatewaySummary || "-", count: senderProgrammingEntries.length }));
    if (!ok) return;

    setWritingSenders(true);
    setWriteSenderLog([]);
    setWriteSenderDiagnosticPath("");
    setWriteSenderDiagnosticError("");
    setWriteSenderProgress({ processed:0, total:senderProgrammingEntries.length, phase:"starting", message:"" });
    setWriteSenderMsg("");
    const result = await window.electronAPI.writeSenderIdsToDevices({
      portPath: port,
      gatewayType: "fam14",
      baudRate: writeGatewayConnection?.baudRate || 57600,
      targetGateways: activeGatewayBlocks,
      entries: senderProgrammingEntries,
    });
    setWritingSenders(false);
    setWriteSenderLog(result.events || []);
    setWriteSenderDiagnosticPath(String(result?.writeLogPath || ""));
    setWriteSenderDiagnosticError(String(result?.writeLogError || ""));
    if (result?.canceled) {
      setWriteSenderProgress(previous => ({ ...previous, phase:"canceled" }));
      setWriteSenderMsg(t("senderWrite.canceled", { processed: result.processed || 0, total: result.total || senderProgrammingEntries.length }));
      return;
    }
    if (result.ok) {
      const c = result.counts || {};
      const fullyWritten = Number(c.error || 0) === 0
        && Number(c.unsupported || 0) === 0
        && Number(c.updated || 0) + Number(c.exists || 0) === senderProgrammingEntries.length
        && Array.isArray(result.events)
        && result.events.filter(event => ["updated", "exists"].includes(event.status)).length === senderProgrammingEntries.length;
      if (fullyWritten) {
        // Only clear pending flags for devices represented in this successful
        // verified write operation, never for another bus or gateway route.
        setDevices(previous => previous.map(device => {
          if (!device.sender_programming_pending && !device.actuator_settings_pending) return device;
          const entries = buildSenderProgrammingEntries(
            [device], programmingGatewayBlocks,
            selectedWriteBus?.base_id || pct14GatewayBaseId,
            multiBusEnabled ? writeBusId : "", gatewayKey(gateway),
          );
          const confirmed = entries.find(entry => senderProgrammingEntries.some(done =>
            done.device_id === entry.device_id &&
            done.sender_id === entry.sender_id &&
            done.sender_eep === entry.sender_eep
          ));
          return confirmed
            ? {
                ...device,
                programmed_sender_id: normalizeId(confirmed.sender_id),
                programmed_heating_control_mode: String(device.heating_control_mode || "ha_external"),
                ...(isSeries14HeatingActuator(device)
                  ? { programmed_operating_mode_sender_id: normalizeId(confirmed.operating_mode_sender_id || confirmed.sender_id) }
                  : {}),
                sender_programming_pending: false,
                actuator_settings_pending: false,
              }
            : device;
        }));
      }
      setWriteSenderMsg(fullyWritten ? "" : t("routing.writeNotConfirmed"));
      setWriteSenderSummary({ updated: c.updated || 0, exists: c.exists || 0, unsupported: c.unsupported || 0, errors: c.error || 0 });
    } else {
      setWriteSenderMsg("✗ " + runtimeText(result.error || t("senderWrite.failed")));
    }
  };

  const replaceDeviceDbEntries = (updater) => {
    setDeviceDbEntries(previous => {
      const next = typeof updater === "function" ? updater(previous) : updater;
      deviceDbEntriesRef.current = next;
      return next;
    });
  };
  const updateDeviceDbField = (field, value) => {
    replaceDeviceDbEntries(entries => entries.map((entry, index) => index === deviceDbSelected ? { ...entry, [field]: value } : entry));
  };
  const addDeviceDbEntry = () => {
    const entry = { key:`CUSTOM-${Date.now()}`, group:"Temperatur / Feuchte", label:"Neues Gerät", platform:"sensor", eep_out:"A5-04-02", device_type:"", eltako:"Neues Gerät" };
    replaceDeviceDbEntries(entries => [...entries, entry]);
    setDeviceDbSelected(deviceDbEntries.length);
  };
  const duplicateDeviceDbEntry = () => {
    const source = deviceDbEntries[deviceDbSelected];
    if (!source) return;
    const copy = { ...source, key:`${source.key}-COPY-${Date.now()}`, label:`${source.label} (Kopie)` };
    replaceDeviceDbEntries(entries => [...entries, copy]);
    setDeviceDbSelected(deviceDbEntries.length);
  };
  const deleteDeviceDbEntry = () => {
    if (!deviceDbEntries[deviceDbSelected]) return;
    if (!window.confirm(language === "en" ? "Delete selected device?" : "Ausgewähltes Gerät löschen?")) return;
    replaceDeviceDbEntries(entries => entries.filter((_, index) => index !== deviceDbSelected));
    setDeviceDbSelected(index => Math.max(0, index - 1));
  };
  const buildDeviceDatabasePayload = (entries) => {
    const database = {};
    const seenKeys = new Set();
    for (const entry of entries) {
      const { key, ...value } = entry || {};
      const normalizedKey = String(key || "").trim().toUpperCase();
      if (!normalizedKey || !String(value.label || "").trim() || !String(value.platform || "").trim()) continue;
      if (seenKeys.has(normalizedKey)) {
        throw new Error(language === "en"
          ? `Database key is used more than once: ${normalizedKey}`
          : `Datenbankschlüssel ist mehrfach vergeben: ${normalizedKey}`);
      }
      seenKeys.add(normalizedKey);
      const technicalDeviceType = String(value.device_type || DEFAULT_EEP_DB[normalizedKey]?.device_type || "").trim();
      if (!technicalDeviceType) throw new Error(t("database.deviceTypeRequired", { key:normalizedKey }));
      const normalized = {
        ...value,
        device_type: technicalDeviceType,
        group: String(value.group || "").trim(),
        label: String(value.label || "").trim(),
        platform: String(value.platform || "sensor").trim(),
        eep_out: String(value.eep_out || "").trim().toUpperCase(),
        eltako: String(value.eltako || "").trim(),
        default_dc: String(value.default_dc || "").trim(),
        teach_in_telegram: String(value.teach_in_telegram || "").trim().toUpperCase(),
        sender_eep: String(value.sender_eep || "").trim().toUpperCase(),
        needs_sender: Boolean(value.needs_sender),
        rgbw: Boolean(value.rgbw),
        bidirectional: Boolean(value.bidirectional),
        device_family: String(value.device_family || "").trim().toUpperCase(),
        operating_mode: String(value.device_family || "").toUpperCase() === "FTS14EM"
          ? String(value.operating_mode || "UT").toUpperCase()
          : Number(value.operating_mode || 0),
        id_count: Math.max(1, Number(value.id_count || 1)),
        channels: Math.max(1, Number(value.channels || 1)),
        invert: Boolean(value.invert),
        battery_status: Boolean(value.battery_status),
        battery_eep: String(value.battery_eep || "").trim().toUpperCase(),
      };
      if (normalized.default_dc) {
        const currentClasses = Array.isArray(value.device_classes) ? value.device_classes.filter(Boolean) : [];
        normalized.device_classes = [...new Set([normalized.default_dc, ...currentClasses])];
      }
      database[normalizedKey] = normalized;
    }
    database[DEVICE_DB_MODE_KEY] = DEVICE_DB_MODE_AUTHORITATIVE;
    database[DEVICE_DB_SCHEMA_KEY] = DEVICE_DB_SCHEMA_VERSION;
    return database;
  };


  const f4usmModePresets = {
    1:{ key:"F6-02-01-F4USM61B-M1", label:"F4USM61B – Modus 1: 4-fach-Taster (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", battery_status:true, battery_eep:"A5-07-01", id_count:1, channels:1, invert:false },
    2:{ key:"A5-38-08-F4USM61B-M2", label:"F4USM61B – Modus 2: 2 × EIN/AUS (A5-38-08)", platform:"binary_sensor", eep_out:"A5-38-08", battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
    3:{ key:"A5-08-01-F4USM61B-M3", label:"F4USM61B – Modus 3: 2 × Bewegung (A5-08-01)", platform:"sensor", eep_out:"A5-08-01", id_count:2, channels:2, invert:false },
    4:{ key:"D5-00-01-F4USM61B-M4", label:"F4USM61B – Modus 4: 2 × Fenster-/Türkontakt (D5-00-01)", platform:"binary_sensor", eep_out:"D5-00-01", default_dc:"window", device_classes:["window","door","opening"], battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
    5:{ key:"F6-02-01-F4USM61B-M5", label:"F4USM61B – Modus 5: 2 × 2-fach-Taster (F6-02-01)", platform:"binary_sensor", eep_out:"F6-02-01", battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:false },
    6:{ key:"A5-08-01-F4USM61B-M6", label:"F4USM61B – Modus 6: Bewegung invertiert (A5-08-01)", platform:"sensor", eep_out:"A5-08-01", id_count:2, channels:2, invert:true },
    7:{ key:"D5-00-01-F4USM61B-M7", label:"F4USM61B – Modus 7: Fenster-/Türkontakt invertiert (D5-00-01)", platform:"binary_sensor", eep_out:"D5-00-01", default_dc:"window", device_classes:["window","door","opening"], battery_status:true, battery_eep:"A5-07-01", id_count:2, channels:2, invert:true },
    8:{ key:"A5-07-01-F4USM61B-M8", label:"F4USM61B – Modus 8: 2 × Bewegungsmelder (A5-07-01)", platform:"binary_sensor", eep_out:"A5-07-01", default_dc:"motion", device_classes:["motion","occupancy"], id_count:2, channels:2, invert:false },
  };
  const applyF4usmModePreset = (modeValue) => {
    const mode = Number(modeValue || 1);
    const preset = f4usmModePresets[mode] || f4usmModePresets[1];
    replaceDeviceDbEntries(entries => entries.map((entry, index) => index === deviceDbSelected ? {
      ...entry,
      ...preset,
      device_type:"F4USM61B",
      eltako:`F4USM61B Modus ${mode}`,
      group:"Funk-Modul",
      device_family:"F4USM61B",
      operating_mode:mode,
      needs_sender:false,
      sender_eep:"",
    } : entry));
  };

  const saveDeviceDatabase = async () => {
    // Read from the synchronously maintained ref so the last edited field is
    // included even when the user clicks Save immediately after changing it.
    const snapshot = deviceDbEntriesRef.current.map(entry => ({ ...entry }));
    try {
      const database = buildDeviceDatabasePayload(snapshot);
      const result = isElectron && window.electronAPI?.saveDeviceDatabase
        ? await window.electronAPI.saveDeviceDatabase(database)
        : { ok: true, database };
      if (!result?.ok) throw new Error(result?.error || "save failed");

      const persisted = result.database && typeof result.database === "object" ? result.database : database;
      const verification = isElectron && window.electronAPI?.loadDeviceDatabase
        ? await window.electronAPI.loadDeviceDatabase()
        : persisted;
      if (JSON.stringify(verification) !== JSON.stringify(persisted)) {
        throw new Error(language === "en" ? "Read-back verification failed." : "Kontrolle nach dem Speichern fehlgeschlagen.");
      }

      window.localStorage.setItem(DEVICE_DB_STORAGE_KEY, JSON.stringify(persisted));
      EEP_DB = mergeDeviceDatabase(DEFAULT_EEP_DB, persisted);
      // Keep the editor state exactly as entered. Rebuilding the form from the
      // merged database here made fields visibly jump back after confirming
      // the save dialog, even though the JSON file had been written.
      replaceDeviceDbEntries(snapshot);
      setDeviceDbRevision(value => value + 1);
      window.alert(language === "en"
        ? `Device database saved and verified.\n${result.filePath || ""}`
        : `Gerätedatenbank gespeichert und kontrolliert.\n${result.filePath || ""}`);
    } catch (error) {
      window.alert((language === "en" ? "Could not save device database: " : "Gerätedatenbank konnte nicht gespeichert werden: ") + (error?.message || error));
    }
  };
  const closeDeviceDbContextMenu = () => setDeviceDbContextMenu(null);
  const showDeviceDbContextMenu = (event, index = null) => {
    event.preventDefault();
    event.stopPropagation();
    if (Number.isInteger(index)) setDeviceDbSelected(index);
    const menuWidth = 235;
    const menuHeight = index === null ? 145 : 285;
    const x = Math.max(8, Math.min(event.clientX, window.innerWidth - menuWidth - 8));
    const y = Math.max(8, Math.min(event.clientY, window.innerHeight - menuHeight - 8));
    setDeviceDbContextMenu({ x, y, index });
  };
  const copyDeviceDbValue = async (value) => {
    const text = String(value || "");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    closeDeviceDbContextMenu();
  };
  const restoreSelectedDeviceDbEntry = () => {
    const current = deviceDbEntriesRef.current[deviceDbSelected];
    if (!current) return;
    const standard = DEFAULT_EEP_DB[current.key];
    if (!standard) {
      window.alert(language === "en" ? "This custom device has no default value." : "Für dieses benutzerdefinierte Gerät gibt es keinen Standardwert.");
      closeDeviceDbContextMenu();
      return;
    }
    replaceDeviceDbEntries(entries => entries.map((item, index) => index === deviceDbSelected ? { key: current.key, ...standard } : item));
    closeDeviceDbContextMenu();
  };
  const exportDeviceDatabase = async () => {
    try {
      const database = buildDeviceDatabasePayload(deviceDbEntriesRef.current);
      const yamlText = serializeDeviceDatabaseYaml(database);
      if (isElectron && window.electronAPI?.saveDeviceDatabaseFile) {
        await window.electronAPI.saveDeviceDatabaseFile(yamlText);
      } else {
        const blob = new Blob([yamlText], { type: "application/yaml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "eedtoy-device-database.yaml";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      window.alert((language === "en" ? "Could not export device database: " : "Gerätedatenbank konnte nicht exportiert werden: ") + (error?.message || error));
    }
    closeDeviceDbContextMenu();
  };

  const applyImportedDeviceDatabase = (fileText) => {
    let parsed;
    try {
      parsed = JSON.parse(fileText);
    } catch {
      parsed = parseDeviceDatabaseYaml(fileText);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(language === "en" ? "Invalid database structure." : "Ungültige Datenbankstruktur.");
    const migrated = migrateCustomDeviceDatabase(parsed);
    const imported = Object.entries(deviceDatabaseEntriesOnly(migrated)).map(([key, value]) => ({ key, ...value }));
    if (!imported.length) throw new Error(language === "en" ? "No devices found." : "Keine Geräte gefunden.");
    replaceDeviceDbEntries(imported);
    setDeviceDbSelected(0);
  };

  const openDeviceDatabaseImportDialog = async () => {
    try {
      if (isElectron && window.electronAPI?.openDeviceDatabaseFile) {
        const selected = await window.electronAPI.openDeviceDatabaseFile();
        if (!selected) return;
        applyImportedDeviceDatabase(selected.content);
      } else {
        deviceDbImportRef.current?.click();
      }
    } catch (error) {
      window.alert((language === "en" ? "Could not import device database: " : "Gerätedatenbank konnte nicht importiert werden: ") + (error?.message || error));
    }
    closeDeviceDbContextMenu();
  };

  const importDeviceDatabase = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      applyImportedDeviceDatabase(await file.text());
    } catch (error) {
      window.alert((language === "en" ? "Could not import device database: " : "Gerätedatenbank konnte nicht importiert werden: ") + (error?.message || error));
    }
    closeDeviceDbContextMenu();
  };

  const resetDeviceDatabase = async () => {
    if (!window.confirm(language === "en" ? "Restore the default device database?" : "Standard-Gerätedatenbank wiederherstellen?")) return;
    try {
      if (isElectron && window.electronAPI?.saveDeviceDatabase) await window.electronAPI.saveDeviceDatabase({});
      window.localStorage.removeItem(DEVICE_DB_STORAGE_KEY);
      EEP_DB = { ...DEFAULT_EEP_DB };
      replaceDeviceDbEntries(Object.entries(EEP_DB).filter(([key]) => ![DEVICE_DB_DELETED_KEYS, DEVICE_DB_MODE_KEY, DEVICE_DB_SCHEMA_KEY].includes(key)).map(([key, value]) => ({ key, ...value })));
      setDeviceDbSelected(0);
      setDeviceDbRevision(value => value + 1);
    } catch (error) {
      window.alert((language === "en" ? "Could not restore defaults: " : "Standarddaten konnten nicht wiederhergestellt werden: ") + (error?.message || error));
    }
  };

  if (isDeviceDatabaseWindow) {
    const entry = deviceDbEntries[deviceDbSelected] || {};
    const platformOptions = ["sensor","binary_sensor","switch","light","cover","climate"];
    const deviceClassOptions = {
      sensor:["temperature","humidity","illuminance","power","energy","voltage","current","wind_speed","carbon_dioxide","volatile_organic_compounds_parts","battery"],
      binary_sensor:["door","window","opening","motion","occupancy","smoke","heat","moisture","battery","problem"],
      switch:["switch","outlet"], light:[], cover:["shutter","blind","awning","curtain","garage"], climate:[]
    };
    const closeWindow = () => window.electronAPI?.closeDeviceDatabase?.() || window.close();
    return <div className="dbWindow" onClick={closeDeviceDbContextMenu} onContextMenu={event=>{ if (event.target === event.currentTarget) showDeviceDbContextMenu(event, null); }}>
      <style>{`
        :root{font-family:Segoe UI,Arial,sans-serif;color:#1f2937;background:#eef2f5}*{box-sizing:border-box}body{margin:0;overflow:hidden}
        .dbWindow{height:100vh;display:grid;grid-template-rows:auto 1fr auto;background:#eef2f5}
        .dbHeader{padding:14px 18px;background:#fff;border-bottom:1px solid #d6dee6;display:flex;justify-content:space-between;align-items:center}
        .dbHeader h1{font-size:18px;margin:0}.sub{font-size:12px;color:#64748b;margin-top:3px}
        .dbBody{display:grid;grid-template-columns:minmax(300px,380px) minmax(520px,1fr);min-height:0}
        .dbList{background:#f8fafc;border-right:1px solid #d6dee6;padding:12px;overflow:auto}
        .dbEditor{padding:18px 22px;overflow:auto}.toolbar{display:flex;gap:8px;margin-bottom:12px}
        button{font:inherit;border:1px solid #b9c7d3;border-radius:7px;background:#fff;padding:8px 12px;cursor:pointer}button.primary{background:#0079a9;color:#fff;border-color:#0079a9}button.danger{color:#b42318;border-color:#f0b7b2}
        .deviceItem{display:block;width:100%;text-align:left;padding:9px 10px;margin-bottom:5px;border-radius:7px;background:#fff}.deviceItem.active{border:2px solid #0ea5e9;background:#e0f2fe}
        .deviceTitle{font-weight:700;font-size:13px}.deviceMeta{font-size:11px;color:#64748b;margin-top:2px}
        .formGrid{display:grid;grid-template-columns:repeat(2,minmax(240px,1fr));gap:14px 18px}.field label{display:block;font-size:12px;font-weight:650;margin-bottom:5px;color:#334155}
        input,select{width:100%;height:38px;border:1px solid #b9c7d3;border-radius:6px;background:#fff;padding:7px 9px;font:inherit}
        .dbFooter{padding:12px 18px;background:#fff;border-top:1px solid #d6dee6;display:flex;justify-content:space-between;align-items:center}.footerRight{display:flex;gap:8px}
        .dbContextMenu{position:fixed;z-index:1000;width:235px;background:#fff;border:1px solid #b9c7d3;border-radius:8px;box-shadow:0 14px 35px rgba(15,23,42,.24);padding:6px}
        .dbContextMenu button{width:100%;border:0;background:transparent;text-align:left;padding:8px 10px;border-radius:5px}.dbContextMenu button:hover{background:#e0f2fe}.dbContextMenu .separator{height:1px;background:#e2e8f0;margin:5px 2px}.dbContextMenu button.dangerItem{color:#b42318}
        @media(max-width:900px){.dbBody{grid-template-columns:300px 1fr}.formGrid{grid-template-columns:1fr}}
      `}</style>
      <header className="dbHeader">
        <div><h1>{language==="en"?"Device database":"Gerätedatenbank"}</h1><div className="sub">{language==="en"?"Changes are stored locally and survive EEDTOY updates.":"Änderungen werden lokal gespeichert und bleiben bei EEDTOY-Updates erhalten."}</div></div>
        <button onClick={closeWindow}>✕</button>
      </header>
      <div className="dbBody">
        <aside className="dbList" onContextMenu={event=>{ if (!event.target.closest(".deviceItem")) showDeviceDbContextMenu(event, null); }}>
          <div className="toolbar"><button className="primary" onClick={addDeviceDbEntry}>+ {language==="en"?"New":"Neu"}</button><button onClick={duplicateDeviceDbEntry}>{language==="en"?"Duplicate":"Duplizieren"}</button></div>
          {deviceDbEntries.map((item,index)=><button className={`deviceItem ${index===deviceDbSelected?"active":""}`} key={`${item.key}-${index}`} onClick={()=>setDeviceDbSelected(index)} onContextMenu={event=>showDeviceDbContextMenu(event,index)}><div className="deviceTitle">{item.eltako ? translateDeviceName(language, item.eltako) : translateDeviceLabel(language, item.label)}</div><div className="deviceMeta">{item.platform} · {item.eep_out||item.key}</div></button>)}
        </aside>
        <main className="dbEditor">
          <div className="formGrid">
            <div className="field"><label>{language==="en"?"Database key":"Datenbankschlüssel"}</label><input value={entry.key||""} onChange={e=>updateDeviceDbField("key",e.target.value.toUpperCase())}/></div>
            <div className="field"><label>{language==="en"?"Device name":"Gerätename"}</label><input value={language==="en"?translateDeviceName(language,entry.eltako||""):(entry.eltako||"")} onChange={e=>updateDeviceDbField("eltako",e.target.value)}/></div>
            <div className="field"><label>{t("database.deviceType")}</label><input value={entry.device_type||""} onChange={e=>updateDeviceDbField("device_type",e.target.value)}/></div>
            <div className="field"><label>{language==="en"?"Display label":"Anzeigetext"}</label><input value={language==="en"?translateDeviceLabel(language,entry.label||""):(entry.label||"")} onChange={e=>updateDeviceDbField("label",e.target.value)}/></div>
            <div className="field"><label>{language==="en"?"Category":"Kategorie"}</label><select value={entry.platform||"sensor"} onChange={e=>updateDeviceDbField("platform",e.target.value)}>{platformOptions.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
            <div className="field"><label>{language==="en"?"Group":"Gruppe"}</label><select value={entry.group||""} onChange={e=>updateDeviceDbField("group",e.target.value)}>{[...new Set(Object.values(DEFAULT_EEP_DB).map(v=>v.group))].map(v=><option key={v} value={v}>{translateGroup(language,v)}</option>)}</select></div>
            <div className="field"><label>EEP</label><input value={entry.eep_out||""} onChange={e=>updateDeviceDbField("eep_out",e.target.value.toUpperCase())}/></div>
            <div className="field"><label>{language==="en"?"Device class":"Geräteklasse"}</label><select value={entry.default_dc||""} onChange={e=>updateDeviceDbField("default_dc",e.target.value)}><option value="">—</option>{(deviceClassOptions[entry.platform]||[]).map(v=><option key={v}>{v}</option>)}</select></div>
            <div className="field"><label>{language==="en"?"Teach-in telegram":"Lerntelegramm"}</label><input value={entry.teach_in_telegram||""} onChange={e=>updateDeviceDbField("teach_in_telegram",e.target.value.toUpperCase())}/></div>
            <div className="field"><label>{language==="en"?"Sender required":"Sender erforderlich"}</label><select value={entry.needs_sender?"yes":"no"} onChange={e=>updateDeviceDbField("needs_sender",e.target.value==="yes")}><option value="no">{language==="en"?"No":"Nein"}</option><option value="yes">{language==="en"?"Yes":"Ja"}</option></select></div>
            {entry.needs_sender&&<div className="field"><label>{language==="en"?"Sender EEP":"Sender-EEP"}</label><input value={entry.sender_eep||""} onChange={e=>updateDeviceDbField("sender_eep",e.target.value.toUpperCase())}/></div>}
            {entry.platform==="cover"&&<><div className="field"><label>{language==="en"?"Channels":"Kanäle"}</label><input type="number" min="1" value={entry.channels||1} onChange={e=>updateDeviceDbField("channels",Number(e.target.value)||1)}/></div><div className="field"><label>{language==="en"?"Default opening time":"Standard-Öffnungszeit"}</label><input type="number" min="1" value={entry.time_opens||25} onChange={e=>updateDeviceDbField("time_opens",Number(e.target.value)||25)}/></div><div className="field"><label>{language==="en"?"Default closing time":"Standard-Schließzeit"}</label><input type="number" min="1" value={entry.time_closes||25} onChange={e=>updateDeviceDbField("time_closes",Number(e.target.value)||25)}/></div></>}
            {entry.platform==="climate"&&<><div className="field"><label>{language==="en"?"Min. temperature":"Min. Temperatur"}</label><input type="number" step="0.5" value={entry.min_target_temperature??16} onChange={e=>updateDeviceDbField("min_target_temperature",Number(e.target.value))}/></div><div className="field"><label>{language==="en"?"Max. temperature":"Max. Temperatur"}</label><input type="number" step="0.5" value={entry.max_target_temperature??25} onChange={e=>updateDeviceDbField("max_target_temperature",Number(e.target.value))}/></div><div className="field"><label>{language==="en"?"Frost protection temperature":"Frostschutztemperatur"}</label><input type="number" step="0.5" value={entry.frost_temperature??8} onChange={e=>updateDeviceDbField("frost_temperature",Number(e.target.value))}/></div><div className="field"><label>{language==="en"?"Hysteresis":"Hysterese"}</label><input type="number" step="0.1" value={entry.hysteresis??1} onChange={e=>updateDeviceDbField("hysteresis",Number(e.target.value))}/></div></>}
            {entry.platform==="light"&&<><div className="field"><label>RGBW</label><select value={entry.rgbw?"yes":"no"} onChange={e=>updateDeviceDbField("rgbw",e.target.value==="yes")}><option value="no">{language==="en"?"No":"Nein"}</option><option value="yes">{language==="en"?"Yes":"Ja"}</option></select></div><div className="field"><label>{language==="en"?"Dimming speed":"Dimmgeschwindigkeit"}</label><input type="number" min="0" value={entry.dimming_speed??0} onChange={e=>updateDeviceDbField("dimming_speed",Number(e.target.value))}/></div></>}
            {entry.platform==="sensor" && (entry.group==="Zähler" || String(entry.eep_out||entry.key||"").startsWith("A5-12-"))&&<div className="field"><label>{language==="en"?"Meter tariffs":"Zählertarife"}</label><input value={entry.meter_tariffs||""} onChange={e=>updateDeviceDbField("meter_tariffs",e.target.value)} placeholder="[1]"/></div>}

            {fsm60bModeForDevice({ profile_key: entry.key }) > 0 && <>
              <div className="field">
                <label>{language==="en"?"Operating mode":"Betriebsart"}</label>
                <select
                  value={fsm60bModeForDevice({ profile_key: entry.key })}
                  onChange={event => {
                    const targetKey = FSM60B_MODE_PROFILES[Number(event.target.value)];
                    const targetIndex = deviceDbEntriesRef.current.findIndex(item =>
                      String(item.key || "").toUpperCase() === targetKey);
                    // Each FSM60B mode is an independent database entry;
                    // switch to that entry rather than mutating its key.
                    if (targetIndex >= 0) setDeviceDbSelected(targetIndex);
                  }}>
                  {[1,2,3,4].map(mode=><option key={mode} value={mode}>{language==="en"?`Mode ${mode}`:`Betriebsart ${mode}`}</option>)}
                </select>
              </div>
            </>}
            {String(entry.device_family||"").toUpperCase()==="F4USM61B"&&<>
              <div className="field"><label>{language==="en"?"Operating mode":"Betriebsart"}</label><select value={entry.operating_mode||1} onChange={e=>applyF4usmModePreset(e.target.value)}>{[1,2,3,4,5,6,7,8].map(mode=><option key={mode} value={mode}>{language==="en"?`Mode ${mode}`:`Modus ${mode}`}</option>)}</select></div>
              <div className="field"><label>{language==="en"?"Radio IDs":"Anzahl Funk-IDs"}</label><input type="number" min="1" max="2" value={entry.id_count||1} onChange={e=>updateDeviceDbField("id_count",Number(e.target.value)||1)}/></div>
              <div className="field"><label>{language==="en"?"Channels":"Kanäle"}</label><input type="number" min="1" max="2" value={entry.channels||1} onChange={e=>updateDeviceDbField("channels",Number(e.target.value)||1)}/></div>
              <div className="field"><label>{language==="en"?"Inverted":"Invertiert"}</label><select value={entry.invert?"yes":"no"} onChange={e=>updateDeviceDbField("invert",e.target.value==="yes")}><option value="no">{language==="en"?"No":"Nein"}</option><option value="yes">{language==="en"?"Yes":"Ja"}</option></select></div>
              <div className="field"><label>{language==="en"?"Device family":"Gerätefamilie"}</label><input value={entry.device_family||""} onChange={e=>updateDeviceDbField("device_family",e.target.value.toUpperCase())}/></div>
            </>}
          </div>
          <div style={{marginTop:18}}><button className="danger" onClick={deleteDeviceDbEntry}>{language==="en"?"Delete device":"Gerät löschen"}</button></div>
        </main>
      </div>
      <input ref={deviceDbImportRef} type="file" accept="application/yaml,text/yaml,.yaml,.yml,application/json,.json" hidden onChange={importDeviceDatabase}/>
      {deviceDbContextMenu&&<div className="dbContextMenu" style={{left:deviceDbContextMenu.x,top:deviceDbContextMenu.y}} onClick={event=>event.stopPropagation()} onContextMenu={event=>event.preventDefault()}>
        {deviceDbContextMenu.index===null?<>
          <button onClick={()=>{addDeviceDbEntry();closeDeviceDbContextMenu();}}>+ {language==="en"?"New device":"Neues Gerät"}</button>
          <div className="separator"/>
          <button onClick={()=>{openDeviceDatabaseImportDialog();}}>{language==="en"?"Import database…":"Datenbank importieren…"}</button>
          <button onClick={exportDeviceDatabase}>{language==="en"?"Export database…":"Datenbank exportieren…"}</button>
        </>:<>
          <button onClick={closeDeviceDbContextMenu}>{language==="en"?"Edit":"Bearbeiten"}</button>
          <button onClick={()=>{duplicateDeviceDbEntry();closeDeviceDbContextMenu();}}>{language==="en"?"Duplicate":"Duplizieren"}</button>
          <button onClick={()=>{addDeviceDbEntry();closeDeviceDbContextMenu();}}>+ {language==="en"?"New device":"Neues Gerät"}</button>
          <div className="separator"/>
          <button onClick={()=>copyDeviceDbValue(deviceDbEntriesRef.current[deviceDbSelected]?.key)}>{language==="en"?"Copy database key":"Datenbankschlüssel kopieren"}</button>
          <button onClick={()=>copyDeviceDbValue(deviceDbEntriesRef.current[deviceDbSelected]?.eep_out)}>{language==="en"?"Copy EEP":"EEP kopieren"}</button>
          <button onClick={restoreSelectedDeviceDbEntry}>{language==="en"?"Restore default":"Standardwert wiederherstellen"}</button>
          <div className="separator"/>
          <button className="dangerItem" onClick={()=>{deleteDeviceDbEntry();closeDeviceDbContextMenu();}}>{language==="en"?"Delete":"Löschen"}</button>
        </>}
      </div>}
      <footer className="dbFooter"><button onClick={resetDeviceDatabase}>{language==="en"?"Restore defaults":"Standard wiederherstellen"}</button><div className="footerRight"><button onClick={closeWindow}>{language==="en"?"Cancel":"Abbrechen"}</button><button className="primary" onClick={saveDeviceDatabase}>{language==="en"?"Save":"Speichern"}</button></div></footer>
    </div>;
  }

  return (
    <div className="appShell">
      <style>{`
        :root{
          --bg:#eef2f5;
          --sidebar:#003b5c;
          --sidebar-2:#005f8f;
          --panel:#ffffff;
          --panel-soft:#f7f9fb;
          --line:#d6dee6;
          --line-strong:#b9c7d3;
          --text:#1f2937;
          --muted:#667485;
          --muted-2:#8a96a3;
          --brand:#0079a9;
          --brand-dark:#005c82;
          --brand-soft:#e6f6fb;
          --accent:#f2a900;
          --ok:#20845a;
          --danger:#b42318;
        }
        *{box-sizing:border-box}
        body{margin:0;background:var(--bg);font-family:'Segoe UI','Segoe UI Symbol',Arial,sans-serif;color:var(--text)}
        ::-webkit-scrollbar{width:8px;height:8px}
        ::-webkit-scrollbar-track{background:#edf1f4}
        ::-webkit-scrollbar-thumb{background:#aebbc7;border-radius:8px}
        .appShell{min-height:100vh;display:grid;grid-template-columns:280px minmax(0,1fr);background:var(--bg)}
        .sidebar{background:linear-gradient(180deg,var(--sidebar),#002d46);color:#dbe5ee;display:flex;flex-direction:column;border-right:1px solid #00263a;min-height:100vh;position:sticky;top:0}
        .brandBlock{padding:1.35rem 1.25rem 1.1rem;border-bottom:1px solid rgba(255,255,255,.08)}
        .brandKicker{font-size:.68rem;text-transform:uppercase;letter-spacing:.16em;color:#7fb2c7;font-weight:700;margin-bottom:.45rem}
        .brandTitle{font-size:1.2rem;font-weight:800;letter-spacing:-.02em;color:#fff}
        .brandSub{margin-top:.35rem;font-size:.76rem;color:#98a9b8;line-height:1.45}
        .navSteps{padding:1rem .85rem;display:flex;flex-direction:column;gap:.35rem}
        .step{display:grid;grid-template-columns:28px 1fr;align-items:center;gap:.65rem;padding:.7rem .75rem;border-radius:10px;cursor:pointer;color:#a8b7c5;border:1px solid transparent;transition:background .15s,border .15s,color .15s}
        .step:hover{background:rgba(255,255,255,.06);color:#fff}
        .step.active{background:#243344;border-color:#33536a;color:#fff}
        .step.done{color:#bde8d3;background:rgba(32,132,90,.12)}
        .stepBadge{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:.75rem;font-weight:800;background:#0f1720;border:1px solid rgba(255,255,255,.12);color:#91a2b3}
        .step.active .stepBadge{background:#00a3d7;color:white;border-color:#7bd7f2}
        .step.done .stepBadge{background:var(--ok);color:white;border-color:#51b686}
        .stepText{font-size:.86rem;font-weight:700}.stepHint{font-size:.68rem;color:#7f91a2;margin-top:.15rem;font-weight:500}
        .sideStatus{margin-top:auto;padding:1rem 1.25rem;border-top:1px solid rgba(255,255,255,.08);font-size:.72rem;color:#95a7b7;line-height:1.6}
        .workspace{min-width:0;display:flex;flex-direction:column}
        .topbar{height:74px;background:#fff;border-bottom:3px solid var(--brand);display:flex;align-items:center;justify-content:space-between;padding:0 1.75rem;position:sticky;top:0;z-index:5}
        .pageTitle{font-size:1.05rem;font-weight:800;color:#111827}.pageSub{font-size:.76rem;color:var(--muted);margin-top:.18rem}
        .topMeta{display:flex;align-items:center;gap:.5rem;font-size:.72rem;color:var(--muted)}
        .projectActions{flex-wrap:wrap;justify-content:flex-end}.projectActions .btn{white-space:nowrap;padding:.48rem .72rem;font-size:.76rem}
        .statusPill{border:1px solid var(--line);background:var(--panel-soft);border-radius:999px;padding:.32rem .62rem;color:#405061;font-weight:700}
        .content{padding:1.5rem 1.75rem 2rem;max-width:1260px;width:100%;margin:0 auto}
        input,select{font-family:'Segoe UI','Segoe UI Symbol',Arial,sans-serif;background:#fff;border:1px solid var(--line-strong);color:var(--text);padding:.62rem .75rem;border-radius:7px;font-size:.88rem;width:100%;outline:none;transition:border .15s,box-shadow .15s;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased}
        input:focus,select:focus{border-color:var(--brand);box-shadow:0 0 0 3px rgba(0,107,143,.13)}
        input.err{border-color:var(--danger);box-shadow:0 0 0 3px rgba(180,35,24,.10)}
        label{display:block;font-size:.72rem;color:#53616f;margin-bottom:.32rem;letter-spacing:.02em;font-weight:700}
        code{font-family:'Cascadia Mono','Consolas',monospace;background:#eef2f5;border:1px solid #d9e0e7;border-radius:4px;padding:.05rem .25rem;color:#245873}
        .em{color:var(--danger);font-size:.7rem;margin-top:.25rem}
        .card{background:var(--panel)!important;border:1px solid var(--line)!important;border-radius:12px!important;overflow:hidden;box-shadow:0 2px 10px rgba(22,34,45,.05)}
        .sectionHead{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem 1.15rem;border-bottom:1px solid var(--line);background:#fbfcfd}
        .sectionTitle{font-size:.86rem;font-weight:800;color:#1f2937}.sectionText{font-size:.72rem;color:var(--muted);margin-top:.15rem}
        .btn{font-family:'Segoe UI','Segoe UI Symbol',Arial,sans-serif;cursor:pointer;border-radius:7px;font-size:.82rem;padding:.58rem 1rem;transition:background .15s,border .15s,transform .08s,box-shadow .15s;border:1px solid transparent;font-weight:700;background:#fff}
        .btn:hover{transform:translateY(-1px)}.btn:disabled{opacity:.55;cursor:not-allowed;transform:none}
        .pri{background:var(--brand);color:#fff;box-shadow:none}.pri:hover{background:var(--brand-dark)}
        .ghost{background:#fff;color:var(--brand);border:1px solid #b9cbd6}.ghost:hover{background:var(--brand-soft);border-color:#8fb0c2}
        .del{background:#fff;color:var(--danger);border:1px solid #f1b7b1;padding:.32rem .7rem;font-size:.75rem}.del:hover{background:#fff0ee;border-color:#e2857a}
        .edit{background:#fff;color:#53616f;border:1px solid var(--line);padding:.32rem .7rem;font-size:.75rem}.edit:hover{border-color:#8fb0c2;color:var(--brand);background:var(--brand-soft)}
        .rh:hover{background:#f8fafb!important}
        .modalOverlay{position:fixed;inset:0;z-index:50;background:rgba(15,23,42,.58);display:flex;align-items:center;justify-content:center;padding:1rem}
        select optgroup{color:var(--brand);font-style:normal;font-weight:800;background:#fff}
        select option{background:#fff;color:var(--text);font-family:'Segoe UI','Segoe UI Symbol',Arial,sans-serif}
        .gatewayGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:.75rem}
        .gatewayTile{padding:.85rem;border-radius:9px;cursor:pointer;transition:all .15s;border:1px solid var(--line);background:#fff;color:var(--text)}
        .gatewayTile:hover{border-color:#8fb0c2;background:#f8fbfd}
        .gatewayTile.active{border-color:var(--brand);background:var(--brand-soft);box-shadow:inset 4px 0 0 var(--brand)}
        .gatewayName{font-weight:800;font-size:.82rem;color:#17212b;margin-bottom:.22rem}
        .gatewayDesc{font-size:.67rem;color:#607080;line-height:1.35}
        .gatewayTile.active .gatewayName{color:#003f55}
        .gatewayTile.active .gatewayDesc{color:#426273}
        .twoCol{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:1rem;align-items:start}
        @media (max-width: 920px){.appShell{grid-template-columns:1fr}.sidebar{position:relative;min-height:auto}.navSteps{flex-direction:row;overflow:auto}.sideStatus{display:none}.twoCol{grid-template-columns:1fr}.topbar{position:relative;height:auto;min-height:74px;align-items:flex-start;gap:.75rem;padding-top:.85rem;padding-bottom:.85rem;flex-direction:column}.projectActions{justify-content:flex-start}.content{padding:1rem}}
      `}</style>

      <aside className="sidebar">
        <div className="brandBlock">
          <div className="brandKicker">ELTAKO · ENOCEAN · YAML</div>
          <div className="brandTitle">EEDTOY</div>
          <div className="brandSub">ELTAKO EnOcean Device to YAML Generator</div>
        </div>
        <div className="navSteps">
          {[
            {n:1,label:t("nav.gateway"),hint:t("nav.gatewayHint")},
            {n:2,label:t("nav.devices"),hint:t("nav.devicesHint")},
            {n:3,label:t("nav.yaml"),hint:t("nav.yamlHint")},
          ].map(s=>(
            <div key={s.n} className={`step ${step===s.n?"active":step>s.n?"done":"inactive"}`} onClick={()=>{ if(s.n<3||yaml) setStep(s.n); }}>
              <span className="stepBadge">{step>s.n?"✓":s.n}</span>
              <span><div className="stepText">{s.label}</div><div className="stepHint">{s.hint}</div></span>
            </div>
          ))}
        </div>
        <div className="sideStatus">
          <div><strong>{t("common.gateway")}:</strong> {gateway.type}</div>
          <div><strong>{t("common.baseId")}:</strong> {gateway.base_id || t("common.notSet")}</div>
          <div><strong>{t("common.devices")}:</strong> {devices.length}</div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <div className="pageTitle">{step===1?t("page.gatewayTitle"):step===2?t("page.devicesTitle"):t("page.yamlTitle")}</div>
            <div className="pageSub">{step===1?t("page.gatewaySubtitle"):step===2?t("page.devicesSubtitle"):t("page.yamlSubtitle")}</div>
          </div>
          <div className="topMeta projectActions">
            {projectFileName&&<span className="statusPill" title={t("common.projectFileTitle")}>{projectFileName}</span>}
            <button className="btn ghost" onClick={handleOpenProject} disabled={!isElectron} title={t("common.openProjectTitle")}>{t("common.openProject")}</button>
            <button className="btn pri" onClick={handleSaveProject} disabled={!isElectron} title={t("common.saveProject")}>{t("common.saveProject")}</button>
            <button className="btn ghost" onClick={handleSaveProjectAs} disabled={!isElectron} title={t("common.saveProjectAsTitle")}>{t("common.saveProjectAs")}</button>
            <span className="statusPill">{t(devices.length === 1 ? "common.deviceCount" : "common.deviceCountPlural", { count: devices.length })}</span>
          </div>
        </header>
        <div className="content">
        {projectMsg&&(
          <div style={{marginBottom:"1rem",padding:".72rem .9rem",borderRadius:8,border:`1px solid ${projectMsg.startsWith("✓")?"#9fd3b7":projectMsg.startsWith("✗")?"#f1b7b1":"#b9cbd6"}`,background:projectMsg.startsWith("✓")?"#effaf4":projectMsg.startsWith("✗")?"#fff0ee":"#eef5f8",color:projectMsg.startsWith("✓")?"#17633d":projectMsg.startsWith("✗")?"#9c251c":"#245873",fontSize:".76rem",fontWeight:650,lineHeight:1.5}}>
            {projectMsg}
          </div>
        )}
        {/* ─── STEP 1: GATEWAY ─── */}
        {step===1&&(
          <div className="card" style={{padding:"1.25rem"}}>
            <div style={{fontSize:".72rem",color:"#53616f",marginBottom:"1rem",fontWeight:600}}>{t("gateway.select")}</div>

            {/* Gateway type cards */}
            <div className="gatewayGrid" style={{marginBottom:"1rem"}}>
              {GATEWAY_TYPES.map(gw=>(
                <div key={gw.value} onClick={()=>setGateway(g=>({...g,type:gw.value}))}
                  className={`gatewayTile ${gateway.type===gw.value ? "active" : ""}`}>
                  <div className="gatewayName">{gw.label}</div>
                  <div className="gatewayDesc">{t(gw.descKey)}</div>
                </div>
              ))}
            </div>

            {isElectron && (
              <div style={{margin:".8rem 0 1rem",display:"flex",gap:".6rem",alignItems:"center",flexWrap:"wrap"}}>
                <button className="btn ghost" onClick={handleAutoDetectGateway} disabled={detecting || disconnectingGateway}>
                  {detecting ? t("gateway.searching") : t("gateway.detect")}
                </button>
                <button
                  className="btn ghost"
                  onClick={handleDisconnectGateway}
                  disabled={detecting || disconnectingGateway || !gateway.serial_path?.trim() || !["fam14","fgw14usb"].includes(gateway.type)}
                  title={!["fam14","fgw14usb"].includes(gateway.type)
                    ? t("gateway.disconnectTitleWrongType")
                    : !gateway.serial_path?.trim()
                      ? t("gateway.disconnectTitleMissingPort")
                      : t("gateway.disconnectTitleReady")}
                >
                  {disconnectingGateway ? t("gateway.disconnecting") : t("gateway.disconnect")}
                </button>
                <div style={{fontSize:".68rem",color:"#64748b"}}>
                  {t("gateway.detectHelp")}
                </div>
              </div>
            )}

            {/* Dynamic fields based on selected gateway */}
            {(()=>{
              const gw = GATEWAY_TYPES.find(g=>g.value===gateway.type);
              return (
                <div style={{display:"grid",gridTemplateColumns:"minmax(300px,1fr) minmax(360px,1.2fr) minmax(260px,1fr)",gap:".75rem",marginBottom:"1rem",alignItems:"start"}}>
                  {gw?.has_serial&&(
                    <div>
                      <label>{t("gateway.serialPort")}</label>
                      <div style={{display:"flex",gap:".4rem"}}>
              <div style={{display:"flex",flexDirection:"column",gap:".35rem",flex:1}}>
                <select
                  value={ports.some(p=>p.path===gateway.serial_path) ? gateway.serial_path : "__manual__"}
                  onChange={e=>{
                    const value = e.target.value;
                    setGateway(g=>({...g,serial_path:value==="__manual__"?"":value}));
                  }}
                >
                  <option value="__manual__">{language==="en"?"Enter COM port manually":"COM-Port manuell eingeben"}</option>
                  {ports.map(p=>(
                    <option key={p.path} value={p.path}>
                      {p.manufacturer?`${p.path} — ${p.manufacturer}`:p.path}
                    </option>
                  ))}
                </select>
                {!ports.some(p=>p.path===gateway.serial_path)&&(
                  <input
                    value={gateway.serial_path}
                    onChange={e=>setGateway(g=>({...g,serial_path:e.target.value}))}
                    placeholder={t("gateway.serialPortPlaceholder")}
                  />
                )}
              </div>
                        {isElectron&&(
                          <button className="btn ghost" style={{padding:".4rem .7rem",fontSize:".7rem",whiteSpace:"nowrap"}} onClick={handleScanPorts}>{t("common.search")}</button>
                        )}
                      </div>
                      <div style={{fontSize:".62rem",color:"#6b7280",marginTop:".2rem"}}>
                        {isElectron ? t("gateway.scanPortsHelp") : t("gateway.serialPortBrowserHelp")}
                      </div>
                    </div>
                  )}
                  {gw?.has_base_id&&(
                    <div>
                      <label>Base-ID</label>
                      <div style={{display:"flex",gap:".4rem"}}>
                        <input value={gateway.base_id} onChange={e=>setGateway(g=>({...g,base_id:e.target.value}))} placeholder="FF-AA-80-00" style={{flex:"0 0 150px",minWidth:150}}/>
                        {isElectron&&(
                          <button className="btn ghost" style={{padding:".4rem .9rem",fontSize:".72rem",whiteSpace:"nowrap",minWidth:142}} onClick={handleDetectBaseId} disabled={detecting}>
                            {detecting ? t("gateway.readingBaseId") : t("gateway.readBaseId")}
                          </button>
                        )}
                      </div>
                      <div style={{fontSize:".62rem",color:"#6b7280",marginTop:".2rem"}}>
                        {isElectron ? t("gateway.readBaseIdHelp") : t("gateway.baseIdBackHelp")}
                      </div>
                    </div>
                  )}
                  {gw?.has_lan&&(
                    <div>
                      <label>{t("gateway.ipAddress")}</label>
                      <input value={gateway.lan_address} onChange={e=>setGateway(g=>({...g,lan_address:e.target.value}))} placeholder="192.168.1.100"/>
                      <div style={{fontSize:".62rem",color:"#6b7280",marginTop:".2rem"}}>{t("gateway.port5100")}</div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Detect status message */}
            {detectMsg&&(
              <div style={{fontSize:".72rem",padding:".5rem .75rem",borderRadius:5,marginBottom:"1rem",
                background: detectMsg.startsWith("✓")?"#14532d22":"#450a0a22",
                color: detectMsg.startsWith("✓")?"#22c55e":"#f87171",
                border: `1px solid ${detectMsg.startsWith("✓")?"#14532d":"#450a0a"}`}}>
                {detectMsg}
              </div>
            )}

            <div style={{background:"#eef5f8",border:"1px solid #c6d9e4",borderRadius:7,padding:".75rem",marginBottom:"1.2rem",fontSize:".7rem",color:"#64748b",lineHeight:1.8}}>
              <strong style={{color:"#53616f"}}>{t("gateway.setupHeading")}</strong><br/>
              {t("gateway.setup1")}<br/>
              {t("gateway.setup2")}<br/>
              {t("gateway.setup3")}<br/>
              {t("gateway.setup4Before")}
            </div>

            <button className="btn pri" onClick={()=>setStep(2)}>{t("gateway.continueToDevices")}</button>
          </div>
        )}

        {/* ─── STEP 2: DEVICES ─── */}
        {step===2&&(
          <>

            {/* PCT14 Import */}
            <div className="card" style={{padding:"1.1rem",marginBottom:"1rem"}}>
              <div style={{fontSize:".72rem",color:"#53616f",marginBottom:".7rem",fontWeight:600}}>{t("devices.importTitle")}</div>
              <div style={{fontSize:".68rem",color:"#64748b",lineHeight:1.7,marginBottom:".8rem"}}>
                {t("devices.importDescription")}
              </div>
              <label style={{display:"flex",alignItems:"center",gap:".55rem",fontSize:".72rem",marginBottom:".8rem"}}>
                <input type="checkbox" checked={multiBusEnabled} onChange={e=>handleMultiBusToggle(e.target.checked)} style={{width:"auto",margin:0}}/>
                {t("multibus.enabled")}
              </label>
              {multiBusEnabled && <div style={{border:"1px solid #c6d9e4",background:"#f2f8fb",borderRadius:8,padding:".8rem",marginBottom:".85rem"}}>
                <label>{t("multibus.importBus")}</label>
                <select value={importBusId} onChange={e=>setImportBusId(e.target.value)}>
                  <option value="">{t("multibus.addBus")}</option>
                  {busSystems.map(bus=><option key={bus.id} value={bus.id}>{bus.name} · {bus.base_id}</option>)}
                </select>
                {busSystems.find(bus=>bus.id===importBusId) && <>
                  <label style={{marginTop:".6rem"}}>{t("multibus.name")}</label>
                  <input value={busSystems.find(bus=>bus.id===importBusId).name} onChange={e=>setBusSystems(items=>items.map(bus=>bus.id===importBusId ? {...bus,name:e.target.value} : bus))}/>
                </>}
                <div style={{fontSize:".68rem",marginTop:".6rem",lineHeight:1.6}}>{t("multibus.importHint")}</div>
                <label style={{display:"flex",gap:".55rem",alignItems:"center",marginTop:".6rem",fontSize:".72rem"}}>
                  <input type="checkbox" checked={importFam14Gateway} onChange={e=>setImportFam14Gateway(e.target.checked)} style={{width:"auto",margin:0}}/>{t("devices.useFam14Gateway")}
                </label>
                <label style={{display:"flex",gap:".55rem",alignItems:"center",fontSize:".72rem"}}>
                  <input type="checkbox" checked={importFgw14Gateway} onChange={e=>setImportFgw14Gateway(e.target.checked)} style={{width:"auto",margin:0}}/>{t("devices.useFgw14Gateway")}
                </label>
              </div>}
              {!multiBusEnabled && (pct14DetectedFam14 || pct14DetectedFgw14) && (
                <div style={{border:"1px solid #c6d9e4",background:"#f2f8fb",borderRadius:8,padding:".7rem .8rem",marginBottom:".85rem"}}>
                  <div style={{fontSize:".68rem",color:"#53616f",fontWeight:800,marginBottom:".55rem"}}>{t("devices.detectedFromPct14")}</div>
                  {pct14DetectedFam14 && (
                    <label style={{display:"flex",alignItems:"center",gap:".55rem",fontSize:".72rem",color:"#405061",fontWeight:700,marginBottom:pct14DetectedFgw14?".55rem":0}}>
                      <input
                        type="checkbox"
                        checked={importFam14Gateway}
                        onChange={e=>handleImportFam14GatewayToggle(e.target.checked)}
                        style={{width:"auto",margin:0}}
                      />
                      {t("devices.useFam14Gateway")}
                    </label>
                  )}
                  {pct14DetectedFgw14 && (
                    <label style={{display:"flex",alignItems:"center",gap:".55rem",fontSize:".72rem",color:"#405061",fontWeight:700,marginBottom:0}}>
                      <input
                        type="checkbox"
                        checked={importFgw14Gateway}
                        onChange={e=>handleImportFgw14GatewayToggle(e.target.checked)}
                        style={{width:"auto",margin:0}}
                      />
                      {t("devices.useFgw14Gateway")}
                    </label>
                  )}
                </div>
              )}
              <div style={{display:"flex",gap:".55rem",alignItems:"center",flexWrap:"wrap"}}>
                <label className="btn ghost" style={{display:"inline-block",width:"auto",margin:0}}>
                  {t("devices.chooseFile")}
                  <input type="file" accept=".xml,.html,.htm,text/xml,text/html" onChange={handlePct14Import} style={{display:"none"}} />
                </label>
              </div>
              {importMsg&&(
                <div style={{fontSize:".72rem",padding:".5rem .75rem",borderRadius:5,marginTop:".8rem",
                  background: importMsg.startsWith("✓")?"#14532d22":"#450a0a22",
                  color: importMsg.startsWith("✓")?"#22c55e":"#f87171",
                  border: `1px solid ${importMsg.startsWith("✓")?"#14532d":"#450a0a"}`}}>
                  {importMsg}
                </div>
              )}
            </div>

            <div className="card" style={{padding:"1.1rem",marginBottom:"1rem"}}>
              <div style={{fontSize:".72rem",color:"#53616f",marginBottom:".7rem",fontWeight:600}}>{t("minisafe.title")}</div>
              <div style={{fontSize:".68rem",color:"#64748b",lineHeight:1.7,marginBottom:".8rem"}}>{t("minisafe.description")}</div>
              <button className="btn ghost" onClick={()=>{setMiniSafeOpen(true);setMiniSafeError("");}}>{t("minisafe.open")}</button>
              {miniSafeImportMsg&&(
                <div style={{fontSize:".72rem",padding:".5rem .75rem",borderRadius:5,marginTop:".8rem",background:"#14532d22",color:"#22c55e",border:"1px solid #14532d"}}>
                  {miniSafeImportMsg}
                </div>
              )}
            </div>

            {/* Form */}
            <div className="card" style={{padding:"1.1rem",marginBottom:"1rem"}}>
              <div style={{fontSize:".72rem",color:"#53616f",marginBottom:".9rem",fontWeight:600}}>
                {editIdx!==null ? t("devices.editHeading", { number: editIdx + 1 }) : t("devices.addHeading")}
              </div>

              {/* Name · ID · Raum */}
              <div style={{display:"grid",gridTemplateColumns:"minmax(180px,1fr) minmax(340px,1.4fr) minmax(180px,1fr)",gap:".65rem",marginBottom:".65rem"}}>
                <div>
                  <label>{t("devices.name")}</label>
                  <input className={errors.name?"err":""} value={form.name} onChange={e=>{setForm(f=>({...f,name:e.target.value})); setErrors({});}} placeholder={t("devices.namePlaceholder")}/>
                  {errors.name&&<div className="em">{errors.name}</div>}
                </div>
                <div>
                  {String(profile.device_family || "").toUpperCase() === "FTS14EM" && (
                    <>
                      <label>{language === "en" ? "ID range" : "ID-Bereich"}</label>
                      <select
                        value={form.id_range || "1"}
                        onChange={e => {
                          const previousExpected = fts14emBaseIdForRange(form.id_range || "1");
                          const nextRange = e.target.value;
                          const nextExpected = fts14emBaseIdForRange(nextRange);
                          setForm(f => ({
                            ...f,
                            id_range: nextRange,
                            dev_id: !f.dev_id || normalizeId(f.dev_id) === previousExpected ? nextExpected : f.dev_id,
                          }));
                          setErrors({});
                        }}
                        style={{marginBottom:".5rem"}}
                      >
                        {FTS14EM_ID_RANGES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select>
                    </>
                  )}
                  {String(profile.device_family || "").toUpperCase() === "FWG14MS" && (
                    <>
                      <label>{t("devices.fwg14msIdRange")}</label>
                      <select
                        value={form.fwg14ms_id_range || fwg14msRangeForReceiveId(form.dev_id)}
                        onChange={e => {
                          const nextRange = e.target.value;
                          setForm(f => ({
                            ...f,
                            fwg14ms_id_range: nextRange,
                            dev_id: nextRange === "manual"
                              ? f.dev_id : fwg14msBaseIdForRange(nextRange),
                          }));
                          setErrors({});
                        }}
                        style={{marginBottom:".5rem"}}
                      >
                        {FWG14MS_ID_RANGES.map(item => (
                          <option key={item.value} value={item.value}>
                            {t("devices.fwg14msPosition", { position:item.value, start:item.baseId, end:item.endId })}
                          </option>
                        ))}
                        <option value="manual">{t("devices.fwg14msManualId")}</option>
                      </select>
                    </>
                  )}
                  <label>{t("devices.deviceId")}</label>
                  <div style={{display:"flex",gap:".35rem"}}>
                    <input className={errors.dev_id?"err":""} value={form.dev_id} aria-describedby={learnMsg && learnMsgTarget === "device" ? "device-id-learning-status" : undefined} onChange={e=>{setForm(f=>({...f,dev_id:e.target.value, fwg14ms_id_range:String(profile.device_family || "").toUpperCase()==="FWG14MS" ? fwg14msRangeForReceiveId(e.target.value) : f.fwg14ms_id_range})); setErrors({});}} placeholder={String(profile.device_family || "").toUpperCase() === "FTS14EM" ? "00-00-10-01" : (String(profile.device_family || "").toUpperCase() === "FWG14MS" ? "00-00-18-00" : "FF-AA-BB-CC")} style={{flex:1,minWidth:170}}/>
                    {String(profile.device_family || "").toUpperCase() !== "FWG14MS" && <button
                      className="btn ghost"
                      onClick={learningIdTarget === "device" ? handleCancelLearnDeviceId : (String(profile.device_family || "").toUpperCase() === "FTS14EM" ? handleLearnFts14emBaseId : handleLearnDeviceId)}
                      disabled={cancelingLearnId || (learningId && learningIdTarget !== "device")}
                      title={learningIdTarget === "device" ? t("devices.cancelDetectTitle") : String(profile.device_family || "").toUpperCase() === "FTS14EM"
                        ? (language === "en" ? "Press the same E1 button five times; detection only fills the ID field" : "Dieselbe E1-Taste fünfmal drücken; die Erkennung füllt nur das ID-Feld")
                        : t("devices.autoDetectTitle")}
                      style={{width:"auto",whiteSpace:"nowrap",padding:".55rem .7rem"}}
                    >
                      {learningIdTarget === "device"
                        ? t("common.cancel")
                        : String(profile.device_family || "").toUpperCase() === "FTS14EM"
                          ? (language === "en" ? "Detect base ID (5× E1)" : "Basis-ID erkennen (5× E1)")
                          : t("devices.autoDetect")}
                    </button>}
                  </div>
                  {errors.dev_id&&<div className="em">{errors.dev_id}</div>}
                  {learnMsg && learnMsgTarget === "device" && <div id="device-id-learning-status" role="status" style={{fontSize:".65rem",marginTop:".35rem",color:learnMsg.startsWith("✓")?"#22c55e":learnMsg.startsWith("✗")?"#f87171":"#2f6f8f",lineHeight:1.45}}>{learnMsg}</div>}
                  {String(profile.device_family || "").toUpperCase() === "FWG14MS" && (
                    <>
                      <label style={{marginTop:8}}>{t("devices.fwg14msBusAddress")}</label>
                      <input className={errors.bus_address?"err":""} value={form.bus_address || ""} onChange={e=>{setForm(f=>({...f,bus_address:e.target.value}));setErrors({});}} placeholder="00-00-00-3B"/>
                      {errors.bus_address&&<div className="em">{errors.bus_address}</div>}
                      <div style={{fontSize:".65rem",marginTop:".35rem",color:"#53616f",lineHeight:1.45}}>{t("devices.fwg14msHint")}</div>
                    </>
                  )}
                  {String(profile.device_family || "").toUpperCase() === "FTS14EM" && (
                    <div style={{fontSize:".65rem",marginTop:".35rem",color:"#53616f",lineHeight:1.45}}>
                      {language === "en"
                        ? "Select the ID range, use FGW14-USB/FAM14 and press the same E1 button five times. Detection fills only the ID field; click Add to save the device."
                        : "ID-Bereich auswählen, FGW14-USB/FAM14 verwenden und dieselbe E1-Taste fünfmal drücken. Die Erkennung füllt nur das ID-Feld; erst Hinzufügen speichert das Gerät."}
                    </div>
                  )}
                  {String(profile.device_family || "").toUpperCase() === "F4USM61B" && [1,2,4,5,7].includes(Number(profile.operating_mode || 0)) && <>
                    <label style={{marginTop:8}}>{language === "en" ? "Battery ID" : "Batterie-ID"}</label>
                    <div style={{display:"flex",gap:8,alignItems:"center"}}>
                      <input className={errors.physical_unique_id?"err":""} value={form.physical_unique_id || ""} aria-describedby={learnMsg && learnMsgTarget === "battery" ? "battery-id-learning-status" : undefined} onChange={e=>{setForm(f=>({...f,physical_unique_id:e.target.value}));setErrors({});}} placeholder="05-A9-8E-FA" style={{flex:1,minWidth:170}}/>
                      <button className="btn ghost" onClick={learningIdTarget === "battery" ? handleCancelLearnDeviceId : handleLearnF4usmPhysicalId} disabled={cancelingLearnId || (learningId && learningIdTarget !== "battery")} title={learningIdTarget === "battery" ? t("devices.cancelDetectTitle") : (language === "en" ? "Set all jumpers, then press E2" : "Alle Jumper stecken, danach E2 betätigen")} style={{width:"auto",whiteSpace:"nowrap",padding:".55rem .7rem"}}>
                        {learningIdTarget === "battery" ? t("common.cancel") : (language === "en" ? "Learn battery ID" : "Batterie-ID einlernen")}
                      </button>
                    </div>
                    {errors.physical_unique_id&&<div className="em">{errors.physical_unique_id}</div>}
                    {learnMsg && learnMsgTarget === "battery" && <div id="battery-id-learning-status" role="status" style={{fontSize:".65rem",marginTop:".35rem",color:learnMsg.startsWith("✓")?"#22c55e":learnMsg.startsWith("✗")?"#f87171":"#2f6f8f",lineHeight:1.45}}>{learnMsg}</div>}
                  </>}
                </div>
                <div>
                  <label>{t("devices.roomOptional")}</label>
                  <input value={form.room} onChange={e=>setForm(f=>({...f,room:e.target.value}))} placeholder={t("devices.roomPlaceholder")}/>
                </div>
              </div>

              {/* EEP */}
              <div style={{marginBottom:".65rem"}}>
                <label>{t("devices.deviceEep")}</label>
                <select value={form.eep} onChange={e=>changeEep(e.target.value)}>
                  {!EEP_DB[form.eep] && form.eep && (
                    <option value={form.eep} disabled>{language === "en" ? `Unknown saved profile (${form.eep})` : `Unbekanntes gespeichertes Profil (${form.eep})`}</option>
                  )}
                  {[...new Set(Object.values(EEP_DB).map(e => e.group))].map(g=>(
                    <optgroup key={g} label={`── ${translateGroup(language, g)}`}>
                      {Object.entries(EEP_DB).filter(([,v])=>v.group===g).map(([k,v])=>(
                        <option key={k} value={k}>{translateDeviceProfileLabel(language, v)}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Home Assistant entity domain: optional per-device override. */}
              {supportsLightSwitchSelection(profile) && (
                <div style={{maxWidth:370,marginBottom:".7rem"}}>
                  <label htmlFor="device-platform-selection">
                    {language === "en" ? "Home Assistant entity type" : "Home-Assistant-Entität"}
                  </label>
                  <select
                    id="device-platform-selection"
                    value={effectivePlatformForDevice(form, profile)}
                    onChange={e=>setForm(current=>({
                      ...current,
                      platform_override:e.target.value === profile.platform ? "" : e.target.value
                    }))}
                  >
                    <option value="light">Light</option>
                    <option value="switch">Switch</option>
                  </select>
                  <div style={{fontSize:".68rem",color:"#53616f",lineHeight:1.5,marginTop:".3rem"}}>
                    {language === "en"
                      ? `Device database default: ${profile.platform}. This only changes the YAML section (light/switch), not the controller ID, teach-in, or actuator hardware.`
                      : `Vorgabe aus der Gerätedatenbank: ${profile.platform}. Die Auswahl ändert nur den YAML-Bereich (light/switch), nicht die Sender-ID, das Einlernen oder den Aktor.`}
                  </div>
                </div>
              )}

              {/* FTR model is independent from the FHK / TF61 mode selected above. */}
              {isFtrRoomControllerDevice(form) && (
                <div style={{maxWidth:380,marginBottom:".7rem"}}>
                  <label htmlFor="ftr-physical-model">
                    {language === "en" ? "Physical FTR model" : "FTR-Gerätemodell"}
                  </label>
                  <select id="ftr-physical-model"
                    value={ftrModelForDevice(form)}
                    onChange={e => setForm(current => ({
                      ...current,
                      ftr_model: e.target.value,
                      device_type: e.target.value,
                    }))}
                  >
                    {FTR_ROOM_CONTROLLER_MODELS.map(model => (
                      <option value={model} key={model}>{model}</option>
                    ))}
                  </select>
                  <div style={{fontSize:".68rem",color:"#53616f",lineHeight:1.5,marginTop:".3rem"}}>
                    {language === "en"
                      ? "Choose the actual model printed on the sensor. The FHK/TF61 operating mode remains independent; YAML uses this model as device_type."
                      : "Bitte den tatsächlichen Gerätetyp auswählen. Die FHK-/TF61-Betriebsart bleibt unabhängig; der YAML-Export verwendet das ausgewählte Modell als device_type."}
                  </div>
                </div>
              )}

              {/* FTR frost protection is already encoded as the normal
                   8 °C setpoint in DB2, not as an independent YAML value. */}
              {isFtrRoomControllerDevice(form) && String(profile.room_controller_mode || "").toLowerCase() === "fhk" && (
                <div style={{fontSize:".7rem",color:"#2f6f8f",background:"#eef5f8",border:"1px solid #c6d9e4",borderRadius:5,padding:".5rem .7rem",marginBottom:".65rem",lineHeight:1.5}}>
                  {language === "en"
                    ? "Frost protection: the sensor reports 8 °C as its normal DB2 target temperature in A5-10-06. There is no separate frost-temperature telegram field or YAML setting."
                    : "Frostschutz: Der FTR meldet 8 °C als normalen Solltemperaturwert in DB2 (A5-10-06). Kein separates Frostschutz-Telegrammfeld und keine zusätzliche YAML-Einstellung."}
                </div>
              )}

              {/* Info */}
              {profile.eltako&&(
                <div style={{fontSize:".7rem",color:"#2f6f8f",background:"#eef5f8",border:"1px solid #c6d9e4",borderRadius:5,padding:".38rem .7rem",marginBottom:".65rem",lineHeight:1.5}}>
                   <strong>{profile.eltako}</strong>
                  {"  "}<span style={{color:PC[effectivePlatformForDevice(form,profile)]??""}}>{PI[effectivePlatformForDevice(form,profile)]??""} {effectivePlatformForDevice(form,profile)}</span>
                </div>
              )}

              {/* device_class */}
              {profile.device_classes&&(
                <div style={{maxWidth:220,marginBottom:".65rem"}}>
                  <label>{t("devices.deviceClass")}</label>
                  <select value={form.device_class} onChange={e=>setForm(f=>({...f,device_class:e.target.value}))}>
                    {profile.device_classes.map(dc=><option key={dc} value={dc}>{dc}</option>)}
                  </select>
                </div>
              )}

              {["FHK14","F4HK14","FAE14LPR","FAE14SSR"].some(model => String(form.device_type || profile.device_type || "").toUpperCase().includes(model)) && (
                <div style={{maxWidth:550,marginBottom:".7rem"}}>
                  <label>{language === "en" ? "Temperature reference for this heating channel" : "Temperaturreferenz für diesen Heizkanal"}</label>
                  <select
                    value={form.heating_control_mode || "ha_external"}
                    onChange={e=>setForm(current=>({...current,heating_control_mode:e.target.value}))}
                  >
                    <option value="ha_external">{language === "en" ? "External Home Assistant temperature – FG1 / function 64" : "Externer HA-Temperatursensor – Funktionsgruppe 1 / Funktion 64"}</option>
                    <option value="learned_sensor">{language === "en" ? "Sensor already learned in actuator – HA setpoint FG3 / function 65" : "Im Aktor eingelernter Temperatursensor – HA-Sollwert Gruppe 3 / Funktion 65"}</option>
                  </select>
                  {editIdx !== null && String(devices[editIdx]?.heating_control_mode || "ha_external") !== String(form.heating_control_mode || "ha_external") && (
                    <div role="status" style={{fontSize:".73rem",marginTop:".4rem",fontWeight:600,color:"#a3540a"}}>
                      {language === "en"
                        ? "Actuator setting changed: save the device and explicitly write the sender IDs to the actuator. The change is not active until the write is verified."
                        : "Aktoreinstellung geändert: Gerät speichern und anschließend die Sender-IDs ausdrücklich in den Aktor schreiben. Bis zur bestätigten Übertragung ist die Änderung nicht aktiv."}
                    </div>
                  )}
                  <div style={{fontSize:".68rem",color:"#53616f",lineHeight:1.5,marginTop:".35rem"}}>
                    {(form.heating_control_mode || "ha_external") === "learned_sensor"
                      ? (language === "en" ? "Requires a matching pre-learned sensor in FG1. The writer leaves that sensor unchanged and programs only the HA setpoint in FG3." : "Voraussetzung: Ein passender Temperatursensor ist bereits in Gruppe 1 eingelernt. Der Writer belässt diesen Sensor und schreibt den HA-Sollwert nur in Gruppe 3.")
                      : (language === "en" ? "The HA sender occupies the FG1 thermostat slot and may replace an earlier function-64 sender for this channel." : "Die HA-Sender-ID belegt den Temperaturreglerplatz in Gruppe 1 und kann dort eine bisherige Funktion-64-Sender-ID dieses Kanals ersetzen.")}
                  </div>
                </div>
              )}

              {(isSeries14HeatingActuator({ ...form, device_type: form.device_type || profile.device_type })
                  || isFhk61RadioThermostat({ ...form, device_type: form.device_type || profile.device_type })) && (
                <div style={{maxWidth:550,marginBottom:".7rem",padding:".7rem",border:"1px solid #c6d9e4",borderRadius:7,background:"#f4f8fb"}}>
                  <strong style={{fontSize:".76rem",color:"#245b7a"}}>
                    {language === "en" ? "Operating-mode sender (fourfold RPS pushbutton)" : "Betriebsartensender (Vierfach-RPS-Taster)"}
                  </strong>
                  <p style={{fontSize:".7rem",margin:".4rem 0"}}>
                    {language === "en"
                      ? "The existing controller sender ID remains responsible for temperature/setpoint. Leave this blank to reuse it for operating modes."
                      : "Die bisherige Sender-ID steuert weiterhin Temperatur und Sollwert. Leer lassen, um dieselbe Sender-ID für die Betriebsarten zu verwenden."}
                  </p>
                  <label>{language === "en" ? "Separate operating-mode sender ID (optional)" : "Separate Betriebsarten-Sender-ID (optional)"}</label>
                  <input
                    className={errors.operating_mode_sender_id ? "err" : ""}
                    value={form.operating_mode_sender_id || ""}
                    onChange={e=>{setForm(current=>({...current,operating_mode_sender_id:e.target.value.toUpperCase()}));setErrors({});}}
                    placeholder={language === "en" ? "Empty = use the temperature sender" : "Leer = Sender-ID des Temperaturreglers verwenden"}
                  />
                  {errors.operating_mode_sender_id && <div className="em">{errors.operating_mode_sender_id}</div>}
                  <div style={{fontSize:".68rem",color:"#53616f",lineHeight:1.5,marginTop:".4rem"}}>
                    {isSeries14HeatingActuator({ ...form, device_type: form.device_type || profile.device_type })
                      ? (language === "en"
                        ? "Series-14: FG4 / function 30 is written separately for each channel using the selected Series-14 gateway. FG1/F64 and FG3/F65 are preserved."
                        : "Series-14: FG4 / Funktion 30 wird je Heizkanal über das ausgewählte Series-14-Gateway geschrieben. Die Temperaturzuordnung FG1/F64 bzw. FG3/F65 bleibt getrennt.")
                      : (language === "en"
                        ? "FHK61 radio actuator: no FG4 programming. Teach the RPS sender separately on the physical actuator; transmission is not proof of learning."
                        : "FHK61-Funkaktor: Keine FG4-Programmierung. Den RPS-Sender am physischen Aktor separat einlernen; ein gesendetes Telegramm ist keine Einlernbestätigung.")}
                  </div>
                  {isFhk61RadioThermostat({ ...form, device_type: form.device_type || profile.device_type }) && (
                    <div style={{fontSize:".69rem",lineHeight:1.6,marginTop:".45rem"}}>
                      <strong>{language === "en" ? "Manual FHK61 teach-in" : "FHK61-Betriebsartensender manuell einlernen"}</strong>
                      <ol style={{paddingLeft:"1.2rem",margin:".3rem 0"}}>
                        <li>{language === "en" ? "Set the lower dial to 4.5 (right stop)." : "Unteren Drehschalter auf 4,5 (Rechtsanschlag) stellen."}</li>
                        <li>{language === "en" ? "Set the upper dial to LRN; the LED should flash calmly." : "Oberen Drehschalter auf LRN stellen; LED blinkt ruhig."}</li>
                        <li>{language === "en" ? "Operate the assigned fourfold RPS sender once (e.g. 0x70 = Home). Check the actuator LED: it should go out." : "Den zugeordneten Vierfach-RPS-Sender einmal betätigen (z. B. 0x70 = Home). LED am Aktor kontrollieren: sie sollte erlöschen."}</li>
                        <li>{language === "en" ? "Restore both dials to the operating positions and verify all four modes on the device." : "Beide Drehschalter in die Betriebsstellung zurückdrehen und alle vier Betriebsarten am Aktor prüfen."}</li>
                      </ol>
                      <div>{language === "en"
                        ? "RPS data byte (not the EnOcean status byte): 0x70 Home, 0x50 Sleep (−4 K), 0x30 Eco (−2 K), 0x10 Off / frost protection."
                        : "RPS-Datenbyte (nicht EnOcean-Statusbyte): 0x70 Home, 0x50 Sleep (−4 K), 0x30 Eco (−2 K), 0x10 Aus / Frostschutz."}</div>
                      <div style={{fontWeight:600,color:"#a3540a",marginTop:".3rem"}}>
                        {language === "en"
                          ? "EEDTOY prepares the sender configuration. No automatic RPS telegram is sent and no learning success is claimed."
                          : "EEDTOY bereitet die Senderzuordnung vor. Es wird kein RPS-Telegramm automatisch gesendet und kein Lernerfolg behauptet."}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {profile.pwm_mode === "direct" && (
                <div style={{maxWidth:550,marginBottom:".7rem"}}>
                  <label>{language === "en" ? "PWM base period (seconds)" : "PWM-Basiszeit (Sekunden)"}</label>
                  <input type="number" min="10" max="1000" step="10"
                    className={errors.pwm_period_seconds ? "err" : ""}
                    value={form.pwm_period_seconds ?? profile.pwm_period_seconds ?? 120}
                    onChange={e=>{setForm(current=>({...current,pwm_period_seconds:Number(e.target.value)}));setErrors({});}}
                  />
                  {errors.pwm_period_seconds && <div className="em">{errors.pwm_period_seconds}</div>}
                  <div style={{fontSize:".68rem",color:"#53616f",lineHeight:1.5,marginTop:".35rem"}}>
                    {language === "en"
                      ? "FHK61SSR direct PWM is a separate operating mode: teaching a PWM sender disables the thermostat's internal temperature regulation. Use either PWM or A5-10-06 temperature control for one physical actuator."
                      : "FHK61SSR-Direkt-PWM ist eine eigene Betriebsart: Nach dem Einlernen eines PWM-Senders wird die interne Temperaturregelung des Aktors deaktiviert. Für denselben Aktor entweder PWM oder A5-10-06-Temperaturregelung verwenden."}
                  </div>
                </div>
              )}

              {String(profile.device_family || "").toUpperCase()==="F2L14"&&(
                <div style={{maxWidth:320,marginBottom:".65rem"}}>
                  <label>{t("devices.f2l14Mode")}</label>
                  <select value={form.f2l14_mode||profile.f2l14_mode||"exclusive"} onChange={e=>setForm(f=>({...f,f2l14_mode:e.target.value}))}>
                    <option value="exclusive">{t("devices.f2l14Exclusive")}</option>
                    <option value="additive">{t("devices.f2l14Additive")}</option>
                  </select>
                </div>
              )}

              {/* Read-only model-specific learning guide. Never programs a device. */}
              {/(?:61|62|72)(?:[A-Z0-9/-]|$)/i.test(String(form.device_type || profile.device_type || "")) && (
                <div style={{marginBottom:".65rem"}}>
                  <button type="button" className="btn ghost"
                    onClick={()=>window.electronAPI?.openDecentralizedTeachInHelp?.(
                      String(form.device_type || profile.device_type || "").trim()
                    )}
                    disabled={!isElectron}
                  >
                    {language === "en" ? "Teach-in help for this actuator…" : "Einlernhilfe für diesen Aktor öffnen…"}
                  </button>
                </div>
              )}

              {/* Sender */}
              {profile.needs_sender&&(
                <div style={{background:"#eef5f8",border:"1px solid #c6d9e4",borderRadius:7,padding:".75rem",marginBottom:".65rem"}}>
                  <div style={{fontSize:".66rem",color:"#2f6f8f",marginBottom:".5rem",fontWeight:600}}>
                    {t("devices.senderAuto")}
                  </div>
                  <div style={{fontSize:".65rem",color:"#6b7280",marginBottom:".5rem"}}>
                    {t("devices.senderHelp")}
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:".6rem"}}>
                    <div>
                      <label>{t("devices.senderId")}</label>
                      <input className={errors.sender_id?"err":""} value={form.sender_id || (profile.needs_sender ? autoSenderIdForGateway(gateway, devices) : "")} onChange={e=>{setForm(f=>({...f,sender_id:e.target.value})); setErrors({});}} placeholder={autoSenderIdForGateway(gateway, devices) || `${gateway.base_id.slice(0,-2)}01`}/>
                      {errors.sender_id&&<div className="em">{errors.sender_id}</div>}
                    </div>
                    <div>
                      <label>{t("devices.senderEep")}</label>
                      <input value={form.sender_eep||profile.sender_eep||""} onChange={e=>setForm(f=>({...f,sender_eep:e.target.value}))} placeholder={profile.sender_eep}/>
                    </div>
                    {profile.platform==="cover"&&<>
                      <div><label>{t("devices.openTime")}</label><input type="number" value={form.time_opens} onChange={e=>setForm(f=>({...f,time_opens:e.target.value}))} placeholder="25"/></div>
                      <div><label>{t("devices.closeTime")}</label><input type="number" value={form.time_closes} onChange={e=>setForm(f=>({...f,time_closes:e.target.value}))} placeholder="24"/></div>
                    </>}
                  </div>
                </div>
              )}

              <div style={{display:"flex",gap:".55rem"}}>
                <button className="btn pri" onClick={handleAdd}>{editIdx!==null?t("common.save"):t("common.add")}</button>
                {editIdx!==null&&<button className="btn ghost" onClick={()=>{setEditIdx(null);setForm(createEmptyForm());setErrors({});}}>{t("common.cancel")}</button>}
              </div>
            </div>

            {/* Device list */}
            {devices.length>0?(
              <div className="card" style={{marginBottom:"1rem"}}>
                <div style={{padding:".8rem 1.1rem",borderBottom:"1px solid #d9e0e7",display:"flex",justifyContent:"space-between",alignItems:"center",gap:".75rem"}}>
                  <span style={{fontSize:".75rem",color:"#53616f"}}>
                    {t("devices.listTitle")} <strong style={{color:"#2f6f8f"}}>{devices.length}</strong>
                  </span>
                  <div style={{display:"flex",gap:".45rem",alignItems:"center"}}>
                    <button className="btn del" onClick={handleDeleteAllDevices}>{t("common.deleteAll")}</button>
                    <button className="btn pri" onClick={handleGenerate}>{t("common.generateYaml")}</button>
                  </div>
                </div>
                <div style={{padding:".65rem 1.1rem",borderBottom:"1px solid #d9e0e7",background:"#f2f8fb",fontSize:".7rem",color:"#405061"}}>
                  {t("routing.explanation")}
                  {pendingSenderDevices(devices, gatewayKey(gateway), pct14GatewayBaseId).length > 0 && (
                    <strong style={{display:"block",marginTop:".35rem",color:"#9a3412"}}>
                      {t("routing.pendingCount", { count: pendingSenderDevices(devices, gatewayKey(gateway), pct14GatewayBaseId).length })}
                    </strong>
                  )}
                </div>
                {devices.map((d,i)=>{
                  const col = PC[d.platform]??"#2f6f8f";
                  const selectedKey = exportGatewayForDevice(d, gatewayKey(gateway));
                  const availableRoutes = currentGatewayBlocks.filter(gw =>
                    gatewayCanExportDevice(d, gw, pct14GatewayBaseId)
                  );
                  return(
                    <div key={i} className="rh" style={{display:"flex",alignItems:"center",gap:".65rem",padding:".65rem 1.1rem",borderBottom:i<devices.length-1?"1px solid #d9e0e7":"none"}}>
                      <span style={{fontSize:".6rem",padding:".12rem .4rem",borderRadius:3,background:col+"20",color:col,fontWeight:600,flexShrink:0,whiteSpace:"nowrap"}}>{PI[d.platform]} {translatePlatform(language, d.platform)}</span>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{color:"#111827",fontWeight:600,fontSize:".82rem",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{d.name}</div>
                        <div style={{color:"#6b7280",fontSize:".68rem"}}>{multiBusEnabled && d.bus_system_id ? `${busSystems.find(bus=>bus.id===d.bus_system_id)?.name || d.bus_system_id} · ` : ""}{d.dev_id} · {d.source_device_type || d.eep.replace(/-sw$/,"")}{d.room?" · "+d.room:""}</div>
                      </div>
                      <div style={{display:"flex",gap:".55rem",alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end",flexShrink:0}}>
                        <div style={{display:"flex",flexDirection:"column",gap:".22rem",alignItems:"flex-start"}}>
                          <span style={{fontSize:".62rem",fontWeight:700,color:"#53616f"}}>{t("routing.gatewayForDevice")}</span>
                          <div style={{display:"flex",gap:".5rem",alignItems:"center",flexWrap:"wrap",maxWidth:420}}>
                            {availableRoutes.map(gw=>(
                              <label key={gatewayKey(gw)} title={gw.base_id || ""} style={{display:"flex",gap:".22rem",alignItems:"center",margin:0,fontSize:".66rem",cursor:"pointer",whiteSpace:"nowrap"}}>
                                <input type="checkbox" checked={selectedKey===gatewayKey(gw)}
                                  onChange={e=>handleDeviceGatewaySelection(i,e.target.checked?gatewayKey(gw):"")}
                                  style={{width:"auto",margin:0}}/>
                                {gw.type}{gw.base_id?" · "+gw.base_id:""}
                              </label>
                            ))}
                            {!availableRoutes.length&&<span style={{fontSize:".65rem",color:"#b42318"}}>{t("routing.noCompatibleGateway")}</span>}
                            {selectedKey&&!availableRoutes.some(gw=>gatewayKey(gw)===selectedKey)&&
                              <span style={{fontSize:".65rem",color:"#b42318"}}>{t("routing.invalidDeviceRoute")}</span>}
                          </div>
                          {senderProgrammingIsPending(d,gatewayKey(gateway),pct14GatewayBaseId)&&(
                            <span style={{fontSize:".62rem",fontWeight:700,color:"#b45309"}}>{t("routing.mustWrite")}</span>
                          )}
                        </div>
                        <button className="btn edit" onClick={()=>handleEdit(i)}>{t("devices.editButton")}</button>
                        <button className="btn del" onClick={()=>handleDelete(i)}>✕</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ):(
              <div style={{textAlign:"center",padding:"2rem",border:"1px dashed #b9c7d3",borderRadius:10,marginBottom:"1rem",color:"#8a96a3"}}>
                <div style={{fontSize:"1.8rem",marginBottom:".3rem"}}>📡</div>
                <div style={{fontSize:".78rem"}}>{t("devices.noDevices")}</div>
              </div>
            )}

            <div style={{display:"flex",gap:".5rem"}}>
              <button className="btn ghost" onClick={()=>setStep(1)}>{t("devices.backToGateway")}</button>
              {devices.length>0&&<button className="btn pri" onClick={handleGenerate}>{t("common.generateYaml")}</button>}
            </div>
          </>
        )}

        {/* ─── STEP 3: YAML ─── */}
        {step===3&&(
          <>
            {pendingSenderDevices(devices, gatewayKey(gateway), pct14GatewayBaseId).length>0&&(
              <div style={{marginBottom:".85rem",padding:".85rem 1rem",border:"1px solid #fed7aa",borderRadius:8,background:"#fff7ed",color:"#92400e",fontSize:".75rem",lineHeight:1.6}}>
                <strong>{t("routing.mustWrite")}</strong> · {t("routing.yamlWarning", { count:pendingSenderDevices(devices, gatewayKey(gateway), pct14GatewayBaseId).length })}
              </div>
            )}
            <div className="card" style={{marginBottom:"1rem",padding:"1rem 1.1rem"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:"1rem",flexWrap:"wrap",marginBottom:".8rem"}}>
                <div>
                  <div style={{fontSize:".82rem",fontWeight:700,color:"#1f2937"}}>{t("yaml.writeTitle")}</div>
                  <div style={{fontSize:".68rem",color:"#667485",marginTop:".25rem",lineHeight:1.55}}>
                    {t("yaml.writeDescription")}
                  </div>
                </div>
                <span className="statusPill">{t("common.senderCount", { count: senderProgrammingEntries.length })}</span>
              </div>
              {multiBusEnabled && <div style={{marginBottom:".8rem"}}>
                <label>{t("multibus.writeBus")}</label>
                <select value={writeBusId} disabled={writingSenders || writeGatewayBusy} onChange={e=>{setWriteBusId(e.target.value);if(!writeBusPortManual)setWriteBusPort("");setWriteSenderMsg("");setWriteSenderSummary(null);setWriteSenderLog([]);}}>
                  <option value="">{t("multibus.selectBus")}</option>
                  {busSystems.map(bus=><option key={bus.id} value={bus.id}>{bus.name} · {bus.base_id}</option>)}
                </select>
                <div style={{fontSize:".68rem",marginTop:".45rem",lineHeight:1.6}}>{t("multibus.writeHint")}</div>
              </div>}
              <div title={!busWriteGatewayAvailable ? busWriteHint : ""} style={{opacity:hasRs485Gateway?1:.48}}>
                <div style={{display:"grid",gridTemplateColumns:"minmax(210px,1fr) minmax(260px,1.2fr) auto",gap:".65rem",alignItems:"start"}}>
                  <div>
                    <label>{t("yaml.busComPort")}</label>
                    <input disabled={!hasRs485Gateway || writingSenders || writeGatewayBusy} value={writeBusPort || defaultBusWritePort} onChange={e=>{setWriteBusPort(e.target.value);setWriteBusPortManual(Boolean(e.target.value.trim()));setWriteGatewayConnection(null);}} placeholder={t("gateway.serialPortPlaceholder")} list="serial-port-list" style={{height:42,minHeight:42}}/>
                  </div>
                  <div>
                    <label>{t("yaml.senderIdsFromGateway")}</label>
                    <div style={{height:42,minHeight:42,display:"flex",alignItems:"center",padding:"0 .75rem",border:"1px solid #b9c7d3",borderRadius:7,background:"#f7f9fb",fontSize:".78rem",color:"#405061",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={senderGatewaySummary}>
                      {senderGatewaySummary || "-"}
                    </div>
                  </div>
                  <div>
                    <label style={{visibility:"hidden"}}>{t("yaml.writeToActuators")}</label>
                    <div style={{display:"flex",flexDirection:"column",gap:".45rem"}}>
                      <button className="btn pri" onClick={handleWriteSenderIds} disabled={!canWriteSenderIds} style={{whiteSpace:"nowrap",height:42,minHeight:42}} title={!busWriteGatewayConnected ? busWriteHint : ""}>
                        {writingSenders ? t("yaml.writing") : t("yaml.writeToActuators")}
                      </button>
                      <button className="btn ghost" onClick={handleCancelWriteSenderIds} disabled={!writingSenders} style={{whiteSpace:"nowrap",height:36,minHeight:36}}>
                        {t("common.cancel")}
                      </button>
                      <button className="btn ghost" onClick={busWriteGatewayConnected ? handleDisconnectWriteGateway : handleConnectWriteGateway} disabled={writeGatewayBusy || !hasRs485Gateway || !expectedWriteBaseId || !isElectron} style={{whiteSpace:"nowrap",height:36,minHeight:36}}>
                        {connectingWriteGateway ? t("gateway.connecting") : disconnectingGateway ? t("gateway.disconnecting") : t(busWriteGatewayConnected ? "gateway.disconnect" : "gateway.connect")}
                      </button>
                    </div>
                  </div>
                </div>
                {pendingActuatorChanges > 0 && (
                  <div role="status" style={{marginTop:".6rem",padding:".55rem .7rem",fontSize:".75rem",border:"1px solid #f0bf79",borderRadius:6,background:"#fff7ed",color:"#9a3412"}}>
                    {language === "en"
                      ? `${pendingActuatorChanges} actuator change(s) not yet written. Save the project separately; select the correct Series-14 bus and use "Write to actuators" to apply the changes.`
                      : `${pendingActuatorChanges} Aktoränderung(en) noch nicht geschrieben. Das Speichern des Projekts überträgt keine Änderungen an den Aktor. Passenden Series-14-Bus auswählen und „In Aktoren schreiben“ ausführen.`}
                  </div>
                )}
                {writingSenders&&(()=>{
                  const total = Number(writeSenderProgress.total || senderProgrammingEntries.length || 0);
                  const processed = Math.min(total, Number(writeSenderProgress.processed || 0));
                  const percent = total > 0 ? Math.round((processed / total) * 100) : 0;
                  const phaseText = writeSenderProgress.phase === "connecting" ? t("senderWrite.connecting")
                    : writeSenderProgress.phase === "scanning" ? t("senderWrite.scanning")
                    : writeSenderProgress.phase === "canceling" ? t("senderWrite.canceling")
                    : writeSenderProgress.phase === "writing" ? runtimeText(writeSenderProgress.message || t("senderWrite.writingProgress"))
                    : t("senderWrite.preparing");
                  return <div style={{marginTop:".7rem"}}>
                    <div style={{height:10,borderRadius:999,background:"#dbe5eb",overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${percent}%`,background:"#2f6f8f",transition:"width .18s ease"}}/>
                    </div>
                    <div style={{display:"flex",justifyContent:"space-between",gap:".75rem",fontSize:".68rem",color:"#53616f",marginTop:".35rem"}}>
                      <span>{t("senderWrite.processed", { processed, total })}</span>
                      <strong>{percent}%</strong>
                    </div>
                    <div style={{fontSize:".64rem",color:"#6b7280",marginTop:".25rem",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} title={phaseText}>{phaseText}</div>
                  </div>;
                })()}
              </div>
              {!busWriteGatewayAvailable&&<div style={{fontSize:".68rem",marginTop:".65rem",padding:".5rem .7rem",borderRadius:5,background:"#fff7ed",color:"#9a3412",border:"1px solid #fed7aa"}}>{t(hasRs485Gateway ? "senderWrite.autoPortHint" : "yaml.writeDisabled")}</div>}
              {(writeSenderSummary||writeSenderMsg)&&(()=>{
                const message = writeSenderSummary
                  ? t("senderWrite.done", writeSenderSummary)
                  : runtimeText(writeSenderMsg);
                return <div style={{fontSize:".72rem",marginTop:".75rem",padding:".5rem .7rem",borderRadius:5,background:message.startsWith("✓")?"#14532d22":message.startsWith("✗")?"#450a0a22":"#eef5f8",color:message.startsWith("✓")?"#166534":message.startsWith("✗")?"#b42318":"#2f6f8f",border:"1px solid #c6d9e4"}}>{message}</div>;
              })()}
              {(writeSenderDiagnosticPath || writeSenderDiagnosticError) && (
                <div style={{fontSize:".68rem",lineHeight:1.5,color:"#53616f",marginTop:".65rem",overflowWrap:"anywhere"}}>
                  {writeSenderDiagnosticPath && (
                    <div>{language === "en" ? "Python write diagnostic (saved automatically): " : "Python-Schreibdiagnose (automatisch gespeichert): "}<strong>{writeSenderDiagnosticPath}</strong></div>
                  )}
                  {writeSenderDiagnosticError && (
                    <div style={{color:"#b42318"}}>{language === "en" ? "Log write warning: " : "Warnung beim Schreiben des Logs: "}{writeSenderDiagnosticError}</div>
                  )}
                </div>
              )}
              {writeSenderLog.length>0&&(
                <div style={{marginTop:".75rem",maxHeight:170,overflowY:"auto",fontSize:".66rem",lineHeight:1.5,color:"#53616f",background:"#f7f9fb",border:"1px solid #d9e0e7",borderRadius:6,padding:".55rem .7rem"}}>
                  {writeSenderLog.slice(-80).map((e,i)=><div key={i}>{runtimeText(e.message || `${e.status}: ${e.device_id}`)}</div>)}
                </div>
              )}
            </div>

            <div className="card" style={{marginBottom:"1rem"}}>
              <div style={{padding:".8rem 1.1rem",borderBottom:"1px solid #d9e0e7",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:".5rem"}}>
                <span style={{fontSize:".8rem",color:"#53616f"}}>eltako_config.yaml — {t(devices.length === 1 ? "common.deviceCount" : "common.deviceCountPlural", { count: devices.length })}</span>
                <div style={{display:"flex",gap:".5rem"}}>
                  <button className="btn ghost" onClick={handleCopy}>{copied?t("common.copied"):t("common.copy")}</button>
                  <button className="btn pri"   onClick={handleDL}>{t("common.download")}</button>
                </div>
              </div>

              {/* Hint */}
              <div style={{padding:".7rem 1.1rem",borderBottom:"1px solid #d9e0e7",background:"#eef5f8",fontSize:".7rem",color:"#53616f",lineHeight:1.7}}>
                {t("yaml.importHint")}
              </div>

              <pre style={{margin:0,padding:"1.1rem",fontSize:".73rem",lineHeight:1.85,color:"#53616f",overflowX:"auto",maxHeight:540,overflowY:"auto"}}>
                {yaml.split("\n").map((line,i)=>{
                  let c="#53616f";
                  if(line.startsWith("#")) c="#7c8794";
                  else if(/^eltako:/.test(line)) c="#2f6f8f";
                  else if(/^\s+(gateway|devices|binary_sensor|sensor|light|switch|cover|climate):/.test(line)) c="#2f6f8f";
                  else if(/^\s+- id:|^\s+eep:|^\s+name:|^\s+device_class:|^\s+base_id:|^\s+device_type:/.test(line)) c="#245873";
                  else if(/^\s+(sender|comment|time_):/.test(line)) c="#2f6f8f";
                  else if(line.includes(":")) c="#53616f";
                  return <span key={i} style={{color:c}}>{line}{"\n"}</span>;
                })}
              </pre>
            </div>

            <button className="btn ghost" onClick={()=>setStep(2)}>{t("yaml.backToDevices")}</button>
          </>
        )}

        <div style={{marginTop:"1.2rem",fontSize:".68rem",color:"#8a96a3",lineHeight:1.55}}>
          <div>EEDTOY – ELTAKO EnOcean Device to YAML Generator</div>
          <div>{t("footer.developerNotice")}</div>
        </div>
        </div>
      </main>
      {miniSafeOpen&&(
        <div className="modalOverlay" onMouseDown={event=>{if(event.target===event.currentTarget)setMiniSafeOpen(false);}}>
          <div className="card" style={{width:"min(1180px,97vw)",maxHeight:"94vh",display:"flex",flexDirection:"column",padding:0,overflow:"hidden"}}>
            <div style={{padding:"1rem 1.2rem",borderBottom:"1px solid var(--line)",display:"flex",justifyContent:"space-between",alignItems:"center",gap:"1rem"}}>
              <div>
                <strong>{t("minisafe.title")}</strong>
                <div style={{fontSize:".68rem",color:"#64748b",marginTop:".2rem"}}>{t("minisafe.description")}</div>
              </div>
              <button className="btn ghost" onClick={()=>setMiniSafeOpen(false)}>✕</button>
            </div>
            <div style={{padding:"1rem 1.2rem",overflow:"auto"}}>
              <textarea
                value={miniSafeText}
                onChange={event=>{setMiniSafeText(event.target.value);setMiniSafeError("");setMiniSafePreview([]);}}
                placeholder={t("minisafe.placeholder")}
                style={{width:"100%",minHeight:150,resize:"vertical",fontFamily:"Cascadia Mono, Consolas, monospace",fontSize:".7rem",lineHeight:1.45,padding:".7rem",border:"1px solid var(--line-strong)",borderRadius:7,outline:"none",color:"var(--text)",background:"#fff"}}
              />
              <div style={{display:"flex",gap:".55rem",alignItems:"center",flexWrap:"wrap",marginTop:".7rem"}}>
                <button className="btn ghost" onClick={pasteMiniSafeClipboard}>{t("minisafe.paste")}</button>
                <label className="btn ghost" style={{display:"inline-block",width:"auto",margin:0}}>
                  {t("minisafe.chooseFile")}
                  <input type="file" accept=".txt,.json,text/plain,application/json" onChange={handleMiniSafeFile} style={{display:"none"}} />
                </label>
                {miniSafeFileName&&<span className="statusPill">{miniSafeFileName}</span>}
              </div>
              {miniSafeError&&<div style={{fontSize:".72rem",padding:".55rem .7rem",borderRadius:6,marginTop:".7rem",background:"#fff0ee",color:"#9c251c",border:"1px solid #f1b7b1"}}>✗ {miniSafeError}</div>}
              {miniSafePreview.length>0&&(
                <div style={{marginTop:"1rem",border:"1px solid var(--line)",borderRadius:8,overflow:"hidden"}}>
                  <div style={{padding:".7rem .8rem",background:"#eef5f8",borderBottom:"1px solid var(--line)",fontSize:".72rem",color:"#245873",fontWeight:800}}>
                    {t("minisafe.found", { count:miniSafePreview.length })}
                  </div>
                  <div style={{overflowX:"auto"}}>
                    <table style={{width:"100%",borderCollapse:"collapse",fontSize:".7rem",minWidth:900}}>
                      <thead><tr style={{background:"#f8fafc",color:"#53616f",textAlign:"left"}}>
                        <th style={{padding:".55rem",width:38}}></th>
                        <th style={{padding:".55rem"}}>{t("devices.name")}</th>
                        <th style={{padding:".55rem"}}>{t("devices.deviceId")}</th>
                        <th style={{padding:".55rem"}}>{t("minisafe.deviceType")}</th>
                        <th style={{padding:".55rem"}}>{t("devices.roomOptional")}</th>
                        <th style={{padding:".55rem",minWidth:320}}>{t("minisafe.profile")}</th>
                      </tr></thead>
                      <tbody>{miniSafePreview.map((row,index)=><tr key={`${row.dev_id}-${index}`} style={{borderTop:"1px solid #e2e8f0",background:row.profileKey?"#fff":"#fff4bf",opacity:row.profileKey?(row.selected?1:.7):1,transition:"background .15s ease"}}>
                        <td style={{padding:".55rem",textAlign:"center"}}><input type="checkbox" checked={row.selected} disabled={!row.profileKey} onChange={event=>updateMiniSafePreview(index,{selected:event.target.checked})} style={{width:"auto"}}/></td>
                        <td style={{padding:".55rem",fontWeight:700}}>{row.name}</td>
                        <td style={{padding:".55rem",fontFamily:"Consolas,monospace",whiteSpace:"nowrap"}}>
                          {row.dev_id}
                          {miniSafeUseSenderIds&&EEP_DB[row.profileKey]?.needs_sender&&<div style={{fontSize:".62rem",marginTop:".2rem",color:row.sender_id?"#53616f":"#9c251c"}}>{t("minisafe.senderPreview", { id:row.sender_id || t(`minisafe.senderIssue.${row.senderIssue || "missing"}`) })}</div>}
                        </td>
                        <td style={{padding:".55rem"}}>{row.deviceText || row.data || "—"}</td>
                        <td style={{padding:".55rem"}}>{row.room || "—"}</td>
                        <td style={{padding:".42rem .55rem"}}>
                          <select value={row.profileKey} onChange={event=>updateMiniSafePreview(index,{profileKey:event.target.value,selected:Boolean(event.target.value)})} style={{padding:".45rem .55rem",fontSize:".68rem"}}>
                            <option value="">{t("minisafe.chooseProfile")}</option>
                            {[...new Set(Object.values(EEP_DB).map(profile=>profile.group))].map(group=><optgroup key={group} label={translateGroup(language,group)}>
                              {Object.entries(EEP_DB).filter(([,profile])=>profile.group===group).map(([key,profile])=><option key={key} value={key}>{translateDeviceProfileLabel(language,profile)}</option>)}
                            </optgroup>)}
                          </select>
                        </td>
                      </tr>)}</tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div style={{padding:".8rem 1.2rem",borderTop:"1px solid var(--line)",display:"flex",justifyContent:"space-between",alignItems:"center",gap:".7rem",flexWrap:"wrap"}}>
              <div style={{fontSize:".68rem",color:"#64748b",maxWidth:620}}>
                <label style={{display:"flex",alignItems:"center",gap:".45rem",width:"auto",margin:0,color:"var(--text)",cursor:"pointer"}}>
                  <input type="checkbox" checked={miniSafeUseSenderIds} onChange={event=>{setMiniSafeUseSenderIds(event.target.checked);setMiniSafeError("");}} style={{width:"auto"}} />
                  {t("minisafe.useSenderIds")}
                </label>
                <div style={{marginTop:".35rem"}}>{t(miniSafeUseSenderIds ? "minisafe.senderImportHint" : "minisafe.senderAutomaticHint")}</div>
              </div>
              <div style={{display:"flex",gap:".5rem"}}>
                <button className="btn ghost" onClick={()=>setMiniSafeOpen(false)}>{t("common.cancel")}</button>
                <button className="btn pri" onClick={importMiniSafeDevices} disabled={!miniSafePreview.some(row=>row.selected&&row.profileKey)}>
                  {t("minisafe.importSelected", { count:miniSafePreview.filter(row=>row.selected&&row.profileKey).length })}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {deviceDbOpen && (() => {
        const entry = deviceDbEntries[deviceDbSelected] || {};
        const platformOptions = ["sensor","binary_sensor","switch","light","cover","climate"];
        const deviceClassOptions = {
          sensor:["temperature","humidity","illuminance","power","energy","voltage","current","wind_speed","carbon_dioxide","volatile_organic_compounds_parts","battery"],
          binary_sensor:["door","window","opening","motion","occupancy","smoke","heat","moisture","battery","problem"],
          switch:["switch","outlet"], light:[], cover:["shutter","blind","awning","curtain","garage"], climate:[]
        };
        return <div className="modalOverlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDeviceDbOpen(false)}}>
          <div className="card" style={{width:"min(1180px,96vw)",height:"min(760px,92vh)",display:"grid",gridTemplateRows:"auto 1fr auto",padding:0,overflow:"hidden"}}>
            <div style={{padding:"1rem 1.2rem",borderBottom:"1px solid var(--line)",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div><strong>{language==="en"?"Device database":"Gerätedatenbank"}</strong><div style={{fontSize:".68rem",color:"#64748b"}}>{language==="en"?"Changes are stored locally and survive EEDTOY updates.":"Änderungen werden lokal gespeichert und bleiben bei EEDTOY-Updates erhalten."}</div></div>
              <button className="btn ghost" onClick={()=>setDeviceDbOpen(false)}>✕</button>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"390px 1fr",minHeight:0}}>
              <div style={{borderRight:"1px solid var(--line)",padding:".8rem",overflow:"auto"}}>
                <div style={{display:"flex",gap:".4rem",marginBottom:".7rem"}}><button className="btn pri" onClick={addDeviceDbEntry}>+ {language==="en"?"New":"Neu"}</button><button className="btn ghost" onClick={duplicateDeviceDbEntry}>{language==="en"?"Duplicate":"Duplizieren"}</button></div>
                {deviceDbEntries.map((item,index)=><button key={`${item.key}-${index}`} onClick={()=>setDeviceDbSelected(index)} style={{display:"block",width:"100%",textAlign:"left",padding:".55rem .65rem",marginBottom:".3rem",borderRadius:6,border:index===deviceDbSelected?"2px solid #0ea5e9":"1px solid var(--line)",background:index===deviceDbSelected?"#e0f2fe":"white",cursor:"pointer"}}><div style={{fontWeight:700,fontSize:".75rem"}}>{item.eltako||item.label}</div><div style={{fontSize:".62rem",color:"#64748b"}}>{item.platform} · {item.eep_out||item.key}</div></button>)}
              </div>
              <div style={{padding:"1rem 1.2rem",overflow:"auto"}}>
                <div className="formGrid">
                  <div><label>{language==="en"?"Database key":"Datenbankschlüssel"}</label><input value={entry.key||""} onChange={e=>updateDeviceDbField("key",e.target.value.toUpperCase())}/></div>
                  <div><label>{language==="en"?"Device name":"Gerätename"}</label><input value={language==="en"?translateDeviceName(language,entry.eltako||""):(entry.eltako||"")} onChange={e=>updateDeviceDbField("eltako",e.target.value)}/></div>
                  <div><label>{t("database.deviceType")}</label><input value={entry.device_type||""} onChange={e=>updateDeviceDbField("device_type",e.target.value)}/></div>
                  <div><label>{language==="en"?"Display label":"Anzeigetext"}</label><input value={language==="en"?translateDeviceLabel(language,entry.label||""):(entry.label||"")} onChange={e=>updateDeviceDbField("label",e.target.value)}/></div>
                  <div><label>{language==="en"?"Category":"Kategorie"}</label><select value={entry.platform||"sensor"} onChange={e=>updateDeviceDbField("platform",e.target.value)}>{platformOptions.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
                  <div><label>{language==="en"?"Group":"Gruppe"}</label><select value={entry.group||""} onChange={e=>updateDeviceDbField("group",e.target.value)}>{[...new Set(Object.values(DEFAULT_EEP_DB).map(v=>v.group))].map(v=><option key={v} value={v}>{translateGroup(language,v)}</option>)}</select></div>
                  <div><label>EEP</label><input value={entry.eep_out||""} onChange={e=>updateDeviceDbField("eep_out",e.target.value.toUpperCase())}/></div>
                  <div><label>{language==="en"?"Device class":"Geräteklasse"}</label><select value={entry.default_dc||""} onChange={e=>updateDeviceDbField("default_dc",e.target.value)}><option value="">—</option>{(deviceClassOptions[entry.platform]||[]).map(v=><option key={v}>{v}</option>)}</select></div>
                  <div><label>{language==="en"?"Teach-in telegram":"Lerntelegramm"}</label><input value={entry.teach_in_telegram||""} onChange={e=>updateDeviceDbField("teach_in_telegram",e.target.value.toUpperCase())}/></div>
                  <div><label>{language==="en"?"Sender required":"Sender erforderlich"}</label><select value={entry.needs_sender?"yes":"no"} onChange={e=>updateDeviceDbField("needs_sender",e.target.value==="yes")}><option value="no">{language==="en"?"No":"Nein"}</option><option value="yes">{language==="en"?"Yes":"Ja"}</option></select></div>
                  {entry.needs_sender&&<div><label>{language==="en"?"Sender EEP":"Sender-EEP"}</label><input value={entry.sender_eep||""} onChange={e=>updateDeviceDbField("sender_eep",e.target.value.toUpperCase())}/></div>}
                  {entry.platform==="cover"&&<><div><label>{language==="en"?"Channels":"Kanäle"}</label><input type="number" min="1" value={entry.channels||1} onChange={e=>updateDeviceDbField("channels",Number(e.target.value)||1)}/></div><div><label>{language==="en"?"Default opening time":"Standard-Öffnungszeit"}</label><input type="number" min="1" value={entry.time_opens||25} onChange={e=>updateDeviceDbField("time_opens",Number(e.target.value)||25)}/></div><div><label>{language==="en"?"Default closing time":"Standard-Schließzeit"}</label><input type="number" min="1" value={entry.time_closes||25} onChange={e=>updateDeviceDbField("time_closes",Number(e.target.value)||25)}/></div></>}
                  {entry.platform==="climate"&&<><div><label>{language==="en"?"Min. temperature":"Min. Temperatur"}</label><input type="number" step="0.5" value={entry.min_target_temperature??16} onChange={e=>updateDeviceDbField("min_target_temperature",Number(e.target.value))}/></div><div><label>{language==="en"?"Max. temperature":"Max. Temperatur"}</label><input type="number" step="0.5" value={entry.max_target_temperature??25} onChange={e=>updateDeviceDbField("max_target_temperature",Number(e.target.value))}/></div><div><label>{language==="en"?"Frost protection temperature":"Frostschutztemperatur"}</label><input type="number" step="0.5" value={entry.frost_temperature??8} onChange={e=>updateDeviceDbField("frost_temperature",Number(e.target.value))}/></div><div><label>{language==="en"?"Hysteresis":"Hysterese"}</label><input type="number" step="0.1" value={entry.hysteresis??1} onChange={e=>updateDeviceDbField("hysteresis",Number(e.target.value))}/></div></>}
                  {entry.platform==="light"&&<><div><label>RGBW</label><select value={entry.rgbw?"yes":"no"} onChange={e=>updateDeviceDbField("rgbw",e.target.value==="yes")}><option value="no">{language==="en"?"No":"Nein"}</option><option value="yes">{language==="en"?"Yes":"Ja"}</option></select></div><div><label>{language==="en"?"Dimming speed":"Dimmgeschwindigkeit"}</label><input type="number" min="0" value={entry.dimming_speed??0} onChange={e=>updateDeviceDbField("dimming_speed",Number(e.target.value))}/></div></>}
                  {entry.platform==="sensor" && (entry.group==="Zähler" || String(entry.eep_out||entry.key||"").startsWith("A5-12-"))&&<div><label>{language==="en"?"Meter tariffs":"Zählertarife"}</label><input value={entry.meter_tariffs||""} onChange={e=>updateDeviceDbField("meter_tariffs",e.target.value)} placeholder="[1]"/></div>}
                </div>
                <div style={{marginTop:"1rem"}}><button className="btn danger" onClick={deleteDeviceDbEntry}>{language==="en"?"Delete device":"Gerät löschen"}</button></div>
              </div>
            </div>
            <div style={{padding:".8rem 1.2rem",borderTop:"1px solid var(--line)",display:"flex",justifyContent:"space-between"}}><button className="btn ghost" onClick={resetDeviceDatabase}>{language==="en"?"Restore defaults":"Standard wiederherstellen"}</button><div style={{display:"flex",gap:".5rem"}}><button className="btn ghost" onClick={()=>setDeviceDbOpen(false)}>{language==="en"?"Cancel":"Abbrechen"}</button><button className="btn pri" onClick={saveDeviceDatabase}>{language==="en"?"Save and reload":"Speichern und neu laden"}</button></div></div>
          </div>
        </div>;
      })()}
    </div>
  );
}
