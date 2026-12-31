/* Rounds: Getränke-Bibliothek. Nur Daten, ergänzt die Voreinstellungen in logic.js.
   Zeile: Name | Alkohol in % | weitere Suchwörter (optional, mit Komma getrennt).
   Der key entsteht aus dem Namen. Marken stehen nur mit bekanntem Wert drin, Sorten und Mischungen mit einem üblichen. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoundsDrinks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DATA = {
    bier: [
      'Export|5.2', 'Lagerbier|5', 'Kellerbier|5.2|Zwickelbier, Zwickl', 'Landbier|5.1', 'Schwarzbier|4.9', 'Dunkles|5.1|Dunkelbier', 'Rotbier|5.2',
      'Märzen|5.6', 'Festbier|6|Oktoberfestbier, Wiesnbier', 'Rauchbier|5.1', 'Kristallweizen|5.3|Kristallweißbier', 'Dunkles Weizen|5.3|Dunkles Weißbier',
      'Leichtes Weizen|3|Leichtes Weißbier', 'Bananenweizen|4.5', 'Dinkelbier|5', 'Roggenbier|5', 'Gose|4.5', 'Goaßmaß|5',
      'Beck’s|4.9', 'Beck’s Gold|4.9', 'Krombacher Pils|4.8','Bitburger|4.8', 'Warsteiner|4.8', 'Veltins|4.8', 'König Pilsener|4.9|Köpi',
      'Radeberger|4.8', 'Jever|4.9', 'Flensburger Pilsener|4.8|Flens', 'Flensburger Dunkel|4.8', 'Hasseröder|4.9', 'Wernesgrüner|4.9', 'Köstritzer Schwarzbier|4.8',
      'Lübzer Pils|4.9', 'Ur-Krostitzer|4.9', 'Freiberger Pils|4.9', 'Sternburg Export|5.2|Sterni', 'Berliner Kindl Jubiläums Pilsener|5.1',
      'Berliner Pilsner|5', 'Schultheiss|5', 'Berliner Kindl Weisse|3', 'Astra Urtyp|4.9', 'Astra Rakete|5.9', 'Holsten Pilsener|4.8', 'Duckstein|4.9',
      'Störtebeker Keller-Bier|4.8', 'Störtebeker Bernstein-Weizen|5.3', 'Brinkhoff’s No. 1|5', 'Stauder|4.6', 'Hövels Original|5.5', 'Licher Pilsner|4.9', 'Karlsberg UrPils|4.8', 'Oettinger Pils|4.7', '5,0 Original Pils|5',
      'Fürstenberg Pilsener|4.8', 'Rothaus Tannenzäpfle|5.1|Rothaus Pils', 'Dinkelacker CD-Pils|4.9', 'Meckatzer Weiss-Gold|5.2',
      'Kulmbacher Edelherb|4.9', 'Mönchshof Original|4.9', 'Mönchshof Kellerbier|5.4', 'Mönchshof Schwarzbier|4.9', 'Schlenkerla Rauchbier Märzen|5.1', 'Bayreuther Hell|4.9',
      'Augustiner Hell|5.2|Augustiner Lagerbier', 'Augustiner Edelstoff|5.6', 'Augustiner Weißbier|5.4', 'Augustiner Dunkel|5.6', 'Tegernseer Hell|4.8|Tegernseer Helles',
      'Paulaner Münchner Hell|4.9', 'Paulaner Hefe-Weißbier|5.5', 'Paulaner Oktoberfestbier|6', 'Hacker-Pschorr Münchner Hell|5', 'Hacker-Pschorr Münchner Gold|5.5',
      'Hofbräu Original|5.1', 'Hofbräu Oktoberfestbier|6.3', 'Löwenbräu Original|5.2', 'Spaten Münchner Hell|5.2', 'Chiemseer Hell|4.8', 'Benediktiner Hell|5', 'Benediktiner Weißbier|5.4',
      'Weihenstephaner Original|5.1|Weihenstephaner Helles', 'Weihenstephaner Hefeweißbier|5.4', 'Erdinger Weißbier|5.3', 'Erdinger Dunkel|5.3', 'Erdinger Urweisse|4.9', 'Franziskaner Hefe-Weißbier|5',
      'Schöfferhofer Hefeweizen|5', 'Schneider Weisse Original|5.4', 'Maisel’s Weisse|5.2', 'Gutmann Hefeweizen|5.2', 'Ayinger Bräuweisse|5.1', 'Ayinger Urweisse|5.8', 'Ayinger Jahrhundert|5.5',
      'Andechser Hell|4.8', 'Andechser Spezial Hell|5.9',
      'Diebels Alt|4.9', 'Frankenheim Alt|4.8', 'Bolten Alt|4.9', 'Schumacher Alt|4.6', 'Füchschen Alt|4.5', 'Uerige Alt|4.7',
      'Früh Kölsch|4.8', 'Gaffel Kölsch|4.8', 'Reissdorf Kölsch|4.8', 'Sion Kölsch|4.8', 'Dom Kölsch|4.8', 'Mühlen Kölsch|4.8', 'Päffgen Kölsch|4.8',
      'Heineken|5', 'Corona Extra|4.5', 'Desperados|5.9', 'Carlsberg|5', 'Stella Artois|5', 'Budweiser Budvar|5', 'Pilsner Urquell|4.4', 'Staropramen|5', 'San Miguel Especial|5.4',
      'Estrella Galicia|5.5', 'Birra Moretti|4.6', 'Efes Pilsen|5', 'Kirin Ichiban|5', 'Singha|5', 'Chang|5', 'Tiger Beer|5', 'Bud|5', 'Miller Genuine Draft|4.7',
      'Red Stripe|4.7', 'Hoegaarden|4.9', 'Kilkenny|4.3', 'Faxe Premium|5', 'Gösser Märzen|5.2', 'Stiegl Goldbräu|5', 'Ottakringer Helles|5.2', 'Zipfer Urtyp|5.4', 'Puntigamer|5.1'
    ],
    radler: [
      'Cola-Bier|2.5|Diesel, Krefelder, Colabier', 'Colaweizen|2.7|Cola-Weizen', 'Russ|2.7|Russn, Weizen mit Limo', 'Naturradler|2.5', 'Saures Radler|2.5|Bier mit Sprudel', 'Potsdamer|2.5|Bier mit Himbeerbrause',
      'Monaco|2.5|Bier mit Grenadine', 'Berliner Weisse mit Schuss|2.8', 'Krombacher Radler|2.5', 'Gösser NaturRadler|2', 'Paulaner Natur Radler|2.5', 'Schöfferhofer Grapefruit|2.5',
      'Beck’s Green Lemon|2.5', 'Beck’s Ice|2.5', 'Veltins V+ Curuba|2.5', 'Veltins V+ Energy|2.5', 'Mixery Bier + Cola + X|3.1|Karlsberg Mixery'
    ],
    wein: [
      'Roséwein|12.5|Rose', 'Weinschorle|6|Weißweinschorle, Gespritzter, Schorle', 'Riesling|12', 'Silvaner|12.5', 'Müller-Thurgau|12|Rivaner', 'Grauburgunder|13|Pinot Gris, Ruländer', 'Weißburgunder|12.5|Pinot Blanc',
      'Chardonnay|13.5', 'Sauvignon Blanc|12.5', 'Gewürztraminer|13', 'Scheurebe|12', 'Bacchus|11.5', 'Kerner|12', 'Gutedel|11.5|Chasselas, Fendant', 'Grüner Veltliner|12.5', 'Pinot Grigio|12.5',
      'Lugana|13', 'Vermentino|13', 'Verdejo|13|Rueda', 'Albariño|12.5', 'Viognier|14', 'Chenin Blanc|13', 'Soave|12', 'Gavi|12.5', 'Chablis|12.5', 'Sancerre|13', 'Muskateller|12', 'Elbling|11.5', 'Auxerrois|12.5',
      'Vinho Verde|10.5', 'Weißherbst|12', 'Blanc de Noir|12', 'Federweißer|6|Neuer Wein, Sauser, Sturm',
      'Spätburgunder|13|Pinot Noir, Blauburgunder', 'Dornfelder|12.5', 'Trollinger|12', 'Lemberger|13|Blaufränkisch', 'Portugieser|12', 'Regent|12.5', 'Schwarzriesling|12.5|Pinot Meunier', 'Zweigelt|13',
      'Merlot|13.5', 'Cabernet Sauvignon|13.5', 'Syrah|14|Shiraz', 'Malbec|14', 'Primitivo|14', 'Zinfandel|14.5', 'Tempranillo|13.5', 'Rioja|13.5', 'Ribera del Duero|14', 'Garnacha|14|Grenache', 'Chianti|13', 'Sangiovese|13',
      'Montepulciano d’Abruzzo|13', 'Nero d’Avola|13.5', 'Barbera|13.5', 'Barolo|14', 'Valpolicella|12.5', 'Valpolicella Ripasso|13.5', 'Amarone|15', 'Bardolino|12', 'Lambrusco|8', 'Bordeaux|13.5', 'Beaujolais|12.5',
      'Côtes du Rhône|14', 'Châteauneuf-du-Pape|14.5', 'Pinotage|14', 'Carménère|13.5', 'Retsina|11.5',
      'Portwein|19.5|Port', 'Sherry Fino|15', 'Sherry Oloroso|18', 'Madeira|19', 'Marsala|18', 'Samos|15', 'Beerenauslese|9', 'Eiswein|8.5', 'Wermut|16|Vermouth', 'Martini Bianco|14.4', 'Martini Rosso|14.4',
      'Lillet Blanc|17', 'Noilly Prat|18', 'Met|11|Honigwein', 'Sake|15|Reiswein', 'Pflaumenwein|10.5|Umeshu', 'Erdbeerwein|8.5'
    ],
    sekt: [
      'Champagner|12|Champagne, Schampus', 'Crémant|12', 'Cava|11.5', 'Winzersekt|12.5', 'Rosé-Sekt|11.5|Sekt Rosé', 'Perlwein|10.5|Secco, Frizzante', 'Franciacorta|12.5', 'Asti Spumante|7.5', 'Moscato d’Asti|5.5', 'Pet Nat|11',
      'Krimsekt|11.5', 'Rotkäppchen Sekt|11', 'Freixenet Cordon Negro|11.5', 'Moët & Chandon Impérial|12', 'Veuve Clicquot|12', 'Dom Pérignon|12.5'
    ],
    spirituose: [
      'Obstler|38|Obstbrand, Schnaps', 'Williams|40|Williams Christ, Birnenschnaps, Birnenbrand', 'Kirschwasser|40|Kirschbrand', 'Zwetschgenwasser|40|Pflaumenschnaps, Zwetschgenbrand', 'Mirabellenbrand|40|Mirabellenwasser',
      'Marillenbrand|40|Marillenschnaps, Aprikosenbrand', 'Himbeergeist|40', 'Vogelbeerbrand|40', 'Haselnussgeist|40', 'Tresterbrand|40', 'Enzian|38|Enzianschnaps', 'Bärwurz|40', 'Topinambur|38|Rossler',
      'Doppelkorn|38', 'Wacholder|32', 'Steinhäger|38', 'Genever|35|Jenever', 'Aquavit|40|Akvavit', 'Linie Aquavit|41.5', 'Helbing Kümmel|35', 'Absinth|60', 'Strohrum 80|80|Stroh 80', 'Strohrum 60|60|Stroh 60',
      'Grappa|40', 'Cognac|40', 'Weinbrand|38|Brandy', 'Armagnac|40', 'Calvados|40|Apfelbrand', 'Pisco|40', 'Cachaça|40', 'Mezcal|40', 'Tequila Reposado|38|Tequila Gold', 'Ouzo|38', 'Raki|45', 'Pastis|45', 'Arak|50',
      'Slivovitz|40|Sliwowitz', 'Pálinka|40', 'Rakija|40|Rakia', 'Tsipouro|40', 'Soju|17', 'Baijiu|52', 'Scotch|40|Schottischer Whisky', 'Bourbon|40', 'Rye Whiskey|45', 'Irish Whiskey|40', 'Weißer Rum|37.5', 'Brauner Rum|40', 'Spiced Rum|35',
      'Rum Overproof 73|73', 'Vanille-Vodka|37.5', 'Vodka mit Ahoj-Brause|38|Wodka Ahoi', 'Wackelpudding-Shot|15|Jelly Shot, Götterspeise', 'B-52|26|B52', 'Kamikaze|22', 'Baby Guinness|19', 'Pickleback|25',
      'Absolut Vodka|40', 'Gorbatschow|37.5|Wodka Gorbatschow', 'Smirnoff Red|37.5|Smirnoff Vodka', 'Grey Goose|40', 'Belvedere|40', 'Moskovskaya|38', 'Three Sixty Vodka|37.5', 'Finlandia|40', 'Eristoff|37.5', 'Skyy Vodka|40', 'Cîroc|40',
      'Jack Daniel’s|40|Jacky', 'Jim Beam|40', 'Four Roses|40', 'Maker’s Mark|45', 'Bulleit Bourbon|45', 'Wild Turkey 101|50.5', 'Johnnie Walker Red Label|40', 'Johnnie Walker Black Label|40', 'Ballantine’s|40', 'Chivas Regal 12|40',
      'Jameson|40', 'Tullamore D.E.W.|40', 'Bushmills|40', 'Glenfiddich 12|40', 'Laphroaig 10|40', 'Talisker 10|45.8', 'Lagavulin 16|43', 'Ardbeg 10|46',
      'Bacardi Carta Blanca|37.5', 'Havana Club 7|40', 'Captain Morgan Spiced Gold|35', 'Diplomático Reserva|40', 'Don Papa|40', 'Zacapa 23|40', 'Kraken|40', 'Pott 54|54',
      'Gordon’s Gin|37.5', 'Bombay Sapphire|40', 'Tanqueray|43.1', 'Hendrick’s|41.4', 'Monkey 47|47', 'Beefeater|40', 'Gin Mare|42.7', 'Gin Sul|43', 'The Botanist|46', 'Roku Gin|43', 'Siegfried Gin|41',
      'José Cuervo Especial|38', 'Sierra Tequila Silver|38', 'Patrón Silver|40', 'Oldesloer Korn|32', 'Nordhäuser Doppelkorn|38', 'Fürst Bismarck|38',
      'Chantré|36', 'Mariacron|36', 'Metaxa 5 Sterne|38', 'Metaxa 7 Sterne|40', 'Hennessy VS|40', 'Rémy Martin VSOP|40', 'Ricard|45', 'Pernod|40', 'Yeni Rakı|45'
    ],
    likoer: [
      'Kräuterlikör|32|Magenbitter', 'Apfelkorn|18', 'Saurer Apfel|16|Apfellikör', 'Berliner Luft|18|Pfeffi', 'Kirschlikör|20', 'Himbeerlikör|18', 'Erdbeerlimes|15|Limes', 'Johannisbeerlikör|20|Cassis, Crème de Cassis', 'Heidelbeerlikör|18|Blaubeerlikör',
      'Brombeerlikör|18', 'Pfirsichlikör|20', 'Bananenlikör|20', 'Kokoslikör|21', 'Melonenlikör|20', 'Holunderblütenlikör|20', 'Waldmeisterlikör|15', 'Rhabarberlikör|15', 'Sanddornlikör|15', 'Quittenlikör|20', 'Feigenlikör|20|Vodka Feige',
      'Schlehenlikör|26|Sloe Gin', 'Haselnusslikör|20', 'Walnusslikör|30|Nocino, Nusslikör', 'Zirbenlikör|30|Zirbenschnaps', 'Honiglikör|33|Bärenfang', 'Kaffeelikör|20', 'Schokoladenlikör|17', 'Karamelllikör|17|Toffeelikör', 'Vanillelikör|20', 'Ingwerlikör|20',
      'Lakritzlikör|20|Salmiaklikör, Türkisch Pfeffer', 'Anislikör|25', 'Orangenlikör|35|Triple Sec', 'Blue Curaçao|21', 'Maraschino|32', 'Hierbas|26', 'Génépi|40',
      'Kuemmerling|35|Kümmerling', 'Underberg|44', 'Fernet-Branca|39', 'Ramazzotti|30', 'Averna|29', 'Amaro Montenegro|23', 'Killepitsch|42', 'Unicum|40', 'Becherovka|38', 'Gammel Dansk|38', 'Schierker Feuerstein|35', 'Jägermeister Manifest|38',
      'Riga Balsam|45|Rigaer Schwarzer Balsam', 'Cynar|16.5', 'Chartreuse Verte|55', 'Bénédictine|40', 'Drambuie|40', 'Galliano|42.3', 'Campari|25', 'Aperol pur|11', 'Cointreau|40', 'Grand Marnier|40', 'Disaronno|28', 'St-Germain|20', 'Licor 43|31|Cuarenta y Tres',
      'Tia Maria|20', 'Sheridan’s|15.5', 'Amarula|17', 'Dooley’s|17', 'Carolans|17', 'Mozart Gold|17', 'Tequila Rose|15', 'Verpoorten|20', 'Batida de Côco|16', 'Peachtree|20', 'Eckes Edelkirsch|20', 'Cherry Heering|24', 'Bärenjäger|35',
      'Southern Comfort|35', 'Fireball|33', 'Jack Daniel’s Honey|35', 'Ficken|15'
    ],
    cocktail: [
      'Margarita|20', 'Frozen Margarita|13', 'Tommy’s Margarita|22', 'Daiquiri|19', 'Erdbeer-Daiquiri|12|Strawberry Daiquiri', 'Caipiroska|15|Caipirovka', 'Caipirissima|15', 'Cosmopolitan|20', 'Martini Dry|30|Dry Martini', 'Vodka Martini|30', 'Vesper Martini|30',
      'Espresso Martini|17', 'Pornstar Martini|14', 'French Martini|17', 'Appletini|18', 'Manhattan|28', 'Negroni|24', 'Negroni Sbagliato|13', 'Americano|10', 'Boulevardier|26', 'Old Fashioned|32', 'Sazerac|33', 'Whiskey Sour|17', 'Amaretto Sour|13', 'Gin Sour|16',
      'Pisco Sour|16', 'Vodka Sour|16', 'Midori Sour|12', 'Gin Fizz|10', 'Tom Collins|10', 'Gin Basil Smash|18', 'Bramble|17', 'Gimlet|24', 'Southside|19', 'Clover Club|16', 'White Lady|24', 'Aviation|22', 'Last Word|25', 'Singapore Sling|13', 'French 75|13',
      'Sidecar|25', 'Penicillin|20', 'Paper Plane|21', 'Mint Julep|25', 'Rusty Nail|36', 'Godfather|34', 'White Russian|17', 'Black Russian|27', 'Brandy Alexander|18', 'Grasshopper|15', 'Bloody Mary|10', 'Michelada|4', 'Tequila Sunrise|11', 'Paloma|9',
      'Mai Tai|20', 'Zombie|20', 'Planter’s Punch|13', 'Hurricane|14', 'Painkiller|13', 'Jungle Bird|15', 'Bahama Mama|12', 'Chi Chi|12', 'Swimming Pool|10', 'Blue Lagoon|10', 'Touchdown|10', 'Flying Kangaroo|12', 'Long Beach Iced Tea|16',
      'Dark and Stormy|10|Dark ’n’ Stormy', 'London Mule|10|Munich Mule', 'Horse’s Neck|10', 'Sea Breeze|9', 'Woo Woo|10', 'Harvey Wallbanger|11', 'Pimm’s Cup|6', 'Bellini|7', 'Mimosa|6|Sekt-Orange, Sekt mit O-Saft', 'Kir|11', 'Kir Royal|12',
      'Lillet Wild Berry|8', 'Limoncello Spritz|9', 'Campari Spritz|10', 'Sarti Spritz|8', 'St-Germain Spritz|9|Holunder Spritz', 'Tequila Slammer|15'
    ],
    longdrink: [
      'Vodka Orange|7|Screwdriver, Wodka O', 'Vodka Cola|6', 'Vodka Sprite|6', 'Vodka Soda|7|Skinny Bitch', 'Vodka Maracuja|6', 'Vodka Apfelsaft|6', 'Vodka Kirsch|6', 'Vodka Cranberry|6|Cape Codder', 'Vodka Mate|6|Club Mate Vodka',
      'Jägerbomb|7|Jägermeister Energy, Flying Hirsch', 'Jäger Cola|6|Jägermeister Cola', 'Jäger Ginger Beer|6|Jäger Mule', 'Whiskey Ginger Ale|7|Whisky Ginger', 'Whiskey Soda|8|Highball', 'Spiced Rum Cola|6|Captain Cola', 'Rum Ginger Ale|7', 'Rum Orange|6',
      'Gin Wild Berry|7', 'Gin Maracuja|6', 'Gin Ginger Ale|7|Gin Buck', 'Gin Orange|7', 'Campari Orange|6|Garibaldi', 'Campari Soda|7', 'Korn Cola|5|Cola Korn', 'Korn Orange|5|Korn Fanta', 'Weinbrand Cola|6|Asbach Cola, Futschi', 'Tequila Soda|7|Ranch Water', 'Tequila Cola|6|Batanga',
      'Amaretto Apfelsaft|5', 'Amaretto Cola|5', 'Batida Kirsch|4|Kokos-Kirsch', 'Malibu Ananas|5|Kokoslikör Ananas', 'Fuzzy Navel|5|Pfirsichlikör Orange', 'Eierlikör Fanta|5|Blonder Engel', '43 mit Milch|7|Licor 43 Milch', 'Pastis mit Wasser|7.5'
    ],
    gluehwein: [
      'Roséglühwein|9.5', 'Heidelbeerglühwein|9|Blaubeerglühwein', 'Kirschglühwein|9', 'Heißer Apfelwein|5.5|Glühmost', 'Heißer Met|11', 'Glühbier|5', 'Glüh-Gin|8', 'Glögg|11', 'Grog|12', 'Jagertee|12|Jägertee', 'Eierpunsch|8', 'Weihnachtspunsch|8|Punsch mit Schuss, Früchtepunsch',
      'Lumumba|6|Tote Tante, Heiße Schokolade mit Rum', 'Heiße Oma|6|Heißer Eierlikör', 'Irish Coffee|8', 'Pharisäer|7', 'Hot Toddy|10', 'Hot Aperol|7|Heißer Aperol', 'Hot Hugo|7|Heißer Hugo', 'Heißer Caipi|10'
    ],
    cidre: [
      'Cidre Doux|2.5', 'Cidre Brut|5', 'Birnencidre|4|Perry, Poiré', 'Apfelweinschorle|3.5|Sauergespritzter, Süßgespritzter', 'Sidra|6', 'Beeren-Cider|4', 'Strongbow|4.5', 'Somersby Apple|4.5', 'Magners|4.5|Bulmers', 'White Claw|4.5',
      'Hard Lemonade|5', 'Hard Iced Tea|5', 'Hard Kombucha|4.5', 'Alkopop|5', 'Ginger Beer mit Alkohol|4'
    ],
    craft: [
      'Pale Ale|5.4', 'Session IPA|4.5', 'New England IPA|6.5|NEIPA, Hazy IPA', 'Double IPA|8|Imperial IPA', 'Black IPA|6.5', 'Porter|5.8', 'Baltic Porter|8.5', 'Milk Stout|5.5', 'Imperial Stout|10', 'Amber Ale|5.3', 'Brown Ale|5', 'Irish Red Ale|4.5', 'Scotch Ale|7.5',
      'Witbier|5', 'Saison|6.5', 'Belgisches Blond|6.8', 'Dubbel|7', 'Tripel|8.5', 'Quadrupel|10', 'Sour Ale|4.5|Sauerbier', 'Lambic|5', 'Geuze|6|Gueuze', 'Kriek|4|Belgisches Kirschbier', 'Barley Wine|10.5', 'Maibock|7', 'Weizenbock|8', 'Eisbock|10',
      'Guinness|4.2', 'Leffe Blonde|6.6', 'Grimbergen Blonde|6.7', 'Duvel|8.5', 'La Chouffe|8', 'Chimay Blau|9', 'Kwak|8.4', 'Tripel Karmeliet|8.4', 'Westmalle Tripel|9.5', 'Orval|6.2', 'Delirium Tremens|8.5', 'Kasteel Rouge|8',
      'Störtebeker Atlantik-Ale|5.1', 'Einbecker Ur-Bock Dunkel|6.5', 'Paulaner Salvator|7.9', 'Ayinger Celebrator|6.7', 'Schneider Aventinus|8.2', 'Schneider Aventinus Eisbock|12', 'Weihenstephaner Korbinian|7.4', 'Weihenstephaner Vitus|7.7', 'Andechser Doppelbock Dunkel|7.1',
      'Augustiner Maximator|7.5', 'Löwenbräu Triumphator|7.6', 'Schlenkerla Urbock|6.5', 'Kulmbacher Eisbock|9.2', 'Faxe Extra Strong|10|Faxe 10'
    ],
    bowle: [
      'Pfirsichbowle|8', 'Ananasbowle|8', 'Himbeerbowle|8', 'Beerenbowle|8|Waldbeerbowle', 'Melonenbowle|8', 'Rhabarberbowle|8', 'Gurkenbowle|8', 'Holunderbowle|7', 'Kalte Ente|9', 'Altbierbowle|5', 'Weiße Sangria|8|Sangria Blanca', 'Tinto de Verano|6', 'Partybowle mit Vodka|10'
    ]
  };

  /* Übliche Menge in ml, wo die Standardmenge der Art nicht passt. Sie ist vorausgewählt und steht bei den Mengen. */
  var SERVE = {
    20: ['Absinth', 'Strohrum 80', 'Strohrum 60', 'Rum Overproof 73', 'Pott 54', 'Baijiu', 'Kuemmerling', 'Underberg', 'Chartreuse Verte', 'Ficken'],
    50: ['Portwein', 'Sherry Fino', 'Sherry Oloroso', 'Madeira', 'Marsala', 'Samos', 'Beerenauslese', 'Eiswein', 'Wermut', 'Martini Bianco', 'Martini Rosso', 'Lillet Blanc', 'Noilly Prat'],
    100: ['Met', 'Sake', 'Pflaumenwein', 'Erdbeerwein',
      'Margarita', 'Tommy’s Margarita', 'Daiquiri', 'Cosmopolitan', 'Martini Dry', 'Vodka Martini', 'Vesper Martini', 'Espresso Martini', 'French Martini', 'Appletini', 'Manhattan', 'Negroni', 'Boulevardier', 'Old Fashioned', 'Sazerac',
      'Pisco Sour', 'Gimlet', 'Southside', 'Clover Club', 'White Lady', 'Aviation', 'Last Word', 'Sidecar', 'Penicillin', 'Paper Plane', 'Mint Julep', 'Rusty Nail', 'Godfather', 'White Russian', 'Black Russian', 'Brandy Alexander', 'Grasshopper',
      'Kir', 'Kir Royal', 'Tequila Slammer'],
    150: ['Whiskey Sour', 'Amaretto Sour', 'Gin Sour', 'Vodka Sour', 'Midori Sour', 'Gin Basil Smash', 'Bramble', 'Pornstar Martini', 'French 75', 'Negroni Sbagliato', 'Bellini', 'Mimosa'],
    200: ['Früh Kölsch', 'Gaffel Kölsch', 'Reissdorf Kölsch', 'Sion Kölsch', 'Dom Kölsch', 'Mühlen Kölsch', 'Päffgen Kölsch', 'Schumacher Alt', 'Füchschen Alt', 'Uerige Alt',
      'Americano', 'Frozen Margarita', 'Erdbeer-Daiquiri', 'Caipiroska', 'Caipirissima', 'Mai Tai', 'Zombie', 'Jungle Bird', 'Long Beach Iced Tea',
      'Jägerbomb', 'Campari Soda', '43 mit Milch', 'Pastis mit Wasser'],
    330: ['Beck’s', 'Beck’s Gold', 'Astra Urtyp', 'Astra Rakete', 'Flensburger Pilsener', 'Flensburger Dunkel', 'Rothaus Tannenzäpfle', 'Berliner Kindl Weisse', 'Corona Extra', 'Desperados', 'Heineken', 'Stella Artois', 'San Miguel Especial', 'Estrella Galicia',
      'Birra Moretti', 'Efes Pilsen', 'Kirin Ichiban', 'Singha', 'Chang', 'Tiger Beer', 'Bud', 'Miller Genuine Draft', 'Red Stripe', 'Hoegaarden',
      'Berliner Weisse mit Schuss', 'Beck’s Green Lemon', 'Beck’s Ice', 'Veltins V+ Curuba', 'Veltins V+ Energy', 'Mixery Bier + Cola + X'],
    500: ['Guinness'],
    1000: ['Goaßmaß']
  };
  var mlOf = {};
  Object.keys(SERVE).forEach(function (ml) { SERVE[ml].forEach(function (name) { mlOf[name] = Number(ml); }); });

  function keyOf(name) {
    return name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[^a-z0-9]/g, '');
  }

  var list = [];
  Object.keys(DATA).forEach(function (cat) {
    DATA[cat].forEach(function (row) {
      var f = row.split('|');
      var p = { key: keyOf(f[0]), name: f[0], category: cat, abv: Number(f[1]), aka: f[2] || '' };
      if (mlOf[p.name]) p.ml = mlOf[p.name];
      list.push(p);
    });
  });
  return list;
});
