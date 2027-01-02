/* Rounds: Neuigkeiten. Neuer Eintrag kommt oben dazu, v ist die Nummer aus sw.js. */
(function (root) {
  'use strict';
  var LIST = [
    { v: 91, date: '2. Januar', title: 'Nichts geht verloren', items: [
      'Ist der Server gestört, warten Getränke und Zähler auf deinem Gerät. Rounds sendet sie von selbst, sobald er wieder antwortet.',
      'Zähler mit Foto brauchen weiterhin eine Verbindung. Ohne Foto geht es immer.'] },
    { v: 90, date: '2. Januar', title: 'Fehler fallen früher auf', items: [
      'Geht in der App etwas schief, meldet Rounds das jetzt selbst. So lässt es sich schneller beheben.',
      'Gespeichert werden technische Angaben zum Fehler, ohne Namen, Konto, Orte oder Nachrichten. Mehr dazu steht im Datenschutz.'] },
    { v: 89, date: '1. Januar', title: 'Klare Meldungen', items: [
      'Ist der Server gestört, steht das jetzt da. „Kein Netz“ heißt wirklich kein Netz.',
      'Der Monatsrückblick erscheint nur, wenn es in dem Monat Einträge gibt.',
      '„1 Punkt“ statt „1 Punkte“.',
      'Beim Registrieren verschwindet der Hinweis zur E-Mail, sobald du sie änderst.'] },
    { v: 88, date: '1. Januar', title: 'Getränk ändern', items: [
      'Falsch eingetragen? Mit dem Stift im Verlauf änderst du Sorte und Menge, bis 6 Uhr morgens.',
      'Foto, Uhrzeit, Ort und Song bleiben. Die Punkte werden neu gerechnet.',
      'Deine Gruppe sieht am Eintrag „geändert“.',
      'Beim Löschen steht jetzt dabei, um welches Getränk es geht.'] },
    { v: 87, date: '1. Januar', title: 'Neues Aussehen', items: [
      'Karten, Knöpfe und Fenster wirken jetzt wie Glas, mit mehr Tiefe und Schatten.',
      'Platz 1 und „Dein Abend“ fallen stärker auf.',
      'Alles ist am gewohnten Platz geblieben.'] },
    { v: 86, date: '1. Januar', title: 'Aufgeräumt', items: [
      'Aufräumarbeiten im Hintergrund. Für dich ändert sich nichts.'] },
    { v: 85, date: '1. Januar', title: 'Rangliste bleibt stehen', items: [
      'Beim Wechsel zwischen Heute, Woche, Monat und Gesamt springt die Seite nicht mehr nach oben.',
      'Der Knopf „Nach oben“ sitzt jetzt in der Kopfleiste und verdeckt nichts mehr.'] },
    { v: 84, date: '1. Januar', title: 'Rounds ohne Netz', items: [
      'Rangliste und Verlauf zeigen ohne Netz den zuletzt geladenen Stand, mit Uhrzeit.',
      'Getränke, die auf Netz warten, zählen beim Heimweg-Check mit.',
      'Wischen zwischen den Reitern geht auch ohne Netz.',
      'Beim Abmelden wird der gespeicherte Stand vom Gerät gelöscht.'] },
    { v: 83, date: '31. Dezember', title: 'Getränk suchen statt scrollen', items: [
      'Unter dem Plus steht jetzt oben ein Suchfeld mit über 700 Getränken. Kleine Tippfehler sind kein Problem, und es geht auch ohne Netz.',
      'Getränk, Menge, Punkte, Foto und Speichern stehen auf einen Blick beieinander.',
      'Viele Getränke starten jetzt mit einer passenden Menge, zum Beispiel Kölsch mit 0,2 l.',
      'Shots zählen neu: 4 cl mit 40 % geben 3,5 Punkte statt 2, schwächere anteilig weniger. Gespeicherte Getränke bleiben, wie sie sind.',
      'Die Anmeldung ist kompakter, passt auch auf kleine Handys und zeigt, ob Anmelden oder Registrieren gewählt ist.'] },
    { v: 82, date: '31. Dezember', title: 'Rückblick für die Gruppe', items: [
      'Euer Monat zum Durchtippen: gemeinsame Abende, Lieblingsgetränk und stärkster Abend.',
      'Zu finden über der Rangliste, vom letzten Tag des Monats bis zum 7. des nächsten.'] },
    { v: 81, date: '31. Dezember', title: 'Hinweise ergänzt', items: [
      'Impressum und Datenschutz erklären jetzt Promille-Schätzung, Booster und Boxen. Zu finden unter Gruppe, Erklärungen.'] },
    { v: 80, date: '31. Dezember', title: 'Shop, Booster und blaue Muutze', items: [
      'Shots zählen neu: 4 cl mit 40 % geben 2 Punkte statt 5.',
      'Muutze wird im Lauf des Abends blauer und schwankt.',
      'Booster: 60 Minuten lang ×1,5 Punkte, einmal pro Abend, für Credits.',
      'Boxen mit Fotorahmen, Kartenfarben und Bierdeckeln, ohne doppelte Stücke.',
      'Freiwillige Promille-Schätzung. Deine Angaben bleiben auf dem Handy.',
      'Nach Tipp auf die Schnellwahl springt die Ansicht zur Auswahl.'] },
    { v: 79, date: '30. Dezember', title: 'Zahl auch bei Getränken', items: [
      'Ist die Mitteilung für neue Getränke an, zählt die Zahl am App-Symbol sie mit.',
      'Sie verschwindet, sobald du Rounds öffnest.'] },
    { v: 78, date: '30. Dezember', title: 'Tägliche Erinnerung', items: [
      'Auf Wunsch erinnert dich Rounds einmal am Tag, falls noch nichts eingetragen ist.',
      'Einschalten und Uhrzeit wählen unter Gruppe, Mein Profil & Gerät. Anfangs ist sie aus.'] },
    { v: 77, date: '30. Dezember', title: 'Muutze, Glücksrad und Mein Weg', items: [
      'Muutze begleitet dich durch die Einführung und die Neuigkeiten und schaut auf der Entwicklerseite ab und zu vorbei.',
      'Glücksrad unter Gruppe: Namen auswählen, drehen, fertig. Wer zahlt die nächste Runde?',
      'Mein Weg unter Gruppe: deine Abende, Orte, der Vergleich mit dem Vormonat und ein Ziel, das nur du siehst.'] },
    { v: 75, date: '29. Dezember', title: 'Ränge mit Auftritt', items: [
      'Wer einen Rang trägt, bekommt beim Öffnen seines Fotos eine eigene Animation. Je höher der Rang, desto größer.',
      'Im Rang-Shop ein Abzeichen antippen, um die Animation vorher anzusehen.',
      'Beim Eintragen läuft eine Animation passend zum Getränk.',
      'Neuigkeiten erscheinen einmal nach einem Update und stehen unter Gruppe.',
      'Namen auf den Getränkekarten stehen mittig und vollständig.'] },
    { v: 74, date: '28. Dezember', title: 'Neues Aussehen', items: [
      'Namen antippen zeigt die Getränke der Person.',
      'Anleitung, wie du Mitteilungen auf dem Handy einschaltest.',
      'Ruhigeres Design mit schwebender Leiste unten.'] },
    { v: 73, date: '27. Dezember', title: 'Chat und Gruppe', items: [
      'Jede Gruppe kann ein eigenes Bild haben.',
      'Chat direkt in der Rangliste, mit Getränken, Prost und Schnellantworten.',
      'Mitteilungen für Chat und Getränke, anfangs ausgeschaltet.',
      'Zahl ungelesener Nachrichten am App-Symbol.',
      'Marker auf der Karte antippen zoomt heran und zeigt die Fotos.',
      'Song direkt beim Foto aussuchen.',
      'Schnellerer Start, ältere Abende eingeklappt, mehr Schutz für Fotos.'] },
    { v: 64, date: '26. Dezember', title: 'Optik', items: [
      'Fragen zu deinen Daten kommen als eigenes Fenster.',
      'Glas-Optik, neue Schalter und Auswahlmenüs.',
      'Überarbeitete Einführung und Startbildschirm.',
      'Helle Karte.',
      'Passwort beim Eingeben anzeigen.'] },
    { v: 55, date: '25. Dezember', title: 'Shots und Entwickler', items: [
      'Whiskey und Mexikaner als Schnellwahl für Shots.',
      'Neue Punkte für Shots.',
      'Seite über den Entwickler.'] },
    { v: 52, date: '24. Dezember', title: 'Credits und Ränge', items: [
      'Credits sammeln und zwölf Ränge kaufen.',
      'Monatswertung in deiner Gruppe.',
      'Einführung beim ersten Start.',
      'Standort pro Foto abwählbar.',
      'Datenschutz und Impressum.',
      'Aufgeräumte Bedienung, kein doppeltes Eintragen mehr.'] }
  ];
  function latest() { return LIST[0].v; }
  /* Ohne gemerkten Stand nur der neueste Eintrag, sonst alles Neuere. */
  function unseen(seen) {
    var n = Number(seen) || 0;
    if (!n) return LIST.slice(0, 1);
    return LIST.filter(function (e) { return e.v > n; });
  }
  root.RoundsNotes = { LIST: LIST, latest: latest, unseen: unseen };
  if (typeof module === 'object' && module.exports) module.exports = root.RoundsNotes;
})(typeof window !== 'undefined' ? window : globalThis);
