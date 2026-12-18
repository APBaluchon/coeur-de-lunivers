/* Contextual First-Encounter Tutorials Catalog (21 Guides in 5 Categories) */
export const TUTORIAL_CATEGORIES = [
  { id: 'bases',      label: 'Bases & Contrôles' },
  { id: 'ressources', label: 'Ressources & Récolte' },
  { id: 'logistique', label: 'Logistique & Tapis' },
  { id: 'production', label: 'Production & Crafts' },
  { id: 'menus',      label: 'Énergie & Menus' }
];

export const TUTORIALS = [
  // --- 1. BASES & CONTRÔLES ---
  {
    id: 'tut_welcome',
    cat: 'bases',
    title: 'Bienvenue dans Cœur de l\'Univers',
    summary: 'Tu démarres de zéro autour de ton Hub central : récolte, crafte et automatise ton usine jusqu\'au Cœur de l\'Univers.',
    tips: [
      '<b>Caméra</b> : déplace-toi avec <b>ZQSD / Flèches</b> ou <b>clic droit glissé</b>, zoome à la <b>molette</b>, et recentre avec <b>[C]</b>.',
      '<b>Démarrer sans ressources</b> : clique sur un gisement de <b>Fer (Fe)</b> et de <b>Cuivre (Cu)</b> pour <b>Récolter à la main (+1)</b>, puis ouvre <b>Craft [F]</b> pour forger tes premières <b>Plaques</b>.',
      '<b>Automatisation</b> : construis ta première <b>Foreuse</b> et <b>Fonderie</b> autour du Hub (2 MW gratuits), relie-les avec des <b>Tapis / Sorters</b>, puis avance dans <b>Progression [T]</b>.'
    ],
    keys: ['ZQSD', 'F', 'C']
  },
  {
    id: 'tut_dock',
    cat: 'bases',
    title: 'Barre de Construction & Niveaux MK',
    summary: 'Choisis tes bâtiments par catégorie en bas de l\'écran et passe aux niveaux supérieurs sans détruire.',
    tips: [
      '<b>Raccourcis</b> : utilise les touches <b>1 à 9</b> pour choisir un outil, <b>[R]</b> pour pivoter (Tapis), et <b>Échap</b> ou <b>clic droit</b> pour revenir en mode Inspection.',
      '<b>Niveaux MK1 / MK2 / MK3</b> : quand un bâtiment affiche un petit <b>▲</b>, clique dessus pour ouvrir ses niveaux débloqués juste au-dessus (ou appuie plusieurs fois sur sa touche).',
      '<b>Amélioration sur place</b> : pose directement un bâtiment MK2/MK3 par-dessus un MK1 existant sans casser ta ligne !'
    ],
    keys: ['1-9', 'R', 'Échap']
  },
  {
    id: 'tut_drones',
    cat: 'bases',
    title: 'Drones de Chantier & Démolition',
    summary: 'Tes drones construisent automatiquement tous tes plans (fantômes) et démolissent les bâtiments marqués.',
    tips: [
      '<b>Construction</b> : chaque bâtiment posé crée un fantôme. Les drones viennent chercher les matériaux au <b>Hub</b> ou dans un <b>Silo</b> proche.',
      '<b>Badge orange ⚠</b> : si un fantôme affiche ⚠, il te manque des ressources dans le Hub pour le construire.',
      '<b>Inspecter / annuler un chantier</b> : clique sur un fantôme en mode normal pour voir son avancement, les matériaux manquants et l\'annuler si besoin.',
      '<b>Démolition [X]</b> : clique sur un bâtiment terminé pour le démonter (100 % remboursé). <b>Shift + Clic</b> sur un tapis en mode [X] supprime toute la ligne d\'un coup !'
    ],
    keys: ['X', 'Shift+Clic']
  },

  // --- 2. RESSOURCES & RÉCOLTE ---
  {
    id: 'tut_ore_mine',
    cat: 'ressources',
    title: 'Gisements & Récolte Manuelle',
    summary: 'Tu peux analyser n\'importe quel gisement et récolter du minerai à la main pour ne jamais rester bloqué.',
    tips: [
      '<b>Récolte 1 par 1</b> : clique sur un gisement puis sur <b>Récolter (+1)</b> pour envoyer du minerai directement dans le Hub.',
      '<b>Badge ⛏ % en haut</b> : indique le risque qu\'un gisement perde 1 unité à chaque extraction. Améliore la <b>Conservation Géologique</b> pour prolonger tes gisements jusqu\'à ×10 !',
      '<b>Automatisation</b> : dès que possible, place une <b>Foreuse</b> sur le gisement.'
    ],
    keys: ['Clic gisement']
  },
  {
    id: 'tut_miner',
    cat: 'ressources',
    title: 'Foreuses Automatiques',
    summary: 'Les Foreuses (2×2) extraient en continu le minerai situé sous leur empreinte.',
    tips: [
      '<b>Sans orientation</b> : la Foreuse n\'a pas de sens fixe — place un <b>Sorter</b> depuis n\'importe quel côté vers un tapis ou un bâtiment.',
      '<b>Alimentation</b> : n\'oublie pas de la couvrir avec un <b>Pylône</b> relié au réseau électrique.',
      '<b>Optimisation</b> : débloque les <b>Foreuses MK2 / MK3</b> et les <b>Forets Diamantés</b> pour multiplier le débit.'
    ],
    keys: ['2. Production']
  },
  {
    id: 'tut_res_si',
    cat: 'ressources',
    title: 'Ressource : Silicium (Si)',
    summary: 'Le Silicium ouvre l\'Ère 2 : électronique, énergie solaire et optique.',
    tips: [
      '<b>Raffinage</b> : fais fondre le Silicium en <b>Lingots de Silicium (Si-L)</b> dans une Fonderie.',
      '<b>Usage clé</b> : combine <b>Si-L + Cu-P</b> en Assembleur pour produire des <b>Circuits Silicium (Cir)</b>.',
      '<b>Branche fun</b> : le Silicium permet aussi de fondre du <b>Verre de Quartz</b> dans la branche optionnelle Optique !'
    ],
    keys: ['Si']
  },
  {
    id: 'tut_res_h2o',
    cat: 'ressources',
    title: 'Ressource : Eau (H₂O)',
    summary: 'Les nappes d\'Eau se pompent avec une Pompe hydraulique (cat. 2) et alimentent la chimie de l\'hydrogène.',
    tips: [
      '<b>Pompage</b> : pose une <b>Pompe MK1</b> (cat. 2 Production) directement sur un bassin d\'<b>Eau (H₂O)</b>.',
      '<b>Électrolyse</b> : transforme <b>H₂O + Acier</b> en <b>Cellules Hydrogène (H₂)</b> dans une <b>Usine Chimique</b> (débloquée à l\'étape 2.4).',
      '<b>Usages avancés</b> : carburant spatial, Fluide Cryogénique, lubrifiants et filtres écologiques.',
      '<b>Astuce Écologie</b> : la branche optionnelle Écologie débloque même la synthèse d\'<b>Eau Atmosphérique</b> loin des nappes !'
    ],
    keys: ['H₂O']
  },
  {
    id: 'tut_res_oil',
    cat: 'ressources',
    title: 'Ressource : Pétrole Brut (HC)',
    summary: 'Les bassins sombres d\'hydrocarbures lancent l\'Ère 3 : pétrochimie et propulsion spatiale.',
    tips: [
      '<b>Pompage</b> : place une <b>Pompe</b> (cat. 2 Production) sur un bassin de <b>Pétrole Brut (HC)</b>.',
      '<b>Dérivés clés</b> : raffine-le en <b>Usine Chimique</b> pour obtenir des <b>Polymères (Poly)</b> et du <b>Carburant Chimique (Carb)</b>.',
      '<b>Branche Surcharge</b> : le pétrole sert aussi à créer des <b>Lubrifiants</b> et des <b>Catalyseurs (+50 % plaques)</b> !'
    ],
    keys: ['HC']
  },

  // --- 3. LOGISTIQUE & TAPIS ---
  {
    id: 'tut_belt',
    cat: 'logistique',
    title: 'Tapis Convoyeurs & Virages',
    summary: 'Achemine tes ressources sur de longues distances en traçant tes lignes clic par clic ou au clic-glissé.',
    tips: [
      '<b>Tracé point-à-point</b> : fais un <b>clic gauche</b> pour poser le départ, déplace la souris puis <b>clic gauche</b> à l\'arrivée pour tracer le chemin complet — continue autant que tu veux !',
      '<b>Inverser le coude</b> : appuie sur <b>[R]</b> pendant la prévisualisation pour basculer le sens du virage en L (horizontal ou vertical d\'abord).',
      '<b>Fin du tracé</b> : fais un <b>clic droit</b> (ou <b>[Échap]</b>) pour terminer la ligne et revenir à l\'Inspecteur.',
      '<b>Rails étanches</b> : un tapis arrivant contre le flanc d\'une ligne droite ne déborde jamais dessus (utilise un <b>Sorter</b> pour transférer entre deux lignes).'
    ],
    keys: ['Clic -> Clic', 'R', 'Clic droit']
  },
  {
    id: 'tut_belt_line',
    cat: 'logistique',
    title: 'Gestion de Ligne & Récupération',
    summary: 'Agis sur une ligne de tapis entière d\'un seul geste et récupère les ressources bloquées.',
    tips: [
      '<b>Sélection de ligne</b> : fais <b>Shift + Clic</b> sur n\'importe quel tapis pour sélectionner toute la ligne connectée (inverser, améliorer en MK2/MK3, vider ou démolir).',
      '<b>Renvoi au Hub</b> : clique sur un tapis ou un bâtiment puis <b>clic gauche</b> sur une ressource dans l\'inspecteur pour la renvoyer au Hub (+1), ou <b>Shift + Clic</b> pour <b>+10</b> !',
      '<b>Croisements</b> : clique avec un tapis perpendiculaire sur un tapis existant pour créer un <b>Pont</b>.'
    ],
    keys: ['Shift+Clic', 'Clic item']
  },
  {
    id: 'tut_sorter',
    cat: 'logistique',
    title: 'Sorters Point-à-Point (1 à 3 cases)',
    summary: 'Les Sorters transfèrent les ressources en ligne droite entre bâtiments et tapis, même par-dessus d\'autres tapis.',
    tips: [
      '<b>Placement en 2 temps</b> : clique sur le <b>départ</b> (bâtiment ou tapis), puis sur l\'<b>arrivée</b> en ligne droite (1 à 3 cases max). Tu peux aussi cliquer-glisser !',
      '<b>Enjambement</b> : un Sorter de longueur 2 ou 3 passe proprement au-dessus des tapis parallèles pour alimenter plusieurs machines sur une même rangée.',
      '<b>Filtre & Inversion</b> : clique sur un Sorter posé pour inverser son sens ou filtrer une ressource précise.'
    ],
    keys: ['2 clics', 'Max 3 cases']
  },
  {
    id: 'tut_splitter',
    cat: 'logistique',
    title: 'Répartiteurs (Splitters 50/50 & Filtre)',
    summary: 'Divise équitablement une ligne en 2 ou 3 branches (ou trie une ressource précise sur une sortie dédiée).',
    tips: [
      '<b>Division 50/50</b> : fais arriver un tapis à l\'arrière du Répartiteur et fais repartir 2 ou 3 tapis devant, à gauche ou à droite.',
      '<b>Tri par filtre</b> : clique sur le Répartiteur pour envoyer une ressource précise vers la sortie Gauche, Devant ou Droite, pendant que le reste part sur les autres sorties !'
    ],
    keys: ['1. Logistique', 'R']
  },
  {
    id: 'tut_blueprint',
    cat: 'bases',
    title: 'Sélection Multiple & Blueprints (Ctrl+C / Ctrl+V)',
    summary: 'Copie des modules entiers d\'usine (machines, tapis, sorters) et colle-les partout en un clic !',
    tips: [
      '<b>Sélectionner plusieurs éléments</b> : utilise <b>Shift + Clic</b> sur plusieurs bâtiments/sorters, ou <b>Shift + Glisser</b> pour tracer un rectangle de sélection.',
      '<b>Copier & Coller</b> : appuie sur <b>Ctrl + C</b> pour copier le plan (avec recettes et filtres !), puis <b>Ctrl + V</b> pour le coller en fantômes (<b>[R]</b> pivote tout le plan de 90°).'
    ],
    keys: ['Shift+Glisser', 'Ctrl+C', 'Ctrl+V']
  },
  {
    id: 'tut_silo',
    cat: 'logistique',
    title: 'Silos Locaux & Drones Cargo',
    summary: 'Stocke des réserves locales près de tes lignes et profite de la livraison par Drones Cargo (Offre / Demande) dès le début.',
    tips: [
      '<b>Jalons & Recherches</b> : par défaut, <b>seuls les Hubs</b> comptent pour valider les jalons, technologies et améliorations. Débloque <b>Synchro Silos</b> (<i>Améliorations [T] → Chantier & Silos Niv. 3</i>) pour que tes Silos soient aussi comptabilisés !',
      '<b>Relais chantier</b> : les drones puisent directement dans le Silo le plus proche pour construire sans retourner au Hub.',
      '<b>Drones Cargo (actif par défaut)</b> : passe un Silo, un Hub ou un Relais Orbital en mode <b>Offre</b> et un autre en mode <b>Demande</b> (avec la ressource voulue) pour que tes drones livrent automatiquement d\'un bout à l\'autre de la planète !',
      '<b>Capacité</b> : augmente la taille des Silos dans l\'onglet <b>Améliorations</b>.'
    ],
    keys: ['4. Stockage']
  },

  // --- 4. PRODUCTION & CRAFTS ---
  {
    id: 'tut_handcraft',
    cat: 'production',
    title: 'Fabrication Manuelle (Craft [F])',
    summary: 'Fabrique instantanément des pièces simples 1 par 1 depuis le stock du Hub.',
    tips: [
      '<b>Anti-blocage</b> : si tu n\'as plus de plaques pour construire une Fonderie ou une Foreuse, ouvre <b>Craft [F]</b> (ou clique sur le Hub) pour en fabriquer à la main.',
      '<b>Recettes simples</b> : seules les recettes de base sont craftables à la main ; les composants avancés nécessitent une Fonderie ou un Assembleur.'
    ],
    keys: ['F']
  },
  {
    id: 'tut_furnace',
    cat: 'production',
    title: 'Fonderies & Recettes de Fonte',
    summary: 'Les Fonderies (2×2) raffinent les minerais en plaques, Acier, Lingots ou Coke.',
    tips: [
      '<b>Choix de recette</b> : clique sur une Fonderie pour sélectionner sa recette parmi celles débloquées et consulter ses <b>débits exacts (/s et /min)</b>.',
      '<b>Auto-détection</b> : une Fonderie vide s\'adapte automatiquement au premier minerai simple qui y entre (Fer, Cuivre, Silicium).',
      '<b>Astuce</b> : pour les recettes à 2 ingrédients (comme l\'<b>Acier = Fe + C</b>), branche 2 Sorters depuis deux lignes différentes !'
    ],
    keys: ['2. Production']
  },
  {
    id: 'tut_assembler',
    cat: 'production',
    title: 'Assembleurs Industriels',
    summary: 'Les Assembleurs (3×3) combinent 1 à 3 composants pour fabriquer les pièces avancées.',
    tips: [
      '<b>Multi-entrées</b> : grâce aux Sorters de 1 à 3 cases, tu peux faire passer 2 ou 3 tapis parallèles devant un Assembleur et tout brancher proprement.',
      '<b>Ratio & débits</b> : ouvre l\'inspecteur d\'un Assembleur pour voir combien d\'entrées/s il consomme et dimensionner tes Fonderies en amont.',
      '<b>Stock visible</b> : clique sur une ressource dans l\'inspecteur pour la récupérer dans le Hub.'
    ],
    keys: ['2. Production']
  },

  // --- 5. ÉNERGIE, THERMIQUE & MENUS ---
  {
    id: 'tut_power',
    cat: 'menus',
    title: 'Réseau Électrique & Pylônes [E]',
    summary: 'Sans électricité, les machines s\'arrêtent (icône ⚡ clignotante) ; en surcharge, toute l\'usine ralentit.',
    tips: [
      '<b>Calque [E]</b> : appuie sur <b>[E]</b> pour afficher les câbles et les cercles de couverture électrique.',
      '<b>Pylônes</b> : relie tes Pylônes entre eux jusqu\'au Hub ou à un générateur actif. Les câbles pointillés gris indiquent un réseau isolé.',
      '<b>Production</b> : combine <b>Éoliennes</b> (énergie propre 24h/24 selon le vent de la planète), <b>Centrales à Charbon</b> (Charbon ou <b>Coke ×2,5</b>) et <b>Panneaux Solaires</b> (puissants de jour, 0 chaleur).'
    ],
    keys: ['E']
  },
  {
    id: 'tut_day_night',
    cat: 'menus',
    title: 'Cycle Jour / Nuit & Éoliennes',
    summary: 'Chaque planète possède sa propre durée de jour (liée à sa rotation et sa distance à l\'étoile) et ses propres vents.',
    tips: [
      '<b>Horloge locale</b> : survole ou clique sur le badge <b>☀ / ☾</b> en haut pour voir la durée du jour, la distance à l\'étoile (UA), l\'ensoleillement et la force du vent.',
      '<b>Solaire + Accumulateurs</b> : les <b>Panneaux Solaires</b> tombent à <b>0 MW</b> la nuit, mais les <b>Accumulateurs</b> stockent le surplus de jour et alimentent automatiquement ton usine la nuit !',
      '<b>Éoliennes & Météo</b> : les Éoliennes produisent 24h/24 selon le vent de la planète, et les <b>événements météo</b> (vents forts, tempêtes, blizzards, éruptions) modifient dynamiquement solaire, vent et température !'
    ],
    keys: ['3. Énergie']
  },
  {
    id: 'tut_heat',
    cat: 'menus',
    title: 'Gestion Thermique & Radiateurs [H]',
    summary: 'Les machines actives dégagent de la chaleur : au-delà de 85 °C, leur efficacité chute !',
    tips: [
      '<b>Calque [H]</b> : appuie sur <b>[H]</b> pour visualiser les points chauds sur la carte.',
      '<b>Refroidissement</b> : place des <b>Radiateurs Passifs</b> près des blocs de Fonderies et Assembleurs pour dissiper la chaleur.',
      '<b>Améliorations</b> : augmente le seuil de surchauffe et la puissance des radiateurs dans <b>Progression [T]</b>.'
    ],
    keys: ['H']
  },
  {
    id: 'tut_menu_tech',
    cat: 'menus',
    title: 'Arbre Technologique [T]',
    summary: 'Débloque bâtiments, recettes et niveaux MK en dépensant les ressources stockées dans le Hub.',
    tips: [
      '<b>Voie principale</b> : les <b>Portes (J1 à J8)</b> mènent jusqu\'au Cœur de l\'Univers et à l\'Antimatière.',
      '<b>Branches optionnelles (OPT)</b> : les nœuds en <b>bordure pointillée</b> sont 100 % facultatifs — ils offrent des chaînes originales et des bonus fun !',
      '<b>Épingler</b> : clique sur un jalon puis sur <b>Épingler au HUD</b> pour suivre sa progression en direct en haut de l\'écran.'
    ],
    keys: ['T']
  },
  {
    id: 'tut_menu_upgrades',
    cat: 'menus',
    title: 'Onglet Améliorations',
    summary: '5 pistes d\'améliorations globales permanentes pour booster toute ton usine.',
    tips: [
      '<b>Logistique & Drones</b> : augmente le nombre et la vitesse de tes drones de chantier.',
      '<b>Conservation</b> : réduit le pourcentage <b>⛏ %</b> d\'épuisement des gisements.',
      '<b>Énergie, Thermique & Tapis</b> : booste durablement tes générateurs, radiateurs et la vitesse des tapis.'
    ],
    keys: ['T → 2']
  },
  {
    id: 'tut_menu_ptable',
    cat: 'menus',
    title: 'Tableau Périodique',
    summary: 'Retrace tous les éléments chimiques découverts au fil de tes recherches technologiques.',
    tips: [
      '<b>Sans spoil</b> : chaque case reste masquée (<b>?</b>) tant que tu n\'as pas débloqué la technologie associée.',
      '<b>Éléments rares</b> : les branches optionnelles révèlent même des éléments bonus comme l\'Or (Au), le Platine (Pt) et la Singularité (Ω) !'
    ],
    keys: ['T → 3']
  },
  {
    id: 'tut_menu_codex',
    cat: 'menus',
    title: 'Encyclopédie des Recettes [G]',
    summary: 'Ton guide complet des crafts, machines compatibles et débits — uniquement pour ce que tu as débloqué.',
    tips: [
      '<b>Recherche & filtres</b> : filtre par machine (Fonderie, Assembleur, Manuel) ou tape le nom d\'une ressource.',
      '<b>Navigation croisée</b> : clique sur n\'importe quel ingrédient ou produit dans une recette pour sauter vers sa fiche !'
    ],
    keys: ['G']
  },
  {
    id: 'tut_space_map',
    cat: 'menus',
    title: 'Carte du Système Solaire [M]',
    summary: 'Tu viens de débloquer l\'accès orbital ! Observe les autres planètes de ton système solaire et lance ta première colonie.',
    tips: [
      '<b>Ouvrir le Système [M]</b> : clique sur <b>Système [M]</b> (ou sur le nom de ta planète en haut à gauche) pour visualiser ton étoile et ses planètes.',
      '<b>Ressources locales limitées</b> : ta planète natale a Fer, Cuivre, Charbon, Silicium et Eau — colonise un monde <b>Aride</b> pour extraire du <b>Pétrole (HC)</b>.',
      '<b>Géantes Gazeuses & Étoile</b> : débloque les technologies dédiées pour déployer des Collecteurs Orbitaux (H₂) ou un Essaim de Dyson autour de ton étoile !'
    ],
    keys: ['M']
  },
  {
    id: 'tut_galaxy_map',
    cat: 'menus',
    title: 'Carte de la Galaxie [M]',
    summary: 'Tes moteurs spatiaux te permettent désormais d\'explorer les autres systèmes stellaires de ta galaxie !',
    tips: [
      '<b>Onglet 2. Galaxie</b> : ouvre <b>Galaxie [M]</b> puis clique sur l\'onglet <b>2. Galaxie</b> pour voir les systèmes voisins et les routes hyperespace.',
      '<b>Nouveaux minerais exclusifs</b> : colonise un monde <b>Volcanique</b> pour le <b>Titane (Ti)</b> et un monde <b>Cryogénique</b> pour l\'<b>Uranium (U)</b> et les géantes Cryo.',
      '<b>Transferts Interstellaires</b> : tes Relais Orbitaux transfèrent désormais les ressources d\'un système stellaire à un autre !'
    ],
    keys: ['M']
  },
  {
    id: 'tut_universe_map',
    cat: 'menus',
    title: 'Carte de l\'Univers & Scan Infini [M]',
    summary: 'Tu as franchi le Seuil : d\'autres galaxies procédurales s\'ouvrent désormais à ton empire industriel !',
    tips: [
      '<b>Onglet 3. Univers</b> : clique sur <b>Univers [M]</b> puis sur <b>3. Univers</b> pour contempler les galaxies spirales voisines et leurs ponts intergalactiques.',
      '<b>Richesse accrue</b> : les planètes des galaxies lointaines possèdent des gisements nettement plus riches.',
      '<b>Exploration infinie</b> : utilise le bouton <b>Scanner une nouvelle Galaxie</b> dans la vue Univers pour générer de nouvelles galaxies procédurales à l\'infini !'
    ],
    keys: ['M']
  },
  {
    id: 'tut_orbital_hub',
    cat: 'logistique',
    title: 'Relais Orbital, Cargos & Carburant',
    summary: 'Expédie des lots de 25 ressources d\'une planète à l\'autre grâce à une flotte de Cargos Orbitaux alimentée en carburant.',
    tips: [
      '<b>Énergie locale (8 MW)</b> : un Relais Orbital consomme <b>8 MW</b> — prévois de vraies centrales sur chaque colonie !',
      '<b>Flotte de Cargos (0–10)</b> : fabrique des <b>Cargos Orbitaux (Cgo)</b> en Assembleur puis charge-les dans le Relais (via Sorter ou le bouton dans l\'inspecteur). Plus tu as de cargos, plus tu peux avoir de vols simultanés !',
      '<b>Carburant par vol</b> : alimente le Relais en <b>H₂</b> (2 / vol intra-système), <b>Carburant Chimique</b> (1 intra-système · 3 interstellaire · 5 intergalactique) ou <b>Isotope Lourd</b> (1 interstellaire · 2 intergalactique).',
      '<b>Rapatriement & Stats</b> : par défaut seul le Hub de ta planète mère compte pour les jalons (jusqu\'à la techno <b>7.3 Hubs Interconnectés</b>). Suis tes routes et débits dans <b>Stats [P] → Routes Spatiales</b> et sur la Carte <b>[M]</b> !'
    ],
    keys: ['4. Stockage', 'P', 'M']
  }
];

export const TUTORIAL_BY_ID = Object.fromEntries(TUTORIALS.map(t => [t.id, t]));
